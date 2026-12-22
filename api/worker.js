/**
 * The worker process (PLAN §3): runs queued jobs, takes no HTTP. Several may run: SKIP LOCKED keeps them apart.
 */
const { env } = require('./config/env');
const { closePool } = require('./config/db');
const logger = require('./core/logger');

try {
  env();
} catch (error) {
  console.error(error.message);
  process.exit(1);
}

const { startWorkerLoop } = require('./core/workerLoop');

const loop = startWorkerLoop();
logger.info('solie-worker started');

const stop = async () => {
  await loop.stop();
  await closePool().catch(() => {});
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
