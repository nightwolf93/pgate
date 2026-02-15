import "dotenv/config";
import { parseArgs } from "node:util";

export interface ServerConfig {
  httpPort: number;
  httpsPort: number;
  domain: string;
  tls: {
    mode: "auto" | "manual" | "none";
    email: string;
    certPath: string;
    dnsProvider: string;
    dnsApiToken: string;
    certFile?: string;
    keyFile?: string;
  };
  dashboard: {
    enabled: boolean;
    password: string;
  };
  authKey?: string;
  clientKey?: string;
  tcpPortRange: {
    start: number;
    end: number;
  };
  tui: boolean;
  ipFilterFile?: string;
  log: {
    level: "debug" | "info" | "warn" | "error";
  };
}

function parseCliArgs(): { authKey?: string; clientKey?: string; tui?: boolean } {
  try {
    const { values } = parseArgs({
      options: {
        "auth-key": { type: "string" },
        "client-key": { type: "string" },
        "tui": { type: "boolean" },
      },
      strict: false,
      allowPositionals: true,
    });
    return {
      authKey: values["auth-key"] as string | undefined,
      clientKey: values["client-key"] as string | undefined,
      tui: values["tui"] as boolean | undefined,
    };
  } catch {
    return {};
  }
}

export function loadConfig(): ServerConfig {
  const cli = parseCliArgs();

  return {
    httpPort: parseInt(process.env.PGATE_HTTP_PORT || "3100", 10),
    httpsPort: parseInt(process.env.PGATE_HTTPS_PORT || "3101", 10),
    domain: process.env.PGATE_DOMAIN || "localhost",
    tls: {
      mode: (process.env.PGATE_TLS_MODE as ServerConfig["tls"]["mode"]) || "none",
      email: process.env.PGATE_TLS_EMAIL || "",
      certPath: process.env.PGATE_TLS_CERT_PATH || "./certs",
      dnsProvider: process.env.PGATE_DNS_PROVIDER || "",
      dnsApiToken: process.env.PGATE_DNS_API_TOKEN || "",
      certFile: process.env.PGATE_TLS_CERT_FILE,
      keyFile: process.env.PGATE_TLS_KEY_FILE,
    },
    dashboard: {
      enabled: process.env.PGATE_DASHBOARD_ENABLED !== "false",
      password: process.env.PGATE_DASHBOARD_PASSWORD || "",
    },
    authKey: cli.authKey || process.env.PGATE_AUTH_KEY || undefined,
    clientKey: cli.clientKey || process.env.PGATE_CLIENT_KEY || undefined,
    tui: cli.tui ?? false,
    tcpPortRange: {
      start: parseInt(process.env.PGATE_TCP_PORT_START || "10000", 10),
      end: parseInt(process.env.PGATE_TCP_PORT_END || "10100", 10),
    },
    ipFilterFile: process.env.PGATE_IP_FILTER_FILE || undefined,
    log: {
      level: (process.env.PGATE_LOG_LEVEL as ServerConfig["log"]["level"]) || "info",
    },
  };
}
