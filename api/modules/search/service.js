/**
 * The synonym list (cached a minute) and the two ways text is prepared: a listing's or want's stored search_text
 * (the words plus their canonical forms) and a search query (the folded words, and their canonical form when the
 * whole query is a known word or phrase).
 */
const { getPool } = require('../../config/db');
const { fold, searchText } = require('./normalize');
const repo = require('./repo');

const TTL_MS = 60 * 1000;
let cache = null;

const synonymMap = async (db = getPool()) => {
  if (cache && cache.at > Date.now() - TTL_MS) return cache.map;
  const map = new Map((await repo.synonyms(db)).map((r) => [r.word, r.canonical]));
  cache = { at: Date.now(), map };
  return map;
};

const clearCache = () => { cache = null; };

/** For listings.search_text / wants.search_text. */
const storedText = async (text, db) => searchText(text, await synonymMap(db));

/** For GET /listings?q=: [folded] or [folded, canonical]; empty when nothing searchable is left. */
const queryTerms = async (q, db) => {
  const folded = fold(q);
  if (!folded) return [];
  const canonical = (await synonymMap(db)).get(folded);
  return canonical && canonical !== folded ? [folded, canonical] : [folded];
};

let banned = null;
/**
 * The first banned word (admin's list, action «reject») found in the text, or null. Words are compared folded,
 * as whole words, so «dugui» does not hit inside another word.
 */
const findBanned = async (text, db = getPool()) => {
  if (!banned || banned.at < Date.now() - TTL_MS) banned = { at: Date.now(), words: (await repo.bannedWords(db)).map(fold).filter(Boolean) };
  const padded = ` ${fold(text)} `;
  return banned.words.find((w) => padded.includes(` ${w} `)) || null;
};

const clearBanned = () => { banned = null; };

module.exports = { synonymMap, clearCache, storedText, queryTerms, findBanned, clearBanned };
