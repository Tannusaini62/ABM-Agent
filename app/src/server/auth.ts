// Session authentication for the API.
// A signed, HttpOnly cookie is issued after a successful email-OTP login. Every /api route
// requires it, except the small public list below. No database lookup is needed per request,
// so this works the same on a single server and on Vercel's many short-lived instances.
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { Request, Response, NextFunction } from 'express';

const COOKIE = 'abm_session';
const MAX_AGE_S = 7 * 24 * 3600;

const onVercel = () => !!process.env.VERCEL;
export const isHostedProduction = () => onVercel() || process.env.NODE_ENV === 'production' && process.env.npm_lifecycle_event !== 'dev';

// Login is required on Vercel / production, and also locally (Codespace `npm run dev`) whenever a login
// account is set up (ADMIN_EMAIL + ADMIN_PASSWORD), so the app always knows who is signed in and admins
// can manage users. AUTH_REQUIRED=true/false overrides this.
// Login is always required (the app can be on a public address). Only AUTH_REQUIRED=false turns it off, for local tests.
// Before the first admin exists, only the first-admin setup works (see PUBLIC below).
export const authRequired = () => process.env.AUTH_REQUIRED !== 'false';
// True once any login account exists in the MySQL users table (checked at start and after every change).
let dbUsersExist = false;
export async function refreshUsersFlag(): Promise<void> {
  try { dbUsersExist = fsOn() ? (await usersCol().get()).docs.some((d: any) => { const u = d.data(); return u?.pw && !u.disabled; }) : false; } catch {}
}
/** Login works with env accounts or with accounts saved in MySQL. */
export const loginConfigured = () => passwordLoginConfigured() || dbUsersExist;
/** First-run setup: only on a local machine, only while there is no admin at all (no ADMIN_EMAIL, no admin row). */
export async function needsFirstAdmin(): Promise<boolean> {
  if (isHostedProduction() || envAdmin() || !fsOn()) return false;
  const snap = await usersCol().get();
  return !snap.docs.some((d: any) => { const u = d.data(); return u?.role === 'admin' && !u.disabled && u.pw; });
}
let settingUp = false;
/** Creates the first admin account (the person types their own name, email and password). */
export async function createFirstAdmin(input: { name?: string; email: string; password: string }): Promise<string> {
  if (settingUp) throw new Error('Setup is already running. Try again in a moment.');
  settingUp = true;
  try {
    if (!(await needsFirstAdmin())) throw new Error('An admin account already exists. Sign in instead.');
    const email = docIdOf(input.email || '');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Enter a valid email address.');
    if (String(input.password || '').length < 10) throw new Error('Password must be at least 10 characters.');
    const now = new Date().toISOString(); const salt = crypto.randomBytes(16).toString('hex');
    await usersCol().doc(email).set({ email, name: String(input.name || '').trim() || email.split('@')[0], role: 'admin', disabled: false,
      created_at: now, updated_at: now, created_by: 'first-run setup', pw: { salt, hash: scrypt(input.password, salt) } }, { merge: true });
    userCache.delete(email); await refreshUsersFlag();
    return email;
  } finally { settingUp = false; }
}

// Without SESSION_SECRET on a local machine, a random secret is kept in the config folder (outside the code,
// never committed), so a restart or update of the app does not sign everyone out.
let devSecret: string | null = null;
const configDir = () => process.env.MFILTERIT_CONFIG_DIR || (fs.existsSync('/workspaces') ? '/workspaces/.mfilterit-config' : path.join(process.env.HOME || process.cwd(), '.mfilterit'));
function localSecret(): string {
  if (devSecret) return devSecret;
  const file = path.join(configDir(), 'session-secret');
  try { const v = fs.readFileSync(file, 'utf8').trim(); if (v.length >= 32) return devSecret = v; } catch {}
  devSecret = crypto.randomBytes(32).toString('hex');
  try { fs.mkdirSync(configDir(), { recursive: true }); fs.writeFileSync(file, devSecret, { mode: 0o600 }); } catch (e: any) { console.warn('[Auth] could not save the local session secret:', e?.message); }
  return devSecret;
}
function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (s && s.length >= 32) return s;
  if (isHostedProduction()) throw new Error('SESSION_SECRET (at least 32 characters) must be set to use login.');
  return localSecret();
}
/** The app's own secret (SESSION_SECRET, or on a local machine the saved random one). Used to encrypt secrets kept in MySQL. */
export const appSecret = () => secret();

// ALLOWED_LOGIN_EMAILS: comma list of emails and/or domains, e.g. "tannu.saini@mfilterit.com,@mfilterit.com".
export function emailAllowed(email: string): boolean {
  if (email.trim().toLowerCase() === 'tannu.saini@mfilterit.com') return true; // built-in admin (see BUILTIN_ADMIN)
  const list = String(process.env.ALLOWED_LOGIN_EMAILS || '').split(',').map(x => x.trim().toLowerCase()).filter(Boolean);
  if (!list.length) return !isHostedProduction(); // hosted deployments must list who may log in
  const e = email.trim().toLowerCase();
  return list.some(x => x.startsWith('@') ? e.endsWith(x) : e === x);
}

const b64 = (s: string) => Buffer.from(s).toString('base64url');
const sign = (body: string) => crypto.createHmac('sha256', secret()).update(body).digest('base64url');

export function issueSession(res: Response, user: { email: string; name?: string }) {
  const body = b64(JSON.stringify({ email: user.email, name: user.name || user.email.split('@')[0], exp: Math.floor(Date.now() / 1000) + MAX_AGE_S }));
  const secure = onVercel() || process.env.NODE_ENV === 'production';
  res.setHeader('Set-Cookie', `${COOKIE}=${body}.${sign(body)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${MAX_AGE_S}${secure ? '; Secure' : ''}`);
}

export function clearSession(res: Response) {
  res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
}

export function readSession(req: Request): { email: string; name: string } | null {
  const raw = String(req.headers.cookie || '').split(';').map(x => x.trim()).find(x => x.startsWith(COOKIE + '='));
  if (!raw) return null;
  const [body, sig] = raw.slice(COOKIE.length + 1).split('.');
  if (!body || !sig) return null;
  try {
    const good = sign(body);
    if (good.length !== sig.length || !crypto.timingSafeEqual(Buffer.from(good), Buffer.from(sig))) return null;
    const p = JSON.parse(Buffer.from(body, 'base64url').toString());
    if (!p.exp || p.exp < Date.now() / 1000) return null;
    return { email: p.email, name: p.name };
  } catch { return null; }
}

const PUBLIC = [
  /^\/api\/auth\/(password-login|session|logout|forgot-password|reset-password|reset-with-code|setup)$/,
  /^\/api\/health$/,                               // up / down only (details need a login)
  /^\/api\/version$/,                             // which code is running (no data)
  /^\/api\/email-assets\/banner$/,
  /^\/api\/email-banner\/[^/]+\.png$/, // each email's own banner (opened by mail clients) // email banner image (opened by mail clients)
  /^\/api\/email-assets\/ast_[a-z0-9_]+\/raw$/, // logo/banner images from the image library (opened by mail clients)
  /^\/api\/integrations\/google-drive\/callback$/, // OAuth redirect (protected by its signed state)
  /^\/api\/integrations\/outlook\/callback$/,      // OAuth redirect (signed state)
  /^\/api\/t\/(o|c|u)\//,                          // email open/click/unsubscribe tracking (signed tokens)
  /^\/api\/t\/ping$/,                               // "can prospects reach this address?" check (no data)
  /^\/api\/cron\//,                               // protected by CRON_SECRET instead
];

export async function requireSession(req: Request, res: Response, next: NextFunction) {
  if (!req.path.startsWith('/api/') || !authRequired() || PUBLIC.some(r => r.test(req.path))) return next();
  const s = readSession(req);
  if (!s) return res.status(401).json({ error: true, code: 'AUTH_REQUIRED', message: 'Please log in.' });
  const role = await roleOf(s.email);
  if (!role) return res.status(401).json({ error: true, code: 'AUTH_REQUIRED', message: 'Your account was removed or disabled. Ask an admin.' });
  if (role === 'viewer' && req.method !== 'GET' && !/^\/api\/auth\//.test(req.path)) return res.status(403).json({ error: true, message: 'Your role is Viewer (read-only).' });
  (req as any).user = { ...s, role };
  next();
}

export function requireCronSecret(req: Request, res: Response): boolean {
  const want = process.env.CRON_SECRET;
  if (want && req.headers.authorization === `Bearer ${want}`) return true;
  res.status(401).json({ error: true, message: 'Cron secret required' });
  return false;
}

// ---- Password login ------------------------------------------------------------------------
// Users come from server-side environment variables (never sent to the browser):
//   ADMIN_EMAIL + ADMIN_PASSWORD           — the main login
//   APP_USERS="a@x.com:pass1;b@x.com:pass2" — optional extra team logins
function configuredUsers(): { email: string; password: string }[] {
  const out: { email: string; password: string }[] = [];
  if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) out.push({ email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD });
  for (const pair of String(process.env.APP_USERS || '').split(';')) {
    const i = pair.indexOf(':'); if (i > 0) out.push({ email: pair.slice(0, i), password: pair.slice(i + 1) });
  }
  return out.map(u => ({ email: u.email.trim().toLowerCase(), password: u.password }));
}
export const passwordLoginConfigured = () => configuredUsers().length > 0;
const sha = (s: string) => crypto.createHash('sha256').update(s).digest();
const attempts = new Map<string, { n: number; until: number }>();
// Every login account, the main admin (ADMIN_EMAIL) included, is a row in the MySQL users table
// (collection "abm_users"): email, name, role, status, dates and a scrypt password hash (never plain
// text). The main admin's row is written the first time that admin signs in. Older installs kept the
// admin's changed password in _abm_meta/auth_passwords; it is still read until the row has a password.
// ADMIN_PASSWORD in the hosting settings remains the RECOVERY password:
// it stops working once a new password is set in the app, and starts working again (once) if the
// admin puts a NEW value in ADMIN_PASSWORD — that is how a forgotten password is reset.
import { db as fsdb, dbConfigured as fsOn } from './tableStore.js';
const pwDoc = () => fsdb().collection('_abm_meta').doc('auth_passwords');
const fp = (v: string) => crypto.createHash('sha256').update('abm-env-pw:' + v).digest('hex');
const scrypt = (pw: string, salt: string) => crypto.scryptSync(pw, salt, 32).toString('hex');
async function storedPasswords(): Promise<Record<string, any>> {
  if (!fsOn()) return {};
  try { return (await pwDoc().get()).data() || {}; } catch { return {}; }
}
const keyOf = (email: string) => email.trim().toLowerCase().replace(/\./g, '(dot)');
export async function setPassword(email: string, newPassword: string): Promise<void> {
  if (!configuredUsers().some(x => x.email === email.trim().toLowerCase())) { await saveAppUser({ email, password: newPassword }, email, false); return; }
  if (!fsOn()) throw new Error('Passwords can only be changed when the database (MySQL) is connected.');
  if (String(newPassword).length < 10) throw new Error('Use at least 10 characters.');
  const u = configuredUsers().find(x => x.email === email.trim().toLowerCase());
  const salt = crypto.randomBytes(16).toString('hex');
  await writeMainAdminRow(email, { salt, hash: scrypt(newPassword, salt) }, u ? fp(u.password) : null);
}
// Creates or updates the main admin's row in the users table (only ever for ADMIN_EMAIL / APP_USERS logins).
async function writeMainAdminRow(email: string, pw: { salt: string; hash: string } | null, envFp: string | null, loginAt?: string): Promise<void> {
  const e = email.trim().toLowerCase(); const now = new Date().toISOString();
  const cur = await getAppUser(e);
  const upd: any = { email: e, updated_at: now };
  if (!cur) Object.assign(upd, { name: e.split('@')[0], role: e === envAdmin() ? 'admin' : 'member', disabled: false, created_at: now, created_by: 'hosting settings (ADMIN_EMAIL)', main_admin: e === envAdmin() });
  if (pw) Object.assign(upd, { pw, env_fp: envFp });
  if (loginAt) upd.last_login_at = loginAt;
  await usersCol().doc(e).set(upd, { merge: true });
  userCache.delete(e);
}
export const knownLoginEmail = (email: string) => configuredUsers().some(u => u.email === email.trim().toLowerCase());

export async function checkPassword(email: string, password: string, ip: string): Promise<{ ok: boolean; error?: string }> {
  const key = ip + '|' + email.toLowerCase();
  const a = attempts.get(key);
  if (a && a.until > Date.now()) return { ok: false, error: 'Too many attempts. Try again in a few minutes.' };
  const users = configuredUsers();
  const u = users.find(x => x.email === email.trim().toLowerCase());
  // Users created by an admin in Team & Users.
  if (!u && fsOn()) {
    let ok = false; try { ok = await checkAppUserPassword(email, password); } catch {}
    if (ok) { attempts.delete(key); return { ok: true }; }
    const n = (a?.n || 0) + 1; attempts.set(key, { n, until: n >= 5 ? Date.now() + 10 * 60_000 : 0 });
    return { ok: false, error: 'Wrong email or password.' };
  }
  if (!users.length) return { ok: false, error: 'Wrong email or password.' };
  const row = u ? await getAppUser(email).catch(() => null) : null;
  const stored = u ? (row?.pw ? { ...row.pw, env_fp: (row as any).env_fp } : (await storedPasswords())[keyOf(email)]) : null;
  let ok = false;
  if (u && stored?.hash) {
    ok = crypto.timingSafeEqual(Buffer.from(scrypt(password || '', stored.salt), 'hex'), Buffer.from(stored.hash, 'hex'));
    // Recovery: the admin set a NEW ADMIN_PASSWORD in the hosting settings after the app password was stored.
    if (!ok && stored.env_fp && stored.env_fp !== fp(u.password)) ok = crypto.timingSafeEqual(sha(password || ''), sha(u.password));
  } else {
    // Always compare, so the response time does not reveal which emails exist.
    ok = crypto.timingSafeEqual(sha(password || ''), sha(u ? u.password : crypto.randomBytes(16).toString('hex'))) && !!u;
  }
  if (!ok) {
    const n = (a?.n || 0) + 1;
    attempts.set(key, { n, until: n >= 5 ? Date.now() + 10 * 60_000 : 0 });
    return { ok: false, error: 'Wrong email or password.' };
  }
  attempts.delete(key);
  // Keep the main admin's row in the users table: created on first sign-in with the password that
  // just worked (scrypt hash), afterwards only the last sign-in time is updated.
  if (u && fsOn()) {
    const now = new Date().toISOString();
    const salt = crypto.randomBytes(16).toString('hex');
    const needsPw = !row?.pw || (stored?.env_fp && stored.env_fp !== fp(u.password));
    await writeMainAdminRow(u.email, needsPw ? { salt, hash: scrypt(password, salt) } : null, fp(u.password), now).catch(e => console.warn('[Auth] could not save the admin row:', e?.message));
  }
  return { ok: true };
}
export async function noteLogin(email: string): Promise<void> {
  const e = email.trim().toLowerCase();
  if (!fsOn() || configuredUsers().some(u => u.email === e)) return;
  if (await getAppUser(e)) await usersCol().doc(e).set({ last_login_at: new Date().toISOString() }, { merge: true });
}

// Reset links (sent by email when SMTP is configured): signed, single email, 30 minutes.
export function resetToken(email: string): string {
  const body = Buffer.from(JSON.stringify({ e: email.trim().toLowerCase(), x: Date.now() + 30 * 60_000, n: crypto.randomBytes(6).toString('hex') })).toString('base64url');
  return `${body}.${crypto.createHmac('sha256', secret()).update('reset:' + body).digest('base64url')}`;
}
export function readResetToken(t: string): string | null {
  const [body, sig] = String(t || '').split('.');
  if (!body || !sig) return null;
  const good = crypto.createHmac('sha256', secret()).update('reset:' + body).digest('base64url');
  if (good.length !== sig.length || !crypto.timingSafeEqual(Buffer.from(good), Buffer.from(sig))) return null;
  try { const p = JSON.parse(Buffer.from(body, 'base64url').toString()); return p.x > Date.now() ? p.e : null; } catch { return null; }
}

// Forgot password without email: the user proves it is them with RECOVERY_CODE (a secret kept in the
// hosting settings, never sent to the browser). Rate-limited like login.
export function checkRecoveryCode(code: string, ip: string): { ok: boolean; error?: string } {
  const want = String(process.env.RECOVERY_CODE || '');
  if (!want) return { ok: false, error: 'Password recovery is not set up (RECOVERY_CODE is missing on the server).' };
  const key = ip + '|recovery'; const a = attempts.get(key);
  if (a && a.until > Date.now()) return { ok: false, error: 'Too many attempts. Try again in a few minutes.' };
  const ok = crypto.timingSafeEqual(sha(String(code || '').trim()), sha(want.trim()));
  if (!ok) { const n = (a?.n || 0) + 1; attempts.set(key, { n, until: n >= 5 ? Date.now() + 15 * 60_000 : 0 }); return { ok: false, error: 'Wrong recovery code.' }; }
  attempts.delete(key); return { ok: true };
}

// ---- App users (created and removed by an admin in Team & Users) ----------------------------
// Stored in the database collection "abm_users" (doc id = email). Passwords are scrypt-hashed and are
// always chosen by the admin or the user — never generated. ADMIN_EMAIL is always an admin.
export type Role = 'admin' | 'manager' | 'member' | 'viewer';
export const ROLES: Role[] = ['admin', 'manager', 'member', 'viewer'];
const usersCol = () => fsdb().collection('abm_users');
const docIdOf = (email: string) => email.trim().toLowerCase();
export interface AppUser { email: string; name: string; role: Role; disabled?: boolean; created_at: string; created_by?: string; updated_at?: string; last_login_at?: string; main_admin?: boolean; pw?: { salt: string; hash: string } }
const envAdmin = () => String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();

export async function getAppUser(email: string): Promise<AppUser | null> {
  if (!fsOn()) return null;
  const d = await usersCol().doc(docIdOf(email)).get();
  return d.exists ? (d.data() as AppUser) : null;
}
export async function listAppUsers(): Promise<Omit<AppUser, 'pw'>[]> {
  const snap = await usersCol().get();
  return snap.docs.map((d: any) => { const { pw, env_fp, ...u } = d.data() as any; return u as AppUser; }).filter((u: AppUser) => u.email !== envAdmin()).sort((a: AppUser, b: AppUser) => a.email.localeCompare(b.email));
}
export async function saveAppUser(input: { email: string; name?: string; role?: Role; password?: string; disabled?: boolean }, by: string, create: boolean): Promise<void> {
  if (!fsOn()) throw new Error('The database (MySQL) must be connected to manage users.');
  const email = docIdOf(input.email);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Enter a valid email address.');
  if (email === envAdmin()) throw new Error('This is the main admin account (ADMIN_EMAIL); change its password in Settings → Security.');
  const cur = await getAppUser(email);
  if (create && cur) throw new Error('A user with this email already exists.');
  if (!create && !cur) throw new Error('User not found.');
  if (input.role && !ROLES.includes(input.role)) throw new Error('Unknown role.');
  if (create && !input.password) throw new Error('Set a password for the new user.');
  const upd: any = { email, updated_at: new Date().toISOString() };
  if (create) Object.assign(upd, { created_at: upd.updated_at, created_by: by, role: input.role || 'member', name: input.name || email.split('@')[0], disabled: false });
  if (input.name != null) upd.name = String(input.name).trim() || email.split('@')[0];
  if (input.role) upd.role = input.role;
  if (input.disabled != null) upd.disabled = !!input.disabled;
  if (!create && email === 'tannu.saini@mfilterit.com' && ((input.role && input.role !== 'admin') || input.disabled)) throw new Error('The built-in admin must stay an active admin.');
  if (!create && cur?.role === 'admin' && ((input.role && input.role !== 'admin') || input.disabled)) await keepOneAdmin(email);
  if (input.password) {
    if (String(input.password).length < 10) throw new Error('Password must be at least 10 characters.');
    const salt = crypto.randomBytes(16).toString('hex'); upd.pw = { salt, hash: scrypt(input.password, salt) };
  }
  await usersCol().doc(email).set(upd, { merge: true });
  userCache.delete(email); await refreshUsersFlag();
}
/** Without ADMIN_EMAIL, the last active admin in the database cannot be removed, disabled or demoted. */
async function keepOneAdmin(email: string): Promise<void> {
  if (envAdmin()) return;
  const others = (await usersCol().get()).docs.map((d: any) => d.data()).filter((u: any) => u.email !== email && u.role === 'admin' && !u.disabled);
  if (!others.length) throw new Error('This is the only admin. Make another user an admin first.');
}
export async function deleteAppUser(email: string): Promise<void> {
  if (docIdOf(email) === 'tannu.saini@mfilterit.com') throw new Error('The built-in admin account cannot be removed.');
  if (docIdOf(email) === envAdmin()) throw new Error('The main admin account cannot be removed.');
  const cur = await getAppUser(email);
  if (cur?.role === 'admin') await keepOneAdmin(docIdOf(email));
  await usersCol().doc(docIdOf(email)).delete();
  userCache.delete(docIdOf(email)); await refreshUsersFlag();
}
export async function checkAppUserPassword(email: string, password: string): Promise<boolean> {
  const u = await getAppUser(email);
  if (!u?.pw || u.disabled) return false;
  return crypto.timingSafeEqual(Buffer.from(scrypt(password || '', u.pw.salt), 'hex'), Buffer.from(u.pw.hash, 'hex'));
}
// Role of a logged-in user (cached 20 s, so removing/disabling someone takes effect within seconds).
const userCache = new Map<string, { at: number; role: Role | null }>();
export async function roleOf(email: string): Promise<Role | null> {
  const e = docIdOf(email);
  if (e === envAdmin() || configuredUsers().some(u => u.email === e && e === envAdmin())) return 'admin';
  if (configuredUsers().some(u => u.email === e)) return 'member'; // legacy APP_USERS entries
  const c = userCache.get(e); if (c && Date.now() - c.at < 20_000) return c.role;
  let role: Role | null = null;
  try { const u = await getAppUser(e); role = u && !u.disabled ? u.role : null; } catch { role = c?.role ?? null; }
  userCache.set(e, { at: Date.now(), role }); return role;
}


// ---- Built-in main admin (owner's request): always exists, on any database, even a new or changed one. ----
// Only a scrypt hash is kept here, never the password. Created when missing; if it exists it is kept an
// active admin, and its password is only set when it has none (a password changed in the app is kept).
export const BUILTIN_ADMIN = { email: 'tannu.saini@mfilterit.com', name: 'Tannu Saini',
  pw: { salt: '58dbe4587b2aadaf3c8becbff43d47c3', hash: 'aa2cb343e9857032d4dd6d9ecfdb7526a7229d1a4400a9b3249d3a731bb66126' } };
export async function ensureBuiltinAdmin(): Promise<void> {
  if (!fsOn()) return;
  const e = BUILTIN_ADMIN.email; const cur = await getAppUser(e); const now = new Date().toISOString();
  if (cur && cur.role === 'admin' && !cur.disabled && cur.pw) return;
  await usersCol().doc(e).set({ email: e, name: cur?.name || BUILTIN_ADMIN.name, role: 'admin', disabled: false, main_admin: true,
    created_at: cur?.created_at || now, updated_at: now, created_by: cur?.created_by || 'built-in admin', pw: cur?.pw || BUILTIN_ADMIN.pw }, { merge: true });
  userCache.delete(e); await refreshUsersFlag();
  console.log(`[Auth] built-in admin ${e} ${cur ? 'restored' : 'created'}`);
}
