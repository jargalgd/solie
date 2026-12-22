/**
 *   GET /health   the API and its database answer (monitoring, deploy check)
 *   GET /config   what the app needs at start: lowest supported version, radii, page size (PLAN §8.2)
 *   GET /time     the server's clock and Ulaanbaatar's offset (copied from Webmix modules/serverTime)
 */
const express = require('express');
const { getPool } = require('../../config/db');
const { env } = require('../../config/env');
const { serverTime } = require('../../core/clock');
const { OTP_TTL_MINUTES } = require('../auth/otp');
const pilot = require('../listings/pilot');

const router = express.Router();

const RADII_KM = [0.5, 1, 3, 5, 10, 25, 50, 100];

router.get('/health', async (_req, res) => {
  res.set('Cache-Control', 'no-store');
  try {
    await getPool().query('SELECT 1');
    res.json({ data: { ok: true, db: 'ok' } });
  } catch {
    res.status(503).json({ error: { code: 'DB_DOWN', message: 'Сан холбогдохгүй байна', fields: {} } });
  }
});

router.get('/config', async (_req, res) => {
  res.set('Cache-Control', 'public, max-age=300');
  res.json({
    data: {
      pilot: await pilot.describe(getPool()),
      minAppVersion: env().minAppVersion,
      radiiKm: RADII_KM,
      pageSize: 48,
      otp: { length: 6, expiresIn: OTP_TTL_MINUTES * 60 },
    },
  });
});

router.get('/time', (_req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({ data: serverTime() });
});

module.exports = router;
module.exports.RADII_KM = RADII_KM;
