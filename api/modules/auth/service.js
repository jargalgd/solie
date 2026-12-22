/**
 * Sign-in by a one-time code (PLAN §6.1, F-01, F-02). There is no password and no separate sign-up: the first
 * verified code to a contact makes the account.
 *
 *   requestCode  POST /auth/otp     → 202 the same answer whether or not the contact has an account
 *   verifyCode   POST /auth/verify  → user + access token (+ refresh token: web in a cookie, app in the body)
 *   refresh      POST /auth/refresh → new tokens; the old refresh token stops working
 *   logout / logoutAll
 */
const crypto = require('crypto');
const { getPool } = require('../../config/db');
const { withTransaction } = require('../../core/tx');
const { enqueue } = require('../../core/jobs');
const { badRequest, unauthorized, forbidden, tooMany, unavailable } = require('../../core/errors');
const { canDeliverMail } = require('../../core/mailer');
const { canDeliverSms } = require('../../core/sms');
const users = require('../users/repo');
const repo = require('./repo');
const otp = require('./otp');
const tokens = require('./tokens');

const LIMIT_MESSAGES = {
  cooldown: 'Код саяхан илгээсэн. Нэг минутын дараа дахин хүсээрэй',
  target: 'Энэ дугаарт хэт олон код хүслээ. Цагийн дараа дахин оролдоно уу',
  ip: 'Хэт олон код хүслээ. Түр хүлээгээд дахин оролдоно уу',
  daily: 'Өнөөдөр код илгээх боломж дууслаа. Маргааш дахин оролдоно уу',
};

const assertChannel = (channel) => {
  const ok = channel === 'sms' ? canDeliverSms() : canDeliverMail();
  if (!ok) {
    throw unavailable(
      channel === 'sms' ? 'Утсаар код илгээх боломж одоогоор алга. Имэйлээ ашиглана уу' : 'Имэйлээр код илгээх боломж одоогоор алга',
      'OTP_CHANNEL_UNAVAILABLE',
    );
  }
};

/** A code to { channel, target }; the send job is queued in the same transaction. */
const requestCode = async (contact, ctx = {}) => {
  assertChannel(contact.channel);
  await withTransaction(async (client) => {
    const hit = await otp.limitHit(client, { target: contact.target, channel: contact.channel, ip: ctx.ip });
    if (hit) throw tooMany(LIMIT_MESSAGES[hit], 'OTP_LIMIT');
    const code = await otp.createOtp(client, { target: contact.target, channel: contact.channel, ip: ctx.ip });
    await enqueue(client, { type: 'send_otp', payload: { channel: contact.channel, target: contact.target, code }, maxAttempts: 3 });
  });
  return { sent: true, expiresIn: otp.OTP_TTL_MINUTES * 60 };
};

const otpError = (check) => {
  if (check.reason === 'wrong') {
    return check.attemptsLeft > 0
      ? badRequest(`Код буруу байна. ${check.attemptsLeft} оролдлого үлдлээ`, 'OTP_WRONG', { details: { attemptsLeft: check.attemptsLeft } })
      : badRequest('Код буруу байна. Шинэ код авна уу', 'OTP_WRONG', { details: { attemptsLeft: 0 } });
  }
  return badRequest('Кодын хугацаа дууссан эсвэл хүчингүй байна. Шинэ код авна уу', 'OTP_INVALID');
};

const assertCanSignIn = (row) => {
  if (row.status === 'blocked') throw forbidden('Таны бүртгэл хаагдсан байна', 'USER_BLOCKED');
};

/** A new session for `row` inside the caller's transaction → the sign-in answer. */
const startSession = async (client, row, { clientType, ip, userAgent }) => {
  const sessionId = crypto.randomUUID();
  const refreshToken = tokens.newRefreshToken(sessionId);
  await repo.insertSession(client, {
    id: sessionId, userId: row.id, client: clientType, refreshHash: tokens.sha256(refreshToken),
    userAgent, ip, expiresAt: tokens.refreshExpiry(),
  });
  return {
    user: users.toMe(row),
    accessToken: tokens.signAccessToken({ userId: row.id, sessionId }),
    expiresIn: tokens.ACCESS_TTL_SECONDS,
    refreshToken,
  };
};

/** The code reached the contact: find or make the account, open a session. */
const verifyCode = async (contact, code, ctx) => {
  const check = await otp.consumeOtp(getPool(), { target: contact.target, code });
  if (!check.ok) throw otpError(check);
  return withTransaction(async (client) => {
    let row = await users.findByContact(client, contact, { lock: true });
    let isNew = false;
    if (!row) {
      row = await users.insertVerified(client, contact);
      // another request made the same account a moment ago
      if (!row) row = await users.findByContact(client, contact, { lock: true });
      else isNew = true;
    }
    assertCanSignIn(row);
    if (!isNew) await users.markVerified(client, row.id);
    return { isNew, ...(await startSession(client, row, ctx)) };
  });
};

const refreshFailed = () => unauthorized('Нэвтрэлтийн хугацаа дууссан. Дахин нэвтэрнэ үү', 'REFRESH_INVALID');

/**
 * Rotates the refresh token. `clientKind` is 'web' (the token came in the cookie) or 'app' (in the body): a web
 * session's token is only taken from the cookie, an app's only from the body.
 */
const refresh = async (refreshToken, clientKind) => {
  const parsed = tokens.parseRefreshToken(refreshToken);
  if (!parsed) throw refreshFailed();
  const outcome = await withTransaction(async (client) => {
    const session = await repo.findSessionForUpdate(client, parsed.sessionId);
    if (!session || session.revoked_at || new Date(session.expires_at) <= new Date()) return { error: refreshFailed() };
    // a web token outside its cookie, an app token in a cookie, or an older / forged token: someone holds a copy
    // that should not exist — close the session for both
    const misplaced = (session.client === 'web') !== (clientKind === 'web');
    if (misplaced || !tokens.sameHash(session.refresh_hash, parsed.hash)) {
      await repo.revokeSession(client, session.id);
      await repo.deleteSessionDevices(client, session.id);
      return { error: unauthorized('Аюулгүй байдлын үүднээс гарлаа. Дахин нэвтэрнэ үү', 'REFRESH_REUSED') };
    }
    const row = await users.findById(client, session.user_id);
    if (!row || row.status !== 'active') {
      await repo.revokeSession(client, session.id);
      return { error: row?.status === 'blocked' ? forbidden('Таны бүртгэл хаагдсан байна', 'USER_BLOCKED') : refreshFailed() };
    }
    const next = tokens.newRefreshToken(session.id);
    await repo.rotateSession(client, session.id, tokens.sha256(next), tokens.refreshExpiry());
    return {
      answer: {
        user: users.toMe(row),
        accessToken: tokens.signAccessToken({ userId: row.id, sessionId: session.id }),
        expiresIn: tokens.ACCESS_TTL_SECONDS,
        refreshToken: next,
      },
    };
  });
  // the revocations above are committed before the error goes out
  if (outcome.error) throw outcome.error;
  return outcome.answer;
};

/** Closes the session of the access token, or else the one the refresh token names. Twice is fine. */
const logout = async ({ sessionId, refreshToken }) => {
  await withTransaction(async (client) => {
    let id = sessionId || null;
    if (!id) {
      const parsed = tokens.parseRefreshToken(refreshToken);
      if (!parsed) return;
      const session = await repo.findSessionForUpdate(client, parsed.sessionId);
      if (!session || !tokens.sameHash(session.refresh_hash, parsed.hash)) return;
      id = session.id;
    }
    await repo.revokeSession(client, id);
    await repo.deleteSessionDevices(client, id);
  });
  return { ok: true };
};

const logoutAll = async (userId) => {
  await withTransaction(async (client) => {
    await repo.revokeUserSessions(client, userId);
    await repo.deleteUserDevices(client, userId);
  });
  return { ok: true };
};

module.exports = { requestCode, verifyCode, refresh, logout, logoutAll, startSession };
