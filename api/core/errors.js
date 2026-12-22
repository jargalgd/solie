/**
 * One error shape (PLAN §8.1). Throw an AppError anywhere under a route; the error handler answers
 *   { "error": { "code": "LISTING_NOT_AVAILABLE", "message": "…", "fields": {} } }
 * `code` is stable (the app switches on it), `message` is what a person reads (Mongolian), `fields` names the
 * inputs that are wrong. Copied from Webmix core/errors.js and reshaped for Solie.
 */
class AppError extends Error {
  /**
   * @param {number} status HTTP status
   * @param {string} code stable machine code
   * @param {string} message for the person (Mongolian)
   * @param {object} [extra] { fields, details } — never secrets
   */
  constructor(status, code, message, extra = {}) {
    super(message);
    this.name = 'AppError';
    this.status = Number(status) || 500;
    this.code = String(code || 'ERROR');
    this.fields = extra.fields || {};
    this.details = extra.details || null;
  }

  toBody() {
    const error = { code: this.code, message: this.message, fields: this.fields };
    if (this.details) error.details = this.details;
    return { error };
  }
}

const badRequest = (message, code = 'BAD_REQUEST', extra) => new AppError(400, code, message, extra);
const unauthorized = (message = 'Нэвтэрнэ үү', code = 'UNAUTHORIZED') => new AppError(401, code, message);
const forbidden = (message = 'Энэ үйлдлийг хийх эрх алга', code = 'FORBIDDEN') => new AppError(403, code, message);
const notFound = (message = 'Олдсонгүй', code = 'NOT_FOUND') => new AppError(404, code, message);
const conflict = (message, code = 'CONFLICT', extra) => new AppError(409, code, message, extra);
const unprocessable = (message, code = 'UNPROCESSABLE', extra) => new AppError(422, code, message, extra);
const tooMany = (message = 'Хэт олон хүсэлт ирлээ. Түр хүлээгээд дахин оролдоно уу', code = 'RATE_LIMITED') => new AppError(429, code, message);
const unavailable = (message, code = 'UNAVAILABLE') => new AppError(503, code, message);

const isAppError = (error) => error instanceof AppError;

module.exports = {
  AppError, badRequest, unauthorized, forbidden, notFound, conflict, unprocessable, tooMany, unavailable, isAppError,
};
