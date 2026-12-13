// Outlook one-click setup, with an in-memory database and a fake Microsoft (no network).
// Checks: admin saves Client ID / secret / tenant (secret encrypted, never sent back), wrong secret is refused,
// Connect signs in and in one go sets default sender + reply tracking + runs the connection test, test email works,
// env vars still work when nothing is saved, non-admins cannot change the settings.
// Run: npx tsx tests/outlookSetup.test.mts
process.env.MYSQL_HOST = 'fake'; process.env.MYSQL_DATABASE = 'fake'; process.env.SESSION_SECRET = 'x'.repeat(40);
delete process.env.OUTLOOK_CLIENT_ID; delete process.env.OUTLOOK_CLIENT_SECRET; delete process.env.OUTLOOK_TENANT_ID;
const T = await import(new URL('../src/server/tableStore.ts', import.meta.url).href);
const O = await import(new URL('../src/server/outlook.ts', import.meta.url).href);
const expressMod: any = await import('express'); const express = expressMod.default || expressMod;
const assert = (c: any, m: string) => { if (!c) { console.error('FAIL', m); process.exit(1); } console.log('ok  ', m); };

// Fake doc store
const docs: Record<string, any> = {};
T.__setDbForTest({ collection: (c: string) => ({ doc: (id: string) => {
  const k = `${c}/${id}`;
  return { get: async () => ({ exists: !!docs[k], data: () => docs[k] ? JSON.parse(JSON.stringify(docs[k])) : undefined }),
    set: async (v: any, o?: any) => { docs[k] = o?.merge ? { ...(docs[k] || {}), ...v } : { ...v }; }, delete: async () => { delete docs[k]; } };
} }) });

const CID = '11111111-2222-3333-4444-555555555555', TEN = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee', SECRET = 'Abc8Q~good-secret-value';
const calls: string[] = []; const mails: any[] = [];
const realFetch = globalThis.fetch;
globalThis.fetch = (async (url: any, init: any = {}) => {
  const u = String(url);
  const json = (b: any, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } });
  if (u.startsWith('https://login.microsoftonline.com/')) {
    const b = new URLSearchParams(String(init.body)); calls.push(`${u.split('/')[3]} ${b.get('grant_type')}`);
    if (b.get('client_secret') !== SECRET) return json({ error: 'invalid_client', error_description: 'AADSTS7000215: Invalid client secret provided.' }, 401);
    if (b.get('grant_type') === 'client_credentials') return json({ access_token: 'app', expires_in: 3600 });
    return json({ access_token: 'h.' + Buffer.from(JSON.stringify({ scp: 'Mail.Read Mail.Send User.Read openid email' })).toString('base64url') + '.s', refresh_token: 'refresh-1', expires_in: 3600 });
  }
  if (u.startsWith('https://graph.microsoft.com/')) {
    if (u.includes('/me?')) return json({ mail: 'demo@mfilterit.com', displayName: 'Demo' });
    if (u.includes('/me/mailFolders/inbox')) return json({ id: 'inbox' });
    if (u.endsWith('/me/sendMail')) { mails.push(JSON.parse(init.body)); return new Response(null, { status: 202 }); }
    return json({ error: { message: 'unexpected ' + u } }, 400);
  }
  return realFetch(url, init);
}) as any;

let role: string | null = 'admin';
const app = express(); app.use(express.json());
app.use((req: any, _res: any, next: any) => { if (role) req.user = { email: 'admin@mfilterit.com', role }; next(); });
O.registerOutlookRoutes(app, { getCollection: async () => [], setCollection: async () => {} });
const server = app.listen(0); const port = (server.address() as any).port; const base = `http://127.0.0.1:${port}`;
const H = { 'content-type': 'application/json', 'x-forwarded-proto': 'http', 'x-forwarded-host': `127.0.0.1:${port}` };
const post = (p: string, b: any = {}) => fetch(base + p, { method: 'POST', headers: H, body: JSON.stringify(b) }).then(async r => ({ status: r.status, ...(await r.json()) }));
const status = () => fetch(base + '/api/integrations/outlook/status', { headers: H }).then(r => r.json());

let s = await status();
assert(!s.app_configured && !s.connected && s.redirect_uri === `http://127.0.0.1:${port}/api/integrations/outlook/callback`, 'not set up yet; redirect URL shown');

// ---- save details
let r = await post('/api/integrations/outlook/config', { client_id: 'nope', client_secret: SECRET, tenant_id: TEN });
assert(r.status === 400 && /Client ID/.test(r.message), 'a malformed Client ID is refused');
r = await post('/api/integrations/outlook/config', { client_id: CID, client_secret: 'wrong', tenant_id: TEN });
assert(r.status === 400 && /secret is wrong/.test(r.message) && !docs['_abm_meta/outlook_app'], 'a wrong secret is refused by Microsoft and not saved');
role = 'member';
r = await post('/api/integrations/outlook/config', { client_id: CID, client_secret: SECRET, tenant_id: TEN });
assert(r.status === 403, 'a non-admin cannot save the details');
role = 'admin';
r = await post('/api/integrations/outlook/config', { client_id: CID, client_secret: SECRET, tenant_id: TEN });
assert(r.ok, 'admin saves the details');
const saved = docs['_abm_meta/outlook_app'];
assert(saved.client_id === CID && saved.tenant_id === TEN && !JSON.stringify(saved).includes(SECRET), 'secret is stored encrypted, not in plain text');
s = await status();
assert(s.app_configured && s.source === 'settings' && s.client_id === CID && s.secret_saved && !JSON.stringify(s).includes(SECRET), 'status shows the saved details but never the secret');
r = await post('/api/integrations/outlook/config', { client_id: CID, client_secret: '', tenant_id: TEN });
assert(r.ok, 'saving again with an empty secret keeps the saved one');

// ---- one-click connect
const c = await fetch(base + '/api/integrations/outlook/connect', { headers: H, redirect: 'manual' });
const loc = c.headers.get('location') || '';
assert(loc.startsWith(`https://login.microsoftonline.com/${TEN}/oauth2/v2.0/authorize`) && loc.includes(`client_id=${CID}`), 'Connect sends the admin to Microsoft sign-in with the saved app');
const state = new URL(loc).searchParams.get('state')!;
const cb = await fetch(`${base}/api/integrations/outlook/callback?code=abc&state=${encodeURIComponent(state)}`, { headers: H, redirect: 'manual' });
const back = cb.headers.get('location') || '';
assert(back.startsWith('/?outlook=connected'), 'callback finishes and reports connected: ' + decodeURIComponent(back));
s = await status();
assert(s.connected && s.mailbox === 'demo@mfilterit.com' && s.default_sender && s.reply_tracking, 'mailbox is connected, default sender and reply tracking are on');
assert(s.last_check?.ok && s.last_check.checks.length === 3, 'the connection was tested right away');
assert(s.last_check.scopes.includes('Mail.Send') && /Permissions: Mail.Read, Mail.Send, User.Read/.test(s.last_check.checks[1].name), 'granted permissions are shown');
assert(!JSON.stringify(docs['_abm_meta/outlook']).includes('refresh-1'), 'refresh token is stored encrypted');

// ---- test + test email + preferences
r = await post('/api/integrations/outlook/test'); assert(r.ok, 'Test connection passes');
r = await post('/api/integrations/outlook/test-email', {}); assert(r.ok && mails[0].message.toRecipients[0].emailAddress.address === 'demo@mfilterit.com', 'test email goes to the mailbox itself by default');
r = await post('/api/integrations/outlook/preferences', { default_sender: false }); s = await status();
assert(!s.default_sender && s.reply_tracking, 'default sender can be switched off');

// ---- env fallback
await post('/api/integrations/outlook/config/clear');
process.env.OUTLOOK_CLIENT_ID = 'env-id'; process.env.OUTLOOK_CLIENT_SECRET = 'env-secret';
await new Promise(r => setTimeout(r, 10));
s = await status();
assert(s.app_configured && s.source === 'env' && s.client_id === 'env-id', 'env vars still work when nothing is saved');

server.close();
console.log('all Outlook setup checks passed');
process.exit(0);
