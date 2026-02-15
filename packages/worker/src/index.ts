import { DEFAULT_API_PATH } from "@pgate/shared";
import { TunnelManager } from "./tunnel-manager.js";
import { routeRequest } from "./router.js";
import { requestBodyToBase64, headersToRecord } from "./utils.js";
import type { Env } from "./types.js";

export { TunnelManager };

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const route = routeRequest(request, env);

    switch (route.kind) {
      case "websocket": {
        // Forward WebSocket upgrade to the single Durable Object instance
        const id = env.TUNNEL_MANAGER.idFromName("singleton");
        const stub = env.TUNNEL_MANAGER.get(id);
        return stub.fetch(request);
      }

      case "tunnel_proxy": {
        // Serialize the inbound HTTP request and forward to DO for proxying
        const id = env.TUNNEL_MANAGER.idFromName("singleton");
        const stub = env.TUNNEL_MANAGER.get(id);

        const body = await requestBodyToBase64(request);
        const url = new URL(request.url);

        const proxyPayload = {
          requestId: crypto.randomUUID(),
          method: request.method,
          path: url.pathname + url.search,
          headers: headersToRecord(request.headers),
          body,
          subdomain: route.subdomain,
        };

        const doRequest = new Request("https://do/_internal/proxy", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(proxyPayload),
        });

        return stub.fetch(doRequest);
      }

      case "api": {
        // Forward API requests to the DO for dashboard data
        const id = env.TUNNEL_MANAGER.idFromName("singleton");
        const stub = env.TUNNEL_MANAGER.get(id);

        const doRequest = new Request(
          `https://do/_internal/api${route.apiPath}`,
          { method: request.method, headers: request.headers },
        );

        return stub.fetch(doRequest);
      }

      case "dashboard": {
        // Serve the Vue SPA from static assets
        return env.ASSETS.fetch(request);
      }

      case "landing": {
        // Serve the landing page from static assets, or return a simple JSON response
        const url = new URL(request.url);
        if (url.pathname === "/" || url.pathname === "") {
          // Try to serve from assets first (if an index.html exists)
          const assetsResponse = await env.ASSETS.fetch(request);
          if (assetsResponse.status !== 404) {
            return assetsResponse;
          }
        }

        return new Response(
          JSON.stringify({
            name: "pgate",
            version: "0.1.0",
            description: "Open-source tunnel gateway — Cloudflare Workers edition",
            docs: `https://${env.PGATE_DOMAIN}${DEFAULT_API_PATH}`,
          }),
          {
            headers: { "Content-Type": "application/json" },
          },
        );
      }
    }
  },
};
