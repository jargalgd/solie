/**
 * The worker's loop: one pass every POLL_MS, at once again when a pass found work. Used by worker.js (its own
 * process, as in production) and by index.js when INLINE_WORKER=true (local work on the one-connection devdb).
 */
const { getPool } = require('../config/db');
const logger = require('./logger');
const { runOnce } = require('./worker');
const handlers = require('../jobs');

const POLL_MS = 2000;

const startWorkerLoop = () => {
  let stopping = false;
  const done = (async () => {
    while (!stopping) {
      let claimed = 0;
      try {
        const result = await runOnce(getPool(), { handlers, log: (line) => logger.warn(line) });
        claimed = result.claimed;
        if (claimed) logger.info('jobs', result);
      } catch (error) {
        logger.error('worker pass failed', { error });
      }
      if (!claimed && !stopping) await new Promise((resolve) => { setTimeout(resolve, POLL_MS); });
    }
  })();
  return { stop: async () => { stopping = true; await done; } };
};

module.exports = { startWorkerLoop, POLL_MS };
