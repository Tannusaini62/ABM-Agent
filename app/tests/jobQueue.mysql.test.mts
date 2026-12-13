// Queue test against MySQL 8: retry with backoff, dedupe, idempotency, cancel, stale recovery.
// Needs a TEST MySQL database (never your real one): set MYSQL_HOST, MYSQL_USER, MYSQL_PASSWORD, MYSQL_DATABASE.
// Run: npx tsx tests/<file>
if (!process.env.MYSQL_DATABASE) { console.error('Set MYSQL_* to a test database first.'); process.exit(1); }
const Q = await import(new URL('../src/server/jobQueue.ts', import.meta.url).href);
const { mysqlPool } = await import(new URL('../src/server/mysqlStore.ts', import.meta.url).href);
const assert = (c: any, m: string) => { if (!c) { console.error('FAIL', m); process.exit(1); } console.log('ok  ', m); };
let calls = 0;
Q.registerJobHandler('t_flaky', async () => { calls++; if (calls < 3) throw new Q.RetryLater('quota', 0); });
Q.registerJobHandler('t_fail', async () => { throw new Error('permanent'); });
const j1 = await Q.enqueue('t_flaky', 'ref1', { a: 1 }, { dedupe: 's1' });
const j1b = await Q.enqueue('t_flaky', 'ref1', { a: 1 }, { dedupe: 's1' });
assert(j1.id === j1b.id, 'dedupe returns the same unfinished job');
const k1 = await Q.enqueue('t_fail', 'ref2', {}, { idempotencyKey: 'send:42' });
const k2 = await Q.enqueue('t_fail', 'ref2', {}, { idempotencyKey: 'send:42' });
assert(k1.id === k2.id, 'idempotency key never creates a second job');
for (let i = 0; i < 6; i++) { await Q.processDueJobs(5); await new Promise(r => setTimeout(r, 50)); }
let jobs = await Q.jobsFor('ref1'); assert(jobs[0].status === 'done' && jobs[0].attempts === 3 && calls === 3, `temporary error retried until done (attempts=${jobs[0].attempts})`);
jobs = await Q.jobsFor('ref2'); assert(jobs[0].status === 'failed' && /permanent/.test(jobs[0].last_error || ''), 'permanent error marks the job failed');
await Q.enqueue('t_flaky', 'ref3', {}, { delayMs: 60_000 });
const n = await Q.cancelJobs('ref3'); jobs = await Q.jobsFor('ref3'); assert(n === 1 && jobs[0].status === 'cancelled', 'cancel stops queued jobs');
const p = await mysqlPool();
const s = await Q.enqueue('t_flaky', 'ref4', {}); calls = 10;
await p.query("UPDATE abm_jobs SET status='running', locked_at = NOW(3) - INTERVAL 20 MINUTE WHERE id = ?", [s.id]);
await Q.processDueJobs(5); jobs = await Q.jobsFor('ref4'); assert(jobs[0].status === 'done', 'job left running by a stopped server is recovered and run');
const [mig]: any = await p.query("SELECT name FROM abm_schema_migrations WHERE name='create_table_abm_jobs'"); assert(mig.length === 1, 'abm_jobs creation recorded in abm_schema_migrations');
console.log('ALL QUEUE TESTS PASSED'); process.exit(0);
