/**
 * notify { notificationId }: the e-mail beside an in-site notification (push joins in phase 4). Queued for the end
 * of the quiet hours. Safe to run twice only in the sense that a second run may send a second e-mail; the unique
 * key keeps one job per notification.
 */
const { sendMail, canDeliverMail } = require('../core/mailer');
const repo = require('../modules/notifications/repo');
const { render } = require('../modules/notifications/render');
const { env } = require('../config/env');

module.exports = async (payload, { client }) => {
  const row = await repo.findForDelivery(client, payload.notificationId);
  if (!row || row.status !== 'active' || !row.email) return { skipped: 'no_email' };
  const prefs = await repo.prefsOf(client, row.user_id);
  if (!prefs.email) return { skipped: 'email_off' };
  if (!canDeliverMail()) return { skipped: 'mail_not_configured' };
  const { title, body, link } = render(row);
  const result = await sendMail({
    to: row.email,
    subject: `Solie: ${title}`,
    text: `${title}\n${body}\n\n${env().appOrigin}${link}\n\nМэдэгдлийн тохиргоо: ${env().appOrigin}/me/settings`,
  });
  if (!result.sent) throw new Error(`email not sent: ${result.reason}`);
  return { sent: true };
};
