// Toolkit for Liquid Budget — cash through next payday (Pacing).
// Follows the balance of the accounts you pay from (checking, by default)
// day by day until the next paycheck after this month ends, counting every
// transaction dated on them: income, bills, credit card payments and transfers to savings
// or loans included. Transfers between two of the chosen accounts cancel out.
// Money stays in scale-4 integers.
(function (root) {
'use strict';

const F = root.LBTForecast || (typeof require !== 'undefined' ? require('./forecast-math.js') : null);

/** Default accounts: open (not archived) checking accounts. */
function defaultCashAccounts(accounts) {
  return (accounts || []).filter((a) => a && a.type === 'CHECKING' && !/^(ARCHIVED|CLOSED|DELETED)$/i.test(String(a.state || ''))).map((a) => a.id);
}

/** What a transaction is, from its type and the account on the other side. */
function kindOf(type, amount, other) {
  if (type === 'A') return 'adjust';
  if (type === 'X') {
    const t = String((other && other.type) || '');
    if (t === 'CREDIT_CARD') return amount < 0 ? 'card' : 'transfer';
    if (/^OFF_BUDGET_LIAB/i.test(t)) return 'loan';
    if (/^OFF_BUDGET/i.test(t)) return amount < 0 ? 'save' : 'transfer';
    if (t === 'SAVINGS') return amount < 0 ? 'save' : 'transfer';
    return 'transfer';
  }
  return amount > 0 ? 'income' : 'bill';
}

const addDays = (ymd, n) => {
  const [y, m, d] = ymd.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`;
};

/**
 * The next paycheck after the end of this month on the chosen accounts: the
 * first unbucketed income after month end at least half the size of the
 * biggest one in the last 45 days. → its date, or null if none is dated yet.
 */
function nextPayday(rows, sel, today, monthEnd, dateOf) {
  const since = addDays(today, -45);
  const limit = addDays(monthEnd, 45);
  let biggest = 0;
  const later = [];
  for (const [acct, epoch, amount, , bucket, , type] of rows || []) {
    if (!sel.has(acct) || !epoch || type !== 'T' || bucket || !(amount > 0)) continue;
    const date = dateOf(epoch);
    if (date >= since && date <= monthEnd) biggest = Math.max(biggest, amount);
    else if (date > monthEnd && date <= limit) later.push({ date, amount });
  }
  if (!biggest) return null;
  later.sort((a, b) => a.date.localeCompare(b.date));
  const hit = later.find((x) => x.amount >= biggest / 2);
  return hit ? hit.date : null;
}

/**
 * cashForecast({ rows, accounts, accountIds, today, dateOf })
 * rows: compact transactions [accountId, dateEpoch, amount, pending, bucket, payee, type, transferAccountId?]
 * Runs from today up to the day before the next paycheck after this month
 * ends (so the first-of-the-month mortgage and loan payments are in view, but
 * not that paycheck), or a week past month end when no paycheck is dated yet.
 * → { start, end, endDate, payday, monthEnd, low, lowDate, inflow, outflow, byKind, events, series, days,
 *     roomNow, roomNext, roomNextDate, monthEndBalance }
 *   start:  balance today (everything dated up to today, pending included)
 *   events: transactions dated after today through endDate, oldest first, each with
 *           { date, amount, payee, kind, other (account name), account, balance (after it) }
 *   low:    the lowest end-of-day balance from today to endDate (lowDate: when)
 *   roomNow: what could be spent today without an end-of-day balance going below $0 (= max(0, low))
 *   roomNext, roomNextDate: the same from the day it next goes up (usually payday), or null
 */
function cashForecast({ rows, accounts, accountIds, today, dateOf = F.txDate }) {
  const sel = new Set(accountIds || []);
  const byId = new Map((accounts || []).map((a) => [a.id, a]));
  const [y, m] = today.split('-').map(Number);
  const dim = new Date(y, m, 0).getDate();
  const monthEnd = `${F.ymOf(today)}-${String(dim).padStart(2, '0')}`;
  const payday = nextPayday(rows, sel, today, monthEnd, dateOf);
  // Up to the day before that paycheck: the paycheck (and whatever is dated
  // with it) belongs to the next stretch, so it isn't counted as coming in.
  const endDate = payday ? addDays(payday, -1) : addDays(monthEnd, 7);

  // Unmatched transfer legs by date and amount, for rows that don't say which account is on the other side.
  const legs = new Map();
  for (const r of rows || []) {
    if (r[6] !== 'X' || !r[1]) continue;
    const k = `${dateOf(r[1])}|${r[2]}`;
    if (!legs.has(k)) legs.set(k, []);
    legs.get(k).push(r);
  }
  const otherOf = (r, date) => {
    if (r[7]) return r[7];
    const cands = legs.get(`${date}|${-r[2]}`) || [];
    const hit = cands.find((c) => c[0] !== r[0]);
    return hit ? hit[0] : null;
  };

  let start = 0;
  const events = [];
  for (const r of rows || []) {
    const [acct, epoch, amount, , , payee, type] = r;
    if (!sel.has(acct) || !epoch) continue;
    const date = dateOf(epoch);
    if (date <= today) {
      start += amount;
      continue;
    }
    if (date > endDate) continue;
    const otherId = type === 'X' ? otherOf(r, date) : null;
    if (otherId && sel.has(otherId)) continue; // between two of your chosen accounts
    const other = otherId ? byId.get(otherId) : null;
    events.push({ date, amount, payee: payee || '', kind: kindOf(type, amount, other), other: other ? other.name : '', account: (byId.get(acct) || {}).name || '' });
  }
  // Same day: money in first. The low point is taken from end-of-day
  // balances, the way banks settle a day's items together.
  events.sort((a, b) => a.date.localeCompare(b.date) || b.amount - a.amount);

  let bal = start;
  const byKind = {};
  let inflow = 0;
  let outflow = 0;
  for (const e of events) {
    bal += e.amount;
    e.balance = bal;
    byKind[e.kind] = (byKind[e.kind] || 0) + e.amount;
    if (e.amount > 0) inflow += e.amount;
    else outflow -= e.amount;
  }
  const series = [];
  let run = start;
  let i = 0;
  let low = start;
  let lowDate = today;
  let monthEndBalance = start;
  for (let date = today; date <= endDate; date = addDays(date, 1)) {
    while (i < events.length && events[i].date === date) run += events[i++].amount;
    series.push({ date, balance: run });
    if (date === monthEnd) monthEndBalance = run;
    if (run < low) {
      low = run;
      lowDate = date;
    }
  }
  // Room to spend: what could go out on a given day without any later
  // end-of-day balance dropping below $0. Today it's the low point; it
  // usually jumps once a paycheck lands.
  const roomFrom = new Array(series.length);
  let min = Infinity;
  for (let k = series.length - 1; k >= 0; k--) {
    min = Math.min(min, series[k].balance);
    roomFrom[k] = min;
  }
  const roomNow = Math.max(0, roomFrom[0]);
  let roomNext = null;
  let roomNextDate = null;
  for (let k = 1; k < series.length; k++) {
    if (roomFrom[k] > roomFrom[0] + 10000 && roomFrom[k] > 0) {
      roomNext = roomFrom[k];
      roomNextDate = series[k].date;
      break;
    }
  }
  return { start, end: bal, endDate, payday, monthEnd, monthEndBalance, low, lowDate, inflow, outflow, byKind, events, series, days: series.length - 1, roomNow, roomNext, roomNextDate };
}

const api = { cashForecast, defaultCashAccounts, kindOf, nextPayday, addDays };
root.LBTCash = api;
if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
