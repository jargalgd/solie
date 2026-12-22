/**
 * Listing answers (PLAN §9 card, §8.1). Never a coordinate: the region's name and a distance in whole metres.
 */
const { imageUrls } = require('../images/process');
const { toPublic } = require('../users/repo');

const money = (v) => (v === null || v === undefined ? null : Number(v));

const DROP_SHOWN_MS = 30 * 24 * 3600 * 1000;
/** The higher price before a drop in the last 30 days, else null («Хямдарсан»). */
const priceBeforeOf = (row) => (row.price_before && row.price_dropped_at && row.price !== null
  && Number(row.price_before) > Number(row.price) && Date.now() - new Date(row.price_dropped_at).getTime() < DROP_SHOWN_MS
  ? Number(row.price_before) : null);

const regionOf = (row) => ({ id: String(row.region_id), name: row.region_name, parentName: row.region_parent_name });

const categoryOf = (row) => ({ id: String(row.category_id), slug: row.category_slug, name: row.category_name });

const imageOf = (img) => ({ id: String(img.id), ...imageUrls(img.file, img.width, img.height) });

/** The card in lists. */
const toCard = (row, images = [], extra = {}) => ({
  id: String(row.id),
  title: row.title,
  price: money(row.price),
  priceBefore: priceBeforeOf(row),
  isFree: row.is_free,
  acceptsSwap: row.accepts_swap,
  acceptsSale: row.accepts_sale,
  acceptsOffers: row.accepts_offers,
  condition: row.condition,
  status: row.status,
  category: categoryOf(row),
  region: regionOf(row),
  image: images[0] ? imageOf(images[0]) : null,
  imageCount: images[0]?.total !== undefined ? Number(images[0].total) : images.length,
  distanceM: row.distance_m === undefined || row.distance_m === null ? null : Math.round(Number(row.distance_m)),
  publishedAt: row.published_at,
  bumpedAt: row.bumped_at,
  ...extra,
});

/** The detail page. `viewer`: { isMine, isFavorite, distanceFrom, wantedBy, offers, myOffer, conversationId }. */
const toDetail = (row, images, owner, viewer = {}) => ({
  ...toCard(row, images),
  body: row.body,
  attrs: row.attrs,
  images: images.map(imageOf),
  approximate: row.approximate,
  owner: toPublic(owner),
  views: row.views,
  favorites: Number(row.favorites || 0),
  isMine: Boolean(viewer.isMine),
  isFavorite: Boolean(viewer.isFavorite),
  distanceFrom: viewer.distanceFrom || null,
  wantedBy: viewer.wantedBy ?? null,
  offers: viewer.offers || { pending: 0, price: 0 },
  myOffer: viewer.myOffer || null,
  conversationId: viewer.conversationId || null,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
  closedAt: row.closed_at,
});

module.exports = { toCard, toDetail, imageOf, money };
