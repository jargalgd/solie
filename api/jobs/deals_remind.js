/**
 * deals_remind (daily 10:00, PLAN §4.4): a deal accepted 7 days ago and not confirmed gets a reminder; at 14 days
 * it ends on its own: completed when one side confirmed, else cancelled and the listings are active again.
 * Each deal in its own transaction, so one failure does not hold the others back. Safe twice (dedupe keys, states).
 */
const { withTransaction } = require('../core/tx');
const repo = require('../modules/offers/repo');
const listingsRepo = require('../modules/listings/repo');
const offers = require('../modules/offers/service');
const hub = require('../modules/chat/hub');
const { notify } = require('../modules/notifications/service');

const REMIND_DAYS = 7;
const END_DAYS = 14;

const endDeal = async (offer) => {
  const signals = hub.later();
  await withTransaction(async (db) => {
    await repo.lockListings(db, offer.id);
    const row = await repo.findById(db, offer.id, { lock: true });
    if (!row || row.status !== 'accepted') return;
    if (row.owner_confirmed_at || row.buyer_confirmed_at) {
      await offers.finish(db, row, signals);
      return;
    }
    await repo.releaseListings(db, row.id);
    await repo.setStatus(db, row.id, ['accepted'], 'cancelled');
    const title = (await listingsRepo.findById(db, row.listing_id))?.title || '';
    for (const to of [row.owner_id, row.buyer_id]) await offers.tell(db, { ...row, status: 'cancelled' }, 'cancelled', to, title);
  });
  signals.flush();
};

module.exports = async (_payload, { client }) => {
  let reminded = 0;
  for (const offer of await repo.acceptedBefore(client, REMIND_DAYS)) {
    const title = (await listingsRepo.findById(client, offer.listing_id))?.title || '';
    const waiting = [];
    if (!offer.owner_confirmed_at) waiting.push(offer.owner_id);
    if (!offer.buyer_confirmed_at) waiting.push(offer.buyer_id);
    for (const to of waiting) {
      const done = await notify(client, { userId: to, type: 'deal', data: { offerId: String(offer.id), title }, dedupeKey: `deal:${offer.id}:${to}` });
      if (done.id) reminded += 1;
    }
  }
  const ending = await repo.acceptedBefore(client, END_DAYS);
  for (const offer of ending) await endDeal(offer);
  return { reminded, ended: ending.length };
};
