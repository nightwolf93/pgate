import Conf from "conf";

interface PgateClientConfig {
  server: string;
  token: string;
}

const config = new Conf<PgateClientConfig>({
  projectName: "pgate",
  defaults: {
    server: "ws://localhost:3100",
    token: "",
  },
});

export function getConfig(): PgateClientConfig {
  return {
    server: config.get("server"),
    token: config.get("token"),
  };
}

export function setConfig(key: keyof PgateClientConfig, value: string): void {
  config.set(key, value);
}

export { config };
