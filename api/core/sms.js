/**
 * SMS sender. No provider is chosen yet (PLAN §15): with SMS_API_URL set, POST { to, text } to that gateway
 * (Bearer SMS_API_KEY) — the shape of Barter's src/sms.js, to be fitted to the real provider's contract. Without it,
 * outside production the message is printed to the console; in production the API does not offer SMS at all.
 */
const { env } = require('../config/env');

const isSmsConfigured = () => Boolean(env().sms.url);
const canDeliverSms = () => isSmsConfigured() || !env().isProduction;

const sendSms = async ({ to, text }) => {
  const { sms, isProduction } = env();
  if (!sms.url) {
    if (isProduction) throw new Error('SMS provider is not configured');
    console.log(`[sms:console] to=${to} ${text}`);
    return { sent: true, reason: 'console' };
  }
  const response = await fetch(sms.url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(sms.key ? { Authorization: `Bearer ${sms.key}` } : {}) },
    body: JSON.stringify({ to, text }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(`SMS gateway answered ${response.status}`);
  return { sent: true };
};

module.exports = { sendSms, isSmsConfigured, canDeliverSms };
