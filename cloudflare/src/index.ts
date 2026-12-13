import { Container, getContainer } from '@cloudflare/containers';

// Settings passed from Worker secrets/vars into the app (set them with `wrangler secret put NAME`).
const KEYS = ['APP_URL','MYSQL_HOST','MYSQL_PORT','MYSQL_USER','MYSQL_PASSWORD','MYSQL_DATABASE','MYSQL_SSL','SESSION_SECRET','ADMIN_EMAIL','ADMIN_PASSWORD','ALLOWED_LOGIN_EMAILS','APP_USERS','RECOVERY_CODE','CRON_SECRET','ANTHROPIC_API_KEY','OPENAI_API_KEY','GEMINI_API_KEY','GROK','OPEN_ROUTERS','APOLLO_API_KEY','OUTLOOK_CLIENT_ID','OUTLOOK_CLIENT_SECRET','OUTLOOK_TENANT_ID','SMTP_HOST','SMTP_PORT','SMTP_SECURE','SMTP_USER','SMTP_PASS','SMTP_FROM','MAILCHIMP_API_KEY','MAILCHIMP_SERVER_PREFIX','GOOGLE_CLIENT_ID','GOOGLE_CLIENT_SECRET','GOOGLE_REFRESH_TOKEN','GOOGLE_DRIVE_ROOT_FOLDER_ID'];

export class AbmApp extends Container {
  defaultPort = 8080;
  sleepAfter = '2h'; // the cron below pings every 5 minutes, so it never sleeps
  enableInternet = true;
  constructor(ctx: any, env: any) {
    super(ctx, env);
    this.envVars = Object.fromEntries(KEYS.filter(k => env[k] != null && env[k] !== '').map(k => [k, String(env[k])]));
  }
}

// One instance only, so the background workers (autopilot, mail chain, jobs) run once.
const app = (env: any) => getContainer(env.ABM_APP, 'main');

export default {
  fetch: (req: Request, env: any) => app(env).fetch(req),
  // Keeps the app awake so autopilot and the 3-day follow-up emails keep running.
  scheduled: async (_e: any, env: any) => { await app(env).fetch(new Request('http://app/api/health/integrations')); },
};
