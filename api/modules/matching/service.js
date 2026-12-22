/**
 * Matching (PLAN §4.5, §6.3).
 *   matchListing: a listing was published or changed → the people whose wants fit it get a match (once per person
 *     and listing) and an alert. If such a person also has a listing that one of the owner's wants fits, both get
 *     «Таарлаа!» (mutual).
 *   matchWant: a new or changed want → the listings already there are shown with it, without alerts.
 * Both run in a job (safe to run twice: matches are unique per person and listing).
 */
const repo = require('./repo');
const { notify } = require('../notifications/service');
const { wayOf } = require('../listings/rules');

/** The temporary threshold of PLAN §4.5; tune it on real examples. */
const THRESHOLD = 0.5;

const alert = async (db, { match, userId, listing, kind, distanceM }) => {
  const result = await notify(db, {
    userId,
    type: kind === 'mutual' ? 'match_mutual' : 'match_want',
    data: { listingId: String(listing.id), title: listing.title, way: wayOf(listing), distanceM: distanceM ?? null },
    dedupeKey: `${kind === 'mutual' ? 'mutual' : 'want'}:${listing.id}`,
  });
  // past the daily limit (or switched off) the match waits for the evening digest
  if (result.id || result.skipped === 'duplicate') await repo.markNotified(db, match);
  return result;
};

const matchListing = async (db, listingId) => {
  const listing = await repo.listingBrief(db, listingId);
  if (!listing) return { skipped: 'gone' };
  const wanted = await repo.wantsForListing(db, listingId, THRESHOLD);
  if (!wanted.length) return { matched: 0 };

  const mutual = new Map((await repo.mutualFor(db, listing.user_id, wanted.map((w) => w.user_id), THRESHOLD))
    .map((m) => [String(m.user_id), m]));

  let alerts = 0;
  for (const w of wanted) {
    const other = mutual.get(String(w.user_id));
    const kind = other ? 'mutual' : 'want';
    const match = await repo.insertMatch(db, {
      userId: w.user_id, listingId, wantId: w.want_id, kind, distanceM: w.distance_m, score: w.score,
    });
    if (match) {
      const sent = await alert(db, { match: match.id, userId: w.user_id, listing, kind, distanceM: w.distance_m });
      if (sent.id) alerts += 1;
    }
    if (other) {
      // the owner's side: the other person's listing that the owner wants
      const theirs = await repo.listingBrief(db, other.listing_id);
      const ownerMatch = await repo.insertMatch(db, {
        userId: listing.user_id, listingId: other.listing_id, wantId: other.want_id, kind: 'mutual', distanceM: other.distance_m, score: other.score,
      }) || await repo.upgradeToMutual(db, listing.user_id, other.listing_id);
      if (ownerMatch) {
        const sent = await alert(db, { match: ownerMatch.id, userId: listing.user_id, listing: theirs, kind: 'mutual', distanceM: other.distance_m });
        if (sent.id) alerts += 1;
      }
    }
  }
  return { matched: wanted.length, mutual: mutual.size, alerts };
};

/** Existing listings for a want, saved as matches already seen (no alert: the person is looking at them). */
const matchWant = async (db, wantId, userId) => {
  const found = await repo.listingsForWant(db, wantId, THRESHOLD);
  let added = 0;
  for (const f of found) {
    const row = await repo.insertMatch(db, {
      userId, listingId: f.listing_id, wantId, kind: 'want', distanceM: f.distance_m, score: f.score, notifiedAt: new Date(),
    });
    if (row) added += 1;
  }
  return { found: found.length, added };
};

module.exports = { matchListing, matchWant, THRESHOLD };
