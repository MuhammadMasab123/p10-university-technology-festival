// Pure Task 3 rules (no database), unit-tested directly. Money is integer PKR.

// Round to nearest integer, halves up (amounts here are never negative).
function roundHalfUp(x) {
  return Math.floor(x + 0.5 + 1e-9);
}

// 15% discount when confirmation is strictly before the midpoint of the
// registration window [openingAt, closingAt). Charge rounded halves up.
function invoiceCharge(fee, confirmedAt, openingAt, closingAt) {
  const midpoint = (new Date(openingAt).getTime() + new Date(closingAt).getTime()) / 2;
  const discounted = new Date(confirmedAt).getTime() < midpoint;
  const charge = discounted ? roundHalfUp(fee * 0.85) : fee;
  return {
    originalFee: fee,
    discountPercent: discounted ? 15 : 0,
    discountAmount: fee - charge,
    charge
  };
}

// Workshop: one seat per advertised place. Competition: 5 seats per team it
// can admit, regardless of current enrollment.
function venueSeatsNeeded(event) {
  return event.format === 'Competition' ? 5 * event.capacity : event.capacity;
}

// Half-open sessions: back-to-back (aEnd === bStart) is not an overlap.
function overlaps(aStart, aEnd, bStart, bEnd) {
  return aStart < bEnd && bStart < aEnd;
}

// Sessions on the hour/half hour between 09:00 (540) and 18:00 (1080)
// Pakistan time, positive duration. Minutes from midnight.
function validSession(startMin, endMin) {
  return Number.isInteger(startMin) && Number.isInteger(endMin)
    && startMin >= 540 && endMin <= 1080
    && startMin % 30 === 0 && endMin % 30 === 0
    && endMin > startMin;
}

function requiredPresent(rosterSize) {
  return Math.ceil(0.75 * rosterSize);
}

// Captain present and at least 75% of the submitted roster present
// (captain counted once, required headcount rounded up).
function qualification(rosterSize, presentCount, captainPresent) {
  return Boolean(captainPresent) && presentCount >= requiredPresent(rosterSize);
}

// Display rounding: two decimals, halves up, as a string.
function display2(x) {
  return (roundHalfUp(x * 100) / 100).toFixed(2);
}

const WEIGHTS = { design: 0.20, execution: 0.45, impact: 0.35 };

// teams: [{entry, teamName, sequence, designAvg, executionAvg, impactAvg}]
// Rank by descending unrounded total, then higher unrounded Execution
// average, then earlier original entry submission order (sequence).
function computeRankings(teams) {
  const scored = teams.map((t) => ({
    ...t,
    total: WEIGHTS.design * t.designAvg
      + WEIGHTS.execution * t.executionAvg
      + WEIGHTS.impact * t.impactAvg
  }));
  scored.sort((a, b) => (b.total - a.total)
    || (b.executionAvg - a.executionAvg)
    || (a.sequence - b.sequence));
  return scored.map((t, i) => ({
    entry: t.entry,
    teamName: t.teamName,
    rank: i + 1,
    total: t.total,
    designAvg: t.designAvg,
    executionAvg: t.executionAvg,
    impactAvg: t.impactAvg,
    sequence: t.sequence,
    totalDisplay: display2(t.total),
    designDisplay: display2(t.designAvg),
    executionDisplay: display2(t.executionAvg),
    impactDisplay: display2(t.impactAvg)
  }));
}

// Refund entitlement as a percentage of the verified amount, halves up.
function refundAmount(verifiedAmount, percent) {
  return roundHalfUp((verifiedAmount * percent) / 100);
}
const voluntaryRefund = (verifiedAmount) => refundAmount(verifiedAmount, 80);
const fullRefund = (verifiedAmount) => refundAmount(verifiedAmount, 100);

module.exports = {
  roundHalfUp, invoiceCharge, venueSeatsNeeded, overlaps, validSession,
  requiredPresent, qualification, display2, WEIGHTS, computeRankings,
  refundAmount, voluntaryRefund, fullRefund
};
