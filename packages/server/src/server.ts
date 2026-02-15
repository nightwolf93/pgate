import http from "http";
import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import {
  DEFAULT_API_PATH,
  DEFAULT_DASHBOARD_PATH,
} from "@pgate/shared";
import type { ServerConfig } from "./config.js";
import { TunnelRegistry } from "./tunnel-registry.js";
import { WsServer } from "./ws-server.js";
import { TunnelRouter } from "./tunnel-router.js";
import { TcpProxy } from "./tcp-proxy.js";
import { TlsManager } from "./tls-manager.js";
import { IpFilter } from "./ip-filter.js";
import { createDashboardApi } from "./dashboard/api.js";
import { createAuthMiddleware } from "./dashboard/auth.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export class PgateServer {
  private app: express.Application;
  private httpServer: http.Server;
  private httpsServer?: ReturnType<TlsManager["createHttpsServer"]>;
  private registry: TunnelRegistry;
  private wsServer: WsServer;
  private tunnelRouter: TunnelRouter;
  private tcpProxy: TcpProxy;
  private tlsManager: TlsManager;
  private ipFilter: IpFilter;
  private dashboardListeners: Set<(event: string, data: unknown) => void> = new Set();

  constructor(private config: ServerConfig) {
    this.registry = new TunnelRegistry();
    this.tlsManager = new TlsManager(config);
    this.ipFilter = new IpFilter();

    if (config.ipFilterFile) {
      try {
        this.ipFilter.loadFromFile(config.ipFilterFile);
      } catch (err) {
        console.error(`[server] Failed to load IP filter file: ${(err as Error).message}`);
      }
    }

    const onEvent = (event: string, data: unknown) => {
      for (const listener of this.dashboardListeners) {
        listener(event, data);
      }
    };

    this.tcpProxy = new TcpProxy(this.registry, config, this.ipFilter, onEvent);
    this.wsServer = new WsServer(this.registry, config, this.tcpProxy, this.ipFilter, onEvent);
    this.tunnelRouter = new TunnelRouter(this.registry, config, this.ipFilter, onEvent);

    this.app = express();
    this.setupRoutes();
    this.httpServer = http.createServer(this.app);
  }

  private setupRoutes(): void {
    // Dashboard API
    if (this.config.dashboard.enabled) {
      // Auth middleware — only active when --auth-key is set
      if (this.config.authKey) {
        const authMiddleware = createAuthMiddleware(this.config.authKey);
        this.app.use(DEFAULT_API_PATH, authMiddleware);
        console.log("[server] Dashboard auth enabled — use --auth-key value to access");
      }

      this.app.use(DEFAULT_API_PATH, createDashboardApi(this.registry, this.ipFilter, this.tunnelRouter));

      // Serve dashboard static files (always accessible — login page needs to load)
      const dashboardPath = path.resolve(__dirname, "../../dashboard/dist");
      this.app.use(DEFAULT_DASHBOARD_PATH, express.static(dashboardPath));
      this.app.get(`${DEFAULT_DASHBOARD_PATH}/*`, (_req, res) => {
        res.sendFile(path.join(dashboardPath, "index.html"));
      });
    }

    // All other requests go through the tunnel router
    this.app.use(async (req, res, next) => {
      const handled = await this.tunnelRouter.handleRequest(req, res);
      if (!handled) {
        // Request was not for a tunnel subdomain - show landing page
        res.status(200).json({
          name: "pgate",
          version: "0.1.0",
          tunnels: this.registry.size,
        });
      }
    });
  }

  async start(): Promise<void> {
    // Setup WebSocket upgrade handling
    this.wsServer.handleUpgrade(this.httpServer);

    // Start HTTP server
    await new Promise<void>((resolve) => {
      this.httpServer.listen(this.config.httpPort, () => {
        console.log(`[server] HTTP listening on port ${this.config.httpPort}`);
        resolve();
      });
    });

    // Start HTTPS if configured
    if (this.config.tls.mode !== "none") {
      const certs = await this.tlsManager.loadCerts();
      if (certs) {
        this.httpsServer = this.tlsManager.createHttpsServer(certs, this.app);
        this.wsServer.handleUpgrade(this.httpsServer);
        await new Promise<void>((resolve) => {
          this.httpsServer!.listen(this.config.httpsPort, () => {
            console.log(`[server] HTTPS listening on port ${this.config.httpsPort}`);
            resolve();
          });
        });
      }
    }

    console.log(`[server] pgate server started on ${this.config.domain}`);
    console.log(`[server] Dashboard: http://localhost:${this.config.httpPort}${DEFAULT_DASHBOARD_PATH}/`);
    if (this.config.clientKey) {
      console.log("[server] Client auth enabled — clients must use --token or `pgate config set token <key>`");
    }
  }

  addDashboardListener(listener: (event: string, data: unknown) => void): void {
    this.dashboardListeners.add(listener);
  }

  getRegistry(): TunnelRegistry {
    return this.registry;
  }

  disconnectTunnel(subdomain: string): void {
    const entry = this.registry.get(subdomain);
    if (entry) {
      entry.ws.close(1000, "Disconnected by server operator");
    }
  }

  async stop(): Promise<void> {
    this.tcpProxy.cleanup();
    this.wsServer.close();
    await new Promise<void>((resolve) => this.httpServer.close(() => resolve()));
    if (this.httpsServer) {
      await new Promise<void>((resolve) => this.httpsServer!.close(() => resolve()));
    }
    console.log("[server] Shut down cleanly");
  }
}
