// `npm run update` from the repository root: gets the latest main from GitHub safely.
// Your own local edits (if any) are put aside with `git stash` first, never deleted.
import { execSync } from 'node:child_process';
const run = (cmd) => { console.log(`> ${cmd}`); execSync(cmd, { stdio: 'inherit' }); };
const out = (cmd) => { try { return execSync(cmd, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return ''; } };

if (out('git status --porcelain')) {
  run(`git stash push -u -m "local changes before update ${new Date().toISOString()}"`);
  console.log('Your local changes were saved with git stash (see them with: git stash list).');
}
run('git fetch origin main');
run('git checkout main');
run('git pull --ff-only origin main');
run('npm install');
console.log(`\nUpdated to ${out('git rev-parse --short HEAD')}. Now run:  npm run dev`);
