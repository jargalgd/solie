/**
 * A small JSON-lines logger. PLAN §10: no phone numbers, codes, tokens, coordinates or chat text in logs.
 * Keys that may carry them are dropped before anything is written; callers still log ids, not contents.
 */
const SECRET_KEYS = /^(phone|email|code|token|accesstoken|refreshtoken|password|authorization|cookie|lat|lng|point|body|text|target)$/i;

const clean = (value, depth = 0) => {
  if (value === null || typeof value !== 'object' || depth > 3) return value;
  if (value instanceof Error) return { name: value.name, message: value.message, code: value.code };
  if (Array.isArray(value)) return value.map((v) => clean(v, depth + 1));
  const out = {};
  for (const [key, v] of Object.entries(value)) out[key] = SECRET_KEYS.test(key) ? '[hidden]' : clean(v, depth + 1);
  return out;
};

let quiet = false;
/** Tests: silence info lines (errors still print). */
const setQuiet = (value) => { quiet = Boolean(value); };

const write = (level, message, meta) => {
  if (quiet && level === 'info') return;
  const line = JSON.stringify({ t: new Date().toISOString(), level, msg: message, ...(meta ? clean(meta) : {}) });
  if (level === 'error') console.error(line);
  else console.log(line);
};

module.exports = {
  info: (message, meta) => write('info', message, meta),
  warn: (message, meta) => write('warn', message, meta),
  error: (message, meta) => write('error', message, meta),
  clean,
  setQuiet,
};
