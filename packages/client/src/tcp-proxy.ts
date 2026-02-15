import net from "net";
import type { WsClient } from "./ws-client.js";
import type { TcpConnectMessage, TcpDataMessage } from "@pgate/shared";

interface LocalConnection {
  socket: net.Socket;
  sourceIp: string;
  sourcePort: number;
  bytesIn: number;
  bytesOut: number;
  connectedAt: number;
}

export class TcpConnectionManager {
  private connections = new Map<string, LocalConnection>();

  constructor(
    private localPort: number,
    private wsClient: WsClient,
    private onConnection?: (sourceIp: string, sourcePort: number, event: "connected" | "closed", duration?: number, bytesIn?: number, bytesOut?: number) => void,
  ) {}

  /**
   * Server notified us of a new external TCP connection — open a local socket.
   */
  handleConnect(msg: TcpConnectMessage): void {
    const { connectionId, sourceIp, sourcePort } = msg.payload;

    const socket = new net.Socket();

    const conn: LocalConnection = {
      socket,
      sourceIp,
      sourcePort,
      bytesIn: 0,
      bytesOut: 0,
      connectedAt: Date.now(),
    };
    this.connections.set(connectionId, conn);

    socket.connect(this.localPort, "127.0.0.1", () => {
      // Tell the server we're ready
      this.wsClient.send({ type: "tcp:connected", payload: { connectionId } });
      this.onConnection?.(sourceIp, sourcePort, "connected");
    });

    // Forward local data back to server
    socket.on("data", (chunk: Buffer) => {
      conn.bytesOut += chunk.length;
      this.wsClient.send({
        type: "tcp:data",
        payload: { connectionId, data: chunk.toString("base64") },
      });
    });

    socket.on("end", () => {
      this.wsClient.send({ type: "tcp:close", payload: { connectionId } });
      this.cleanup(connectionId);
    });

    socket.on("error", (err) => {
      // Local service not reachable or connection error
      this.wsClient.send({ type: "tcp:close", payload: { connectionId } });
      this.cleanup(connectionId);
    });

    socket.on("close", () => {
      if (this.connections.has(connectionId)) {
        this.cleanup(connectionId);
      }
    });
  }

  /**
   * Server sent TCP data — write it to the local socket.
   */
  handleData(msg: TcpDataMessage): void {
    const conn = this.connections.get(msg.payload.connectionId);
    if (!conn) return;

    const buffer = Buffer.from(msg.payload.data, "base64");
    conn.bytesIn += buffer.length;

    if (!conn.socket.destroyed) {
      conn.socket.write(buffer);
    }
  }

  /**
   * Server closed the connection — close our local socket.
   */
  handleClose(connectionId: string): void {
    this.cleanup(connectionId);
  }

  /**
   * Close all connections (called on WS disconnect or shutdown).
   */
  closeAll(): void {
    for (const [connId] of this.connections) {
      this.cleanup(connId);
    }
  }

  private cleanup(connectionId: string): void {
    const conn = this.connections.get(connectionId);
    if (!conn) return;

    this.connections.delete(connectionId);

    if (!conn.socket.destroyed) {
      conn.socket.destroy();
    }

    const duration = Date.now() - conn.connectedAt;
    this.onConnection?.(conn.sourceIp, conn.sourcePort, "closed", duration, conn.bytesIn, conn.bytesOut);
  }
}
