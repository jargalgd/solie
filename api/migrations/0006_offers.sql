-- 0006_offers (PLAN §7.3)
CREATE TABLE offers (
  id                 BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  listing_id         BIGINT NOT NULL REFERENCES listings(id),   -- анхны зар
  kind               TEXT NOT NULL CHECK (kind IN ('swap','price','free')),
  owner_id           BIGINT NOT NULL REFERENCES users(id),      -- анхны зарын эзэн
  buyer_id           BIGINT NOT NULL REFERENCES users(id),      -- нөгөө тал
  made_by            BIGINT NOT NULL REFERENCES users(id),      -- энэ хувилбарыг тавьсан хүн
  parent_offer_id    BIGINT UNIQUE REFERENCES offers(id),       -- өөр саналын өмнөх хувилбар
  cash_amount        BIGINT NOT NULL DEFAULT 0 CHECK (cash_amount >= 0),
  cash_payer_id      BIGINT REFERENCES users(id),
  note               TEXT NOT NULL DEFAULT '' CHECK (char_length(note) <= 500),
  status             TEXT NOT NULL DEFAULT 'pending'
                     CHECK (status IN ('pending','accepted','completed','declined','countered','cancelled','expired','closed')),
  owner_confirmed_at TIMESTAMPTZ,
  buyer_confirmed_at TIMESTAMPTZ,
  expires_at         TIMESTAMPTZ NOT NULL DEFAULT now() + INTERVAL '7 days',
  accepted_at        TIMESTAMPTZ,
  completed_at       TIMESTAMPTZ,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (owner_id <> buyer_id),
  CHECK (made_by IN (owner_id, buyer_id)),
  CHECK ((cash_amount > 0) = (cash_payer_id IS NOT NULL)),
  CHECK (cash_payer_id IS NULL OR cash_payer_id IN (owner_id, buyer_id)),
  CHECK (kind <> 'price' OR (cash_amount > 0 AND cash_payer_id = buyer_id)),
  CHECK (kind <> 'free'  OR cash_amount = 0),
  CHECK (status <> 'completed' OR completed_at IS NOT NULL)
);
-- нэг хүн нэг зар дээр нэг л нээлттэй саналтай
CREATE UNIQUE INDEX offers_open_uq ON offers (listing_id, buyer_id) WHERE status IN ('pending','accepted');
-- нэг зар дээр нэг л зөвшөөрсөн санал
CREATE UNIQUE INDEX offers_accepted_uq ON offers (listing_id) WHERE status = 'accepted';
CREATE INDEX offers_owner_idx  ON offers (owner_id, status, created_at DESC);
CREATE INDEX offers_buyer_idx  ON offers (buyer_id, status, created_at DESC);
CREATE INDEX offers_expiry_idx ON offers (expires_at) WHERE status = 'pending';

CREATE TABLE offer_items (                   -- бартерт хоёр талаас өгөх бүх зар
  offer_id    BIGINT NOT NULL REFERENCES offers(id) ON DELETE CASCADE,
  listing_id  BIGINT NOT NULL REFERENCES listings(id),
  side        TEXT NOT NULL CHECK (side IN ('owner','buyer')),
  PRIMARY KEY (offer_id, listing_id)
);
CREATE INDEX offer_items_listing_idx ON offer_items (listing_id);

ALTER TABLE listings ADD CONSTRAINT listings_deal_offer_fk
  FOREIGN KEY (deal_offer_id) REFERENCES offers(id);

CREATE TABLE reviews (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  offer_id    BIGINT NOT NULL REFERENCES offers(id),
  from_user   BIGINT NOT NULL REFERENCES users(id),
  to_user     BIGINT NOT NULL REFERENCES users(id),
  rating      SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  body        TEXT NOT NULL DEFAULT '' CHECK (char_length(body) <= 1000),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (offer_id, from_user),
  CHECK (from_user <> to_user)
);
CREATE INDEX reviews_to_idx ON reviews (to_user, created_at DESC);
