/**
 * Blocks and reports (PLAN §5-р шат, F-60).
 *   A block: the two no longer see each other's listings, cannot write or make offers, are not matched; their open
 *   offers end at once (a reserved listing is free again). The other person is not told.
 *   A report: one open report per person and target; the moderators' queue is in modules/admin.
 */
const { getPool } = require('../../config/db');
const { withTransaction } = require('../../core/tx');
const { now } = require('../../core/clock');
const { badRequest, notFound, tooMany } = require('../../core/errors');
const usersRepo = require('../users/repo');
const listingsRepo = require('../listings/repo');
const chatRepo = require('../chat/repo');
const offersRepo = require('../offers/repo');
const { dayStart } = require('../notifications/service');
const reviewsRepo = require('../reviews/repo');
const repo = require('./repo');

const PAGE = 30;
const REPORTS_PER_DAY = 30;

const block = (userId, otherId) => withTransaction(async (db) => {
  if (String(userId) === String(otherId)) throw badRequest('Өөрийгөө блоклох боломжгүй', 'BLOCK_SELF');
  const other = await usersRepo.findById(db, otherId);
  if (!other || other.status === 'deleted') throw notFound('Хэрэглэгч олдсонгүй', 'USER_NOT_FOUND');
  await repo.block(db, userId, otherId);
  const ended = await offersRepo.dropBetween(db, userId, otherId);
  return { blocked: true, offersEnded: ended };
});

const unblock = async (userId, otherId) => {
  await repo.unblock(getPool(), userId, otherId);
  return { blocked: false };
};

const list = async (userId, after) => {
  const db = getPool();
  const rows = await repo.blockedPage(db, userId, after, PAGE + 1);
  const shown = rows.slice(0, PAGE);
  const data = [];
  for (const row of shown) {
    data.push({ user: usersRepo.toPublic(await usersRepo.findById(db, row.blocked_id)), blockedAt: row.created_at });
  }
  const last = shown[shown.length - 1];
  return { data, next: rows.length > PAGE ? { at: new Date(last.created_at).toISOString(), id: String(last.blocked_id) } : null };
};

const SEEN = ['active', 'reserved', 'swapped', 'sold', 'given'];

/** The target must exist and be something the reporter could see; never their own. */
const checkTarget = async (db, userId, type, id) => {
  const missing = () => notFound('Олдсонгүй', 'REPORT_TARGET_NOT_FOUND');
  if (type === 'listing') {
    const l = await listingsRepo.findById(db, id);
    if (!l || !SEEN.includes(l.status)) throw missing();
    if (String(l.user_id) === String(userId)) throw badRequest('Өөрийн зард гомдол гаргахгүй', 'REPORT_OWN');
  } else if (type === 'user') {
    const u = await usersRepo.findById(db, id);
    if (!u || u.status === 'deleted') throw missing();
    if (String(u.id) === String(userId)) throw badRequest('Өөртөө гомдол гаргахгүй', 'REPORT_OWN');
  } else if (type === 'conversation') {
    if (!await chatRepo.findMine(db, id, userId)) throw missing();
  } else if (type === 'review') {
    const r = await reviewsRepo.findById(db, id);
    if (!r || r.removed_at) throw missing();
    if (String(r.from_user) === String(userId)) throw badRequest('Өөрийн үнэлгээнд гомдол гаргахгүй', 'REPORT_OWN');
  }
};

const report = async (userId, { targetType, targetId, reason, body }) => {
  const db = getPool();
  await checkTarget(db, userId, targetType, targetId);
  if (await repo.reportsToday(db, userId, dayStart(now())) >= REPORTS_PER_DAY) throw tooMany('Өнөөдөр хэт олон гомдол илгээлээ', 'REPORT_LIMIT');
  const { id, created } = await repo.insertReport(db, { reporterId: userId, targetType, targetId, reason, body });
  return { id, created };
};

module.exports = { block, unblock, list, report };
