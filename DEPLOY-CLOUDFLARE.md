# Deploy ABM Agent on Cloudflare (with TiDB)

The app runs unchanged in one Cloudflare Container. A small Worker sends traffic to it and pings it every 5 minutes, so autopilot, the mail chain and the job worker never stop.
Cost: Workers Paid plan ($5/month) plus about $25/month for the always-on `standard-1` container (4 GB RAM).

## Run these in the GitHub Codespace (it has Docker)

```bash
git fetch origin claude/project-thread-hr4zc9 && git checkout claude/project-thread-hr4zc9
cd cloudflare && npm install
export CLOUDFLARE_ACCOUNT_ID=your_account_id
export CLOUDFLARE_API_TOKEN=your_api_token
```

Put every key in `app/.env` (TiDB host/user/password, SESSION_SECRET, ADMIN_*, AI keys, Outlook…), with
`MYSQL_HOST=gateway01.ap-northeast-1.prod.aws.tidbcloud.com`, `MYSQL_PORT=4000`, `MYSQL_DATABASE=abm_agent`, `MYSQL_SSL=true`.
Then send them all to Cloudflare as secrets and deploy:

```bash
node -e "const d=require('dotenv').parse(require('fs').readFileSync('../app/.env'));for(const k in d)if(!d[k])delete d[k];require('fs').writeFileSync('/tmp/abm-secrets.json',JSON.stringify(d))"
npx wrangler secret bulk /tmp/abm-secrets.json && rm /tmp/abm-secrets.json
npx wrangler deploy
```

The first deploy builds the image and takes 5–10 minutes. It prints the address, e.g. `https://abm-agent.<you>.workers.dev`.
The first page load after a deploy can take about a minute while the container starts.

Then set `APP_URL` to that address and redeploy secrets:
```bash
echo 'https://abm-agent.<you>.workers.dev' | npx wrangler secret put APP_URL
```
Outlook: in Azure add the redirect URL `<APP_URL>/api/integrations/outlook/callback`.

Logs: `npx wrangler tail`. Update after code changes: `npx wrangler deploy` again.
