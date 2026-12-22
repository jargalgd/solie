/** Search · SQL. */
const synonyms = async (db) => (await db.query('SELECT word, canonical FROM synonyms')).rows;
const bannedWords = async (db) => (await db.query("SELECT word FROM banned_words WHERE action = 'reject'")).rows.map((r) => r.word);
const addHit = (db, term, label, who) => db.query(
  'INSERT INTO search_hits (term, label, who) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [term, label, who],
);
/** Terms searched by at least minPeople in the last days, most first, each with its most typed label (Cyrillic first). */
const popular = async (db, days, minPeople, limit) => (await db.query(
  `WITH hits AS (SELECT term, label FROM search_hits WHERE day > current_date - $1::int),
   terms AS (SELECT term, count(*) AS n FROM hits GROUP BY term HAVING count(*) >= $2),
   labels AS (
     SELECT DISTINCT ON (term) term, label FROM hits WHERE label <> '' GROUP BY term, label
     ORDER BY term, (label ~ '[а-яёөү]') DESC, count(*) DESC, label
   )
   SELECT t.term, coalesce(l.label, t.term) AS label FROM terms t LEFT JOIN labels l USING (term)
   ORDER BY t.n DESC, t.term LIMIT $3`, [days, minPeople, limit],
)).rows.map((r) => r.label);
module.exports = { synonyms, bannedWords, addHit, popular };
