/** The seeds in order (regions before anything that points at them). */
const SEEDS = [
  ['regions', require('./regions').seed],
  ['categories', require('./categories').seed],
  ['synonyms', require('./synonyms').seed],
];

/** Runs every seed, each in its own transaction on one client. */
const runSeeds = async (pool, { only, log = () => {} } = {}) => {
  const counts = {};
  const client = await pool.connect();
  try {
    for (const [name, seed] of SEEDS) {
      if (only && !only.includes(name)) continue;
      log(`seeding ${name}`);
      await client.query('BEGIN');
      try {
        Object.assign(counts, await seed(client));
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        error.message = `${name}: ${error.message}`;
        throw error;
      }
    }
  } finally {
    client.release();
  }
  return counts;
};

module.exports = { runSeeds, SEEDS };
