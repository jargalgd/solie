#!/usr/bin/env node
/**
 * npm run devdb — a stand-in PostgreSQL for local work until the real one is installed (PLAN §11): PGlite with
 * PostGIS and pg_trgm, kept in api/.pgdata, served on 127.0.0.1:54329. Point DATABASE_URL at
 *   postgres://postgres:postgres@127.0.0.1:54329/postgres
 * It is one session at a time (set DB_POOL_MAX=1) and not for production or load tests.
 */
const path = require('path');

const PORT = Number(process.env.DEVDB_PORT || 54329);
const DATA_DIR = path.join(__dirname, '..', '.pgdata');

(async () => {
  const { PGlite } = await import('@electric-sql/pglite');
  const { pg_trgm } = await import('@electric-sql/pglite/contrib/pg_trgm');
  const { postgis } = await import('@electric-sql/pglite-postgis');
  const { PGLiteSocketServer } = await import('@electric-sql/pglite-socket');

  const db = await PGlite.create({ dataDir: DATA_DIR, extensions: { postgis, pg_trgm } });
  const server = new PGLiteSocketServer({ db, port: PORT, host: '127.0.0.1' });
  await server.start();
  console.log(`devdb: postgres://postgres:postgres@127.0.0.1:${PORT}/postgres  (data in ${DATA_DIR})`);

  const stop = async () => {
    await server.stop();
    await db.close();
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
})().catch((error) => {
  console.error(`devdb failed: ${error.message}`);
  process.exit(1);
});
