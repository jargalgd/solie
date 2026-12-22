/**
 * One pass of the worker, testable without the process loop: queue the scheduled jobs that are due next, then
 * claim due jobs and run their handlers. worker.js calls runOnce in a loop. Adapted from Webmix core/worker.js
 * (no domain events, no tenant).
 */
const { claimJobs, completeJob, failJob, enqueue } = require('./jobs');
const { nextUbTime, ubDate, now } = require('./clock');

const JOB_TIMEOUT_MS = 5 * 60 * 1000;   // shorter than STALE_MINUTES, so a timed-out job is not also taken again

/** Scheduled jobs (PLAN §6.6), Ulaanbaatar time: daily at hour:minute, or every N minutes. */
const SCHEDULE = [
  { type: 'offers_expire', everyMinutes: 10 },
  { type: 'files_cleanup', hour: 3, minute: 0 },
  { type: 'chat_images_cleanup', hour: 3, minute: 0 },
  { type: 'messages_cleanup', hour: 3, minute: 0 },
  { type: 'deals_remind', hour: 10, minute: 0 },
  { type: 'rows_cleanup', hour: 4, minute: 0 },
  { type: 'nearby_digest', hour: 18, minute: 0 },
];

const withTimeout = (promise, ms, what) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error(`${what}: timed out after ${ms}ms`)), ms);
  promise.then((v) => { clearTimeout(timer); resolve(v); }, (e) => { clearTimeout(timer); reject(e); });
});

/**
 * Each scheduled job's next run is queued once: the unique key carries the date of that run, and the unique index
 * only covers queued / running jobs, so after it is done the next one (tomorrow's key) can be queued.
 */
const queueScheduled = async (client, from = now()) => {
  for (const item of SCHEDULE) {
    if (item.everyMinutes) {
      // the next whole slot (…:00, :10, :20 …); its time is the key
      const step = item.everyMinutes * 60000;
      const runAt = new Date((Math.floor(from.getTime() / step) + 1) * step);
      await enqueue(client, { type: item.type, runAt, uniqueKey: `${item.type}:${runAt.toISOString().slice(0, 16)}`, maxAttempts: 3 });
      continue;
    }
    const runAt = nextUbTime(item.hour, item.minute, from);
    await enqueue(client, { type: item.type, runAt, uniqueKey: `${item.type}:${ubDate(runAt)}`, maxAttempts: 3 });
  }
};

/** Claims and runs due jobs one by one; a missing handler is a failure like any other. */
const runJobs = async (client, { handlers, limit = 10, log = () => {}, timeoutMs = JOB_TIMEOUT_MS }) => {
  const jobs = await claimJobs(client, { limit });
  let done = 0;
  let failed = 0;
  for (const job of jobs) {
    const handler = handlers[job.type];
    try {
      if (typeof handler !== 'function') throw new Error(`no handler for job type "${job.type}"`);
      await withTimeout(Promise.resolve(handler(job.payload, { client, job })), timeoutMs, job.type);
      await completeJob(client, job.id);
      done += 1;
    } catch (error) {
      failed += 1;
      const { dead, retryInMinutes } = await failJob(client, job, error);
      log(`job ${job.id} ${job.type} failed (${job.attempts}/${job.maxAttempts}): ${error.message}${dead ? ' — failed' : ` — retry in ${retryInMinutes} min`}`);
    }
  }
  return { claimed: jobs.length, done, failed };
};

const runOnce = async (client, { handlers, log, schedule = true, timeoutMs }) => {
  if (schedule) await queueScheduled(client);
  return runJobs(client, { handlers, log, timeoutMs });
};

module.exports = { runOnce, runJobs, queueScheduled, SCHEDULE, JOB_TIMEOUT_MS };
