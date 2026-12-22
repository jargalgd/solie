/**
 * files_cleanup (nightly 03:00, PLAN §4.7): pictures uploaded but never attached within a day, and pictures of
 * listings closed 90 days ago. The file goes first, the row after it, so a failure leaves the row to try again.
 */
const { env } = require('../config/env');
const repo = require('../modules/images/repo');
const { removeImageFiles } = require('../modules/images/process');

module.exports = async (_payload, { client }) => {
  const rows = [...await repo.orphans(client), ...await repo.expired(client)];
  for (const row of rows) {
    await removeImageFiles(env().filesDir, row.file);
    await repo.deleteRow(client, row.id);
  }
  return { removed: rows.length };
};
