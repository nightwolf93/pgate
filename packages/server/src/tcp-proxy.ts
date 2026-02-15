import net from "net";
import { v4 as uuidv4 } from "uuid";
import { WebSocket } from "ws";
import { TCP_MAX_CONNECTIONS, TCP_IDLE_TIMEOUT_MS } from "@pgate/shared";
import type { ServerMessage } from "@pgate/shared";
import { TunnelRegistry } from "./tunnel-registry.js";
import type { IpFilter } from "./ip-filter.js";
import type { ServerConfig } from "./config.js";

interface ConnectionState {
  connectionId: string;
  subdomain: string;
  socket: net.Socket;
  bytesIn: number;
  bytesOut: number;
  idleTimer: ReturnType<typeof setTimeout>;
}

export class TcpProxy {
  private tcpServers = new Map<string, net.Server>();
  private connections = new Map<string, ConnectionState>();
  private allocatedPorts = new Set<number>();

  constructor(
    private registry: TunnelRegistry,
    private config: ServerConfig,
    private ipFilter: IpFilter,
    private onEvent?: (event: string, data: unknown) => void,
  ) {}

  /**
   * Allocate the next free port from the configured range.
   */
  private allocatePort(): number | null {
    const { start, end } = this.config.tcpPortRange;
    for (let port = start; port <= end; port++) {
      if (!this.allocatedPorts.has(port)) {
        return port;
      }
    }
    return null;
  }

  /**
   * Create a TCP server for a tunnel. Returns the allocated port or an error.
   */
  createTcpServer(subdomain: string, ws: WebSocket): { port: number } | { error: string } {
    const port = this.allocatePort();
    if (port === null) {
      return { error: "No TCP ports available. All ports in the configured range are in use." };
    }

    const server = net.createServer((socket) => {
      this.handleIncomingConnection(socket, subdomain, ws);
    });

    server.on("error", (err) => {
      console.error(`[tcp] Server error on port ${port} for "${subdomain}":`, err.message);
      this.closeTunnel(subdomain);
    });

    server.listen(port, "0.0.0.0", () => {
      console.log(`[tcp] Listening on port ${port} for tunnel "${subdomain}"`);
    });

    this.tcpServers.set(subdomain, server);
    this.allocatedPorts.add(port);

    return { port };
  }

  /**
   * Handle a new TCP connection from an external client.
   */
  private handleIncomingConnection(socket: net.Socket, subdomain: string, ws: WebSocket): void {
    const entry = this.registry.get(subdomain);
    if (!entry || entry.info.mode !== "tcp") {
      socket.destroy();
      return;
    }

    // Enforce connection limit
    if (entry.activeConnections >= TCP_MAX_CONNECTIONS) {
      socket.destroy();
      return;
    }

    const sourceIp = socket.remoteAddress || "unknown";
    const sourcePort = socket.remotePort || 0;

    if (!this.ipFilter.isAllowed(sourceIp, subdomain)) {
      console.log(`[tcp] Connection from ${sourceIp}:${sourcePort} blocked by IP filter → "${subdomain}"`);
      socket.destroy();
      return;
    }

    const connectionId = uuidv4();

    console.log(`[tcp] New connection ${connectionId.slice(0, 8)} from ${sourceIp}:${sourcePort} → "${subdomain}"`);

    this.registry.incrementConnections(subdomain);

    // Set up idle timeout
    const idleTimer = setTimeout(() => {
      console.log(`[tcp] Connection ${connectionId.slice(0, 8)} idle timeout`);
      this.cleanupConnection(connectionId);
    }, TCP_IDLE_TIMEOUT_MS);

    const conn: ConnectionState = {
      connectionId,
      subdomain,
      socket,
      bytesIn: 0,
      bytesOut: 0,
      idleTimer,
    };
    this.connections.set(connectionId, conn);

    // Tell the tunnel client about this new connection
    this.sendToWs(ws, {
      type: "tcp:connect",
      payload: { connectionId, sourceIp, sourcePort },
    });

    // Forward incoming TCP data to the tunnel client
    socket.on("data", (chunk: Buffer) => {
      conn.bytesIn += chunk.length;
      this.registry.recordBandwidth(chunk.length, 0);

      // Reset idle timer
      clearTimeout(conn.idleTimer);
      conn.idleTimer = setTimeout(() => {
        this.cleanupConnection(connectionId);
      }, TCP_IDLE_TIMEOUT_MS);

      if (ws.readyState === WebSocket.OPEN) {
        this.sendToWs(ws, {
          type: "tcp:data",
          payload: { connectionId, data: chunk.toString("base64") },
        });
      }
    });

    socket.on("end", () => {
      this.sendToWs(ws, { type: "tcp:close", payload: { connectionId } });
      this.cleanupConnection(connectionId);
    });

    socket.on("error", (err) => {
      console.error(`[tcp] Socket error ${connectionId.slice(0, 8)}:`, err.message);
      this.sendToWs(ws, { type: "tcp:close", payload: { connectionId } });
      this.cleanupConnection(connectionId);
    });

    socket.on("close", () => {
      // Ensure cleanup even if end/error didn't fire
      if (this.connections.has(connectionId)) {
        this.cleanupConnection(connectionId);
      }
    });

    this.onEvent?.("tcp:connection", { subdomain, connectionId, sourceIp, sourcePort });
  }

  /**
   * Client acknowledged the connection — nothing else to do in this implementation
   * since we start forwarding data immediately.
   */
  handleClientConnected(_connectionId: string): void {
    // Connection is already set up; client is ready.
  }

  /**
   * Client sent TCP data back — write it to the external socket.
   */
  handleClientData(connectionId: string, data: string): void {
    const conn = this.connections.get(connectionId);
    if (!conn) return;

    const buffer = Buffer.from(data, "base64");
    conn.bytesOut += buffer.length;
    this.registry.recordBandwidth(0, buffer.length);

    // Reset idle timer
    clearTimeout(conn.idleTimer);
    conn.idleTimer = setTimeout(() => {
      this.cleanupConnection(connectionId);
    }, TCP_IDLE_TIMEOUT_MS);

    if (!conn.socket.destroyed) {
      conn.socket.write(buffer);
    }
  }

  /**
   * Client closed the connection — close our end.
   */
  handleClientClose(connectionId: string): void {
    this.cleanupConnection(connectionId);
  }

  /**
   * Clean up a single TCP connection.
   */
  private cleanupConnection(connectionId: string): void {
    const conn = this.connections.get(connectionId);
    if (!conn) return;

    this.connections.delete(connectionId);
    clearTimeout(conn.idleTimer);

    if (!conn.socket.destroyed) {
      conn.socket.destroy();
    }

    this.registry.decrementConnections(conn.subdomain);

    console.log(
      `[tcp] Connection ${connectionId.slice(0, 8)} closed (↓${formatBytes(conn.bytesIn)} ↑${formatBytes(conn.bytesOut)})`,
    );
  }

  /**
   * Close all TCP resources for a tunnel (called when WS disconnects).
   */
  closeTunnel(subdomain: string): void {
    // Close all connections belonging to this tunnel
    for (const [connId, conn] of this.connections) {
      if (conn.subdomain === subdomain) {
        this.cleanupConnection(connId);
      }
    }

    // Close the TCP server
    const server = this.tcpServers.get(subdomain);
    if (server) {
      const entry = this.registry.get(subdomain);
      const port = entry?.info.tcpPort;
      server.close();
      this.tcpServers.delete(subdomain);
      if (port !== undefined) {
        this.allocatedPorts.delete(port);
      }
      console.log(`[tcp] Server for "${subdomain}" closed (port ${port})`);
    }
  }

  /**
   * Shut down all TCP servers and connections (server shutdown).
   */
  cleanup(): void {
    for (const [connId] of this.connections) {
      this.cleanupConnection(connId);
    }
    for (const [subdomain, server] of this.tcpServers) {
      server.close();
      this.tcpServers.delete(subdomain);
    }
    this.allocatedPorts.clear();
  }

  private sendToWs(ws: WebSocket, msg: ServerMessage): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
}
