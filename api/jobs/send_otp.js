/**
 * send_otp { channel: 'sms' | 'email', target, code }: delivers a sign-in code, then removes the code from the job's
 * payload so the jobs table does not keep it. Safe to run twice (a second run finds no code and stops).
 */
const { sendMail } = require('../core/mailer');
const { sendSms } = require('../core/sms');
const { forgetPayloadKey } = require('../core/jobs');

const textOf = (code) => `Solie нэвтрэх код: ${code}. 10 минут хүчинтэй. Хэнд ч бүү хэл.`;

module.exports = async (payload, { client, job }) => {
  const { channel, target, code } = payload || {};
  if (!code) return { skipped: 'no_code' };
  if (channel === 'email') {
    const result = await sendMail({ to: target, subject: `Solie код: ${code}`, text: textOf(code) });
    if (!result.sent) throw new Error(`email not sent: ${result.reason}`);
  } else {
    await sendSms({ to: target, text: textOf(code) });
  }
  if (job?.id) await forgetPayloadKey(client, job.id, 'code');
  return { sent: true };
};

module.exports.textOf = textOf;
