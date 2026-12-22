/** match_listing { listingId }: wants that fit a published / changed listing get a match and an alert (PLAN §6.3). */
const { withTransaction } = require('../core/tx');
const { matchListing } = require('../modules/matching/service');

module.exports = async (payload) => withTransaction((db) => matchListing(db, payload.listingId));
