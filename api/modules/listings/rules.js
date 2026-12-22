/**
 * The checks a listing must pass, shared by create and change (PLAN §4.2, §5.1, §5.2, §6.2):
 * the category may take listings, the extra fields fit its definition, the way of giving is one of the five,
 * the place is a sum / district (a point is snapped first; without one, the district's centre, «approximately»),
 * and the search text is prepared. The database checks the way again (listings_way_ck …).
 */
const { badRequest, notFound } = require('../../core/errors');
const { snapPoint } = require('../../core/geo');
const categories = require('../categories/service');
const categoriesRepo = require('../categories/repo');
const regions = require('../regions/repo');
const places = require('../places/repo');
const { storedText, findBanned } = require('../search/service');
const pilot = require('./pilot');

const invalid = (field, message) => badRequest(message, 'VALIDATION', { fields: { [field]: message } });

/** way: 'swap' | 'swap_sale' | 'sale' | 'offers' | 'free' → the four flags (PLAN §4.2 table). */
const WAY_FLAGS = {
  swap: { isFree: false, acceptsSwap: true, acceptsSale: false, acceptsOffers: false },
  swap_sale: { isFree: false, acceptsSwap: true, acceptsSale: true, acceptsOffers: false },
  sale: { isFree: false, acceptsSwap: false, acceptsSale: true, acceptsOffers: false },
  offers: { isFree: false, acceptsSwap: false, acceptsSale: true, acceptsOffers: true },
  free: { isFree: true, acceptsSwap: false, acceptsSale: false, acceptsOffers: false },
};

const wayOf = (row) => {
  if (row.is_free) return 'free';
  if (row.accepts_swap && row.accepts_sale) return 'swap_sale';
  if (row.accepts_swap) return 'swap';
  return row.accepts_offers ? 'offers' : 'sale';
};

/** The flags and price for a way; `acceptsOffers` may be added to swap_sale. */
const checkWay = ({ way, price, acceptsOffers }) => {
  const flags = { ...WAY_FLAGS[way] };
  if (way === 'swap_sale' && acceptsOffers) flags.acceptsOffers = true;
  if (flags.isFree) return { ...flags, price: null };
  const needsPrice = flags.acceptsSale && !flags.acceptsOffers;
  if (needsPrice && !price) throw invalid('price', 'Үнээ оруулна уу');
  return { ...flags, price: price || null };
};

const checkCategory = async (db, categoryId, attrs, condition) => {
  const category = await categoriesRepo.findPostable(db, categoryId);
  if (!category) throw invalid('categoryId', 'Ангиллаа сонгоно уу');
  const clean = categories.cleanAttrs(category.fields, attrs || {});
  return { categoryId: category.id, attrs: clean, condition: category.has_condition ? condition || null : null, hasCondition: category.has_condition };
};

/** { lat, lng } | { placeId } | { regionId } → { lat, lng, regionId } with the point snapped. */
const checkPlace = async (db, userId, where) => {
  if (where.placeId) {
    const place = await places.pointOf(db, userId, where.placeId);
    if (!place) throw notFound('Хадгалсан газар олдсонгүй', 'PLACE_NOT_FOUND');
    if (!place.region_id) throw invalid('placeId', 'Энэ газрын дүүрэг тодорхойгүй байна');
    return { lat: place.lat, lng: place.lng, regionId: place.region_id };
  }
  if (where.lat !== undefined) {
    const snapped = snapPoint(where.lat, where.lng);
    // the district of the real point (the snapped one may cross a border); only the snapped one is stored
    const region = await regions.locate(db, where.lng, where.lat) || await regions.locate(db, snapped.lng, snapped.lat);
    if (!region) throw invalid('lat', 'Энэ цэг аль ч сум, дүүрэгт орохгүй байна');
    return { ...snapped, regionId: region.id };
  }
  const region = await regions.checkPlace(db, where.regionId, null);
  if (!region || region.level !== 2 || region.lat === null) throw invalid('regionId', 'Сум, дүүргээ сонгоно уу');
  return { lat: region.lat, lng: region.lng, regionId: region.id };
};

/** Everything a stored listing needs, from a full input (create, or the current row merged with a change). */
const prepare = async (db, userId, input) => {
  const category = await checkCategory(db, input.categoryId, input.attrs, input.condition);
  const way = checkWay(input);
  const place = input.place ? await checkPlace(db, userId, input.place) : input.keepPlace;
  // the pilot limits a new place or category only: a listing already up stays editable
  if (input.place) await pilot.checkArea(db, place.regionId);
  if (input.categoryChanged !== false) await pilot.checkCategory(db, category.categoryId, way.isFree);
  const body = input.body || '';
  if (await findBanned(`${input.title} ${body}`, db)) {
    throw badRequest('Энэ барааг Solie-д оруулахгүй', 'LISTING_PROHIBITED', { fields: { title: 'Хориотой бараа, үг байна' } });
  }
  const searchText = await storedText(`${input.title} ${category.attrs.brand || ''} ${category.attrs.model || ''}`, db);
  return {
    ...category, ...way, ...place, title: input.title, body, searchText,
  };
};

/** To publish: at least one picture, and the condition where the category asks for it. */
const checkPublishable = ({ imageCount, hasCondition, condition }) => {
  if (imageCount < 1) throw invalid('imageIds', 'Дор хаяж нэг зураг оруулна уу');
  if (hasCondition && !condition) throw invalid('condition', 'Барааны байдлыг сонгоно уу');
};

module.exports = { prepare, checkPublishable, checkWay, wayOf, WAY_FLAGS, invalid };
