import {
  RESERVED_SUBDOMAINS,
  REQUEST_TIMEOUT_MS,
  HEARTBEAT_INTERVAL_MS,
  DEFAULT_WS_PATH,
} from "@pgate/shared";
import type {
  ClientMessage,
  ServerMessage,
  TunnelInfo,
  RequestLogEntry,
  HttpRequestMessage,
  HttpResponseMessage,
} from "@pgate/shared";
import type { Env } from "./types.js";
import { base64ToArrayBuffer } from "./utils.js";

// ── Internal types ──────────────────────────────────────────

interface TunnelEntry {
  info: TunnelInfo;
  logs: RequestLogEntry[];
}

interface PendingRequest {
  resolve: (response: ProxyResponse) => void;
  timer: ReturnType<typeof setTimeout>;
  startTime: number;
  subdomain: string;
  method: string;
  path: string;
}

interface ProxyResponse {
  statusCode: number;
  headers: Record<string, string>;
  body: string; // base64
  error?: string;
}

interface BandwidthSample {
  timestamp: number;
  bytesIn: number;
  bytesOut: number;
}

// ── Durable Object ──────────────────────────────────────────

export class TunnelManager implements DurableObject {
  // Tunnel metadata & logs (keyed by subdomain)
  private tunnels = new Map<string, TunnelEntry>();

  // Bidirectional WebSocket ↔ subdomain mapping
  private wsToSubdomain = new Map<WebSocket, string>();
  private subdomainToWs = new Map<string, WebSocket>();

  // Pending HTTP proxy requests awaiting client response
  private pendingRequests = new Map<string, PendingRequest>();

  // Bandwidth tracking
  private totalBytesIn = 0;
  private totalBytesOut = 0;
  private bandwidthSamples: BandwidthSample[] = [];
  private startTime = Date.now();

  // Whether we've rehydrated state after hibernation
  private hydrated = false;

  constructor(
    private state: DurableObjectState,
    private env: Env,
  ) {}

  // ── fetch (entry from Worker) ─────────────────────────────

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === DEFAULT_WS_PATH) {
      return this.handleWebSocketUpgrade(request);
    }

    if (url.pathname === "/_internal/proxy" && request.method === "POST") {
      return this.handleProxyRequest(request);
    }

    if (url.pathname.startsWith("/_internal/api")) {
      const apiPath = url.pathname.replace("/_internal/api", "") || "/";
      return this.handleApiRequest(apiPath);
    }

    return new Response("Not found", { status: 404 });
  }

  // ── WebSocket upgrade ─────────────────────────────────────

  private handleWebSocketUpgrade(request: Request): Response {
    const pair = new WebSocketPair();
    const [client, server] = [pair[0], pair[1]];

    const clientIp =
      request.headers.get("cf-connecting-ip") ||
      request.headers.get("x-forwarded-for") ||
      "unknown";

    const connId = crypto.randomUUID();

    // Accept with hibernation — tag with connId and IP for recovery
    this.state.acceptWebSocket(server, [`conn:${connId}`, `ip:${clientIp}`]);

    return new Response(null, { status: 101, webSocket: client });
  }

  // ── WebSocket Hibernation API handlers ────────────────────

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    await this.ensureHydrated();

    const data = typeof message === "string" ? message : new TextDecoder().decode(message);

    let msg: ClientMessage;
    try {
      msg = JSON.parse(data);
    } catch {
      this.sendToWs(ws, { type: "tunnel:error", payload: { message: "Invalid message format" } });
      return;
    }

    switch (msg.type) {
      case "tunnel:register":
        await this.handleRegister(ws, msg.payload);
        break;
      case "http:response":
        this.handleHttpResponse(msg as HttpResponseMessage);
        break;
      case "ping":
        this.sendToWs(ws, { type: "pong" });
        break;
    }
  }

  async webSocketClose(ws: WebSocket, _code: number, _reason: string, _wasClean: boolean): Promise<void> {
    await this.ensureHydrated();
    this.cleanupWebSocket(ws);
  }

  async webSocketError(ws: WebSocket, _error: unknown): Promise<void> {
    await this.ensureHydrated();
    this.cleanupWebSocket(ws);
  }

  // ── Alarm (periodic cleanup) ──────────────────────────────

  async alarm(): Promise<void> {
    // Clean stale tunnels whose WebSocket is no longer present
    for (const [subdomain] of this.tunnels) {
      if (!this.subdomainToWs.has(subdomain)) {
        this.tunnels.delete(subdomain);
      }
    }

    // Reschedule if there are active connections
    const webSockets = this.state.getWebSockets();
    if (webSockets.length > 0) {
      this.state.storage.setAlarm(Date.now() + HEARTBEAT_INTERVAL_MS);
    }
  }

  // ── Tunnel registration ───────────────────────────────────

  private async handleRegister(
    ws: WebSocket,
    payload: { subdomain: string; localPort: number; token?: string },
  ): Promise<void> {
    const { subdomain, localPort } = payload;
    const normalized = subdomain.toLowerCase();

    // Validate
    if (RESERVED_SUBDOMAINS.includes(normalized)) {
      this.sendToWs(ws, { type: "tunnel:error", payload: { message: `Subdomain "${normalized}" is reserved` } });
      return;
    }

    if (!/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(normalized)) {
      this.sendToWs(ws, {
        type: "tunnel:error",
        payload: { message: `Invalid subdomain "${subdomain}". Use only lowercase alphanumeric and hyphens.` },
      });
      return;
    }

    if (this.subdomainToWs.has(normalized)) {
      this.sendToWs(ws, { type: "tunnel:error", payload: { message: `Subdomain "${normalized}" is already taken` } });
      return;
    }

    // Extract IP from WS tags
    const tags = this.state.getTags(ws);
    const ipTag = tags.find((t) => t.startsWith("ip:"));
    const clientIp = ipTag ? ipTag.slice(3) : "unknown";
    const connTag = tags.find((t) => t.startsWith("conn:"));
    const connId = connTag ? connTag.slice(5) : "";

    const tunnelId = crypto.randomUUID();
    const url = `https://${normalized}.${this.env.PGATE_DOMAIN}`;

    const info: TunnelInfo = {
      tunnelId,
      subdomain: normalized,
      localPort,
      mode: "http",
      url,
      connectedAt: new Date(),
      clientIp,
    };

    // Store in memory
    this.tunnels.set(normalized, { info, logs: [] });
    this.wsToSubdomain.set(ws, normalized);
    this.subdomainToWs.set(normalized, ws);

    // Persist connId → subdomain for hibernation recovery
    if (connId) {
      await this.state.storage.put(`conn:${connId}`, normalized);
    }

    this.sendToWs(ws, {
      type: "tunnel:registered",
      payload: { subdomain: normalized, url, tunnelId },
    });

    // Start alarm cycle for periodic cleanup
    this.state.storage.setAlarm(Date.now() + HEARTBEAT_INTERVAL_MS);
  }

  // ── HTTP Proxy ────────────────────────────────────────────

  private async handleProxyRequest(request: Request): Promise<Response> {
    const payload = await request.json<{
      requestId: string;
      method: string;
      path: string;
      headers: Record<string, string>;
      body: string;
      subdomain: string;
    }>();

    const { subdomain, requestId } = payload;
    const ws = this.subdomainToWs.get(subdomain);

    if (!ws) {
      if (!this.tunnels.has(subdomain)) {
        return new Response(`Tunnel "${subdomain}" not found or not connected.`, { status: 502 });
      }
      this.tunnels.delete(subdomain);
      return new Response(`Tunnel "${subdomain}" is not connected.`, { status: 502 });
    }

    // Record incoming bandwidth (estimate decoded body size)
    const bodyBytesIn = payload.body ? Math.ceil(payload.body.length * 3 / 4) : 0;
    this.recordBandwidth(bodyBytesIn, 0);

    // Build http:request message for the tunnel client
    const wsMessage: HttpRequestMessage = {
      type: "http:request",
      payload: {
        requestId,
        method: payload.method,
        path: payload.path,
        headers: payload.headers,
        body: payload.body,
      },
    };

    // Create a promise that resolves when the client responds (or times out)
    const responsePromise = new Promise<ProxyResponse>((resolve) => {
      const timer = setTimeout(() => {
        this.pendingRequests.delete(requestId);
        this.logRequest(subdomain, requestId, payload.method, payload.path, 504, REQUEST_TIMEOUT_MS);
        resolve({
          statusCode: 504,
          headers: { "content-type": "text/plain" },
          body: btoa("Gateway timeout: tunnel client did not respond in time."),
          error: "timeout",
        });
      }, REQUEST_TIMEOUT_MS);

      this.pendingRequests.set(requestId, {
        resolve,
        timer,
        startTime: Date.now(),
        subdomain,
        method: payload.method,
        path: payload.path,
      });
    });

    // Send to tunnel client
    this.sendToWs(ws, wsMessage);

    // Await response
    const proxyRes = await responsePromise;

    if (proxyRes.error) {
      return new Response(
        base64ToArrayBuffer(proxyRes.body),
        { status: proxyRes.statusCode, headers: proxyRes.headers },
      );
    }

    const responseBody = base64ToArrayBuffer(proxyRes.body);
    this.recordBandwidth(0, responseBody.byteLength);

    return new Response(responseBody, {
      status: proxyRes.statusCode,
      headers: proxyRes.headers,
    });
  }

  private handleHttpResponse(msg: HttpResponseMessage): void {
    const { requestId, statusCode, headers, body } = msg.payload;
    const pending = this.pendingRequests.get(requestId);
    if (!pending) return;

    this.pendingRequests.delete(requestId);
    clearTimeout(pending.timer);

    const duration = Date.now() - pending.startTime;
    this.logRequest(pending.subdomain, requestId, pending.method, pending.path, statusCode, duration);

    pending.resolve({ statusCode, headers, body });
  }

  // ── Cleanup ───────────────────────────────────────────────

  private cleanupWebSocket(ws: WebSocket): void {
    const subdomain = this.wsToSubdomain.get(ws);
    if (subdomain) {
      this.wsToSubdomain.delete(ws);
      this.subdomainToWs.delete(subdomain);
      this.tunnels.delete(subdomain);

      // Fail pending requests for this subdomain
      for (const [reqId, pending] of this.pendingRequests) {
        if (pending.subdomain === subdomain) {
          this.pendingRequests.delete(reqId);
          clearTimeout(pending.timer);
          const duration = Date.now() - pending.startTime;
          this.logRequest(subdomain, reqId, pending.method, pending.path, 502, duration);
          pending.resolve({
            statusCode: 502,
            headers: { "content-type": "text/plain" },
            body: btoa("Tunnel client disconnected."),
            error: "disconnected",
          });
        }
      }
    }

    try { ws.close(); } catch { /* already closed */ }
  }

  // ── Hibernation recovery ──────────────────────────────────

  private async ensureHydrated(): Promise<void> {
    if (this.hydrated) return;
    this.hydrated = true;

    // Rebuild ws ↔ subdomain mappings from stored connId associations
    const webSockets = this.state.getWebSockets();
    for (const ws of webSockets) {
      const tags = this.state.getTags(ws);
      const connTag = tags.find((t) => t.startsWith("conn:"));
      if (!connTag) continue;

      const connId = connTag.slice(5);
      const subdomain = await this.state.storage.get<string>(`conn:${connId}`);
      if (subdomain) {
        this.wsToSubdomain.set(ws, subdomain);
        this.subdomainToWs.set(subdomain, ws);

        // Rebuild a minimal tunnel entry if not present
        if (!this.tunnels.has(subdomain)) {
          const ipTag = tags.find((t) => t.startsWith("ip:"));
          const clientIp = ipTag ? ipTag.slice(3) : "unknown";
          this.tunnels.set(subdomain, {
            info: {
              tunnelId: connId,
              subdomain,
              localPort: 0,
              mode: "http",
              url: `https://${subdomain}.${this.env.PGATE_DOMAIN}`,
              connectedAt: new Date(),
              clientIp,
            },
            logs: [],
          });
        }
      }
    }
  }

  // ── Dashboard API ─────────────────────────────────────────

  private handleApiRequest(apiPath: string): Response {
    // GET /tunnels
    if (apiPath === "/tunnels" || apiPath === "/tunnels/") {
      const tunnels = Array.from(this.tunnels.values()).map((e) => e.info);
      return Response.json(tunnels);
    }

    // GET /tunnels/:subdomain/logs
    const logsMatch = apiPath.match(/^\/tunnels\/([^/]+)\/logs$/);
    if (logsMatch) {
      const entry = this.tunnels.get(logsMatch[1]);
      if (!entry) return Response.json({ error: "Tunnel not found" }, { status: 404 });
      return Response.json(entry.logs);
    }

    // GET /logs (all tunnels)
    if (apiPath === "/logs" || apiPath === "/logs/") {
      const all: RequestLogEntry[] = [];
      for (const entry of this.tunnels.values()) {
        all.push(...entry.logs);
      }
      all.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
      return Response.json(all.slice(0, 500));
    }

    // GET /stats
    if (apiPath === "/stats" || apiPath === "/stats/") {
      return Response.json(this.getStats());
    }

    return new Response("Not found", { status: 404 });
  }

  // ── Logging & bandwidth ───────────────────────────────────

  private logRequest(subdomain: string, requestId: string, method: string, path: string, statusCode: number, duration: number): void {
    const entry = this.tunnels.get(subdomain);
    if (!entry) return;

    const log: RequestLogEntry = {
      requestId,
      tunnelId: entry.info.tunnelId,
      subdomain,
      method,
      path,
      statusCode,
      duration,
      timestamp: new Date(),
    };

    entry.logs.push(log);
    if (entry.logs.length > 200) {
      entry.logs.shift();
    }
  }

  private recordBandwidth(bytesIn: number, bytesOut: number): void {
    this.totalBytesIn += bytesIn;
    this.totalBytesOut += bytesOut;

    const now = Date.now();
    const bucketSize = 60_000;
    const bucket = Math.floor(now / bucketSize) * bucketSize;

    const last = this.bandwidthSamples[this.bandwidthSamples.length - 1];
    if (last && last.timestamp === bucket) {
      last.bytesIn += bytesIn;
      last.bytesOut += bytesOut;
    } else {
      this.bandwidthSamples.push({ timestamp: bucket, bytesIn, bytesOut });
      const cutoff = now - 24 * 60 * 60 * 1000;
      while (this.bandwidthSamples.length > 0 && this.bandwidthSamples[0].timestamp < cutoff) {
        this.bandwidthSamples.shift();
      }
    }
  }

  private getStats() {
    const tunnels = Array.from(this.tunnels.values()).map((e) => e.info);
    const totalRequests = Array.from(this.tunnels.values()).reduce(
      (sum, e) => sum + e.logs.length, 0,
    );

    const now = Date.now();
    const hourBuckets = new Map<number, number>();
    for (let h = 23; h >= 0; h--) {
      const bucketStart = Math.floor((now - h * 3600_000) / 3600_000) * 3600_000;
      hourBuckets.set(bucketStart, 0);
    }
    for (const sample of this.bandwidthSamples) {
      const hourBucket = Math.floor(sample.timestamp / 3600_000) * 3600_000;
      if (hourBuckets.has(hourBucket)) {
        hourBuckets.set(hourBucket, (hourBuckets.get(hourBucket) || 0) + sample.bytesIn + sample.bytesOut);
      }
    }

    const bandwidthHistory = Array.from(hourBuckets.entries()).map(([ts, value]) => ({
      label: new Date(ts).toLocaleTimeString("en-US", { hour: "numeric", hour12: true }),
      value,
    }));

    return {
      activeTunnels: tunnels.length,
      totalRequests,
      bandwidthIn: this.totalBytesIn,
      bandwidthOut: this.totalBytesOut,
      uptime: Math.floor((Date.now() - this.startTime) / 1000),
      bandwidthHistory,
    };
  }

  // ── Helpers ───────────────────────────────────────────────

  private sendToWs(ws: WebSocket, msg: ServerMessage): void {
    try {
      ws.send(JSON.stringify(msg));
    } catch {
      // WebSocket already closed
    }
  }
}
