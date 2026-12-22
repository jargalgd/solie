-- 0003_users_auth (PLAN §7.3)
CREATE TABLE users (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  phone         TEXT UNIQUE,                 -- +976XXXXXXXX
  email         TEXT,
  display_name  TEXT NOT NULL DEFAULT '',
  avatar_file   TEXT,
  role          TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user','moderator','admin')),
  status        TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','blocked','deleted')),
  region_id     INTEGER REFERENCES regions(id),
  rating_avg    NUMERIC(3,2),
  rating_count  INTEGER NOT NULL DEFAULT 0,
  deals_count   INTEGER NOT NULL DEFAULT 0,
  verified_at   TIMESTAMPTZ,
  last_seen_at  TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at    TIMESTAMPTZ,
  CHECK (status = 'deleted' OR phone IS NOT NULL OR email IS NOT NULL)
);
CREATE UNIQUE INDEX users_email_uq ON users (lower(email)) WHERE email IS NOT NULL;

CREATE TABLE otps (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  target      TEXT NOT NULL,                 -- утас эсвэл имэйл
  channel     TEXT NOT NULL CHECK (channel IN ('sms','email')),
  code_hash   TEXT NOT NULL,
  attempts    SMALLINT NOT NULL DEFAULT 0,
  ip          INET,
  expires_at  TIMESTAMPTZ NOT NULL,
  used_at     TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX otps_target_idx ON otps (target, created_at DESC);

CREATE TABLE sessions (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  client        TEXT NOT NULL CHECK (client IN ('web','ios','android')),
  refresh_hash  TEXT NOT NULL UNIQUE,
  prev_hash     TEXT,                        -- өмнөх token дахин ирвэл хулгайлагдсан гэж үзнэ
  user_agent    TEXT,
  ip            INET,
  expires_at    TIMESTAMPTZ NOT NULL,
  revoked_at    TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_used_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX sessions_user_idx ON sessions (user_id) WHERE revoked_at IS NULL;

CREATE TABLE devices (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  session_id  UUID REFERENCES sessions(id) ON DELETE CASCADE,
  platform    TEXT NOT NULL CHECK (platform IN ('ios','android')),
  push_token  TEXT NOT NULL UNIQUE,
  app_version TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX devices_user_idx ON devices (user_id);

CREATE TABLE user_places (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  label       TEXT NOT NULL,                 -- Гэр, Ажил
  point       geography(Point, 4326) NOT NULL, -- ~300 м-т бөөрөнхийлсөн
  region_id   INTEGER REFERENCES regions(id),
  radius_m    INTEGER NOT NULL DEFAULT 3000 CHECK (radius_m BETWEEN 500 AND 100000),
  notify      BOOLEAN NOT NULL DEFAULT TRUE, -- ойрхон шинэ зарын багц мэдэгдэл
  is_default  BOOLEAN NOT NULL DEFAULT FALSE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX user_places_user_idx ON user_places (user_id);
CREATE INDEX user_places_point_gix ON user_places USING GIST (point);
CREATE UNIQUE INDEX user_places_default_uq ON user_places (user_id) WHERE is_default;
