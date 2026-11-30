/**
 * Toolkit for Liquid Budget — FIRE Forecast, Retirement Horizon and Goals math.
 * Pure functions shared by fire-ui.js (the FIRE Forecast and Goals pages) and
 * retire-ui.js (the Retirement Horizon widget), so every figure — % to FI, FI
 * date, coast date, runway, days of buffer — is the same wherever it shows.
 * Amounts are in dollars (Liquid Budget's scale-4 integers ÷ 10,000).
 */
(function (root) {
  'use strict';
  const SCALE = 10000;
  // ───────────────────────────── utils ─────────────────────────────
  const $ = (sel, root) => (root || document).querySelector(sel);
  const el = (tag, attrs, children) => {
    const n = document.createElement(tag);
    if (attrs) for (const [k, v] of Object.entries(attrs)) {
      if (k === 'class') n.className = v;
      else if (k === 'html') n.innerHTML = v;
      else if (k === 'text') n.textContent = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else if (v !== null && v !== undefined) n.setAttribute(k, v);
    }
    if (children) for (const c of [].concat(children)) if (c !== null && c !== undefined) n.append(c.nodeType ? c : document.createTextNode(String(c)));
    return n;
  };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const nf0 = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 });
  const money = v => (v < 0 ? '−' : '') + nf0.format(Math.round(Math.abs(v)));
  const compact = v => {
    const a = Math.abs(v), s = v < 0 ? '−' : '';
    if (a >= 1e6) return s + (a / 1e6).toFixed(a >= 1e7 ? 1 : 2) + 'M';
    if (a >= 1e4) return s + (a / 1e3).toFixed(a >= 1e5 ? 0 : 1) + 'K';
    return s + nf0.format(Math.round(a));
  };
  const pct = (v, d = 0) => (v * 100).toFixed(d) + '%';
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthLabel = (y, m) => MONTHS[m] + ' ' + y;
  const addMonths = (d, n) => new Date(d.getFullYear(), d.getMonth() + n, 1);
  const dateAfterMonths = n => addMonths(new Date(), n);
  const fmtMonthDate = d => MONTHS[d.getMonth()] + ' ' + d.getFullYear();
  const yrs = months => {
    if (months === null || months === undefined || !isFinite(months)) return '—';
    const y = months / 12;
    return y < 1 ? Math.round(months) + ' mo' : y.toFixed(1) + ' yrs';
  };
  const yrsMos = months => {
    if (!isFinite(months)) return 'indefinitely';
    const y = Math.floor(months / 12), m = Math.round(months % 12);
    return (y ? y + ' yr' + (y > 1 ? 's' : '') : '') + (y && m ? ', ' : '') + (m || !y ? m + ' mo' + (m !== 1 ? 's' : '') : '');
  };
  const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

  // ───────────────────────────── settings ─────────────────────────────
  const DEFAULTS = {
    wr: 3.75,            // withdrawal rate %
    fiMultiple: null,    // override: target = spending × multiple
    growth: 7,           // nominal expected return %
    inflation: 3,        // %
    outsideMonthly: null,// null = auto from LB asset projections
    avgMonths: 12,
    debtAware: true,
    surplusInvested: true,
    age: null,
    birthMonth: null,    // 1-12; with it the age-based dates land on the right month
    retireAge: null,
    ssMonthly: 0,
    ssAge: 67,
    bufferPace: 360,
    bufferCards: true,   // subtract credit card balances from the buffer
    windfallAmount: 0,   // one-time inheritance / windfall (today's dollars)
    windfallYear: null,
    savingsBucketIds: [],   // buckets whose outflows are saving, not spending (wherever the money goes)
    principalAsSaving: true,// count loan principal as saving in the savings rate
    homePayoff: false,      // use the windfall to clear the mortgage when it arrives
    homeSellYear: null,     // year the house is sold (null = staying)
    homeSalePrice: null,    // today's value; null = the home's balance in Liquid Budget
    homeSellCostPct: 7,     // agent fees, closing costs, repairs
    homeCostsStop: null,    // monthly home costs that end with the sale; null = detected
    homeNewCost: 0,         // monthly cost of the next place (rent, or the smaller home's costs)
    homeNewCash: 0,         // cash put into the next place (0 if renting)
    investedIds: null,   // null = auto
    spendingCatIds: null,// null = auto (all)
    essentialCatIds: null,
    fatMultiple: 1.25,
    rule55: true,        // the employer plans allow withdrawals after you separate at 55+
    healthPremium: 300,  // retiree health, vision and dental, per month until Medicare
    healthUntilAge: 65,
    withdrawTax: 15,     // effective % tax on money taken out of pre-tax accounts
    accessTiers: null,   // { [accountId]: 'now' | 'r55' | 'a59' } — overrides the guess
    showNominal: false,
    assumptionsOpen: false,
    scen: { cut: 0, extra: 0, pt: 0 }
  };
  const isOnBudget = a => ['CHECKING', 'SAVINGS', 'CASH', 'CREDIT_CARD'].includes(a.type);
  const isAsset = a => a.type === 'OFF_BUDGET_ASSET';
  const isLiability = a => a.type === 'OFF_BUDGET_LIABILITY';
  const autoInvested = accounts => accounts.filter(a => a.state === 'ACTIVE' && (
    (isAsset(a) && !/vehicle|auto|car|property|home|house|real estate/i.test((a.accountGroup || '') + ' ' + a.name)) ||
    (isOnBudget(a) && a.type !== 'CREDIT_CARD' && (a.interestRate || 0) >= 5)
  )).map(a => a.id);
  const autoNonEssential = cat => /\b(travel|wander\w*|vacation|wish\w*|fun|gifts?|giving|hobb\w+|toys?|play|dreams?|luxur\w+)\b/i.test(cat.name);

  // ───────────────────────────── model ─────────────────────────────
  function buildModel(data, s) {
    const { accounts, categories, buckets, transactions } = data;
    const now = new Date();
    const nowEpoch = Math.floor(new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59).getTime() / 1000);
    const acctById = Object.fromEntries(accounts.map(a => [a.id, a]));
    const bucketById = Object.fromEntries(buckets.map(b => [b.id, b]));
    const catById = Object.fromEntries(categories.map(c => [c.id, c]));
    const catOrder = [...categories].sort((a, b) => a.position - b.position);

    const grpName = a => String((a.accountGroup && typeof a.accountGroup === 'object' ? a.accountGroup.name : a.accountGroup) || '').trim() || 'Other accounts';
    const investedIds = new Set(s.investedIds || (Array.isArray(s.legacyGroups) ? accounts.filter(a => a.state === 'ACTIVE' && s.legacyGroups.includes(grpName(a))).map(a => a.id) : autoInvested(accounts)));
    const spendingCatIds = new Set(s.spendingCatIds || (Array.isArray(s.legacySkipCats) ? categories.filter(c => !s.legacySkipCats.includes(c.id)).map(c => c.id) : categories.map(c => c.id)));
    const essentialCatIds = new Set(s.essentialCatIds || categories.filter(c => spendingCatIds.has(c.id) && !autoNonEssential(c)).map(c => c.id));
    const savingsBucketIds = new Set(Array.isArray(s.savingsBucketIds) ? s.savingsBucketIds : []);

    // balances (as of today; future-dated transactions excluded)
    const balance = {};
    for (const t of transactions) if (t.dateEpoch <= nowEpoch) balance[t.accountId] = (balance[t.accountId] || 0) + t.amount;
    for (const k in balance) balance[k] /= SCALE;
    const bal = id => balance[id] || 0;

    const grp = a => String((a.accountGroup && typeof a.accountGroup === 'object' ? a.accountGroup.name : a.accountGroup) || '').trim();
    const liquidAccts = accounts.filter(a => a.state === 'ACTIVE' && a.type !== 'CREDIT_CARD' && (s.bufferGroup ? grp(a).toLowerCase() === String(s.bufferGroup).trim().toLowerCase() : isOnBudget(a)));
    const cardAccts = accounts.filter(a => a.state === 'ACTIVE' && (s.bufferCardsGroup ? grp(a).toLowerCase() === String(s.bufferCardsGroup).trim().toLowerCase() : a.type === 'CREDIT_CARD'));
    const liquid = liquidAccts.reduce((s, a) => s + bal(a.id), 0);
    const cards = cardAccts.reduce((s, a) => s + bal(a.id), 0); // negative
    const invested = accounts.filter(a => investedIds.has(a.id)).reduce((s, a) => s + Math.max(0, bal(a.id)), 0);
    const liquidNotInvested = liquidAccts.filter(a => !investedIds.has(a.id)).reduce((s, a) => s + bal(a.id), 0);

    // monthly series — last 36 complete months + current month
    const monthKey = (y, m) => y * 12 + m;
    const curKey = monthKey(now.getFullYear(), now.getMonth());
    const firstKey = curKey - 36;
    const months = {};
    const getMonth = key => months[key] || (months[key] = { key, y: Math.floor(key / 12), m: key % 12, inflow: 0, byCat: {}, byBucket: {}, outAll: 0, toLiab: {} });
    const addSpend = (key, bucketId, amt) => {
      const b = bucketById[bucketId]; if (!b || savingsBucketIds.has(bucketId)) return; // savings buckets are saving, not spending
      const mo = getMonth(key);
      mo.byCat[b.categoryId] = (mo.byCat[b.categoryId] || 0) + amt;
      mo.byBucket[bucketId] = (mo.byBucket[bucketId] || 0) + amt;
      mo.outAll += amt;
    };
    for (const t of transactions) {
      if (t.dateEpoch > nowEpoch || t.type === 'ADJUSTMENT') continue;
      const d = new Date(t.dateEpoch * 1000);
      const key = monthKey(d.getFullYear(), d.getMonth());
      if (key < firstKey) continue;
      const acct = acctById[t.accountId];
      if (!acct || !isOnBudget(acct)) continue; // only budget-side legs matter
      const amt = t.amount / SCALE;
      if (t.type === 'TRANSFER' && t.transferAccountId) {
        const other = acctById[t.transferAccountId];
        if (other && investedIds.has(other.id) && amt < 0) continue; // money moved into investments is saving, not spending
        if (other && isLiability(other) && amt < 0) { const mo = getMonth(key); mo.toLiab[other.id] = (mo.toLiab[other.id] || 0) - amt; }
      }
      if (t.bucketSplit && t.bucketSplit.allocations) {
        const sign = Math.sign(amt) || -1;
        for (const [bid, v] of Object.entries(t.bucketSplit.allocations)) addSpend(key, bid, -sign * Math.abs(v / SCALE));
      } else if (t.bucketId) {
        addSpend(key, t.bucketId, -amt);
      } else if (t.type === 'TRANSACTION' && amt > 0) {
        getMonth(key).inflow += amt;
      }
    }
    const series = [];
    for (let k = firstKey; k <= curKey; k++) {
      const mo = getMonth(k);
      mo.spendFI = 0; mo.spendEss = 0;
      for (const [cid, v] of Object.entries(mo.byCat)) {
        if (spendingCatIds.has(cid)) { mo.spendFI += v; if (essentialCatIds.has(cid)) mo.spendEss += v; }
      }
      mo.label = monthLabel(mo.y, mo.m);
      series.push(mo);
    }
    const complete = series.slice(0, -1); // exclude the in-progress month from averages
    const N = clamp(s.avgMonths || 12, 1, complete.length || 1);
    const win = complete.slice(-N);
    const avg = f => win.length ? win.reduce((a, m) => a + f(m), 0) / win.length : 0;
    const spendFI = Math.max(0, avg(m => m.spendFI));
    const spendEss = Math.max(0, avg(m => m.spendEss));
    const spendAll = Math.max(0, avg(m => m.outAll));
    const inflow = avg(m => m.inflow);
    const budgetSaving = inflow - spendAll;

    // outside-the-budget contributions (LB's own asset projection settings)
    const mc = ((data.budget.settings || {}).assetProjections || {}).monthlyContributions || {};
    const autoOutside = Object.entries(mc).filter(([id]) => investedIds.has(id) && acctById[id] && !isOnBudget(acctById[id])).reduce((a, [, v]) => a + v / SCALE, 0);
    const outsideMonthly = s.outsideMonthly === null || s.outsideMonthly === undefined || s.outsideMonthly === '' ? autoOutside : Number(s.outsideMonthly);
    const saving = (s.surplusInvested ? Math.max(0, budgetSaving) : 0) + outsideMonthly;

    // days of buffer (liquid − cards) ÷ daily spend at chosen pace
    const paceMonths = clamp(Math.round((s.bufferPace || 360) / 30), 1, complete.length || 1);
    const paceWin = complete.slice(-paceMonths);
    const paceDays = paceWin.reduce((a, m) => a + new Date(m.y, m.m + 1, 0).getDate(), 0) || 30;
    const dailySpend = paceWin.reduce((a, m) => a + m.spendFI, 0) / paceDays;
    const bufferCash = liquid + (s.bufferCards === false ? 0 : cards);
    const bufferDays = dailySpend > 0 ? bufferCash / dailySpend : Infinity;

    // debts: payoff timeline from balance, APR and observed payments
    const liabProj = ((data.budget.settings || {}).liabilityProjections || {}).accounts || {};
    const debts = accounts.filter(a => a.state === 'ACTIVE' && isLiability(a) && bal(a.id) < 0).map(a => {
      const B = -bal(a.id);
      // payments actually made (on-budget transfer legs into this loan), by month offset from now
      const paidByMonth = {}, scheduled = {};
      for (const t of transactions) {
        if (t.type !== 'TRANSFER' || t.transferAccountId !== a.id || t.amount >= 0) continue;
        const from = acctById[t.accountId]; if (!from || !isOnBudget(from)) continue;
        const d = new Date(t.dateEpoch * 1000);
        const off = (d.getFullYear() - now.getFullYear()) * 12 + (d.getMonth() - now.getMonth());
        if (t.dateEpoch > nowEpoch) scheduled[Math.max(0, off)] = (scheduled[Math.max(0, off)] || 0) - t.amount / SCALE;
        else paidByMonth[off] = (paidByMonth[off] || 0) - t.amount / SCALE;
      }
      const activeMonths = Object.keys(paidByMonth).map(Number).filter(o => o < 0 && o >= -N);
      const observed = activeMonths.length ? activeMonths.reduce((x, o) => x + paidByMonth[o], 0) / activeMonths.length : 0;
      const lp = liabProj[a.id];
      const projected = lp ? ((lp.basePayment || 0) + (lp.extraPayment || 0)) / SCALE : 0;
      const ongoing = projected > 0 ? projected : observed;
      const scheduledTotal = Object.values(scheduled).reduce((x, v) => x + v, 0);
      const i = Math.max(0, (a.interestRate || 0) / 100 / 12);
      // month-by-month payoff simulation: scheduled payments where they exist, ongoing payment otherwise
      let n = null, b = B;
      if (ongoing > 0 || scheduledTotal > 0) {
        for (let t = 0; t < 1200; t++) {
          b = b * (1 + i) - (scheduled[t] !== undefined ? scheduled[t] : ongoing);
          if (b <= 0) { n = t + 1; break; }
          if (t > 24 && b >= B && scheduled[t] === undefined) break; // payment doesn't cover interest
        }
      }
      let inSpending = false, catId = null;
      for (const t of transactions) {
        if (t.type === 'TRANSFER' && t.transferAccountId === a.id && t.bucketId && t.amount < 0) {
          const bk = bucketById[t.bucketId]; if (bk) { catId = bk.categoryId; inSpending = spendingCatIds.has(bk.categoryId); break; }
        }
      }
      // what the spending history already contains for this loan (averaged the same way)
      const inSpendAvg = inSpending ? avg(m => m.toLiab[a.id] || 0) : 0;
      return { id: a.id, name: a.name, group: String((a.accountGroup && typeof a.accountGroup === 'object' ? a.accountGroup.name : a.accountGroup) || ''), balance: B, rate: a.interestRate || 0, payment: ongoing, observed, projected, scheduledTotal, scheduledMonths: Object.keys(scheduled).length, sched: scheduled, months: n, inSpending, catId, inSpendAvg, payoffDate: n !== null ? dateAfterMonths(n) : null };
    }).sort((x, y) => (x.months ?? 9e9) - (y.months ?? 9e9));
    // loan principal: what each month's payments reduced the balance by (payment − interest on today's balance)
    for (const mo of series) mo.principal = debts.reduce((a, d) => a + Math.max(0, (mo.toLiab[d.id] || 0) - d.balance * d.rate / 100 / 12), 0);
    const principalMonthly = avg(m => m.principal);
    const savingsRateWithPrincipal = inflow + outsideMonthly > 0 ? (saving + principalMonthly) / (inflow + outsideMonthly) : 0;

    // returns
    const g = (Number(s.growth) || 0) / 100, inf = (Number(s.inflation) || 0) / 100;
    const realAnnual = (1 + g) / (1 + inf) - 1;
    const rm = Math.pow(1 + realAnnual, 1 / 12) - 1;
    const wr = Math.max(0.1, Number(s.wr) || 3.75) / 100;
    const multiple = s.fiMultiple ? Number(s.fiMultiple) : 1 / wr;
    const age = s.age ? Number(s.age) : null;
    // Whole-year ages put every milestone in the month you fill the form in. A
    // birth month, when given, moves them to the month you actually get there.
    const birthMonth = clamp(Number(s.birthMonth) || 0, 0, 12);
    const sinceBirthday = birthMonth ? ((now.getMonth() + 1 - birthMonth) + 12) % 12 : 0;
    const monthAtAge = y => age ? Math.max(0, Math.round((y - age) * 12) - sinceBirthday) : null;
    const ssMonthly = Number(s.ssMonthly) || 0;
    const ssMonth = age && ssMonthly > 0 && Number(s.ssAge) > age ? monthAtAge(Number(s.ssAge)) : null;
    const HORIZON = age ? Math.max(12, Math.round((100 - age) * 12)) : 50 * 12;
    const windfallAmount = Math.max(0, Number(s.windfallAmount) || 0);
    const windfallMonth = windfallAmount > 0 && s.windfallYear ? Math.max(0, (Number(s.windfallYear) - now.getFullYear()) * 12 - now.getMonth()) : null;

    // required nest egg at month t given monthly spending need (with Social Security bridge)
    const annuityPV = (pmt, n) => rm === 0 ? pmt * n : pmt * (1 - Math.pow(1 + rm, -n)) / rm;
    const required = (t, spendM, incomeM) => {
      const need = Math.max(0, spendM - incomeM);
      if (ssMonth === null || t >= ssMonth) return Math.max(0, spendM - incomeM - (ssMonth !== null ? ssMonthly : 0)) * 12 * multiple;
      const low = Math.max(0, spendM - incomeM - ssMonthly) * 12 * multiple;
      const bridge = ssMonth - t;
      return low * Math.pow(1 + rm, -bridge) + annuityPV(need, bridge);
    };

    // ── loans and the home ─────────────────────────────────────────
    // Ordinary spending is held steady in today's dollars (it rises with
    // inflation). Loan payments are fixed in dollars and end, so they are
    // valued as what it takes to clear them — the cheaper of the balance and
    // the remaining payments at your return — not 25× a year of payments.
    const infm = Math.pow(1 + inf, 1 / 12) - 1;
    const loanSet = kind => debts.filter(d => d.inSpending && (kind !== 'lean' || essentialCatIds.has(d.catId)));
    const loanHist = list => list.reduce((a, d) => a + (d.inSpendAvg || 0), 0);
    const monthsLeft = (b, i, p) => { if (b <= 0) return 0; if (p <= 0) return Infinity; if (i === 0) return b / p; if (p <= b * i) return Infinity; return -Math.log(1 - b * i / p) / Math.log(1 + i); };
    const pvPay = (p, n, gm) => !isFinite(n) ? Infinity : (Math.abs(gm) < 1e-12 ? p * n : p * (1 - Math.pow(1 + gm, -n)) / gm);

    const grpOf = a => String((a && a.accountGroup && typeof a.accountGroup === 'object' ? a.accountGroup.name : a && a.accountGroup) || '');
    const homeish = /propert|real estate|home|house/i;
    const mortgage = debts.filter(d => /mortgage/i.test(d.name) || homeish.test(d.group)).sort((x, y) => y.balance - x.balance)[0] || null;
    const homeScore = a => (/primary|house|residence/i.test(a.name) ? 2 : /home/i.test(a.name) ? 1 : 0) + (/propert|real estate/i.test(grpOf(a)) ? 0.5 : 0);
    const homeAsset = accounts.filter(a => a.state === 'ACTIVE' && isAsset(a) && bal(a.id) > 0 && homeScore(a) >= 1)
      .sort((x, y) => homeScore(y) - homeScore(x) || bal(y.id) - bal(x.id))[0] || null;
    const homeValue = homeAsset ? bal(homeAsset.id) : 0;
    const salePrice0 = Number(s.homeSalePrice) > 0 ? Number(s.homeSalePrice) : homeValue;
    const apprAnnual = homeAsset ? (homeAsset.interestRate || 0) / 100 : 0;
    const homeCostRe = /property tax|home insurance|homeowner|\bhoa\b|home maint|home improv/i;
    const homeCostItems = buckets.filter(b => !b.archived && homeCostRe.test(b.name)).map(b => ({ id: b.id, name: b.name, monthly: Math.max(0, win.length ? win.reduce((a, mo) => a + (mo.byBucket[b.id] || 0), 0) / win.length : 0) })).filter(x => x.monthly > 0.5);
    const homeCostsAuto = homeCostItems.reduce((a, x) => a + x.monthly, 0);
    const sellMonth = s.homeSellYear ? Math.max(0, (Number(s.homeSellYear) - now.getFullYear()) * 12 - now.getMonth()) : null;
    const plan = {
      payoff: !!s.homePayoff && !!mortgage && windfallMonth !== null,
      sellMonth: sellMonth !== null && (homeAsset || Number(s.homeSalePrice) > 0) ? sellMonth : null,
      sellCost: clamp(Number(s.homeSellCostPct) || 0, 0, 30) / 100,
      costsStop: s.homeCostsStop === null || s.homeCostsStop === undefined || s.homeCostsStop === '' ? homeCostsAuto : Math.max(0, Number(s.homeCostsStop) || 0),
      newCost: Math.max(0, Number(s.homeNewCost) || 0),
      newCash: Math.max(0, Number(s.homeNewCash) || 0),
    };

    // projection engine
    function project(opts) {
      const loans0 = loanSet('base');
      const o = Object.assign({ baseM: Math.max(0, spendFI - loanHist(loans0)), loans: loans0, savingM: saving, cutPct: 0, extraSaving: 0, ptIncome: 0, debtAware: s.debtAware, stopSaving: false, wrOverride: null, rmOverride: null }, opts || {});
      const rmx = o.rmOverride ?? rm;
      const gmx = (1 + rmx) * (1 + infm) - 1; // dollar (nominal) return, for valuing fixed payments
      const multX = o.wrOverride ? 1 / o.wrOverride : multiple;
      const req = (t, spendM, incomeM) => {
        if (o.wrOverride === null && o.rmOverride === null) return required(t, spendM, incomeM);
        const ann = (pmt, n) => rmx === 0 ? pmt * n : pmt * (1 - Math.pow(1 + rmx, -n)) / rmx;
        const need = Math.max(0, spendM - incomeM);
        if (ssMonth === null || t >= ssMonth) return Math.max(0, spendM - incomeM - (ssMonth !== null ? ssMonthly : 0)) * 12 * multX;
        const low = Math.max(0, spendM - incomeM - ssMonthly) * 12 * multX;
        return low * Math.pow(1 + rmx, -(ssMonth - t)) + ann(need, ssMonth - t);
      };
      const inSet = new Set(o.loans.map(d => d.id));
      const ds = debts.map(d => ({ id: d.id, bal: d.balance, i: Math.max(0, d.rate / 100 / 12), pay: d.payment || 0, obs: d.observed || 0, sched: d.sched || {}, inSp: inSet.has(d.id), active: d.balance > 0, endedAt: null }));
      const mort = mortgage ? ds.find(d => d.id === mortgage.id) : null;
      let moved = false, paidOffAt = null, movedAt = null, saleNet = null;
      const pts = []; let inv = invested; let fiMonth = null; let coastMonth = null; let coastInv = invested;
      for (let t = 0; t <= HORIZON; t++) {
        const defl = Math.pow(1 + infm, t);
        // one-off events this month
        if (windfallMonth !== null && t === windfallMonth) {
          let w = windfallAmount;
          if (plan.payoff && mort && mort.active) {
            const used = Math.min(w, mort.bal / defl); // the balance in today's dollars
            mort.bal -= used * defl; w -= used;
            if (mort.bal <= 1) { mort.bal = 0; mort.active = false; mort.endedAt = t; paidOffAt = t; }
          }
          inv += w; coastInv += w;
        }
        if (plan.sellMonth !== null && t === plan.sellMonth && !moved) {
          const value = salePrice0 * Math.pow((1 + apprAnnual) / (1 + inf), t / 12); // today's dollars
          const owed = mort && mort.active ? mort.bal / defl : 0;
          saleNet = value * (1 - plan.sellCost) - owed;
          inv += saleNet - plan.newCash; coastInv += saleNet - plan.newCash;
          if (mort && mort.active) { mort.active = false; mort.bal = 0; mort.endedAt = t; }
          moved = true; movedAt = t;
        }
        let activeLoans = 0, freedLoans = 0, extraFromSaving = 0, owed = 0;
        for (const d of ds) {
          if (!d.inSp) continue;
          if (d.active) {
            activeLoans += d.obs / defl;
            extraFromSaving += Math.max(0, d.pay - d.obs) / defl; // planned extra principal comes out of saving
            owed += Math.min(d.bal, pvPay(d.pay, monthsLeft(d.bal, d.i, d.pay), gmx)) / defl;
          } else freedLoans += d.obs / defl;
        }
        const homeAdj = moved ? plan.newCost - plan.costsStop : 0;
        const base = Math.max(0, (o.baseM + homeAdj) * (1 - o.cutPct));
        const spendT = base + activeLoans;
        const ptEnd = ssMonth !== null ? ssMonth : (age && s.retireAge ? Math.round((Number(s.retireAge) - age) * 12) : Infinity);
        const income = t < ptEnd ? o.ptIncome : 0;
        const target = req(t, base, income) + owed;
        if (fiMonth === null && inv >= target) fiMonth = t;
        if (coastMonth === null && coastInv >= target) coastMonth = t;
        pts.push({ t, inv, target, coast: coastInv, spend: spendT, owed });
        const saveT = o.stopSaving ? 0 : (o.savingM + o.extraSaving + o.baseM * o.cutPct + (o.debtAware ? freedLoans : 0) - extraFromSaving - homeAdj);
        inv = inv * (1 + rmx) + saveT;
        coastInv = coastInv * (1 + rmx);
        for (const d of ds) {
          if (!d.active) continue;
          d.bal = d.bal * (1 + d.i) - (d.sched[t] !== undefined ? d.sched[t] : d.pay);
          if (d.bal <= 0.5) { d.bal = 0; d.active = false; d.endedAt = t + 1; }
        }
      }
      const atFI = fiMonth !== null ? pts[fiMonth] : null;
      return { pts, fiMonth, coastMonth, fiDate: fiMonth !== null ? dateAfterMonths(fiMonth) : null, coastDate: coastMonth !== null ? dateAfterMonths(coastMonth) : null, targetNow: pts[0].target, owedNow: pts[0].owed, targetAtFI: atFI ? atFI.target : null, spendAtFI: atFI ? atFI.spend : null, horizon: HORIZON, paidOffAt, movedAt, saleNet, mortgageEndsAt: mort ? mort.endedAt : null };
    }

    const base = project();
    const leanLoans = loanSet('lean');
    const lean = project({ baseM: Math.max(0, spendEss - loanHist(leanLoans)), loans: leanLoans });
    const fat = project({ baseM: Math.max(0, spendFI - loanHist(loanSet('base'))) * (Number(s.fatMultiple) || 1.25) });
    const scen = s.scen || DEFAULTS.scen;
    const scenario = project({ cutPct: clamp(Number(scen.cut) || 0, 0, 90) / 100, extraSaving: Number(scen.extra) || 0, ptIncome: Number(scen.pt) || 0 });

    // ── when you can actually stop working (the scan is stopWorkingScan, below) ──
    // Which accounts you can reach, and when. The guess is by name; s.accessTiers overrides it.
    const tierAuto = a => {
      const n = (a.name || '') + ' ' + grpName(a);
      if (/\b457\b/.test(n)) return 'now';                       // governmental 457: any age once you separate
      if (/\bhsa\b|health savings/i.test(n)) return 'a59';        // medical only before 65
      if (/\bira\b|roth/i.test(n)) return 'a59';                  // the rule of 55 never covers an IRA
      if (/401\s*\(?k\)?|403\s*\(?b\)?|\borp\b|\btsp\b|pension|annuit/i.test(n)) return 'r55';
      return 'now';                                             // brokerage, savings, cash
    };
    const pretaxAuto = a => {
      const n = (a.name || '') + ' ' + grpName(a);
      if (/roth|\bhsa\b|health savings/i.test(n)) return false;
      return /\b457\b|401|403|\borp\b|\bira\b|\btsp\b|pension|annuit/i.test(n);
    };
    const tierOverrides = s.accessTiers || {};
    const stopAccounts = accounts.filter(a => investedIds.has(a.id) && bal(a.id) > 0)
      .map(a => ({ id: a.id, name: a.name, group: grpName(a), bal: bal(a.id), tier: tierOverrides[a.id] || tierAuto(a), pretax: pretaxAuto(a) }))
      .sort((x, y) => y.bal - x.bal);
    const pots0 = { now: { free: 0, tax: 0 }, r55: { free: 0, tax: 0 }, a59: { free: 0, tax: 0 } };
    for (const a of stopAccounts) pots0[a.tier][a.pretax ? 'tax' : 'free'] += a.bal;
    const medicareAge = Number(s.healthUntilAge) || 65;
    const yearAtMonth = t => now.getFullYear() + Math.floor((now.getMonth() + t) / 12);
    const m55 = monthAtAge(55);
    const stopIn = {
      pots0, baseM: Math.max(0, spendFI - loanHist(loanSet('base'))), saving,
      debts, mortgageId: mortgage ? mortgage.id : null, plan,
      windfallMonth, windfallAmount, salePrice0, apprAnnual, inf, infm, rm, ssMonth, ssMonthly,
      m55, m59: monthAtAge(59.5), mMedicare: monthAtAge(medicareAge),
      year55: m55 === null ? null : yearAtMonth(m55),
      healthPremium: Math.max(0, Number(s.healthPremium) || 0),
      withdrawTax: (s.withdrawTax === null || s.withdrawTax === undefined ? 15 : Number(s.withdrawTax)) / 100,
      debtAware: s.debtAware !== false, horizon: HORIZON, cap: 480,
      startYear: now.getFullYear(), startMonth: now.getMonth()
    };
    // Only the FIRE Forecast page reads this, so the scan waits until it's asked for:
    // the Retirement Horizon widget builds the same model on every budget page.
    let stopMemo = null;
    const stopLazy = () => stopMemo || (stopMemo = Object.assign(stopWorkingScan(stopIn), { accounts: stopAccounts, pots0, input: stopIn, medicareAge, m55, m59: monthAtAge(59.5), mMedicare: monthAtAge(medicareAge), year55: stopIn.year55 }));

    // runway if income stopped today
    const total = invested + Math.max(0, liquidNotInvested) + cards;
    const lastsNoGrowth = spendFI > 0 ? total / spendFI : Infinity;
    const lastsGrowth = spendFI > 0 ? (total * rm >= spendFI ? Infinity : (rm === 0 ? total / spendFI : -Math.log(1 - total * rm / spendFI) / Math.log(1 + rm))) : Infinity;

    // savings rate & "shockingly simple math"
    const savingsRate = inflow + outsideMonthly > 0 ? saving / (inflow + outsideMonthly) : 0;

    // sensitivity grid
    // your own withdrawal rate and real return get a column and a row of their own, so the highlighted cell is exactly your plan
    const wrMine = Math.round(wr * 10000) / 100, retMine = Math.round(realAnnual * 1000) / 10;
    const wrs = [...new Set([3, 3.5, 4, 4.5, 5, wrMine])].sort((a, b) => a - b);
    const rets = [...new Set([3, 4, 5, 6, 7, 8, retMine])].sort((a, b) => a - b);
    const grid = rets.map(r => wrs.map(w => project({ wrOverride: w === wrMine ? wr : w / 100, rmOverride: r === retMine ? rm : Math.pow(1 + r / 100, 1 / 12) - 1 }).fiMonth));

    // category breakdown for history chart
    const catTotals = {};
    for (const m of win) for (const [cid, v] of Object.entries(m.byCat)) if (spendingCatIds.has(cid)) catTotals[cid] = (catTotals[cid] || 0) + v;
    const topCats = Object.entries(catTotals).sort((a, b) => b[1] - a[1]).map(([id]) => id);

    return {
      now, accounts, catOrder, catById, acctById, bal, investedIds, spendingCatIds, essentialCatIds, savingsBucketIds, bucketById, buckets, principalMonthly, savingsRateWithPrincipal,
      liquid, cards, invested, liquidNotInvested, total,
      series, complete, win, N, spendFI, spendEss, spendAll, inflow, budgetSaving, outsideMonthly, autoOutside, saving, savingsRate,
      dailySpend, bufferCash, bufferDays, paceDays,
      debts, g, inf, realAnnual, rm, wr, multiple, age, birthMonth, sinceBirthday, ssMonth, ssMonthly, HORIZON, windfallAmount, windfallMonth,
      ageAt: t => age ? Math.floor(age + (sinceBirthday + t) / 12) : null,
      mortgage, homeAsset, homeValue, salePrice0, apprAnnual, homeCostItems, homeCostsAuto, plan,
      base, lean, fat, scenario, project, lastsNoGrowth, lastsGrowth,
      get stop() { return stopLazy(); }, wrs, rets, grid, wrMine, retMine, topCats, catTotals,
      progress: base.targetNow > 0 ? invested / base.targetNow : 0,
      withdrawNow: invested * wr / 12
    };
  }

  /** Per bucket: available today, month-end available for the last 13 months, and what is
   *  already known about the months ahead (assignments made in advance, scheduled transactions,
   *  the quick-assign rule). Same rule as Liquid Budget's Available: assignments + bucket activity,
   *  on-budget↔on-budget transfers left out, negative balances reset at each new month. */
  function buildBucketSeries(data) {
    const { accounts, buckets, transactions, categories } = data;
    const now = new Date();
    const nowEpoch = Math.floor(new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59).getTime() / 1000);
    const acctById = Object.fromEntries(accounts.map(a => [a.id, a]));
    const curKey = now.getFullYear() * 12 + now.getMonth();
    const act = {}, sched = {}; // bucketId -> {monthKey: amount}  (past/today, and scheduled after today)
    const add = (map, bid, k, v) => { (map[bid] = map[bid] || {})[k] = (map[bid][k] || 0) + v; };
    for (const t of transactions) {
      if (t.type === 'TRANSFER' && isOnBudget(acctById[t.accountId] || {}) && isOnBudget(acctById[t.transferAccountId] || {})) continue;
      const map = t.dateEpoch > nowEpoch ? sched : act;
      const d = new Date(t.dateEpoch * 1000); const k = d.getFullYear() * 12 + d.getMonth();
      if (t.bucketSplit && t.bucketSplit.allocations) { const sign = Math.sign(t.amount) || -1; for (const [bid, v] of Object.entries(t.bucketSplit.allocations)) add(map, bid, k, sign * Math.abs(v) / SCALE); }
      else if (t.bucketId) add(map, t.bucketId, k, t.amount / SCALE);
    }
    const out = {};
    for (const b of buckets) {
      const asg = {}; for (const a of b.assignments || []) { const k = a.year * 12 + (a.month - 1); asg[k] = (asg[k] || 0) + a.amount / SCALE; }
      const a2 = act[b.id] || {};
      const keys = new Set([...Object.keys(asg).map(Number).filter(k => k <= curKey), ...Object.keys(a2).map(Number)]);
      const first = keys.size ? Math.min(...keys) : curKey;
      const hist = {}; let av = 0;
      for (let k = Math.min(first, curKey - 13); k <= curKey; k++) { av = Math.max(0, av) + (asg[k] || 0) + (a2[k] || 0); hist[k] = av; }
      const series = []; for (let k = curKey - 12; k <= curKey; k++) series.push(hist[k] !== undefined ? hist[k] : 0);
      const futAsg = {}; for (const [k, v] of Object.entries(asg)) if (Number(k) > curKey) futAsg[k] = v;
      const sc = {}; for (const [k, v] of Object.entries(sched[b.id] || {})) if (Number(k) >= curKey) sc[k] = v;
      out[b.id] = { id: b.id, name: b.name, categoryId: b.categoryId, archived: !!b.archived, available: hist[curKey] || 0, series, firstKey: first,
        prev: hist[curKey - 1] || 0, curAssigned: asg[curKey] || 0, futAsg, sched: sc, qa: b.quickAssign || null };
    }
    return { buckets: out, curKey, catOrder: [...categories].sort((a, b) => a.position - b.position), bucketOrder: [...buckets].sort((a, b) => a.position - b.position) };
  }

  /** What a bucket's quick assign asks for in month k, given the balance carried in. Same reading as
   *  the All Money Assigned widget (fixed amount; top-off / minimum refill to the amount; target spread
   *  over the months to its date), plus endAmount as "stop once it holds this much". */
  function qaNeed(q, k, carried) {
    if (!q || q.disabled || !(q.amount > 0)) return 0;
    if (q.snoozedUntil) {
      const [sy, sm, sd] = String(q.snoozedUntil).slice(0, 10).split('-').map(Number);
      const sk = sy * 12 + (sm - 1);
      if (k < sk || (k === sk && sd > 1)) return 0;
    }
    const amt = q.amount / SCALE, rec = Number(q.recurrenceMonths) || 0, c = Math.max(0, carried);
    let need;
    if (q.type === 'TARGET') {
      if (!q.target) return 0;
      const [ty, tm] = String(q.target).slice(0, 7).split('-').map(Number);
      let due = ty * 12 + (tm - 1);
      if (k > due) { if (rec < 1) return 0; due += rec * Math.ceil((k - due) / rec); }
      need = Math.max(0, amt - c) / (due - k + 1);
    } else if (q.type === 'MINIMUM' || q.topOff) need = Math.max(0, amt - c);
    else need = rec > 1 ? amt / rec : amt;
    if (q.endAmount != null && q.endAmount > 0) need = Math.min(need, Math.max(0, q.endAmount / SCALE - c));
    return need;
  }
  const qaActive = q => !!(q && !q.disabled && q.amount > 0);

  /** Month-by-month balances of the goal's buckets if the plan is followed: each month gets what is
   *  already assigned to it, or the quick assign if that is more (an unset or $0 month gets the quick
   *  assign), plus anything scheduled in that bucket. Whatever of this month's quick assign isn't
   *  assigned yet lands in month 1. No other spending is assumed. */
  function simulatePlan(bs, gm, months) {
    const totals = new Array(months + 1).fill(0), contrib = new Array(months + 1).fill(0), sched = new Array(months + 1).fill(0);
    const perBucket = {};
    for (const b of bs) {
      const pc = perBucket[b.id] = new Array(months + 1).fill(0);
      totals[0] += b.available;
      const topUp = b.curAssigned >= 0 ? Math.max(0, qaNeed(b.qa, gm.curKey, b.prev) - b.curAssigned) : 0;
      let bal = b.available + topUp + (b.sched[gm.curKey] || 0);
      pc[1] += topUp; contrib[1] += topUp; sched[1] += b.sched[gm.curKey] || 0;
      for (let i = 1; i <= months; i++) {
        const k = gm.curKey + i;
        const need = qaNeed(b.qa, k, bal);
        const a = b.futAsg[k];
        const put = a > 0 ? Math.max(a, need) : a < 0 ? a : need;
        const sc = b.sched[k] || 0;
        bal = Math.max(0, bal) + put + sc;
        pc[i] += put; contrib[i] += put; sched[i] += sc;
        totals[i] += bal;
      }
    }
    return { totals, contrib, sched, perBucket };
  }

  const PLAN_MONTHS = 600;
  function goalStats(goal, gm) {
    const all = (goal.bucketIds || []).map(id => gm.buckets[id]);
    const missing = (goal.bucketIds || []).filter(id => !gm.buckets[id]);
    const inGoal = all.filter(Boolean);
    const bs = inGoal.filter(b => !b.archived);          // counted
    const archived = inGoal.filter(b => b.archived);     // kept only for the 12-month history
    // history includes archived buckets still in the goal, so money moved out of them into the
    // goal's other buckets doesn't read as a swing in the pace
    const series = Array.from({ length: 13 }, (_, i) => inGoal.reduce((a, b) => a + b.series[i], 0));
    const current = bs.reduce((a, b) => a + b.available, 0);
    const target = Number(goal.target) || 0;
    const remaining = Math.max(0, target - current);
    const progress = target > 0 ? clamp(current / target, 0, 1) : 0;
    const reached = target > 0 && current >= target - 0.005;

    // last 12 complete months (month-end balances, index 0..11)
    const complete = series.slice(0, 12);
    const diffs = []; for (let i = 1; i < complete.length; i++) diffs.push(complete[i] - complete[i - 1]);
    const avgChange = diffs.length ? diffs.reduce((a, v) => a + v, 0) / diffs.length : 0;
    const histMonths = reached ? 0 : avgChange > 0 ? remaining / avgChange : null;

    // the plan: quick assigns + assignments already made for coming months + scheduled transactions
    const sim = simulatePlan(bs, gm, PLAN_MONTHS);
    const planHas = bs.some(b => qaActive(b.qa) || Object.values(b.futAsg).some(v => v !== 0) || Object.values(b.sched).some(v => v !== 0));
    let planMonths = reached ? 0 : null;
    if (!reached) for (let i = 1; i <= PLAN_MONTHS; i++) if (sim.totals[i] >= target - 0.005) { planMonths = i; break; }
    const sum = (arr, a, b) => { let s = 0; for (let i = a; i <= b && i < arr.length; i++) s += arr[i]; return s; };
    const planAvg12 = sum(sim.contrib, 1, 12) / 12;
    const planLevel = sim.totals[PLAN_MONTHS];

    const monthly = Number(goal.monthly) > 0 ? Number(goal.monthly) : null;
    const customMonths = reached ? 0 : monthly ? Math.ceil(remaining / monthly - 1e-9) : null;

    const mode = goal.pace === 'history' || goal.pace === 'plan' ? goal.pace : goal.pace === 'custom' && monthly ? 'custom' : planHas ? 'plan' : 'history';
    const selMonths = mode === 'plan' ? planMonths : mode === 'custom' ? customMonths : (histMonths === null ? null : Math.ceil(histMonths - 1e-9));
    const etaOf = mm => mm !== null && mm !== undefined && isFinite(mm) ? dateAfterMonths(Math.ceil(mm)) : null;

    // what it takes: per month from next month through the target month (or 12 / 24 months)
    const schedThrough = n => sum(sim.sched, 1, n);
    const needIn = n => n > 0 ? Math.max(0, target - current - schedThrough(n)) / n : null;
    let targetDate = null, monthsToDate = null, neededPerMonth = null, planPerMonthToDate = null, planAtDate = null, extraPerMonth = null;
    if (goal.targetDate) {
      const [y, m] = String(goal.targetDate).split('-').map(Number);
      if (y && m) {
        targetDate = new Date(y, m - 1, 1);
        monthsToDate = (y * 12 + (m - 1)) - gm.curKey;
        if (monthsToDate > 0) {
          neededPerMonth = needIn(monthsToDate);
          const n = Math.min(monthsToDate, PLAN_MONTHS);
          planPerMonthToDate = sum(sim.contrib, 1, n) / n;
          planAtDate = sim.totals[n];
          extraPerMonth = Math.max(0, target - planAtDate) / n;
        } else neededPerMonth = remaining > 0 ? Infinity : 0;
      }
    }
    return {
      bs, archived, missing, series, current, target, remaining, progress, reached,
      avgChange, histMonths, histEta: etaOf(histMonths),
      plan: { has: planHas, totals: sim.totals, contrib: sim.contrib, perBucket: sim.perBucket, months: planMonths, eta: etaOf(planMonths), avg12: planAvg12, next: sim.contrib[1], level: planLevel },
      monthly, customMonths, customEta: etaOf(customMonths),
      mode, monthsToGo: selMonths, etaDate: etaOf(selMonths),
      targetDate, monthsToDate, neededPerMonth, planPerMonthToDate, planAtDate, extraPerMonth,
      needIn12: needIn(12), needIn24: needIn(24)
    };
  }


  // ──────────────── when you can actually stop working ────────────────
  /**
   * The FI target asks one question: is the pile big enough? This asks the
   * harder one — if you stopped earning in month q, could you *reach* the money
   * every month from then to the horizon?
   *
   * Three tiers, because the tax code won't let you touch it all at once:
   *   now — taxable, cash, and a governmental 457 (no penalty at any age once
   *         you separate from the employer that sponsors it)
   *   r55 — an employer 401(k)/403(b)/ORP, penalty-free only if you leave in or
   *         after the calendar year you turn 55, and only that employer's plan;
   *         otherwise it waits with the rest
   *   a59 — IRAs and everything else: 59½
   *
   * Each tier splits into money that is taxed on the way out and money that
   * isn't, so pre-tax withdrawals are grossed up at `withdrawTax`. Retiree
   * health premiums are added from the month you stop until Medicare.
   *
   * Returns the earliest feasible month under both readings of the rule of 55,
   * since your plan may not offer partial withdrawals after you separate.
   */
  function stopWorkingScan(o) {
    const TIERS = ['now', 'r55', 'a59'];
    const horizon = o.horizon, cap = Math.min(horizon, o.cap || 480);
    const tax = clamp(Number(o.withdrawTax) || 0, 0, 0.6);
    const yearOf = t => o.startYear + Math.floor((o.startMonth + t) / 12);

    function run(q, useR55) {
      const pots = {}; for (const k of TIERS) pots[k] = { free: o.pots0[k].free, tax: o.pots0[k].tax };
      const ds = (o.debts || []).map(d => ({ bal: d.balance, i: Math.max(0, (d.rate || 0) / 100 / 12), pay: d.payment || 0, obs: d.observed || 0, sched: d.sched || {}, inSp: !!d.inSpending, isMort: d.id === o.mortgageId, active: d.balance > 0 }));
      const mort = ds.find(d => d.isMort) || null;
      const r55ok = useR55 && o.year55 !== null && yearOf(q) >= o.year55;
      const wait = o.m59 === null ? 0 : o.m59; // no age set: treat everything as reachable
      const unlock = { now: 0, r55: r55ok ? q : wait, a59: wait };
      let moved = false, low = Infinity, lowAt = null, lowReach = Infinity, lowReachAt = null, firstDraw = null;
      const spread = amt => { // new saving lands in the same proportions as what is already there
        let tot = 0; for (const k of TIERS) tot += pots[k].free + pots[k].tax;
        if (tot <= 0) { pots.now.free += amt; return; }
        for (const k of TIERS) { pots[k].free += amt * pots[k].free / tot; pots[k].tax += amt * pots[k].tax / tot; }
      };
      for (let t = 0; t <= horizon; t++) {
        const defl = Math.pow(1 + o.infm, t);
        if (o.windfallMonth !== null && t === o.windfallMonth) {
          let w = o.windfallAmount;
          if (o.plan.payoff && mort && mort.active) {
            const used = Math.min(w, mort.bal / defl);
            mort.bal -= used * defl; w -= used;
            if (mort.bal <= 1) { mort.bal = 0; mort.active = false; }
          }
          pots.now.free += w; // an inheritance or a sale arrives as money you can spend
        }
        if (o.plan.sellMonth !== null && t === o.plan.sellMonth && !moved) {
          const value = o.salePrice0 * Math.pow((1 + o.apprAnnual) / (1 + o.inf), t / 12);
          const owed = mort && mort.active ? mort.bal / defl : 0;
          pots.now.free += Math.max(0, value * (1 - o.plan.sellCost) - owed - o.plan.newCash);
          if (mort && mort.active) { mort.active = false; mort.bal = 0; }
          moved = true;
        }
        let activeLoans = 0, freed = 0;
        for (const d of ds) { if (!d.inSp) continue; if (d.active) activeLoans += d.obs / defl; else freed += d.obs / defl; }
        const housing = moved ? o.plan.newCost - o.plan.costsStop : 0;
        const health = t >= q && o.mMedicare !== null && t < o.mMedicare ? o.healthPremium : 0;
        const spend = Math.max(0, o.baseM + housing) + activeLoans + health;
        const income = o.ssMonth !== null && t >= o.ssMonth ? o.ssMonthly : 0;
        if (t < q) spread(o.saving + (o.debtAware ? freed : 0));
        else {
          if (firstDraw === null) firstDraw = spend;
          let need = Math.max(0, spend - income);
          for (const k of TIERS) {
            if (need <= 1e-9 || t < unlock[k]) continue;
            const free = Math.min(pots[k].free, need);
            pots[k].free -= free; need -= free;
            if (need > 1e-9 && pots[k].tax > 0) {
              const gross = Math.min(pots[k].tax, need / (1 - tax));
              pots[k].tax -= gross; need -= gross * (1 - tax);
            }
          }
          if (need > 1) {
            let locked = 0; for (const k of TIERS) if (t < unlock[k]) locked += pots[k].free + pots[k].tax;
            return { ok: false, q, failAt: t, lockedAtFail: locked, unlock };
          }
          let left = 0, reach = 0;
          for (const k of TIERS) { const v = pots[k].free + pots[k].tax; left += v; if (t >= unlock[k]) reach += v; }
          if (left < low) { low = left; lowAt = t; }
          if (reach < lowReach) { lowReach = reach; lowReachAt = t; } // how close the bridge comes to breaking
        }
        for (const k of TIERS) { pots[k].free *= 1 + o.rm; pots[k].tax *= 1 + o.rm; }
        for (const d of ds) { if (!d.active) continue; d.bal = d.bal * (1 + d.i) - (d.sched[t] !== undefined ? d.sched[t] : d.pay); if (d.bal <= 0.5) { d.bal = 0; d.active = false; } }
      }
      let end = 0; for (const k of TIERS) end += pots[k].free + pots[k].tax;
      return { ok: true, q, low: low === Infinity ? end : low, lowAt, lowReach: lowReach === Infinity ? end : lowReach, lowReachAt, end, firstDraw, unlock };
    }

    const earliest = useR55 => { for (let q = 0; q <= cap; q++) { const r = run(q, useR55); if (r.ok) return r; } return null; };
    const strict = earliest(false), withR55 = earliest(true);
    return {
      strict, r55: withR55, today: run(0, true), todayStrict: run(0, false), cap,
      helps: !!withR55 && (!strict || withR55.q < strict.q),
      best: withR55 && (!strict || withR55.q < strict.q) ? withR55 : strict
    };
  }

  root.LBTFire = { SCALE, DEFAULTS, isOnBudget, isAsset, isLiability, autoInvested, autoNonEssential, buildModel, buildBucketSeries, goalStats, qaNeed, simulatePlan, stopWorkingScan,
    util: { el, esc, clamp, money, compact, pct, MONTHS, monthLabel, addMonths, dateAfterMonths, fmtMonthDate, yrs, yrsMos, debounce } };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.LBTFire;
})(typeof globalThis !== 'undefined' ? globalThis : this);
