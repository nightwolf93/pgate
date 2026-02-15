import { WebSocketServer, WebSocket } from "ws";
import type { Server as HttpServer } from "http";
import { v4 as uuidv4 } from "uuid";
import {
  DEFAULT_WS_PATH,
  HEARTBEAT_INTERVAL_MS,
  HEARTBEAT_TIMEOUT_MS,
} from "@pgate/shared";
import type {
  ClientMessage,
  ServerMessage,
  TunnelInfo,
} from "@pgate/shared";
import { TunnelRegistry } from "./tunnel-registry.js";
import { TcpProxy } from "./tcp-proxy.js";
import type { IpFilter } from "./ip-filter.js";
import type { ServerConfig } from "./config.js";

interface ClientSocket extends WebSocket {
  isAlive?: boolean;
  heartbeatTimer?: ReturnType<typeof setTimeout>;
}

export class WsServer {
  private wss: WebSocketServer;
  private heartbeatInterval: ReturnType<typeof setInterval> | null = null;

  constructor(
    private registry: TunnelRegistry,
    private config: ServerConfig,
    private tcpProxy: TcpProxy,
    private ipFilter: IpFilter,
    private onEvent?: (event: string, data: unknown) => void,
  ) {
    this.wss = new WebSocketServer({ noServer: true });
    this.setupHeartbeat();
  }

  handleUpgrade(httpServer: HttpServer): void {
    httpServer.on("upgrade", (req, socket, head) => {
      const url = new URL(req.url || "/", `http://${req.headers.host}`);

      if (url.pathname === DEFAULT_WS_PATH) {
        this.wss.handleUpgrade(req, socket, head, (ws) => {
          this.wss.emit("connection", ws, req);
        });
      } else {
        socket.destroy();
      }
    });

    this.wss.on("connection", (ws: ClientSocket, req) => {
      ws.isAlive = true;
      const clientIp = req.headers["x-forwarded-for"] as string || req.socket.remoteAddress || "unknown";

      if (!this.ipFilter.isAllowed(clientIp)) {
        console.log(`[ws] Connection from ${clientIp} blocked by IP filter`);
        ws.close(1008, "IP address blocked");
        return;
      }

      console.log(`[ws] Client connected from ${clientIp}`);

      ws.on("message", (data) => {
        try {
          const msg: ClientMessage = JSON.parse(data.toString());
          this.handleMessage(ws, msg, clientIp);
        } catch {
          this.send(ws, { type: "tunnel:error", payload: { message: "Invalid message format" } });
        }
      });

      ws.on("close", () => {
        // Close TCP servers for any TCP tunnels owned by this WS
        const allTunnels = this.registry.getAll();
        for (const t of allTunnels) {
          const entry = this.registry.get(t.subdomain);
          if (entry && entry.ws === ws && t.mode === "tcp") {
            this.tcpProxy.closeTunnel(t.subdomain);
          }
        }

        const removed = this.registry.unregisterByWs(ws);
        for (const sub of removed) {
          console.log(`[ws] Tunnel "${sub}" disconnected`);
          this.onEvent?.("tunnel:disconnected", { subdomain: sub });
        }
      });

      ws.on("pong", () => {
        ws.isAlive = true;
      });
    });
  }

  private handleMessage(ws: ClientSocket, msg: ClientMessage, clientIp: string): void {
    switch (msg.type) {
      case "tunnel:register": {
        // Check client key if configured
        if (this.config.clientKey && msg.payload.token !== this.config.clientKey) {
          this.send(ws, { type: "tunnel:error", payload: { message: "Invalid client key. Set your token with: pgate config set token <key>" } });
          return;
        }

        const { subdomain, localPort, mode } = msg.payload;
        const tunnelMode = mode || "http";
        const tunnelId = uuidv4();

        if (tunnelMode === "tcp") {
          // TCP tunnel: allocate a port and start a TCP server
          const tcpResult = this.tcpProxy.createTcpServer(subdomain, ws);
          if ("error" in tcpResult) {
            this.send(ws, { type: "tunnel:error", payload: { message: tcpResult.error } });
            return;
          }

          const tcpPort = tcpResult.port;
          const url = `tcp://${this.config.domain}:${tcpPort}`;

          const result = this.registry.register(subdomain, ws, localPort, tunnelId, clientIp, url, "tcp", tcpPort);
          if ("error" in result) {
            this.tcpProxy.closeTunnel(subdomain);
            this.send(ws, { type: "tunnel:error", payload: { message: result.error } });
          } else {
            console.log(`[ws] TCP tunnel registered: ${subdomain} -> ${clientIp}:${localPort} (port ${tcpPort})`);
            this.send(ws, {
              type: "tunnel:registered",
              payload: { subdomain: result.subdomain, url: result.url, tunnelId: result.tunnelId, tcpPort },
            });
            this.onEvent?.("tunnel:registered", result);
          }
        } else {
          // HTTP tunnel: existing logic
          const protocol = this.config.tls.mode === "none" ? "http" : "https";
          const portSuffix = this.config.tls.mode === "none"
            ? (this.config.httpPort === 80 ? "" : `:${this.config.httpPort}`)
            : (this.config.httpsPort === 443 ? "" : `:${this.config.httpsPort}`);
          const url = `${protocol}://${subdomain}.${this.config.domain}${portSuffix}`;

          const result = this.registry.register(subdomain, ws, localPort, tunnelId, clientIp, url, "http");

          if ("error" in result) {
            this.send(ws, { type: "tunnel:error", payload: { message: result.error } });
          } else {
            console.log(`[ws] Tunnel registered: ${subdomain} -> ${clientIp}:${localPort}`);
            this.send(ws, {
              type: "tunnel:registered",
              payload: { subdomain: result.subdomain, url: result.url, tunnelId: result.tunnelId },
            });
            this.onEvent?.("tunnel:registered", result);
          }
        }
        break;
      }

      case "http:response": {
        // Handled by pending request resolution in the tunnel-router
        break;
      }

      case "tcp:connected": {
        this.tcpProxy.handleClientConnected(msg.payload.connectionId);
        break;
      }

      case "tcp:data": {
        this.tcpProxy.handleClientData(msg.payload.connectionId, msg.payload.data);
        break;
      }

      case "tcp:close": {
        this.tcpProxy.handleClientClose(msg.payload.connectionId);
        break;
      }

      case "ping": {
        this.send(ws, { type: "pong" });
        break;
      }
    }
  }

  send(ws: WebSocket, msg: ServerMessage): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }

  private setupHeartbeat(): void {
    this.heartbeatInterval = setInterval(() => {
      for (const client of this.wss.clients as Set<ClientSocket>) {
        if (!client.isAlive) {
          console.log("[ws] Client heartbeat timeout, terminating");
          client.terminate();
          continue;
        }
        client.isAlive = false;
        client.ping();
      }
    }, HEARTBEAT_INTERVAL_MS);
  }

  close(): void {
    if (this.heartbeatInterval) clearInterval(this.heartbeatInterval);
    this.wss.close();
  }
}
