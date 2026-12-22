/**
 * Offers → deals (PLAN §4.3, §4.4, §6.4): swap, price and free alike.
 *   pending → accepted (the other side) | declined | countered (a new version) | cancelled (the maker) | expired
 *   accepted → completed (both said «it happened») | cancelled (either side; the listings are active again)
 * Accepting locks every listing of the offer in id order, then the offer: of two accepts that share a listing,
 * one wins and the other gets 409 LISTING_NOT_AVAILABLE. Each step writes a line into the chat and a notification
 * in the same transaction; socket signals go after the commit.
 */
const { getPool } = require('../../config/db');
const { withTransaction } = require('../../core/tx');
const { now } = require('../../core/clock');
const { notFound, conflict, forbidden, badRequest } = require('../../core/errors');
const listingsRepo = require('../listings/repo');
const imagesRepo = require('../images/repo');
const reviewsRepo = require('../reviews/repo');
const usersRepo = require('../users/repo');
const { toCard } = require('../listings/view');
const chatRepo = require('../chat/repo');
const chat = require('../chat/service');
const hub = require('../chat/hub');
const { blockedBetween } = require('../safety/repo');
const { notify, dayStart } = require('../notifications/service');
const repo = require('./repo');
const rules = require('./rules');
const { toOffer, sideOf } = require('./view');

const PAGE = 20;

const isParty = (offer, userId) => [String(offer.owner_id), String(offer.buyer_id)].includes(String(userId));
const otherSide = (offer, userId) => (String(offer.owner_id) === String(userId) ? offer.buyer_id : offer.owner_id);

/** The answer for one offer as `userId` sees it. */
const load = async (db, row, userId, { withHistory = false } = {}) => {
  const items = await repo.itemsOf(db, [row.id]);
  const ids = items.map((i) => String(i.listing_id));
  // one after another: `db` may be a transaction's single connection
  const cards = await listingsRepo.cardsByIds(db, ids);
  const images = await imagesRepo.ofListings(db, ids, { firstOnly: true });
  const owner = await usersRepo.findById(db, row.owner_id);
  const buyer = await usersRepo.findById(db, row.buyer_id);
  const conversationId = await chatRepo.findOf(db, row.listing_id, row.buyer_id);
  const history = withHistory ? await repo.history(db, row.id) : [];
  const myReview = row.status === 'completed' ? await reviewsRepo.mineFor(db, row.id, userId) : null;
  const card = (id) => {
    const r = cards.find((c) => String(c.id) === String(id));
    return r ? toCard(r, images.get(String(id)) || []) : null;
  };
  return toOffer(row, {
    userId,
    listing: card(row.listing_id),
    items: {
      owner: items.filter((i) => i.side === 'owner').map((i) => card(i.listing_id)).filter(Boolean),
      buyer: items.filter((i) => i.side === 'buyer').map((i) => card(i.listing_id)).filter(Boolean),
    },
    owner,
    buyer,
    conversationId,
    history,
    myReview,
  });
};

/** A notification about an offer step to one person (PLAN §4.6: offers do not count to the daily limit). */
const tell = async (db, offer, step, to, title) => notify(db, {
  userId: to,
  type: 'offer',
  data: { offerId: String(offer.id), step, kind: offer.kind, amount: Number(offer.cash_amount || 0), title },
  dedupeKey: `offer:${offer.id}:${step}:${to}`,
});

const signal = (signals, offer, conversationId) => {
  for (const userId of [offer.owner_id, offer.buyer_id]) {
    signals.push(userId, { type: 'offer', offerId: String(offer.id), conversationId: conversationId ? String(conversationId) : null, status: offer.status });
  }
};

/** Runs a step in a transaction and sends its signals after the commit. */
const inTx = async (fn) => {
  const signals = hub.later();
  const result = await withTransaction((db) => fn(db, signals));
  signals.flush();
  return result;
};

/** A unique index said no: two requests raced for the same open offer or the same accepted listing. */
const raced = (error) => {
  if (error?.code === '23505') throw conflict('Энэ бараа өөр хүнтэй тохирсон байна', 'LISTING_NOT_AVAILABLE');
  throw error;
};

/**
 * Writes one version of an offer: the row, its items, the card in the chat, the notification.
 * `previous`: the pending version it replaces (now countered), or null.
 */
const writeVersion = async (db, signals, { listing, kind, makerId, buyerId, input, previous }) => {
  const previousItems = previous
    ? (await repo.itemsOf(db, [previous.id])).filter((i) => i.side === 'buyer').map((i) => String(i.listing_id))
    : null;
  const terms = await rules.terms(db, { listing, kind, makerId, ownerId: listing.user_id, buyerId, input, previousItems });
  if (previous) await repo.setStatus(db, previous.id, ['pending'], 'countered');
  const id = await repo.insert(db, {
    listingId: listing.id, kind, ownerId: listing.user_id, buyerId, madeBy: makerId, parentId: previous?.id,
    cash: terms.cash, cashPayerId: terms.cashPayerId, note: terms.note,
  }).catch(raced);
  await repo.insertItems(db, id, [{ listingId: String(listing.id), side: 'owner' }, ...terms.items]);
  const offer = await repo.findById(db, id);
  const conv = await chatRepo.ensure(db, { listingId: listing.id, ownerId: listing.user_id, buyerId });
  await chat.post(db, conv, { senderId: makerId, type: 'offer', offerId: id, body: terms.note }, signals);
  await tell(db, offer, previous ? 'countered' : 'received', otherSide(offer, makerId), listing.title);
  signal(signals, offer, conv.id);
  return offer;
};

/** POST /listings/:id/offers. A second offer by the same person replaces their pending one (it becomes countered). */
const create = (userId, listingId, input) => inTx(async (db, signals) => {
  const listing = await listingsRepo.findById(db, listingId);
  rules.checkTarget(listing, userId, listing && await blockedBetween(db, userId, listing.user_id));
  rules.checkKind(listing, input.kind);
  const open = await repo.openOf(db, listingId, userId, { lock: true });
  if (open?.status === 'accepted') throw conflict('Та энэ бараагаар аль хэдийн тохирсон байна', 'OFFER_ALREADY_ACCEPTED');
  if (input.kind === 'free' && !open) await rules.checkFreeLimit(db, userId, dayStart(now()));
  const offer = await writeVersion(db, signals, { listing, kind: input.kind, makerId: userId, buyerId: userId, input, previous: open });
  return load(db, offer, userId);
});

/** The offer when `userId` is one of its sides, locked; its listings are locked first (PLAN §6.4 step 1). */
const lockOwn = async (db, userId, offerId) => {
  const listings = await repo.lockListings(db, offerId);
  const offer = await repo.findById(db, offerId, { lock: true });
  if (!offer || !isParty(offer, userId)) throw notFound('Санал олдсонгүй', 'OFFER_NOT_FOUND');
  return { offer, listings };
};

const mustAnswer = (offer, userId) => {
  if (offer.status !== 'pending') throw conflict('Энэ санал хариу хүлээхгүй байна', 'OFFER_NOT_PENDING');
  if (String(offer.made_by) === String(userId)) throw forbidden('Өөрийн саналд хариу өгөхгүй', 'OFFER_NOT_YOURS');
};

const systemLine = async (db, offer, body, signals) => {
  const conv = await chatRepo.ensure(db, { listingId: offer.listing_id, ownerId: offer.owner_id, buyerId: offer.buyer_id });
  await chat.post(db, conv, { type: 'system', body, offerId: offer.id }, signals);
  return conv;
};

const titleOf = async (db, offer) => (await listingsRepo.findById(db, offer.listing_id))?.title || '';

const accept = (userId, offerId) => inTx(async (db, signals) => {
  const { offer, listings } = await lockOwn(db, userId, offerId);
  mustAnswer(offer, userId);
  if (new Date(offer.expires_at) <= now()) {
    await repo.setStatus(db, offer.id, ['pending'], 'expired');
    throw conflict('Саналын хугацаа дууссан', 'OFFER_EXPIRED');
  }
  if (listings.some((l) => l.status !== 'active')) throw conflict('Энэ бараа өөр хүнтэй тохирсон байна', 'LISTING_NOT_AVAILABLE');
  await repo.accept(db, offer.id);
  await repo.reserveListings(db, offer.id).catch(raced);
  const fresh = await repo.findById(db, offer.id);
  const conv = await systemLine(db, fresh, 'Тохирлоо. Уулзаж солилцоод «Болсон» дарна уу.', signals);
  await tell(db, fresh, 'accepted', offer.made_by, await titleOf(db, offer));
  signal(signals, fresh, conv.id);
  return load(db, fresh, userId);
});

const decline = (userId, offerId) => inTx(async (db, signals) => {
  const { offer } = await lockOwn(db, userId, offerId);
  mustAnswer(offer, userId);
  await repo.setStatus(db, offer.id, ['pending'], 'declined');
  const fresh = await repo.findById(db, offer.id);
  const conv = await systemLine(db, fresh, 'Санал татгалзлаа.', signals);
  await tell(db, fresh, 'declined', offer.made_by, await titleOf(db, offer));
  signal(signals, fresh, conv.id);
  return load(db, fresh, userId);
});

const counter = (userId, offerId, input) => inTx(async (db, signals) => {
  const { offer } = await lockOwn(db, userId, offerId);
  mustAnswer(offer, userId);
  if (offer.kind === 'free') throw badRequest('Үнэгүй хүсэлтэд өөр санал тавихгүй', 'OFFER_KIND_NOT_ALLOWED');
  const listing = await listingsRepo.findById(db, offer.listing_id);
  if (!listing || listing.status !== 'active') throw conflict('Энэ бараа одоо санал авахгүй байна', 'LISTING_NOT_AVAILABLE');
  if (await blockedBetween(db, offer.owner_id, offer.buyer_id)) throw forbidden('Энэ хүнтэй холбогдох боломжгүй', 'BLOCKED');
  const next = await writeVersion(db, signals, { listing, kind: offer.kind, makerId: userId, buyerId: offer.buyer_id, input, previous: offer });
  return load(db, next, userId);
});

/** The maker takes a pending offer back; either side calls off an accepted deal. */
const cancel = (userId, offerId) => inTx(async (db, signals) => {
  const { offer } = await lockOwn(db, userId, offerId);
  if (offer.status === 'pending') {
    if (String(offer.made_by) !== String(userId)) throw forbidden('Ирсэн саналыг «Татгалзах»-аар хариулна', 'OFFER_NOT_YOURS');
  } else if (offer.status === 'accepted') {
    await repo.releaseListings(db, offer.id);
  } else {
    throw conflict('Энэ саналыг цуцлах боломжгүй', 'OFFER_NOT_OPEN');
  }
  await repo.setStatus(db, offer.id, ['pending', 'accepted'], 'cancelled');
  const fresh = await repo.findById(db, offer.id);
  const conv = await systemLine(db, fresh, offer.status === 'accepted' ? 'Тохироо цуцлагдлаа.' : 'Санал цуцлагдлаа.', signals);
  await tell(db, fresh, 'cancelled', otherSide(offer, userId), await titleOf(db, offer));
  signal(signals, fresh, conv.id);
  return load(db, fresh, userId);
});

/** Ends a deal (both confirmed, or the 14-day rule): listings swapped / sold / given, other offers on them closed. */
const finish = async (db, offer, signals) => {
  const closed = await repo.complete(db, offer);
  const fresh = await repo.findById(db, offer.id);
  const title = await titleOf(db, offer);
  for (const other of closed) {
    const row = await repo.findById(db, other.id);
    await tell(db, row, 'closed', other.made_by, (await listingsRepo.findById(db, other.listing_id))?.title || '');
    signal(signals, row, await chatRepo.findOf(db, other.listing_id, other.buyer_id));
  }
  const conv = await systemLine(db, fresh, 'Солилцоо дууслаа. Баярлалаа!', signals);
  for (const to of [offer.owner_id, offer.buyer_id]) await tell(db, fresh, 'completed', to, title);
  signal(signals, fresh, conv.id);
  return fresh;
};

/** «Болсон»: one side says the deal happened; when both have, it is completed. */
const confirm = (userId, offerId) => inTx(async (db, signals) => {
  const { offer } = await lockOwn(db, userId, offerId);
  if (offer.status !== 'accepted') throw conflict('Зөвхөн тохирсон саналыг баталгаажуулна', 'OFFER_NOT_ACCEPTED');
  const row = await repo.confirmBy(db, offer.id, sideOf(offer, userId));
  if (row.owner_confirmed_at && row.buyer_confirmed_at) return load(db, await finish(db, row, signals), userId);
  await tell(db, row, 'confirmed', otherSide(offer, userId), await titleOf(db, offer));
  signal(signals, row, await chatRepo.findOf(db, offer.listing_id, offer.buyer_id));
  return load(db, row, userId);
});

const get = async (userId, offerId) => {
  const db = getPool();
  const row = await repo.findById(db, offerId);
  if (!row || !isParty(row, userId)) throw notFound('Санал олдсонгүй', 'OFFER_NOT_FOUND');
  return load(db, row, userId, { withHistory: true });
};

/** GET /offers?box=in|out&state=open|done, and the owner's list on one listing. */
const list = async (userId, { box, state, cursor, listingId = null }) => {
  const db = getPool();
  const rows = await repo.page(db, userId, { box, state, listingId, beforeId: cursor || null, limit: PAGE + 1 });
  const shown = rows.slice(0, PAGE);
  const data = [];
  for (const row of shown) data.push(await load(db, row, userId));
  return { data, next: rows.length > PAGE ? String(shown[shown.length - 1].id) : null };
};

const ofListing = async (userId, listingId, cursor) => {
  const listing = await listingsRepo.findById(getPool(), listingId);
  if (!listing || String(listing.user_id) !== String(userId)) throw notFound('Зар олдсонгүй', 'LISTING_NOT_FOUND');
  return list(userId, { box: 'in', state: 'open', cursor, listingId });
};

module.exports = { create, accept, decline, counter, cancel, confirm, get, list, ofListing, finish, tell, signal, load };
