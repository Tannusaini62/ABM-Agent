// "Connect Google Drive" sign-in. The user approves access once; Google returns a refresh token,
// which is stored ENCRYPTED (AES-256-GCM, key derived from SESSION_SECRET) in MySQL
// (_abm_meta/google_drive). It is never sent to the browser or written to logs.
import crypto from 'crypto';
import type { Express, Request, Response } from 'express';
import { db, dbConfigured } from './tableStore.js';
import { setStoredRefreshToken, driveClientConfigured, driveConfigured, ensureLayout } from './googleDrive.js';

// drive.file: files the app creates; drive.readonly: read files you put in Drive yourself (Knowledge Base import).
const SCOPES = ['https://www.googleapis.com/auth/drive.file', 'https://www.googleapis.com/auth/drive.readonly', 'openid', 'email'];
const docRef = () => db().collection('_abm_meta').doc('google_drive');

function key(): Buffer {
  const s = process.env.SESSION_SECRET || process.env.GOOGLE_CLIENT_SECRET || '';
  if (!s) throw new Error('SESSION_SECRET is required to store the Google Drive connection securely.');
  return crypto.createHash('sha256').update('abm-drive-token:' + s).digest();
}
function encrypt(text: string): string {
  const iv = crypto.randomBytes(12); const c = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const enc = Buffer.concat([c.update(text, 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), enc].map(b => b.toString('base64')).join('.');
}
function decrypt(blob: string): string {
  const [iv, tag, enc] = blob.split('.').map(x => Buffer.from(x, 'base64'));
  const d = crypto.createDecipheriv('aes-256-gcm', key(), iv); d.setAuthTag(tag);
  return Buffer.concat([d.update(enc), d.final()]).toString('utf8');
}
const sign = (v: string) => crypto.createHmac('sha256', key()).update(v).digest('base64url');

let loadedAt = 0; let info: { email?: string; connected_at?: string; scopes?: string } = {};
/** Loads the stored token (cached 60 s per server instance). */
export async function loadDriveConnection(force = false): Promise<void> {
  if (!dbConfigured() || (!force && Date.now() - loadedAt < 60_000)) return;
  loadedAt = Date.now();
  try {
    const snap = await docRef().get();
    const d = snap.exists ? snap.data()! : null;
    if (d?.refresh_token_enc) { setStoredRefreshToken(decrypt(d.refresh_token_enc)); info = { email: d.email, connected_at: d.connected_at, scopes: d.scopes }; }
  } catch (e: any) { console.error('[Google Drive] could not load stored connection:', e?.message); }
}

/** True when the connection may read files the user added to Drive themselves. */
export const driveCanReadAll = () => !!process.env.GOOGLE_REFRESH_TOKEN || /drive\.readonly|auth\/drive( |$)/.test(String(info.scopes || ''));

const baseUrl = (req: Request) => `${String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0]}://${String(req.headers['x-forwarded-host'] || req.headers.host).split(',')[0]}`;
const redirectUri = (req: Request) => `${baseUrl(req)}/api/integrations/google-drive/callback`;

export function registerDriveOAuthRoutes(app: Express) {
  app.get('/api/integrations/google-drive/status', async (req: Request, res: Response) => {
    await loadDriveConnection();
    res.json({
      client_configured: driveClientConfigured(), connected: driveConfigured(),
      source: process.env.GOOGLE_REFRESH_TOKEN ? 'env' : (info.email || info.connected_at ? 'app sign-in' : null),
      account: info.email || null, connected_at: info.connected_at || null,
      can_read_your_files: driveCanReadAll(),
      redirect_uri: redirectUri(req),
    });
  });

  // Starts Google's consent screen (needs a logged-in app session — enforced by requireSession).
  app.get('/api/integrations/google-drive/connect', (req: Request, res: Response) => {
    if (!driveClientConfigured()) return res.status(400).send('GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are not set on the server.');
    if (!dbConfigured()) return res.status(400).send('The database (MySQL) must be connected first (the Drive connection is stored there).');
    const payload = `${Date.now() + 10 * 60_000}.${crypto.randomBytes(8).toString('hex')}`;
    const params = new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID!, redirect_uri: redirectUri(req), response_type: 'code',
      scope: SCOPES.join(' '), access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true',
      state: `${payload}.${sign(payload)}`,
    });
    res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params}`);
  });

  // Google redirects here after the user clicks Allow.
  app.get('/api/integrations/google-drive/callback', async (req: Request, res: Response) => {
    const back = (status: string, msg = '') => res.redirect(`/?drive=${status}${msg ? '&drive_msg=' + encodeURIComponent(msg.slice(0, 200)) : ''}`);
    try {
      if (req.query.error) return back('error', String(req.query.error));
      const [exp, nonce, sig] = String(req.query.state || '').split('.');
      if (!exp || !sig || sig !== sign(`${exp}.${nonce}`) || Number(exp) < Date.now()) return back('error', 'The sign-in link expired. Please try again.');
      const r = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ code: String(req.query.code || ''), client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!, redirect_uri: redirectUri(req), grant_type: 'authorization_code' }),
      });
      const t: any = await r.json().catch(() => ({}));
      if (!r.ok || !t.refresh_token) return back('error', t.error_description || t.error || 'Google did not return a refresh token. Remove the app at myaccount.google.com/permissions and try again.');
      let email: string | null = null;
      try { email = JSON.parse(Buffer.from(String(t.id_token || '').split('.')[1] || '', 'base64url').toString()).email || null; } catch {}
      console.log(`[Google Drive] connected ${email || ''}; granted scopes: ${t.scope}`);
      await docRef().set({ refresh_token_enc: encrypt(t.refresh_token), email, scopes: t.scope || SCOPES.join(' '), connected_at: new Date().toISOString() });
      setStoredRefreshToken(t.refresh_token); info = { email: email || undefined, connected_at: new Date().toISOString(), scopes: t.scope || SCOPES.join(' ') }; loadedAt = Date.now();
      await ensureLayout(); // creates "Application Storage" and its subfolders now
      back('connected', email || '');
    } catch (e: any) { back('error', e?.message || 'Connection failed'); }
  });
}
