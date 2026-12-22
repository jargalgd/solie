/**
 * Starts the HTTP server and the WebSocket beside it (PLAN §6.5). The environment is checked first: a missing value stops
 * the process with a clear message.
 */
const http = require('http');
const { env } = require('./config/env');
const { closePool } = require('./config/db');
const logger = require('./core/logger');

let config;
try {
  config = env();
} catch (error) {
  console.error(error.message);
  process.exit(1);
}

const { createApp } = require('./app');

const { attachRealtime } = require('./modules/chat/realtime');

const server = http.createServer(createApp());
const realtime = attachRealtime(server);
server.listen(config.apiPort, () => logger.info(`solie-api listening on :${config.apiPort}`));

// local work only: the jobs run in this process (the devdb takes one connection at a time)
const inlineWorker = config.inlineWorker ? require('./core/workerLoop').startWorkerLoop() : null;
if (inlineWorker) logger.info('inline worker started (INLINE_WORKER=true)');

const shutdown = (signal) => {
  logger.info(`${signal}: closing`);
  realtime.close();
  server.close(async () => {
    if (inlineWorker) await inlineWorker.stop().catch(() => {});
    await closePool().catch(() => {});
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
};
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
