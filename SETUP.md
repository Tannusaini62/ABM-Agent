# mFilterIt ABM Agent: setup

Code from GitHub `main` at commit ab1aa23 (13 Dec 2026, includes PRs up to #53 and #40).
No API keys are in this package. Use your own (see step 3).

## What's inside

| Path | What it is |
|---|---|
| `app/` | The app: Express server (`server.ts`) + React/Vite front end (`src/`) |
| `app/.env.example` | Every setting the app reads, with comments. Copy to `app/.env` |
| `database/00_create_database.sql` | Creates the `abm_agent` database and a MySQL user |
| `database/01_schema.sql` | All core tables (optional: the app creates them itself on first start) |
| `database/02_seed.sql` | Notes on seed data (none is needed) |
| `database/export-from-codespace.sh` | Exports your keys and MySQL data out of your Codespace |
| `scripts/` | `npm run dev` launcher and MySQL keeper |

## Requirements

- Node.js 20 or newer (22 recommended) and npm
- MySQL 8 (or MariaDB 10.6+)

## 1. Install

```bash
unzip ABM-Agent.zip && cd ABM-Agent
npm install            # also installs app/ packages
```

## 2. Database

```bash
# Linux:  sudo apt install mysql-server && sudo service mysql start
# macOS:  brew install mysql && brew services start mysql
# Windows: install MySQL 8 Community Server
mysql -u root -p < database/00_create_database.sql     # edit the password inside first
mysql -u abm_user -p abm_agent < database/01_schema.sql  # optional
```

## 3. Keys (.env)

```bash
cp app/.env.example app/.env
```

Fill in at least: `MYSQL_*`, `SESSION_SECRET` (`openssl rand -hex 32`), `ADMIN_EMAIL`, `ADMIN_PASSWORD`,
`ALLOWED_LOGIN_EMAILS`, `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`, `APOLLO_API_KEY`,
and Outlook (`OUTLOOK_CLIENT_ID`, `OUTLOOK_CLIENT_SECRET`, `OUTLOOK_TENANT_ID`) if you send email.

**Bringing your real keys and data from the Codespace:** open the Codespace, copy
`database/export-from-codespace.sh` into the repo root there, and run `bash export-from-codespace.sh`.
It collects `app/.env`, `/workspaces/.mfilterit-config/.env`, the local session secret and a MySQL dump into
`abm-export/`. Download that folder, then on the new machine:

```bash
cp abm-export/app.env app/.env                    # or merge mfilterit-config.env into it
mysql -u abm_user -p abm_agent < abm-export/abm_agent_dump.sql
```

If the Codespace had no `SESSION_SECRET` set, put the contents of `abm-export/session-secret` into
`SESSION_SECRET=` so the saved Outlook/Drive connections in the database can still be decrypted.
Update `MYSQL_*` to the new server's values. Keep `abm-export/` private and out of Git.

## 4. Run

```bash
ABM_NO_AUTO_UPDATE=1 npm run dev     # http://localhost:3000
```

`ABM_NO_AUTO_UPDATE=1` stops the launcher from pulling GitHub every minute (this zip has no Git
history). If you clone the repository from GitHub instead, plain `npm run dev` keeps itself up to date.

Production: `npm run build` then `npm start` (set `NODE_ENV=production`, `APP_URL`, `SESSION_SECRET`,
`ALLOWED_LOGIN_EMAILS`).

## 5. Check

- `GET /api/health/ai` shows which AI keys and models work.
- Settings → Integrations: connect Outlook (redirect URI `<APP_URL>/api/integrations/outlook/callback`) and Google Drive.
- `cd app && npx tsc --noEmit && npm test`

More detail on features: `app/README.md`.
