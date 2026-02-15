import { Command } from "commander";
import { VERSION } from "@pgate/shared";
import { getConfig, setConfig } from "./config.js";
import { startTunnel } from "./tunnel.js";

export function createCli(): Command {
  const program = new Command();

  program
    .name("pgate")
    .description("Expose your local services to the internet via pgate tunnel")
    .version(VERSION);

  program
    .command("http")
    .description("Expose a local HTTP port")
    .argument("<port>", "Local port to expose", parseInt)
    .option("-s, --subdomain <name>", "Subdomain to use (random if not specified)")
    .option("-t, --token <key>", "Client key for authentication")
    .option("--server <url>", "Server WebSocket URL")
    .action(async (port: number, opts: { subdomain?: string; server?: string; token?: string }) => {
      const config = getConfig();
      const serverUrl = opts.server || config.server;
      const subdomain = opts.subdomain || generateSubdomain();

      await startTunnel({
        mode: "http",
        localPort: port,
        subdomain,
        serverUrl,
        token: opts.token || config.token,
      });
    });

  program
    .command("tcp")
    .description("Expose a local TCP port (e.g. Minecraft, SSH, database)")
    .argument("<port>", "Local TCP port to expose", parseInt)
    .option("-s, --subdomain <name>", "Subdomain to use (random if not specified)")
    .option("-t, --token <key>", "Client key for authentication")
    .option("--server <url>", "Server WebSocket URL")
    .action(async (port: number, opts: { subdomain?: string; server?: string; token?: string }) => {
      const config = getConfig();
      const serverUrl = opts.server || config.server;
      const subdomain = opts.subdomain || generateSubdomain();

      await startTunnel({
        mode: "tcp",
        localPort: port,
        subdomain,
        serverUrl,
        token: opts.token || config.token,
      });
    });

  const configCmd = program
    .command("config")
    .description("Manage pgate configuration");

  configCmd
    .command("set")
    .description("Set a configuration value")
    .argument("<key>", "Config key (server, token)")
    .argument("<value>", "Config value")
    .action((key: string, value: string) => {
      if (key !== "server" && key !== "token") {
        console.error(`Unknown config key: ${key}. Valid keys: server, token`);
        process.exit(1);
      }
      setConfig(key, value);
      console.log(`Set ${key} = ${value}`);
    });

  configCmd
    .command("get")
    .description("Get a configuration value")
    .argument("[key]", "Config key (server, token)")
    .action((key?: string) => {
      const config = getConfig();
      if (key) {
        console.log((config as Record<string, string>)[key] ?? "not set");
      } else {
        console.log(JSON.stringify(config, null, 2));
      }
    });

  return program;
}

function generateSubdomain(): string {
  const adjectives = ["swift", "bright", "cool", "fast", "neat", "bold", "calm", "keen"];
  const nouns = ["fox", "hawk", "wolf", "bear", "lynx", "pike", "crow", "deer"];
  const adj = adjectives[Math.floor(Math.random() * adjectives.length)];
  const noun = nouns[Math.floor(Math.random() * nouns.length)];
  const num = Math.floor(Math.random() * 1000);
  return `${adj}-${noun}-${num}`;
}
