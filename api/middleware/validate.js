/**
 * Input checking with zod. validate({ body, query, params }) replaces each part with the parsed value (defaults
 * filled, unknown keys dropped) or answers 400 VALIDATION with `fields`: { "phone": "…" }.
 */
const { badRequest } = require('../core/errors');

const fieldsOf = (issues) => {
  const fields = {};
  for (const issue of issues) {
    const key = issue.path.join('.') || '_';
    if (!fields[key]) fields[key] = issue.message;
  }
  return fields;
};

const validate = (schemas) => (req, _res, next) => {
  for (const part of ['params', 'query', 'body']) {
    const schema = schemas[part];
    if (!schema) continue;
    const result = schema.safeParse(req[part] ?? {});
    if (!result.success) {
      return next(badRequest('Оруулсан мэдээлэл буруу байна', 'VALIDATION', { fields: fieldsOf(result.error.issues) }));
    }
    // Express 5: req.query is a getter; keep the parsed value beside it
    if (part === 'query') req.validQuery = result.data;
    else req[part] = result.data;
  }
  return next();
};

module.exports = { validate, fieldsOf };
