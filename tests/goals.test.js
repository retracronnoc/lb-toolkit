// Goals math (lib/fire-math.js): archived buckets, the quick-assign plan, scheduled money and what to put in.
// Run with: node --test tests/*.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const F = require('../lib/fire-math.js');

const S = 10000;
const now = new Date();
const curKey = now.getFullYear() * 12 + now.getMonth();
const ym = k => ({ year: Math.floor(k / 12), month: (k % 12) + 1 });
const ymStr = k => `${Math.floor(k / 12)}-${String((k % 12) + 1).padStart(2, '0')}`;
const epochAt = (k, day) => Math.floor(new Date(Math.floor(k / 12), k % 12, day, 12).getTime() / 1000);
const asg = (k, dollars) => Object.assign(ym(k), { amount: Math.round(dollars * S) });
const FIXED = d => ({ type: 'FIXED', amount: d * S, recurrenceMonths: 0, topOff: false, disabled: false });

function budget({ buckets, transactions = [] }) {
  return {
    accounts: [{ id: 'chk', type: 'CHECKING' }, { id: 'sav', type: 'SAVINGS' }, { id: 'ira', type: 'OFF_BUDGET_ASSET' }],
    categories: [{ id: 'cat', name: 'Savings', position: 0 }],
    buckets: buckets.map((b, i) => Object.assign({ categoryId: 'cat', position: i, archived: false, assignments: [] }, b)),
    transactions
  };
}

test('qaNeed reads each kind of quick assign', () => {
  const k = curKey + 1;
  assert.equal(F.qaNeed(FIXED(400), k, 0), 400);
  assert.equal(F.qaNeed(null, k, 0), 0);
  assert.equal(F.qaNeed(Object.assign(FIXED(400), { disabled: true }), k, 0), 0);
  // snoozed until the first of a later month: nothing before it, the amount from then on
  const snooze = Object.assign(FIXED(400), { snoozedUntil: `${ymStr(k + 2)}-01` });
  assert.equal(F.qaNeed(snooze, k, 0), 0);
  assert.equal(F.qaNeed(snooze, k + 2, 0), 400);
  // minimum / top-off refill to the amount, capped by an end amount
  const keep = { type: 'MINIMUM', amount: 500 * S, endAmount: 500 * S, topOff: true };
  assert.equal(F.qaNeed(keep, k, 200), 300);
  assert.equal(F.qaNeed(keep, k, 650), 0);
  // a fixed amount with an end amount stops once the bucket holds that much
  const capped = Object.assign(FIXED(100), { endAmount: 250 * S });
  assert.equal(F.qaNeed(capped, k, 200), 50);
  // a target spreads what's left over the months up to and including its month
  const due = k + 3;
  const target = { type: 'TARGET', amount: 1200 * S, target: `${ymStr(due)}-28`, recurrenceMonths: 0 };
  assert.equal(F.qaNeed(target, k, 400), (1200 - 400) / 4);
  assert.equal(F.qaNeed(target, due + 1, 0), 0); // a one-off target after its date
});

test('archived buckets are left out of the balance but kept in the history', () => {
  const live = { id: 'ff', name: 'Freedom Fund', quickAssign: FIXED(1000), assignments: [] };
  const old = { id: 'old', name: 'Old Fund', archived: true, quickAssign: null, assignments: [] };
  for (let i = 12; i >= 1; i--) { live.assignments.push(asg(curKey - i, 200)); old.assignments.push(asg(curKey - i, 1000)); }
  old.assignments.push(asg(curKey, -12000)); // emptied into Freedom Fund this month
  live.assignments.push(asg(curKey, 12000));
  const gm = F.buildBucketSeries(budget({ buckets: [live, old] }));
  const st = F.goalStats({ target: 30000, bucketIds: ['ff', 'old'] }, gm);
  assert.equal(st.bs.length, 1);
  assert.equal(st.archived.length, 1);
  assert.equal(st.current, 12 * 200 + 12000);
  // history counts both, so the move between them isn't a swing (series[11] = end of last month)
  assert.equal(st.series[11], 12 * (200 + 1000));
  assert.equal(Math.round(st.avgChange), 1200);
  // the plan: 1,000 a month from next month
  assert.equal(st.mode, 'plan');
  assert.equal(st.plan.months, Math.ceil((30000 - st.current) / 1000));
});

test('the plan uses money already assigned ahead, and treats $0 records as not assigned yet', () => {
  const b = { id: 'trip', name: 'Trip', quickAssign: FIXED(300), assignments: [asg(curKey, 300), asg(curKey + 1, 800), asg(curKey + 2, 0)] };
  const gm = F.buildBucketSeries(budget({ buckets: [b] }));
  const st = F.goalStats({ target: 5000, bucketIds: ['trip'] }, gm);
  assert.equal(st.plan.contrib[1], 800);
  assert.equal(st.plan.contrib[2], 300);
  assert.equal(st.plan.contrib[3], 300);
});

test('scheduled bucket transactions count; transfers between budget accounts do not', () => {
  const b = { id: 'car', name: 'Next Car', quickAssign: FIXED(400), assignments: [asg(curKey - 1, 5000), asg(curKey, 400)] };
  const transactions = [
    { id: 't1', accountId: 'chk', type: 'TRANSACTION', amount: -250 * S, bucketId: 'car', dateEpoch: epochAt(curKey + 1, 10) },
    { id: 't2', accountId: 'chk', type: 'TRANSFER', amount: -2000 * S, bucketId: 'car', transferAccountId: 'sav', dateEpoch: epochAt(curKey + 1, 2) }
  ];
  const gm = F.buildBucketSeries(budget({ buckets: [b], transactions }));
  assert.deepEqual(gm.buckets.car.sched, { [curKey + 1]: -250 });
  const st = F.goalStats({ target: 9000, bucketIds: ['car'] }, gm);
  assert.equal(st.current, 5400);
  assert.equal(st.plan.totals[1], 5400 + 400 - 250);
  assert.equal(st.needIn12, (9000 - 5400 + 250) / 12);
});

test('whatever of this month\'s quick assign isn\'t assigned yet lands in the first projected month', () => {
  const b = { id: 'gym', name: 'Gym', quickAssign: FIXED(50), assignments: [asg(curKey - 1, 50)] };
  const gm = F.buildBucketSeries(budget({ buckets: [b] }));
  const st = F.goalStats({ target: 1000, bucketIds: ['gym'] }, gm);
  assert.equal(st.plan.contrib[1], 100);
  assert.equal(st.plan.contrib[2], 50);
});

test('what to put in: needed per month to the target date, and how short the plan falls', () => {
  const b = { id: 'ef', name: 'Emergency', quickAssign: FIXED(300), assignments: [asg(curKey, 4000)] };
  const gm = F.buildBucketSeries(budget({ buckets: [b] }));
  const due = curKey + 10;
  const st = F.goalStats({ target: 10000, targetDate: ymStr(due), bucketIds: ['ef'] }, gm);
  assert.equal(st.monthsToDate, 10);
  assert.equal(st.neededPerMonth, 6000 / 10);
  assert.equal(st.planPerMonthToDate, 300);
  assert.equal(st.planAtDate, 4000 + 10 * 300);
  assert.equal(st.extraPerMonth, (10000 - 7000) / 10);
  // a custom amount projects at that pace instead
  const custom = F.goalStats({ target: 10000, bucketIds: ['ef'], pace: 'custom', monthly: 750 }, gm);
  assert.equal(custom.mode, 'custom');
  assert.equal(custom.monthsToGo, 8);
});

test('a goal with no quick assign or scheduled money falls back to last year\'s pace', () => {
  const b = { id: 'jar', name: 'Jar', quickAssign: null, assignments: [] };
  for (let i = 12; i >= 0; i--) b.assignments.push(asg(curKey - i, 100));
  const gm = F.buildBucketSeries(budget({ buckets: [b] }));
  const st = F.goalStats({ target: 2600, bucketIds: ['jar'] }, gm);
  assert.equal(st.plan.has, false);
  assert.equal(st.mode, 'history');
  assert.equal(Math.round(st.avgChange), 100);
  assert.equal(st.monthsToGo, Math.ceil((2600 - 1300) / 100));
});
