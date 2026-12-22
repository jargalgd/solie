#!/usr/bin/env node
/**
 * npm run seed — reference data (PLAN §7.5): regions, categories, synonyms. Each seed runs in its own transaction
 * and is safe to run again (upserts). Exit code 1 on failure.
 */
const { getPool, closePool } = require('../config/db');
const { runSeeds } = require('../seeds');

const run = async () => {
  try {
    const counts = await runSeeds(getPool(), { log: (line) => console.log(line) });
    console.log(`seeded: ${JSON.stringify(counts)}`);
  } catch (error) {
    console.error(`seed failed: ${error.message}`);
    process.exitCode = 1;
  } finally {
    await closePool();
  }
};

run();
