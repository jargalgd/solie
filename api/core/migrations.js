/**
 * Versioned schema migrations (PLAN §7.5): migrations/NNNN_name.sql, run in order, each in its own transaction,
 * recorded in schema_migrations (version, checksum). An applied file whose checksum changed stops the run: a
 * migration is never edited after it ran, a new one is added. Copied from Webmix components/migrations.js.
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const MIGRATIONS_DIR = path.join(__dirname, '..', 'migrations');
const FILE_NAME = /^(\d{4})_[a-z0-9_]+\.sql$/;
const LOCK_KEY = 5017001;   // one runner at a time per database

/** SHA-256 with CRLF folded to LF, so a Windows and a Linux checkout agree. */
const checksumOf = (sql) => crypto.createHash('sha256').update(sql.replace(/\r\n/g, '\n')).digest('hex');

const readMigrations = (dir = MIGRATIONS_DIR) => {
  if (!fs.existsSync(dir)) return [];
  const files = fs.readdirSync(dir).filter((name) => FILE_NAME.test(name)).sort();
  const seen = new Map();
  return files.map((name) => {
    const number = name.slice(0, 4);
    if (seen.has(number)) throw new Error(`Migration ${number} exists twice: ${seen.get(number)} and ${name}`);
    seen.set(number, name);
    const sql = fs.readFileSync(path.join(dir, name), 'utf8');
    return { version: name.replace(/\.sql$/, ''), file: name, sql, checksum: checksumOf(sql) };
  });
};

const ensureTable = (client) => client.query(`
  CREATE TABLE IF NOT EXISTS schema_migrations (
    version     TEXT PRIMARY KEY,
    checksum    TEXT NOT NULL,
    applied_at  TIMESTAMPTZ NOT NULL DEFAULT now()
  )`);

const readApplied = async (client) => {
  const result = await client.query('SELECT version, checksum, applied_at FROM schema_migrations ORDER BY version');
  return new Map(result.rows.map((row) => [row.version, row]));
};

/** Each file's state: applied | pending | changed; `missing` = recorded versions with no file. */
const migrationStatus = async (client, { dir } = {}) => {
  await ensureTable(client);
  const applied = await readApplied(client);
  const files = readMigrations(dir);
  const rows = files.map((m) => {
    const row = applied.get(m.version);
    if (!row) return { ...m, state: 'pending' };
    return { ...m, state: row.checksum === m.checksum ? 'applied' : 'changed', appliedAt: row.applied_at };
  });
  const known = new Set(files.map((m) => m.version));
  const missing = [...applied.keys()].filter((version) => !known.has(version));
  return { rows, missing };
};

const runMigrations = async (client, { dir, dryRun = false, log = () => {} } = {}) => {
  const status = await migrationStatus(client, { dir });
  const changed = status.rows.filter((m) => m.state === 'changed');
  if (changed.length) {
    throw new Error(`Applied migration changed on disk (never edit one that ran; add a new file): ${changed.map((m) => m.file).join(', ')}`);
  }
  if (status.missing.length) throw new Error(`Recorded in schema_migrations but no file: ${status.missing.join(', ')}`);
  const pending = status.rows.filter((m) => m.state === 'pending');
  if (dryRun) {
    pending.forEach((m) => log(`would apply ${m.file}`));
    return { applied: [], pending: pending.map((m) => m.version) };
  }
  await client.query('SELECT pg_advisory_lock($1)', [LOCK_KEY]);
  const applied = [];
  try {
    const fresh = await readApplied(client);
    for (const m of pending) {
      if (fresh.has(m.version)) continue;
      log(`applying ${m.file}`);
      await client.query('BEGIN');
      try {
        await client.query(m.sql);
        await client.query('INSERT INTO schema_migrations (version, checksum) VALUES ($1, $2)', [m.version, m.checksum]);
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        error.message = `${m.file}: ${error.message}`;
        throw error;
      }
      applied.push(m.version);
    }
  } finally {
    await client.query('SELECT pg_advisory_unlock($1)', [LOCK_KEY]).catch(() => {});
  }
  return { applied, pending: pending.map((m) => m.version).filter((v) => !applied.includes(v)) };
};

module.exports = { MIGRATIONS_DIR, checksumOf, readMigrations, migrationStatus, runMigrations };
