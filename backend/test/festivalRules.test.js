const test = require('node:test');
const assert = require('node:assert/strict');
const {
  deriveState, validateEventWindow, violatesPublicationConstraint,
  sortCatalog, nextDeadlines, isValidClockAdvance, karachiMidnight
} = require('../src/utils/festivalRules');

const comp = (code, entryFee, openingAt, closingAt, extra = {}) => ({
  code, title: code, format: 'Competition', entryFee,
  openingAt: new Date(openingAt), closingAt: new Date(closingAt),
  status: 'published', ...extra
});

test('state boundaries: exactly opening is Open, exactly closing is Closed', () => {
  const e = comp('A1', 100, '2027-01-01T10:00:00Z', '2027-01-03T10:00:00Z');
  assert.equal(deriveState(e, new Date('2027-01-01T09:59:00Z')), 'Upcoming');
  assert.equal(deriveState(e, new Date('2027-01-01T10:00:00Z')), 'Open');
  assert.equal(deriveState(e, new Date('2027-01-03T09:59:00Z')), 'Open');
  assert.equal(deriveState(e, new Date('2027-01-03T10:00:00Z')), 'Closed');
  assert.equal(deriveState({ ...e, status: 'draft' }, new Date('2027-01-02T00:00:00Z')), 'Draft');
});

test('closing must be strictly before 00:00 Karachi on first festival date', () => {
  // First date 2027-02-10 Karachi; midnight Karachi = 2027-02-09T19:00:00Z.
  assert.equal(karachiMidnight('2027-02-10').toISOString(), '2027-02-09T19:00:00.000Z');
  assert.equal(validateEventWindow('2027-02-01T00:00:00Z', '2027-02-09T18:59:00Z', '2027-02-10'), null);
  assert.match(validateEventWindow('2027-02-01T00:00:00Z', '2027-02-09T19:00:00Z', '2027-02-10'), /strictly before/);
  assert.match(validateEventWindow('2027-02-02T00:00:00Z', '2027-02-02T00:00:00Z', '2027-02-10'), /before closing/);
  assert.match(validateEventWindow('2027-02-01T00:00:30Z', '2027-02-02T00:00:00Z', '2027-02-10'), /one-minute/);
});

test('publication constraint: third overlapping same-fee competition rejected', () => {
  const a = comp('A1', 1000, '2027-01-01T00:00:00Z', '2027-01-10T00:00:00Z');
  const b = comp('B2', 1000, '2027-01-02T00:00:00Z', '2027-01-09T00:00:00Z');
  const c = comp('C3', 1000, '2027-01-03T00:00:00Z', '2027-01-08T00:00:00Z');
  assert.equal(violatesPublicationConstraint(b, [a]), false); // two may overlap
  assert.equal(violatesPublicationConstraint(c, [a, b]), true); // third may not
});

test('publication constraint: touching windows do not overlap', () => {
  const a = comp('A1', 1000, '2027-01-01T00:00:00Z', '2027-01-05T00:00:00Z');
  const b = comp('B2', 1000, '2027-01-01T00:00:00Z', '2027-01-05T00:00:00Z');
  const c = comp('C3', 1000, '2027-01-05T00:00:00Z', '2027-01-09T00:00:00Z');
  assert.equal(violatesPublicationConstraint(c, [a, b]), false);
});

test('publication constraint: different fee and workshops are exempt', () => {
  const a = comp('A1', 1000, '2027-01-01T00:00:00Z', '2027-01-10T00:00:00Z');
  const b = comp('B2', 1000, '2027-01-01T00:00:00Z', '2027-01-10T00:00:00Z');
  const otherFee = comp('C3', 2000, '2027-01-02T00:00:00Z', '2027-01-09T00:00:00Z');
  const workshop = { ...otherFee, code: 'W1', format: 'Workshop', entryFee: 1000 };
  assert.equal(violatesPublicationConstraint(otherFee, [a, b]), false);
  assert.equal(violatesPublicationConstraint(workshop, [a, b]), false);
});

test('publication constraint: future windows count, staggered overlaps allowed', () => {
  const a = comp('A1', 500, '2027-03-01T00:00:00Z', '2027-03-05T00:00:00Z');
  const b = comp('B2', 500, '2027-03-05T00:00:00Z', '2027-03-09T00:00:00Z');
  const spanning = comp('C3', 500, '2027-03-03T00:00:00Z', '2027-03-07T00:00:00Z');
  // Spanning overlaps a then b, but never both at one instant: allowed.
  assert.equal(violatesPublicationConstraint(spanning, [a, b]), false);
  const d = comp('D4', 500, '2027-03-04T00:00:00Z', '2027-03-06T00:00:00Z');
  assert.equal(violatesPublicationConstraint(d, [a, b, spanning]), true);
});

test('catalog default order: Upcoming, Closed, Open; closing then code text', () => {
  const clock = new Date('2027-01-05T00:00:00Z');
  const events = [
    comp('OPEN1', 100, '2027-01-01T00:00:00Z', '2027-01-09T00:00:00Z'),
    comp('CLOSED1', 100, '2026-12-01T00:00:00Z', '2027-01-02T00:00:00Z'),
    comp('UP2', 100, '2027-01-06T00:00:00Z', '2027-01-10T00:00:00Z'),
    comp('UP10', 100, '2027-01-06T00:00:00Z', '2027-01-10T00:00:00Z'),
    comp('UP1', 100, '2027-01-06T00:00:00Z', '2027-01-08T00:00:00Z')
  ];
  const codes = sortCatalog(events, clock).map((e) => e.code);
  // UP1 earliest closing; UP10 before UP2 because codes compare as text.
  assert.deepEqual(codes, ['UP1', 'UP10', 'UP2', 'CLOSED1', 'OPEN1']);
});

test('explicit fee/closing sorts replace grouping, ties by code', () => {
  const clock = new Date('2027-01-05T00:00:00Z');
  const events = [
    comp('B2', 500, '2027-01-01T00:00:00Z', '2027-01-09T00:00:00Z'),
    comp('A1', 500, '2027-01-06T00:00:00Z', '2027-01-08T00:00:00Z'),
    comp('C3', 100, '2027-01-06T00:00:00Z', '2027-01-12T00:00:00Z')
  ];
  assert.deepEqual(sortCatalog(events, clock, 'fee-asc').map((e) => e.code), ['C3', 'A1', 'B2']);
  assert.deepEqual(sortCatalog(events, clock, 'fee-desc').map((e) => e.code), ['A1', 'B2', 'C3']);
  assert.deepEqual(sortCatalog(events, clock, 'closing-asc').map((e) => e.code), ['A1', 'B2', 'C3']);
  assert.deepEqual(sortCatalog(events, clock, 'closing-desc').map((e) => e.code), ['C3', 'B2', 'A1']);
});

test('home deadlines: closing strictly after clock, earliest first, max three', () => {
  const clock = new Date('2027-01-05T00:00:00Z');
  const events = [
    comp('PAST', 100, '2027-01-01T00:00:00Z', '2027-01-05T00:00:00Z'),
    comp('D4', 100, '2027-01-01T00:00:00Z', '2027-01-09T00:00:00Z'),
    comp('D2', 100, '2027-01-01T00:00:00Z', '2027-01-07T00:00:00Z'),
    comp('D1', 100, '2027-01-01T00:00:00Z', '2027-01-06T00:00:00Z'),
    comp('D3', 100, '2027-01-01T00:00:00Z', '2027-01-08T00:00:00Z'),
    { ...comp('DRAFT', 100, '2027-01-01T00:00:00Z', '2027-01-05T12:00:00Z'), status: 'draft' }
  ];
  assert.deepEqual(nextDeadlines(events, clock).map((e) => e.code), ['D1', 'D2', 'D3']);
});

test('clock advances only to a later minute-precision time', () => {
  const current = new Date('2027-01-05T10:00:00Z');
  assert.equal(isValidClockAdvance(current, new Date('2027-01-05T10:01:00Z')), true);
  assert.equal(isValidClockAdvance(current, new Date('2027-01-05T10:00:00Z')), false);
  assert.equal(isValidClockAdvance(current, new Date('2027-01-05T09:59:00Z')), false);
  assert.equal(isValidClockAdvance(current, new Date('2027-01-05T10:01:30Z')), false);
});
