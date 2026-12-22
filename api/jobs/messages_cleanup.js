/** messages_cleanup (nightly 03:00, PLAN §4.7): chat text is kept one year (not while a report is open). */
const repo = require('../modules/chat/repo');

const DAYS = 365;

module.exports = async (_payload, { client }) => ({ removed: await repo.deleteOldMessages(client, DAYS) });
