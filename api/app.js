/**
 * The Express app (no listening here, so tests can start it on any port). Every route lives under /api/v1.
 */
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const { env } = require('./config/env');
const logger = require('./core/logger');
const { clientVersion } = require('./middleware/clientVersion');
const { errorHandler, notFoundHandler } = require('./middleware/errorHandler');

const createApp = () => {
  const config = env();
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy);
  app.set('query parser', 'simple');

  app.use(helmet({ contentSecurityPolicy: false, crossOriginResourcePolicy: { policy: 'same-site' } }));
  // only the site itself, with credentials (the refresh cookie); the app does not need CORS
  app.use(cors({ origin: config.appOrigin, credentials: true, maxAge: 600 }));
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  // access log: method, path without the query (no coordinates or search text), status, time
  app.use((req, res, next) => {
    const started = process.hrtime.bigint();
    res.on('finish', () => {
      const ms = Number(process.hrtime.bigint() - started) / 1e6;
      logger.info('http', { method: req.method, path: req.path, status: res.statusCode, ms: Math.round(ms) });
    });
    next();
  });

  const v1 = express.Router();
  v1.use(clientVersion);
  v1.use('/', require('./modules/system/routes'));
  v1.use('/auth', require('./modules/auth/routes'));
  v1.use('/', require('./modules/users/routes'));
  v1.use('/', require('./modules/regions/routes'));
  v1.use('/', require('./modules/places/routes'));
  v1.use('/', require('./modules/images/routes'));
  v1.use('/', require('./modules/listings/routes'));
  v1.use('/', require('./modules/wants/routes'));
  v1.use('/', require('./modules/notifications/routes'));
  v1.use('/', require('./modules/offers/routes'));
  v1.use('/', require('./modules/chat/routes'));
  v1.use('/', require('./modules/safety/routes'));
  v1.use('/', require('./modules/reviews/routes'));
  v1.use('/', require('./modules/admin/twofa'));
  v1.use('/', require('./modules/admin/routes'));

  app.use('/api/v1', v1);
  // listing pictures: nginx serves /files in production (PLAN §3); here the API does, for local work and tests
  if (!config.isProduction) {
    app.use('/files', express.static(path.join(config.filesDir, 'public'), { maxAge: '7d', immutable: true, index: false }));
  }
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
};

module.exports = { createApp };
