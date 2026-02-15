# pgate - Plan d'implementation

## Vision
Gateway tunnel open-source (alternative a ngrok) en Node.js/TypeScript.
Un serveur (VPS) + un client CLI (local) connectes par WebSocket.

---

## Architecture globale

```
                        Internet
                           |
                    [ DNS Wildcard ]
                    *.tunnel.example.com
                           |
                  +--------v---------+
                  |   pgate-server   |
                  |    (VPS)         |
                  |                  |
                  |  - HTTPS (443)   |  <-- Let's Encrypt wildcard
                  |  - HTTP  (80)    |  <-- redirect vers HTTPS
                  |  - Dashboard     |  <-- UI web integree
                  |  - Tunnel Router |  <-- route par sous-domaine
                  |  - WS Server     |  <-- connexions clients
                  +-------+----------+
                          |
                     WebSocket TLS
                          |
                  +-------v----------+
                  |   pgate-client   |
                  |   (Local)        |
                  |                  |
                  |  - CLI           |
                  |  - WS Client     |
                  |  - HTTP Proxy    |  --> localhost:3000
                  +------------------+
```

## Flux d'une requete HTTP

```
1. User browser --> GET https://myapp.tunnel.example.com/api/hello
2. pgate-server recoit la requete
3. Extrait le sous-domaine "myapp"
4. Trouve le tunnel enregistre pour "myapp"
5. Serialise la requete HTTP (headers, body, method, path)
6. Envoie via WebSocket au client correspondant (avec un requestId)
7. pgate-client recoit le message
8. Forward la requete vers localhost:3000/api/hello
9. Recoit la reponse locale
10. Renvoie la reponse via WebSocket (avec le meme requestId)
11. pgate-server reconstruit la reponse HTTP
12. Renvoie au navigateur
```

---

## Monorepo Structure

```
pgate/
├── package.json              # Workspace root (pnpm)
├── pnpm-workspace.yaml
├── tsconfig.base.json
├── packages/
│   ├── shared/               # Types & protocole partages
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── src/
│   │       ├── index.ts
│   │       ├── protocol.ts   # Messages WebSocket (types)
│   │       └── constants.ts  # Ports, versions, etc.
│   │
│   ├── server/               # Gateway (VPS)
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── src/
│   │       ├── index.ts          # Entry point
│   │       ├── server.ts         # Serveur HTTP/HTTPS principal
│   │       ├── tunnel-router.ts  # Routage sous-domaine -> tunnel
│   │       ├── ws-server.ts      # Gestion des connexions WS clients
│   │       ├── tunnel-registry.ts# Registry des tunnels actifs
│   │       ├── tls-manager.ts    # Let's Encrypt / ACME
│   │       ├── config.ts         # Configuration serveur
│   │       └── dashboard/
│   │           ├── api.ts        # API REST pour le dashboard
│   │           └── public/       # SPA build (frontend)
│   │
│   ├── client/               # CLI (local)
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── src/
│   │       ├── index.ts          # Entry point CLI
│   │       ├── cli.ts            # Parsing des arguments
│   │       ├── ws-client.ts      # Connexion WebSocket
│   │       ├── http-proxy.ts     # Forward vers localhost
│   │       ├── config.ts         # Configuration client
│   │       └── ui.ts             # Affichage terminal (logs live)
│   │
│   └── dashboard/            # Frontend SPA
│       ├── package.json
│       ├── tsconfig.json
│       ├── index.html
│       └── src/
│           ├── main.ts
│           ├── App.vue           # Vue.js SPA
│           ├── components/
│           │   ├── TunnelList.vue
│           │   ├── RequestLog.vue
│           │   └── Stats.vue
│           └── stores/
│               └── tunnels.ts
```

---

## Protocole WebSocket

Tous les messages sont du JSON avec un champ `type`.

### Messages Client -> Server

```typescript
// Enregistrer un tunnel
{
  type: "tunnel:register",
  payload: {
    subdomain: "myapp",       // sous-domaine souhaite
    localPort: 3000,          // info seulement (pour le dashboard)
    token?: string            // auth token (futur)
  }
}

// Reponse HTTP (retour du localhost)
{
  type: "http:response",
  payload: {
    requestId: "uuid-xxx",
    statusCode: 200,
    headers: { "content-type": "application/json" },
    body: "base64encodedBody"
  }
}

// Heartbeat pong
{
  type: "ping"
}
```

### Messages Server -> Client

```typescript
// Confirmation d'enregistrement
{
  type: "tunnel:registered",
  payload: {
    subdomain: "myapp",
    url: "https://myapp.tunnel.example.com",
    tunnelId: "uuid-xxx"
  }
}

// Erreur d'enregistrement
{
  type: "tunnel:error",
  payload: {
    message: "Subdomain already taken"
  }
}

// Requete HTTP a forwarder
{
  type: "http:request",
  payload: {
    requestId: "uuid-xxx",
    method: "GET",
    path: "/api/hello",
    headers: { "host": "myapp.tunnel.example.com", ... },
    body: "base64encodedBody"   // vide pour GET
  }
}

// Heartbeat ping
{
  type: "pong"
}
```

---

## Stack technique & Dependances

### Shared
- Aucune dependance externe, juste les types TypeScript

### Server
- `ws` - WebSocket server
- `acme-client` - Let's Encrypt ACME protocol
- `express` ou `fastify` - Serveur HTTP pour le dashboard API
- `uuid` - Generation d'IDs uniques
- `dotenv` - Configuration

### Client
- `ws` - WebSocket client
- `commander` - Parsing CLI
- `chalk` - Couleurs terminal
- `ora` - Spinners
- `conf` - Persistence config locale (server URL, token)

### Dashboard (Frontend)
- `vue` 3 - Framework SPA
- `vite` - Build tool
- `@vueuse/core` - Composables utilitaires
- `tailwindcss` - Styling

### Build & Dev
- `pnpm` - Package manager (workspaces)
- `tsup` - Build TypeScript -> JS (client & server)
- `tsx` - Dev mode (ts-node alternative rapide)
- `vitest` - Tests

---

## Gestion TLS / Let's Encrypt

### Strategie : Wildcard certificate via DNS-01 challenge

1. Le serveur utilise `acme-client` pour generer un certificat wildcard `*.tunnel.example.com`
2. Challenge DNS-01 : necessite un acces API au provider DNS (Cloudflare, etc.)
3. Le certificat est stocke sur disque et renouvele automatiquement
4. Configuration serveur :
   ```yaml
   domain: tunnel.example.com
   acme:
     email: admin@example.com
     dns_provider: cloudflare
     dns_api_token: "xxx"
   ```

### Providers DNS supportes (MVP)
- Cloudflare (le plus courant pour du self-host)
- Mode manuel (l'utilisateur fournit cert + key)

---

## Dashboard Web

### Features MVP
- **Tunnels actifs** : liste avec sous-domaine, IP client, uptime, statut
- **Request log** : tableau temps-reel des requetes HTTP (method, path, status, duree)
- **Stats basiques** : nombre de requetes, bande passante, tunnels actifs

### Architecture
- SPA Vue.js buildee et servie statiquement par le serveur pgate
- API REST + WebSocket pour les updates temps-reel
- Route : `https://tunnel.example.com/_dashboard/` (path reserve)

### API Dashboard

```
GET  /_api/tunnels          -> Liste des tunnels actifs
GET  /_api/tunnels/:id/logs -> Logs de requetes pour un tunnel
WS   /_api/ws               -> Stream temps-reel (nouveaux tunnels, requetes)
```

---

## Configuration Serveur (config.yaml)

```yaml
# pgate server configuration
server:
  http_port: 80
  https_port: 443
  domain: tunnel.example.com

tls:
  mode: "auto"                    # "auto" (Let's Encrypt) | "manual" | "none"
  email: admin@example.com        # Pour Let's Encrypt
  cert_path: "./certs"            # Stockage des certificats
  dns_provider: "cloudflare"      # Provider pour DNS-01
  dns_api_token: ""               # Token API du provider

dashboard:
  enabled: true
  password: ""                    # Optionnel: proteger le dashboard

log:
  level: "info"                   # debug | info | warn | error
```

## Configuration Client (~/.pgate/config.yaml)

```yaml
server: "wss://tunnel.example.com"
token: ""                          # Auth token (futur)
```

---

## Ordre d'implementation (8 phases)

### Phase 1 - Setup monorepo
- Init pnpm workspace
- Configs TypeScript (base + par package)
- Package shared avec les types du protocole
- Scripts de build & dev

### Phase 2 - Connexion WebSocket basique
- Server : ws-server.ts - accepter les connexions WS
- Client : ws-client.ts - se connecter au serveur
- Heartbeat/keepalive bidirectionnel
- Auto-reconnect cote client

### Phase 3 - Enregistrement de tunnels
- Client envoie `tunnel:register` avec le sous-domaine voulu
- Server valide et stocke dans le tunnel-registry
- Server repond `tunnel:registered` avec l'URL
- Gestion des conflits de sous-domaines

### Phase 4 - Proxy HTTP (coeur du systeme)
- Server : intercepter les requetes HTTP entrantes
- Extraire le sous-domaine du header Host
- Serialiser la requete et l'envoyer au client via WS
- Client : recevoir, forwarder vers localhost, renvoyer la reponse
- Server : reconstruire et renvoyer la reponse HTTP
- Gestion du timeout (si le client ne repond pas)
- Support des requetes avec body (POST, PUT, etc.)

### Phase 5 - CLI client
- Commande principale : `pgate http 3000 --subdomain myapp`
- Affichage de l'URL du tunnel
- Logs temps-reel des requetes dans le terminal
- Gestion propre du SIGINT/SIGTERM

### Phase 6 - TLS / Let's Encrypt
- Integration acme-client
- Generation automatique du certificat wildcard
- Renouvellement automatique
- Fallback mode manuel (cert + key files)
- Redirect HTTP -> HTTPS

### Phase 7 - Dashboard Web
- API REST pour les tunnels et logs
- Frontend Vue.js + Tailwind
- WebSocket pour les updates temps-reel
- Build et integration dans le serveur

### Phase 8 - Polish & Distribution
- Dockerfile pour le serveur
- docker-compose.yml avec exemple complet
- npm publish du client (`npm i -g pgate`)
- README avec documentation complete
- Tests unitaires & integration

---

## Commandes CLI (client)

```bash
# Exposer un port HTTP local
pgate http 3000
pgate http 3000 --subdomain myapp
pgate http 3000 --subdomain myapp --server wss://tunnel.example.com

# Configuration
pgate config set server wss://tunnel.example.com
pgate config set token xxx

# Info
pgate --version
pgate --help
```

---

## Deploiement serveur (VPS)

### Prerequis
- VPS avec Node.js 20+
- Domaine avec DNS wildcard : `*.tunnel.example.com -> IP_VPS`
- Ports 80 et 443 ouverts

### Via Docker (recommande)
```bash
docker compose up -d
```

### Manuel
```bash
git clone https://github.com/user/pgate
cd pgate
pnpm install
pnpm build
cd packages/server
node dist/index.js
```
