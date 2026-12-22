/**
 * The last middleware: every error becomes { error: { code, message, fields } } (PLAN §8.1).
 * Express 5 passes rejected async handlers here by itself. Internal messages never reach the client.
 */
const { isAppError } = require('../core/errors');
const logger = require('../core/logger');

const send = (res, status, code, message, fields = {}) => res.status(status).json({ error: { code, message, fields } });

const notFoundHandler = (_req, res) => send(res, 404, 'ROUTE_NOT_FOUND', 'Ийм хаяг алга');

// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, _next) => {
  if (res.headersSent) return undefined;
  if (isAppError(err)) {
    if (err.status >= 500) logger.error('app error', { code: err.code, path: req.path, error: err });
    return res.status(err.status).json(err.toBody());
  }
  if (err?.type === 'entity.too.large') return send(res, 413, 'BODY_TOO_LARGE', 'Хүсэлт хэт том байна');
  if (err?.type === 'entity.parse.failed') return send(res, 400, 'INVALID_JSON', 'Хүсэлтийн JSON буруу байна');
  logger.error('unhandled error', { method: req.method, path: req.path, error: err });
  return send(res, 500, 'INTERNAL', 'Алдаа гарлаа. Дахин оролдоно уу');
};

module.exports = { errorHandler, notFoundHandler };
