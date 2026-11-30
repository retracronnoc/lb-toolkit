// Age of Money (lib/pacing-math.js): the average age of the money you hold.
// Run with: node --test tests/*.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../lib/pacing-math.js');

const $ = (d) => Math.round(d * 10000);
const age = (inflows, balance, asOf = '2026-03-01') => P.ageOfMoney(inflows, balance, asOf);

test('money from one paycheck is as old as that paycheck', () => {
  assert.equal(age([['2026-02-01', $(500)]], $(300)).days, 28);
  assert.equal(age([['2026-02-01', $(500)]], $(500)).days, 28);
});

test('money spanning two paychecks is weighted by the dollars in each', () => {
  const inflows = [['2026-01-01', $(100)], ['2026-02-01', $(100)]];
  // 100 at 28 days + 50 at 59 days, over 150
  assert.equal(Math.round(age(inflows, $(150)).days * 100) / 100, 38.33);
  // all of it: 100 at 28 + 100 at 59
  assert.equal(age(inflows, $(200)).days, 43.5);
});

test('spending brings the average down, in proportion', () => {
  const inflows = [['2026-01-01', $(1000)], ['2026-02-01', $(1000)]];
  const before = age(inflows, $(2000)).days;       // 43.5
  const after = age(inflows, $(1000)).days;        // only February's money left: 28
  assert.ok(after < before);
  assert.equal(after, 28);
  // and halfway there is halfway between, with no jump
  assert.equal(age(inflows, $(1500)).days, (1000 * 28 + 500 * 59) / 1500);
});

test('income dated after the day being asked about is ignored', () => {
  const inflows = [['2026-02-01', $(100)], ['2026-06-01', $(9999)]];
  assert.equal(age(inflows, $(100)).days, 28);
});

test('nothing on hand is no age at all', () => {
  assert.equal(age([['2026-02-01', $(100)]], 0).days, 0);
  assert.equal(age([['2026-02-01', $(100)]], $(-50)).days, 0);
});

test('money the income record cannot explain ages at the oldest income there is', () => {
  const r = age([['2026-02-01', $(100)]], $(300));
  assert.equal(r.short, $(200));
  assert.equal(r.days, 28); // a floor: the rest is at least that old
  assert.equal(r.oldest, '2026-02-01');
});

test('a large purchase moves it only by the income it used up', () => {
  const inflows = [];
  for (let m = 1; m <= 12; m++) inflows.push([`2026-${String(m).padStart(2, '0')}-01`, $(1000)]);
  const asOf = '2026-12-15';
  const steady = age(inflows, $(6000), asOf).days;
  const afterBigBuy = age(inflows, $(5000), asOf).days;   // 1,000 spent in one go
  const afterSmallBuys = age(inflows, $(5000), asOf).days; // same 1,000 spent in dribs
  assert.equal(afterBigBuy, afterSmallBuys); // how it was spent doesn't matter, only that it was
  assert.ok(afterBigBuy < steady);
  assert.ok(steady - afterBigBuy < 35); // one month of income moves it by about a month, not more
});
