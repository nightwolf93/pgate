import { Router, json } from "express";
import { TunnelRegistry } from "../tunnel-registry.js";
import type { TunnelRouter } from "../tunnel-router.js";
import type { IpFilter } from "../ip-filter.js";

export function createDashboardApi(registry: TunnelRegistry, ipFilter: IpFilter, tunnelRouter: TunnelRouter): Router {
  const router = Router();
  router.use(json());

  // ── Existing endpoints ────────────────────────────────────

  router.get("/tunnels", (_req, res) => {
    res.json(registry.getAll());
  });

  router.get("/tunnels/:subdomain/logs", (req, res) => {
    const { subdomain } = req.params;
    const entry = registry.get(subdomain);
    if (!entry) {
      res.status(404).json({ error: "Tunnel not found" });
      return;
    }
    res.json(registry.getLogs(subdomain));
  });

  router.get("/logs", (_req, res) => {
    res.json(registry.getAllLogs());
  });

  router.get("/stats", (_req, res) => {
    res.json({
      ...registry.getStats(),
      blockedRequests: ipFilter.getBlockedCount(),
    });
  });

  // ── Request inspector ───────────────────────────────────

  router.get("/logs/:requestId", (req, res) => {
    const log = registry.findLog(req.params.requestId);
    if (!log) {
      res.status(404).json({ error: "Request not found" });
      return;
    }
    res.json(log);
  });

  router.post("/logs/:requestId/replay", async (req, res) => {
    const log = registry.findLog(req.params.requestId);
    if (!log) {
      res.status(404).json({ error: "Request not found" });
      return;
    }

    try {
      const result = await tunnelRouter.replayRequest(log);
      res.json(result);
    } catch (err) {
      res.status(502).json({ error: (err as Error).message });
    }
  });

  // ── IP filter: global ─────────────────────────────────────

  router.get("/ip-filter", (_req, res) => {
    res.json(ipFilter.toJSON());
  });

  router.put("/ip-filter/mode", (req, res) => {
    const { mode } = req.body;
    if (mode !== "allowlist" && mode !== "denylist") {
      res.status(400).json({ error: "Mode must be 'allowlist' or 'denylist'" });
      return;
    }
    ipFilter.setMode(mode);
    res.json({ mode });
  });

  router.post("/ip-filter/rules", (req, res) => {
    const { ip, action, note } = req.body;
    if (!ip || (action !== "allow" && action !== "deny")) {
      res.status(400).json({ error: "ip and action ('allow'|'deny') are required" });
      return;
    }
    const rule = ipFilter.addRule({ ip, action, note });
    res.status(201).json(rule);
  });

  router.delete("/ip-filter/rules/:id", (req, res) => {
    const removed = ipFilter.removeRule(req.params.id);
    if (!removed) {
      res.status(404).json({ error: "Rule not found" });
      return;
    }
    res.json({ ok: true });
  });

  // ── IP filter: per-tunnel ─────────────────────────────────

  router.get("/ip-filter/tunnels/:subdomain", (req, res) => {
    const cfg = ipFilter.getTunnelRules(req.params.subdomain);
    res.json(cfg || { mode: "denylist", rules: [] });
  });

  router.put("/ip-filter/tunnels/:subdomain/mode", (req, res) => {
    const { mode } = req.body;
    if (mode !== "allowlist" && mode !== "denylist") {
      res.status(400).json({ error: "Mode must be 'allowlist' or 'denylist'" });
      return;
    }
    ipFilter.setTunnelMode(req.params.subdomain, mode);
    res.json({ mode });
  });

  router.post("/ip-filter/tunnels/:subdomain/rules", (req, res) => {
    const { ip, action, note } = req.body;
    if (!ip || (action !== "allow" && action !== "deny")) {
      res.status(400).json({ error: "ip and action ('allow'|'deny') are required" });
      return;
    }
    const rule = ipFilter.addTunnelRule(req.params.subdomain, { ip, action, note });
    res.status(201).json(rule);
  });

  router.delete("/ip-filter/tunnels/:subdomain/rules/:id", (req, res) => {
    const removed = ipFilter.removeTunnelRule(req.params.subdomain, req.params.id);
    if (!removed) {
      res.status(404).json({ error: "Rule not found" });
      return;
    }
    res.json({ ok: true });
  });

  router.delete("/ip-filter/tunnels/:subdomain", (req, res) => {
    ipFilter.removeTunnelRules(req.params.subdomain);
    res.json({ ok: true });
  });

  return router;
}
