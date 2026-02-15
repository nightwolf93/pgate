import {
  DEFAULT_WS_PATH,
  DEFAULT_API_PATH,
  DEFAULT_DASHBOARD_PATH,
} from "@pgate/shared";
import type { Env } from "./types.js";
import { extractSubdomain } from "./utils.js";

export type RouteResult =
  | { kind: "websocket" }
  | { kind: "api"; apiPath: string }
  | { kind: "dashboard" }
  | { kind: "tunnel_proxy"; subdomain: string }
  | { kind: "landing" };

export function routeRequest(request: Request, env: Env): RouteResult {
  const url = new URL(request.url);
  const hostname = url.hostname;
  const pathname = url.pathname;

  const subdomain = extractSubdomain(hostname, env.PGATE_DOMAIN);

  if (!subdomain) {
    // Base domain — route by path
    if (pathname === DEFAULT_WS_PATH) {
      return { kind: "websocket" };
    }
    if (pathname.startsWith(DEFAULT_API_PATH)) {
      const apiPath = pathname.slice(DEFAULT_API_PATH.length) || "/";
      return { kind: "api", apiPath };
    }
    if (pathname.startsWith(DEFAULT_DASHBOARD_PATH)) {
      return { kind: "dashboard" };
    }
    return { kind: "landing" };
  }

  return { kind: "tunnel_proxy", subdomain };
}
