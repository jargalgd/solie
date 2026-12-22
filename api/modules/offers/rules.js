/**
 * Offer rules the database cannot check by itself (PLAN §4.3, §7.3 «API-аар шалгах»): the kind fits the listing,
 * the swap items are the buyer's own active listings, a fixed price is met exactly, money flows the right way.
 */
const { badRequest, conflict, forbidden, tooMany } = require('../../core/errors');
const repo = require('./repo');

const MAX_ITEMS = 5;
const FREE_PER_DAY = 10;

const invalid = (field, message, code = 'OFFER_INVALID') => badRequest(message, code, { fields: { [field]: message } });

/** The listing an offer is about: active, someone else's, and that person not blocked. */
const checkTarget = (listing, buyerId, blocked) => {
  if (!listing || listing.status !== 'active') {
    throw conflict('Энэ бараа одоо санал авахгүй байна', 'LISTING_NOT_AVAILABLE');
  }
  if (String(listing.user_id) === String(buyerId)) throw badRequest('Өөрийн зард санал тавих боломжгүй', 'OWN_LISTING');
  if (blocked) throw forbidden('Энэ хүнтэй холбогдох боломжгүй', 'BLOCKED');
};

/** The kind must be one the listing takes (PLAN §4.3 table). */
const checkKind = (listing, kind) => {
  const allowed = { swap: listing.accepts_swap, price: listing.accepts_sale, free: listing.is_free }[kind];
  if (!allowed) {
    const words = { swap: 'Энэ бараа солилцохгүй', price: 'Энэ бараа зарагдахгүй', free: 'Энэ бараа үнэгүй биш' };
    throw invalid('kind', words[kind], 'OFFER_KIND_NOT_ALLOWED');
  }
};

/** A price offer: any amount when offers are open, else exactly the price («Авъя»). */
const checkAmount = (listing, amount) => {
  if (!amount || amount <= 0) throw invalid('amount', 'Үнийн дүнгээ оруулна уу');
  if (!listing.accepts_offers && Number(listing.price) !== amount) {
    throw invalid('amount', 'Энэ зар тогтсон үнэтэй', 'OFFER_PRICE_FIXED');
  }
};

/**
 * Swap items: 1–5 listings of `buyerId`, active, not the listing itself. Returns them as offer_items rows.
 */
const checkItems = async (db, listing, buyerId, itemIds) => {
  const ids = [...new Set((itemIds || []).map(String))];
  if (!ids.length) throw invalid('itemIds', 'Солих бараагаа сонгоно уу');
  if (ids.length > MAX_ITEMS) throw invalid('itemIds', `${MAX_ITEMS} хүртэл бараа`);
  if (ids.includes(String(listing.id))) throw invalid('itemIds', 'Энэ барааг өөрийг нь солих боломжгүй');
  const rows = await repo.listingsByIds(db, ids);
  const ok = rows.filter((r) => String(r.user_id) === String(buyerId) && r.status === 'active');
  if (ok.length !== ids.length) throw invalid('itemIds', 'Зөвхөн өөрийн нийтэлсэн бараагаа санал болгоно');
  return ids.map((id) => ({ listingId: id, side: 'buyer' }));
};

/**
 * Extra money in a swap: { amount, payer: 'me' | 'them' } from the maker's side → { cash, cashPayerId }.
 */
const cashOf = (input, makerId, otherId) => {
  const amount = Number(input?.amount || 0);
  if (!amount) return { cash: 0, cashPayerId: null };
  if (!Number.isInteger(amount) || amount < 0) throw invalid('cash', 'Зөрүү мөнгө бүхэл төгрөг');
  return { cash: amount, cashPayerId: input.payer === 'them' ? otherId : makerId };
};

/** PLAN §14: «Үнэгүй»-гээс авч дахин зарахаас сэргийлж өдөрт 10 хүсэлт. */
const checkFreeLimit = async (db, buyerId, since) => {
  if (await repo.freeRequestsSince(db, buyerId, since) >= FREE_PER_DAY) {
    throw tooMany(`Өдөрт ${FREE_PER_DAY} үнэгүй хүсэлт илгээнэ`, 'FREE_REQUESTS_LIMIT');
  }
};

/**
 * The money and items of a new version of an offer, from the maker's input.
 * Returns { cash, cashPayerId, note, items } (items: the buyer side; the owner side is always the listing).
 */
const terms = async (db, { listing, kind, makerId, ownerId, buyerId, input, previousItems }) => {
  const otherId = String(makerId) === String(ownerId) ? buyerId : ownerId;
  const note = String(input.note || '').trim();
  if (kind === 'price') {
    checkAmount(listing, input.amount);
    return { cash: input.amount, cashPayerId: buyerId, note, items: [] };
  }
  if (kind === 'free') return { cash: 0, cashPayerId: null, note, items: [] };
  const itemIds = input.itemIds || previousItems;
  const items = await checkItems(db, listing, buyerId, itemIds);
  return { ...cashOf(input.cash, makerId, otherId), note, items };
};

module.exports = { checkTarget, checkKind, checkAmount, checkItems, checkFreeLimit, terms, invalid, MAX_ITEMS, FREE_PER_DAY };
