/**
 * Reference data, audit log, failed jobs and numbers for the admin side (PLAN F-61). Writes clear the caches they
 * feed (category tree, synonym map, banned words) and go to audit_logs.
 */
const { getPool } = require('../../config/db');
const { withTransaction } = require('../../core/tx');
const { audit } = require('../../core/audit');
const { notFound } = require('../../core/errors');
const categoriesService = require('../categories/service');
const search = require('../search/service');
const repo = require('./repo');
const view = require('./view');

const PAGE = 50;

/** Words are kept as the search folds them (lower case, one space), so «Дугуй » and «дугуй» are one row. */
const fold = (word) => String(word).toLowerCase().replace(/\s+/g, ' ').trim();

const categories = async () => (await repo.categories(getPool())).map(view.category);

const updateCategory = (actor, id, patch) => withTransaction(async (db) => {
  const row = await repo.updateCategory(db, id, patch);
  if (!row) throw notFound('Ангилал олдсонгүй', 'CATEGORY_NOT_FOUND');
  await audit(db, { actorId: actor.id, action: 'category.update', targetType: 'category', targetId: id, detail: patch });
  categoriesService.clearCache();
  return view.category(row);
});

const updateRegion = (actor, id, patch) => withTransaction(async (db) => {
  const row = await repo.updateRegion(db, id, patch);
  if (!row) throw notFound('Байршил олдсонгүй', 'REGION_NOT_FOUND');
  await audit(db, { actorId: actor.id, action: 'region.update', targetType: 'region', targetId: id, detail: patch });
  return view.region(row);
});

const synonyms = async () => repo.synonyms(getPool());

const putSynonym = (actor, word, canonical) => withTransaction(async (db) => {
  const w = fold(word);
  const c = fold(canonical);
  await repo.putSynonym(db, w, c);
  await audit(db, { actorId: actor.id, action: 'synonym.put', targetType: 'synonym', detail: { word: w, canonical: c } });
  search.clearCache();
  return { word: w, canonical: c };
});

const deleteSynonym = (actor, word) => withTransaction(async (db) => {
  const w = fold(word);
  if (!await repo.deleteSynonym(db, w)) throw notFound('Олдсонгүй', 'SYNONYM_NOT_FOUND');
  await audit(db, { actorId: actor.id, action: 'synonym.delete', targetType: 'synonym', detail: { word: w } });
  search.clearCache();
  return { deleted: true };
});

const bannedWords = async () => repo.bannedWords(getPool());

const putBanned = (actor, word, action) => withTransaction(async (db) => {
  const w = fold(word);
  await repo.putBanned(db, w, action);
  await audit(db, { actorId: actor.id, action: 'banned_word.put', targetType: 'banned_word', detail: { word: w, action } });
  search.clearBanned();
  return { word: w, action };
});

const deleteBanned = (actor, word) => withTransaction(async (db) => {
  const w = fold(word);
  if (!await repo.deleteBanned(db, w)) throw notFound('Олдсонгүй', 'BANNED_WORD_NOT_FOUND');
  await audit(db, { actorId: actor.id, action: 'banned_word.delete', targetType: 'banned_word', detail: { word: w } });
  search.clearBanned();
  return { deleted: true };
});

const auditLog = async (q) => {
  const rows = await repo.auditPage(getPool(), { ...q, before: q.cursor, limit: PAGE + 1 });
  const shown = rows.slice(0, PAGE);
  return { data: shown.map(view.auditRow), next: rows.length > PAGE ? String(shown[shown.length - 1].id) : null };
};

const failedJobs = async () => ({ data: (await repo.failedJobs(getPool(), 100)).map(view.job), next: null });

const retryJob = (actor, id) => withTransaction(async (db) => {
  const row = await repo.retryJob(db, id);
  if (!row) throw notFound('Алдаатай ажил олдсонгүй', 'JOB_NOT_FOUND');
  await audit(db, { actorId: actor.id, action: 'job.retry', targetType: 'job', targetId: id, detail: { type: row.type } });
  return { status: 'queued' };
});

const stats = async () => view.stats(await repo.stats(getPool()));

const share = (part, whole) => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : null);

/** PLAN §13 «Хэмжих»: listings, matches, offer → deal by way, alerts opened, reports per new listing. */
const metrics = async (days) => {
  const m = await repo.metrics(getPool(), days);
  const byKind = {};
  let offers = 0;
  let deals = 0;
  for (const [kind, v] of Object.entries(m.by_kind || {})) {
    byKind[kind] = { offers: Number(v.offers), deals: Number(v.deals), rate: share(Number(v.deals), Number(v.offers)) };
    offers += Number(v.offers);
    deals += Number(v.deals);
  }
  const n = (k) => Number(m[k]);
  return {
    days,
    listingsActive: n('listings_active'),
    listingsNew: n('listings_new'),
    peopleNew: n('people_new'),
    matches: n('matches'),
    offers,
    deals,
    dealRate: share(deals, offers),
    byKind,
    alerts: n('alerts'),
    alertOpenRate: share(n('alerts_opened'), n('alerts')),
    reports: n('reports'),
    reportRate: share(n('reports'), n('listings_new')),
  };
};

module.exports = {
  categories, updateCategory, updateRegion, synonyms, putSynonym, deleteSynonym, bannedWords, putBanned, deleteBanned,
  auditLog, failedJobs, retryJob, stats, metrics,
};
