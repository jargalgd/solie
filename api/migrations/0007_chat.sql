-- 0007_chat (PLAN §7.3)
CREATE TABLE conversations (
  id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  listing_id       BIGINT NOT NULL REFERENCES listings(id),
  owner_id         BIGINT NOT NULL REFERENCES users(id),
  buyer_id         BIGINT NOT NULL REFERENCES users(id),
  owner_read_id    BIGINT NOT NULL DEFAULT 0,  -- уншсан сүүлийн мессеж
  buyer_read_id    BIGINT NOT NULL DEFAULT 0,
  last_message_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (listing_id, buyer_id),
  CHECK (owner_id <> buyer_id)
);
CREATE INDEX conversations_owner_idx ON conversations (owner_id, last_message_at DESC);
CREATE INDEX conversations_buyer_idx ON conversations (buyer_id, last_message_at DESC);

CREATE TABLE messages (
  id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  conversation_id  BIGINT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id        BIGINT REFERENCES users(id),     -- NULL = системийн мөр
  client_id        UUID,                            -- дахин илгээхэд давхардахгүй
  type             TEXT NOT NULL CHECK (type IN ('text','image','offer','system')),
  body             TEXT NOT NULL DEFAULT '' CHECK (char_length(body) <= 2000),
  offer_id         BIGINT REFERENCES offers(id),
  image_file       TEXT,
  image_width      INTEGER,
  image_height     INTEGER,
  image_deleted_at TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (conversation_id, sender_id, client_id),
  CHECK (type <> 'text'  OR body <> ''),
  CHECK (type <> 'offer' OR offer_id IS NOT NULL),
  CHECK (type <> 'image' OR image_file IS NOT NULL OR image_deleted_at IS NOT NULL)
);
CREATE INDEX messages_conv_idx  ON messages (conversation_id, id DESC);
CREATE INDEX messages_image_idx ON messages (created_at) WHERE image_file IS NOT NULL;
