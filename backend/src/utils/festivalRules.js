// Pure festival rules (no database) so they can be unit-tested directly.
// All instants are JavaScript Dates. Display/input use Asia/Karachi wall time;
// Pakistan is UTC+05:00 year-round (no daylight saving).
const KARACHI_OFFSET_MS = 5 * 60 * 60 * 1000;

function truncateToMinute(date) {
  const d = new Date(date);
  d.setSeconds(0, 0);
  return d;
}

function hasMinutePrecision(date) {
  const d = new Date(date);
  return d.getSeconds() === 0 && d.getMilliseconds() === 0;
}

// Calendar date (YYYY-MM-DD) that an instant falls on in Asia/Karachi.
function karachiDateKey(date) {
  const shifted = new Date(new Date(date).getTime() + KARACHI_OFFSET_MS);
  return shifted.toISOString().slice(0, 10);
}

// Instant of 00:00 Asia/Karachi on the given YYYY-MM-DD calendar date.
function karachiMidnight(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d) - KARACHI_OFFSET_MS);
}

// Instant of a Karachi wall-clock date/time.
function karachiDateTime(dateKey, hour = 0, minute = 0) {
  return new Date(karachiMidnight(dateKey).getTime() + (hour * 60 + minute) * 60000);
}

function addDaysToDateKey(dateKey, days) {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

// The three consecutive festival calendar dates starting at firstDateKey.
function festivalDates(firstDateKey) {
  return [0, 1, 2].map((i) => addDaysToDateKey(firstDateKey, i));
}

// Registration state of a published event, derived from the stored clock.
// Upcoming: clock < opening. Open: opening <= clock < closing. Closed: clock >= closing.
function deriveState(event, clock) {
  if (event.status !== 'published') return 'Draft';
  const now = new Date(clock).getTime();
  if (now < new Date(event.openingAt).getTime()) return 'Upcoming';
  if (now < new Date(event.closingAt).getTime()) return 'Open';
  return 'Closed';
}

function validateEventWindow(openingAt, closingAt, firstDateKey) {
  const opening = new Date(openingAt);
  const closing = new Date(closingAt);
  if (Number.isNaN(opening.getTime()) || Number.isNaN(closing.getTime())) {
    return 'Opening and closing times must be valid dates and times';
  }
  if (!hasMinutePrecision(opening) || !hasMinutePrecision(closing)) {
    return 'Opening and closing times must use one-minute precision';
  }
  if (!(opening < closing)) return 'Opening time must be before closing time';
  if (!(closing < karachiMidnight(firstDateKey))) {
    return 'Closing time must be strictly before 00:00 on the first festival date (Asia/Karachi)';
  }
  return null;
}

// Half-open windows [opening, closing): touching at a closing time is not an overlap.
function windowsOverlap(a, b) {
  return new Date(a.openingAt) < new Date(b.closingAt)
    && new Date(b.openingAt) < new Date(a.closingAt);
}

// Assigned constraint: among published competitions with the same entry fee,
// at most two registration windows may be open at any one instant.
// Workshops are exempt. `others` must be the other published competitions.
function violatesPublicationConstraint(candidate, others) {
  if (candidate.format !== 'Competition') return false;
  const sameFee = others.filter(
    (e) => e.format === 'Competition'
      && e.status === 'published'
      && Number(e.entryFee) === Number(candidate.entryFee)
      && windowsOverlap(candidate, e)
  );
  if (sameFee.length < 2) return false;
  // Check every instant where the overlapping count can change inside the
  // candidate window: its opening and each other window's opening.
  const instants = [new Date(candidate.openingAt).getTime()];
  for (const e of sameFee) {
    const t = new Date(e.openingAt).getTime();
    if (t > instants[0] && t < new Date(candidate.closingAt).getTime()) instants.push(t);
  }
  return instants.some((t) => sameFee.filter(
    (e) => new Date(e.openingAt).getTime() <= t && t < new Date(e.closingAt).getTime()
  ).length >= 2);
}

function compareCodes(a, b) {
  // Compare codes as text (not numerically).
  return a.code < b.code ? -1 : a.code > b.code ? 1 : 0;
}

const STATE_ORDER = { Upcoming: 0, Closed: 1, Open: 2, Draft: 3 };

// Catalog ordering. Default: Upcoming, Closed, Open; within a state earliest
// closing first; equal closing times by code ascending as text.
// Explicit fee/closing sorts replace state grouping; ties by code ascending.
function sortCatalog(events, clock, sort = 'default') {
  const list = events.map((e) => ({ ...e, state: e.state || deriveState(e, clock) }));
  const byClosingThenCode = (a, b) =>
    (new Date(a.closingAt) - new Date(b.closingAt)) || compareCodes(a, b);
  switch (sort) {
    case 'fee-asc':
      return list.sort((a, b) => (a.entryFee - b.entryFee) || compareCodes(a, b));
    case 'fee-desc':
      return list.sort((a, b) => (b.entryFee - a.entryFee) || compareCodes(a, b));
    case 'closing-asc':
      return list.sort(byClosingThenCode);
    case 'closing-desc':
      return list.sort((a, b) =>
        (new Date(b.closingAt) - new Date(a.closingAt)) || compareCodes(a, b));
    default:
      return list.sort((a, b) =>
        (STATE_ORDER[a.state] - STATE_ORDER[b.state]) || byClosingThenCode(a, b));
  }
}

// Home: up to three published events closing strictly after the clock,
// earliest closing first, code ascending as text on ties.
function nextDeadlines(events, clock, limit = 3) {
  const now = new Date(clock).getTime();
  return events
    .filter((e) => e.status === 'published' && new Date(e.closingAt).getTime() > now)
    .sort((a, b) => (new Date(a.closingAt) - new Date(b.closingAt)) || compareCodes(a, b))
    .slice(0, limit);
}

function isValidClockAdvance(currentClock, nextClock) {
  return hasMinutePrecision(nextClock)
    && new Date(nextClock).getTime() > new Date(currentClock).getTime();
}

module.exports = {
  KARACHI_OFFSET_MS,
  truncateToMinute,
  hasMinutePrecision,
  karachiDateKey,
  karachiMidnight,
  karachiDateTime,
  addDaysToDateKey,
  festivalDates,
  deriveState,
  validateEventWindow,
  windowsOverlap,
  violatesPublicationConstraint,
  compareCodes,
  sortCatalog,
  nextDeadlines,
  isValidClockAdvance
};
