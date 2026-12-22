/**
 * Reviews after a finished deal (PLAN F-44): each side rates the other once, 1–5 stars and a few words, within
 * 30 days. The rating on the profile is recounted at once.
 */
const { getPool } = require('../../config/db');
const { withTransaction } = require('../../core/tx');
const { now } = require('../../core/clock');
const { notFound, conflict, forbidden } = require('../../core/errors');
const offersRepo = require('../offers/repo');
const usersRepo = require('../users/repo');
const { notify } = require('../notifications/service');
const repo = require('./repo');

const WINDOW_DAYS = 30;
const PAGE = 20;

const create = (userId, offerId, { rating, body }) => withTransaction(async (db) => {
  const offer = await offersRepo.findById(db, offerId);
  const sides = offer ? [String(offer.owner_id), String(offer.buyer_id)] : [];
  if (!offer || !sides.includes(String(userId))) throw notFound('Санал олдсонгүй', 'OFFER_NOT_FOUND');
  if (offer.status !== 'completed') throw conflict('Солилцоо дууссаны дараа үнэлнэ', 'OFFER_NOT_COMPLETED');
  if (now() - new Date(offer.completed_at) > WINDOW_DAYS * 86400000) throw forbidden(`Үнэлгээг ${WINDOW_DAYS} хоногт өгнө`, 'REVIEW_TOO_LATE');
  const toUser = String(offer.owner_id) === String(userId) ? offer.buyer_id : offer.owner_id;
  const row = await repo.insert(db, { offerId, fromUser: userId, toUser, rating, body });
  if (!row) throw conflict('Та аль хэдийн үнэлсэн', 'REVIEW_EXISTS');
  await repo.recount(db, toUser);
  const from = await usersRepo.findById(db, userId);
  await notify(db, {
    userId: toUser, type: 'review', data: { rating, from: from?.display_name || '', userId: String(toUser) }, dedupeKey: `review:${row.id}`,
  });
  return { id: String(row.id), rating };
});

const ofUser = async (userId, cursor) => {
  const db = getPool();
  const rows = await repo.pageTo(db, userId, cursor || null, PAGE + 1);
  const shown = rows.slice(0, PAGE);
  const data = [];
  for (const r of shown) {
    data.push({
      id: String(r.id), rating: r.rating, body: r.body, kind: r.kind, listingTitle: r.listing_title,
      from: usersRepo.toPublic(await usersRepo.findById(db, r.from_user)), createdAt: r.created_at,
    });
  }
  return { data, next: rows.length > PAGE ? String(shown[shown.length - 1].id) : null };
};

module.exports = { create, ofUser, WINDOW_DAYS };
