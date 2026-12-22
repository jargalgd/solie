#!/usr/bin/env node
/**
 * node scripts/build-regions.js <dir with COD-AB GeoJSON>
 *
 * Turns HDX «Mongolia – Subnational Administrative Boundaries» (COD-AB, source: National Statistical Office of
 * Mongolia, licence CC BY-IGO — Solie must credit it) into seeds/data/regions.json: levels 1 and 2 with P-code,
 * Cyrillic name, centre point and boundary (coordinates rounded to 5 decimals, ~1 m). Names come from the data,
 * never from memory (PLAN §5.2). Khoroo / bag (level 3) are not in COD-AB and are added separately.
 */
const fs = require('fs');
const path = require('path');

const dir = process.argv[2];
if (!dir) {
  console.error('usage: node scripts/build-regions.js <dir with mng_admin1.geojson, mng_admin2.geojson, mng_adminpoints.geojson>');
  process.exit(1);
}

const read = (name) => JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8')).features;
const round = (n) => Math.round(n * 1e5) / 1e5;
const roundCoords = (c) => (typeof c[0] === 'number' ? [round(c[0]), round(c[1])] : c.map(roundCoords));

const UB = 'MNG.001';
const centres = new Map(read('mng_adminpoints.geojson').map((p) => [p.properties.pcode, p.geometry.coordinates.map(round)]));

const collator = new Intl.Collator('mn');
const byName = (a, b) => collator.compare(a.name, b.name);

const level1 = read('mng_admin1.geojson').map((f) => ({
  code: f.properties.adm1_pcode,
  parent: null,
  level: 1,
  kind: f.properties.adm1_pcode === UB ? 'capital' : 'aimag',
  name: f.properties.adm1_name1,
  center: centres.get(f.properties.adm1_pcode) || null,
  boundary: roundCoords(f.geometry.coordinates),
}));
const level2 = read('mng_admin2.geojson').map((f) => ({
  code: f.properties.adm2_pcode,
  parent: f.properties.adm1_pcode,
  level: 2,
  kind: f.properties.adm1_pcode === UB ? 'district' : 'soum',
  name: f.properties.adm2_name1,
  center: centres.get(f.properties.adm2_pcode) || null,
  boundary: roundCoords(f.geometry.coordinates),
}));

const problems = [...level1, ...level2].filter((r) => !r.name || !r.center).map((r) => r.code);
if (problems.length) {
  console.error(`missing name or centre: ${problems.join(', ')}`);
  process.exit(1);
}

// the capital first, then aimags by name; inside each, by name
level1.sort((a, b) => (a.kind === 'capital' ? -1 : b.kind === 'capital' ? 1 : byName(a, b)));
const order = new Map(level1.map((r, i) => [r.code, i]));
level2.sort((a, b) => (order.get(a.parent) - order.get(b.parent)) || byName(a, b));

const out = {
  source: 'HDX COD-AB «Mongolia – Subnational Administrative Boundaries», National Statistical Office of Mongolia, CC BY-IGO',
  updated: read('mng_admin1.geojson')[0].properties.updated,
  regions: [...level1, ...level2],
};
const target = path.join(__dirname, '..', 'seeds', 'data', 'regions.json');
fs.mkdirSync(path.dirname(target), { recursive: true });
fs.writeFileSync(target, JSON.stringify(out));
console.log(`${level1.length} level 1, ${level2.length} level 2 → ${target} (${(fs.statSync(target).size / 1e6).toFixed(1)} MB)`);
