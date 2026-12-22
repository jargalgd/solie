/**
 * Per-process rate limits (express-rate-limit) for endpoints that can be abused. The code requests (POST /auth/otp)
 * are also counted in the database (modules/auth/otp.js), which holds across processes and restarts.
 * req.ip is the client only because app.js trusts the nginx in front (TRUST_PROXY). RATE_LIMIT_DISABLED=true
 * switches these off (load tests). Adapted from Webmix middleware/rateLimit.js.
 */
const { rateLimit } = require('express-rate-limit');
const { env } = require('../config/env');

const MINUTE = 60 * 1000;

const limiter = ({ windowMs, limit, key, skipSuccessfulRequests = false, message }) => rateLimit({
  windowMs,
  limit,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skipSuccessfulRequests,
  skip: () => env().rateLimitDisabled,
  ...(key ? { keyGenerator: key } : {}),
  handler: (_req, res, _next, options) => res.status(options.statusCode).json({
    error: { code: 'RATE_LIMITED', message: message || 'Хэт олон хүсэлт ирлээ. Түр хүлээгээд дахин оролдоно уу', fields: {} },
  }),
});

/** Code checks: every code allows 5 tries anyway; this caps guessing across many codes from one address. */
const verifyLimiter = limiter({ windowMs: 15 * MINUTE, limit: 30, skipSuccessfulRequests: true });

const refreshLimiter = limiter({ windowMs: 15 * MINUTE, limit: 120 });

/** Writes of a signed-in person (profile, delete …). */
const userWriteLimiter = limiter({ windowMs: 15 * MINUTE, limit: 60, key: (req) => `user:${req.user?.id}` });

/** Picture uploads: one listing has at most 10; this allows a few listings in a row. */
const uploadLimiter = limiter({ windowMs: 15 * MINUTE, limit: 60, key: (req) => `upload:${req.user?.id}` });

/** Listing, want and favourite writes. */
const listingWriteLimiter = limiter({ windowMs: 15 * MINUTE, limit: 120, key: (req) => `listing:${req.user?.id}` });

/** Public lists and searches from one address. */
const searchLimiter = limiter({ windowMs: MINUTE, limit: 120 });

/** Offer steps (PLAN §4.3). */
const offerLimiter = limiter({ windowMs: 15 * MINUTE, limit: 60, key: (req) => `offer:${req.user?.id}` });

/** Chat messages and tickets: a person typing fast, not a script. */
const chatLimiter = limiter({ windowMs: MINUTE, limit: 60, key: (req) => `chat:${req.user?.id}` });

/** Reports: a person flagging what they see, not a campaign. */
const reportLimiter = limiter({ windowMs: 15 * MINUTE, limit: 20, key: (req) => `report:${req.user?.id}` });

/** Staff second-step codes: six digits must not be guessable (counted even when right). */
const staffCodeLimiter = limiter({
  windowMs: 15 * MINUTE, limit: 5, key: (req) => `2fa:${req.user?.id}`, message: 'Хэт олон оролдлого. 15 минутын дараа дахин оролдоно уу',
});

module.exports = {
  reportLimiter, staffCodeLimiter, limiter, verifyLimiter, refreshLimiter, userWriteLimiter, uploadLimiter, listingWriteLimiter, searchLimiter, offerLimiter, chatLimiter,
};
