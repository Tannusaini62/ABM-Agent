#!/usr/bin/env node
// Copies the whole ABM Agent database from the local MySQL (Codespace) to TiDB Cloud (or any MySQL),
// table by table, then checks that every table has the same number of rows on both sides.
//
// Run it from the repository root, in the Codespace where the local MySQL runs:
//
//   TIDB_URL='mysql://USER:PASSWORD@HOST:4000/abm_agent' node scripts/migrate-to-tidb.mjs --check
//   TIDB_URL='mysql://USER:PASSWORD@HOST:4000/abm_agent' node scripts/migrate-to-tidb.mjs
//
//   --check     only compare and report (nothing is written)
//   --replace   drop tables that already have rows in TiDB and copy them again
//
// The source is read from app/.env (MYSQL_HOST/PORT/USER/PASSWORD/DATABASE or MYSQL_URL), or from
// SOURCE_MYSQL_URL if you set it. The local data is only read, never changed.
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import url from 'url';
import crypto from 'crypto';

const root = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '..');
const require = createRequire(path.join(root, 'app', 'package.json'));
const mysql = require('mysql2/promise');
const dotenv = require('dotenv');

for (const f of [path.join(root, 'app', '.env'), '/workspaces/.mfilterit-config/.env']) if (fs.existsSync(f)) dotenv.config({ path: f });

const args = new Set(process.argv.slice(2));
const CHECK = args.has('--check'), REPLACE = args.has('--replace');
// Keep JSON columns as text so they are written back exactly as stored.
const typeCast = (field, next) => (field.type === 'JSON' ? field.string('utf8') : next());
const MAX_ROW = 6 * 1024 * 1024; // TiDB's default limit for one row (txn-entry-size-limit)
const BATCH_BYTES = 1.5 * 1024 * 1024;

const die = (m) => { console.error(`\n✗ ${m}\n`); process.exit(1); };
const target = process.env.TIDB_URL || die('Set TIDB_URL first, for example:\n  TIDB_URL=\'mysql://xxxx.root:PASSWORD@gateway01.ap-southeast-1.prod.aws.tidbcloud.com:4000/abm_agent\' node scripts/migrate-to-tidb.mjs');
const tUrl = new URL(target);
const tDb = decodeURIComponent(tUrl.pathname.replace(/^\//, '')) || 'abm_agent';

const srcOpts = process.env.SOURCE_MYSQL_URL ? { uri: process.env.SOURCE_MYSQL_URL } : (process.env.MYSQL_URL || process.env.DATABASE_URL)
  ? { uri: process.env.MYSQL_URL || process.env.DATABASE_URL }
  : { host: process.env.MYSQL_HOST || '127.0.0.1', port: Number(process.env.MYSQL_PORT || 3306), user: process.env.MYSQL_USER, password: process.env.MYSQL_PASSWORD, database: process.env.MYSQL_DATABASE };
const local = /^(127\.0\.0\.1|localhost|::1)$/.test(srcOpts.host || new URL(srcOpts.uri).hostname);
const src = await mysql.createConnection({ ...srcOpts, charset: 'utf8mb4', dateStrings: true, supportBigNumbers: true, bigNumberStrings: true, typeCast, allowPublicKeyRetrieval: local, multipleStatements: false })
  .catch(e => die(`Could not connect to the local MySQL: ${e.message}\nIs it running? Try: node scripts/keep-mysql.mjs`));
const [[{ db: srcDb }]] = await src.query('SELECT DATABASE() AS db');

const tls = process.env.TIDB_SSL === 'false' ? undefined : { rejectUnauthorized: true, minVersion: 'TLSv1.2' };
const tOpts = { host: tUrl.hostname, port: Number(tUrl.port || 4000), user: decodeURIComponent(tUrl.username), password: decodeURIComponent(tUrl.password), ssl: tls, charset: 'utf8mb4', dateStrings: true, supportBigNumbers: true, bigNumberStrings: true };
const boot = await mysql.createConnection(tOpts).catch(e => die(`Could not connect to TiDB: ${e.message}\nCheck the host, user, password and that "Public endpoint" is on in TiDB Cloud.`));
const [[{ v }]] = await boot.query('SELECT VERSION() AS v');
if (!CHECK) await boot.query(`CREATE DATABASE IF NOT EXISTS \`${tDb}\` DEFAULT CHARACTER SET utf8mb4`);
await boot.end();
const dst = CHECK ? await mysql.createConnection({ ...tOpts, database: tDb }).catch(() => null) : await mysql.createConnection({ ...tOpts, database: tDb });
console.log(`From: local MySQL database "${srcDb}"\nTo:   ${tUrl.hostname} database "${tDb}" (${v})\n`);
if (dst) await dst.query('SET FOREIGN_KEY_CHECKS = 0');

const [tables] = await src.query(`SELECT TABLE_NAME AS t FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE' ORDER BY TABLE_NAME`);
if (!tables.length) die(`The local database "${srcDb}" has no tables.`);
const report = [];
let problems = 0;

for (const { t } of tables) {
  const q = (n) => `\`${n.replace(/`/g, '``')}\``;
  const [cols] = await src.query(`SELECT COLUMN_NAME AS c, EXTRA AS e FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? ORDER BY ORDINAL_POSITION`, [t]);
  const copyCols = cols.filter(c => !/(VIRTUAL|STORED) GENERATED/i.test(c.e)).map(c => c.c);
  const [[{ n: srcRows }]] = await src.query(`SELECT COUNT(*) AS n FROM ${q(t)}`);
  const lenExpr = copyCols.map(c => `COALESCE(LENGTH(${q(c)}),0)`).join('+');
  const [[{ big }]] = await src.query(`SELECT COALESCE(MAX(${lenExpr}),0) AS big FROM ${q(t)}`);
  let dstRows = null;
  if (dst) { try { const [[{ n }]] = await dst.query(`SELECT COUNT(*) AS n FROM ${q(t)}`); dstRows = Number(n); } catch { dstRows = null; } }
  const row = { table: t, local: Number(srcRows), tidb: dstRows, biggest_row_kb: Math.round(Number(big) / 1024) };
  if (Number(big) > MAX_ROW) { row.note = 'a row is bigger than 6 MB: TiDB will refuse it'; problems++; }

  if (CHECK) { report.push(row); continue; }
  if (dstRows && !REPLACE) { row.note = 'already has rows in TiDB, skipped (use --replace to copy again)'; report.push(row); problems++; continue; }

  // Create the table with the same definition (generated columns, keys and collations included).
  const [[sc]] = await src.query(`SHOW CREATE TABLE ${q(t)}`);
  // TiDB does not allow NULLIF in a generated column; CASE gives the same result on both.
  const ddl = sc['Create Table'].replace(/ AUTO_INCREMENT=\d+/, '')
    .replace(/nullif\((json_unquote\(json_extract\(`data`,(?:_\w+)?'\$\.(\w+)'\)\)),(?:_\w+)?'null'\)/gi,
      (_m, _x, k) => `(case when json_unquote(json_extract(\`data\`,'$.${k}')) = 'null' then null else json_unquote(json_extract(\`data\`,'$.${k}')) end)`);
  if (dstRows !== null) await dst.query(`DROP TABLE ${q(t)}`);
  await dst.query(ddl);

  // Copy rows in batches, ordered by primary key when there is one.
  const [pk] = await src.query(`SELECT COLUMN_NAME AS c FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND CONSTRAINT_NAME = 'PRIMARY' ORDER BY ORDINAL_POSITION`, [t]);
  const order = pk.length ? ` ORDER BY ${pk.map(p => q(p.c)).join(', ')}` : '';
  const colList = copyCols.map(q).join(', ');
  const insertHead = `INSERT INTO ${q(t)} (${colList}) VALUES `;
  let copied = 0, offset = 0;
  const PAGE = 500;
  for (;;) {
    const [rows] = await src.query({ sql: `SELECT ${colList} FROM ${q(t)}${order} LIMIT ? OFFSET ?`, rowsAsArray: true }, [PAGE, offset]);
    if (!rows.length) break;
    offset += rows.length;
    let batch = [], bytes = 0;
    const flush = async () => { if (!batch.length) return; await dst.query(insertHead + batch.map(() => `(${copyCols.map(() => '?').join(',')})`).join(','), batch.flat()); copied += batch.length; batch = []; bytes = 0; };
    for (const r of rows) {
      const size = r.reduce((s, x) => s + (x == null ? 0 : Buffer.isBuffer(x) ? x.length : String(x).length), 0);
      if (bytes + size > BATCH_BYTES) await flush();
      batch.push(r); bytes += size;
    }
    await flush();
    process.stdout.write(`\r  ${t}: ${copied}/${srcRows}   `);
  }
  process.stdout.write('\n');
  const [[{ n: after }]] = await dst.query(`SELECT COUNT(*) AS n FROM ${q(t)}`);
  row.tidb = Number(after);
  if (row.tidb !== row.local) { row.note = 'ROW COUNT DIFFERS'; problems++; }
  else {
    // Read every row back from both sides and compare fingerprints, so the copy is byte-for-byte the same.
    const fp = async (conn) => { const h = crypto.createHash('sha256'); for (let o = 0; ; o += PAGE) {
      const [rs] = await conn.query({ sql: `SELECT ${colList} FROM ${q(t)}${order} LIMIT ? OFFSET ?`, rowsAsArray: true }, [PAGE, o]);
      if (!rs.length) break; for (const r of rs) h.update(JSON.stringify(r.map(x => Buffer.isBuffer(x) ? x.toString('base64') : x == null ? null : String(x)))); } return h.digest('hex'); };
    row.same_content = (await fp(src)) === (await fp(dst)) ? 'yes' : 'NO';
    if (row.same_content !== 'yes') { row.note = 'CONTENT DIFFERS'; problems++; }
  }
  report.push(row);
}

console.table(report);
await src.end(); if (dst) await dst.end();
if (CHECK) console.log(problems ? `\n${problems} table(s) need attention (see "note").` : '\nCheck OK: every table can be copied. Run again without --check to copy.');
else if (problems) die(`${problems} table(s) need attention (see "note" above).`);
else console.log(`\n✓ Done. All ${report.length} tables copied and every row matches (counts and content).`);
