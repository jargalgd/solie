/**
 * Transactions. fn(client) runs inside BEGIN / COMMIT on one pooled client, ROLLBACK on any error.
 * Inside fn use only `client`, never the pool: a second connection would not see the uncommitted rows (and in
 * tests the pool has a single connection, so it would wait forever).
 */
const { getPool } = require('../config/db');

const withTransaction = async (fn) => {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
};

/** A plain query on the pool (outside any transaction). */
const query = (text, params) => getPool().query(text, params);

module.exports = { withTransaction, query };
