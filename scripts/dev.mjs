// `npm run dev` from the repository root. This is the only command needed to run the latest app.
// 1. Gets the latest main from GitHub (your own edits are put aside with `git stash`, never deleted).
// 2. Installs packages only when they changed, and clears Vite's cache after an update.
// 3. Starts MySQL if it is not running, and starts a background keeper (scripts/keep-mysql.mjs) that starts it
//    again whenever it stops, checked every 10 seconds. The keeper keeps running after Ctrl+C, and every new
//    terminal in the Codespace starts it too (one line added to ~/.bashrc), so MySQL comes back after sleep.
// 4. Stops any old copy of the app on the port, then starts the app from the live source (never an old build).
// 5. While it runs, checks GitHub every minute. When main has new changes it updates and restarts by itself;
//    the open page then shows "A new version of the app is ready" with a button to load it.
// Turn off the automatic update with:  ABM_NO_AUTO_UPDATE=1 npm run dev
import { execSync, spawn } from 'node:child_process';
import { existsSync, rmSync, readFileSync, appendFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';

const PORT = process.env.PORT || '3000';
const AUTO = process.env.ABM_NO_AUTO_UPDATE !== '1';
const log = (m) => console.log(`[ABM Agent] ${m}`);
const sh = (cmd) => { try { return execSync(cmd, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return ''; } };
const run = (cmd) => { log(`> ${cmd}`); execSync(cmd, { stdio: 'inherit' }); };
const head = () => sh('git rev-parse --short HEAD');
const branch = () => sh('git rev-parse --abbrev-ref HEAD');
let warned = false;
let launcherChanged = false; // set when an update changed this launcher; it then restarts itself

/** Brings the folder to the latest GitHub main. Returns true when the code changed. */
function update({ quiet = false } = {}) {
  if (!AUTO) return false;
  if (!sh('git fetch -q origin main && echo ok')) { if (!quiet) log('Could not reach GitHub, so starting the code you already have.'); return false; }
  const before = sh('git rev-parse HEAD'); const latest = sh('git rev-parse origin/main');
  if (!latest || before === latest) return false;
  if (sh('git merge-base --is-ancestor origin/main HEAD && echo ahead') === 'ahead' && branch() === 'main') return false; // local commits not on GitHub yet
  // While running, update by itself only on main and when the only local changes are lock files npm rewrote.
  const ownEdits = sh('git status --porcelain').split('\n').filter((l) => l && !/package-lock\.json$/.test(l));
  if (quiet && (branch() !== 'main' || ownEdits.length)) {
    if (!warned) log('GitHub main has new changes. Stop the app (Ctrl+C) and run npm run dev again to get them.');
    warned = true; return false;
  }
  log(`GitHub main has new changes (${latest.slice(0, 7)}). Updating...`);
  try {
    if (sh('git status --porcelain')) {
      run(`git stash push -u -m "local changes before update ${new Date().toISOString()}"`);
      log('Your local edits were saved with git stash (see them with: git stash list).');
    }
    if (branch() !== 'main') run('git checkout main');
    run('git pull --ff-only origin main');
  } catch {
    log('Could not update automatically (your main has its own commits). Ask Claude for help; starting the code you already have.');
    return false;
  }
  const changed = sh(`git diff --name-only ${before} HEAD`).split('\n');
  if (changed.some((f) => /(^|\/)package(-lock)?\.json$/.test(f)) || !existsSync('app/node_modules')) run('npm install');
  rmSync('app/node_modules/.vite', { recursive: true, force: true }); // Vite's cache of old code
  log(`Updated to ${head()}.`);
  if (changed.some((f) => f.startsWith('scripts/'))) launcherChanged = true;
  return true;
}

const portOpen = (port) => new Promise((ok) => { const s = net.connect(port, '127.0.0.1'); s.once('connect', () => { s.end(); ok(true); }); s.once('error', () => ok(false)); s.setTimeout(800, () => { s.destroy(); ok(false); }); });

function freePort() {
  const pids = sh(`lsof -t -iTCP:${PORT} -sTCP:LISTEN`);
  if (pids) { log(`Stopping the old copy on port ${PORT} (pid ${pids.split('\n').join(', ')})`); sh(`kill ${pids.split('\n').join(' ')}`); }
  else sh(`fuser -k ${PORT}/tcp`);
  for (let i = 0; i < 30 && sh(`lsof -t -iTCP:${PORT} -sTCP:LISTEN`); i++) sh('sleep 0.2'); // give it a moment to stop
  if (sh(`lsof -t -iTCP:${PORT} -sTCP:LISTEN`)) log(`Port ${PORT} is still in use. If it was started with sudo, run:  sudo kill $(sudo lsof -t -iTCP:${PORT} -sTCP:LISTEN)`);
}

let child = null; let restarting = false;
function start() {
  freePort();
  log(`Starting version ${head()} on branch "${branch()}" at port ${PORT}`);
  child = spawn('npm', ['--prefix', 'app', 'run', 'dev'], { stdio: 'inherit', env: process.env });
  child.on('exit', (code) => { if (!restarting) process.exit(code ?? 0); });
}
function restart() {
  restarting = true;
  const old = child; old.once('exit', () => { restarting = false; start(); });
  old.kill('SIGTERM'); setTimeout(() => { try { old.kill('SIGKILL'); } catch {} }, 5000);
}
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { try { child?.kill(sig); } catch {} process.exit(0); });

log(`Folder: ${process.cwd()}`);
update();
// MySQL on this computer: start it now if it is off, then leave a keeper running in the background that starts it
// again whenever it stops. The keeper is its own process, so it also works while the app restarts after an
// update, after Ctrl+C, and in a new terminal after the Codespace wakes up (see ensureKeeperOnNewTerminals).
const keeper = path.join(process.cwd(), 'scripts', 'keep-mysql.mjs');
function keepMysql() {
  try { execSync(`"${process.execPath}" "${keeper}" --once`, { stdio: 'inherit', timeout: 180_000 }); }
  catch { log('MySQL did not start. Run:  sudo service mysql start   (details: cat /tmp/abm-keep-mysql.log)'); }
  sh(`"${process.execPath}" "${keeper}"`); // background keeper (does nothing if one already runs)
}
/** Adds one line to ~/.bashrc so every new terminal starts the keeper (only once, only in a Codespace). */
function ensureKeeperOnNewTerminals() {
  if (!process.env.CODESPACES && process.env.ABM_KEEP_MYSQL_BASHRC !== '1') return;
  const rc = path.join(os.homedir(), '.bashrc'); const mark = '# ABM Agent: keep MySQL running';
  try { if (existsSync(rc) && readFileSync(rc, 'utf8').includes(mark)) return; } catch { return; }
  try { appendFileSync(rc, `\n${mark}\n[ -f "${keeper}" ] && (node "${keeper}" >/dev/null 2>&1 &)\n`); log('MySQL keeper will also start in every new terminal (added to ~/.bashrc).'); } catch {}
}
keepMysql();
ensureKeeperOnNewTerminals();
start();
if (AUTO) setInterval(() => {
  if (restarting || !update({ quiet: true })) return;
  if (launcherChanged) return relaunch();
  log('Restarting with the new version...'); restart();
}, Number(process.env.ABM_UPDATE_EVERY_SECONDS || 60) * 1000);

/** The launcher itself changed: stop the app and run the new launcher in this same terminal. */
function relaunch() {
  log('The launcher changed. Starting the new launcher...');
  restarting = true;
  const go = () => {
    const next = spawn(process.execPath, process.argv.slice(1), { stdio: 'inherit', env: process.env });
    for (const sig of ['SIGINT', 'SIGTERM']) { process.removeAllListeners(sig); process.on(sig, () => { try { next.kill(sig); } catch {} }); }
    next.on('exit', (code) => process.exit(code ?? 0));
  };
  child.once('exit', go); child.kill('SIGTERM'); setTimeout(() => { try { child.kill('SIGKILL'); } catch {} }, 5000);
}
