/**
 * rows_cleanup (nightly, 04:00 Ulaanbaatar, PLAN §6.6): rows nobody needs any more.
 *   otps a day past expiry · sessions closed or expired a week ago · idempotency keys older than a day ·
 *   finished jobs older than a week (failed ones stay 30 days for the admin to look at) · search counts after 30 days
 */
module.exports = async (_payload, { client }) => {
  const counts = {};
  const run = async (name, sql) => { counts[name] = (await client.query(sql)).rowCount; };
  await run('otps', "DELETE FROM otps WHERE expires_at < now() - INTERVAL '1 day'");
  await run('sessions', `DELETE FROM sessions
    WHERE (revoked_at IS NOT NULL AND revoked_at < now() - INTERVAL '7 days') OR expires_at < now() - INTERVAL '7 days'`);
  await run('idempotency', "DELETE FROM idempotency_keys WHERE created_at < now() - INTERVAL '24 hours'");
  await run('jobs', `DELETE FROM jobs
    WHERE (status = 'done' AND finished_at < now() - INTERVAL '7 days')
       OR (status = 'failed' AND finished_at < now() - INTERVAL '30 days')`);
  await run('search_hits', "DELETE FROM search_hits WHERE day < current_date - 30");
  return counts;
};
