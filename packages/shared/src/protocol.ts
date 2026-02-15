// ---- Client -> Server Messages ----

export interface TunnelRegisterMessage {
  type: "tunnel:register";
  payload: {
    subdomain: string;
    localPort: number;
    mode?: "http" | "tcp";
    token?: string;
  };
}

export interface HttpResponseMessage {
  type: "http:response";
  payload: {
    requestId: string;
    statusCode: number;
    headers: Record<string, string>;
    body: string; // base64 encoded
  };
}

export interface PingMessage {
  type: "ping";
}

// TCP: client confirmed local socket is open
export interface TcpConnectedMessage {
  type: "tcp:connected";
  payload: {
    connectionId: string;
  };
}

// TCP: data chunk (bidirectional — also in ServerMessage)
export interface TcpDataMessage {
  type: "tcp:data";
  payload: {
    connectionId: string;
    data: string; // base64 encoded raw bytes
  };
}

// TCP: close stream (bidirectional — also in ServerMessage)
export interface TcpCloseMessage {
  type: "tcp:close";
  payload: {
    connectionId: string;
  };
}

export type ClientMessage =
  | TunnelRegisterMessage
  | HttpResponseMessage
  | PingMessage
  | TcpConnectedMessage
  | TcpDataMessage
  | TcpCloseMessage;

// ---- Server -> Client Messages ----

export interface TunnelRegisteredMessage {
  type: "tunnel:registered";
  payload: {
    subdomain: string;
    url: string;
    tunnelId: string;
    tcpPort?: number;
  };
}

export interface TunnelErrorMessage {
  type: "tunnel:error";
  payload: {
    message: string;
  };
}

export interface HttpRequestMessage {
  type: "http:request";
  payload: {
    requestId: string;
    method: string;
    path: string;
    headers: Record<string, string>;
    body: string; // base64 encoded
  };
}

export interface PongMessage {
  type: "pong";
}

// TCP: new external connection arrived
export interface TcpConnectMessage {
  type: "tcp:connect";
  payload: {
    connectionId: string;
    sourceIp: string;
    sourcePort: number;
  };
}

// TCP: connection error
export interface TcpErrorMessage {
  type: "tcp:error";
  payload: {
    connectionId: string;
    message: string;
  };
}

export type ServerMessage =
  | TunnelRegisteredMessage
  | TunnelErrorMessage
  | HttpRequestMessage
  | PongMessage
  | TcpConnectMessage
  | TcpDataMessage
  | TcpCloseMessage
  | TcpErrorMessage;

// ---- Shared types ----

export type ProtocolMessage = ClientMessage | ServerMessage;

export interface TunnelInfo {
  tunnelId: string;
  subdomain: string;
  localPort: number;
  mode: "http" | "tcp";
  url: string;
  tcpPort?: number;
  activeConnections?: number;
  connectedAt: Date;
  clientIp: string;
}

export interface RequestLogEntry {
  requestId: string;
  tunnelId: string;
  subdomain: string;
  method: string;
  path: string;
  statusCode?: number;
  duration?: number;
  timestamp: Date;
  // Inspector data
  requestHeaders: Record<string, string>;
  requestBody: string;         // base64, capped at 256KB decoded
  requestBodySize: number;     // original size in bytes
  responseHeaders: Record<string, string>;
  responseBody: string;        // base64, capped at 256KB decoded
  responseBodySize: number;
  clientIp: string;
  truncated: boolean;          // true if any body was capped
}

export const MAX_BODY_CAPTURE_BYTES = 256 * 1024; // 256KB
