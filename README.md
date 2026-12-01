# idaria Admin

Das eigenständige Admin-Interface für die idaria Middleware. Next.js 16, React 19, Tailwind 4, next-intl (de/en). Es lebt außerhalb von `idaria-core` und spricht nur über die Admin-API mit der Middleware.

## Starten

```bash
cp .env.example .env.local
npm install
npm run dev
```

Die App läuft dann auf `http://localhost:3400`. `MIDDLEWARE_URL` in `.env.local` zeigt auf die Middleware, ohne `/api`.

In der Middleware müssen `PUBLIC_BASE_URL`, `AUTH_REDIRECT_URI` und `MCP_OAUTH_REDIRECT_URI` auf diese App zeigen, damit OIDC- und OAuth-Rücksprünge hier landen.

## Betrieb

- **Gleiche Origin.** Die Middleware hat kein CORS, die Sitzung ist ein `httpOnly`-Cookie. Die App bringt deshalb ihren eigenen Proxy mit: `/bot-api/*` geht auf `MIDDLEWARE_URL/api/*`, `/p/*` auf `MIDDLEWARE_URL/p/*`. Beide streamen in beide Richtungen und reichen Redirects und mehrere `Set-Cookie` durch.
- **Image.** `docker build --build-arg IDARIA_VERSION=sha-<8> .` baut das Standalone-Image (Node 22, `USER node`, Port 3000). Gestartet wird `node idaria-server.mjs`: Nexts `server.js` plus das Weiterreichen des Canvas-WebSockets (`/idaria-ui/canvas`) an die Middleware. Veröffentlicht wird das Image von der Release-Pipeline des Cores als `ghcr.io/byte5ai/idaria-web-ui`. `MIDDLEWARE_URL` wird pro Request gelesen, ein Image läuft also überall.
- **TLS.** Hinter TLS `WEB_UI_PUBLIC_SCHEME=https` setzen. Das steuert das `X-Forwarded-Proto` an die Middleware und damit das `Secure`-Flag der Sitzung, außerdem `wss://` und `https://` im Pairing-Deskriptor.
- **Pairing.** `/.well-known/idaria-ui` beschreibt der Desktop-App den Canvas-Socket und die Anmeldung (`IDARIA_UI_INSTANCE_NAME`, `IDARIA_UI_PUBLIC_WS_URL`). Ohne erreichbare Middleware antwortet es `503`.
- **Umgebung.** Alle Variablen, die die App liest, stehen mit Erklärung in [.env.example](.env.example).
- **Healthcheck.** `GET /health` antwortet ohne Sitzung.

## Aufbau

Regeln, Struktur und Routen stehen in [CLAUDE.md](CLAUDE.md). Der Baukasten ist in [src/components/ui/README.md](src/components/ui/README.md) beschrieben.

- `design/tokens.json` und `design/design-system.md` kommen aus dem Designsystem. `npm run tokens` erzeugt daraus `src/app/tokens.css`.
- `design/boards/` enthält jedes Board als statische TSX-Referenz, erzeugt von `scripts/board-to-tsx.py`. Im Dev-Server zeigt `/design-preview/<board>` das Board, `/design-kit/<board>` die Muster aus dem Baukasten nachgestellt.
- `src/lib/core/` ist aus `idaria-core/web-ui/app/_lib` übernommen: die typisierte API-Schicht. Ändert sich die Admin-API im Core, muss diese Schicht nachgezogen werden.

## Prüfen

```bash
npm run typecheck
npm run lint
npm test
npm run i18n:check
npm run build
```

CI (`.github/workflows/ci.yml`) führt dieselben Schritte aus und baut das Docker-Image, ohne es zu veröffentlichen.

## Lizenz

MIT, siehe [LICENSE](LICENSE). Der Core liegt unter [byte5ai/idaria](https://github.com/byte5ai/idaria).
