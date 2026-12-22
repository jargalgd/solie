/**
 * The app sends `X-Client: ios/1.2.0` (or android/…). Below MIN_APP_VERSION it gets 426 UPDATE_REQUIRED and shows
 * «Шинэчлэх» (PLAN §8.1). The web sends nothing and is never stopped here.
 */
const { env } = require('../config/env');

const parse = (version) => String(version).split('.').map((n) => Number(n) || 0);

const isOlder = (version, min) => {
  const a = parse(version);
  const b = parse(min);
  for (let i = 0; i < 3; i += 1) {
    if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) < (b[i] || 0);
  }
  return false;
};

const clientVersion = (req, res, next) => {
  const header = String(req.get('x-client') || '');
  const match = /^(ios|android)\/(\d+\.\d+\.\d+)$/.exec(header);
  if (match && isOlder(match[2], env().minAppVersion)) {
    return res.status(426).json({
      error: { code: 'UPDATE_REQUIRED', message: 'Аппаа шинэчилнэ үү', fields: {}, details: { minAppVersion: env().minAppVersion } },
    });
  }
  return next();
};

module.exports = { clientVersion, isOlder };
