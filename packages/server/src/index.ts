import { loadConfig } from "./config.js";
import { PgateServer } from "./server.js";
import { TuiApp } from "./tui/index.js";

const config = loadConfig();

let tui: TuiApp | null = null;

// Install console interceptor BEFORE creating server so all startup logs are captured
if (config.tui && process.stdin.isTTY) {
  tui = new TuiApp(config);
  tui.installConsoleInterceptor();
}

const server = new PgateServer(config);

// Bind TUI to real server deps
if (tui) {
  tui.bind({
    registry: server.getRegistry(),
    config,
    disconnectTunnel: (sub) => server.disconnectTunnel(sub),
  });
  server.addDashboardListener((event, data) => tui!.handleEvent(event, data));
}

process.on("SIGINT", async () => {
  if (tui) tui.shutdown();
  console.log("\n[server] Shutting down...");
  await server.stop();
  process.exit(0);
});

process.on("SIGTERM", async () => {
  if (tui) tui.shutdown();
  await server.stop();
  process.exit(0);
});

server.start().then(() => {
  // Start TUI after server is running so startup logs are captured
  if (tui) tui.start();
}).catch((err) => {
  if (tui) tui.shutdown();
  console.error("[server] Fatal error:", err);
  process.exit(1);
});
