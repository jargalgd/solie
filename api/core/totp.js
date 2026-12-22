/**
 * Time-based one-time codes (RFC 6238: SHA-1, 6 digits, 30 s) for the admin's second step (PLAN §10), with any
 * authenticator app. The secret is kept encrypted (AES-256-GCM, key derived from JWT_SECRET): a copy of the
 * database alone does not give the codes away. Changing JWT_SECRET means setting the authenticators up again.
 */
const crypto = require('crypto');
const { env } = require('../config/env');

const STEP = 30;
const DIGITS = 6;
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

const base32 = (buf) => {
  let bits = '';
  for (const byte of buf) bits += byte.toString(2).padStart(8, '0');
  let out = '';
  for (let i = 0; i + 5 <= bits.length; i += 5) out += B32[parseInt(bits.slice(i, i + 5), 2)];
  return out;
};
const unbase32 = (text) => {
  let bits = '';
  for (const ch of String(text).replace(/[\s=]/g, '').toUpperCase()) {
    const v = B32.indexOf(ch);
    if (v < 0) throw new Error('bad base32');
    bits += v.toString(2).padStart(5, '0');
  }
  const out = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(out);
};

/** A new secret, as the base32 text an authenticator takes. */
const newSecret = () => base32(crypto.randomBytes(20));

const codeAt = (secret, counter) => {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const mac = crypto.createHmac('sha1', unbase32(secret)).update(msg).digest();
  const at = mac[mac.length - 1] & 0x0f;
  const n = (mac.readUInt32BE(at) & 0x7fffffff) % 10 ** DIGITS;
  return String(n).padStart(DIGITS, '0');
};

/** True when `code` is right now, or one step before / after (clocks drift). */
const verify = (secret, code, at = Date.now()) => {
  const clean = String(code || '').replace(/\s/g, '');
  if (!/^\d{6}$/.test(clean)) return false;
  const counter = Math.floor(at / 1000 / STEP);
  return [-1, 0, 1].some((d) => crypto.timingSafeEqual(Buffer.from(codeAt(secret, counter + d)), Buffer.from(clean)));
};

const key = () => crypto.hkdfSync('sha256', env().jwtSecret, 'solie', 'totp-secret', 32);

const seal = (secret) => {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', Buffer.from(key()), iv);
  const body = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), body].map((b) => b.toString('base64url')).join('.');
};

const open = (sealed) => {
  const [iv, tag, body] = String(sealed).split('.').map((p) => Buffer.from(p, 'base64url'));
  const decipher = crypto.createDecipheriv('aes-256-gcm', Buffer.from(key()), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(body), decipher.final()]).toString('utf8');
};

/** otpauth:// address for the authenticator (label: Solie + the account's display name or id). */
const uri = (secret, account) => `otpauth://totp/${encodeURIComponent(`Solie:${account}`)}?secret=${secret}&issuer=Solie&digits=${DIGITS}&period=${STEP}`;

module.exports = { newSecret, verify, codeAt, seal, open, uri, STEP };
