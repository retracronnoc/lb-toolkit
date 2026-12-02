// Month-end projection for a steady bucket (lib/pacing-math.js).
// Run with: node --test tests/*.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../lib/pacing-math.js');

const $ = (d) => Math.round(d * 10000);
const dollars = (v) => Math.round(v / 10000);
// A bucket's history as bucketHistory() returns it.
const h = (usualByToday, usualMonth, months = 6) => ({ months, usualByToday: $(usualByToday), usualMonth: $(usualMonth), ranOut: 0, checked: months });
const naive = (spent, day, dim) => dollars((spent / day) * dim);

test('a day-2 grocery run does not become a $2,400 month', () => {
  // Mark's real numbers: $156 spent by the 2nd, where $55 is usual by then and
  // $531 is a usual month.
  const spent = $(156);
  assert.equal(naive(spent, 2, 31), 2418); // what the old straight-line pace said
  assert.equal(dollars(P.projectMonth(spent, h(55, 531), 2)), 748);
});

test('a day-2 dinner out does not become a $2,000 month', () => {
  const spent = $(135);
  assert.equal(naive(spent, 2, 31), 2093);
  assert.equal(dollars(P.projectMonth(spent, h(29, 234), 2)), 424);
});

test('the same overspend lands harder later in the month', () => {
  const hist = h(55, 531);
  // 3x the usual pace, seen on the 2nd, on the 10th and on the 25th.
  const at = (day) => dollars(P.projectMonth($(55 * 3 * (day / 2)), hist, day));
  assert.ok(at(2) < at(10) && at(10) < at(25), `expected rising: ${at(2)}, ${at(10)}, ${at(25)}`);
  // By the 25th it is most of the way to the straight-line answer (~$2,046).
  assert.ok(at(25) > 1500, `late-month projection too timid: ${at(25)}`);
});

test('a quiet start pulls the projection below a usual month, but not to zero', () => {
  const p = dollars(P.projectMonth($(5), h(55, 531), 2));
  assert.ok(p > 5 && p < 531, `expected between spent and usual, got ${p}`);
});

test('it never projects less than has already been spent', () => {
  // Running slightly under the usual pace late in the month would otherwise land
  // the projection below what has already gone out the door.
  assert.equal(P.projectMonth($(500), h(600, 531), 28), $(500));
  // A month that has already blown past its usual total, with most of it left.
  assert.equal(P.projectMonth($(900), h(900, 531), 20), $(900));
});

test('a bucket that is usually untouched by now adds what is normally still to come', () => {
  // Nothing is usually spent by the 2nd, so there is no ratio to take.
  assert.equal(dollars(P.projectMonth($(80), h(0, 400), 2)), 480);
});

test('no usable history means no projection, and the caller falls back', () => {
  assert.equal(P.projectMonth($(156), null, 2), null);
  assert.equal(P.projectMonth($(156), h(55, 0), 2), null);
  assert.equal(P.projectMonth($(156), { months: 0, usualByToday: $(55), usualMonth: $(531) }, 2), null);
});

test('by the end of the month it has converged on what actually happened', () => {
  // Spent $700 across a 31-day month that usually runs $531.
  const p = dollars(P.projectMonth($(700), h(531, 531), 31));
  assert.ok(Math.abs(p - 700) < 40, `expected to land near 700, got ${p}`);
});

test('K sets how fast the month outweighs the history', () => {
  const args = [$(156), h(55, 531), 2];
  const slow = P.projectMonth(...args, 30);
  const fast = P.projectMonth(...args, 1);
  const k7 = P.projectMonth(...args);
  assert.ok(slow < k7 && k7 < fast);
  assert.equal(P.PRIOR_DAYS, 7);
});
