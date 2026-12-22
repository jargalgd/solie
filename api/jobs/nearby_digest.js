/**
 * nearby_digest (daily 18:00 Ulaanbaatar, PLAN §4.6): «Ойролцоо 6 шинэ зар» once a day for each person with a
 * place to watch. The matches that waited past the daily alert limit are counted in and marked announced.
 * The dedupe key carries the date, so a second run the same day adds nothing.
 */
const { withTransaction } = require('../core/tx');
const { ubDate, now } = require('../core/clock');
const repo = require('../modules/notifications/repo');
const { notify } = require('../modules/notifications/service');

module.exports = async () => {
  const since = new Date(now().getTime() - 24 * 3600 * 1000);
  const date = ubDate();
  const people = await withTransaction((db) => repo.digestCandidates(db, since));
  let sent = 0;
  for (const p of people) {
    await withTransaction(async (db) => {
      const result = await notify(db, {
        userId: p.user_id, type: 'nearby_digest', dedupeKey: `digest:${date}`,
        data: { count: Number(p.count), wanted: Number(p.wanted), label: p.label },
      });
      if (result.id) { sent += 1; await repo.markMatchesAnnounced(db, p.user_id); }
    });
  }
  return { people: people.length, sent };
};
