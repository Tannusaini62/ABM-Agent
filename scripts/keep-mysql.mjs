// Keeps the local MySQL server running. Runs in the background on its own, separate from the app, so it
// keeps working when the app restarts, when `npm run dev` is stopped with Ctrl+C, and after the launcher
// updates itself. Only one copy runs at a time (see /tmp/abm-keep-mysql.pid).
//
//   node scripts/keep-mysql.mjs           start it in the background (does nothing if it already runs)
//   node scripts/keep-mysql.mjs --once    start MySQL now if it is off, then exit
//   node scripts/keep-mysql.mjs --stop    stop the background copy
//
// Started by `npm run dev`, and by every new terminal in the Codespace (a line in ~/.bashrc), so MySQL also
// comes back after the Codespace wakes up from sleep. What it does is written to /tmp/abm-keep-mysql.log.
//
// Only for a database on this computer: when app/.env points MYSQL_HOST / MYSQL_URL at another server,
// it does nothing.
import { execSync, spawn } from 'node:child_process';
import { readFileSync, writeFileSync, appendFileSync, existsSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import net from 'node:net';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PID = '/tmp/abm-keep-mysql.pid';
const LOG = '/tmp/abm-keep-mysql.log';
const EVERY = Number(process.env.ABM_MYSQL_CHECK_SECONDS || 10) * 1000;
const arg = process.argv[2] || '';

const log = (m) => { const line = `[${new Date().toISOString()}] ${m}\n`; try { appendFileSync(LOG, line); } catch {} if (arg === '--once' || arg === '--foreground') process.stdout.write(`[MySQL keeper] ${m}\n`); };
const sh = (cmd) => { try { execSync(cmd, { stdio: 'ignore', timeout: 60_000 }); return true; } catch { return false; } };
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
const runningPid = () => { try { const p = Number(readFileSync(PID, 'utf8')); return p && alive(p) ? p : 0; } catch { return 0; } };

/** MySQL settings from the environment or app/.env (same names the app uses). */
function settings() {
  const env = { ...process.env };
  try {
    for (const line of readFileSync(path.join(ROOT, 'app/.env'), 'utf8').split('\n')) {
      const m = line.match(/^\s*(?:export\s+)?([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m && env[m[1]] == null) env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
    }
  } catch { /* no app/.env */ }
  let host = env.MYSQL_HOST || env.DB_HOST || ''; let port = Number(env.MYSQL_PORT || env.DB_PORT || 3306);
  const url = env.MYSQL_URL || env.DATABASE_URL || '';
  if (/^mysql:\/\//i.test(url)) { try { const u = new URL(url); host = u.hostname; port = Number(u.port || 3306); } catch {} }
  return { host, port, local: !host || /^(localhost|127\.0\.0\.1|::1)$/i.test(host) };
}

const portOpen = (port) => new Promise((ok) => { const s = net.connect(port, '127.0.0.1'); s.once('connect', () => { s.end(); ok(true); }); s.once('error', () => ok(false)); s.setTimeout(1500, () => { s.destroy(); ok(false); }); });
const waitOpen = async (port, seconds) => { for (let i = 0; i < seconds; i++) { if (await portOpen(port)) return true; await new Promise((r) => setTimeout(r, 1000)); } return false; };

/** Starts MySQL, trying the usual ways in turn. Returns true when it answers on its port. */
async function startMysql(port) {
  // After a crash or a Codespace restart the socket folder can be missing, and MySQL then refuses to start.
  sh('sudo -n mkdir -p /var/run/mysqld && sudo -n chown mysql:mysql /var/run/mysqld');
  const ways = ['sudo -n service mysql start', 'sudo -n service mariadb start', 'sudo -n systemctl start mysql', 'service mysql start'];
  for (const cmd of ways) {
    if (!sh(cmd)) continue;
    if (await waitOpen(port, 30)) { log(`MySQL started (${cmd}).`); return true; }
  }
  // Last try: run the server directly (works even when the service script is broken).
  if (sh('command -v mysqld_safe')) {
    sh('sudo -n sh -c "nohup mysqld_safe >/tmp/abm-mysqld-safe.log 2>&1 &"');
    if (await waitOpen(port, 45)) { log('MySQL started (mysqld_safe).'); return true; }
  }
  log('Could not start MySQL. Run:  sudo service mysql start   and look at:  sudo tail -50 /var/log/mysql/error.log');
  return false;
}

const s = settings();
if (arg === '--stop') { const p = runningPid(); if (p) { process.kill(p); rmSync(PID, { force: true }); console.log('MySQL keeper stopped.'); } else console.log('MySQL keeper is not running.'); process.exit(0); }
if (!s.local) { if (arg === '--once') console.log(`[MySQL keeper] MySQL is on ${s.host}, not this computer. Nothing to do.`); process.exit(0); }

if (arg === '--once') {
  if (await portOpen(s.port)) { console.log(`[MySQL keeper] MySQL is running on port ${s.port}.`); process.exit(0); }
  log('MySQL is not running. Starting it...');
  process.exit((await startMysql(s.port)) ? 0 : 1);
}

if (arg !== '--foreground') {
  // Start a background copy (detached, survives this terminal and Ctrl+C) unless one already runs.
  if (runningPid()) process.exit(0);
  const child = spawn(process.execPath, [fileURLToPath(import.meta.url), '--foreground'], { detached: true, stdio: 'ignore', cwd: ROOT });
  child.unref();
  process.exit(0);
}

// --foreground: the keeper loop itself.
const other = runningPid();
if (other && other !== process.pid) process.exit(0);
writeFileSync(PID, String(process.pid));
const cleanup = () => { try { if (Number(readFileSync(PID, 'utf8')) === process.pid) rmSync(PID, { force: true }); } catch {} };
process.on('exit', cleanup);
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => { if (sig === 'SIGHUP') return; process.exit(0); });
log(`Keeper started (pid ${process.pid}), checking MySQL on port ${s.port} every ${EVERY / 1000}s.`);

let failures = 0; let checking = false;
const tick = async () => {
  if (checking) return; checking = true;
  try {
    if (await portOpen(s.port)) { failures = 0; return; }
    log('MySQL stopped. Starting it again...');
    if (await startMysql(s.port)) failures = 0;
    else failures++;
  } finally { checking = false; }
};
await tick();
// After repeated failures, wait longer between tries (up to 2 minutes) so the log does not fill up.
const loop = () => setTimeout(async () => { await tick(); loop(); }, Math.min(EVERY * Math.max(1, failures), 120_000));
loop();
