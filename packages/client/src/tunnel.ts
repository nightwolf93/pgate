import { WsClient } from "./ws-client.js";
import { forwardRequest } from "./http-proxy.js";
import { TcpConnectionManager } from "./tcp-proxy.js";
import { printBanner, printBannerTcp, logRequest, logTcpConnection, printError, printInfo } from "./ui.js";
import type { ServerMessage, HttpRequestMessage, TcpConnectMessage, TcpDataMessage } from "@pgate/shared";

interface TunnelOptions {
  mode?: "http" | "tcp";
  localPort: number;
  subdomain: string;
  serverUrl: string;
  token?: string;
}

export async function startTunnel(opts: TunnelOptions): Promise<void> {
  const { localPort, subdomain, serverUrl, token, mode = "http" } = opts;

  printInfo(`Connecting to ${serverUrl}...`);

  let tcpManager: TcpConnectionManager | undefined;

  const client = new WsClient(serverUrl, {
    onDisconnect: () => {
      printInfo("Disconnected from server");
      // Close all TCP connections on disconnect — they can't survive reconnect
      tcpManager?.closeAll();
    },
    onReconnecting: (attempt) => printInfo(`Reconnecting (attempt ${attempt})...`),
  });

  // Graceful shutdown
  const shutdown = () => {
    printInfo("\nShutting down...");
    tcpManager?.closeAll();
    client.disconnect();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);

  try {
    await client.connect();
  } catch (err) {
    printError(`Could not connect to server: ${(err as Error).message}`);
    process.exit(1);
  }

  // Create TCP manager if in TCP mode
  if (mode === "tcp") {
    tcpManager = new TcpConnectionManager(localPort, client, logTcpConnection);
  }

  // Register the tunnel
  client.send({
    type: "tunnel:register",
    payload: {
      subdomain,
      localPort,
      mode,
      token,
    },
  });

  // Handle incoming messages
  client.onMessage(async (msg: ServerMessage) => {
    switch (msg.type) {
      case "tunnel:registered": {
        if (mode === "tcp") {
          printBannerTcp(msg.payload.url, localPort);
        } else {
          printBanner(msg.payload.url, localPort);
        }
        break;
      }

      case "tunnel:error": {
        printError(msg.payload.message);
        client.disconnect();
        process.exit(1);
        break;
      }

      case "http:request": {
        const startTime = Date.now();
        const response = await forwardRequest(msg as HttpRequestMessage, localPort);
        const duration = Date.now() - startTime;

        logRequest(
          msg.payload.method,
          msg.payload.path,
          response.payload.statusCode,
          duration,
        );

        client.send(response);
        break;
      }

      // TCP messages
      case "tcp:connect": {
        tcpManager?.handleConnect(msg as TcpConnectMessage);
        break;
      }

      case "tcp:data": {
        tcpManager?.handleData(msg as TcpDataMessage);
        break;
      }

      case "tcp:close": {
        tcpManager?.handleClose(msg.payload.connectionId);
        break;
      }

      case "tcp:error": {
        printError(`TCP error [${msg.payload.connectionId.slice(0, 8)}]: ${msg.payload.message}`);
        tcpManager?.handleClose(msg.payload.connectionId);
        break;
      }
    }
  });
}
