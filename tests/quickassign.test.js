// Quick assign math (lib/quickassign-math.js): what a month's goals ask for.
// The target numbers come from a real budget, checked against Liquid Budget's
// own "this bucket needs X more" and its Quick Assign total.
// Run with: node --test tests/*.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Q = require('../lib/quickassign-math.js');

const S = 10000;
const $ = (d) => Math.round(d * S);

// A bucket holding `carried` dollars going into December 2026, with one goal.
function bucket(quickAssign, carried = 0) {
  return {
    id: 'b',
    name: 'Bucket',
    archived: false,
    assignments: carried ? [{ year: 2026, month: 5, amount: $(carried) }] : [],
    quickAssign,
  };
}
const target = (amount, date, extra) => Object.assign({ type: 'TARGET', amount: $(amount), target: date, recurrenceMonths: 0, disabled: false }, extra);
const need = (b, ym = '2026-12') => Q.monthNeed(b, {}, ym);

test('a target is spread over the months up to its date, not counting its own', () => {
  // $1,500 by 30 Apr 2027 with $500 saved: Dec, Jan, Feb, Mar — $250 a month.
  assert.equal(need(bucket(target(1500, '2027-04-30'), 500)), $(250));
  // $3,000 by 31 Dec 2027 with $240 saved: $2,760 over 12 months.
  assert.equal(need(bucket(target(3000, '2027-12-31'), 240)), $(230));
});

test('the monthly amount drops the part of a cent', () => {
  // $1,354.55 over 10 months is $135.455 — Liquid Budget asks for $135.45.
  assert.equal(need(bucket(target(1500, '2027-10-31'), 145.45)), $(135.45));
  // $1,098.47 over 12 is $91.5392.
  assert.equal(need(bucket(target(1200, '2027-12-31'), 101.53)), $(91.53));
});

test('the money is wanted by the start of the target month, so that month asks for nothing', () => {
  assert.equal(need(bucket(target(500, '2026-12-31'), 200)), 0); // due this month
  assert.equal(need(bucket(target(500, '2026-12-31'), 200), '2026-11'), $(300)); // all of it the month before
});

test('a recurring target rolls on to the next cycle', () => {
  // $550 every 12 months, last due July 2026 → next July 2027, 7 months off.
  const b = bucket(target(550, '2026-07-31', { recurrenceMonths: 12 }), 122.22);
  assert.equal(need(b), $(61.11)); // 427.78 / 7 = 61.1114
  // asked for in its own due month, it starts saving for the year after
  assert.equal(need(b, '2026-07'), $(35.64)); // 427.78 / 12 = 35.6483
  assert.equal(need(b, '2027-06'), $(427.78)); // the month before: whatever is left
});

test('a one-off target whose date has passed asks for nothing', () => {
  assert.equal(need(bucket(target(500, '2026-09-30'), 100)), 0);
});

test('the other kinds of quick assign are unchanged', () => {
  const fixed = { type: 'FIXED', amount: $(750), recurrenceMonths: 0, topOff: false, disabled: false };
  assert.equal(need(bucket(fixed, 778.6)), $(750)); // a fixed amount ignores what's there
  const topOff = { type: 'FIXED', amount: $(500), recurrenceMonths: 0, topOff: true, disabled: false };
  assert.equal(need(bucket(topOff, 54.97)), $(445.03)); // tops up to the amount
  assert.equal(need(bucket(Object.assign({}, fixed, { disabled: true }))), 0);
  assert.equal(need(bucket(Object.assign({}, fixed, { snoozedUntil: '2027-03-31' }))), 0);
  assert.equal(need(bucket(Object.assign({}, fixed, { snoozedUntil: '2026-10-01' }))), $(750)); // snooze already over
});

test('monthFunding adds the goals up and counts each bucket only up to its own', () => {
  const a = bucket({ type: 'FIXED', amount: $(100), recurrenceMonths: 0 });
  a.id = 'a';
  a.assignments = [{ year: 2026, month: 12, amount: $(500) }]; // way over its own goal
  const c = bucket({ type: 'FIXED', amount: $(100), recurrenceMonths: 0 });
  c.id = 'c';
  const f = Q.monthFunding([a, c], {}, '2026-12');
  assert.equal(f.need, $(200));
  assert.equal(f.funded, $(100)); // a's extra $400 doesn't cover c
  assert.equal(f.pct, 0.5);
});

// ── spreading a holding bucket across the months ahead ──
const fixed = (d) => ({ type: 'FIXED', amount: $(d), recurrenceMonths: 0, topOff: false, disabled: false });
function pot(amount) { const b = bucket(fixed(amount)); b.id = 'b' + amount; return b; }

test('a holding bucket fills each month before it reaches the next', () => {
  const bs = [pot(100), pot(200)]; // every month asks for 300
  const r = Q.spreadAcross(bs, {}, ['2026-12', '2027-01', '2027-02'], $(760));
  assert.equal(r.length, 3);
  assert.deepEqual(r.map((x) => x.funded), [$(300), $(300), $(160)]);
  assert.deepEqual(r.map((x) => x.pct), [1, 1, 160 / 300]);
  assert.equal(r[2].left, 0);
});

test('it stops at the first month it cannot finish', () => {
  const r = Q.spreadAcross([pot(300)], {}, ['2026-12', '2027-01', '2027-02'], $(400));
  assert.equal(r.length, 2); // December in full, January part-way, February never reached
  assert.equal(r[0].funded, $(300));
  assert.equal(r[1].funded, $(100));
});

test('exactly one month ahead leaves nothing to roll on', () => {
  const r = Q.spreadAcross([pot(300)], {}, ['2026-12', '2027-01'], $(300));
  assert.equal(r[0].pct, 1);
  assert.equal(r[0].left, 0);
  assert.equal(r[1].funded, 0); // the next month shows, at 0%, because this one is covered
});

test('an empty bucket still reports what the month asks for', () => {
  const r = Q.spreadAcross([pot(300)], {}, ['2026-12'], 0);
  assert.equal(r[0].need, $(300));
  assert.equal(r[0].funded, 0);
  assert.equal(r[0].pct, 0);
});
