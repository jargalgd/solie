-- 0005_wants_matches (PLAN §7.3)
CREATE TABLE wants (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id       BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  text          TEXT NOT NULL CHECK (char_length(text) BETWEEN 2 AND 100),
  search_text   TEXT NOT NULL,
  category_id   INTEGER REFERENCES categories(id),
  max_price     BIGINT CHECK (max_price > 0),
  by_swap       BOOLEAN NOT NULL DEFAULT TRUE,
  by_buy        BOOLEAN NOT NULL DEFAULT TRUE,
  by_free       BOOLEAN NOT NULL DEFAULT TRUE,
  place_id      BIGINT REFERENCES user_places(id) ON DELETE SET NULL,
  radius_m      INTEGER CHECK (radius_m BETWEEN 500 AND 100000),   -- place_id-тэй хамт
  region_id     INTEGER REFERENCES regions(id),                    -- аймаг эсвэл сум/дүүргээр
  status        TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused','found')),
  ask_again_at  TIMESTAMPTZ NOT NULL DEFAULT now() + INTERVAL '90 days',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (by_swap OR by_buy OR by_free)
);
CREATE INDEX wants_user_idx   ON wants (user_id, created_at DESC);
CREATE INDEX wants_search_gin ON wants USING GIN (search_text gin_trgm_ops) WHERE status = 'active';

CREATE TABLE synonyms (
  word       TEXT PRIMARY KEY,               -- цэвэрлэсэн хэлбэр
  canonical  TEXT NOT NULL
);

CREATE TABLE matches (
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id      BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  listing_id   BIGINT NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  want_id      BIGINT REFERENCES wants(id) ON DELETE CASCADE,   -- NULL = зөвхөн ойрхон
  kind         TEXT NOT NULL CHECK (kind IN ('mutual','want','nearby')),
  distance_m   INTEGER,
  score        REAL,
  notified_at  TIMESTAMPTZ,
  dismissed_at TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, listing_id)
);
CREATE INDEX matches_digest_idx ON matches (user_id, created_at) WHERE notified_at IS NULL AND dismissed_at IS NULL;
