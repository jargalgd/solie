-- 0002_regions_categories (PLAN §7.3)
CREATE TABLE regions (
  id          INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  parent_id   INTEGER REFERENCES regions(id) ON DELETE RESTRICT,
  level       SMALLINT NOT NULL CHECK (level IN (1, 2, 3)),  -- 1 аймаг/нийслэл, 2 сум/дүүрэг, 3 баг/хороо
  kind        TEXT NOT NULL CHECK (kind IN ('capital','aimag','soum','district','bag','khoroo')),
  code        TEXT UNIQUE,                                   -- COD-AB P-code; баг/хороонд NULL байж болно
  name        TEXT NOT NULL,
  center      geography(Point, 4326),
  boundary    geometry(MultiPolygon, 4326),                  -- 1, 2-р түвшинд
  sort_order  INTEGER NOT NULL DEFAULT 0,
  is_active   BOOLEAN NOT NULL DEFAULT TRUE,
  CHECK ((level = 1) = (parent_id IS NULL)),
  UNIQUE (parent_id, name)
);
CREATE INDEX regions_boundary_gix ON regions USING GIST (boundary);

CREATE TABLE categories (
  id          INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  parent_id   INTEGER REFERENCES categories(id) ON DELETE RESTRICT,
  slug        TEXT NOT NULL UNIQUE,
  name        TEXT NOT NULL,
  icon        TEXT,
  fields      JSONB NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(fields) = 'array'), -- нэмэлт талбарын тодорхойлолт
  has_condition BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order  INTEGER NOT NULL DEFAULT 0,
  is_active   BOOLEAN NOT NULL DEFAULT TRUE
);
CREATE INDEX categories_parent_idx ON categories (parent_id, sort_order);
