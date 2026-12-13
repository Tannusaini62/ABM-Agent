// Activity log: who did what and when, for every signed-in user. Saved in its own MySQL table
// (abm_activity_log), one row per action. Passwords and email bodies are never stored.
import type { Request, Response, NextFunction } from 'express';
import { mysqlPool } from './mysqlStore.js';
import { dbConfigured } from './tableStore.js';

const TABLE = 'abm_activity_log';
let ready: Promise<void> | null = null;
const ensure = () => ready ||= (async () => {
  const p: any = await mysqlPool();
  await p.query(`CREATE TABLE IF NOT EXISTS \`${TABLE}\` (
    id BIGINT NOT NULL AUTO_INCREMENT,
    at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    user_email VARCHAR(255) NULL,
    role VARCHAR(32) NULL,
    action VARCHAR(255) NOT NULL,
    method VARCHAR(10) NULL,
    path VARCHAR(500) NULL,
    status INT NULL,
    ok TINYINT(1) NOT NULL DEFAULT 1,
    ip VARCHAR(64) NULL,
    details TEXT NULL,
    PRIMARY KEY (id),
    KEY idx_at (at),
    KEY idx_user (user_email, at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
})().catch(e => { ready = null; throw e; });

export type ActivityRow = { id: number; at: string; user_email: string | null; role: string | null; action: string; method: string | null; path: string | null; status: number | null; ok: boolean; ip: string | null; details: any };

export async function logActivity(a: { email?: string | null; role?: string | null; action: string; method?: string; path?: string; status?: number; ok?: boolean; ip?: string; details?: any }): Promise<void> {
  if (!dbConfigured()) return;
  try {
    await ensure();
    const p: any = await mysqlPool();
    await p.query(`INSERT INTO \`${TABLE}\` (user_email, role, action, method, path, status, ok, ip, details) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [a.email || null, a.role || null, a.action.slice(0, 255), a.method || null, (a.path || '').slice(0, 500) || null, a.status ?? null, a.ok === false ? 0 : 1, (a.ip || '').slice(0, 64) || null, a.details ? JSON.stringify(a.details).slice(0, 2000) : null]);
  } catch (e: any) { console.warn('[Activity log] could not save:', e?.message); }
}

export async function listActivity(q: { limit?: number; before?: number; email?: string } = {}): Promise<ActivityRow[]> {
  await ensure();
  const p: any = await mysqlPool();
  const where: string[] = []; const args: any[] = [];
  if (q.before) { where.push('id < ?'); args.push(q.before); }
  if (q.email) { where.push('user_email = ?'); args.push(q.email.toLowerCase()); }
  const limit = Math.min(500, Math.max(1, q.limit || 100));
  const [rows]: any = await p.query(`SELECT * FROM \`${TABLE}\` ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY id DESC LIMIT ${limit}`, args);
  return rows.map((r: any) => ({ ...r, ok: !!r.ok, at: new Date(r.at).toISOString(), details: r.details ? (() => { try { return JSON.parse(r.details); } catch { return r.details; } })() : null }));
}

// Plain-language names for common actions; anything else is shown as its address.
const NAMES: [RegExp, string, string?][] = [
  [/^\/api\/admin\/users\/[^/]+$/, 'Changed a user', 'DELETE:Removed a user'],
  [/^\/api\/admin\/users$/, 'Created a user'],
  [/^\/api\/auth\/change-password$/, 'Changed own password'],
  [/^\/api\/li-emails\/send$/, 'Sent emails (Outlook)'],
  [/^\/api\/li-emails\/approve$/, 'Approved emails'],
  [/^\/api\/li-emails\/unapprove$/, 'Took back email approval'],
  [/^\/api\/li-emails\/check-inbox$/, 'Checked inbox for replies'],
  [/^\/api\/abm-manager\/plans\/[^/]+\/launch$/, 'Launched a campaign'],
  [/^\/api\/abm-manager\/plans\/[^/]+$/, 'Changed a campaign plan', 'DELETE:Deleted a campaign plan'],
  [/^\/api\/abm-manager\/plans$/, 'Made a campaign plan'],
  [/^\/api\/integrations\//, 'Changed an integration'],
];
export function actionName(method: string, path: string): string {
  for (const [re, name, alt] of NAMES) if (re.test(path)) { if (alt && alt.startsWith(method + ':')) return alt.slice(method.length + 1); return name; }
  const verb = method === 'POST' ? 'Created / ran' : method === 'DELETE' ? 'Deleted' : 'Changed';
  return `${verb} ${path.replace(/^\/api\//, '')}`;
}

const SKIP = /^\/api\/(t\/|version$|health|cron\/|auth\/(session|password-login|logout|setup)$)/; // tracking pixels, checks and login (logged separately)
/** Records every change a signed-in person makes (not page views). Runs after the login check. */
export function activityMiddleware(req: Request, res: Response, next: NextFunction) {
  if (!req.path.startsWith('/api/') || req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS' || SKIP.test(req.path)) return next();
  res.on('finish', () => {
    const u = (req as any).user;
    const b: any = req.body || {};
    const details: any = {};
    if (Array.isArray(b.ids)) details.items = b.ids.length;
    if (req.path.startsWith('/api/admin/users')) details.user = (req.params as any)?.email || decodeURIComponent(req.path.split('/')[4] || '') || b.email || undefined;
    if (b.role && req.path.startsWith('/api/admin/users')) details.role = b.role;
    void logActivity({ email: u?.email || null, role: u?.role || null, action: actionName(req.method, req.path), method: req.method, path: req.path, status: res.statusCode, ok: res.statusCode < 400,
      ip: String(req.headers['x-forwarded-for'] || req.ip || '').split(',')[0], details: Object.keys(details).length ? details : undefined });
  });
  next();
}
