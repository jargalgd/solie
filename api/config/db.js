/**
 * The one pg pool of the process. Created on first use so tests can set DATABASE_URL before it exists.
 * BIGINT (int8) comes back as a string: ids stay exact; money is turned into a number where it is answered.
 */
const { Pool } = require('pg');
const { env } = require('./env');

let pool = null;

const getPool = () => {
  if (pool) return pool;
  const config = env();
  pool = new Pool({
    connectionString: config.databaseUrl,
    max: config.dbPoolMax,
    connectionTimeoutMillis: 15000,
    idleTimeoutMillis: 30000,
  });
  pool.on('error', (error) => {
    console.error('postgres pool error:', error.code || error.message);
  });
  return pool;
};

const closePool = async () => {
  if (!pool) return;
  const current = pool;
  pool = null;
  await current.end();
};

module.exports = { getPool, closePool };
