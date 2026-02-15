import type { TunnelRegistry } from "../tunnel-registry.js";
import type { ServerConfig } from "../config.js";
import type { RequestLogEntry } from "@pgate/shared";
import {
  ALT_SCREEN_ON, ALT_SCREEN_OFF,
  CURSOR_HIDE, CURSOR_SHOW,
  CLEAR_SCREEN, CURSOR_HOME,
} from "./ansi.js";
import { renderScreen } from "./renderer.js";
import type { LogLine, Stats } from "./renderer.js";

const MAX_LOG_LINES = 500;

export interface TuiDeps {
  registry: TunnelRegistry;
  config: ServerConfig;
  disconnectTunnel: (subdomain: string) => void;
}

export class TuiApp {
  private deps: TuiDeps | null = null;
  private config: ServerConfig;

  private focusedPanel: "tunnels" | "logs" = "tunnels";
  private selectedTunnelIndex = 0;
  private logScrollOffset = 0;
  private logBuffer: LogLine[] = [];
  private blockedCount = 0;
  private startTime = Date.now();

  private renderScheduled = false;
  private uptimeInterval: ReturnType<typeof setInterval> | null = null;

  // Input buffering for escape sequences
  private inputBuffer = "";
  private inputTimer: ReturnType<typeof setTimeout> | null = null;

  // Console interception
  private origLog: typeof console.log;
  private origWarn: typeof console.warn;
  private origError: typeof console.error;

  constructor(config: ServerConfig) {
    this.config = config;
    this.origLog = console.log;
    this.origWarn = console.warn;
    this.origError = console.error;
  }

  /** Bind server deps — call after server is created but before start() */
  bind(deps: TuiDeps): void {
    this.deps = deps;
  }

  /** Install console interceptor — call BEFORE server starts */
  installConsoleInterceptor(): void {
    const capture = (...args: unknown[]) => {
      const line = args.map((a) => (typeof a === "string" ? a : JSON.stringify(a))).join(" ");
      this.pushLog({
        time: this.nowTime(),
        raw: line,
        isConsole: true,
      });
    };

    console.log = capture;
    console.warn = capture;
    console.error = capture;
  }

  start(): void {
    const out = process.stdout;

    // Enter alternate screen
    out.write(ALT_SCREEN_ON + CURSOR_HIDE + CLEAR_SCREEN + CURSOR_HOME);

    // Raw mode for keyboard input
    if (process.stdin.isTTY) {
      process.stdin.setRawMode(true);
      process.stdin.resume();
      process.stdin.on("data", (data: Buffer) => this.handleKeyRaw(data));
    }

    // Resize handler
    out.on("resize", () => this.scheduleRender());

    // Uptime tick — re-render every second
    this.uptimeInterval = setInterval(() => this.scheduleRender(), 1000);

    // Initial render
    this.scheduleRender();
  }

  shutdown(): void {
    this.flushInput();

    // Restore console
    console.log = this.origLog;
    console.warn = this.origWarn;
    console.error = this.origError;

    // Stop uptime timer
    if (this.uptimeInterval) clearInterval(this.uptimeInterval);

    // Restore terminal
    if (process.stdin.isTTY) {
      process.stdin.setRawMode(false);
    }
    process.stdout.write(CURSOR_SHOW + ALT_SCREEN_OFF);
  }

  /** Dashboard event handler — register with server.addDashboardListener() */
  handleEvent(event: string, data: unknown): void {
    switch (event) {
      case "tunnel:registered":
        this.scheduleRender();
        break;

      case "tunnel:disconnected":
        this.scheduleRender();
        break;

      case "request:completed": {
        const req = data as RequestLogEntry;
        this.pushLog({
          time: this.nowTime(),
          method: req.method,
          path: req.path,
          status: req.statusCode,
          duration: req.duration,
          subdomain: req.subdomain,
        });
        break;
      }

      case "request:blocked":
        this.blockedCount++;
        this.scheduleRender();
        break;
    }
  }

  /** Buffer raw stdin bytes to reassemble escape sequences before processing */
  private handleKeyRaw(data: Buffer): void {
    const str = data.toString();

    // Ctrl+C — always handle immediately regardless of buffer state
    if (str === "\x03") {
      this.flushInput();
      this.shutdown();
      process.exit(0);
    }

    this.inputBuffer += str;
    if (this.inputTimer) clearTimeout(this.inputTimer);

    // Complete escape sequence (3+ bytes starting with ESC[) — process immediately
    if (this.inputBuffer.length >= 3 && this.inputBuffer.startsWith("\x1b[")) {
      const seq = this.inputBuffer;
      this.inputBuffer = "";
      this.processKey(seq);
      return;
    }

    // Single non-ESC char — process immediately
    if (this.inputBuffer.length === 1 && this.inputBuffer !== "\x1b") {
      const ch = this.inputBuffer;
      this.inputBuffer = "";
      this.processKey(ch);
      return;
    }

    // Waiting for more bytes (ESC received, or ESC[ received but no third byte yet)
    this.inputTimer = setTimeout(() => {
      const pending = this.inputBuffer;
      this.inputBuffer = "";
      if (pending) this.processKey(pending);
    }, 50);
  }

  private flushInput(): void {
    if (this.inputTimer) {
      clearTimeout(this.inputTimer);
      this.inputTimer = null;
    }
    this.inputBuffer = "";
  }

  /** Process a complete key or escape sequence */
  private processKey(key: string): void {
    // q — quit
    if (key === "q" || key === "Q") {
      this.shutdown();
      process.exit(0);
    }

    // Tab — switch panel
    if (key === "\t") {
      this.focusedPanel = this.focusedPanel === "tunnels" ? "logs" : "tunnels";
      this.scheduleRender();
      return;
    }

    // Arrow up
    if (key === "\x1b[A") {
      if (this.focusedPanel === "tunnels") {
        this.selectedTunnelIndex = Math.max(0, this.selectedTunnelIndex - 1);
      } else {
        this.logScrollOffset++;
      }
      this.scheduleRender();
      return;
    }

    // Arrow down
    if (key === "\x1b[B") {
      if (this.focusedPanel === "tunnels") {
        const max = (this.deps?.registry.getAll().length ?? 1) - 1;
        this.selectedTunnelIndex = Math.min(Math.max(0, max), this.selectedTunnelIndex + 1);
      } else {
        this.logScrollOffset = Math.max(0, this.logScrollOffset - 1);
      }
      this.scheduleRender();
      return;
    }

    // d — disconnect selected tunnel (only exact single char, not part of escape seq)
    if (key === "d") {
      if (!this.deps) return;
      const tunnels = this.deps.registry.getAll();
      if (tunnels.length > 0 && this.selectedTunnelIndex < tunnels.length) {
        const sub = tunnels[this.selectedTunnelIndex].subdomain;
        this.deps.disconnectTunnel(sub);
        this.pushLog({
          time: this.nowTime(),
          raw: `[tui] Disconnecting tunnel "${sub}"...`,
          isConsole: true,
        });
        if (this.selectedTunnelIndex >= tunnels.length - 1) {
          this.selectedTunnelIndex = Math.max(0, tunnels.length - 2);
        }
      }
      this.scheduleRender();
      return;
    }

    // All other keys — ignore (no spurious render)
  }

  private pushLog(line: LogLine): void {
    this.logBuffer.push(line);
    if (this.logBuffer.length > MAX_LOG_LINES) {
      this.logBuffer.shift();
    }
    this.scheduleRender();
  }

  private scheduleRender(): void {
    if (this.renderScheduled) return;
    this.renderScheduled = true;
    queueMicrotask(() => {
      this.renderScheduled = false;
      this.render();
    });
  }

  private render(): void {
    if (!this.deps) return;

    const cols = process.stdout.columns || 120;
    const rows = process.stdout.rows || 40;

    const registryStats = this.deps.registry.getStats();
    const stats: Stats = {
      activeTunnels: registryStats.activeTunnels,
      totalRequests: registryStats.totalRequests,
      bandwidthIn: registryStats.bandwidthIn,
      bandwidthOut: registryStats.bandwidthOut,
      blockedRequests: this.blockedCount,
    };

    const tunnels = this.deps.registry.getAll();

    // Clamp selection
    if (this.selectedTunnelIndex >= tunnels.length) {
      this.selectedTunnelIndex = Math.max(0, tunnels.length - 1);
    }

    renderScreen(
      cols,
      rows,
      this.config,
      this.startTime,
      stats,
      tunnels,
      this.logBuffer,
      this.selectedTunnelIndex,
      this.logScrollOffset,
      this.focusedPanel,
    );
  }

  private nowTime(): string {
    const d = new Date();
    return `${d.getHours().toString().padStart(2, "0")}:${d.getMinutes().toString().padStart(2, "0")}:${d.getSeconds().toString().padStart(2, "0")}`;
  }
}
