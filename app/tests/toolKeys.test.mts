// Settings → Integrations → All tools: keys saved in the app replace .env without a restart.
// Checks: saved key goes into process.env and wins over .env, removing it brings the .env value back,
// aliases (GROK_API_KEY) follow, secrets are never sent to the page, unknown keys / bad select values are ignored,
// the database copy is encrypted and restores keys on a fresh machine, non-admins are refused, onChange fires.
// Run: npx tsx tests/toolKeys.test.mts
import fs from 'fs'; import os from 'os'; import path from 'path';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'toolkeys-'));
process.env.MFILTERIT_CONFIG_DIR = dir;
process.env.OPENAI_API_KEY = 'sk-from-env';
delete process.env.GEMINI_API_KEY; delete process.env.GROK; delete process.env.GROK_API_KEY; delete process.env.XAI_API_KEY; delete process.env.AI_PROVIDER;
const K = await import(new URL('../src/server/toolKeys.ts', import.meta.url).href);
const expressMod: any = await import('express'); const express = expressMod.default || expressMod;
const assert = (c: any, m: string) => { if (!c) { console.error('FAIL', m); process.exit(1); } console.log('ok  ', m); };

K.loadToolKeysSync();
assert(process.env.OPENAI_API_KEY === 'sk-from-env', 'nothing saved: .env value is used');

// Fake database
const docs: Record<string, any> = {};
const fakeDb = () => ({ collection: (c: string) => ({ doc: (id: string) => ({
  get: async () => ({ exists: !!docs[`${c}/${id}`], data: () => docs[`${c}/${id}`] }),
  set: async (v: any) => { docs[`${c}/${id}`] = JSON.parse(JSON.stringify(v)); },
}) }) });
let role = 'admin'; const changes: string[][] = [];
const app = express(); app.use(express.json());
K.registerToolKeyRoutes(app, {
  db: fakeDb, dbConfigured: () => true, secret: () => 'z'.repeat(40),
  onChange: (c: string[]) => changes.push(c),
  requireAdmin: async (_req: any, res: any) => { if (role !== 'admin') { res.status(403).json({ error: true }); return null; } return 'a@x.com'; },
});
const server = app.listen(0); const base = `http://127.0.0.1:${(server.address() as any).port}`;
const call = async (method: string, p: string, body?: any) => { const r = await fetch(base + p, { method, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, d: await r.json() }; };

let r = await call('PUT', '/api/settings/tool-keys', { values: { GEMINI_API_KEY: '  AIza-saved-key-1234 ', GROK: 'xai-abc', AI_PROVIDER: 'gemini', ABM_MANAGER_LLM: 'bogus', SESSION_SECRET: 'nope', OPENAI_API_KEY: 'sk-saved-9999' } });
assert(r.status === 200 && r.d.success, 'admin can save');
assert(process.env.GEMINI_API_KEY === 'AIza-saved-key-1234', 'saved key is in process.env at once (trimmed)');
assert(process.env.OPENAI_API_KEY === 'sk-saved-9999', 'saved key wins over .env');
assert(process.env.GROK === 'xai-abc' && process.env.GROK_API_KEY === 'xai-abc' && process.env.XAI_API_KEY === 'xai-abc', 'aliases are set too');
assert(process.env.AI_PROVIDER === 'gemini', 'AI choice saved');
assert(!process.env.ABM_MANAGER_LLM, 'invalid select value ignored');
assert(process.env.SESSION_SECRET !== 'nope', 'keys outside the list are ignored');
assert(changes.length === 1 && changes[0].includes('GEMINI_API_KEY') && changes[0].includes('OPENAI_API_KEY'), 'onChange gets the changed keys');
// Gemini/OpenAI/Grok are testable, so the save tried to test them (no network here: just must return a result object)
assert(typeof r.d.tests === 'object', 'changed tools are tested after save');

const page = JSON.stringify(r.d.tools);
assert(!page.includes('AIza-saved-key-1234') && !page.includes('sk-saved-9999') && !page.includes('sk-from-env'), 'secrets never sent to the page');
const openai = r.d.tools.find((t: any) => t.id === 'openai').fields.find((f: any) => f.env === 'OPENAI_API_KEY');
assert(openai.source === 'settings' && openai.masked === 'sk-••••9999', 'source and masked hint shown');

const file = JSON.parse(fs.readFileSync(path.join(dir, 'tool-keys.json'), 'utf-8'));
assert(file.values.GEMINI_API_KEY === 'AIza-saved-key-1234', 'kept in the local file');
const stored = JSON.stringify(docs);
assert(stored.includes('values_enc') && !stored.includes('AIza-saved-key-1234'), 'database copy is encrypted');

// Remove the saved OpenAI key -> .env value comes back
r = await call('PUT', '/api/settings/tool-keys', { values: { OPENAI_API_KEY: null } });
assert(process.env.OPENAI_API_KEY === 'sk-from-env', 'removing a saved key brings the .env value back');
assert(process.env.GEMINI_API_KEY === 'AIza-saved-key-1234', 'other keys untouched');

role = 'member';
r = await call('PUT', '/api/settings/tool-keys', { values: { GEMINI_API_KEY: 'x' } });
assert(r.status === 403 && process.env.GEMINI_API_KEY === 'AIza-saved-key-1234', 'non-admin cannot change keys');
r = await call('GET', '/api/settings/tool-keys');
assert(r.status === 403, 'non-admin cannot read the list');
role = 'admin';

r = await call('POST', '/api/settings/tool-keys/test/claude');
assert(r.d.ok === false && /not set/.test(r.d.message), 'test of a tool without a key says so');

// Fresh machine: no local file -> restored from the encrypted database copy
fs.rmSync(path.join(dir, 'tool-keys.json'));
K.__resetToolKeysForTest(); delete process.env.GEMINI_API_KEY; delete process.env.GROK;
K.loadToolKeysSync();
assert(!process.env.GEMINI_API_KEY, 'no local file: nothing applied yet');
const restored: string[][] = [];
K.registerToolKeyRoutes(express(), { db: fakeDb, dbConfigured: () => true, secret: () => 'z'.repeat(40), onChange: (c: string[]) => restored.push(c), requireAdmin: async () => 'a' });
await K.syncFromDb();
assert(process.env.GEMINI_API_KEY === 'AIza-saved-key-1234' && process.env.GROK === 'xai-abc', 'restored from the database copy');
assert(restored.length >= 1 && fs.existsSync(path.join(dir, 'tool-keys.json')), 'clients rebuilt and local file written again');

server.close(); fs.rmSync(dir, { recursive: true, force: true });
console.log('all tool key tests passed');
process.exit(0);
