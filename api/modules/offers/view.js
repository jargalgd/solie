/**
 * Offer answers. Only the two sides ever read an offer, so the amount is in it (PLAN §4.3: others see a count).
 * `actions` says what the reader may do now, so web and app draw the same buttons.
 */
const { toPublic } = require('../users/repo');

const sideOf = (row, userId) => (String(row.owner_id) === String(userId) ? 'owner' : 'buyer');

/** What `userId` may do with this offer now (PLAN §4.3, §4.4). */
const actionsFor = (row, userId) => {
  const me = String(userId);
  const maker = String(row.made_by) === me;
  if (row.status === 'pending') {
    if (maker) return ['cancel'];
    return row.kind === 'free' ? ['accept', 'decline'] : ['accept', 'decline', 'counter'];
  }
  if (row.status === 'accepted') {
    const confirmed = sideOf(row, userId) === 'owner' ? row.owner_confirmed_at : row.buyer_confirmed_at;
    return confirmed ? ['cancel'] : ['confirm', 'cancel'];
  }
  return [];
};

const brief = (row) => ({
  id: String(row.id),
  status: row.status,
  madeBy: String(row.made_by),
  cash: Number(row.cash_amount),
  cashPayerId: row.cash_payer_id ? String(row.cash_payer_id) : null,
  note: row.note,
  createdAt: row.created_at,
});

/**
 * @param row offer row
 * @param ctx { userId, listing (card), items: { owner: [card], buyer: [card] }, owner, buyer (user rows),
 *              conversationId, history: [rows] }
 */
const toOffer = (row, ctx) => ({
  ...brief(row),
  kind: row.kind,
  side: sideOf(row, ctx.userId),
  listing: ctx.listing,
  items: ctx.items,
  owner: toPublic(ctx.owner),
  buyer: toPublic(ctx.buyer),
  parentId: row.parent_offer_id ? String(row.parent_offer_id) : null,
  expiresAt: row.expires_at,
  acceptedAt: row.accepted_at,
  completedAt: row.completed_at,
  ownerConfirmed: Boolean(row.owner_confirmed_at),
  buyerConfirmed: Boolean(row.buyer_confirmed_at),
  conversationId: ctx.conversationId || null,
  actions: actionsFor(row, ctx.userId),
  history: (ctx.history || []).map(brief),
  // a finished deal is rated once by each side, within 30 days (modules/reviews)
  myReview: ctx.myReview ? { rating: ctx.myReview.rating } : null,
  canReview: row.status === 'completed' && !ctx.myReview && Date.now() - new Date(row.completed_at) < 30 * 86400000,
  updatedAt: row.updated_at,
});

module.exports = { toOffer, actionsFor, sideOf };
