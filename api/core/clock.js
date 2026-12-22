/**
 * Time. The database keeps UTC; people see Ulaanbaatar (UTC+8, no daylight saving) (PLAN N-11).
 * `now()` can be pinned in tests with setNow().
 */
const TIME_ZONE = 'Asia/Ulaanbaatar';
const UTC_OFFSET_MIN = 480;

let pinned = null;

const now = () => (pinned ? new Date(pinned.getTime()) : new Date());

/** Tests: pin the clock (a Date), or null to let it run. */
const setNow = (date) => { pinned = date ? new Date(date) : null; };

/** Ulaanbaatar's calendar date of `date`, as YYYY-MM-DD. */
const ubDate = (date = now()) => new Date(date.getTime() + UTC_OFFSET_MIN * 60000).toISOString().slice(0, 10);

/**
 * The next moment (strictly after `from`) when Ulaanbaatar's clock shows hour:minute. Used to schedule daily jobs.
 */
const nextUbTime = (hour, minute = 0, from = now()) => {
  const local = new Date(from.getTime() + UTC_OFFSET_MIN * 60000);
  const target = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), hour, minute) - UTC_OFFSET_MIN * 60000);
  if (target <= from) target.setUTCDate(target.getUTCDate() + 1);
  return target;
};

const serverTime = (date = now()) => ({
  now: date.toISOString(), epochMs: date.getTime(), timeZone: TIME_ZONE, utcOffsetMin: UTC_OFFSET_MIN,
});

module.exports = { TIME_ZONE, UTC_OFFSET_MIN, now, setNow, ubDate, nextUbTime, serverTime };
