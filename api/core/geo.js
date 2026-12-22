/**
 * Points (PLAN §5.3). Every point that is saved (a listing, Home, Work) is first snapped to a ~300 m grid, so the
 * exact spot is never written down; distances are counted from the snapped point. A "from me" search point is
 * only rounded to 3 decimals (~100 m) and never saved or logged.
 */
const LAT_STEP = 0.0027;

/** ~300 m grid, applied before saving any point. */
const snapPoint = (lat, lng) => {
  const la = Math.round(lat / LAT_STEP) * LAT_STEP;
  const lngStep = LAT_STEP / Math.cos((la * Math.PI) / 180);
  const lo = Math.round(lng / lngStep) * lngStep;
  return { lat: Number(la.toFixed(6)), lng: Number(lo.toFixed(6)) };
};

/** A search point: 3 decimals, as the browser also sends it. */
const roundPoint = (lat, lng) => ({ lat: Number(lat.toFixed(3)), lng: Number(lng.toFixed(3)) });

/** zod pieces for a point inside Mongolia's bounding box. */
const { z } = require('zod');
const OUTSIDE = 'Монголын нутагт биш';
const latSchema = z.coerce.number().min(41, OUTSIDE).max(53, OUTSIDE);
const lngSchema = z.coerce.number().min(87, OUTSIDE).max(120, OUTSIDE);
const pointSchema = z.object({ lat: latSchema, lng: lngSchema });

/** "800 м" style distances are made by the client from metres; the API only ever sends whole metres. */
const metres = (value) => (value === null || value === undefined ? null : Math.max(0, Math.round(Number(value))));

module.exports = { snapPoint, roundPoint, pointSchema, latSchema, lngSchema, metres };
