export const VERSION = "0.1.0";

export const DEFAULT_HTTP_PORT = 80;
export const DEFAULT_HTTPS_PORT = 443;
export const DEFAULT_WS_PATH = "/_ws";
export const DEFAULT_API_PATH = "/_api";
export const DEFAULT_DASHBOARD_PATH = "/_dashboard";

export const HEARTBEAT_INTERVAL_MS = 30_000;
export const HEARTBEAT_TIMEOUT_MS = 10_000;
export const REQUEST_TIMEOUT_MS = 30_000;
export const RECONNECT_BASE_DELAY_MS = 1_000;
export const RECONNECT_MAX_DELAY_MS = 30_000;

export const RESERVED_SUBDOMAINS = ["www", "api", "admin", "dashboard", "mail", "ftp"];

// TCP tunnel defaults
export const TCP_PORT_RANGE_START = 10000;
export const TCP_PORT_RANGE_END = 10100;
export const TCP_MAX_CONNECTIONS = 100;
export const TCP_IDLE_TIMEOUT_MS = 60_000;
