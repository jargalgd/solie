/**
 * E-mail sender (SMTP from env: SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM).
 * Without SMTP_HOST nothing is sent: outside production the message is printed to the console (local work),
 * in production sendMail answers { sent: false, reason: 'not_configured' }. Adapted from Webmix core/mailer.js.
 */
const nodemailer = require('nodemailer');
const { env } = require('../config/env');

let transport = null;
let testTransport = null;
/** Tests: a fake transport ({ sendMail(message) }) and an outbox; null restores. */
const setTransportForTests = (fake) => { testTransport = fake || null; };

const getTransport = () => {
  if (testTransport) return testTransport;
  if (transport) return transport;
  const { smtp } = env();
  transport = nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.port === 465,
    auth: smtp.user ? { user: smtp.user, pass: smtp.pass } : undefined,
  });
  return transport;
};

const isMailConfigured = () => Boolean(testTransport || env().smtp.host);

/** Can a message reach someone (SMTP), or at least the developer's console (not production)? */
const canDeliverMail = () => isMailConfigured() || !env().isProduction;

/** @returns {Promise<{ sent: boolean, reason?: string }>} throws only on an SMTP error (the job retries) */
const sendMail = async ({ to, subject, text }) => {
  if (!isMailConfigured()) {
    if (env().isProduction) return { sent: false, reason: 'not_configured' };
    console.log(`[mail:console] to=${to} subject=${subject}\n${text}`);
    return { sent: true, reason: 'console' };
  }
  await getTransport().sendMail({ from: env().smtp.from, to, subject, text });
  return { sent: true };
};

module.exports = { sendMail, isMailConfigured, canDeliverMail, setTransportForTests };
