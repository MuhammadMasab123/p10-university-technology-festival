// Pure Task 2 rules, unit-tested directly.
const DIVISION_RANK = { B: 0, C: 1, A: 2 };
const MAX_CONFIRMED = 3;
const MAX_TEAM = 5;
const MIN_TEAM = 3;

function compareWaiting(a, b) {
  return (DIVISION_RANK[a.division] - DIVISION_RANK[b.division])
    || (a.sequence - b.sequence);
}
function sortWaiting(entries) { return [...entries].sort(compareWaiting); }

// counts: Map/object userId -> confirmed entries held.
function blockingMembers(entry, counts) {
  const get = (id) => (counts instanceof Map ? counts.get(String(id)) : counts[String(id)]) || 0;
  return entry.roster.filter((m) => get(m.user) >= MAX_CONFIRMED);
}
function isEligible(entry, counts) { return blockingMembers(entry, counts).length === 0; }

// Settlement precedence among open events with vacancies: earliest closing,
// ties ascending event code as text.
function compareSettlementEvents(a, b) {
  return (new Date(a.closingAt) - new Date(b.closingAt))
    || (a.code < b.code ? -1 : a.code > b.code ? 1 : 0);
}
function remainingAllowance(confirmedCount) {
  return Math.max(0, MAX_CONFIRMED - confirmedCount);
}
module.exports = {
  DIVISION_RANK, MAX_CONFIRMED, MAX_TEAM, MIN_TEAM,
  compareWaiting, sortWaiting, blockingMembers, isEligible,
  compareSettlementEvents, remainingAllowance
};
