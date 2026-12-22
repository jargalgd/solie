#!/usr/bin/env node
/**
 * npm run migrate              apply every pending migration, in order
 * npm run migrate:status       show applied / pending / changed, change nothing
 * npm run migrate -- --dry-run list what would be applied
 * Exit code 1 on any problem, so a deploy stops there.
 */
const { getPool, closePool } = require('../config/db');
const { migrationStatus, runMigrations } = require('../core/migrations');

const args = new Set(process.argv.slice(2));

const run = async () => {
  const client = await getPool().connect();
  try {
    if (args.has('--status')) {
      const { rows, missing } = await migrationStatus(client);
      for (const m of rows) console.log(`${m.state.padEnd(8)} ${m.file}`);
      for (const version of missing) console.log(`missing  ${version}`);
      return;
    }
    const dryRun = args.has('--dry-run');
    const result = await runMigrations(client, { dryRun, log: (line) => console.log(line) });
    if (dryRun) console.log(result.pending.length ? `${result.pending.length} pending` : 'nothing to apply');
    else console.log(result.applied.length ? `applied: ${result.applied.join(', ')}` : 'nothing to apply');
  } catch (error) {
    console.error(`migrate failed: ${error.message}`);
    process.exitCode = 1;
  } finally {
    client.release();
    await closePool();
  }
};

run();
