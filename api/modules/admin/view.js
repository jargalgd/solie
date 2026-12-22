/** Staff screen shapes. Ids as strings, money as numbers; no phone, e-mail or coordinates. */
const id = (v) => (v === null || v === undefined ? null : String(v));
const num = (v) => (v === null || v === undefined ? null : Number(v));

const report = (r) => ({
  id: id(r.id), targetType: r.target_type, targetId: id(r.target_id), reason: r.reason, body: r.body, status: r.status,
  reporter: { id: id(r.reporter_id), displayName: r.reporter_name }, openOnTarget: num(r.open_on_target),
  handledBy: id(r.handled_by), resolution: r.resolution, createdAt: r.created_at, handledAt: r.handled_at,
});

const user = (u) => (u ? {
  id: id(u.id), displayName: u.display_name, role: u.role, status: u.status, blockedReason: u.blocked_reason,
  rating: { avg: num(u.rating_avg), count: num(u.rating_count) }, deals: num(u.deals_count),
  listingsActive: num(u.listings_active), reportsAgainst: num(u.reports_against), twoFactor: Boolean(u.totp_on),
  createdAt: u.created_at, lastSeenAt: u.last_seen_at,
} : null);

const listing = (l) => (l ? {
  id: id(l.id), title: l.title, description: l.description, status: l.status, price: num(l.price),
  owner: { id: id(l.user_id), displayName: l.owner_name }, createdAt: l.created_at,
} : null);

const listingRow = (l) => ({
  id: id(l.id), title: l.title, status: l.status, price: num(l.price), isFree: l.is_free,
  owner: { id: id(l.user_id), displayName: l.owner_name }, reports: num(l.reports), createdAt: l.created_at,
});

const review = (r) => (r ? {
  id: id(r.id), offerId: id(r.offer_id), fromUser: id(r.from_user), toUser: id(r.to_user), rating: r.rating, body: r.body,
  removed: Boolean(r.removed_at), createdAt: r.created_at,
} : null);

const conversation = (c, messages) => ({
  id: id(c.id), listingId: id(c.listing_id), ownerId: id(c.owner_id), buyerId: id(c.buyer_id),
  messages: messages.map((m) => ({
    id: id(m.id), senderId: id(m.sender_id), type: m.type, text: m.type === 'image' ? '[зураг]' : m.body, createdAt: m.created_at,
  })),
});

const auditRow = (a) => ({
  id: id(a.id), actor: a.actor_id ? { id: id(a.actor_id), displayName: a.actor_name } : null, action: a.action,
  targetType: a.target_type, targetId: id(a.target_id), detail: a.detail, createdAt: a.created_at,
});

const job = (j) => ({
  id: id(j.id), type: j.type, attempts: j.attempts, maxAttempts: j.max_attempts, lastError: j.last_error,
  createdAt: j.created_at, finishedAt: j.finished_at,
});

const category = (c) => ({
  id: id(c.id), parentId: id(c.parent_id), slug: c.slug, name: c.name, icon: c.icon, sortOrder: c.sort_order,
  isActive: c.is_active, listings: num(c.listings),
});

const region = (r) => ({ id: id(r.id), parentId: id(r.parent_id), level: r.level, kind: r.kind, name: r.name, sortOrder: r.sort_order, isActive: r.is_active });

const stats = (s) => Object.fromEntries(Object.entries(s).map(([k, v]) => [k.replace(/_(\w)/g, (_m, c) => c.toUpperCase()), Number(v)]));

module.exports = { report, user, listing, listingRow, review, conversation, auditRow, job, category, region, stats };
