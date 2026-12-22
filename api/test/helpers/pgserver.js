/**
 * Test database: an in-memory PostgreSQL (PGlite, with PostGIS and pg_trgm) served over the wire protocol, so the
 * API talks to it through the ordinary `pg` driver exactly as it talks to a real server. No install, no Docker.
 *
 * PGlite is a single session: the pool must hold one connection (DB_POOL_MAX=1), and code must never use the pool
 * while it holds a transaction client. pool.query() drops its connection after a query error, and the socket server
 * then resets the next connection: a test that expects SQL errors uses one pool.connect() client throughout.
 * Real concurrency tests (phase 3) need a real PostgreSQL: set TEST_DATABASE_URL to use one instead.
 */
const startPgServer = async () => {
  if (process.env.TEST_DATABASE_URL) {
    return { url: process.env.TEST_DATABASE_URL, stop: async () => {} };
  }
  const { PGlite } = await import('@electric-sql/pglite');
  const { pg_trgm } = await import('@electric-sql/pglite/contrib/pg_trgm');
  const { postgis } = await import('@electric-sql/pglite-postgis');
  const { PGLiteSocketServer } = await import('@electric-sql/pglite-socket');

  const db = await PGlite.create({ extensions: { postgis, pg_trgm } });
  const server = new PGLiteSocketServer({ db, port: 0, host: '127.0.0.1' });
  await server.start();
  const { port } = server.server?.address?.() || {};
  const actualPort = port || server.port;
  return {
    url: `postgres://postgres:postgres@127.0.0.1:${actualPort}/postgres`,
    stop: async () => {
      await server.stop();
      await db.close();
    },
  };
};

module.exports = { startPgServer };
