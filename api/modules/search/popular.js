/**
 * Popular searches (the home page's «Түгээмэл хайлт»). A first-page search that found something counts once a day
 * per searcher; the searcher is an HMAC with a day key, so no address or id is kept. Shown: terms searched by at
 * least MIN_PEOPLE people in the last DAYS days, most first, as people typed them; banned words never.
 */
const crypto = require('crypto');
const { getPool } = require('../../config/db');
const { env } = require('../../config/env');
const { fold } = require('./normalize');
const { findBanned } = require('./service');
const repo = require('./repo');

const DAYS = 14;
const MIN_PEOPLE = 3;
const TTL_MS = 10 * 60 * 1000;
let cache = null;

const whoOf = (who) => {
  const day = new Date().toISOString().slice(0, 10);
  return crypto.createHmac('sha256', `${env().jwtSecret}:search:${day}`).update(String(who)).digest().subarray(0, 12);
};

/** Fire and forget from the route: never fails a search. */
const record = async (q, who, db = getPool()) => {
  const label = String(q || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const term = fold(label);
  if (term.length < 2 || term.length > 40 || label.length > 40 || term.split(' ').length > 4 || /^\d+$/.test(term)) return;
  if (await findBanned(term, db)) return;
  await repo.addHit(db, term, label, whoOf(who));
};

const list = async (limit = 10, db = getPool()) => {
  if (!cache || cache.at < Date.now() - TTL_MS) cache = { at: Date.now(), terms: await repo.popular(db, DAYS, MIN_PEOPLE, 20) };
  return cache.terms.slice(0, limit);
};

const clearCache = () => { cache = null; };

module.exports = { record, list, clearCache, DAYS, MIN_PEOPLE };
