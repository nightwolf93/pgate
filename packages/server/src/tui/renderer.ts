import type { TunnelInfo } from "@pgate/shared";
import { VERSION } from "@pgate/shared";
import type { ServerConfig } from "../config.js";
import {
  moveTo, clearLine, RESET, BOLD, DIM, INVERSE,
  PURPLE, PURPLE_BRIGHT, GOLD, WHITE, GRAY, DARK_GRAY,
  GREEN, YELLOW, RED, CYAN,
  BG_SELECTED, BG_FOCUSED,
  BOX,
  statusColor, methodColor,
  formatBytes, formatUptime, truncate, padRight, padLeft,
} from "./ansi.js";

export interface LogLine {
  time: string;
  method?: string;
  path?: string;
  status?: number;
  duration?: number;
  subdomain?: string;
  raw?: string;       // plain console line (server log)
  isConsole?: boolean;
}

export interface Rect {
  row: number;
  col: number;
  width: number;
  height: number;
}

export interface Stats {
  activeTunnels: number;
  totalRequests: number;
  bandwidthIn: number;
  bandwidthOut: number;
  blockedRequests: number;
}

const write = (s: string) => process.stdout.write(s);

// ---- Header ----

export function renderHeader(cols: number, config: ServerConfig, startTime: number): void {
  const uptimeStr = formatUptime(Math.floor((Date.now() - startTime) / 1000));
  const left = ` ${PURPLE_BRIGHT}${BOLD}◆ pgate${RESET} ${DIM}v${VERSION}${RESET}`;
  const center = `${WHITE}${config.domain}${RESET}`;
  const right = `${DIM}uptime: ${RESET}${WHITE}${uptimeStr}${RESET} `;

  // Calculate visible lengths (without ANSI codes)
  const leftLen = ` ◆ pgate v${VERSION}`.length;
  const centerLen = config.domain.length;
  const rightLen = `uptime: ${uptimeStr} `.length;

  const gapLeft = Math.max(1, Math.floor((cols - centerLen) / 2) - leftLen);
  const gapRight = Math.max(1, cols - leftLen - gapLeft - centerLen - rightLen);

  write(moveTo(1, 1) + clearLine());
  write(left + " ".repeat(gapLeft) + center + " ".repeat(gapRight) + right);
}

// ---- Stats bar ----

export function renderStats(cols: number, stats: Stats): void {
  const parts = [
    `${PURPLE}Tunnels:${RESET} ${WHITE}${stats.activeTunnels}${RESET}`,
    `${PURPLE}Requests:${RESET} ${WHITE}${stats.totalRequests.toLocaleString()}${RESET}`,
    `${PURPLE}↓${RESET} ${WHITE}${formatBytes(stats.bandwidthIn)}${RESET} ${PURPLE}↑${RESET} ${WHITE}${formatBytes(stats.bandwidthOut)}${RESET}`,
    `${PURPLE}Blocked:${RESET} ${WHITE}${stats.blockedRequests}${RESET}`,
  ];
  const line = " " + parts.join(` ${DARK_GRAY}│${RESET} `);
  write(moveTo(2, 1) + clearLine() + line);
}

// ---- Box drawing helper ----

export function drawBox(rect: Rect, title: string, focused: boolean): void {
  const { row, col, width, height } = rect;
  const borderColor = focused ? GOLD : DARK_GRAY;
  const titleColor = focused ? GOLD : GRAY;

  // Top border
  const titleStr = title ? `${titleColor}${BOLD} ${title} ${RESET}` : "";
  const titleVisLen = title ? title.length + 2 : 0;
  const topLine = borderColor + BOX.topLeft
    + BOX.horizontal
    + titleStr
    + borderColor
    + BOX.horizontal.repeat(Math.max(0, width - 4 - titleVisLen))
    + BOX.topRight + RESET;
  write(moveTo(row, col) + topLine);

  // Side borders
  for (let r = 1; r < height - 1; r++) {
    write(moveTo(row + r, col) + borderColor + BOX.vertical + RESET);
    write(moveTo(row + r, col + width - 1) + borderColor + BOX.vertical + RESET);
  }

  // Bottom border
  const bottomLine = borderColor + BOX.bottomLeft
    + BOX.horizontal.repeat(Math.max(0, width - 2))
    + BOX.bottomRight + RESET;
  write(moveTo(row + height - 1, col) + bottomLine);
}

// ---- Tunnel panel ----

export function renderTunnelPanel(
  rect: Rect,
  tunnels: TunnelInfo[],
  selectedIndex: number,
  focused: boolean,
): void {
  drawBox(rect, `Active Tunnels (${tunnels.length})`, focused);

  const innerWidth = rect.width - 4;
  const innerHeight = rect.height - 2;

  for (let i = 0; i < innerHeight; i++) {
    const y = rect.row + 1 + i;
    const x = rect.col + 2;

    write(moveTo(y, x));

    if (i < tunnels.length) {
      const t = tunnels[i];
      const isSelected = i === selectedIndex;
      const bg = isSelected ? (focused ? BG_SELECTED : BG_FOCUSED) : "";
      const pointer = isSelected ? `${GOLD}▸${RESET}` : " ";

      const sub = padRight(truncate(t.subdomain, 12), 12);
      const mode = t.mode === "tcp" ? `${CYAN}tcp${RESET}` : `${GREEN}http${RESET}`;
      const modeVis = padRight(t.mode, 5);
      const port = `:${t.localPort}`;
      const conns = t.mode === "tcp"
        ? `${t.activeConnections || 0} conn`
        : `${t.activeConnections || 0} req`;

      const lineContent = `${pointer} ${bg}${WHITE}${sub}${RESET}${bg} ${mode}${" ".repeat(5 - modeVis.length)}${bg} ${GRAY}${padRight(port, 6)}${RESET}${bg} ${DIM}${padRight(conns, 8)}${RESET}`;
      // Pad to fill inner width
      write(lineContent + (bg ? " ".repeat(Math.max(0, innerWidth - 36)) + RESET : " ".repeat(Math.max(0, innerWidth - 36))));
    } else {
      write(" ".repeat(innerWidth));
    }
  }
}

// ---- Log panel ----

export function renderLogPanel(
  rect: Rect,
  logLines: LogLine[],
  scrollOffset: number,
  focused: boolean,
): void {
  drawBox(rect, "Request Log", focused);

  const innerWidth = rect.width - 4;
  const innerHeight = rect.height - 2;

  // Show the most recent lines, offset by scrollOffset
  const totalLines = logLines.length;
  const visibleStart = Math.max(0, totalLines - innerHeight - scrollOffset);
  const visibleEnd = Math.min(totalLines, visibleStart + innerHeight);

  for (let i = 0; i < innerHeight; i++) {
    const y = rect.row + 1 + i;
    const x = rect.col + 2;
    const lineIdx = visibleStart + i;

    write(moveTo(y, x));

    if (lineIdx < visibleEnd && lineIdx < totalLines) {
      const line = logLines[lineIdx];
      write(formatLogLine(line, innerWidth));
    } else {
      write(" ".repeat(innerWidth));
    }
  }
}

function formatLogLine(line: LogLine, maxWidth: number): string {
  if (line.isConsole && line.raw) {
    // Server console log — dim styling
    const content = `${DIM}${truncate(line.raw, maxWidth)}${RESET}`;
    const visLen = Math.min(line.raw.length, maxWidth);
    return content + " ".repeat(Math.max(0, maxWidth - visLen));
  }

  // HTTP request log
  const time = `${GRAY}${line.time}${RESET}`;
  const method = line.method ? `${methodColor(line.method)}${padRight(line.method, 6)}${RESET}` : padRight("", 6);
  const path = line.path ? truncate(line.path, 20) : "";
  const status = line.status
    ? `${statusColor(line.status)}${line.status}${RESET}`
    : `${DIM}---${RESET}`;
  const dur = line.duration !== undefined ? `${DIM}${padLeft(line.duration + "ms", 6)}${RESET}` : padLeft("", 6);
  const sub = line.subdomain ? `${DIM}${truncate(line.subdomain, 8)}${RESET}` : "";

  const pathPadded = padRight(path, 20);
  const formatted = `${time}  ${method} ${WHITE}${pathPadded}${RESET} ${status}  ${dur}  ${sub}`;

  // Approximate visible length: 8(time) + 2 + 6(method) + 1 + 20(path) + 1 + 3(status) + 2 + 6(dur) + 2 + 8(sub) = ~59
  const approxLen = 8 + 2 + 6 + 1 + 20 + 1 + 3 + 2 + 6 + 2 + 8;
  return formatted + " ".repeat(Math.max(0, maxWidth - approxLen));
}

// ---- Help bar ----

export function renderHelpBar(cols: number, row: number): void {
  const keys = [
    { key: "q", label: "Quit" },
    { key: "Tab", label: "Switch" },
    { key: "↑↓", label: "Navigate" },
    { key: "d", label: "Disconnect" },
  ];

  const parts = keys.map(
    (k) => `${INVERSE}${BOLD} ${k.key} ${RESET} ${GRAY}${k.label}${RESET}`,
  );

  const line = " " + parts.join(`  ${DARK_GRAY}│${RESET}  `);
  write(moveTo(row, 1) + clearLine() + line);
}

// ---- Full screen render ----

export function renderScreen(
  cols: number,
  rows: number,
  config: ServerConfig,
  startTime: number,
  stats: Stats,
  tunnels: TunnelInfo[],
  logLines: LogLine[],
  selectedIndex: number,
  logScrollOffset: number,
  focusedPanel: "tunnels" | "logs",
): void {
  renderHeader(cols, config, startTime);
  renderStats(cols, stats);

  // Layout: tunnels panel left, logs panel right
  const panelTop = 3;
  const panelHeight = rows - 4; // leave room for header(1) + stats(1) + gap(1) + help(1)
  const tunnelWidth = Math.max(20, Math.floor(cols * 0.35));
  const logWidth = cols - tunnelWidth;

  const tunnelRect: Rect = { row: panelTop, col: 1, width: tunnelWidth, height: panelHeight };
  const logRect: Rect = { row: panelTop, col: tunnelWidth + 1, width: logWidth, height: panelHeight };

  renderTunnelPanel(tunnelRect, tunnels, selectedIndex, focusedPanel === "tunnels");
  renderLogPanel(logRect, logLines, logScrollOffset, focusedPanel === "logs");

  renderHelpBar(cols, rows);
}
