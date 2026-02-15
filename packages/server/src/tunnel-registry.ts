import { WebSocket } from "ws";
import type { TunnelInfo, RequestLogEntry } from "@pgate/shared";
import { RESERVED_SUBDOMAINS } from "@pgate/shared";

export interface BandwidthSample {
  timestamp: number;
  bytesIn: number;
  bytesOut: number;
}

export interface TunnelEntry {
  info: TunnelInfo;
  ws: WebSocket;
  logs: RequestLogEntry[];
  activeConnections: number;
}

export class TunnelRegistry {
  private tunnels = new Map<string, TunnelEntry>();
  private startTime = Date.now();
  private totalBytesIn = 0;
  private totalBytesOut = 0;
  private totalConnections = 0;
  private bandwidthSamples: BandwidthSample[] = [];

  register(
    subdomain: string,
    ws: WebSocket,
    localPort: number,
    tunnelId: string,
    clientIp: string,
    url: string,
    mode: "http" | "tcp" = "http",
    tcpPort?: number,
  ): TunnelInfo | { error: string } {
    const normalized = subdomain.toLowerCase();

    if (RESERVED_SUBDOMAINS.includes(normalized)) {
      return { error: `Subdomain "${normalized}" is reserved` };
    }

    if (!/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(normalized)) {
      return { error: `Invalid subdomain "${subdomain}". Use only lowercase alphanumeric and hyphens.` };
    }

    if (this.tunnels.has(normalized)) {
      return { error: `Subdomain "${normalized}" is already taken` };
    }

    const info: TunnelInfo = {
      tunnelId,
      subdomain: normalized,
      localPort,
      mode,
      url,
      tcpPort,
      activeConnections: 0,
      connectedAt: new Date(),
      clientIp,
    };

    this.tunnels.set(normalized, { info, ws, logs: [], activeConnections: 0 });
    return info;
  }

  unregister(subdomain: string): void {
    this.tunnels.delete(subdomain.toLowerCase());
  }

  unregisterByWs(ws: WebSocket): string[] {
    const removed: string[] = [];
    for (const [subdomain, entry] of this.tunnels) {
      if (entry.ws === ws) {
        this.tunnels.delete(subdomain);
        removed.push(subdomain);
      }
    }
    return removed;
  }

  get(subdomain: string): TunnelEntry | undefined {
    return this.tunnels.get(subdomain.toLowerCase());
  }

  getAll(): TunnelInfo[] {
    return Array.from(this.tunnels.values()).map((e) => e.info);
  }

  incrementConnections(subdomain: string): void {
    const entry = this.tunnels.get(subdomain.toLowerCase());
    if (entry) {
      entry.activeConnections++;
      entry.info.activeConnections = entry.activeConnections;
      this.totalConnections++;
    }
  }

  decrementConnections(subdomain: string): void {
    const entry = this.tunnels.get(subdomain.toLowerCase());
    if (entry && entry.activeConnections > 0) {
      entry.activeConnections--;
      entry.info.activeConnections = entry.activeConnections;
    }
  }

  addLog(subdomain: string, log: RequestLogEntry): void {
    const entry = this.tunnels.get(subdomain.toLowerCase());
    if (entry) {
      entry.logs.push(log);
      if (entry.logs.length > 200) {
        entry.logs.shift();
      }
    }
  }

  getLogs(subdomain: string): RequestLogEntry[] {
    return this.tunnels.get(subdomain.toLowerCase())?.logs ?? [];
  }

  getAllLogs(): RequestLogEntry[] {
    const all: RequestLogEntry[] = [];
    for (const entry of this.tunnels.values()) {
      all.push(...entry.logs);
    }
    all.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    return all.slice(0, 500);
  }

  findLog(requestId: string): RequestLogEntry | null {
    for (const entry of this.tunnels.values()) {
      const log = entry.logs.find((l) => l.requestId === requestId);
      if (log) return log;
    }
    return null;
  }

  get size(): number {
    return this.tunnels.size;
  }

  recordBandwidth(bytesIn: number, bytesOut: number): void {
    this.totalBytesIn += bytesIn;
    this.totalBytesOut += bytesOut;

    const now = Date.now();
    const bucketSize = 60_000; // 1 minute buckets
    const bucket = Math.floor(now / bucketSize) * bucketSize;

    const last = this.bandwidthSamples[this.bandwidthSamples.length - 1];
    if (last && last.timestamp === bucket) {
      last.bytesIn += bytesIn;
      last.bytesOut += bytesOut;
    } else {
      this.bandwidthSamples.push({ timestamp: bucket, bytesIn, bytesOut });
      // Keep last 24 hours
      const cutoff = now - 24 * 60 * 60 * 1000;
      while (this.bandwidthSamples.length > 0 && this.bandwidthSamples[0].timestamp < cutoff) {
        this.bandwidthSamples.shift();
      }
    }
  }

  getStats() {
    const tunnels = this.getAll();
    const httpTunnels = tunnels.filter((t) => t.mode === "http");
    const tcpTunnels = tunnels.filter((t) => t.mode === "tcp");
    const totalRequests = tunnels.reduce((sum, t) => sum + this.getLogs(t.subdomain).length, 0);

    // Build hourly history for last 24 hours
    const now = Date.now();
    const hourBuckets = new Map<number, number>();
    for (let h = 23; h >= 0; h--) {
      const bucketStart = Math.floor((now - h * 3600_000) / 3600_000) * 3600_000;
      hourBuckets.set(bucketStart, 0);
    }

    for (const sample of this.bandwidthSamples) {
      const hourBucket = Math.floor(sample.timestamp / 3600_000) * 3600_000;
      if (hourBuckets.has(hourBucket)) {
        hourBuckets.set(hourBucket, (hourBuckets.get(hourBucket) || 0) + sample.bytesIn + sample.bytesOut);
      }
    }

    const bandwidthHistory = Array.from(hourBuckets.entries()).map(([ts, value]) => ({
      label: new Date(ts).toLocaleTimeString("en-US", { hour: "numeric", hour12: true }),
      value,
    }));

    return {
      activeTunnels: tunnels.length,
      activeHttpTunnels: httpTunnels.length,
      activeTcpTunnels: tcpTunnels.length,
      totalRequests,
      totalConnections: this.totalConnections,
      bandwidthIn: this.totalBytesIn,
      bandwidthOut: this.totalBytesOut,
      uptime: Math.floor((Date.now() - this.startTime) / 1000),
      bandwidthHistory,
    };
  }
}
