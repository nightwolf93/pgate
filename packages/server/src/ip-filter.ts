import { readFileSync, writeFileSync } from "fs";
import { v4 as uuidv4 } from "uuid";

export interface IpRule {
  id: string;
  ip: string;
  action: "allow" | "deny";
  note?: string;
  createdAt: string;
}

export interface TunnelFilterConfig {
  mode: "allowlist" | "denylist";
  rules: IpRule[];
}

export interface IpFilterConfig {
  mode: "allowlist" | "denylist";
  rules: IpRule[];
  tunnelRules: Record<string, TunnelFilterConfig>;
}

interface ParsedCidr {
  network: bigint;
  mask: bigint;
  bits: number;
}

export class IpFilter {
  private mode: "allowlist" | "denylist";
  private rules: IpRule[];
  private tunnelRules: Map<string, TunnelFilterConfig>;
  private blockedCount = 0;

  constructor(config?: IpFilterConfig) {
    this.mode = config?.mode ?? "denylist";
    this.rules = config?.rules ?? [];
    this.tunnelRules = new Map();
    if (config?.tunnelRules) {
      for (const [sub, cfg] of Object.entries(config.tunnelRules)) {
        this.tunnelRules.set(sub, { mode: cfg.mode, rules: [...cfg.rules] });
      }
    }
  }

  // ── Core check ────────────────────────────────────────────

  isAllowed(ip: string, subdomain?: string): boolean {
    const normalized = this.normalizeIp(ip);

    // Per-tunnel rules take priority
    if (subdomain) {
      const tunnelCfg = this.tunnelRules.get(subdomain);
      if (tunnelCfg && tunnelCfg.rules.length > 0) {
        const result = this.evaluate(normalized, tunnelCfg.rules, tunnelCfg.mode);
        if (!result) this.blockedCount++;
        return result;
      }
    }

    // Global rules
    if (this.rules.length === 0) return true;
    const result = this.evaluate(normalized, this.rules, this.mode);
    if (!result) this.blockedCount++;
    return result;
  }

  private evaluate(ip: string, rules: IpRule[], mode: "allowlist" | "denylist"): boolean {
    // Walk rules in order — first match wins
    for (const rule of rules) {
      if (this.matchIp(ip, rule.ip)) {
        return rule.action === "allow";
      }
    }
    // No rule matched — default depends on mode
    return mode === "denylist"; // denylist default = allow; allowlist default = deny
  }

  // ── Global rule management ────────────────────────────────

  addRule(rule: { ip: string; action: "allow" | "deny"; note?: string }): IpRule {
    const newRule: IpRule = {
      id: uuidv4(),
      ip: rule.ip,
      action: rule.action,
      note: rule.note,
      createdAt: new Date().toISOString(),
    };
    this.rules.push(newRule);
    return newRule;
  }

  removeRule(id: string): boolean {
    const idx = this.rules.findIndex((r) => r.id === id);
    if (idx === -1) return false;
    this.rules.splice(idx, 1);
    return true;
  }

  getRules(): IpRule[] {
    return [...this.rules];
  }

  getMode(): "allowlist" | "denylist" {
    return this.mode;
  }

  setMode(mode: "allowlist" | "denylist"): void {
    this.mode = mode;
  }

  getBlockedCount(): number {
    return this.blockedCount;
  }

  // ── Per-tunnel rule management ────────────────────────────

  addTunnelRule(subdomain: string, rule: { ip: string; action: "allow" | "deny"; note?: string }): IpRule {
    let cfg = this.tunnelRules.get(subdomain);
    if (!cfg) {
      cfg = { mode: "denylist", rules: [] };
      this.tunnelRules.set(subdomain, cfg);
    }
    const newRule: IpRule = {
      id: uuidv4(),
      ip: rule.ip,
      action: rule.action,
      note: rule.note,
      createdAt: new Date().toISOString(),
    };
    cfg.rules.push(newRule);
    return newRule;
  }

  removeTunnelRule(subdomain: string, id: string): boolean {
    const cfg = this.tunnelRules.get(subdomain);
    if (!cfg) return false;
    const idx = cfg.rules.findIndex((r) => r.id === id);
    if (idx === -1) return false;
    cfg.rules.splice(idx, 1);
    return true;
  }

  getTunnelRules(subdomain: string): TunnelFilterConfig | null {
    return this.tunnelRules.get(subdomain) ?? null;
  }

  setTunnelMode(subdomain: string, mode: "allowlist" | "denylist"): void {
    let cfg = this.tunnelRules.get(subdomain);
    if (!cfg) {
      cfg = { mode, rules: [] };
      this.tunnelRules.set(subdomain, cfg);
    } else {
      cfg.mode = mode;
    }
  }

  removeTunnelRules(subdomain: string): void {
    this.tunnelRules.delete(subdomain);
  }

  getAllTunnelRules(): Record<string, TunnelFilterConfig> {
    const result: Record<string, TunnelFilterConfig> = {};
    for (const [sub, cfg] of this.tunnelRules) {
      result[sub] = { mode: cfg.mode, rules: [...cfg.rules] };
    }
    return result;
  }

  // ── Persistence ───────────────────────────────────────────

  loadFromFile(filePath: string): void {
    const raw = readFileSync(filePath, "utf-8");
    const data = JSON.parse(raw) as Partial<IpFilterConfig>;

    if (data.mode === "allowlist" || data.mode === "denylist") {
      this.mode = data.mode;
    }

    if (Array.isArray(data.rules)) {
      this.rules = data.rules.map((r) => ({
        id: r.id || uuidv4(),
        ip: r.ip,
        action: r.action,
        note: r.note,
        createdAt: r.createdAt || new Date().toISOString(),
      }));
    }

    if (data.tunnelRules && typeof data.tunnelRules === "object") {
      this.tunnelRules.clear();
      for (const [sub, cfg] of Object.entries(data.tunnelRules)) {
        this.tunnelRules.set(sub, {
          mode: cfg.mode || "denylist",
          rules: (cfg.rules || []).map((r) => ({
            id: r.id || uuidv4(),
            ip: r.ip,
            action: r.action,
            note: r.note,
            createdAt: r.createdAt || new Date().toISOString(),
          })),
        });
      }
    }

    console.log(`[ip-filter] Loaded ${this.rules.length} global rules from ${filePath}`);
  }

  saveToFile(filePath: string): void {
    writeFileSync(filePath, JSON.stringify(this.toJSON(), null, 2), "utf-8");
  }

  toJSON(): IpFilterConfig {
    const tunnelRules: Record<string, TunnelFilterConfig> = {};
    for (const [sub, cfg] of this.tunnelRules) {
      tunnelRules[sub] = { mode: cfg.mode, rules: [...cfg.rules] };
    }
    return {
      mode: this.mode,
      rules: [...this.rules],
      tunnelRules,
    };
  }

  // ── IP matching internals ─────────────────────────────────

  private matchIp(ip: string, pattern: string): boolean {
    // CIDR notation: 10.0.0.0/8
    if (pattern.includes("/")) {
      return this.matchCidr(ip, pattern);
    }
    // Wildcard notation: 192.168.*.*
    if (pattern.includes("*")) {
      return this.matchWildcard(ip, pattern);
    }
    // Exact match
    return this.normalizeIp(ip) === this.normalizeIp(pattern);
  }

  private matchCidr(ip: string, cidr: string): boolean {
    try {
      const parsed = this.parseCidr(cidr);
      const ipBigInt = this.ipToBigInt(ip);
      return (ipBigInt & parsed.mask) === parsed.network;
    } catch {
      return false;
    }
  }

  private matchWildcard(ip: string, pattern: string): boolean {
    // Convert wildcard pattern to regex
    const escapedPattern = pattern
      .split(".")
      .map((seg) => (seg === "*" ? "\\d+" : seg.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")))
      .join("\\.");
    const regex = new RegExp(`^${escapedPattern}$`);
    return regex.test(ip);
  }

  private parseCidr(cidr: string): ParsedCidr {
    const [addr, bitsStr] = cidr.split("/");
    const bits = parseInt(bitsStr, 10);
    const isV6 = addr.includes(":");
    const totalBits = isV6 ? 128 : 32;

    if (bits < 0 || bits > totalBits) {
      throw new Error(`Invalid CIDR prefix length: ${bits}`);
    }

    const ipBigInt = this.ipToBigInt(addr);
    const mask = bits === 0 ? 0n : ((1n << BigInt(totalBits)) - 1n) << BigInt(totalBits - bits);
    const network = ipBigInt & mask;

    return { network, mask, bits };
  }

  private ipToBigInt(ip: string): bigint {
    const normalized = this.normalizeIp(ip);

    if (normalized.includes(":")) {
      // IPv6
      return this.ipv6ToBigInt(normalized);
    }

    // IPv4
    const parts = normalized.split(".").map(Number);
    if (parts.length !== 4 || parts.some((p) => isNaN(p) || p < 0 || p > 255)) {
      throw new Error(`Invalid IPv4: ${ip}`);
    }
    return (BigInt(parts[0]) << 24n) | (BigInt(parts[1]) << 16n) | (BigInt(parts[2]) << 8n) | BigInt(parts[3]);
  }

  private ipv6ToBigInt(ip: string): bigint {
    // Expand :: notation
    let expanded = ip;
    if (expanded.includes("::")) {
      const parts = expanded.split("::");
      const left = parts[0] ? parts[0].split(":") : [];
      const right = parts[1] ? parts[1].split(":") : [];
      const missing = 8 - left.length - right.length;
      const middle = Array(missing).fill("0");
      expanded = [...left, ...middle, ...right].join(":");
    }

    const groups = expanded.split(":");
    if (groups.length !== 8) {
      throw new Error(`Invalid IPv6: ${ip}`);
    }

    let result = 0n;
    for (const group of groups) {
      result = (result << 16n) | BigInt(parseInt(group || "0", 16));
    }
    return result;
  }

  normalizeIp(ip: string): string {
    // Strip IPv6-mapped IPv4 prefix
    if (ip.startsWith("::ffff:")) {
      const v4 = ip.slice(7);
      if (/^\d+\.\d+\.\d+\.\d+$/.test(v4)) {
        return v4;
      }
    }
    // Strip bracket notation [::1] → ::1
    if (ip.startsWith("[") && ip.endsWith("]")) {
      return ip.slice(1, -1);
    }
    return ip;
  }
}
