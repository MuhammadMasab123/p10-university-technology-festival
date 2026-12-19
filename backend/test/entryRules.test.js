const test = require('node:test');
const assert = require('node:assert');
const {
  sortWaiting, blockingMembers, isEligible, compareSettlementEvents, remainingAllowance
} = require('../src/utils/entryRules');

const entry = (division, sequence, users = ['u1']) => ({
  division, sequence, roster: users.map((user) => ({ user, name: user }))
});

test('waiting order: division B ahead of C ahead of A, earlier first within division', () => {
  const sorted = sortWaiting([
    entry('A', 1), entry('C', 2), entry('B', 5), entry('B', 3), entry('C', 4), entry('A', 6)
  ]);
  assert.deepStrictEqual(sorted.map((e) => e.sequence), [3, 5, 2, 4, 1, 6]);
});

test('allowance: member at 3 confirmed blocks, waiting consumes none', () => {
  const counts = new Map([['u1', 3], ['u2', 2]]);
  assert.strictEqual(isEligible(entry('B', 1, ['u2']), counts), true);
  assert.strictEqual(isEligible(entry('B', 1, ['u1', 'u2']), counts), false);
  assert.deepStrictEqual(
    blockingMembers(entry('B', 1, ['u1', 'u2']), counts).map((m) => m.user), ['u1']);
  assert.strictEqual(remainingAllowance(3), 0);
  assert.strictEqual(remainingAllowance(1), 2);
});

test('settlement precedence: earliest closing, ties ascending code as text', () => {
  const events = [
    { code: 'B2', closingAt: new Date('2027-01-02T00:00:00Z') },
    { code: 'A10', closingAt: new Date('2027-01-01T00:00:00Z') },
    { code: 'A2', closingAt: new Date('2027-01-01T00:00:00Z') }
  ].sort(compareSettlementEvents);
  assert.deepStrictEqual(events.map((e) => e.code), ['A10', 'A2', 'B2']);
});
