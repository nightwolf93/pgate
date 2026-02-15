import fs from "fs";
import path from "path";
import https from "https";
import type { ServerConfig } from "./config.js";

export interface TlsCerts {
  key: string;
  cert: string;
}

export class TlsManager {
  constructor(private config: ServerConfig) {}

  async loadCerts(): Promise<TlsCerts | null> {
    if (this.config.tls.mode === "none") return null;

    if (this.config.tls.mode === "manual") {
      return this.loadManualCerts();
    }

    // auto mode - try to load existing certs, or generate new ones
    const certDir = this.config.tls.certPath;
    const certFile = path.join(certDir, "fullchain.pem");
    const keyFile = path.join(certDir, "privkey.pem");

    if (fs.existsSync(certFile) && fs.existsSync(keyFile)) {
      return {
        cert: fs.readFileSync(certFile, "utf-8"),
        key: fs.readFileSync(keyFile, "utf-8"),
      };
    }

    // ACME/Let's Encrypt auto-generation would go here
    console.warn("[tls] Auto mode: no existing certs found. Use manual mode or set up ACME.");
    return null;
  }

  private loadManualCerts(): TlsCerts | null {
    const { certFile, keyFile } = this.config.tls;
    if (!certFile || !keyFile) {
      console.error("[tls] Manual mode requires certFile and keyFile in config");
      return null;
    }

    if (!fs.existsSync(certFile) || !fs.existsSync(keyFile)) {
      console.error(`[tls] Certificate files not found: ${certFile}, ${keyFile}`);
      return null;
    }

    return {
      cert: fs.readFileSync(certFile, "utf-8"),
      key: fs.readFileSync(keyFile, "utf-8"),
    };
  }

  createHttpsServer(certs: TlsCerts, requestHandler: (req: any, res: any) => void): https.Server {
    return https.createServer({ key: certs.key, cert: certs.cert }, requestHandler);
  }
}
