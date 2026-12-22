-- Popular searches (home page «Түгээмэл хайлт»): one row per folded query, day and searcher. The searcher is a keyed
-- hash (HMAC of the person or address with a day key): counted once a day each, never stored as is, unlinkable
-- across days. Rows older than 30 days go in rows_cleanup.
CREATE TABLE search_hits (
  term text NOT NULL CHECK (char_length(term) BETWEEN 2 AND 40),
  day date NOT NULL DEFAULT current_date,
  who bytea NOT NULL,
  PRIMARY KEY (term, day, who)
);
CREATE INDEX search_hits_day_idx ON search_hits (day);
