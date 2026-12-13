// Persistent background job queue for the AI ABM Manager.
//
// Every workflow stage runs as one short job, so no single request (or LLM call) has to last for
// the whole campaign. Jobs survive restarts; a job that was running when the server stopped is
// picked up again after JOB_STALE_MIN minutes.
//
// With MySQL configured, jobs live in the `abm_jobs` table (created with CREATE TABLE IF NOT EXISTS)
// and are claimed with a conditional UPDATE (works on MySQL and TiDB), so two servers never run the same job.
// Without MySQL the queue runs jobs in this process (same behaviour as before the queue existed).
import crypto from 'crypto';
import { mysqlConfigured, mysqlPool } from './mysqlStore.js';

export type JobStatus = 'queued' | 'running' | 'done' | 'failed' | 'cancelled';
export interface Job { id: string; kind: string; ref_id: string; payload: any; status: JobStatus; attempts: number; max_attempts: number; run_after: string; last_error?: string | null; idempotency_key?: string | null; created_at: string; updated_at: string }
/** Throw this from a handler to try the job again later (temporary problems: quota, network). */
export class RetryLater extends Error { constructor(message: string, public delayMs?: number) { super(message); } }
type Handler = (job: Job) => Promise<void>;

const TABLE = 'abm_jobs';
const STALE_MIN = Number(process.env.JOB_STALE_MIN || 15);
const backoff = (attempt: number) => [60_000, 5 * 60_000, 15 * 60_000][Math.min(attempt - 1, 2)];
const handlers = new Map<string, Handler>();
const workerId = 'w_' + crypto.randomBytes(4).toString('hex');
const iso = (d: any) => (d instanceof Date ? d.toISOString() : d ? String(d) : '');

export function registerJobHandler(kind: string, h: Handler) { handlers.set(kind, h); }

let tableReady: Promise<void> | null = null;
async function pool() {
  const p = await mysqlPool();
  tableReady ||= (async () => {
    await p.query(`CREATE TABLE IF NOT EXISTS \`${TABLE}\` (
      id VARCHAR(40) NOT NULL PRIMARY KEY,
      kind VARCHAR(64) NOT NULL,
      ref_id VARCHAR(191) NOT NULL,
      payload LONGTEXT NOT NULL,
      status VARCHAR(16) NOT NULL DEFAULT 'queued',
      attempts INT NOT NULL DEFAULT 0,
      max_attempts INT NOT NULL DEFAULT 3,
      run_after DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      locked_at DATETIME(3) NULL,
      locked_by VARCHAR(40) NULL,
      last_error TEXT NULL,
      idempotency_key VARCHAR(191) NULL,
      created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
      UNIQUE KEY uq_idempotency (idempotency_key),
      KEY idx_due (status, run_after),
      KEY idx_ref (ref_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    await p.query(`INSERT IGNORE INTO abm_schema_migrations (name) VALUES ('create_table_abm_jobs')`);
  })().catch(e => { tableReady = null; throw e; });
  await tableReady;
  return p;
}
const rowToJob = (r: any): Job => ({ id: r.id, kind: r.kind, ref_id: r.ref_id, payload: (() => { try { return JSON.parse(r.payload); } catch { return {}; } })(), status: r.status, attempts: Number(r.attempts), max_attempts: Number(r.max_attempts), run_after: iso(r.run_after), last_error: r.last_error, idempotency_key: r.idempotency_key, created_at: iso(r.created_at), updated_at: iso(r.updated_at) });

// ---------------------------------------------------------------- in-process fallback (no MySQL)
const memJobs = new Map<string, Job>();

/**
 * Adds a job. Returns the existing job instead when an unfinished job of the same kind is already
 * waiting for the same ref and step (`dedupe`), or when `idempotency_key` was used before.
 */
export async function enqueue(kind: string, refId: string, payload: any, opts: { delayMs?: number; maxAttempts?: number; dedupe?: string; idempotencyKey?: string } = {}): Promise<Job> {
  const id = 'job_' + crypto.randomBytes(8).toString('hex');
  const now = new Date();
  const runAfter = new Date(now.getTime() + (opts.delayMs || 0));
  const body = JSON.stringify({ ...payload, _dedupe: opts.dedupe || null });
  if (!mysqlConfigured()) {
    const dup = [...memJobs.values()].find(j => j.kind === kind && j.ref_id === refId && (j.status === 'queued' || j.status === 'running') && opts.dedupe && j.payload?._dedupe === opts.dedupe);
    if (dup) return dup;
    const job: Job = { id, kind, ref_id: refId, payload: JSON.parse(body), status: 'queued', attempts: 0, max_attempts: opts.maxAttempts || 3, run_after: runAfter.toISOString(), idempotency_key: opts.idempotencyKey || null, created_at: now.toISOString(), updated_at: now.toISOString() };
    memJobs.set(id, job);
    setTimeout(() => { processDueJobs(1).catch(() => {}); }, (opts.delayMs || 0) + 10);
    return job;
  }
  const p = await pool();
  const conn = await p.getConnection();
  try {
    await conn.beginTransaction();
    if (opts.dedupe) {
      const [rows]: any = await conn.query(`SELECT * FROM \`${TABLE}\` WHERE kind = ? AND ref_id = ? AND status IN ('queued','running') AND JSON_UNQUOTE(JSON_EXTRACT(payload, '$._dedupe')) = ? LIMIT 1 FOR UPDATE`, [kind, refId, opts.dedupe]);
      if (rows.length) { await conn.commit(); return rowToJob(rows[0]); }
    }
    if (opts.idempotencyKey) {
      const [rows]: any = await conn.query(`SELECT * FROM \`${TABLE}\` WHERE idempotency_key = ? LIMIT 1`, [opts.idempotencyKey]);
      if (rows.length) { await conn.commit(); return rowToJob(rows[0]); }
    }
    await conn.query(`INSERT INTO \`${TABLE}\` (id, kind, ref_id, payload, status, max_attempts, run_after, idempotency_key) VALUES (?, ?, ?, ?, 'queued', ?, NOW(3) + INTERVAL ? MICROSECOND, ?)`, [id, kind, refId, body, opts.maxAttempts || 3, (opts.delayMs || 0) * 1000, opts.idempotencyKey || null]);
    await conn.commit();
  } catch (e) { try { await conn.rollback(); } catch {} throw e; } finally { conn.release(); }
  const [rows]: any = await p.query(`SELECT * FROM \`${TABLE}\` WHERE id = ?`, [id]);
  return rowToJob(rows[0]);
}

/** Cancels every job for this ref that has not started yet. */
export async function cancelJobs(refId: string, reason = 'Cancelled'): Promise<number> {
  if (!mysqlConfigured()) { let n = 0; for (const j of memJobs.values()) if (j.ref_id === refId && j.status === 'queued') { j.status = 'cancelled'; j.last_error = reason; n++; } return n; }
  const [r]: any = await (await pool()).query(`UPDATE \`${TABLE}\` SET status = 'cancelled', last_error = ? WHERE ref_id = ? AND status = 'queued'`, [reason, refId]);
  return Number(r.affectedRows || 0);
}

export async function jobsFor(refId: string, limit = 50): Promise<Job[]> {
  if (!mysqlConfigured()) return [...memJobs.values()].filter(j => j.ref_id === refId).sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, limit);
  const [rows]: any = await (await pool()).query(`SELECT * FROM \`${TABLE}\` WHERE ref_id = ? ORDER BY created_at DESC LIMIT ?`, [refId, limit]);
  return rows.map(rowToJob);
}

async function claim(): Promise<Job | null> {
  if (!mysqlConfigured()) {
    const due = [...memJobs.values()].filter(j => j.status === 'queued' && j.run_after <= new Date().toISOString()).sort((a, b) => a.run_after.localeCompare(b.run_after))[0];
    if (!due) return null;
    due.status = 'running'; due.attempts++; due.updated_at = new Date().toISOString();
    return due;
  }
  const p = await pool();
  // Recovery: jobs left "running" by a server that stopped go back to the queue.
  await p.query(`UPDATE \`${TABLE}\` SET status = 'queued', locked_at = NULL, locked_by = NULL, last_error = CONCAT(COALESCE(last_error, ''), ' [recovered after server stop]') WHERE status = 'running' AND locked_at < NOW(3) - INTERVAL ? MINUTE`, [STALE_MIN]);
  // Claim without SKIP LOCKED (TiDB does not support it): pick a few due jobs, then take one with a
  // conditional UPDATE. Only one server's UPDATE can change status from 'queued', so a job never runs twice.
  const [rows]: any = await p.query(`SELECT * FROM \`${TABLE}\` WHERE status = 'queued' AND run_after <= NOW(3) ORDER BY run_after, created_at LIMIT 5`);
  for (const row of rows) {
    const [r]: any = await p.query(`UPDATE \`${TABLE}\` SET status = 'running', attempts = attempts + 1, locked_at = NOW(3), locked_by = ? WHERE id = ? AND status = 'queued'`, [workerId, row.id]);
    if (Number(r.affectedRows || 0) !== 1) continue; // another server took it
    const job = rowToJob(row); job.status = 'running'; job.attempts += 1;
    return job;
  }
  return null;
}

async function finish(job: Job, status: JobStatus, error: string | null, retryInMs?: number) {
  if (!mysqlConfigured()) {
    job.status = status; job.last_error = error; job.updated_at = new Date().toISOString();
    if (retryInMs != null) { job.run_after = new Date(Date.now() + retryInMs).toISOString(); setTimeout(() => { processDueJobs(1).catch(() => {}); }, retryInMs + 10); }
    return;
  }
  const p = await pool();
  if (retryInMs != null) await p.query(`UPDATE \`${TABLE}\` SET status = 'queued', locked_at = NULL, locked_by = NULL, last_error = ?, run_after = NOW(3) + INTERVAL ? MICROSECOND WHERE id = ?`, [error, retryInMs * 1000, job.id]);
  else await p.query(`UPDATE \`${TABLE}\` SET status = ?, locked_at = NULL, locked_by = NULL, last_error = ? WHERE id = ?`, [status, error, job.id]);
}

let busy = false;
/** Runs up to `max` due jobs one after another. Safe to call often (timer and cron). */
export async function processDueJobs(max = 5, budgetMs = 50_000): Promise<{ ran: number }> {
  if (busy) return { ran: 0 };
  busy = true; const start = Date.now(); let ran = 0;
  try {
    while (ran < max && Date.now() - start < budgetMs) {
      const job = await claim(); if (!job) break;
      ran++;
      const h = handlers.get(job.kind);
      if (!h) { await finish(job, 'failed', `No handler for job kind "${job.kind}"`); continue; }
      try { await h(job); await finish(job, 'done', null); }
      catch (e: any) {
        const msg = String(e?.message || e).slice(0, 1000);
        if (e instanceof RetryLater && job.attempts < job.max_attempts) await finish(job, 'queued', msg, e.delayMs ?? backoff(job.attempts));
        else { console.error(`[Jobs] ${job.kind} ${job.ref_id} failed:`, msg); await finish(job, 'failed', msg); }
      }
    }
  } finally { busy = false; }
  return { ran };
}

/** Background timer for servers that stay up (Codespaces, local). On Vercel the cron route calls processDueJobs. */
export function startJobWorker(intervalMs = 3000) {
  const t = setInterval(() => { processDueJobs().catch(e => console.warn('[Jobs] worker:', e?.message)); }, intervalMs);
  (t as any).unref?.();
  return t;
}

/** Temporary problems worth retrying automatically. */
export const isTemporaryError = (e: any) => /RESOURCE_EXHAUSTED|quota|rate.?limit|\b429\b|\b50[234]\b|UNAVAILABLE|DEADLINE|timeout|timed out|ETIMEDOUT|ECONNRESET|ECONNREFUSED|EAI_AGAIN|socket hang up|overloaded/i.test(String(e?.code ?? '') + ' ' + String(e?.message || e));
