/**
 * chat_images_cleanup (nightly 03:00, PLAN §4.7): chat pictures older than 30 days, unless their conversation is in
 * an open report. The file goes first; image_deleted_at is set only after (the screen then says «Зургийн хугацаа
 * дууссан»).
 */
const { env } = require('../config/env');
const repo = require('../modules/chat/repo');
const { removeChatImageFiles } = require('../modules/images/process');

const DAYS = 30;

module.exports = async (_payload, { client }) => {
  const rows = await repo.expiredImages(client, DAYS);
  for (const row of rows) {
    await removeChatImageFiles(env().filesDir, row.image_file);
    await repo.markImageDeleted(client, row.id);
  }
  return { removed: rows.length };
};
