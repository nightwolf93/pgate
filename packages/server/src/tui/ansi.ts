// ANSI escape code constants and helpers — zero external dependencies

// ---- Escape sequences ----
export const ESC = "\x1b";
export const CSI = `${ESC}[`;

// ---- Screen ----
export const ALT_SCREEN_ON = `${CSI}?1049h`;
export const ALT_SCREEN_OFF = `${CSI}?1049l`;
export const CLEAR_SCREEN = `${CSI}2J`;
export const CURSOR_HOME = `${CSI}H`;
export const CURSOR_HIDE = `${CSI}?25l`;
export const CURSOR_SHOW = `${CSI}?25h`;

export function moveTo(row: number, col: number): string {
  return `${CSI}${row};${col}H`;
}

export function clearLine(): string {
  return `${CSI}2K`;
}

// ---- Colors (24-bit true color) ----
function rgb(r: number, g: number, b: number): string {
  return `${CSI}38;2;${r};${g};${b}m`;
}

function bgRgb(r: number, g: number, b: number): string {
  return `${CSI}48;2;${r};${g};${b}m`;
}

export const RESET = `${CSI}0m`;
export const BOLD = `${CSI}1m`;
export const DIM = `${CSI}2m`;
export const ITALIC = `${CSI}3m`;
export const INVERSE = `${CSI}7m`;

// Theme colors
export const PURPLE = rgb(147, 112, 219);      // #9370DB
export const PURPLE_BRIGHT = rgb(178, 144, 255); // #B290FF
export const GOLD = rgb(255, 193, 37);          // #FFC125
export const WHITE = rgb(240, 240, 240);
export const GRAY = rgb(128, 128, 128);
export const DARK_GRAY = rgb(80, 80, 80);

// Status colors
export const GREEN = rgb(80, 200, 120);
export const YELLOW = rgb(255, 200, 50);
export const RED = rgb(255, 80, 80);
export const CYAN = rgb(80, 200, 220);

// Background highlights
export const BG_SELECTED = bgRgb(50, 40, 70);
export const BG_FOCUSED = bgRgb(35, 28, 50);

// ---- Box drawing ----
export const BOX = {
  topLeft: "┌",
  topRight: "┐",
  bottomLeft: "└",
  bottomRight: "┘",
  horizontal: "─",
  vertical: "│",
  teeRight: "├",
  teeLeft: "┤",
  teeDown: "┬",
  teeUp: "┴",
} as const;

// ---- Helper functions ----

export function statusColor(code: number): string {
  if (code >= 200 && code < 300) return GREEN;
  if (code >= 300 && code < 400) return YELLOW;
  if (code >= 400 && code < 500) return YELLOW;
  return RED;
}

export function methodColor(method: string): string {
  switch (method.toUpperCase()) {
    case "GET": return GREEN;
    case "POST": return CYAN;
    case "PUT": return GOLD;
    case "PATCH": return GOLD;
    case "DELETE": return RED;
    default: return WHITE;
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)}GB`;
}

export function formatUptime(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return `${h}h ${m}m ${s}s`;
}

export function truncate(str: string, maxLen: number): string {
  if (str.length <= maxLen) return str;
  return str.slice(0, maxLen - 1) + "…";
}

export function padRight(str: string, len: number): string {
  if (str.length >= len) return str.slice(0, len);
  return str + " ".repeat(len - str.length);
}

export function padLeft(str: string, len: number): string {
  if (str.length >= len) return str.slice(0, len);
  return " ".repeat(len - str.length) + str;
}
