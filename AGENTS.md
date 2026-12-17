<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Setup für Agenten

Dieses Repo ist die Oberfläche von idaria. Der Kernel liegt in [`byte5ai/idaria`](https://github.com/byte5ai/idaria); ohne laufenden Kernel zeigt die App nur die Anmeldung. Die Schritte laufen ohne Rückfrage durch.

1. **Voraussetzungen prüfen:** `node -v` (22.x), `docker compose version` (v2), `git --version`. Fehlt etwas: stoppen und melden, nichts systemweit installieren.
2. **Kernel starten** (in einem eigenen Verzeichnis neben diesem Repo, nicht darin):
   ```bash
   git clone https://github.com/byte5ai/idaria.git ../idaria   # entfällt, wenn vorhanden
   cd ../idaria && docker compose up -d postgres middleware
   curl -fsS http://localhost:8080/health
   docker compose logs middleware | grep "setup token"
   ```
   `postgres middleware` startet den Kernel ohne das veröffentlichte UI-Image. Sind 8080 oder 5432 belegt: melden, keine fremden Prozesse beenden.
3. **App starten:**
   ```bash
   cp .env.example .env.local    # MIDDLEWARE_URL=http://127.0.0.1:8080, nur wenn .env.local fehlt
   npm install
   npm run dev                   # http://localhost:3400
   curl -fsS http://localhost:3400/health   # service "idaria-admin"
   ```
4. **Übergabe:** URLs und die Zeile mit dem Setup-Token nennen. Den ersten Admin legt der Mensch im Browser an. Keine Zugangsdaten erfinden, keine Secrets ausgeben oder committen.

**Vor jedem PR:** `npm run typecheck`, `npm run lint`, `npm test`, `npm run i18n:check`, `npm run build`. CI führt dasselbe aus.

**Regeln für Änderungen** (Design, Styling, Struktur, i18n, Routen) stehen in [CLAUDE.md](CLAUDE.md) und gelten für jeden Agenten, nicht nur für Claude Code.

**Ausliefern:** Nach dem Merge hier braucht es im Core einen PR, der `ref` in `admin-ui.json` auf den neuen Commit (voller 40-stelliger SHA) setzt. Erst das Release des Cores veröffentlicht das Image.

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
