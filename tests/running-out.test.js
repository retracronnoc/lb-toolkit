// The Running out list (lib/pacing-math.js): what earns an alarm, and when.
// Run with: node --test tests/*.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../lib/pacing-math.js');

const $ = (d) => Math.round(d * 10000);
const dollars = (v) => Math.round(v / 10000);
const ep = (date) => Date.parse(`${date}T00:00:00Z`) / 1000;
const ACCT = 'a1';
const categories = [{ id: 'c1', name: 'Everyday' }];

// A bucket with one assignment in the month being paced.
const bucket = (id, name, assigned, ym = '2026-12') => ({
  id, name, categoryId: 'c1',
  assignments: [{ year: Number(ym.slice(0, 4)), month: Number(ym.slice(5)), amount: $(assigned) }],
});
const tx = (date, amount, id, payee = '') => [ACCT, ep(date), $(-amount), false, id, payee, 'T'];

// Six months of groceries: four trips a month, ~$531 in all, ~$55 of it by the 2nd.
function history(id) {
  const out = [];
  for (const ym of ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11']) {
    out.push(tx(`${ym}-02`, 55, id), tx(`${ym}-09`, 150, id), tx(`${ym}-17`, 170, id), tx(`${ym}-25`, 156, id));
  }
  return out;
}

const build = (rows, buckets, today) => P.buildPacing({ categories, buckets, rows, today });
const row = (p, id) => p.buckets.find((b) => b.id === id);

test('a day-2 grocery run is listed as running hot, not as running out', () => {
  const b = bucket('g', 'Food & Groceries', 486);
  // $156 by the 2nd, where $55 is usual: nearly 3x, but it is the 2nd.
  const rows = [...history('g'), tx('2026-12-01', 96, 'g', 'Kroger'), tx('2026-12-02', 60, 'g', 'Publix')];
  const p = build(rows, [b], '2026-12-02');
  const r = row(p, 'g');

  assert.equal(r.kind, 'steady');
  assert.equal(dollars(r.spent), 156);
  assert.ok(Math.abs(dollars(r.projectedMonth) - 748) <= 2, `projected ${dollars(r.projectedMonth)}`);
  assert.equal(r.atRisk, false, 'should not raise an alarm on the 2nd');
  assert.equal(p.atRisk.length, 0);
  assert.deepEqual(p.watch.map((w) => w.id), ['g'], 'but it should be on the watch line');
  assert.ok(r.tracking > 2.5);
});

test('the old straight-line pace would have panicked about the same month', () => {
  const b = bucket('g', 'Food & Groceries', 486);
  const rows = [...history('g'), tx('2026-12-01', 96, 'g'), tx('2026-12-02', 60, 'g')];
  const r = row(build(rows, [b], '2026-12-02'), 'g');
  // spent/day x days left = 78 x 29 = $2,262 on top of $156 spent.
  assert.ok(dollars(r.dailyBurn * 29) > 2000);
  // The projection asks for a quarter of that.
  assert.ok(dollars(r.pace) < 600, `pace ${dollars(r.pace)}`);
  // $486 assigned really is short of a $531 month, so there is a shortfall --
  // but it's a couple of hundred dollars, not two thousand.
  assert.ok(dollars(r.endBalance) > -400, `month-end ${dollars(r.endBalance)}`);
  assert.equal(r.cause, 'pace');
  assert.equal(r.firm, false, 'held back until the month has something to say');
});

test('a month that is still running hot a week in does raise the alarm', () => {
  const b = bucket('g', 'Food & Groceries', 1000);
  // Keeps up the ~3x pace through the 10th: $780 against a usual $205 by then.
  const rows = [...history('g')];
  for (let d = 1; d <= 10; d++) rows.push(tx(`2026-12-${String(d).padStart(2, '0')}`, 78, 'g'));
  const p = build(rows, [b], '2026-12-10');
  const r = row(p, 'g');
  assert.equal(r.cause, 'pace');
  assert.equal(r.atRisk, true);
  assert.deepEqual(p.atRisk.map((x) => x.id), ['g']);
  assert.equal(p.watch.length, 0, 'an alarm replaces the watch line, it does not duplicate it');
});

test('already overspent still shows on day 1', () => {
  const b = bucket('g', 'Food & Groceries', 100);
  const rows = [...history('g'), tx('2026-12-01', 140, 'g')];
  const p = build(rows, [b], '2026-12-01');
  const r = row(p, 'g');
  assert.equal(r.cause, 'over');
  assert.equal(r.atRisk, true, 'a negative balance is a fact, not a projection');
  assert.equal(r.firm, true);
});

test('a scheduled transaction that sinks the bucket still shows on day 1', () => {
  const b = bucket('i', 'Insurance', 300);
  // Paid twice a month, so it counts as steady; $900 due on the 20th.
  const rows = [];
  for (const ym of ['2026-09', '2026-10', '2026-11']) rows.push(tx(`${ym}-05`, 150, 'i'), tx(`${ym}-20`, 150, 'i'));
  rows.push(tx('2026-12-01', 10, 'i'), tx('2026-12-20', 900, 'i', 'Insurer'));
  const p = build(rows, [b], '2026-12-01');
  const r = row(p, 'i');
  assert.equal(r.cause, 'scheduled');
  assert.equal(r.atRisk, true);
  assert.equal(r.trigger.payee, 'Insurer');
});

test('a bucket spending at its usual pace is neither at risk nor watched', () => {
  const b = bucket('g', 'Food & Groceries', 600);
  const rows = [...history('g'), tx('2026-12-02', 55, 'g')];
  const p = build(rows, [b], '2026-12-02');
  assert.equal(p.atRisk.length, 0);
  assert.equal(p.watch.length, 0);
  assert.ok(Math.abs(dollars(row(p, 'g').projectedMonth) - 531) <= 2);
});
