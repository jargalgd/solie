-- 0004_listings (PLAN §7.3)
CREATE TABLE listings (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id        BIGINT NOT NULL REFERENCES users(id),
  category_id    INTEGER NOT NULL REFERENCES categories(id),
  title          TEXT NOT NULL CHECK (char_length(title) BETWEEN 2 AND 100),
  body           TEXT NOT NULL DEFAULT '' CHECK (char_length(body) <= 4000),
  search_text    TEXT NOT NULL DEFAULT '',   -- API цэвэрлэж бичнэ
  condition      TEXT CHECK (condition IN ('new','like_new','used','repair')),
  attrs          JSONB NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(attrs) = 'object'),
  -- хэрхэн өгөх
  is_free        BOOLEAN NOT NULL DEFAULT FALSE,
  accepts_swap   BOOLEAN NOT NULL DEFAULT TRUE,
  accepts_sale   BOOLEAN NOT NULL DEFAULT FALSE,
  accepts_offers BOOLEAN NOT NULL DEFAULT FALSE,  -- өөр үнэ санал болгож болно
  price          BIGINT CHECK (price > 0),        -- зарах үнэ эсвэл бартерын баримжаа үнэ, ₮
  -- хаана
  region_id      INTEGER NOT NULL REFERENCES regions(id),  -- сум/дүүрэг
  subregion_id   INTEGER REFERENCES regions(id),           -- баг/хороо
  point          geography(Point, 4326) NOT NULL,          -- ~300 м-т бөөрөнхийлсөн
  -- төлөв
  status         TEXT NOT NULL DEFAULT 'draft'
                 CHECK (status IN ('draft','active','reserved','swapped','sold','given','closed','hidden','removed')),
  deal_offer_id  BIGINT,
  views          INTEGER NOT NULL DEFAULT 0,
  published_at   TIMESTAMPTZ,
  bumped_at      TIMESTAMPTZ,
  closed_at      TIMESTAMPTZ,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT listings_way_ck CHECK (
    (is_free AND NOT accepts_swap AND NOT accepts_sale AND NOT accepts_offers AND price IS NULL)
    OR (NOT is_free AND (accepts_swap OR accepts_sale))
  ),
  CONSTRAINT listings_offers_ck CHECK (NOT accepts_offers OR accepts_sale),
  CONSTRAINT listings_price_ck CHECK (NOT accepts_sale OR accepts_offers OR price IS NOT NULL),
  CONSTRAINT listings_deal_ck CHECK (
    (status IN ('reserved','swapped','sold','given')) = (deal_offer_id IS NOT NULL)
  )
);
CREATE INDEX listings_feed_idx     ON listings (bumped_at DESC, id DESC) WHERE status = 'active';
CREATE INDEX listings_category_idx ON listings (category_id, bumped_at DESC, id DESC) WHERE status = 'active';
CREATE INDEX listings_region_idx   ON listings (region_id, bumped_at DESC, id DESC) WHERE status = 'active';
CREATE INDEX listings_free_idx     ON listings (bumped_at DESC, id DESC) WHERE status = 'active' AND is_free;
CREATE INDEX listings_point_gix    ON listings USING GIST (point) WHERE status = 'active';
CREATE INDEX listings_search_gin   ON listings USING GIN (search_text gin_trgm_ops) WHERE status = 'active';
CREATE INDEX listings_attrs_gin    ON listings USING GIN (attrs jsonb_path_ops) WHERE status = 'active';
CREATE INDEX listings_user_idx     ON listings (user_id, created_at DESC);

CREATE TABLE listing_images (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  listing_id  BIGINT REFERENCES listings(id) ON DELETE CASCADE,  -- NULL = түр хуулсан
  user_id     BIGINT NOT NULL REFERENCES users(id),
  file        TEXT NOT NULL UNIQUE,
  width       INTEGER NOT NULL,
  height      INTEGER NOT NULL,
  sort_order  SMALLINT NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX listing_images_listing_idx ON listing_images (listing_id, sort_order);
CREATE INDEX listing_images_orphan_idx  ON listing_images (created_at) WHERE listing_id IS NULL;

CREATE TABLE favorites (
  user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  listing_id  BIGINT NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, listing_id)
);
CREATE INDEX favorites_listing_idx ON favorites (listing_id);
