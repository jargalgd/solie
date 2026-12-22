/**
 * Moderation (PLAN F-60, F-61): the report queue and what can be done about a report. Every change is written to
 * audit_logs in the same transaction; so is a moderator reading a reported chat (PLAN §10).
 */
const { getPool } = require('../../config/db');
const { withTransaction } = require('../../core/tx');
const { audit } = require('../../core/audit');
const { badRequest, conflict, forbidden, notFound } = require('../../core/errors');
const { notify } = require('../notifications/service');
const offersRepo = require('../offers/repo');
const reviewsRepo = require('../reviews/repo');
const { revokeUserSessions } = require('../auth/repo');
const repo = require('./repo');
const view = require('./view');

const PAGE = 50;

const pageOf = (rows, map) => {
  const shown = rows.slice(0, PAGE);
  return { data: shown.map(map), next: rows.length > PAGE ? String(shown[shown.length - 1].id) : null };
};

/* ---------- reports ---------- */

const reports = async ({ status = 'open', type, cursor }) => pageOf(
  await repo.reports(getPool(), { status, type, before: cursor, limit: PAGE + 1 }), view.report,
);

/** What the report points at, as staff see it. Reading a reported chat is logged. */
const targetOf = async (db, report, actorId) => {
  const id = report.target_id;
  if (report.target_type === 'listing') return view.listing(await repo.listingBrief(db, id));
  if (report.target_type === 'user') return view.user(await repo.userById(db, id));
  if (report.target_type === 'review') return view.review(await repo.reviewBrief(db, id));
  const conv = await repo.conversationBrief(db, id);
  if (!conv) return null;
  await audit(db, { actorId, action: 'conversation.view', targetType: 'conversation', targetId: id, detail: { reportId: String(report.id) } });
  return view.conversation(conv, await repo.conversationMessages(db, id));
};

const report = async (actorId, id) => withTransaction(async (db) => {
  const row = await repo.reportById(db, id);
  if (!row) throw notFound('Гомдол олдсонгүй', 'REPORT_NOT_FOUND');
  return { ...view.report(row), target: await targetOf(db, row, actorId) };
});

/** The person a report is about: the user, the listing's owner, the review's writer, the other side of the chat. */
const accusedOf = async (db, report) => {
  const id = report.target_id;
  if (report.target_type === 'user') return String(id);
  if (report.target_type === 'listing') return String((await repo.listingBrief(db, id))?.user_id || '') || null;
  if (report.target_type === 'review') return String((await repo.reviewBrief(db, id))?.from_user || '') || null;
  const conv = await repo.conversationBrief(db, id);
  if (!conv) return null;
  return String(String(conv.owner_id) === String(report.reporter_id) ? conv.buyer_id : conv.owner_id);
};

const ACTIONS = ['none', 'remove_listing', 'block_user', 'remove_review'];

/**
 * Resolve (something was wrong, `action` says what was done) or reject (nothing wrong). Every open report on the
 * same target closes with it; each reporter is told.
 */
const handle = (actor, id, { decision, action = 'none', note = '' }) => withTransaction(async (db) => {
  const row = await repo.reportById(db, id, { lock: true });
  if (!row) throw notFound('Гомдол олдсонгүй', 'REPORT_NOT_FOUND');
  if (row.status !== 'open') throw conflict('Энэ гомдлыг аль хэдийн шийдсэн', 'REPORT_HANDLED');
  if (decision === 'reject' && action !== 'none') throw badRequest('Татгалзахад үйлдэл хийхгүй', 'REPORT_ACTION_INVALID');
  if (!ACTIONS.includes(action)) throw badRequest('Буруу үйлдэл', 'REPORT_ACTION_INVALID');
  if (action === 'remove_listing') {
    if (row.target_type !== 'listing') throw badRequest('Энэ гомдол зарын тухай биш', 'REPORT_ACTION_INVALID');
    await removeListingIn(db, actor, row.target_id, note || `report:${row.id}`);
  } else if (action === 'remove_review') {
    if (row.target_type !== 'review') throw badRequest('Энэ гомдол үнэлгээний тухай биш', 'REPORT_ACTION_INVALID');
    await removeReviewIn(db, actor, row.target_id);
  } else if (action === 'block_user') {
    const accused = await accusedOf(db, row);
    if (!accused) throw badRequest('Хэрэглэгч олдсонгүй', 'REPORT_ACTION_INVALID');
    await blockUserIn(db, actor, accused, note || `report:${row.id}`);
  }
  const status = decision === 'reject' ? 'rejected' : 'resolved';
  const resolution = [action, note].filter(Boolean).join(': ').slice(0, 500);
  const closed = await repo.closeReports(db, { targetType: row.target_type, targetId: row.target_id, status, handledBy: actor.id, resolution });
  for (const r of closed) {
    await notify(db, { userId: r.reporter_id, type: 'report', data: { reportId: String(r.id), status }, dedupeKey: `report:${r.id}` });
  }
  await audit(db, {
    actorId: actor.id, action: `report.${decision}`, targetType: row.target_type, targetId: row.target_id,
    detail: { reportId: String(row.id), action, note, closed: closed.length },
  });
  return { id: String(row.id), status, action, closed: closed.length };
});

/* ---------- listings, reviews, users (also straight from their lists) ---------- */

async function removeListingIn(db, actor, id, reason) {
  const row = await repo.removeListing(db, id);
  if (!row) {
    if ((await repo.listingBrief(db, id))?.status === 'removed') return;
    throw conflict('Энэ зарыг хасах боломжгүй', 'LISTING_LOCKED');
  }
  const ended = await offersRepo.endAllOn(db, id);
  await notify(db, { userId: row.user_id, type: 'moderation', data: { what: 'listing', title: row.title }, dedupeKey: `moderation:listing:${id}` });
  await audit(db, { actorId: actor.id, action: 'listing.remove', targetType: 'listing', targetId: id, detail: { reason, offersEnded: ended } });
}

async function removeReviewIn(db, actor, id) {
  const row = await reviewsRepo.remove(db, id);
  if (!row) throw notFound('Үнэлгээ олдсонгүй', 'REVIEW_NOT_FOUND');
  await reviewsRepo.recount(db, row.to_user);
  await audit(db, { actorId: actor.id, action: 'review.remove', targetType: 'review', targetId: id });
}

async function blockUserIn(db, actor, id, reason) {
  const user = await repo.userById(db, id, { lock: true });
  if (!user || user.status === 'deleted') throw notFound('Хэрэглэгч олдсонгүй', 'USER_NOT_FOUND');
  if (String(id) === String(actor.id)) throw badRequest('Өөрийгөө хаах боломжгүй', 'ADMIN_SELF');
  if (user.role !== 'user' && actor.role !== 'admin') throw forbidden('Ажилтныг зөвхөн админ хаана');
  if (user.status === 'blocked') return;
  await repo.setUserStatus(db, id, 'blocked', reason);
  await revokeUserSessions(db, id);
  await offersRepo.dropAllOf(db, id);
  await audit(db, { actorId: actor.id, action: 'user.block', targetType: 'user', targetId: id, detail: { reason } });
}

const removeListing = (actor, id, reason) => withTransaction((db) => removeListingIn(db, actor, id, reason)).then(() => ({ status: 'removed' }));

const restoreListing = (actor, id) => withTransaction(async (db) => {
  const row = await repo.restoreListing(db, id);
  if (!row) throw conflict('Хасагдсан зар биш', 'LISTING_LOCKED');
  await audit(db, { actorId: actor.id, action: 'listing.restore', targetType: 'listing', targetId: id });
  return { status: 'hidden' };
});

const removeReview = (actor, id) => withTransaction((db) => removeReviewIn(db, actor, id)).then(() => ({ removed: true }));

const blockUser = (actor, id, reason) => withTransaction((db) => blockUserIn(db, actor, id, reason)).then(() => ({ status: 'blocked' }));

const unblockUser = (actor, id) => withTransaction(async (db) => {
  const user = await repo.userById(db, id, { lock: true });
  if (!user || user.status !== 'blocked') throw conflict('Хаагдсан хэрэглэгч биш', 'USER_NOT_BLOCKED');
  await repo.setUserStatus(db, id, 'active', null);
  await audit(db, { actorId: actor.id, action: 'user.unblock', targetType: 'user', targetId: id });
  return { status: 'active' };
});

const setRole = (actor, id, role) => withTransaction(async (db) => {
  if (String(id) === String(actor.id)) throw badRequest('Өөрийн эрхийг өөрчлөхгүй', 'ADMIN_SELF');
  const user = await repo.userById(db, id, { lock: true });
  if (!user || user.status === 'deleted') throw notFound('Хэрэглэгч олдсонгүй', 'USER_NOT_FOUND');
  await repo.setRole(db, id, role);
  // a new role starts with fresh sign-ins
  await revokeUserSessions(db, id);
  await audit(db, { actorId: actor.id, action: 'user.role', targetType: 'user', targetId: id, detail: { from: user.role, to: role } });
  return { role };
});

const users = async (q) => pageOf(await repo.users(getPool(), { ...q, before: q.cursor, limit: PAGE + 1 }), view.user);

const user = async (id) => {
  const row = await repo.userById(getPool(), id);
  if (!row) throw notFound('Хэрэглэгч олдсонгүй', 'USER_NOT_FOUND');
  return view.user(row);
};

const listings = async (q) => pageOf(await repo.listings(getPool(), { ...q, before: q.cursor, limit: PAGE + 1 }), view.listingRow);

module.exports = {
  reports, report, handle, removeListing, restoreListing, removeReview, blockUser, unblockUser, setRole, users, user, listings,
};
