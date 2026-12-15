// Outlook (Microsoft 365) sending + tracking for the LinkedIn & Emails drafts.
// - Connect: Microsoft sign-in (OAuth). The refresh token is stored ENCRYPTED in MySQL.
// - Send: approved drafts only, through Microsoft Graph from the connected mailbox, in small batches.
// - Track: opens (invisible image), clicks (links go via our app, then to the real page),
//   unsubscribes (link in every email), replies and bounces (read from the mailbox inbox).
// - Setup: an admin pastes the Azure app's Client ID, Client secret and Tenant ID in Settings → Integrations.
//   They are kept in MySQL (_abm_meta/outlook_app), the secret ENCRYPTED and never sent back to the page.
//   One "Connect Outlook" click then signs in the mailbox, tests it, makes it the default sender and turns on
//   reply/bounce tracking. Env vars still work as a fallback: OUTLOOK_CLIENT_ID, OUTLOOK_CLIENT_SECRET,
//   OUTLOOK_TENANT_ID (optional, default "common"), SESSION_SECRET.
import crypto from 'crypto';
import type { Express, Request, Response } from 'express';
import { db, dbConfigured } from './tableStore.js';
import { appSecret, authRequired } from './auth.js';
import fs from 'fs';
import path from 'path';
import { inlineImages, graphAttachments, type ImageRef } from './inlineImages.js';
import { recordBytes } from './googleDrive.js';
import { renderEmailBanner } from './brandImages.js';
import { readSession } from './auth.js';
import { botReason, clientIp, countedEvents, isPublicBase, privateBase, stripAppLinks, PING_TEXT } from './emailTracking.js';

type Store = { getCollection<T = any>(c: string): Promise<T[]>; setCollection<T = any>(c: string, items: T[]): Promise<void> };
const DRAFTS = 'li_email_drafts', EVENTS = 'li_email_events', UNSUB = 'email_unsubscribes';
const SCOPES = 'offline_access openid email User.Read Mail.Send Mail.Read';
const GRAPH = 'https://graph.microsoft.com/v1.0';

// ---- Azure app details: saved in Settings (MySQL) first, env vars as fallback ----
type AppCfg = { clientId: string; clientSecret: string; tenant: string; source: 'settings' | 'env' | null };
const appDoc = () => db().collection('_abm_meta').doc('outlook_app');
// The saved client secret is encrypted with the app's own secret (not with itself).
const credKey = () => crypto.createHash('sha256').update('abm-outlook-app:' + appSecret()).digest();
const encWith = (k: Buffer, t: string) => { const iv = crypto.randomBytes(12); const c = crypto.createCipheriv('aes-256-gcm', k, iv); const e = Buffer.concat([c.update(t, 'utf8'), c.final()]); return [iv, c.getAuthTag(), e].map(b => b.toString('base64')).join('.'); };
const decWith = (k: Buffer, b: string) => { const [iv, tag, e] = b.split('.').map(x => Buffer.from(x, 'base64')); const d = crypto.createDecipheriv('aes-256-gcm', k, iv); d.setAuthTag(tag); return Buffer.concat([d.update(e), d.final()]).toString('utf8'); };
let cfgCache: { v: AppCfg; at: number } | null = null;
export async function outlookAppConfig(): Promise<AppCfg> {
  if (cfgCache && Date.now() - cfgCache.at < 30_000) return cfgCache.v;
  let v: AppCfg = { clientId: '', clientSecret: '', tenant: 'common', source: null };
  let saved: any = null; try { saved = dbConfigured() ? (await appDoc().get()).data() : null; } catch {}
  if (saved?.client_id && saved?.client_secret_enc) {
    try { v = { clientId: saved.client_id, clientSecret: decWith(credKey(), saved.client_secret_enc), tenant: saved.tenant_id || 'common', source: 'settings' }; }
    catch (e: any) { console.warn('[Outlook] saved client secret could not be read (was SESSION_SECRET changed?):', e.message); }
  }
  if (!v.source && process.env.OUTLOOK_CLIENT_ID && process.env.OUTLOOK_CLIENT_SECRET)
    v = { clientId: process.env.OUTLOOK_CLIENT_ID, clientSecret: process.env.OUTLOOK_CLIENT_SECRET, tenant: process.env.OUTLOOK_TENANT_ID || 'common', source: 'env' };
  cfgCache = { v, at: Date.now() };
  return v;
}
export const outlookAppConfigured = async () => !!(await outlookAppConfig()).source;
/** Tests only: use these app details instead of MySQL / env. */
export function __setOutlookAppForTest(v: Partial<AppCfg> | null) { cfgCache = v ? { v: { clientId: '', clientSecret: '', tenant: 'common', source: 'settings', ...v }, at: Date.now() + 1e12 } : null; }
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TENANT_OK = (t: string) => GUID.test(t) || /^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(t) || ['common', 'organizations', 'consumers'].includes(t);
const isAdmin = (req: Request) => { const u = (req as any).user; return u ? u.role === 'admin' : !authRequired(); };

// ---- secrets ----
// Same key as before (so existing connections keep working); without SESSION_SECRET or an env client secret,
// the app's own saved secret is used.
let tokenKey: Buffer | null = null;
const key = () => tokenKey ||= crypto.createHash('sha256').update('abm-outlook:' + (process.env.SESSION_SECRET || process.env.OUTLOOK_CLIENT_SECRET || appSecret())).digest();
const enc = (t: string) => encWith(key(), t);
const dec = (b: string) => decWith(key(), b);
const sign = (v: string) => crypto.createHmac('sha256', key()).update(v).digest('base64url').slice(0, 22);
const tok = (draftId: string) => `${Buffer.from(draftId).toString('base64url')}.${sign(draftId)}`;
const untok = (t: string) => { const [a, s] = String(t || '').split('.'); if (!a || !s) return null; const id = Buffer.from(a, 'base64url').toString(); return sign(id) === s ? id : null; };

const conn = () => db().collection('_abm_meta').doc('outlook');
let access: { value: string; exp: number } | null = null;
/** Tests only: use this Outlook access token instead of a real sign-in. */
export function __setOutlookAccessForTest(value: string | null) { access = value ? { value, exp: Date.now() + 3_600_000 } : null; }

// Bot / scanner detection and the public-address check live in emailTracking.ts (shared with the counters).
export { looksLikeBot, privateBase } from './emailTracking.js';
// One write at a time per table, so two opens or clicks at the same moment are both saved.
const locks = new Map<string, Promise<unknown>>();
function locked<T>(name: string, fn: () => Promise<T>): Promise<T> {
  const run = (locks.get(name) || Promise.resolve()).then(fn, fn);
  locks.set(name, run.catch(() => {}));
  return run;
}
async function accessToken(): Promise<string> {
  if (access && access.exp > Date.now() + 60_000) return access.value;
  const d: any = (await conn().get()).data();
  if (!d?.refresh_token_enc) throw new Error('Outlook is not connected. Settings → Integrations → Connect Outlook.');
  const cfg = await outlookAppConfig();
  if (!cfg.source) throw new Error('Outlook app details are missing. Settings → Integrations → Outlook.');
  const r = await fetch(`https://login.microsoftonline.com/${cfg.tenant}/oauth2/v2.0/token`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: cfg.clientId, client_secret: cfg.clientSecret, grant_type: 'refresh_token', refresh_token: dec(d.refresh_token_enc), scope: SCOPES }) });
  const t: any = await r.json().catch(() => ({}));
  if (!r.ok || !t.access_token) throw new Error(`Outlook sign-in expired (${t.error_description || t.error || r.status}). Reconnect Outlook in Settings → Integrations.`);
  access = { value: t.access_token, exp: Date.now() + (t.expires_in || 3600) * 1000 };
  if (t.refresh_token) await conn().set({ refresh_token_enc: enc(t.refresh_token) }, { merge: true }); // Microsoft rotates refresh tokens
  return access.value;
}
async function graph(path: string, init: RequestInit = {}): Promise<any> {
  const r = await fetch(GRAPH + path, { ...init, headers: { Authorization: `Bearer ${await accessToken()}`, 'Content-Type': 'application/json', ...(init.headers as any) } });
  if (r.status === 202 || r.status === 204) return null;
  const d: any = await r.json().catch(() => ({}));
  if (!r.ok) { const e: any = new Error(graphErr(d?.error, r.status)); e.status = r.status; e.code = d?.error?.code; e.retryAfter = Number(r.headers.get('retry-after') || 0); throw e; }
  return d;
}
/** Microsoft's error, with its code, plus what to do about it. */
function graphErr(err: any, status: number): string {
  const code = String(err?.code || ''), m = String(err?.message || status);
  const base = `Outlook: ${m}${code ? ` (${code})` : ''}`;
  if (code === 'ErrorAccessDenied' || status === 403) return `${base}. The signed-in mailbox is missing a permission. Open Settings → Integrations → Outlook → Test connection to see which, then ask IT to add it (delegated) and click Reconnect Outlook.`;
  if (status === 401) return `${base}. Reconnect Outlook in Settings → Integrations.`;
  if (code === 'ErrorSendAsDenied') return `${base}. This mailbox may not send as that address. Ask IT for Send As rights, or send from the signed-in mailbox.`;
  if (code === 'MailboxNotEnabledForRESTAPI' || code === 'ResourceNotFound') return `${base}. The signed-in account has no Exchange Online mailbox (it needs an Office 365 licence with Exchange).`;
  return base;
}
/** Permissions Microsoft actually granted to this sign-in (from the token), for the diagnostic on the Outlook card. */
const grantedScopes = (token: string): string[] => { try { return String(JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()).scp || '').split(' ').filter(Boolean); } catch { return []; } };
// Each sent email carries the draft id in a hidden property, so it can be found in Sent Items (conversation id for replies).
const DRAFT_PROP = 'String {6b1f3c2a-9d4e-4f6a-8c1b-2e7d5a9f0c31} Name abmDraftId';


/** Checks the connected mailbox for real: signed in, can read the inbox (replies/bounces). Sending is checked by "Send test email". */
async function runChecks(): Promise<{ ok: boolean; at: string; mailbox: string | null; scopes: string[]; checks: { name: string; ok: boolean; message?: string }[] }> {
  const checks: { name: string; ok: boolean; message?: string }[] = []; let mailbox: string | null = null;
  try { const me = await graph('/me?$select=displayName,mail,userPrincipalName'); mailbox = me.mail || me.userPrincipalName || null; checks.push({ name: 'Signed in to the mailbox', ok: true }); }
  catch (e: any) { checks.push({ name: 'Signed in to the mailbox', ok: false, message: e.message }); }
  let scopes: string[] = [];
  if (checks[0].ok) {
    scopes = grantedScopes(await accessToken());
    if (scopes.length) {
      const missing = ['Mail.Send', 'Mail.Read'].filter(x => !scopes.some(s => s.toLowerCase() === x.toLowerCase() || s.toLowerCase() === x.toLowerCase().replace('read', 'readwrite')));
      checks.push({ name: 'Permissions: ' + scopes.filter(s => !['openid', 'profile', 'email', 'offline_access'].includes(s)).join(', '), ok: !missing.length,
        message: missing.length ? `Missing ${missing.join(' and ')}. Ask IT to add it under API permissions → Microsoft Graph → Delegated, grant admin consent, then Reconnect Outlook.` : undefined });
    }
    try { await graph('/me/mailFolders/inbox?$select=id'); checks.push({ name: 'Can read the inbox (replies and bounces)', ok: true }); }
    catch (e: any) { checks.push({ name: 'Can read the inbox (replies and bounces)', ok: false, message: e.message }); }
  }
  const r = { ok: checks.every(c => c.ok), at: new Date().toISOString(), mailbox, scopes, checks };
  try { await conn().set({ last_check: r }, { merge: true }); } catch {}
  return r;
}
const msErr = (t: any, status: number) => {
  const m = String(t?.error_description || t?.error || status);
  if (/AADSTS7000215|AADSTS7000222/.test(m)) return 'The client secret is wrong or expired. Copy the secret VALUE (not the Secret ID) from Azure → Certificates & secrets.';
  if (/AADSTS700016/.test(m)) return 'This Client ID was not found in that tenant. Check the Client ID and Tenant ID.';
  if (/AADSTS90002|AADSTS90013/.test(m)) return 'This Tenant ID was not found. Check the Directory (tenant) ID in Azure.';
  if (/AADSTS50011/.test(m)) return 'The redirect URL is not added in Azure yet. Add the redirect URL shown in Settings → Integrations → Outlook (Authentication → Web).';
  if (/AADSTS65001|consent/i.test(m)) return 'Microsoft needs consent for this app. Ask IT to "Grant admin consent" for Mail.Send, Mail.Read and User.Read, then connect again.';
  return m.split('\r\n')[0].slice(0, 300);
};

const baseUrl = (req: Request) => `${String(req.headers['x-forwarded-proto'] || 'https').split(',')[0]}://${String(req.headers['x-forwarded-host'] || req.headers.host).split(',')[0]}`;
const PIXEL = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');

/** Adds tracking to a draft's HTML: links go through our click URL, an invisible open image, and an unsubscribe link.
 *  Only when the app's address is public (`trackable`). Otherwise nothing in the email points at the app:
 *  links go straight to the mFilterIt page (TinyURL + UTM), no open image, and unsubscribe is a mailto: to the sender
 *  (the inbox check records it). A Codespaces address is public only after its port is made Public. */
export function trackedHtml(html: string, draftId: string, base: string, o: { trackable?: boolean; unsubscribeTo?: string | null; shortTargets?: Record<string, string>; wrapClicks?: boolean; website?: string } = {}): string {
  const t = tok(draftId);
  const trackable = o.trackable ?? !privateBase(base);
  if (!trackable) {
    const clean = stripAppLinks(html, base, o.shortTargets, o.website);
    const unsubUrl = o.unsubscribeTo ? `mailto:${o.unsubscribeTo}?subject=${encodeURIComponent('Unsubscribe')}&amp;body=${encodeURIComponent('Please stop emailing me.')}` : '';
    const withUnsub = unsubUrl ? clean.split('{{UNSUB}}').join(unsubUrl) : clean.replace(/<a href="\{\{UNSUB\}\}"[^>]*>([^<]*)<\/a>/g, '$1').split('{{UNSUB}}').join('#');
    const extra = unsubUrl && !clean.includes('{{UNSUB}}') ? `<p style="font-size:11px;color:#999;text-align:center;margin-top:14px;">Not relevant for you? <a href="${unsubUrl}" style="color:#999;">Unsubscribe</a></p>` : '';
    return withUnsub + extra;
  }
  // Links stay your own website (with UTM tags) unless click counting through the app is switched on in Email Designer.
  const withClicks = o.wrapClicks === false ? stripAppLinks(html, base, o.shortTargets, o.website) : html.replace(/href="(https?:\/\/[^"]+)"/g, (_m, u) => `href="${base}/api/t/c/${t}?u=${encodeURIComponent(u)}"`);
  const unsubUrl = `${base}/api/t/u/${t}`;
  const unsub = withClicks.includes('{{UNSUB}}') ? '' : `<p style="font-size:11px;color:#999;text-align:center;margin-top:14px;">Not relevant for you? <a href="${unsubUrl}" style="color:#999;">Unsubscribe</a></p>`;
  return `${withClicks.split('{{UNSUB}}').join(unsubUrl)}${unsub}<img src="${base}/api/t/o/${t}.gif" width="1" height="1" alt="" style="display:block;border:0;width:1px;height:1px;">`;
}

/** Rule check run just before sending. A campaign with errors is not sent. */
export type BeforeSend = (campaignIds: string[]) => Promise<{ campaign_id: string; name: string; errors: number; issues: string[] }[]>;
export function registerOutlookRoutes(app: Express, store: Store, opts: { beforeSend?: BeforeSend } = {}) {
  let lastInboxCheck = 0;
  const event = (draftId: string, type: string, extra: any = {}) => locked(EVENTS, async () => {
    const all = await store.getCollection<any>(EVENTS);
    all.unshift({ id: crypto.randomBytes(8).toString('hex'), draft_id: draftId, type, at: new Date().toISOString(), ...extra });
    await store.setCollection(EVENTS, all.slice(0, 20000));
  });
  const patchDraft = (id: string, patch: any) => locked(DRAFTS, async () => {
    const all = await store.getCollection<any>(DRAFTS); const i = all.findIndex(d => d.id === id); if (i === -1) return null;
    all[i] = { ...all[i], ...patch, updated_at: new Date().toISOString() }; await store.setCollection(DRAFTS, all); return all[i];
  });

  // Takes one email for sending. Returns false when it is already sent, or another send (page or autopilot)
  // took it in the last 3 minutes, so the same person never gets the email twice.
  const claimDraft = (id: string) => locked(DRAFTS, async () => {
    const all = await store.getCollection<any>(DRAFTS); const i = all.findIndex(d => d.id === id); if (i === -1) return false;
    const d = all[i]; if (d.send_status === 'sent') return false;
    if (d.send_status === 'sending' && Date.now() - Date.parse(d.sending_at || '') < 180_000) return false;
    all[i] = { ...d, send_status: 'sending', sending_at: new Date().toISOString(), updated_at: new Date().toISOString() }; await store.setCollection(DRAFTS, all); return true;
  });

  // Logo and banners go inside the email (cid: pictures), so they show even when the app's address is private.
  const loadImage = async (r: ImageRef, dr?: any): Promise<{ mime: string; data: Buffer } | null> => {
    // The automatic banner is made again from the email if it is missing from the library.
    if (r.kind === 'asset' && dr && r.id === dr.auto_banner_id) {
      const a = (await store.getCollection<any>('email_assets')).find(x => x.id === r.id);
      const data = a ? await recordBytes(a).catch(() => null) : null;
      return { mime: 'image/png', data: data || await renderEmailBanner({ title: String(dr.headline || dr.subject || ''), product: dr.solution || null }) };
    }
    if (r.kind === 'draft_banner') { const x = dr && dr.id === r.id ? dr : (await store.getCollection<any>(DRAFTS)).find(y => y.id === r.id); return x ? { mime: 'image/png', data: await renderEmailBanner({ title: String(x.headline || x.subject || ''), product: x.solution || null }) } : null; }
    if (r.kind === 'logo') return { mime: 'image/png', data: fs.readFileSync(path.join(process.cwd(), 'public', 'brand', r.variant === 'white' ? 'mfilterit-logo-white.png' : 'mfilterit-logo.png')) };
    if (r.kind === 'asset') { const a = (await store.getCollection<any>('email_assets')).find(x => x.id === r.id); return a ? { mime: a.mime || 'image/png', data: await recordBytes(a) } : null; }
    const d = (await store.getCollection<any>('email_design')).find(x => x.id === 'default');
    return d?.banner_data ? { mime: d.banner_mime || 'image/png', data: Buffer.from(d.banner_data, 'base64') } : null;
  };

  // ---- Connect ----
  app.get('/api/integrations/outlook/status', async (req: Request, res: Response) => {
    let d: any = null, saved: any = null;
    try { if (dbConfigured()) { d = (await conn().get()).data(); saved = (await appDoc().get()).data(); } } catch {}
    const cfg = await outlookAppConfig();
    res.json({ app_configured: !!cfg.source, source: cfg.source, client_id: cfg.clientId || saved?.client_id || null, tenant_id: cfg.source ? cfg.tenant : saved?.tenant_id || null,
      secret_saved: !!saved?.client_secret_enc, saved_at: saved?.updated_at || null, saved_by: saved?.updated_by || null, can_edit: isAdmin(req), db_ready: dbConfigured(),
      connected: !!d?.refresh_token_enc, mailbox: d?.email || null, name: d?.name || null, connected_at: d?.connected_at || null,
      default_sender: !!d?.refresh_token_enc && d?.default_sender !== false, reply_tracking: !!d?.refresh_token_enc && d?.reply_tracking !== false, last_check: d?.last_check || null,
      redirect_uri: `${baseUrl(req)}/api/integrations/outlook/callback` });
  });
  // Save the Azure app details (admins). The secret is encrypted; leave it empty to keep the saved one.
  app.post('/api/integrations/outlook/config', async (req: Request, res: Response) => {
    try {
      if (!isAdmin(req)) return res.status(403).json({ error: true, message: 'Only an admin can change the Outlook settings.' });
      if (!dbConfigured()) return res.status(503).json({ error: true, message: 'MySQL is not connected, so the details cannot be saved.' });
      const clientId = String(req.body?.client_id || '').trim(); const tenantId = String(req.body?.tenant_id || '').trim() || 'common'; let secretIn = String(req.body?.client_secret || '').trim();
      if (!GUID.test(clientId)) return res.status(400).json({ error: true, message: 'The Client ID should look like 1a2b3c4d-1234-5678-9abc-1234567890ab (Azure → App registrations → Application (client) ID).' });
      if (!TENANT_OK(tenantId)) return res.status(400).json({ error: true, message: 'The Tenant ID should be the Directory (tenant) ID from Azure, like 1a2b3c4d-…, or your domain, like mfilterit.com.' });
      const saved: any = (await appDoc().get()).data();
      if (!secretIn && saved?.client_secret_enc) secretIn = decWith(credKey(), saved.client_secret_enc);
      if (!secretIn) return res.status(400).json({ error: true, message: 'Paste the Client secret (its VALUE from Azure → Certificates & secrets).' });
      if (GUID.test(secretIn)) return res.status(400).json({ error: true, message: 'This is the Secret ID, not the secret. Microsoft only accepts the secret Value. In Azure open App registrations → your app → Certificates & secrets → New client secret → Add, then copy the text in the "Value" column right away (it looks like abc8Q~… and has about 40 characters, not dashes like an ID). Azure shows the Value only once, so if it is hidden now, make a new secret. Paste that Value here.' });
      // Ask Microsoft if the details are right (only possible with a specific tenant).
      if (!['common', 'organizations', 'consumers'].includes(tenantId)) {
        try {
          const r = await fetch(`https://login.microsoftonline.com/${encodeURIComponent(tenantId)}/oauth2/v2.0/token`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({ client_id: clientId, client_secret: secretIn, grant_type: 'client_credentials', scope: 'https://graph.microsoft.com/.default' }) });
          if (!r.ok) { const t: any = await r.json().catch(() => ({})); return res.status(400).json({ error: true, message: msErr(t, r.status) }); }
        } catch (e: any) { console.warn('[Outlook] could not reach Microsoft to check the app details:', e.message); }
      }
      const by = (req as any).user?.email || 'admin';
      await appDoc().set({ client_id: clientId, tenant_id: tenantId, client_secret_enc: encWith(credKey(), secretIn), updated_at: new Date().toISOString(), updated_by: by });
      cfgCache = null; access = null;
      console.log(`[Outlook] app details saved by ${by}`);
      res.json({ ok: true });
    } catch (e: any) { res.status(500).json({ error: true, message: e.message }); }
  });
  app.post('/api/integrations/outlook/config/clear', async (req: Request, res: Response) => {
    if (!isAdmin(req)) return res.status(403).json({ error: true, message: 'Only an admin can change the Outlook settings.' });
    try { await appDoc().delete(); cfgCache = null; access = null; res.json({ ok: true }); } catch (e: any) { res.status(500).json({ error: true, message: e.message }); }
  });
  app.post('/api/integrations/outlook/disconnect', async (req: Request, res: Response) => {
    if (!isAdmin(req)) return res.status(403).json({ error: true, message: 'Only an admin can disconnect Outlook.' });
    try { await conn().delete(); access = null; res.json({ ok: true }); } catch (e: any) { res.status(500).json({ error: true, message: e.message }); }
  });
  // Default sender and reply/bounce tracking switches (both turned on by Connect).
  app.post('/api/integrations/outlook/preferences', async (req: Request, res: Response) => {
    if (!isAdmin(req)) return res.status(403).json({ error: true, message: 'Only an admin can change the Outlook settings.' });
    const p: any = {}; for (const k of ['default_sender', 'reply_tracking']) if (typeof req.body?.[k] === 'boolean') p[k] = req.body[k];
    try { await conn().set(p, { merge: true }); res.json({ ok: true }); } catch (e: any) { res.status(500).json({ error: true, message: e.message }); }
  });
  app.post('/api/integrations/outlook/test', async (_req: Request, res: Response) => {
    try { res.json(await runChecks()); } catch (e: any) { res.status(502).json({ error: true, message: e.message }); }
  });
  app.post('/api/integrations/outlook/test-email', async (req: Request, res: Response) => {
    try {
      const d: any = (await conn().get()).data();
      const to = String(req.body?.to || d?.email || '').trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return res.status(400).json({ error: true, message: 'Enter a valid email address.' });
      await graph('/me/sendMail', { method: 'POST', body: JSON.stringify({ saveToSentItems: true, message: { subject: 'Test email from mf-engageAI', toRecipients: [{ emailAddress: { address: to } }],
        body: { contentType: 'HTML', content: `<p>This is a test email from mf-engageAI.</p><p>Campaign emails will be sent from <b>${d?.email || 'this mailbox'}</b>. If you got this, Outlook sending works.</p>` } } }) });
      res.json({ ok: true, to });
    } catch (e: any) { res.status(502).json({ error: true, message: e.message }); }
  });
  app.get('/api/integrations/outlook/connect', async (req: Request, res: Response) => {
    const cfg = await outlookAppConfig();
    if (!cfg.source) return res.redirect(`/?outlook=error&outlook_msg=${encodeURIComponent('Save the Client ID, Client secret and Tenant ID first (Settings → Integrations → Outlook).')}`);
    if (!isAdmin(req)) return res.redirect(`/?outlook=error&outlook_msg=${encodeURIComponent('Only an admin can connect Outlook.')}`);
    const st = `${Date.now() + 600_000}.${crypto.randomBytes(6).toString('hex')}`;
    const q = new URLSearchParams({ client_id: cfg.clientId, response_type: 'code', redirect_uri: `${baseUrl(req)}/api/integrations/outlook/callback`, response_mode: 'query', scope: SCOPES, prompt: 'select_account', state: `${st}.${sign(st)}` });
    res.redirect(`https://login.microsoftonline.com/${cfg.tenant}/oauth2/v2.0/authorize?${q}`);
  });
  app.get('/api/integrations/outlook/callback', async (req: Request, res: Response) => {
    const back = (s: string, m = '') => res.redirect(`/?outlook=${s}${m ? '&outlook_msg=' + encodeURIComponent(m.slice(0, 200)) : ''}`);
    try {
      if (req.query.error) return back('error', String(req.query.error_description || req.query.error));
      const [exp, n, s] = String(req.query.state || '').split('.');
      if (!exp || sign(`${exp}.${n}`) !== s || Number(exp) < Date.now()) return back('error', 'The sign-in link expired. Try again.');
      const cfg = await outlookAppConfig();
      if (!cfg.source) return back('error', 'The Outlook app details are missing. Save them in Settings → Integrations → Outlook.');
      const r = await fetch(`https://login.microsoftonline.com/${cfg.tenant}/oauth2/v2.0/token`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ client_id: cfg.clientId, client_secret: cfg.clientSecret, grant_type: 'authorization_code', code: String(req.query.code || ''), redirect_uri: `${baseUrl(req)}/api/integrations/outlook/callback`, scope: SCOPES }) });
      const t: any = await r.json().catch(() => ({}));
      if (!r.ok || !t.refresh_token) return back('error', t.refresh_token === undefined && r.ok ? 'Microsoft did not return a refresh token.' : msErr(t, r.status));
      access = { value: t.access_token, exp: Date.now() + (t.expires_in || 3600) * 1000 };
      const me: any = await (await fetch(`${GRAPH}/me?$select=displayName,mail,userPrincipalName`, { headers: { Authorization: `Bearer ${t.access_token}` } })).json().catch(() => ({}));
      // One click finishes everything: this mailbox becomes the default sender and replies/bounces are tracked.
      await conn().set({ refresh_token_enc: enc(t.refresh_token), email: me.mail || me.userPrincipalName || null, name: me.displayName || null, connected_at: new Date().toISOString(),
        default_sender: true, reply_tracking: true });
      lastInboxCheck = 0;
      const check = await runChecks().catch((e: any) => ({ ok: false, checks: [{ name: 'Test', ok: false, message: e.message }] }));
      console.log(`[Outlook] connected ${me.mail || me.userPrincipalName} (checks ${check.ok ? 'passed' : 'failed'})`);
      if (!check.ok) return back('error', `Connected as ${me.mail || me.userPrincipalName}, but a check failed: ${check.checks.find(c => !c.ok)?.message || ''}`);
      back('connected', `${me.mail || me.userPrincipalName || ''} is now the default sender. Reply and bounce tracking is on.`);
    } catch (e: any) { back('error', e.message); }
  });

  // ---- Approve ----
  app.post('/api/li-emails/approve', async (req: Request, res: Response) => {
    const ids: string[] = req.body?.ids || []; const by = (req as any).user?.email || 'admin';
    const all = await store.getCollection<any>(DRAFTS); let n = 0;
    for (const d of all) if (ids.includes(d.id) && !['sent', 'sending'].includes(d.send_status)) { d.status = 'approved'; d.approved_by = by; d.approved_at = new Date().toISOString(); n++; }
    await store.setCollection(DRAFTS, all); res.json({ approved: n });
  });
  app.post('/api/li-emails/unapprove', async (req: Request, res: Response) => {
    const ids: string[] = req.body?.ids || []; const all = await store.getCollection<any>(DRAFTS);
    for (const d of all) if (ids.includes(d.id) && d.status === 'approved' && d.send_status !== 'sent') d.status = 'edited';
    await store.setCollection(DRAFTS, all); res.json({ ok: true });
  });

  // ---- Send (one batch per request; the page calls again until done) ----
  app.post('/api/li-emails/send', async (req: Request, res: Response) => {
    try {
      const ids: string[] = req.body?.ids || [];
      const all = await store.getCollection<any>(DRAFTS);
      const unsub = new Set((await store.getCollection<any>(UNSUB)).map(u => String(u.email).toLowerCase()));
      const queue = all.filter(d => ids.includes(d.id) && d.send_status !== 'sent');
      if (opts.beforeSend && queue.length) {
        const blocked = (await opts.beforeSend(Array.from(new Set(queue.map(d => d.campaign_id).filter(Boolean))))).filter(c => c.errors > 0);
        if (blocked.length) return res.status(409).json({ error: true, blocked,
          message: `Not sent. The rule check found ${blocked.reduce((n, c) => n + c.errors, 0)} error(s) in ${blocked.map(c => c.name).join(', ')}. Fix them (Campaigns → Rule check), then send again.` });
      }
      const base = (process.env.APP_URL || process.env.PUBLIC_URL || '').replace(/\/+$/, '') || baseUrl(req); const results: any[] = []; const started = Date.now();
      // Open/click tracking only when a prospect can reach this address (see emailTracking.ts).
      const trackable = await isPublicBase(base);
      let sender: string | null = null; try { sender = (await conn().get()).data()?.email || null; } catch {}
      const shortRows = await store.getCollection<any>('short_links').catch(() => [] as any[]);
      const shortTargets: Record<string, string> = Object.fromEntries(shortRows.filter(r => r?.id && r?.url).map(r => [r.id, r.url]));
      // Email Designer: main website, and whether links go through this app to count clicks (off = links show your website).
      const design: any = (await store.getCollection<any>('email_design').catch(() => [] as any[])).find(x => x.id === 'default') || {};
      const wrapClicks = design.click_tracking === true; const website = /^https?:\/\/\S+$/i.test(String(design.website_url || '')) ? String(design.website_url) : undefined;
      for (const d of queue) {
        if (results.length >= 10 || Date.now() - started > 45_000) break;
        let why = '';
        if (d.status !== 'approved') why = 'Not approved yet';
        else if (!d.to_email) why = 'No email address — reveal the profile first';
        else if (unsub.has(String(d.to_email).toLowerCase())) why = 'This person unsubscribed';
        if (why) { results.push({ id: d.id, status: 'skipped', error: why }); continue; }
        try {
          if (!(await claimDraft(d.id))) { results.push({ id: d.id, status: 'skipped', error: 'Already sent or being sent' }); continue; }
          const inl = await inlineImages(d.html, r => loadImage(r, d)).catch(() => ({ html: d.html, images: [] as any[] }));
          // sendMail needs only the Mail.Send permission (creating a draft first would need Mail.ReadWrite).
          const sentAt = new Date().toISOString();
          await graph('/me/sendMail', { method: 'POST', body: JSON.stringify({ saveToSentItems: true, message: { subject: d.subject, body: { contentType: 'HTML', content: trackedHtml(inl.html, d.id, base, { trackable, unsubscribeTo: sender, shortTargets, wrapClicks, website }) }, toRecipients: [{ emailAddress: { address: d.to_email, name: d.to_name } }],
            singleValueExtendedProperties: [{ id: DRAFT_PROP, value: d.id }], ...(inl.images.length ? { attachments: graphAttachments(inl.images) } : {}) } }) });
          // The conversation id (for replies) is read from Sent Items later, see linkSentItems.
          await patchDraft(d.id, { send_status: 'sent', channel: 'outlook', sent_at: sentAt, conversation_id: null, internet_message_id: null, send_error: null, tracked: trackable, sent_from: sender });
          await event(d.id, 'sent', { campaign_id: d.campaign_id, email: d.to_email });
          results.push({ id: d.id, status: 'sent' });
          await new Promise(r => setTimeout(r, 1500)); // stay far below Microsoft's ~30 messages/minute limit
        } catch (e: any) {
          if (e.status === 429) { await patchDraft(d.id, { send_status: 'pending' }); results.push({ id: d.id, status: 'pending', error: 'Outlook asked us to slow down — will continue.' }); await new Promise(r => setTimeout(r, Math.min(20, e.retryAfter || 10) * 1000)); continue; }
          await patchDraft(d.id, { send_status: 'failed', send_error: e.message });
          await event(d.id, 'failed', { campaign_id: d.campaign_id, email: d.to_email, error: e.message });
          results.push({ id: d.id, status: 'failed', error: e.message });
        }
      }
      const remaining = queue.length - results.filter(r => r.status !== 'pending').length;
      res.json({ results, remaining: Math.max(0, remaining), done: remaining <= 0, tracking: trackable ? 'on' : 'off',
        ...(trackable ? {} : { tracking_note: `Opens and clicks are not tracked for these emails because ${base} is private. Links go straight to mfilterit.com. Make the app address public to track them.` }) });
    } catch (e: any) { res.status(500).json({ error: true, message: e.message }); }
  });

  // ---- Tracking (public: opened from prospects' mail apps) ----
  // Lets the app check that this address can be reached without a sign-in (isPublicBase).
  app.get('/api/t/ping', (_req: Request, res: Response) => { res.set('Cache-Control', 'no-store').type('text/plain').send(PING_TEXT); });
  // Who made the hit: a bot/scanner (reason), or someone signed in to this app (our own team testing).
  const hitFlags = (req: Request, kind: 'open' | 'click', sentAt?: string | null) => {
    const ua = String(req.headers['user-agent'] || '').slice(0, 200); const ip = clientIp(req);
    const why = botReason({ kind, ua, ip, method: req.method, sentAt });
    let internal = false; try { internal = !!readSession(req); } catch {}
    return { ua, ip, ...(why ? { bot: true, bot_reason: why } : {}), ...(internal ? { internal: true } : {}) };
  };
  app.get('/api/t/o/:t', async (req: Request, res: Response) => {
    const id = untok(String(req.params.t).replace(/\.gif$/, ''));
    res.set({ 'Content-Type': 'image/gif', 'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0', Pragma: 'no-cache' }).end(PIXEL);
    if (!id) return;
    const d = (await store.getCollection<any>(DRAFTS)).find(x => x.id === id);
    await event(id, 'open', { campaign_id: d?.campaign_id, ...hitFlags(req, 'open', d?.sent_at) }).catch(() => {});
  });
  app.get('/api/t/c/:t', async (req: Request, res: Response) => {
    const id = untok(req.params.t); const u = String(req.query.u || '');
    if (!/^https?:\/\//i.test(u)) return res.status(400).send('Bad link');
    // Only redirect to links that are actually in that email (no open redirect).
    const d = id ? (await store.getCollection<any>(DRAFTS)).find(x => x.id === id) : null;
    if (!d || !String(d.html || '').includes(`href="${u}"`)) return res.status(404).send('Link not found');
    res.set('Cache-Control', 'no-store').redirect(302, u);
    await event(id!, 'click', { url: u, campaign_id: d.campaign_id, ...hitFlags(req, 'click', d.sent_at) }).catch(() => {});
  });
  const unsubscribe = async (id: string, to: string, how: string) => locked(UNSUB, async () => {
    const list = await store.getCollection<any>(UNSUB);
    if (!list.some(x => String(x.email).toLowerCase() === to.toLowerCase())) { list.unshift({ id: to.toLowerCase(), email: to, at: new Date().toISOString(), draft_id: id, how }); await store.setCollection(UNSUB, list); }
  }).then(() => event(id, 'unsubscribe', { how })).catch(() => {});
  // Unsubscribe page. Scanners open every link, so the GET only records it for a real browser; bots get the page with a button.
  app.get('/api/t/u/:t', async (req: Request, res: Response) => {
    const id = untok(req.params.t); const d = id ? (await store.getCollection<any>(DRAFTS)).find(x => x.id === id) : null;
    const f = hitFlags(req, 'click', d?.sent_at);
    if (d?.to_email && !f.bot && !f.internal) await unsubscribe(id!, d.to_email, 'link');
    const done = !!d?.to_email && !f.bot && !f.internal;
    res.set('Content-Type', 'text/html').send(done
      ? '<div style="font-family:Arial;max-width:480px;margin:80px auto;text-align:center"><h2>You are unsubscribed</h2><p>You will not receive further emails from mFilterIt about this.</p></div>'
      : `<div style="font-family:Arial;max-width:480px;margin:80px auto;text-align:center"><h2>Unsubscribe</h2><form method="post"><button style="padding:10px 18px;border-radius:6px;background:#530093;color:#fff;border:0;font-weight:bold">Unsubscribe me</button></form></div>`);
  });
  app.post('/api/t/u/:t', async (req: Request, res: Response) => {
    const id = untok(req.params.t); const d = id ? (await store.getCollection<any>(DRAFTS)).find(x => x.id === id) : null;
    if (d?.to_email) await unsubscribe(id!, d.to_email, 'link');
    res.set('Content-Type', 'text/html').send('<div style="font-family:Arial;max-width:480px;margin:80px auto;text-align:center"><h2>You are unsubscribed</h2><p>You will not receive further emails from mFilterIt about this.</p></div>');
  });

  // ---- Replies and bounces: read the connected mailbox's inbox ----
  let inboxRun: Promise<{ replies: number; bounces: number }> | null = null;
  // Only one inbox check at a time, so a reply is never counted twice.
  const checkInbox = () => inboxRun ||= readInbox().finally(() => { inboxRun = null; });
  // Finds each sent email in Sent Items (by its hidden draft id, else by recipient + subject) to learn its conversation id.
  const linkSentItems = async () => {
    const open = (await store.getCollection<any>(DRAFTS)).filter(d => d.send_status === 'sent' && !d.conversation_id && d.sent_at && (d.channel || 'outlook') === 'outlook' && !d.mc_report
      && Date.now() - Date.parse(d.sent_at) < 30 * 86_400_000);
    if (!open.length) return;
    const since = new Date(Date.parse(open.map(d => d.sent_at).sort()[0]) - 120_000).toISOString();
    let url = `/me/mailFolders/sentitems/messages?$filter=sentDateTime ge ${since}&$select=id,conversationId,internetMessageId,subject,toRecipients,sentDateTime&$expand=singleValueExtendedProperties($filter=id eq '${DRAFT_PROP}')&$top=50`;
    const left = new Map(open.map(d => [d.id, d])); let pages = 0;
    while (url && left.size && pages++ < 10) {
      const page: any = await graph(url);
      for (const m of page.value || []) {
        const tagged = (m.singleValueExtendedProperties || []).find((p: any) => p.id?.toLowerCase() === DRAFT_PROP.toLowerCase())?.value;
        const to = (m.toRecipients || []).map((r: any) => String(r.emailAddress?.address || '').toLowerCase());
        const d = (tagged && left.get(tagged)) || [...left.values()].find(x => x.subject === m.subject && to.includes(String(x.to_email || '').toLowerCase()));
        if (!d) continue;
        left.delete(d.id);
        await patchDraft(d.id, { conversation_id: m.conversationId, internet_message_id: m.internetMessageId });
      }
      url = page['@odata.nextLink'] ? String(page['@odata.nextLink']).replace(GRAPH, '') : '';
    }
  };
  const readInbox = async (): Promise<{ replies: number; bounces: number }> => {
      lastInboxCheck = Date.now();
      await linkSentItems().catch(e => console.warn('[Outlook] sent items:', e.message));
      const drafts = (await store.getCollection<any>(DRAFTS)).filter(d => d.send_status === 'sent' && d.conversation_id);
      if (!drafts.length) return { replies: 0, bounces: 0 };
      const since = drafts.map(d => d.sent_at).sort()[0];
      const byConv = new Map(drafts.map(d => [d.conversation_id, d]));
      const seen = new Set((await store.getCollection<any>(EVENTS)).filter(e => e.message_id).map(e => e.message_id));
      let url = `/me/mailFolders/inbox/messages?$filter=receivedDateTime ge ${since}&$select=id,conversationId,subject,from,receivedDateTime,bodyPreview&$top=50&$orderby=receivedDateTime desc`;
      let replies = 0, bounces = 0, pages = 0;
      const byEmail = new Map<string, any>(); for (const d of drafts) if (d.to_email) byEmail.set(String(d.to_email).toLowerCase(), d);
      const UNSUB_ASK = /^\s*(re:\s*)?unsubscribe\b|\bunsubscribe me\b|\bremove me\b|\bstop (emailing|sending)\b|\bopt[- ]?out\b/i;
      while (url && pages++ < 10) {
        const page: any = await graph(url);
        for (const m of page.value || []) {
          if (seen.has(m.id)) continue;
          const subj = String(m.subject || ''); const from = String(m.from?.emailAddress?.address || '').toLowerCase();
          const isBounce = /undeliverable|delivery has failed|delivery status notification|mail delivery failed|returned mail/i.test(subj) || /postmaster|mailer-daemon/.test(from);
          let d = byConv.get(m.conversationId);
          if (!d && isBounce) d = drafts.find(x => x.to_email && String(m.bodyPreview || '').toLowerCase().includes(String(x.to_email).toLowerCase()));
          // The mailto: unsubscribe link starts a new conversation: match it by the sender's address.
          const asksOut = !isBounce && (UNSUB_ASK.test(subj) || UNSUB_ASK.test(String(m.bodyPreview || '').slice(0, 120)));
          if (!d && asksOut) d = byEmail.get(from);
          if (!d) continue;
          if (asksOut && from === String(d.to_email || '').toLowerCase()) { await unsubscribe(d.id, d.to_email, 'email'); await event(d.id, 'unsubscribe_request', { message_id: m.id, at: m.receivedDateTime }); if (!byConv.has(m.conversationId)) continue; }
          if (isBounce) { bounces++; await event(d.id, 'bounce', { message_id: m.id, at: m.receivedDateTime }); await patchDraft(d.id, { bounced: true }); }
          else if (from && from === String(d.to_email || '').toLowerCase() || byConv.has(m.conversationId)) { replies++; await event(d.id, 'reply', { message_id: m.id, at: m.receivedDateTime, preview: String(m.bodyPreview || '').slice(0, 200) }); await patchDraft(d.id, { replied: true }); }
        }
        url = page['@odata.nextLink'] ? String(page['@odata.nextLink']).replace(GRAPH, '') : '';
      }
      return { replies, bounces };
  };
  app.post('/api/li-emails/check-inbox', async (_req: Request, res: Response) => {
    try { res.json(await checkInbox()); } catch (e: any) { res.status(502).json({ error: true, message: e.message }); }
  });

  // ---- Metrics: overall, per campaign and per recipient ----
  // When the person first and last opened, and which link they clicked (named like in the email), how often and when.
  const openTimes = (e: any[]) => { const t = e.filter(x => x.type === 'open').map(x => x.at).sort(); return { first_opened_at: t[0] || null, last_opened_at: t[t.length - 1] || null }; };
  const clickedLinks = (d: any, e: any[]) => {
    const names = new Map<string, { label: string; url: string }>();
    for (const l of d.links || []) { const label = l.type === 'solution' ? `Product page: ${l.title || ''}` : l.type === 'blog' ? `Blog: ${l.title || ''}` : (l.title || l.type || 'Link');
      for (const u of [l.url, d.utm?.[l.url], d.short?.[l.url]].filter(Boolean)) names.set(String(u), { label: label.trim(), url: l.url }); }
    // Any other link (banner, button, signature): match its tracked form back to the plain page.
    for (const [plain, tagged] of Object.entries<any>(d.utm || {})) if (!names.has(String(tagged))) names.set(String(tagged), { label: String(plain).replace(/^https?:\/\//, '').slice(0, 60), url: plain });
    for (const [plain, href] of Object.entries<any>(d.short || {})) if (!names.has(String(href))) names.set(String(href), names.get(String(d.utm?.[plain])) || { label: String(plain).replace(/^https?:\/\//, '').slice(0, 60), url: plain });
    const out = new Map<string, { label: string; url: string; clicks: number; first_at: string; last_at: string }>();
    for (const c of e.filter(x => x.type === 'click')) {
      const n = names.get(String(c.url)) || { label: String(c.url).replace(/^https?:\/\//, '').slice(0, 60), url: String(c.url) };
      const cur = out.get(n.url); if (cur) { cur.clicks++; if (c.at < cur.first_at) cur.first_at = c.at; if (c.at > cur.last_at) cur.last_at = c.at; }
      else out.set(n.url, { ...n, clicks: 1, first_at: c.at, last_at: c.at });
    }
    return [...out.values()].sort((a, b) => b.clicks - a.clicks);
  };
  app.get('/api/li-emails/metrics', async (req: Request, res: Response) => {
    const cid = String(req.query.campaign_id || '');
    let drafts = (await store.getCollection<any>(DRAFTS)).filter(d => !cid || d.campaign_id === cid);
    // Replies and bounces come from the mailbox: check it at most every 10 minutes, when someone looks at the numbers.
    let tracking = true; try { tracking = dbConfigured() ? (await conn().get()).data()?.reply_tracking !== false : true; } catch {}
    if (tracking && Date.now() - lastInboxCheck > 10 * 60_000 && drafts.some(d => d.send_status === 'sent' && (d.channel || 'outlook') === 'outlook' && !d.mc_report)) {
      const r = await Promise.race([checkInbox().catch(e => { console.warn('[Outlook] inbox check:', e.message); return null; }), new Promise(ok => setTimeout(() => ok(null), 15_000))]);
      if (r) drafts = (await store.getCollection<any>(DRAFTS)).filter(d => !cid || d.campaign_id === cid);
    }
    const evs = countedEvents(await store.getCollection<any>(EVENTS));
    const unsubs = new Set((await store.getCollection<any>(UNSUB)).map(u => String(u.email).toLowerCase()));
    const per = drafts.filter(d => d.send_status && d.send_status !== 'skipped').map(d => {
      const e = evs.filter(x => x.draft_id === d.id);
      const has = (t: string) => e.some(x => x.type === t);
      const r = d.mc_report; // Mailchimp-sent emails: numbers come from Mailchimp's report
      if (r) return { id: d.id, campaign_id: d.campaign_id, name: d.to_name, email: d.to_email, company: d.company, subject: d.subject, status: d.send_status, channel: 'mailchimp', sent_at: d.sent_at || null, error: d.send_error || null,
        delivered: d.send_status === 'sent' && !r.bounced, opened: r.unique_opens > 0, opens: r.opens, clicked: r.unique_clicks > 0, clicks: r.clicks, replied: !!d.replied, bounced: r.bounced > 0, unsubscribed: r.unsubscribed > 0 };
      return { id: d.id, campaign_id: d.campaign_id, name: d.to_name, email: d.to_email, company: d.company, subject: d.subject, status: d.send_status, channel: d.channel || 'outlook', sent_at: d.sent_at || null, error: d.send_error || null,
        // A real click means the email was read, even if its pictures (and our open image) were blocked (as in Mautic).
        delivered: d.send_status === 'sent' && !has('bounce'), opened: has('open') || has('click'), opens: e.filter(x => x.type === 'open').length, clicked: has('click'), clicks: e.filter(x => x.type === 'click').length,
        tracked: d.tracked !== false,
        ...openTimes(e), links: clickedLinks(d, e),
        replied: has('reply'), bounced: has('bounce'), unsubscribed: has('unsubscribe') || unsubs.has(String(d.to_email || '').toLowerCase()) };
    });
    // One person = one row, even if they got two emails in a campaign (or were added twice): merged by email.
    const people = (rows: any[]) => {
      const by = new Map<string, any>();
      for (const r of rows) {
        const k = String(r.email || '').trim().toLowerCase() || 'id:' + r.id; const c = by.get(k);
        if (!c) { by.set(k, { ...r, emails: 1 }); continue; }
        const rank = (s: string) => ['sent', 'sending', 'pending', 'failed'].indexOf(s) + 1 || 9;
        if (rank(r.status) < rank(c.status)) { c.status = r.status; c.error = r.error; }
        for (const f of ['delivered', 'opened', 'clicked', 'replied', 'bounced', 'unsubscribed']) c[f] = !!(c[f] || r[f]);
        c.delivered = c.delivered && !c.bounced; c.tracked = c.tracked || r.tracked;
        c.opens = (c.opens || 0) + (r.opens || 0); c.clicks = (c.clicks || 0) + (r.clicks || 0); c.emails++;
        c.links = [...(c.links || []), ...(r.links || [])];
        if (r.sent_at && (!c.sent_at || r.sent_at < c.sent_at)) c.sent_at = r.sent_at;
        if (r.first_opened_at && (!c.first_opened_at || r.first_opened_at < c.first_opened_at)) c.first_opened_at = r.first_opened_at;
        if (r.last_opened_at && (!c.last_opened_at || r.last_opened_at > c.last_opened_at)) c.last_opened_at = r.last_opened_at;
      }
      return [...by.values()];
    };
    const sum = (all: any[]) => {
      const emails_sent = all.filter(r => r.status === 'sent').length;
      const rows = people(all);
      const sent = rows.filter(r => r.status === 'sent').length; const delivered = rows.filter(r => r.delivered).length;
      const pct = (a: number, b: number) => b ? Math.round((a / b) * 1000) / 10 : 0;
      const opened = rows.filter(r => r.opened).length, clicked = rows.filter(r => r.clicked).length, bounced = rows.filter(r => r.bounced).length;
      // Open and click rates only over people whose email could be tracked (see canTrack): an email sent while the
      // app address was private can never show an open, so counting it would pull the rate down.
      const measurable = rows.filter(r => r.delivered && (r.channel === 'mailchimp' || r.tracked !== false)).length;
      return { sent, delivered, delivery_rate: pct(delivered, sent), opened, open_rate: pct(opened, measurable), clicked, click_rate: pct(clicked, measurable), tracked_delivered: measurable,
        replies: rows.filter(r => r.replied).length, reply_rate: pct(rows.filter(r => r.replied).length, delivered), bounced, bounce_rate: pct(bounced, sent),
        failed: rows.filter(r => r.status === 'failed').length, pending: rows.filter(r => r.status === 'pending' || r.status === 'sending').length, unsubscribed: rows.filter(r => r.unsubscribed).length,
        emails_sent, untracked: rows.filter(r => r.status === 'sent' && r.tracked === false && r.channel !== 'mailchimp').length };
    };
    const byCampaign: any = {}; for (const r of per) (byCampaign[r.campaign_id || 'none'] ||= []).push(r);
    const base = (process.env.APP_URL || process.env.PUBLIC_URL || '').replace(/\/+$/, '') || baseUrl(req);
    const publicNow = await isPublicBase(base).catch(() => false);
    res.json({ totals: sum(per), campaigns: Object.entries(byCampaign).map(([id, rows]: any) => ({ campaign_id: id, ...sum(rows) })), recipients: per, people: people(per),
      tracking: { public: publicNow, base, note: publicNow ? null : `Opens and clicks can only be counted when prospects can reach ${base}. It is private now (a GitHub Codespace asks for a GitHub sign-in), so new emails go out with plain mfilterit.com links and no open image. Make port 3000 Public in the Codespace (Ports tab → right-click → Port visibility → Public) or set APP_URL to a public address, then send again.` } });
  });
}
