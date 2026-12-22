/**
 * Every admin step goes into audit_logs (PLAN §10), in the same transaction as the change itself.
 * `detail` holds ids and short reasons only: never phone numbers, codes, tokens or chat text.
 */
const audit = (db, { actorId, action, targetType, targetId = null, detail = {} }) => db.query(
  `INSERT INTO audit_logs (actor_id, action, target_type, target_id, detail) VALUES ($1, $2, $3, $4, $5)`,
  [actorId, action, targetType, targetId, JSON.stringify(detail)],
);

module.exports = { audit };
