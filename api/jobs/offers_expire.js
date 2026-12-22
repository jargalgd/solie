/**
 * offers_expire (every 10 minutes, PLAN §4.3): pending offers unanswered for 7 days are expired; their maker hears.
 * Safe twice: an expired offer is no longer pending.
 */
const { withTransaction } = require('../core/tx');
const repo = require('../modules/offers/repo');
const listingsRepo = require('../modules/listings/repo');
const { tell } = require('../modules/offers/service');

module.exports = async () => withTransaction(async (db) => {
  const rows = await repo.expireDue(db);
  for (const row of rows) {
    const offer = await repo.findById(db, row.id);
    await tell(db, offer, 'expired', row.made_by, (await listingsRepo.findById(db, row.listing_id))?.title || '');
  }
  return { expired: rows.length };
});
