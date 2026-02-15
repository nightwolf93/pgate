import WebSocket from "ws";
import {
  DEFAULT_WS_PATH,
  HEARTBEAT_INTERVAL_MS,
  RECONNECT_BASE_DELAY_MS,
  RECONNECT_MAX_DELAY_MS,
} from "@pgate/shared";
import type { ClientMessage, ServerMessage } from "@pgate/shared";

export type MessageHandler = (msg: ServerMessage) => void;

export class WsClient {
  private ws: WebSocket | null = null;
  private heartbeatInterval: ReturnType<typeof setInterval> | null = null;
  private reconnectDelay = RECONNECT_BASE_DELAY_MS;
  private shouldReconnect = true;
  private messageHandlers: MessageHandler[] = [];
  private connectResolve: (() => void) | null = null;
  private onDisconnect?: () => void;
  private onReconnecting?: (attempt: number) => void;
  private reconnectAttempt = 0;

  constructor(
    private serverUrl: string,
    options?: {
      onDisconnect?: () => void;
      onReconnecting?: (attempt: number) => void;
    },
  ) {
    this.onDisconnect = options?.onDisconnect;
    this.onReconnecting = options?.onReconnecting;
  }

  connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.connectResolve = resolve;
      this.doConnect(reject);
    });
  }

  private doConnect(onFirstError?: (err: Error) => void): void {
    const url = this.serverUrl.replace(/\/$/, "") + DEFAULT_WS_PATH;
    this.ws = new WebSocket(url);

    this.ws.on("open", () => {
      this.reconnectDelay = RECONNECT_BASE_DELAY_MS;
      this.reconnectAttempt = 0;
      this.startHeartbeat();
      if (this.connectResolve) {
        this.connectResolve();
        this.connectResolve = null;
      }
    });

    this.ws.on("message", (data) => {
      try {
        const msg: ServerMessage = JSON.parse(data.toString());
        if (msg.type === "pong") return; // heartbeat response
        for (const handler of this.messageHandlers) {
          handler(msg);
        }
      } catch {
        // ignore malformed messages
      }
    });

    this.ws.on("close", () => {
      this.stopHeartbeat();
      this.onDisconnect?.();
      if (this.shouldReconnect) {
        this.scheduleReconnect();
      }
    });

    this.ws.on("error", (err) => {
      if (onFirstError && this.connectResolve) {
        this.connectResolve = null;
        onFirstError(err);
      }
      // error is followed by close event, reconnect handled there
    });
  }

  private scheduleReconnect(): void {
    this.reconnectAttempt++;
    this.onReconnecting?.(this.reconnectAttempt);

    setTimeout(() => {
      if (this.shouldReconnect) {
        this.doConnect();
      }
    }, this.reconnectDelay);

    this.reconnectDelay = Math.min(this.reconnectDelay * 2, RECONNECT_MAX_DELAY_MS);
  }

  private startHeartbeat(): void {
    this.heartbeatInterval = setInterval(() => {
      this.send({ type: "ping" });
    }, HEARTBEAT_INTERVAL_MS);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
  }

  onMessage(handler: MessageHandler): void {
    this.messageHandlers.push(handler);
  }

  send(msg: ClientMessage): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  disconnect(): void {
    this.shouldReconnect = false;
    this.stopHeartbeat();
    this.ws?.close();
  }
}
