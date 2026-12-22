/**
 * Environment, read and checked once at start-up. A missing or malformed value stops the process with a message
 * naming it, instead of failing later in the middle of a request. `.env.example` lists every variable.
 */
require('dotenv').config({ quiet: true });
const path = require('path');

const API_ROOT = path.resolve(__dirname, '..');

const str = (name, fallback = '') => String(process.env[name] ?? fallback).trim();
const int = (name, fallback) => {
  const raw = str(name);
  if (!raw) return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n)) throw new Error(`${name} must be an integer`);
  return n;
};
const bool = (name, fallback) => {
  const raw = str(name).toLowerCase();
  if (!raw) return fallback;
  return ['1', 'true', 'yes', 'on'].includes(raw);
};

const load = () => {
  const nodeEnv = str('NODE_ENV', 'development');
  const isProduction = nodeEnv === 'production';
  const problems = [];

  const config = {
    nodeEnv,
    isProduction,
    isTest: nodeEnv === 'test',
    databaseUrl: str('DATABASE_URL'),
    dbPoolMax: int('DB_POOL_MAX', 10),
    jwtSecret: str('JWT_SECRET'),
    appOrigin: str('APP_ORIGIN').replace(/\/+$/, ''),
    apiPort: int('API_PORT', 4100),
    filesDir: path.resolve(API_ROOT, str('FILES_DIR', './files')),
    trustProxy: int('TRUST_PROXY', isProduction ? 1 : 0),
    cookieSecure: bool('COOKIE_SECURE', isProduction),
    minAppVersion: str('MIN_APP_VERSION', '0.0.0'),
    otpDailyLimit: int('OTP_DAILY_LIMIT', 5000),
    rateLimitDisabled: bool('RATE_LIMIT_DISABLED', false),
    inlineWorker: bool('INLINE_WORKER', false),
    smtp: {
      host: str('SMTP_HOST'),
      port: int('SMTP_PORT', 465),
      user: str('SMTP_USER'),
      pass: str('SMTP_PASS'),
      from: str('MAIL_FROM', 'Solie <no-reply@solie.mn>'),
    },
    sms: { url: str('SMS_API_URL'), key: str('SMS_API_KEY') },
    // the pilot (PLAN §13 phase 6): listings only in these regions (P-code prefixes, MNG.001 = Ulaanbaatar) and
    // categories (root or child slugs; free listings in any). Empty = no limit.
    pilot: {
      regionCodes: str('PILOT_REGION_CODES').split(',').map((v) => v.trim()).filter(Boolean),
      categorySlugs: str('PILOT_CATEGORY_SLUGS').split(',').map((v) => v.trim()).filter(Boolean),
    },
  };

  if (!config.databaseUrl) problems.push('DATABASE_URL is not set (postgres://solie_app:…@localhost:5432/solie)');
  if (config.jwtSecret.length < 32) problems.push('JWT_SECRET must be at least 32 characters (node -e "console.log(require(\'crypto\').randomBytes(48).toString(\'base64url\'))")');
  if (!/^https?:\/\/[^/]+$/.test(config.appOrigin)) problems.push('APP_ORIGIN must be the web origin, e.g. http://localhost:3100');
  if (isProduction && !config.cookieSecure) problems.push('COOKIE_SECURE must be on in production');
  if (isProduction && config.inlineWorker) problems.push('INLINE_WORKER is for local work only; run worker.js as its own service');
  if (!/^\d+\.\d+\.\d+$/.test(config.minAppVersion)) problems.push('MIN_APP_VERSION must look like 1.2.0');

  if (problems.length) {
    const error = new Error(`Invalid environment:\n  - ${problems.join('\n  - ')}`);
    error.code = 'ENV_INVALID';
    throw error;
  }
  return Object.freeze(config);
};

let cached = null;
/** The checked environment (cached). `reload` is for tests that change process.env. */
const env = ({ reload = false } = {}) => {
  if (!cached || reload) cached = load();
  return cached;
};

module.exports = { env, API_ROOT };
