/**
 * The pilot (PLAN §13 phase 6, §14 «Хоосон сайт»): while it runs, listings go up only in the pilot area and
 * categories, so the first people find each other. Set in .env (PILOT_REGION_CODES, PILOT_CATEGORY_SLUGS);
 * widening it is a config change. Free listings are open in every category.
 */
const { env } = require('../../config/env');
const { unprocessable } = require('../../core/errors');
const regionsRepo = require('../regions/repo');
const categoriesRepo = require('../categories/repo');

const inArea = (codes, row) => [row?.code, row?.parent_code].some((c) => c && codes.some((p) => c === p || c.startsWith(`${p}.`)));

const checkArea = async (db, regionId) => {
  const codes = env().pilot.regionCodes;
  if (codes.length === 0) return;
  if (!inArea(codes, await regionsRepo.codesOf(db, regionId))) {
    const names = (await regionsRepo.byCodes(db, codes)).map((r) => r.name).join(', ');
    const message = `Туршилтын үед зөвхөн ${names || 'сонгосон газарт'} зар тавина`;
    throw unprocessable(message, 'PILOT_AREA_ONLY', { fields: { place: message } });
  }
};

const checkCategory = async (db, categoryId, isFree) => {
  const slugs = env().pilot.categorySlugs;
  if (slugs.length === 0 || isFree) return;
  const row = await categoriesRepo.slugsOf(db, categoryId);
  if (!row || ![row.slug, row.root_slug].some((s) => slugs.includes(s))) {
    const message = 'Туршилтын үед энэ ангилалд зар тавихгүй. Үнэгүй өгөх бол болно';
    throw unprocessable(message, 'PILOT_CATEGORY_ONLY', { fields: { categoryId: message } });
  }
};

let cached = null;
/** For GET /config: what the screens say about the pilot (cached 5 min). Null when there is no limit. */
const describe = async (db) => {
  const { regionCodes, categorySlugs } = env().pilot;
  if (regionCodes.length === 0 && categorySlugs.length === 0) return null;
  if (cached && cached.at > Date.now() - 300000) return cached.value;
  const value = {
    regions: (await regionsRepo.byCodes(db, regionCodes)).map((r) => ({ id: String(r.id), name: r.name })),
    categories: await categoriesRepo.namesBySlugs(db, categorySlugs),
  };
  cached = { at: Date.now(), value };
  return value;
};

module.exports = { checkArea, checkCategory, describe };
