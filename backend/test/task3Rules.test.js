const test = require('node:test');
const assert = require('node:assert');
const {
  roundHalfUp, invoiceCharge, venueSeatsNeeded, overlaps, validSession,
  requiredPresent, qualification, display2, computeRankings,
  refundAmount, voluntaryRefund, fullRefund
} = require('../src/utils/task3Rules');

test('roundHalfUp: halves up, others nearest', () => {
  assert.strictEqual(roundHalfUp(2.5), 3);
  assert.strictEqual(roundHalfUp(2.49), 2);
  assert.strictEqual(roundHalfUp(0.5), 1);
  assert.strictEqual(roundHalfUp(849.15), 849);
});

test('invoiceCharge: 15% strictly before midpoint, not at midpoint', () => {
  const open = new Date('2027-01-01T00:00:00Z');
  const close = new Date('2027-01-11T00:00:00Z'); // midpoint Jan 6 00:00
  const before = invoiceCharge(1000, new Date('2027-01-05T23:59:00Z'), open, close);
  assert.deepStrictEqual(before, {
    originalFee: 1000, discountPercent: 15, discountAmount: 150, charge: 850
  });
  const atMid = invoiceCharge(1000, new Date('2027-01-06T00:00:00Z'), open, close);
  assert.strictEqual(atMid.discountPercent, 0);
  assert.strictEqual(atMid.charge, 1000);
  const after = invoiceCharge(1000, new Date('2027-01-09T00:00:00Z'), open, close);
  assert.strictEqual(after.charge, 1000);
  // Rounding halves up: 999 * 0.85 = 849.15 -> 849; 1050*0.85=892.5 -> 893
  assert.strictEqual(invoiceCharge(999, open, open, close).charge, 849);
  assert.strictEqual(invoiceCharge(1050, open, open, close).charge, 893);
  assert.strictEqual(invoiceCharge(0, open, open, close).charge, 0);
});

test('venueSeatsNeeded: workshop capacity, competition 5 per team', () => {
  assert.strictEqual(venueSeatsNeeded({ format: 'Workshop', capacity: 26 }), 26);
  assert.strictEqual(venueSeatsNeeded({ format: 'Competition', capacity: 26 }), 130);
  assert.strictEqual(venueSeatsNeeded({ format: 'Competition', capacity: 20 }), 100);
});

test('overlaps: back-to-back permitted', () => {
  assert.strictEqual(overlaps(540, 600, 600, 660), false);
  assert.strictEqual(overlaps(600, 660, 540, 600), false);
  assert.strictEqual(overlaps(540, 630, 600, 660), true);
  assert.strictEqual(overlaps(540, 720, 600, 660), true);
  assert.strictEqual(overlaps(540, 600, 660, 720), false);
});

test('validSession: 09:00-18:00, half-hour steps, positive duration', () => {
  assert.strictEqual(validSession(540, 1080), true);
  assert.strictEqual(validSession(570, 600), true);
  assert.strictEqual(validSession(510, 600), false); // before 09:00
  assert.strictEqual(validSession(540, 1110), false); // after 18:00
  assert.strictEqual(validSession(545, 600), false); // not half hour
  assert.strictEqual(validSession(600, 600), false); // zero duration
  assert.strictEqual(validSession(660, 600), false); // negative
  assert.strictEqual(validSession(540.5, 600), false);
});

test('qualification: captain plus ceil(75%) of roster', () => {
  assert.strictEqual(requiredPresent(3), 3);
  assert.strictEqual(requiredPresent(4), 3);
  assert.strictEqual(requiredPresent(5), 4);
  assert.strictEqual(qualification(5, 4, true), true);
  assert.strictEqual(qualification(5, 3, true), false);
  assert.strictEqual(qualification(5, 5, false), false); // captain absent
  assert.strictEqual(qualification(4, 3, true), true);
  assert.strictEqual(qualification(3, 3, true), true);
  assert.strictEqual(qualification(3, 2, true), false);
});

test('display2: two decimals, halves up', () => {
  assert.strictEqual(display2(80), '80.00');
  assert.strictEqual(display2(80.005), '80.01');
  assert.strictEqual(display2(80.004), '80.00');
  assert.strictEqual(display2(83.333333), '83.33');
  assert.strictEqual(display2(83.335), '83.34');
});

test('computeRankings: weights 20/45/35, tie execution then sequence', () => {
  const rankings = computeRankings([
    { entry: 'e1', teamName: 'One', sequence: 1, designAvg: 80, executionAvg: 80, impactAvg: 80 },
    { entry: 'e2', teamName: 'Two', sequence: 2, designAvg: 100, executionAvg: 100, impactAvg: 100 },
    { entry: 'e3', teamName: 'Three', sequence: 3, designAvg: 60, executionAvg: 60, impactAvg: 60 }
  ]);
  assert.deepStrictEqual(rankings.map((r) => [r.entry, r.rank]),
    [['e2', 1], ['e1', 2], ['e3', 3]]);
  assert.strictEqual(rankings[0].total, 100);
  assert.strictEqual(rankings[0].totalDisplay, '100.00');

  // Equal totals: higher execution average wins.
  // A: .2*100+.45*60+.35*60 = 68 ; B: .2*50+.45*80+.35*62.857.. ~ 68
  const tie = computeRankings([
    { entry: 'a', teamName: 'A', sequence: 1, designAvg: 100, executionAvg: 60, impactAvg: 60 },
    { entry: 'b', teamName: 'B', sequence: 2, designAvg: 50, executionAvg: 80, impactAvg: 68 / 0.35 - 0.2 * 50 / 0.35 - 0.45 * 80 / 0.35 }
  ]);
  assert.ok(Math.abs(tie[0].total - tie[1].total) < 1e-9);
  assert.strictEqual(tie[0].entry, 'b'); // execution 80 > 60

  // Identical scores: earlier sequence wins; ranks consecutive from 1.
  const seq = computeRankings([
    { entry: 'late', teamName: 'L', sequence: 9, designAvg: 70, executionAvg: 70, impactAvg: 70 },
    { entry: 'early', teamName: 'E', sequence: 4, designAvg: 70, executionAvg: 70, impactAvg: 70 }
  ]);
  assert.deepStrictEqual(seq.map((r) => [r.entry, r.rank]), [['early', 1], ['late', 2]]);
});

test('refund amounts: 80% voluntary, 100% organizer/cancellation, halves up', () => {
  assert.strictEqual(voluntaryRefund(850), 680);
  assert.strictEqual(voluntaryRefund(999), 799); // 799.2
  assert.strictEqual(voluntaryRefund(105), 84);
  assert.strictEqual(refundAmount(106, 80), 85); // 84.8 -> 85
  assert.strictEqual(fullRefund(850), 850);
  assert.strictEqual(voluntaryRefund(0), 0);
});
