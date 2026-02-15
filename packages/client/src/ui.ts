import chalk from "chalk";

const STATUS_COLORS: Record<string, (s: string) => string> = {
  "2": chalk.green,
  "3": chalk.cyan,
  "4": chalk.yellow,
  "5": chalk.red,
};

function statusColor(code: number): (s: string) => string {
  return STATUS_COLORS[String(code)[0]] || chalk.white;
}

function methodColor(method: string): string {
  switch (method.toUpperCase()) {
    case "GET": return chalk.green(method);
    case "POST": return chalk.blue(method);
    case "PUT": return chalk.yellow(method);
    case "PATCH": return chalk.magenta(method);
    case "DELETE": return chalk.red(method);
    default: return chalk.white(method);
  }
}

export function logRequest(method: string, path: string, statusCode: number, duration: number): void {
  const colorFn = statusColor(statusCode);
  const ts = new Date().toLocaleTimeString();
  const pad = method.padEnd(7);
  console.log(
    `${chalk.dim(ts)} ${methodColor(pad)} ${path} ${colorFn(String(statusCode))} ${chalk.dim(`${duration}ms`)}`,
  );
}

export function printBanner(url: string, localPort: number): void {
  console.log("");
  console.log(chalk.bold.cyan("  pgate") + chalk.dim(" - tunnel is live"));
  console.log("");
  console.log(`  ${chalk.dim("Forwarding:")}  ${chalk.bold(url)} ${chalk.dim("→")} http://localhost:${localPort}`);
  console.log("");
  console.log(chalk.dim("  Press Ctrl+C to stop"));
  console.log(chalk.dim("  ─".repeat(30)));
  console.log("");
}

export function printBannerTcp(url: string, localPort: number): void {
  console.log("");
  console.log(chalk.bold.magenta("  pgate") + chalk.dim(" - TCP tunnel is live"));
  console.log("");
  console.log(`  ${chalk.dim("Forwarding:")}  ${chalk.bold(url)} ${chalk.dim("→")} tcp://localhost:${localPort}`);
  console.log("");
  console.log(chalk.dim("  Press Ctrl+C to stop"));
  console.log(chalk.dim("  ─".repeat(30)));
  console.log("");
}

export function logTcpConnection(
  sourceIp: string,
  sourcePort: number,
  event: "connected" | "closed",
  duration?: number,
  bytesIn?: number,
  bytesOut?: number,
): void {
  const ts = new Date().toLocaleTimeString();
  const addr = `${sourceIp}:${sourcePort}`;

  if (event === "connected") {
    console.log(`${chalk.dim(ts)} ${chalk.magenta("TCP")}     ${addr} ${chalk.green("connected")}`);
  } else {
    const dur = duration !== undefined ? formatDuration(duration) : "";
    const bytes = bytesIn !== undefined && bytesOut !== undefined
      ? ` ${chalk.dim(`↓${formatBytes(bytesIn)} ↑${formatBytes(bytesOut)}`)}`
      : "";
    console.log(`${chalk.dim(ts)} ${chalk.magenta("TCP")}     ${addr} ${chalk.dim("closed")} ${chalk.dim(dur)}${bytes}`);
  }
}

function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  const s = Math.floor(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const rs = s % 60;
  return `${m}m ${rs}s`;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
}

export function printError(message: string): void {
  console.error(chalk.red(`  ✗ ${message}`));
}

export function printInfo(message: string): void {
  console.log(chalk.dim(`  ${message}`));
}
