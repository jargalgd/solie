/**
 * Regions (PLAN §5.2) from seeds/data/regions.json (built by scripts/build-regions.js from HDX COD-AB): the capital and
 * 21 aimags, 9 districts and 330 soums, with centre points and boundaries. Upserts by P-code; is_active of an
 * existing row is left as the admin set it. Safe to run twice.
 */
const path = require('path');
const fs = require('fs');

const DATA = path.join(__dirname, 'data', 'regions.json');

const load = () => JSON.parse(fs.readFileSync(DATA, 'utf8'));

const seed = async (client) => {
  const { regions } = load();
  let sort = 0;
  for (const r of regions) {
    sort += 10;
    await client.query(
      `INSERT INTO regions (parent_id, level, kind, code, name, center, boundary, sort_order)
       VALUES (
         (SELECT id FROM regions WHERE code = $1), $2, $3, $4, $5,
         ST_SetSRID(ST_MakePoint($6::float8, $7::float8), 4326)::geography,
         ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON($8), 4326)),
         $9)
       ON CONFLICT (code) DO UPDATE SET
         parent_id = EXCLUDED.parent_id, level = EXCLUDED.level, kind = EXCLUDED.kind, name = EXCLUDED.name,
         center = EXCLUDED.center, boundary = EXCLUDED.boundary, sort_order = EXCLUDED.sort_order`,
      [r.parent, r.level, r.kind, r.code, r.name, r.center[0], r.center[1],
        JSON.stringify({ type: 'MultiPolygon', coordinates: r.boundary }), sort],
    );
  }
  return { regions: regions.length };
};

module.exports = { seed, load };
