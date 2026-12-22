/**
 * Listings: create, change, the status steps (PLAN §4.4), the detail page and favourites. Lists are in search.js.
 * A listing saved or changed while active queues match_listing in the same transaction (PLAN §6.2, §6.3), so a
 * want is matched even if the API stops right after the answer.
 */
const { getPool } = require('../../config/db');
const { withTransaction } = require('../../core/tx');
const { enqueue } = require('../../core/jobs');
const { notFound, conflict, tooMany } = require('../../core/errors');
const imagesRepo = require('../images/repo');
const safetyRepo = require('../safety/repo');
const offersRepo = require('../offers/repo');
const chatRepo = require('../chat/repo');
const usersRepo = require('../users/repo');
const repo = require('./repo');
const rules = require('./rules');
const { toDetail } = require('./view');

const EDITABLE = ['draft', 'active', 'hidden'];
const WANTED_SHOWN_FROM = 3;

const queueMatch = (db, listingId) => enqueue(db, {
  type: 'match_listing', payload: { listingId: String(listingId) }, uniqueKey: `match_listing:${listingId}`,
});

/** The detail as `viewerId` sees it (null: signed out). Others never see drafts, hidden, closed or removed ones. */
const detail = async (db, id, viewerId) => {
  const row = await repo.findById(db, id);
  const isMine = Boolean(row && viewerId && String(row.user_id) === String(viewerId));
  if (!row || (!isMine && ['draft', 'hidden', 'closed', 'removed'].includes(row.status))) {
    throw notFound('Зар олдсонгүй', 'LISTING_NOT_FOUND');
  }
  const images = (await imagesRepo.ofListings(db, [String(row.id)])).get(String(row.id)) || [];
  const owner = await usersRepo.findById(db, row.user_id);
  // a closed account's listings and a blocked pair's are gone for the other side (PLAN F-60)
  if (!isMine && (owner?.status !== 'active' || (viewerId && await safetyRepo.blockedBetween(db, viewerId, row.user_id)))) {
    throw notFound('Зар олдсонгүй', 'LISTING_NOT_FOUND');
  }
  const viewer = { isMine };
  if (viewerId) {
    viewer.isFavorite = await repo.isFavorite(db, viewerId, id);
    if (!isMine) {
      const place = await repo.distanceFromPlace(db, viewerId, id);
      if (place) viewer.distanceFrom = { label: place.label, distanceM: Math.round(Number(place.distance_m)) };
    }
  }
  if (isMine) {
    const count = await repo.wantedBy(db, id);
    viewer.wantedBy = count >= WANTED_SHOWN_FROM ? count : null;
  }
  // everyone sees how many offers wait (PLAN §4.3: the count, never the amounts)
  viewer.offers = await offersRepo.countsOn(db, id);
  if (viewerId && !isMine) {
    const open = await offersRepo.openOf(db, id, viewerId);
    viewer.myOffer = open ? { id: String(open.id), kind: open.kind, status: open.status } : null;
    viewer.conversationId = await chatRepo.findOf(db, id, viewerId);
  }
  return toDetail(row, images, owner, viewer);
};

const get = async (id, viewerId, { countView = true } = {}) => {
  const db = getPool();
  const result = await detail(db, id, viewerId);
  if (countView && !result.isMine && result.status === 'active') await repo.addView(db, id);
  return result;
};

const create = (userId, input) => withTransaction(async (db) => {
  const values = await rules.prepare(db, userId, input);
  const status = input.publish ? 'active' : 'draft';
  if (status === 'active') rules.checkPublishable({ imageCount: input.imageIds.length, ...values });
  const id = await repo.insert(db, userId, { ...values, status });
  const attached = await imagesRepo.attach(db, userId, id, input.imageIds);
  if (attached !== input.imageIds.length) throw rules.invalid('imageIds', 'Зураг олдсонгүй. Дахин оруулна уу');
  if (status === 'active') await queueMatch(db, id);
  return detail(db, id, userId);
});

/** Columns whose change asks for matching again (PLAN §6.3). */
const MATCHED_ON = ['title', 'categoryId', 'price', 'way', 'acceptsOffers', 'place'];

const update = (userId, id, patch) => withTransaction(async (db) => {
  const row = await repo.findOwn(db, userId, id, { lock: true });
  if (!row) throw notFound('Зар олдсонгүй', 'LISTING_NOT_FOUND');
  if (!EDITABLE.includes(row.status)) throw conflict('Энэ зарыг одоо засах боломжгүй', 'LISTING_LOCKED');
  const merged = {
    title: patch.title ?? row.title,
    body: patch.body ?? row.body,
    categoryId: patch.categoryId ?? row.category_id,
    condition: patch.condition !== undefined ? patch.condition : row.condition,
    attrs: patch.attrs ?? row.attrs,
    way: patch.way ?? rules.wayOf(row),
    acceptsOffers: patch.acceptsOffers ?? row.accepts_offers,
    price: patch.price !== undefined ? patch.price : (row.price === null ? null : Number(row.price)),
    place: patch.place,
    keepPlace: { lat: row.lat, lng: row.lng, regionId: row.region_id },
    categoryChanged: patch.categoryId !== undefined && String(patch.categoryId) !== String(row.category_id),
  };
  const values = await rules.prepare(db, userId, merged);
  if (patch.imageIds) {
    const attached = await imagesRepo.attach(db, userId, id, patch.imageIds);
    if (attached !== patch.imageIds.length) throw rules.invalid('imageIds', 'Зураг олдсонгүй. Дахин оруулна уу');
  }
  if (row.status === 'active') rules.checkPublishable({ imageCount: await repo.imageCount(db, id), ...values });
  await repo.update(db, id, values);
  if (row.status === 'active' && MATCHED_ON.some((k) => patch[k] !== undefined)) await queueMatch(db, id);
  return detail(db, id, userId);
});

/** draft / hidden → active. A draft must be complete. */
const publish = (userId, id) => withTransaction(async (db) => {
  const row = await repo.findOwn(db, userId, id, { lock: true });
  if (!row) throw notFound('Зар олдсонгүй', 'LISTING_NOT_FOUND');
  if (row.status === 'active') return detail(db, id, userId);
  if (!['draft', 'hidden'].includes(row.status)) throw conflict('Энэ зарыг нийтлэх боломжгүй', 'LISTING_LOCKED');
  const category = await require('../categories/repo').findPostable(db, row.category_id);
  if (!category) throw rules.invalid('categoryId', 'Энэ ангилалд одоо зар оруулахгүй. Өөр ангилал сонгоно уу');
  rules.checkPublishable({ imageCount: await repo.imageCount(db, id), hasCondition: category.has_condition, condition: row.condition });
  await repo.setStatus(db, userId, id, { from: ['draft', 'hidden'], to: 'active' });
  await queueMatch(db, id);
  return detail(db, id, userId);
});

const step = (from, to, message) => (userId, id) => withTransaction(async (db) => {
  const done = await repo.setStatus(db, userId, id, { from, to });
  if (!done) {
    const row = await repo.findOwn(db, userId, id);
    if (!row) throw notFound('Зар олдсонгүй', 'LISTING_NOT_FOUND');
    if (row.status !== to) throw conflict(message, 'LISTING_LOCKED');
  }
  return detail(db, id, userId);
});

const hide = step(['active'], 'hidden', 'Зөвхөн нийтлэгдсэн зарыг нууна');
const closeStep = step(['draft', 'active', 'hidden'], 'closed', 'Энэ зарыг хаах боломжгүй');
/** A closed listing takes no more offers: its pending ones are closed with it. */
const close = async (userId, id) => {
  const result = await closeStep(userId, id);
  await offersRepo.closePendingOn(getPool(), id);
  return result;
};

const bump = (userId, id) => withTransaction(async (db) => {
  if (await repo.bump(db, userId, id)) return detail(db, id, userId);
  const row = await repo.findOwn(db, userId, id);
  if (!row) throw notFound('Зар олдсонгүй', 'LISTING_NOT_FOUND');
  if (row.status !== 'active') throw conflict('Зөвхөн нийтлэгдсэн зарыг дээш гаргана', 'LISTING_LOCKED');
  throw tooMany('Өдөрт нэг удаа дээш гаргана', 'BUMP_TOO_SOON');
});

/** A draft is deleted; any other listing that may still be closed is closed. */
const remove = (userId, id) => withTransaction(async (db) => {
  if (await repo.deleteDraft(db, userId, id)) return { deleted: true };
  const done = await repo.setStatus(db, userId, id, { from: ['active', 'hidden'], to: 'closed' });
  if (done) {
    await offersRepo.closePendingOn(db, id);
    return { deleted: false, closed: true };
  }
  const row = await repo.findOwn(db, userId, id);
  if (!row) throw notFound('Зар олдсонгүй', 'LISTING_NOT_FOUND');
  if (row.status === 'closed') return { deleted: false, closed: true };
  throw conflict('Тохирсон зарыг устгах боломжгүй', 'LISTING_LOCKED');
});

const setFavorite = async (userId, id, on) => {
  const db = getPool();
  if (on && !await repo.isVisible(db, id)) throw notFound('Зар олдсонгүй', 'LISTING_NOT_FOUND');
  await repo.setFavorite(db, userId, id, on);
  return { favorite: on };
};

module.exports = { get, create, update, publish, hide, close, bump, remove, setFavorite, queueMatch };
