/**
 * The web's refresh token (PLAN §6.1): an httpOnly, Secure, SameSite=Strict cookie scoped to the auth routes, set
 * by Express itself. The access token never goes in a cookie. A request that uses the cookie must come from the
 * site's own origin (PLAN §10) — SameSite already stops other sites; the Origin check is the second lock.
 */
const { env } = require('../../config/env');
const { forbidden } = require('../../core/errors');
const { REFRESH_TTL_DAYS } = require('./tokens');

const COOKIE = 'solie_rt';
const PATH = '/api/v1/auth';

const cookieOptions = () => ({
  httpOnly: true,
  secure: env().cookieSecure,
  sameSite: 'strict',
  path: PATH,
});

const setRefreshCookie = (res, token) => res.cookie(COOKIE, token, { ...cookieOptions(), maxAge: REFRESH_TTL_DAYS * 24 * 3600 * 1000 });

const clearRefreshCookie = (res) => res.clearCookie(COOKIE, cookieOptions());

const refreshCookieOf = (req) => (req.cookies && req.cookies[COOKIE]) || '';

/** Throws 403 unless the request's Origin is the web's own. */
const assertSameOrigin = (req) => {
  const origin = String(req.get('origin') || '').replace(/\/+$/, '');
  if (origin !== env().appOrigin) throw forbidden('Хүсэлтийн эх сурвалж буруу байна', 'ORIGIN_MISMATCH');
};

module.exports = { COOKIE, PATH, setRefreshCookie, clearRefreshCookie, refreshCookieOf, assertSameOrigin };
