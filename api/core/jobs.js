/**
 * The job queue in PostgreSQL (PLAN §3, §6.6). enqueue() inside the request's transaction, so a saved row and its
 * job commit together. The worker claims due jobs with SKIP LOCKED (two workers never take the same one), runs the
 * handler, and on failure retries after 1, 5, 25, 60 minutes; after max_attempts the job is `failed` (admin sees it).
 * A job `running` for more than 10 minutes is taken again, so every handler must be safe to run twice.
 * Adapted from Webmix core/jobs.js to the `jobs` table of PLAN §7.3.
 */
const { badRequest } = require('./errors');

const TYPE = /^[a-z][a-z_]*$/;
const RETRY_MINUTES = [1, 5, 25, 60];
const STALE_MINUTES = 10;

const retryDelayMinutes = (attempts) => RETRY_MINUTES[Math.min(Math.max(attempts - 1, 0), RETRY_MINUTES.length - 1)];

/**
 * @param {import('pg').ClientBase} client
 * @param {{ type: string, payload?: object, runAt?: Date, uniqueKey?: string, maxAttempts?: number }} job
 * @returns {Promise<{ id: string|null }>} id null when a queued / running job already has this uniqueKey
 */
const enqueue = async (client, { type, payload = {}, runAt = null, uniqueKey = null, maxAttempts = 5 }) => {
  if (!TYPE.test(String(type || ''))) throw badRequest(`Unknown job type: ${type}`, 'JOB_TYPE_INVALID');
  const result = await client.query(
    `INSERT INTO jobs (type, payload, run_at, unique_key, max_attempts)
     VALUES ($1, $2, COALESCE($3::timestamptz, now()), $4, $5)
     ON CONFLICT (unique_key) WHERE status IN ('queued','running') DO NOTHING
     RETURNING id`,
    [type, JSON.stringify(payload), runAt, uniqueKey, Math.max(1, Number(maxAttempts) || 5)],
  );
  return { id: result.rows[0]?.id ?? null };
};

/** Up to `limit` due jobs, now `running`. A job stuck in `running` past STALE_MINUTES counts as due. */
const claimJobs = async (client, { limit = 10 } = {}) => {
  const result = await client.query(
    `UPDATE jobs SET status = 'running', locked_at = now(), attempts = attempts + 1
     WHERE id IN (
       SELECT id FROM jobs
       WHERE (status = 'queued' AND run_at <= now())
          OR (status = 'running' AND locked_at < now() - ($2::int * INTERVAL '1 minute'))
       ORDER BY run_at, id
       LIMIT $1
       FOR UPDATE SKIP LOCKED
     )
     RETURNING id, type, payload, attempts, max_attempts`,
    [limit, STALE_MINUTES],
  );
  return result.rows.map((row) => ({
    id: row.id, type: row.type, payload: row.payload || {}, attempts: Number(row.attempts), maxAttempts: Number(row.max_attempts),
  }));
};

const completeJob = (client, id) => client.query(
  "UPDATE jobs SET status = 'done', finished_at = now(), locked_at = NULL, last_error = NULL WHERE id = $1",
  [id],
);

/** Schedules the retry, or marks the job `failed` after its last attempt. */
const failJob = async (client, job, error) => {
  const message = String(error?.message || error || 'failed').slice(0, 2000);
  const dead = job.attempts >= job.maxAttempts;
  const delay = retryDelayMinutes(job.attempts);
  await client.query(
    `UPDATE jobs SET last_error = $2, locked_at = NULL,
       status = CASE WHEN $3 THEN 'failed' ELSE 'queued' END,
       run_at = CASE WHEN $3 THEN run_at ELSE now() + ($4::int * INTERVAL '1 minute') END,
       finished_at = CASE WHEN $3 THEN now() ELSE NULL END
     WHERE id = $1`,
    [job.id, message, dead, delay],
  );
  return { dead, retryInMinutes: dead ? null : delay };
};

/** Removes a key from a job's payload (e.g. a sent code, so the table does not keep it). */
const forgetPayloadKey = (client, id, key) => client.query('UPDATE jobs SET payload = payload - $2 WHERE id = $1', [id, key]);

module.exports = { enqueue, claimJobs, completeJob, failJob, forgetPayloadKey, retryDelayMinutes, RETRY_MINUTES, STALE_MINUTES };
