# pgate

Open-source tunnel gateway — expose your local HTTP and TCP services to the internet. Self-hosted alternative to ngrok, built with Node.js and TypeScript.

```
Internet  ──>  *.tunnel.example.com  ──>  pgate server (VPS)
                                              |  WebSocket
                                          pgate client (local)
                                              |
                                          localhost:3000
```

## Features

- **HTTP tunneling** — expose local web servers with custom subdomains
- **TCP tunneling** — expose databases, game servers, SSH, or any TCP service
- **Web dashboard** — real-time monitoring, request logs, bandwidth charts
- **Request inspector** — click any request to view full headers, body (formatted JSON), timing
- **Request replay** — re-send captured requests through the tunnel (webhook debugging)
- **IP filtering** — global and per-tunnel allowlist/denylist with CIDR support
- **Authentication** — protect the dashboard with `--auth-key` and tunnel registration with `--client-key`
- **TLS/SSL** — manual certificates or automatic Let's Encrypt via ACME
- **Auto-reconnect** — client reconnects with exponential backoff
- **Docker ready** — multi-stage Dockerfile and docker-compose included

## Quick Start

### Prerequisites

- Node.js >= 20
- pnpm

### Install & Build

```bash
git clone https://github.com/your-username/pgate.git
cd pgate
pnpm install
pnpm build
```

### Start the server

```bash
# Local development
pnpm dev:server

# Or production
node packages/server/dist/index.js
```

The server starts on `http://localhost:3100` by default.
Dashboard is available at `http://localhost:3100/_dashboard/`.

### Connect a client

```bash
# Expose a local HTTP server
node packages/client/dist/index.js http 3000

# Expose with a custom subdomain
node packages/client/dist/index.js http 3000 --subdomain myapp

# Expose a TCP service (database, game server, etc.)
node packages/client/dist/index.js tcp 5432 --subdomain mydb
```

The client outputs the public URL:

```
  pgate - tunnel is live

  Forwarding:  http://myapp.localhost:3100 → http://localhost:3000

  Press Ctrl+C to stop
```

## Project Structure

```
pgate/
  packages/
    shared/      Shared types, protocol, constants
    server/      Express + WebSocket server (runs on VPS)
    client/      CLI client (runs locally)
    dashboard/   Vue 3 web UI (embedded in server)
    worker/      Cloudflare Workers deployment (optional)
```

## CLI Reference

### Client commands

```bash
# HTTP tunnel
pgate http <port> [options]

# TCP tunnel
pgate tcp <port> [options]

# Options (both commands):
#   -s, --subdomain <name>    Custom subdomain (random if omitted)
#   -t, --token <key>         Client authentication key
#   --server <url>            Server WebSocket URL

# Configuration
pgate config set server ws://tunnel.example.com:3100
pgate config set token my-secret-key
pgate config get
```

When no subdomain is specified, one is generated automatically (e.g. `swift-fox-847`).

### Server arguments

```bash
node packages/server/dist/index.js [options]

# Options:
#   --auth-key <key>       Protect the dashboard and API
#   --client-key <key>     Require authentication for tunnel registration
```

## Configuration

All server settings can be set via environment variables or `.env` file.

| Variable | Default | Description |
|---|---|---|
| `PGATE_DOMAIN` | `localhost` | Base domain for tunnel subdomains |
| `PGATE_HTTP_PORT` | `3100` | HTTP listen port |
| `PGATE_HTTPS_PORT` | `3101` | HTTPS listen port |
| `PGATE_TLS_MODE` | `none` | TLS mode: `none`, `manual`, or `auto` |
| `PGATE_TLS_EMAIL` | | Email for Let's Encrypt ACME |
| `PGATE_TLS_CERT_PATH` | `./certs` | Directory for certificate storage |
| `PGATE_TLS_CERT_FILE` | | Path to TLS certificate (manual mode) |
| `PGATE_TLS_KEY_FILE` | | Path to TLS private key (manual mode) |
| `PGATE_DNS_PROVIDER` | | DNS provider for ACME challenges |
| `PGATE_DNS_API_TOKEN` | | API token for DNS provider |
| `PGATE_DASHBOARD_ENABLED` | `true` | Enable/disable the web dashboard |
| `PGATE_AUTH_KEY` | | Dashboard authentication key |
| `PGATE_CLIENT_KEY` | | Client tunnel registration key |
| `PGATE_TCP_PORT_START` | `10000` | Start of TCP tunnel port range |
| `PGATE_TCP_PORT_END` | `10100` | End of TCP tunnel port range |
| `PGATE_IP_FILTER_FILE` | | Path to IP filter rules JSON file |
| `PGATE_LOG_LEVEL` | `info` | Log level: `debug`, `info`, `warn`, `error` |

## Authentication

pgate has two independent authentication mechanisms:

### Dashboard auth (`--auth-key`)

Protects the dashboard UI and all API endpoints (`/_api/*`).

```bash
# Server
node packages/server/dist/index.js --auth-key my-dashboard-secret
# or
PGATE_AUTH_KEY=my-dashboard-secret

# Dashboard shows a login screen — enter the key to access
```

### Client auth (`--client-key`)

Prevents unauthorized clients from registering tunnels.

```bash
# Server
node packages/server/dist/index.js --client-key my-client-secret
# or
PGATE_CLIENT_KEY=my-client-secret

# Client — pass the key inline
pgate http 3000 --token my-client-secret

# Or save it permanently
pgate config set token my-client-secret
pgate http 3000   # uses saved token
```

Both can be used together:

```bash
node packages/server/dist/index.js --auth-key admin-key --client-key client-key
```

## TLS / HTTPS

### No TLS (development)

```env
PGATE_TLS_MODE=none
```

### Manual certificates

```env
PGATE_TLS_MODE=manual
PGATE_TLS_CERT_FILE=/path/to/fullchain.pem
PGATE_TLS_KEY_FILE=/path/to/privkey.pem
```

### Automatic (Let's Encrypt)

```env
PGATE_TLS_MODE=auto
PGATE_TLS_EMAIL=admin@example.com
PGATE_TLS_CERT_PATH=./certs
PGATE_DNS_PROVIDER=cloudflare
PGATE_DNS_API_TOKEN=your-api-token
```

## IP Filtering

IP rules can be managed through the dashboard Security tab or via API.

- **Modes**: `allowlist` (block all except listed) or `denylist` (allow all except listed)
- **Formats**: exact IP (`1.2.3.4`), CIDR range (`10.0.0.0/8`), wildcard (`192.168.*`)
- **Per-tunnel rules**: override global rules for specific subdomains
- **Persistent rules**: load from a JSON file with `PGATE_IP_FILTER_FILE`

### API endpoints

```
GET    /_api/ip-filter                              Global filter state
PUT    /_api/ip-filter/mode                         Set global mode
POST   /_api/ip-filter/rules                        Add a global rule
DELETE /_api/ip-filter/rules/:id                    Remove a global rule
GET    /_api/ip-filter/tunnels/:subdomain           Per-tunnel filter state
PUT    /_api/ip-filter/tunnels/:subdomain/mode      Set tunnel mode
POST   /_api/ip-filter/tunnels/:subdomain/rules     Add a tunnel rule
DELETE /_api/ip-filter/tunnels/:subdomain/rules/:id Remove a tunnel rule
DELETE /_api/ip-filter/tunnels/:subdomain           Remove all tunnel rules
```

## Request Inspector

The dashboard logs full request and response data for every HTTP request passing through tunnels:

- **Headers** — complete request and response headers
- **Body** — auto-formatted JSON, form data, or raw text (capped at 256 KB)
- **Timing** — request duration and status code
- **Replay** — re-send any captured request through the tunnel with one click

Access the inspector by clicking any request row in the **Logs** or **Tunnels** views.

### API endpoints

```
GET  /_api/logs/:requestId          Full request detail
POST /_api/logs/:requestId/replay   Replay a captured request
```

## Dashboard

The web dashboard is served at `/_dashboard/` and provides:

| View | Description |
|---|---|
| **Dashboard** | Overview stats, bandwidth chart, active tunnels |
| **Tunnels** | Detailed tunnel info, per-tunnel request logs |
| **Logs** | All requests with filters (method, status, search) + inspector |
| **Security** | IP filter management (global + per-tunnel) |
| **Settings** | Server info and configuration |

## Deployment

### Docker

```bash
docker build -t pgate .
docker run -p 80:80 -p 443:443 \
  -e PGATE_DOMAIN=tunnel.example.com \
  -e PGATE_AUTH_KEY=my-secret \
  -e PGATE_CLIENT_KEY=client-secret \
  pgate
```

### Docker Compose

```bash
cp .env.example .env
# Edit .env with your domain and settings
docker compose up -d
```

### Production checklist

1. **DNS** — Add a wildcard A record: `*.tunnel.example.com → your-server-ip`
2. **TLS** — Set `PGATE_TLS_MODE=manual` with your certificates, or `auto` for Let's Encrypt
3. **Auth** — Set `--auth-key` to protect the dashboard and `--client-key` to restrict tunnel creation
4. **Ports** — Expose 80/443 for HTTP(S) and 10000-10100 for TCP tunnels
5. **Firewall** — Allow inbound on the TCP port range if using TCP tunnels

### Cloudflare Workers

```bash
pnpm deploy:worker
```

Configure in `packages/worker/wrangler.toml`. Requires Durable Objects enabled on your Cloudflare account.

## Development

```bash
# Start server in dev mode (auto-reload)
pnpm dev:server

# Start dashboard in dev mode (Vite HMR)
pnpm dev:dashboard

# Build everything
pnpm build

# Clean all dist folders
pnpm clean
```

## Architecture

### Protocol

Client and server communicate over WebSocket using JSON messages:

**Client &rarr; Server**: `tunnel:register`, `http:response`, `tcp:connected`, `tcp:data`, `tcp:close`, `ping`

**Server &rarr; Client**: `tunnel:registered`, `tunnel:error`, `http:request`, `tcp:connect`, `tcp:data`, `tcp:close`, `pong`

### HTTP tunnel flow

```
Browser → HTTP request → pgate server
  → extract subdomain from Host header
  → IP filter check
  → find tunnel by subdomain
  → wrap request as JSON (base64 body) → send via WebSocket
  → client receives, forwards to localhost:PORT
  → client sends response back via WebSocket
  → server unwraps and sends HTTP response to browser
```

### TCP tunnel flow

```
TCP client → pgate server (allocated port 10000-10100)
  → match port to tunnel subdomain
  → IP filter check
  → send tcp:connect to client via WebSocket
  → client opens local TCP socket
  → bidirectional data relay (base64 over WebSocket)
```

### Timeouts

| Parameter | Value |
|---|---|
| Request timeout | 30s |
| Heartbeat interval | 30s |
| Heartbeat timeout | 10s |
| Reconnect base delay | 1s |
| Reconnect max delay | 30s |
| TCP idle timeout | 60s |
| Max TCP connections | 100 |
| Body capture cap | 256 KB |

## License

MIT
