import type { IncomingMessage, ServerResponse } from "http";
import { v4 as uuidv4 } from "uuid";
import { WebSocket } from "ws";
import { REQUEST_TIMEOUT_MS, MAX_BODY_CAPTURE_BYTES } from "@pgate/shared";
import type { HttpRequestMessage, HttpResponseMessage, ClientMessage, RequestLogEntry } from "@pgate/shared";
import { TunnelRegistry } from "./tunnel-registry.js";
import type { IpFilter } from "./ip-filter.js";
import type { ServerConfig } from "./config.js";

type PendingRequest = {
  res: ServerResponse;
  timer: ReturnType<typeof setTimeout>;
  startTime: number;
  subdomain: string;
  method: string;
  path: string;
  // Inspector data captured at request time
  requestHeaders: Record<string, string>;
  requestBody: Buffer;
  clientIp: string;
};

export class TunnelRouter {
  private pendingRequests = new Map<string, PendingRequest>();

  constructor(
    private registry: TunnelRegistry,
    private config: ServerConfig,
    private ipFilter: IpFilter,
    private onEvent?: (event: string, data: unknown) => void,
  ) {}

  /** Extract subdomain from the Host header */
  extractSubdomain(host: string | undefined): string | null {
    if (!host) return null;
    // Remove port if present
    const hostname = host.split(":")[0];
    const domain = this.config.domain;

    if (!hostname.endsWith(`.${domain}`)) return null;

    const sub = hostname.slice(0, -(domain.length + 1));
    if (!sub || sub.includes(".")) return null;
    return sub;
  }

  /** Handle an incoming HTTP request destined for a tunnel */
  async handleRequest(req: IncomingMessage, res: ServerResponse): Promise<boolean> {
    const subdomain = this.extractSubdomain(req.headers.host);
    if (!subdomain) return false;

    const requestIp = req.headers["x-forwarded-for"] as string || req.socket.remoteAddress || "unknown";
    if (!this.ipFilter.isAllowed(requestIp, subdomain)) {
      res.writeHead(403, { "Content-Type": "text/plain" });
      res.end("Forbidden: your IP address is not allowed.");
      return true;
    }

    const entry = this.registry.get(subdomain);
    if (!entry) {
      res.writeHead(502, { "Content-Type": "text/plain" });
      res.end(`Tunnel "${subdomain}" not found or not connected.`);
      return true;
    }

    if (entry.ws.readyState !== WebSocket.OPEN) {
      res.writeHead(502, { "Content-Type": "text/plain" });
      res.end(`Tunnel "${subdomain}" is not connected.`);
      this.registry.unregister(subdomain);
      return true;
    }

    const requestId = uuidv4();
    const body = await this.readBody(req);

    // Record incoming bandwidth
    this.registry.recordBandwidth(body.length, 0);

    const headers: Record<string, string> = {};
    for (const [key, value] of Object.entries(req.headers)) {
      if (typeof value === "string") {
        headers[key] = value;
      } else if (Array.isArray(value)) {
        headers[key] = value.join(", ");
      }
    }

    const wsMessage: HttpRequestMessage = {
      type: "http:request",
      payload: {
        requestId,
        method: req.method || "GET",
        path: req.url || "/",
        headers,
        body: body.toString("base64"),
      },
    };

    // Set up pending request with timeout
    const timer = setTimeout(() => {
      const pending = this.pendingRequests.get(requestId);
      if (pending) {
        this.pendingRequests.delete(requestId);
        pending.res.writeHead(504, { "Content-Type": "text/plain" });
        pending.res.end("Gateway timeout: tunnel client did not respond in time.");
        this.logRequest(pending, requestId, 504, Date.now() - pending.startTime, {}, Buffer.alloc(0));
      }
    }, REQUEST_TIMEOUT_MS);

    this.pendingRequests.set(requestId, {
      res,
      timer,
      startTime: Date.now(),
      subdomain,
      method: req.method || "GET",
      path: req.url || "/",
      requestHeaders: headers,
      requestBody: body,
      clientIp: requestIp,
    });

    // Send request to the tunnel client
    if (entry.ws.readyState === WebSocket.OPEN) {
      entry.ws.send(JSON.stringify(wsMessage));
    }

    // Listen for response from the client
    const messageHandler = (data: Buffer) => {
      try {
        const msg: ClientMessage = JSON.parse(data.toString());
        if (msg.type === "http:response" && msg.payload.requestId === requestId) {
          this.resolveRequest(requestId, msg);
          entry.ws.off("message", messageHandler);
        }
      } catch {
        // ignore parse errors from other messages
      }
    };
    entry.ws.on("message", messageHandler);

    // Clean up listener if the client disconnects
    const closeHandler = () => {
      entry.ws.off("message", messageHandler);
      const pending = this.pendingRequests.get(requestId);
      if (pending) {
        this.pendingRequests.delete(requestId);
        clearTimeout(pending.timer);
        pending.res.writeHead(502, { "Content-Type": "text/plain" });
        pending.res.end("Tunnel client disconnected.");
        this.logRequest(pending, requestId, 502, Date.now() - pending.startTime, {}, Buffer.alloc(0));
      }
    };
    entry.ws.once("close", closeHandler);

    return true;
  }

  /**
   * Replay a previously captured request through the tunnel.
   * Returns the response or an error.
   */
  replayRequest(log: RequestLogEntry): Promise<{ statusCode: number; headers: Record<string, string>; body: string; duration: number }> {
    return new Promise((resolve, reject) => {
      const entry = this.registry.get(log.subdomain);
      if (!entry || entry.ws.readyState !== WebSocket.OPEN) {
        reject(new Error(`Tunnel "${log.subdomain}" is not connected`));
        return;
      }

      const requestId = uuidv4();
      const wsMessage: HttpRequestMessage = {
        type: "http:request",
        payload: {
          requestId,
          method: log.method,
          path: log.path,
          headers: log.requestHeaders,
          body: log.requestBody,
        },
      };

      const startTime = Date.now();

      const timer = setTimeout(() => {
        entry.ws.off("message", messageHandler);
        reject(new Error("Replay timeout"));
      }, REQUEST_TIMEOUT_MS);

      const messageHandler = (data: Buffer) => {
        try {
          const msg: ClientMessage = JSON.parse(data.toString());
          if (msg.type === "http:response" && msg.payload.requestId === requestId) {
            clearTimeout(timer);
            entry.ws.off("message", messageHandler);
            resolve({
              statusCode: msg.payload.statusCode,
              headers: msg.payload.headers,
              body: msg.payload.body,
              duration: Date.now() - startTime,
            });
          }
        } catch {
          // ignore
        }
      };

      entry.ws.on("message", messageHandler);
      entry.ws.send(JSON.stringify(wsMessage));
    });
  }

  private resolveRequest(requestId: string, msg: HttpResponseMessage): void {
    const pending = this.pendingRequests.get(requestId);
    if (!pending) return;

    this.pendingRequests.delete(requestId);
    clearTimeout(pending.timer);

    const { statusCode, headers, body } = msg.payload;
    const bodyBuffer = Buffer.from(body, "base64");

    pending.res.writeHead(statusCode, headers);
    pending.res.end(bodyBuffer);

    // Record bandwidth (response body = outgoing to browser)
    this.registry.recordBandwidth(0, bodyBuffer.length);

    const duration = Date.now() - pending.startTime;
    this.logRequest(pending, requestId, statusCode, duration, headers, bodyBuffer);
  }

  private logRequest(
    pending: PendingRequest,
    requestId: string,
    statusCode: number,
    duration: number,
    responseHeaders: Record<string, string>,
    responseBody: Buffer,
  ): void {
    const entry = this.registry.get(pending.subdomain);
    if (!entry) return;

    const reqBodySize = pending.requestBody.length;
    const resBodySize = responseBody.length;
    const truncated = reqBodySize > MAX_BODY_CAPTURE_BYTES || resBodySize > MAX_BODY_CAPTURE_BYTES;

    const cappedReqBody = reqBodySize > MAX_BODY_CAPTURE_BYTES
      ? pending.requestBody.subarray(0, MAX_BODY_CAPTURE_BYTES)
      : pending.requestBody;
    const cappedResBody = resBodySize > MAX_BODY_CAPTURE_BYTES
      ? responseBody.subarray(0, MAX_BODY_CAPTURE_BYTES)
      : responseBody;

    const log: RequestLogEntry = {
      requestId,
      tunnelId: entry.info.tunnelId,
      subdomain: pending.subdomain,
      method: pending.method,
      path: pending.path,
      statusCode,
      duration,
      timestamp: new Date(),
      requestHeaders: pending.requestHeaders,
      requestBody: cappedReqBody.toString("base64"),
      requestBodySize: reqBodySize,
      responseHeaders,
      responseBody: cappedResBody.toString("base64"),
      responseBodySize: resBodySize,
      clientIp: pending.clientIp,
      truncated,
    };

    this.registry.addLog(pending.subdomain, log);
    this.onEvent?.("request:completed", log);
  }

  private readBody(req: IncomingMessage): Promise<Buffer> {
    return new Promise((resolve) => {
      const chunks: Buffer[] = [];
      req.on("data", (chunk: Buffer) => chunks.push(chunk));
      req.on("end", () => resolve(Buffer.concat(chunks)));
    });
  }
}
