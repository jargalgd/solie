/**
 * Gives a signed-up person a staff role, from the server's shell only (never over the API), and can clear a lost
 * authenticator app. Written to audit_logs with no actor.
 *   node scripts/make-admin.js --email someone@example.mn --role admin
 *   node scripts/make-admin.js --id 42 --role moderator
 *   node scripts/make-admin.js --email someone@example.mn --reset-2fa
 *   node scripts/make-admin.js --email someone@example.mn --role user      (takes the role away)
 */
require('dotenv').config({ quiet: true });
const { getPool, closePool } = require('../config/db');
const { audit } = require('../core/audit');

const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};

const main = async () => {
  const email = opt('email');
  const id = opt('id');
  const role = opt('role');
  const reset = args.includes('--reset-2fa');
  if ((!email && !id) || (!role && !reset) || (role && !['user', 'moderator', 'admin'].includes(role))) {
    console.log('usage: node scripts/make-admin.js (--email <e-mail> | --id <id>) [--role user|moderator|admin] [--reset-2fa]');
    process.exitCode = 1;
    return;
  }
  const db = getPool();
  const user = (await db.query(
    "SELECT id, role FROM users WHERE status <> 'deleted' AND (id = $1::bigint OR lower(email) = lower($2))",
    [id || null, email || null],
  )).rows[0];
  if (!user) {
    console.log('no such user (they sign up on the site first)');
    process.exitCode = 1;
    return;
  }
  if (role) {
    await db.query('UPDATE users SET role = $2 WHERE id = $1', [user.id, role]);
    await audit(db, { actorId: null, action: 'user.role', targetType: 'user', targetId: user.id, detail: { from: user.role, to: role, by: 'cli' } });
  }
  if (reset) {
    await db.query('UPDATE users SET totp_secret = NULL, totp_pending = NULL, totp_enabled_at = NULL WHERE id = $1', [user.id]);
    await db.query('UPDATE sessions SET step_up_at = NULL WHERE user_id = $1', [user.id]);
    await audit(db, { actorId: null, action: '2fa.reset', targetType: 'user', targetId: user.id, detail: { by: 'cli' } });
  }
  // a changed role starts with fresh sign-ins
  if (role && role !== user.role) await db.query('UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [user.id]);
  console.log(`user ${user.id}: ${role ? `role ${role}` : ''}${role && reset ? ', ' : ''}${reset ? '2fa cleared' : ''}`);
};

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
}).finally(() => closePool());
