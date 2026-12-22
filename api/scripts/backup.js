#!/usr/bin/env node
/**
 * Daily database backup (PLAN N-06): pg_dump in the custom format into BACKUP_DIR (default ./backups), the last
 * BACKUP_KEEP (default 14) kept. Run it from cron / Task Scheduler once a day.
 *   node scripts/backup.js              make one, prune old ones
 *   node scripts/backup.js --verify     read the newest one back (pg_restore --list): the file is whole and has
 *                                        every table's data. The full restore drill (quarterly) is in the comment
 *                                        at the bottom.
 * PG_BIN may point at PostgreSQL's bin folder when pg_dump is not on PATH (Windows: C:\Program Files\PostgreSQL\18\bin).
 * Picture files (FILES_DIR) are copied separately (rsync / robocopy): they are not in the database.
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { env } = require('../config/env');

const API_ROOT = path.resolve(__dirname, '..');
const DIR = path.resolve(API_ROOT, process.env.BACKUP_DIR || './backups');
const KEEP = Number(process.env.BACKUP_KEEP || 14);
const bin = (name) => {
  const base = process.env.PG_BIN || (process.platform === 'win32' && fs.existsSync('C:/Program Files/PostgreSQL/18/bin') ? 'C:/Program Files/PostgreSQL/18/bin' : '');
  return base ? path.join(base, name) : name;
};

/** pg tools take the password from PGPASSWORD, never from the command line (it would show in process lists). */
const connection = () => {
  const url = new URL(env().databaseUrl);
  return {
    args: ['-h', url.hostname, '-p', url.port || '5432', '-U', decodeURIComponent(url.username), '-d', url.pathname.slice(1)],
    env: { ...process.env, PGPASSWORD: decodeURIComponent(url.password) },
  };
};

const stamp = () => new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 13);

const backup = () => {
  fs.mkdirSync(DIR, { recursive: true });
  const file = path.join(DIR, `solie-${stamp()}.dump`);
  const c = connection();
  const started = Date.now();
  execFileSync(bin('pg_dump'), [...c.args, '-Fc', '-Z', '6', '-f', file], { env: c.env, stdio: ['ignore', 'inherit', 'inherit'] });
  const size = fs.statSync(file).size;
  console.log(`backup ${path.basename(file)} · ${(size / 1048576).toFixed(1)} MB · ${((Date.now() - started) / 1000).toFixed(1)} s`);
  const old = fs.readdirSync(DIR).filter((f) => /^solie-.*\.dump$/.test(f)).sort().reverse().slice(KEEP);
  for (const f of old) fs.rmSync(path.join(DIR, f));
  if (old.length) console.log(`removed ${old.length} older backup(s)`);
};

const verify = () => {
  const files = fs.existsSync(DIR) ? fs.readdirSync(DIR).filter((f) => /^solie-.*\.dump$/.test(f)).sort() : [];
  if (!files.length) throw new Error(`no backups in ${DIR}`);
  const file = path.join(DIR, files[files.length - 1]);
  const toc = execFileSync(bin('pg_restore'), ['--list', file], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const data = new Set([...toc.matchAll(/TABLE DATA public (\w+)/g)].map((m) => m[1]));
  const must = ['users', 'listings', 'listing_images', 'offers', 'conversations', 'messages', 'reports', 'audit_logs', 'schema_migrations'];
  const missing = must.filter((t) => !data.has(t));
  console.log(`${path.basename(file)}: ${data.size} tables with data${missing.length ? `, MISSING: ${missing.join(', ')}` : ''}`);
  if (missing.length) process.exitCode = 1;
};

try {
  if (process.argv.includes('--verify')) verify(); else backup();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}

/*
 * The restore drill (PLAN N-06, once a quarter), on a spare database, as the postgres user:
 *   createdb -O solie_app solie_restore
 *   psql -d solie_restore -c "CREATE EXTENSION postgis; CREATE EXTENSION pg_trgm;"
 *   pg_restore -d solie_restore --no-owner --role=solie_app <newest .dump>
 *   DATABASE_URL=postgres://solie_app:…@localhost:5432/solie_restore npm run migrate:status   → nothing pending
 *   compare: SELECT count(*) FROM users / listings / messages  with the live database, then dropdb solie_restore
 */
