// "All tools" keys: every API key and setting the app used to need in app/.env can be entered in
// Settings → Integrations → All tools. Saved values are put into process.env right away, so every tool
// (OpenAI, Gemini, Claude, Apollo, Mailchimp, SMTP, Outlook, Google Drive...) connects without a restart
// and without editing .env.
//
// Order: a value saved in Settings wins; when it is cleared, the value from .env / the environment is used again.
// Kept in two places so it survives restarts, rebuilds and re-clones:
//   1. <config dir>/tool-keys.json (outside the code folder; same folder as the permanent .env), file mode 0600
//   2. MySQL _abm_meta/tool_keys, every value ENCRYPTED with the app secret (backup, and shared by all server instances)
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { Express, Request, Response } from 'express';

export type FieldKind = 'secret' | 'text' | 'select';
export interface ToolField { env: string; label: string; kind: FieldKind; placeholder?: string; help?: string; options?: { value: string; label: string }[]; aliases?: string[] }
export interface ToolDef { id: string; name: string; group: 'AI models' | 'Data' | 'Email' | 'Files' | 'App'; description: string; docs?: string; fields: ToolField[]; testable?: boolean }

const PROVIDERS = [
  { value: '', label: 'Automatic (first connected AI)' },
  { value: 'openai', label: 'OpenAI (ChatGPT)' },
  { value: 'gemini', label: 'Google Gemini' },
  { value: 'claude', label: 'Claude (Anthropic)' },
];

export const TOOLS: ToolDef[] = [
  { id: 'ai_choice', name: 'AI model choice', group: 'AI models', description: 'Which AI the app uses. The AI ABM Manager can use its own AI and model.',
    fields: [
      { env: 'AI_PROVIDER', label: 'Main AI for research and writing', kind: 'select', options: PROVIDERS, help: 'Automatic tries Claude, then OpenAI, then Gemini (only the ones that have a key).' },
      { env: 'ABM_MANAGER_LLM', label: 'AI ABM Manager AI', kind: 'select', options: [{ value: '', label: 'Same as main AI' }, ...PROVIDERS.slice(1)], help: 'Reads your campaign prompt and "change with a prompt" requests.' },
      { env: 'ABM_MANAGER_MODEL', label: 'AI ABM Manager model (optional)', kind: 'text', placeholder: 'e.g. gpt-4o or gemini-3.8-flash', help: 'Leave empty to use that AI\'s default model.' },
    ] },
  { id: 'openai', name: 'OpenAI', group: 'AI models', description: 'Company search, web research, email design.', docs: 'https://platform.openai.com/api-keys', testable: true,
    fields: [
      { env: 'OPENAI_API_KEY', label: 'API key', kind: 'secret', placeholder: 'sk-...' },
      { env: 'OPENAI_MODEL', label: 'Model', kind: 'text', placeholder: 'gpt-4o' },
      { env: 'OPENAI_RESEARCH_MODEL', label: 'Web research model', kind: 'text', placeholder: 'same as Model' },
      { env: 'OPENAI_COMPANY_MODEL', label: 'Company search model', kind: 'text', placeholder: 'default' },
    ] },
  { id: 'gemini', name: 'Google Gemini', group: 'AI models', description: 'Emails, images, Google Search research.', docs: 'https://aistudio.google.com/apikey', testable: true,
    fields: [
      { env: 'GEMINI_API_KEY', label: 'API key', kind: 'secret', placeholder: 'AIza...' },
      { env: 'GEMINI_MODEL', label: 'Model', kind: 'text', placeholder: 'gemini-3.8-flash' },
      { env: 'EMAIL_GEMINI_MODEL', label: 'Email writing model', kind: 'text', placeholder: 'default' },
      { env: 'GEMINI_COMPANY_MODEL', label: 'Company search model', kind: 'text', placeholder: 'default' },
      { env: 'GEMINI_IMAGE_MODEL', label: 'Image model', kind: 'text', placeholder: 'default' },
      { env: 'GEMINI_EMAIL_API_KEY', label: 'Extra key for emails (optional)', kind: 'secret' },
    ] },
  { id: 'claude', name: 'Claude (Anthropic)', group: 'AI models', description: 'Optional. Leave empty if you do not use Claude.', docs: 'https://console.anthropic.com/settings/keys', testable: true,
    fields: [
      { env: 'ANTHROPIC_API_KEY', label: 'API key', kind: 'secret', placeholder: 'sk-ant-...' },
      { env: 'ANTHROPIC_RESEARCH_MODEL', label: 'Research model', kind: 'text', placeholder: 'claude-sonnet-5-5' },
      { env: 'ANTHROPIC_FAST_MODEL', label: 'Fast model', kind: 'text', placeholder: 'claude-haiku-5-5' },
    ] },
  { id: 'grok', name: 'Grok (xAI)', group: 'AI models', description: 'Optional backup AI.', docs: 'https://console.x.ai', testable: true,
    fields: [{ env: 'GROK', label: 'API key', kind: 'secret', placeholder: 'xai-...', aliases: ['GROK_API_KEY', 'XAI_API_KEY'] }] },
  { id: 'openrouter', name: 'OpenRouter', group: 'AI models', description: 'Optional backup AI.', docs: 'https://openrouter.ai/keys', testable: true,
    fields: [{ env: 'OPEN_ROUTERS', label: 'API key', kind: 'secret', placeholder: 'sk-or-...', aliases: ['OPENROUTER_API_KEY'] }] },
  { id: 'apollo', name: 'Apollo.io', group: 'Data', description: 'Company and people data.', docs: 'https://app.apollo.io/#/settings/integrations/api', testable: true,
    fields: [{ env: 'APOLLO_API_KEY', label: 'API key', kind: 'secret' }] },
  { id: 'mailchimp', name: 'Mailchimp', group: 'Email', description: 'Audiences and email lists.', docs: 'https://us1.admin.mailchimp.com/account/api/', testable: true,
    fields: [
      { env: 'MAILCHIMP_API_KEY', label: 'API key', kind: 'secret', placeholder: 'xxxx-us11' },
      { env: 'MAILCHIMP_SERVER_PREFIX', label: 'Server prefix', kind: 'text', placeholder: 'read from the key (e.g. us11)' },
    ] },
  { id: 'smtp', name: 'SMTP email', group: 'Email', description: 'Other way to send email (Gmail, Zoho, SES...).', testable: true,
    fields: [
      { env: 'SMTP_HOST', label: 'Host', kind: 'text', placeholder: 'smtp.gmail.com' },
      { env: 'SMTP_PORT', label: 'Port', kind: 'text', placeholder: '587' },
      { env: 'SMTP_SECURE', label: 'SSL (port 465)', kind: 'select', options: [{ value: '', label: 'No' }, { value: 'true', label: 'Yes' }] },
      { env: 'SMTP_USER', label: 'User', kind: 'text' },
      { env: 'SMTP_PASS', label: 'Password', kind: 'secret' },
      { env: 'SMTP_FROM', label: 'From address', kind: 'text', placeholder: 'Name <you@company.com>' },
    ] },
  { id: 'outlook', name: 'Outlook / Microsoft 365 app', group: 'Email', description: 'Azure app details. After saving, click "Connect Outlook" in the Connections tab.',
    fields: [
      { env: 'OUTLOOK_CLIENT_ID', label: 'Client ID', kind: 'text' },
      { env: 'OUTLOOK_CLIENT_SECRET', label: 'Client secret', kind: 'secret' },
      { env: 'OUTLOOK_TENANT_ID', label: 'Tenant ID', kind: 'text', placeholder: 'common' },
    ] },
  { id: 'google_drive', name: 'Google Drive', group: 'Files', description: 'Decks, case studies, images. After saving, click "Connect Google Drive" in the Connections tab.',
    fields: [
      { env: 'GOOGLE_CLIENT_ID', label: 'OAuth client ID', kind: 'text' },
      { env: 'GOOGLE_CLIENT_SECRET', label: 'OAuth client secret', kind: 'secret' },
      { env: 'GOOGLE_REFRESH_TOKEN', label: 'Refresh token (optional)', kind: 'secret' },
      { env: 'GOOGLE_DRIVE_ROOT_FOLDER_ID', label: 'Root folder ID (optional)', kind: 'text' },
    ] },
  { id: 'app', name: 'App address', group: 'App', description: 'Public address used in email links, open tracking and sign-in redirects.',
    fields: [
      { env: 'APP_URL', label: 'App URL', kind: 'text', placeholder: 'https://abm.yourcompany.com' },
      { env: 'PUBLIC_URL', label: 'Public URL (optional)', kind: 'text' },
    ] },
];

const FIELDS = new Map<string, ToolField>();
for (const t of TOOLS) for (const f of t.fields) FIELDS.set(f.env, f);
export const isToolKey = (env: string) => FIELDS.has(env);

// ---- where it is kept ----
export const configDir = () => process.env.MFILTERIT_CONFIG_DIR
  || (fs.existsSync('/workspaces') ? '/workspaces/.mfilterit-config' : path.join(process.env.HOME || process.cwd(), '.mfilterit'));
const fileOf = () => path.join(configDir(), 'tool-keys.json');

/** Values from .env / the environment, before anything saved in Settings was applied. */
const original: Record<string, string | undefined> = {};
let originalTaken = false;
let saved: Record<string, string> = {};
let savedAt: string | null = null;

function takeOriginal() {
  if (originalTaken) return;
  for (const f of FIELDS.values()) {
    original[f.env] = process.env[f.env];
    for (const a of f.aliases || []) original[a] = process.env[a];
  }
  originalTaken = true;
}

/** Puts the saved values into process.env; a key that is not saved gets its .env value back. */
export function applyToEnv(values: Record<string, string>) {
  takeOriginal();
  for (const f of FIELDS.values()) {
    const v = values[f.env];
    const names = [f.env, ...(f.aliases || [])];
    if (typeof v === 'string' && v.trim() !== '') {
      for (const n of names) process.env[n] = v.trim();
    } else {
      for (const n of names) { if (original[n] === undefined) delete process.env[n]; else process.env[n] = original[n]; }
    }
  }
}

/** Only known keys, trimmed, empty ones dropped. Pure (tested). */
export function cleanValues(raw: any): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw || {})) {
    if (!FIELDS.has(k) || typeof v !== 'string') continue;
    const t = v.trim(); if (!t || t.length > 4000) continue;
    const f = FIELDS.get(k)!;
    if (f.kind === 'select' && !(f.options || []).some(o => o.value === t)) continue;
    out[k] = t;
  }
  return out;
}

/** Reads the local file and applies it. Call once at start, right after dotenv, before any client is created. */
export function loadToolKeysSync(): void {
  takeOriginal();
  try {
    const d = JSON.parse(fs.readFileSync(fileOf(), 'utf-8'));
    saved = cleanValues(d?.values); savedAt = d?.saved_at || null;
    applyToEnv(saved);
    if (Object.keys(saved).length) console.log(`[Tool keys] ${Object.keys(saved).length} setting(s) loaded from Settings (${fileOf()})`);
  } catch { /* nothing saved yet */ }
}

function writeFile() {
  try {
    fs.mkdirSync(configDir(), { recursive: true, mode: 0o700 });
    fs.writeFileSync(fileOf(), JSON.stringify({ saved_at: savedAt, values: saved }, null, 2), { encoding: 'utf-8', mode: 0o600 });
    return true;
  } catch (e: any) { console.warn('[Tool keys] could not write the local file (the database copy is still used):', e?.message); return false; }
}

// ---- database copy (encrypted) ----
type Deps = {
  db?: () => any; dbConfigured?: () => boolean; secret?: () => string;
  /** Called after keys change, so the server rebuilds its AI clients, Apollo/Mailchimp keys, SMTP transport. */
  onChange?: (changed: string[]) => void;
  requireAdmin: (req: Request, res: Response) => Promise<string | null>;
  /** Extra testers that need server internals (e.g. SMTP verify). */
  test?: Partial<Record<string, () => Promise<string>>>;
  log?: (action: string, details: string) => Promise<any> | void;
};
let deps: Deps | null = null;
const doc = () => deps!.db!().collection('_abm_meta').doc('tool_keys');
const encKey = () => crypto.createHash('sha256').update('abm-tool-keys:' + deps!.secret!()).digest();
const enc = (t: string) => { const iv = crypto.randomBytes(12); const c = crypto.createCipheriv('aes-256-gcm', encKey(), iv); const e = Buffer.concat([c.update(t, 'utf8'), c.final()]); return [iv, c.getAuthTag(), e].map(b => b.toString('base64')).join('.'); };
const dec = (b: string) => { const [iv, tag, e] = b.split('.').map(x => Buffer.from(x, 'base64')); const d = crypto.createDecipheriv('aes-256-gcm', encKey(), iv); d.setAuthTag(tag); return Buffer.concat([d.update(e), d.final()]).toString('utf8'); };
const dbOn = () => !!(deps?.db && deps.dbConfigured?.() && deps.secret);

async function saveToDb() {
  if (!dbOn()) return;
  await doc().set({ saved_at: savedAt, values_enc: enc(JSON.stringify(saved)) });
}
async function readDb(): Promise<{ saved_at: string | null; values: Record<string, string> } | null> {
  if (!dbOn()) return null;
  const d: any = (await doc().get()).data();
  if (!d?.values_enc) return null;
  try { return { saved_at: d.saved_at || null, values: cleanValues(JSON.parse(dec(d.values_enc))) }; }
  catch (e: any) { console.warn('[Tool keys] the database copy could not be read (was SESSION_SECRET changed?):', e?.message); return null; }
}
function changedKeys(a: Record<string, string>, b: Record<string, string>) {
  return Array.from(new Set([...Object.keys(a), ...Object.keys(b)])).filter(k => a[k] !== b[k]);
}
/** Picks up keys saved on another server instance (or restores them when the local file is gone). */
export async function syncFromDb(): Promise<void> {
  try {
    const r = await readDb(); if (!r) return;
    if (r.saved_at && savedAt && r.saved_at <= savedAt) return;
    const ch = changedKeys(saved, r.values);
    saved = r.values; savedAt = r.saved_at; writeFile();
    if (ch.length) { applyToEnv(saved); deps?.onChange?.(ch); console.log(`[Tool keys] ${ch.length} setting(s) updated from the database`); }
  } catch (e: any) { console.warn('[Tool keys] database sync failed:', e?.message); }
}

// ---- what the page sees ----
const mask = (v: string) => v.length <= 8 ? '••••' : `${v.slice(0, 3)}••••${v.slice(-4)}`;
export function toolStatus() {
  return TOOLS.map(t => ({
    id: t.id, name: t.name, group: t.group, description: t.description, docs: t.docs || null, testable: !!t.testable,
    connected: t.fields.filter(f => f.kind === 'secret').every(f => !!process.env[f.env]) && t.fields.some(f => !!process.env[f.env]),
    fields: t.fields.map(f => {
      const s = saved[f.env]; const e = original[f.env] || (f.aliases || []).map(a => original[a]).find(Boolean);
      const cur = s || e || '';
      return { env: f.env, label: f.label, kind: f.kind, placeholder: f.placeholder || null, help: f.help || null, options: f.options || null,
        source: s ? 'settings' : e ? 'env' : 'none',
        // Secrets are never sent back to the page; only a masked hint.
        value: f.kind === 'secret' ? '' : cur, masked: f.kind === 'secret' && cur ? mask(cur) : null };
    }),
  }));
}

// ---- connection tests ----
const timed = (u: string, init: RequestInit = {}) => fetch(u, { ...init, signal: AbortSignal.timeout(10_000) });
async function check(r: globalThis.Response, ok: (d: any) => string): Promise<string> {
  const d: any = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d?.error?.message || d?.error || d?.message || d?.detail || `HTTP ${r.status}`);
  return ok(d);
}
const builtInTests: Record<string, () => Promise<string>> = {
  openai: async () => check(await timed('https://api.openai.com/v1/models', { headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}` } }), d => `Connected (${(d.data || []).length} models)`),
  gemini: async () => check(await timed(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(String(process.env.GEMINI_API_KEY))}`), d => `Connected (${(d.models || []).length} models)`),
  claude: async () => check(await timed(`${(process.env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com').replace(/\/+$/, '')}/v1/models`, { headers: { 'x-api-key': String(process.env.ANTHROPIC_API_KEY), 'anthropic-version': '2023-06-01' } }), d => `Connected (${(d.data || []).length} models)`),
  grok: async () => check(await timed('https://api.x.ai/v1/models', { headers: { Authorization: `Bearer ${process.env.GROK}` } }), () => 'Connected'),
  openrouter: async () => check(await timed('https://openrouter.ai/api/v1/key', { headers: { Authorization: `Bearer ${process.env.OPEN_ROUTERS}` } }), () => 'Connected'),
  apollo: async () => check(await timed('https://api.apollo.io/v1/auth/health', { headers: { 'X-Api-Key': String(process.env.APOLLO_API_KEY), 'Cache-Control': 'no-cache' } }), d => { if (d.is_logged_in === false) throw new Error('Apollo did not accept this key'); return 'Connected'; }),
  mailchimp: async () => {
    const k = String(process.env.MAILCHIMP_API_KEY); const dc = process.env.MAILCHIMP_SERVER_PREFIX || k.split('-')[1] || 'us1';
    return check(await timed(`https://${dc}.api.mailchimp.com/3.0/ping`, { headers: { Authorization: 'Basic ' + Buffer.from('any:' + k).toString('base64') } }), () => 'Connected');
  },
};
export async function testTool(id: string): Promise<{ ok: boolean; message: string }> {
  const t = TOOLS.find(x => x.id === id);
  if (!t) return { ok: false, message: 'Unknown tool' };
  const main = t.fields.find(f => f.kind === 'secret') || t.fields[0];
  if (main && !process.env[main.env]) return { ok: false, message: `${main.label} is not set` };
  const fn = deps?.test?.[id] || builtInTests[id];
  if (!fn) return { ok: true, message: 'Saved' };
  try { return { ok: true, message: await fn() }; }
  catch (e: any) { return { ok: false, message: String(e?.message || e).slice(0, 300) }; }
}

/** Saves new values. `patch`: key -> new value, or '' / null to remove it (then .env is used again). Keys not in patch stay. */
export async function saveToolKeys(patch: Record<string, string | null>): Promise<string[]> {
  const next = { ...saved };
  for (const [k, v] of Object.entries(patch || {})) {
    if (!FIELDS.has(k)) continue;
    if (v === null || (typeof v === 'string' && v.trim() === '')) delete next[k];
    else if (typeof v === 'string') next[k] = v;
  }
  const cleaned = cleanValues(next);
  const ch = changedKeys(saved, cleaned);
  if (!ch.length) return [];
  saved = cleaned; savedAt = new Date().toISOString();
  applyToEnv(saved);
  const wroteFile = writeFile();
  try { await saveToDb(); }
  catch (e: any) { if (!wroteFile) throw new Error(`Could not save: ${e?.message}`); console.warn('[Tool keys] database copy not saved:', e?.message); }
  deps?.onChange?.(ch);
  return ch;
}

export function registerToolKeyRoutes(app: Express, d: Deps) {
  deps = d;
  // Restore from the database when this machine has no local file (fresh clone, Vercel), then keep in step.
  if (dbOn()) { syncFromDb(); setInterval(syncFromDb, 60_000).unref?.(); }

  app.get('/api/settings/tool-keys', async (req: Request, res: Response) => {
    if (!(await d.requireAdmin(req, res))) return;
    res.json({ tools: toolStatus(), saved_at: savedAt, stored_in: { file: fileOf(), database: dbOn() } });
  });
  app.put('/api/settings/tool-keys', async (req: Request, res: Response) => {
    const by = await d.requireAdmin(req, res); if (!by) return;
    try {
      const patch = req.body?.values;
      if (!patch || typeof patch !== 'object') return res.status(400).json({ error: true, message: 'Send { values: { KEY: "value" } }.' });
      const changed = await saveToolKeys(patch);
      // Test every tool whose keys changed, so the page shows "Connected" right away.
      const ids = TOOLS.filter(t => t.testable && t.fields.some(f => changed.includes(f.env))).map(t => t.id);
      const tests: Record<string, { ok: boolean; message: string }> = {};
      await Promise.all(ids.map(async id => { tests[id] = await testTool(id); }));
      d.log?.('Settings: tool keys saved', `${by}: ${changed.join(', ') || 'no changes'}`);
      res.json({ success: true, changed, tests, tools: toolStatus(), saved_at: savedAt });
    } catch (e: any) { res.status(500).json({ error: true, message: e.message }); }
  });
  app.post('/api/settings/tool-keys/test/:id', async (req: Request, res: Response) => {
    if (!(await d.requireAdmin(req, res))) return;
    res.json(await testTool(String(req.params.id)));
  });
}

/** Tests only. */
export function __resetToolKeysForTest() { saved = {}; savedAt = null; originalTaken = false; for (const k of Object.keys(original)) delete original[k]; deps = null; }
