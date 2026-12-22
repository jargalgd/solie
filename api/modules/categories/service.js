/**
 * Categories: the tree for screens (cached a minute: it changes only when the admin edits it) and the check of a
 * listing's extra fields against its category's definition (PLAN §5.1: definitions in categories.fields, values
 * in listings.attrs).
 */
const { getPool } = require('../../config/db');
const { badRequest } = require('../../core/errors');
const repo = require('./repo');

const TTL_MS = 60 * 1000;
let cache = null;

const toNode = (row) => ({
  id: String(row.id),
  slug: row.slug,
  name: row.name,
  icon: row.icon,
  hasCondition: row.has_condition,
  fields: row.fields,
});

/** [{ id, slug, name, icon, children: [{ id, slug, name, fields, hasCondition }] }] */
const tree = async () => {
  if (cache && cache.at > Date.now() - TTL_MS) return cache.value;
  const rows = await repo.listActive(getPool());
  const roots = rows.filter((r) => r.parent_id === null).map((r) => ({ ...toNode(r), children: [] }));
  const byId = new Map(roots.map((r) => [r.id, r]));
  for (const row of rows) {
    if (row.parent_id !== null) byId.get(String(row.parent_id))?.children.push(toNode(row));
  }
  const value = roots.filter((r) => r.children.length);
  cache = { at: Date.now(), value };
  return value;
};

const clearCache = () => { cache = null; };

const fieldError = (key, message) => badRequest('Нэмэлт мэдээлэл буруу байна', 'VALIDATION', { fields: { [`attrs.${key}`]: message } });

/**
 * The listing's attrs checked and cleaned against `fields`: unknown keys dropped, numbers as numbers, select values
 * from their list, required ones present. Throws 400 VALIDATION naming the field.
 */
const cleanAttrs = (fields, attrs = {}) => {
  const out = {};
  for (const field of fields || []) {
    const raw = attrs?.[field.key];
    const empty = raw === undefined || raw === null || String(raw).trim() === '';
    if (empty) {
      if (field.required) throw fieldError(field.key, `${field.label} заавал`);
      continue;
    }
    if (field.type === 'number') {
      const n = Number(raw);
      if (!Number.isFinite(n)) throw fieldError(field.key, `${field.label} тоо байна`);
      if (field.min !== undefined && n < field.min) throw fieldError(field.key, `${field.label} ${field.min}-аас бага биш`);
      if (field.max !== undefined && n > field.max) throw fieldError(field.key, `${field.label} ${field.max}-аас их биш`);
      out[field.key] = n;
    } else if (field.type === 'select') {
      const value = String(raw);
      if (!field.options.includes(value)) throw fieldError(field.key, `${field.label}: жагсаалтаас сонгоно уу`);
      out[field.key] = value;
    } else {
      const value = String(raw).trim().slice(0, 60);
      if (/[<>]/.test(value)) throw fieldError(field.key, `${field.label}: < > ашиглахгүй`);
      out[field.key] = value;
    }
  }
  return out;
};

module.exports = { tree, clearCache, cleanAttrs, findPostable: (id) => repo.findPostable(getPool(), id) };
