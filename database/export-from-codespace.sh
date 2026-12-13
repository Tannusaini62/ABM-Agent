#!/usr/bin/env bash
# Run this INSIDE your GitHub Codespace (repository root) to export what is not in Git:
# your keys (.env files) and your MySQL data. Output goes to ./abm-export/ . Download that folder
# (right-click > Download in the VS Code file tree) and keep it private: it contains secrets.
set -euo pipefail
OUT=abm-export; mkdir -p "$OUT"
[ -f app/.env ] && cp app/.env "$OUT/app.env" && echo "Copied app/.env"
[ -f /workspaces/.mfilterit-config/.env ] && cp /workspaces/.mfilterit-config/.env "$OUT/mfilterit-config.env" && echo "Copied /workspaces/.mfilterit-config/.env"
[ -f /workspaces/.mfilterit-config/session-secret ] && cp /workspaces/.mfilterit-config/session-secret "$OUT/session-secret" && echo "Copied local session secret"
# Load MySQL settings from the env files
set -a; for f in /workspaces/.mfilterit-config/.env app/.env; do [ -f "$f" ] && . "$f"; done; set +a
DB="${MYSQL_DATABASE:-${DB_NAME:-abm_agent}}"
mysqldump --single-transaction --routines --no-tablespaces \
  -h "${MYSQL_HOST:-127.0.0.1}" -P "${MYSQL_PORT:-3306}" -u "${MYSQL_USER:-root}" ${MYSQL_PASSWORD:+-p"$MYSQL_PASSWORD"} \
  "$DB" > "$OUT/abm_agent_dump.sql"
echo "Database dumped to $OUT/abm_agent_dump.sql"
echo "Done. Download the $OUT folder. Do not commit it."
