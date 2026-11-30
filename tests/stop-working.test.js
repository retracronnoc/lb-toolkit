// When can you stop working (lib/fire-math.js → stopWorkingScan): access tiers,
// the rule of 55, tax gross-up, health premiums and the Social Security bridge.
// Run with: node --test tests/*.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const F = require('../lib/fire-math.js');

const pots = (o = {}) => ({
  now: { free: o.nowFree || 0, tax: o.nowTax || 0 },
  r55: { free: o.r55Free || 0, tax: o.r55Tax || 0 },
  a59: { free: o.a59Free || 0, tax: o.a59Tax || 0 },
});
// No growth and no inflation, so every case is plain arithmetic.
const base = (over = {}) => Object.assign({
  pots0: pots(), baseM: 1000, saving: 0, debts: [], mortgageId: null,
  plan: { payoff: false, sellMonth: null, sellCost: 0, costsStop: 0, newCost: 0, newCash: 0 },
  windfallMonth: null, windfallAmount: 0, salePrice0: 0, apprAnnual: 0,
  inf: 0, infm: 0, rm: 0, ssMonth: null, ssMonthly: 0,
  m55: 60, m59: 120, mMedicare: null, year55: 2028,
  healthPremium: 0, withdrawTax: 0, debtAware: false,
  horizon: 240, cap: 240, startYear: 2026, startMonth: 0,
}, over);
const scan = over => F.stopWorkingScan(base(over));

test('money you can reach at any age: it works the month it covers every month left', () => {
  // 241 months of draw (t = 0…240) at 1,000 each
  assert.equal(scan({ pots0: pots({ nowFree: 241000 }) }).r55.q, 0);
  // a thousand short is one month short, so the earliest month moves out by one
  assert.equal(scan({ pots0: pots({ nowFree: 240000 }) }).r55.q, 1);
  assert.equal(scan({ pots0: pots() }).r55, null); // nothing anywhere, nothing coming in
});

test('money locked until 59½ cannot be spent before then', () => {
  // 121 months of draw from t = 120
  const r = scan({ pots0: pots({ a59Free: 121000 }) });
  assert.equal(r.r55.q, 120);
  assert.equal(r.strict.q, 120); // the rule of 55 never covers an IRA
  assert.equal(r.helps, false);
  assert.equal(r.today.ok, false);
  assert.equal(r.today.failAt, 0); // nothing reachable on day one
  assert.equal(Math.round(r.today.lockedAtFail), 121000);
});

test('the rule of 55 is worth the years between leaving at 55 and waiting for 59½', () => {
  // year55 = 2028 and the clock starts in January 2026, so q = 24 is the first month that qualifies
  const r = scan({ pots0: pots({ r55Free: 300000 }) });
  assert.equal(r.r55.q, 24);
  assert.equal(r.strict.q, 120);
  assert.equal(r.helps, true);
  assert.equal(r.best.q, 24);
  // leaving a month earlier falls outside the calendar year, so the plan stays shut
  assert.equal(r.r55.unlock.r55, 24);
});

test('pre-tax withdrawals are grossed up for tax', () => {
  // at 50%, 1,000/mo of spending takes 2,000/mo out: 100,000 covers 50 months (t = 0…49)
  assert.equal(scan({ pots0: pots({ nowTax: 100000 }), withdrawTax: 0.5, horizon: 49, cap: 49 }).r55.q, 0);
  const over = scan({ pots0: pots({ nowTax: 100000 }), withdrawTax: 0.5, horizon: 50, cap: 50 });
  assert.equal(over.today.ok, false);
  assert.equal(over.today.failAt, 50);
});

test('health premiums are added until Medicare, and only once you stop', () => {
  // 12 months at 1,500 then 12 at 1,000
  const o = { pots0: pots({ nowFree: 30000 }), healthPremium: 500, mMedicare: 12, horizon: 23, cap: 23 };
  assert.equal(scan(o).r55.q, 0);
  assert.equal(scan(Object.assign({}, o, { pots0: pots({ nowFree: 28000 }) })).r55.q, 2);
});

test('Social Security cuts the draw from the month it starts', () => {
  // 12 months at 1,000, then the income covers it all
  assert.equal(scan({ pots0: pots({ nowFree: 12000 }), ssMonth: 12, ssMonthly: 1000, horizon: 23, cap: 23 }).r55.q, 0);
});

test('free money is spent before taxed money inside a tier', () => {
  const r = scan({ pots0: pots({ nowFree: 1000, nowTax: 1000 }), withdrawTax: 0.5, horizon: 2, cap: 2 });
  // month 0 takes the 1,000 free; months 1 and 2 need 2,000 gross each but only 1,000 is left
  assert.equal(r.today.ok, false);
  assert.equal(r.today.failAt, 1); // the taxed 1,000 only buys 500 of spending
});

test('loan payments are carried after you stop, and stop when the loan does', () => {
  const debts = [{ id: 'car', balance: 2000, rate: 0, payment: 1000, observed: 1000, sched: {}, inSpending: true }];
  // months 0 and 1 cost 2,000 (spending + payment), months 2…5 cost 1,000
  const r = scan({ pots0: pots({ nowFree: 8000 }), debts, horizon: 5, cap: 5 });
  assert.equal(r.r55.q, 0);
  assert.equal(r.r55.firstDraw, 2000);
  assert.equal(scan({ pots0: pots({ nowFree: 7000 }), debts, horizon: 5, cap: 5 }).today.ok, false);
});
