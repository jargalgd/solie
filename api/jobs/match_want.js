/** match_want { wantId, userId }: the listings already there that fit a new / changed want (no alerts). */
const { withTransaction } = require('../core/tx');
const { matchWant } = require('../modules/matching/service');

module.exports = async (payload) => withTransaction((db) => matchWant(db, payload.wantId, payload.userId));
