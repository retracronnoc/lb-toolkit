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
    retireAge: null,
    ssMonthly: 0,
    ssAge: 67,
    bufferPace: 360,
    bufferCards: true,   // subtract credit card balances from the buffer
    windfallAmount: 0,   // one-time inheritance / windfall (today's dollars)
    windfallYear: null,
    savingsBucketIds: [],   // buckets whose outflows are saving, not spending (wherever the money goes)
    principalAsSaving: true,// count loan principal as saving in the savings rate
    investedIds: null,   // null = auto
    spendingCatIds: null,// null = auto (all)
    essentialCatIds: null,
    fatMultiple: 1.25,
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
    const getMonth = key => months[key] || (months[key] = { key, y: Math.floor(key / 12), m: key % 12, inflow: 0, byCat: {}, outAll: 0, toLiab: {} });
    const addSpend = (key, bucketId, amt) => {
      const b = bucketById[bucketId]; if (!b || savingsBucketIds.has(bucketId)) return; // savings buckets are saving, not spending
      const mo = getMonth(key);
      mo.byCat[b.categoryId] = (mo.byCat[b.categoryId] || 0) + amt;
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
      let inSpending = false;
      for (const t of transactions) {
        if (t.type === 'TRANSFER' && t.transferAccountId === a.id && t.bucketId && t.amount < 0) {
          const bk = bucketById[t.bucketId]; if (bk) { inSpending = spendingCatIds.has(bk.categoryId); break; }
        }
      }
      return { id: a.id, name: a.name, balance: B, rate: a.interestRate || 0, payment: ongoing, observed, projected, scheduledTotal, scheduledMonths: Object.keys(scheduled).length, months: n, inSpending, payoffDate: n !== null ? dateAfterMonths(n) : null };
    }).sort((x, y) => (x.months ?? 9e9) - (y.months ?? 9e9));
    // loan principal: what each month's payments reduced the balance by (payment − interest on today's balance)
    for (const mo of series) mo.principal = debts.reduce((a, d) => a + Math.max(0, (mo.toLiab[d.id] || 0) - d.balance * d.rate / 100 / 12), 0);
    const principalMonthly = avg(m => m.principal);
    const savingsRateWithPrincipal = inflow + outsideMonthly > 0 ? (saving + principalMonthly) / (inflow + outsideMonthly) : 0;
    const freedByMonth = (t, debtAware) => { // spending freed up by debts already paid off at month t
      if (!debtAware) return 0;
      return debts.reduce((a, d) => a + (d.inSpending && d.months !== null && t >= d.months ? d.payment : 0), 0);
    };

    // returns
    const g = (Number(s.growth) || 0) / 100, inf = (Number(s.inflation) || 0) / 100;
    const realAnnual = (1 + g) / (1 + inf) - 1;
    const rm = Math.pow(1 + realAnnual, 1 / 12) - 1;
    const wr = Math.max(0.1, Number(s.wr) || 3.75) / 100;
    const multiple = s.fiMultiple ? Number(s.fiMultiple) : 1 / wr;
    const age = s.age ? Number(s.age) : null;
    const ssMonthly = Number(s.ssMonthly) || 0;
    const ssMonth = age && ssMonthly > 0 && Number(s.ssAge) > age ? Math.round((Number(s.ssAge) - age) * 12) : null;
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

    // projection engine
    function project(opts) {
      const o = Object.assign({ spendM: spendFI, savingM: saving, cutPct: 0, extraSaving: 0, ptIncome: 0, debtAware: s.debtAware, stopSaving: false, wrOverride: null, rmOverride: null }, opts || {});
      const rmx = o.rmOverride ?? rm;
      const multX = o.wrOverride ? 1 / o.wrOverride : multiple;
      const req = (t, spendM, incomeM) => {
        if (o.wrOverride === null && o.rmOverride === null) return required(t, spendM, incomeM);
        // generic version with overrides
        const ann = (pmt, n) => rmx === 0 ? pmt * n : pmt * (1 - Math.pow(1 + rmx, -n)) / rmx;
        const need = Math.max(0, spendM - incomeM);
        if (ssMonth === null || t >= ssMonth) return Math.max(0, spendM - incomeM - (ssMonth !== null ? ssMonthly : 0)) * 12 * multX;
        const low = Math.max(0, spendM - incomeM - ssMonthly) * 12 * multX;
        return low * Math.pow(1 + rmx, -(ssMonth - t)) + ann(need, ssMonth - t);
      };
      const pts = []; let inv = invested; let fiMonth = null; let coastMonth = null; let coastInv = invested;
      for (let t = 0; t <= HORIZON; t++) {
        const freed = freedByMonth(t, o.debtAware);
        const spendT = Math.max(0, (o.spendM - freed) * (1 - o.cutPct));
        const ptEnd = ssMonth !== null ? ssMonth : (age && s.retireAge ? Math.round((Number(s.retireAge) - age) * 12) : Infinity);
        const income = t < ptEnd ? o.ptIncome : 0;
        if (windfallMonth !== null && t === windfallMonth) { inv += windfallAmount; coastInv += windfallAmount; }
        const target = req(t, spendT, income);
        if (fiMonth === null && inv >= target) fiMonth = t;
        if (coastMonth === null && coastInv >= target) coastMonth = t;
        pts.push({ t, inv, target, coast: coastInv, spend: spendT });
        const saveT = o.stopSaving ? 0 : (o.savingM + freed + o.extraSaving + o.spendM * o.cutPct);
        inv = inv * (1 + rmx) + saveT;
        coastInv = coastInv * (1 + rmx);
      }
      const atFI = fiMonth !== null ? pts[fiMonth] : null;
      return { pts, fiMonth, coastMonth, fiDate: fiMonth !== null ? dateAfterMonths(fiMonth) : null, coastDate: coastMonth !== null ? dateAfterMonths(coastMonth) : null, targetNow: pts[0].target, targetAtFI: atFI ? atFI.target : null, spendAtFI: atFI ? atFI.spend : null, horizon: HORIZON };
    }

    const base = project();
    const lean = project({ spendM: spendEss });
    const fat = project({ spendM: spendFI * (Number(s.fatMultiple) || 1.25) });
    const scen = s.scen || DEFAULTS.scen;
    const scenario = project({ cutPct: clamp(Number(scen.cut) || 0, 0, 90) / 100, extraSaving: Number(scen.extra) || 0, ptIncome: Number(scen.pt) || 0 });

    // runway if income stopped today
    const total = invested + Math.max(0, liquidNotInvested) + cards;
    const lastsNoGrowth = spendFI > 0 ? total / spendFI : Infinity;
    const lastsGrowth = spendFI > 0 ? (total * rm >= spendFI ? Infinity : (rm === 0 ? total / spendFI : -Math.log(1 - total * rm / spendFI) / Math.log(1 + rm))) : Infinity;

    // savings rate & "shockingly simple math"
    const savingsRate = inflow + outsideMonthly > 0 ? saving / (inflow + outsideMonthly) : 0;

    // sensitivity grid
    const wrs = [3, 3.5, 4, 4.5, 5], rets = [3, 4, 5, 6, 7, 8];
    const grid = rets.map(r => wrs.map(w => project({ wrOverride: w / 100, rmOverride: Math.pow(1 + r / 100, 1 / 12) - 1 }).fiMonth));

    // category breakdown for history chart
    const catTotals = {};
    for (const m of win) for (const [cid, v] of Object.entries(m.byCat)) if (spendingCatIds.has(cid)) catTotals[cid] = (catTotals[cid] || 0) + v;
    const topCats = Object.entries(catTotals).sort((a, b) => b[1] - a[1]).map(([id]) => id);

    return {
      now, accounts, catOrder, catById, acctById, bal, investedIds, spendingCatIds, essentialCatIds, savingsBucketIds, bucketById, buckets, principalMonthly, savingsRateWithPrincipal,
      liquid, cards, invested, liquidNotInvested, total,
      series, complete, win, N, spendFI, spendEss, spendAll, inflow, budgetSaving, outsideMonthly, autoOutside, saving, savingsRate,
      dailySpend, bufferCash, bufferDays, paceDays,
      debts, g, inf, realAnnual, rm, wr, multiple, age, ssMonth, ssMonthly, HORIZON, windfallAmount, windfallMonth,
      base, lean, fat, scenario, project, lastsNoGrowth, lastsGrowth, wrs, rets, grid, topCats, catTotals,
      progress: base.targetNow > 0 ? invested / base.targetNow : 0,
      withdrawNow: invested * wr / 12
    };
  }

  function buildBucketSeries(data) {
    const { accounts, buckets, transactions, categories } = data;
    const now = new Date();
    const nowEpoch = Math.floor(new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59).getTime() / 1000);
    const acctById = Object.fromEntries(accounts.map(a => [a.id, a]));
    const curKey = now.getFullYear() * 12 + now.getMonth();
    const act = {}; // bucketId -> {monthKey: amount}
    const add = (bid, k, v) => { (act[bid] = act[bid] || {})[k] = (act[bid][k] || 0) + v; };
    for (const t of transactions) {
      if (t.dateEpoch > nowEpoch) continue;
      if (t.type === 'TRANSFER' && isOnBudget(acctById[t.accountId] || {}) && isOnBudget(acctById[t.transferAccountId] || {})) continue;
      const d = new Date(t.dateEpoch * 1000); const k = d.getFullYear() * 12 + d.getMonth();
      if (t.bucketSplit && t.bucketSplit.allocations) { const sign = Math.sign(t.amount) || -1; for (const [bid, v] of Object.entries(t.bucketSplit.allocations)) add(bid, k, sign * Math.abs(v) / SCALE); }
      else if (t.bucketId) add(t.bucketId, k, t.amount / SCALE);
    }
    const out = {};
    for (const b of buckets) {
      const asg = {}; for (const a of b.assignments || []) { const k = a.year * 12 + (a.month - 1); asg[k] = (asg[k] || 0) + a.amount / SCALE; }
      const a2 = act[b.id] || {};
      const keys = new Set([...Object.keys(asg), ...Object.keys(a2)].map(Number));
      const first = keys.size ? Math.min(...keys) : curKey;
      const hist = {}; let av = 0;
      for (let k = Math.min(first, curKey - 13); k <= curKey; k++) { av = Math.max(0, av) + (asg[k] || 0) + (a2[k] || 0); hist[k] = av; }
      const series = []; for (let k = curKey - 12; k <= curKey; k++) series.push(hist[k] !== undefined ? hist[k] : 0);
      out[b.id] = { id: b.id, name: b.name, categoryId: b.categoryId, archived: !!b.archived, available: hist[curKey] || 0, series, firstKey: first };
    }
    return { buckets: out, curKey, catOrder: [...categories].sort((a, b) => a.position - b.position), bucketOrder: [...buckets].sort((a, b) => a.position - b.position) };
  }

  function goalStats(goal, gm) {
    const bs = goal.bucketIds.map(id => gm.buckets[id]).filter(Boolean);
    const series = Array.from({ length: 13 }, (_, i) => bs.reduce((a, b) => a + b.series[i], 0));
    const current = bs.reduce((a, b) => a + b.available, 0);
    const target = Number(goal.target) || 0;
    // average monthly change over the last 12 complete months (month-end balances, index 0..11)
    const complete = series.slice(0, 12);
    const diffs = []; for (let i = 1; i < complete.length; i++) diffs.push(complete[i] - complete[i - 1]);
    const avgChange = diffs.length ? diffs.reduce((a, v) => a + v, 0) / diffs.length : 0;
    const remaining = Math.max(0, target - current);
    const monthsToGo = remaining === 0 ? 0 : avgChange > 0 ? remaining / avgChange : null;
    const progress = target > 0 ? clamp(current / target, 0, 1) : 0;
    let targetDate = null, monthsToDate = null, neededPerMonth = null;
    if (goal.targetDate) {
      const [y, m] = goal.targetDate.split('-').map(Number);
      if (y && m) { targetDate = new Date(y, m - 1, 1); monthsToDate = (y * 12 + (m - 1)) - gm.curKey; neededPerMonth = monthsToDate > 0 ? remaining / monthsToDate : (remaining > 0 ? Infinity : 0); }
    }
    return { bs, series, current, target, avgChange, remaining, monthsToGo, progress, targetDate, monthsToDate, neededPerMonth, etaDate: monthsToGo !== null && isFinite(monthsToGo) ? dateAfterMonths(Math.ceil(monthsToGo)) : null };
  }


  root.LBTFire = { SCALE, DEFAULTS, isOnBudget, isAsset, isLiability, autoInvested, autoNonEssential, buildModel, buildBucketSeries, goalStats,
    util: { el, esc, clamp, money, compact, pct, MONTHS, monthLabel, addMonths, dateAfterMonths, fmtMonthDate, yrs, yrsMos, debounce } };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.LBTFire;
})(typeof globalThis !== 'undefined' ? globalThis : this);
