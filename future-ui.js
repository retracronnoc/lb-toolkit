/**
 * Toolkit for Liquid Budget — "Assigned in future months" in All Money Assigned.
 *
 * Adds always-visible lines at the bottom of the All Money Assigned widget
 * (below its Accounts / Assignments dropdown, after a thin rule) for money already assigned in the months
 * after the one on screen (looking 12 months ahead): the month on the left,
 * that month's total assigned (buckets and payment pools) on the right, drawn
 * like the widget's Buckets / Payment Pools lines. Months with nothing
 * assigned are left out. While this is on, the app's single "Next Months"
 * line in the Assignments dropdown is hidden, and so is the "Future
 * Assignments" row above the budget table whenever there are months to list.
 *
 * After each amount, in brackets, is how much of that month's quick assign
 * goals is already funded: the month's assignments (each bucket counted up to
 * its own goal) over what the buckets' quick assigns ask for that month.
 *
 * Next month can instead be measured against a holding bucket (setting
 * futureNextMode = 'bucket'; the bucket's name is futureNextBucket, "Next
 * Month" by default): what that bucket holds over next month's quick assign
 * goals (the holding bucket's own goal left out), for getting a month ahead.
 * Money assigned straight to next month's buckets isn't counted in this mode
 * (the tooltip mentions it); later months stay as they are.
 *
 * Assignments come from the app's own bucket and account lists (read with your
 * signed-in session), falling back to the Developer API's bucket list.
 */
(function () {
  'use strict';

  const KEY = 'futureAssigned';
  const BOX = 'data-lbt-future';
  const AHEAD = 12;
  const MAX_AGE_MS = 60 * 1000;
  const TX_MAX_AGE_MS = 5 * 60 * 1000; // transactions only move top-off and target goals, so refresh them less often
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  const KEY_MODE = 'futureNextMode';   // 'assigned' (money assigned to next month) | 'bucket' (a holding bucket)
  const KEY_BUCKET = 'futureNextBucket'; // that bucket's name
  let on = true;
  let nextMode = 'assigned';
  let nextBucketName = 'Next Month';
  const state = { budgetId: null, byMonth: null, buckets: null, activity: null, activityNow: null, txAt: 0, currency: 'USD', loading: false, fetchedAt: 0 };
  let lastSig = '';

  const pad = (n) => String(n).padStart(2, '0');

  function budgetIdFromPath() {
    const m = location.pathname.match(/^\/budget\/([0-9a-f-]{36})(?:\/|$)/i);
    return m ? m[1] : null;
  }

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  // ---------- data ----------

  function addAssignments(list, into) {
    for (const x of list || []) {
      if (!x || x.archived || x.state === 'ARCHIVED') continue;
      for (const a of x.assignments || []) {
        if (!a || typeof a.amount !== 'number' || !a.year || !a.month) continue;
        const ym = `${a.year}-${pad(a.month)}`;
        into[ym] = (into[ym] || 0) + a.amount;
      }
    }
  }

  async function getJson(url) {
    const r = await fetch(url, { credentials: 'same-origin', headers: { Accept: 'application/json' } });
    if (!r.ok) throw new Error(String(r.status));
    return r.json();
  }

  async function load() {
    const id = state.budgetId;
    state.loading = true;
    const byMonth = {};
    try {
      const enc = encodeURIComponent(id);
      const wantTx = !state.activity || Date.now() - state.txAt > TX_MAX_AGE_MS;
      const [buckets, accounts, budget, tx] = await Promise.all([
        getJson(`/api/bucket/budget/${enc}`),
        getJson(`/api/account/budget/${enc}`).catch(() => []),
        getJson(`/api/budget/${enc}`).catch(() => null),
        wantTx ? getJson(`/api/account/transaction/budget/${enc}`).catch(() => null) : Promise.resolve(null),
      ]);
      addAssignments(buckets, byMonth);
      addAssignments(accounts, byMonth);
      if (state.budgetId === id) {
        state.buckets = Array.isArray(buckets) ? buckets : null;
        const Fm = globalThis.LBTForecast;
        if (tx && Fm) {
          const off = new Set(Fm.offBudgetIds(accounts));
          const rows = Fm.compactTransactions(tx).filter((r) => !off.has(r[0]));
          state.activity = Fm.bucketActivity(rows, '9999-12-31', { includePending: true });
          const inBudget = rows.filter((r) => !(r[6] === 'X' && r[7] && !off.has(r[7])));
          state.activityNow = Fm.bucketActivity(inBudget, Fm.localToday(), { includePending: true });
          state.txAt = Date.now();
        }
      }
      if (budget && budget.currency) state.currency = budget.currency;
    } catch {
      // Fall back to the Developer API's bucket list (needs the API token).
      const res = await new Promise((resolve) => {
        try {
          chrome.runtime.sendMessage({ type: 'lbt-pacing-data', budgetId: id }, (r) => resolve(chrome.runtime.lastError ? null : r));
        } catch {
          resolve(null);
        }
      });
      if (res && res.ok) {
        addAssignments(res.result.buckets, byMonth);
        if (state.budgetId === id) state.buckets = res.result.buckets;
        if (res.result.budget && res.result.budget.currency) state.currency = res.result.budget.currency;
      }
    }
    if (state.budgetId !== id) return;
    state.byMonth = byMonth;
    state.loading = false;
    state.fetchedAt = Date.now();
    lastSig = '';
    sync();
  }

  // ---------- page ----------

  function fmt(scale4) {
    let text;
    try {
      text = new Intl.NumberFormat('en-US', state.currency === 'NONE' ? { minimumFractionDigits: 2 } : { style: 'currency', currency: state.currency }).format(scale4 / 10000);
    } catch {
      text = (scale4 / 10000).toFixed(2);
    }
    const cur = globalThis.LBTCurrency;
    return cur ? cur.strip(text) : text;
  }

  // The widget's body and the month it shows ("October 2026").
  function widget() {
    const title = [...document.querySelectorAll('span.font-semibold')].find((e) => e.textContent.trim() === 'All Money Assigned');
    const card = title && title.closest('div.border');
    const body = card && card.querySelector('.bg-card');
    if (!body) return null;
    for (const p of body.querySelectorAll('p')) {
      const m = p.textContent.trim().match(/^([A-Za-z]+)\s+(\d{4})$/);
      if (!m) continue;
      const mi = MONTHS.findIndex((n) => n.toLowerCase() === m[1].toLowerCase());
      if (mi >= 0) return { card, body, year: Number(m[2]), month: mi + 1 };
    }
    return null;
  }

  // The widget opens on neither list. These lines belong under Assignments, so
  // open it once a page — after that it is the reader's to close.
  let openedAssignments = false;
  function openAssignments(card) {
    if (openedAssignments || !card) return;
    const btn = [...card.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Assignments');
    if (!btn) return;
    openedAssignments = true;
    if (btn.getAttribute('aria-pressed') !== 'true') btn.click();
  }

  // The holding bucket, by name: case, emoji and punctuation don't matter ("⏭️ Next Month" matches "Next Month").
  const norm = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  function holdingBucket() {
    const want = norm(nextBucketName || 'Next Month');
    if (!want || !Array.isArray(state.buckets)) return null;
    const live = state.buckets.filter((b) => b && !b.archived && b.state !== 'ARCHIVED');
    return live.find((b) => norm(b.name) === want) || live.find((b) => norm(b.name).includes(want)) || null;
  }

  // The holding bucket against the months ahead: it fills next month's quick assign
  // goals first (its own goal left out), and whatever is left over rolls on to the
  // month after, and the one after that. Each month gets its own bar and percentage,
  // and a month only appears once the one before it is covered — so a second month
  // showing up means you really are two months ahead.
  // What's already assigned straight to those months is kept for the tooltip only.
  const CASCADE = 3;
  function bucketCascade(w, keys) {
    const Q = globalThis.LBTQuickAssign;
    const F = globalThis.LBTForecast;
    const hb = holdingBucket();
    if (!hb || !Q || !F || !Q.spreadAcross) return null;
    const others = state.buckets.filter((b) => b !== hb);
    const curYm = `${w.year}-${pad(w.month)}`;
    const held = Math.max(0, F.availableAt(hb, (state.activityNow || state.activity || {})[hb.id] || {}, curYm));
    const parts = Q.spreadAcross(others, state.activity || {}, keys, held);
    const months = [];
    for (const part of parts) {
      if (months.length && part.need <= 50) break; // nothing left to aim at
      months.push(Object.assign({}, part, {
        held,
        bucketName: hb.name,
        bucket: true,
        rolled: months.length > 0,
        spare: part.left,
        ahead: months.length ? 0 : Q.monthFunding(others, state.activity || {}, part.ym).funded,
      }));
    }
    return { months, held };
  }

  function futureLines(w) {
    const out = [];
    const Q = globalThis.LBTQuickAssign;
    const at = (i) => { const idx = w.year * 12 + (w.month - 1) + i; return { y: Math.floor(idx / 12), m: (idx % 12) + 1 }; };
    const keyOf = (i) => { const { y, m } = at(i); return `${y}-${pad(m)}`; };
    const labelOf = (i) => { const { y, m } = at(i); return `${MONTHS[m - 1]} ${y}`; }; // always with the year: Dec → Jan crosses it

    let done = 0; // months the holding bucket has already spoken for
    if (nextMode === 'bucket') {
      const keys = []; for (let i = 1; i <= CASCADE; i++) keys.push(keyOf(i));
      const c = bucketCascade(w, keys);
      if (!c) {
        const total = state.byMonth[keyOf(1)] || 0;
        const fb = Q && state.buckets ? Q.monthFunding(state.buckets, state.activity || {}, keyOf(1)) : null;
        if (fb && (Math.abs(total) >= 50 || fb.need > 50)) out.push({ label: labelOf(1), total, funding: fb, next: true, missing: nextBucketName || 'Next Month' });
        done = 1;
      } else if (c.months.length && (c.months[0].need > 50 || c.held > 50)) {
        c.months.forEach((f, i) => out.push({ label: labelOf(i + 1), total: f.funded, funding: f, next: true }));
        done = c.months.length;
      } else done = c.months.length;
    }
    for (let i = done + 1; i <= AHEAD; i++) {
      const total = state.byMonth[keyOf(i)] || 0;
      const funding = Q && state.buckets ? Q.monthFunding(state.buckets, state.activity || {}, keyOf(i)) : null;
      // Next month shows even with nothing assigned yet — that is exactly when
      // "still needed" is worth seeing. Later months only when money is in them.
      const empty = Math.abs(total) < 50; // nothing (or under half a cent) assigned
      if (empty && !(i === 1 && funding && funding.need > 50)) continue;
      out.push({ label: labelOf(i), total, funding, next: i === 1 });
    }
    return out;
  }

  function pctText(p) {
    if (p == null) return null;
    if (p >= 0.9995 && p < 1) return '100%'; // a hair short still reads as 100%
    if (p > 0 && p < 0.01) return '<1%';
    return `${Math.floor(p * 100)}%`;        // over the goal keeps counting: 103%
  }

  // Next month in full: the amount still to assign before its quick assign
  // goals are met, with a bar. Later months stay a single line.
  function nextMonthBlock(l) {
    const f = l.funding;
    const box = el('div', 'lbt-fut-next');
    const head = el('div', 'flex items-center gap-1.5 text-muted-foreground py-1 text-xs');
    head.append(
      el('span', 'truncate text-foreground font-medium', l.label),
      el('span', 'min-w-2 flex-1 border-b border-dotted border-current opacity-40'),
      el('span', 'shrink-0 tabular-nums font-medium text-foreground', fmt(l.total)),
    );
    const pct = pctText(f.pct);
    if (pct) {
      const tag = el('span', 'shrink-0 tabular-nums', `(${pct})`);
      if (f.pct >= 0.9995) tag.style.color = 'hsl(var(--success))';
      head.append(tag);
    }
    box.append(head);
    if (l.missing) {
      box.append(el('div', 'lbt-fut-src text-xs', `No bucket named “${l.missing}”: counting money assigned to ${l.label.split(' ')[0]}.`));
    }
    const left = Math.max(0, f.need - f.funded);
    const bar = el('div', 'lbt-fut-bar');
    const fill = el('div');
    fill.style.width = `${Math.min(100, Math.max(0, (f.funded / Math.max(1, f.need)) * 100)).toFixed(1)}%`;
    if (left <= 50) fill.setAttribute('data-done', '');
    bar.append(fill);
    const foot = el('div', 'lbt-fut-foot text-xs');
    // In bucket mode the line above already shows this month's share, which is the
    // same figure as its goal once the month is covered, so don't print it twice.
    if (left <= 50) {
      foot.append(el('span', 'lbt-fut-done', 'Fully funded'));
      if (!f.bucket) foot.append(el('span', 'lbt-fut-of', fmt(f.need)));
    } else foot.append(el('span', 'lbt-fut-left', `${fmt(left)} still needed`), el('span', 'lbt-fut-of', `of ${fmt(f.need)}`));
    box.append(bar, foot);
    box.title = !f.bucket
      ? `${l.label}: ${fmt(f.funded)} assigned of the ${fmt(f.need)} its quick assign goals ask for — ${fmt(left)} still to assign.`
      : f.rolled
        ? `${l.label}: ${fmt(f.funded)} rolled on from ${f.bucketName} once the months before it were covered — ${pctText(f.pct) || '0%'} of the ${fmt(f.need)} its quick assign goals ask for${left > 50 ? `, ${fmt(left)} still to set aside` : ''}.`
        : `${l.label}: ${f.bucketName} holds ${fmt(f.held)}${f.held - f.funded > 50 ? `, of which ${fmt(f.funded)} covers this month` : ''} — ${pctText(f.pct) || '0%'} of the ${fmt(f.need)} its quick assign goals ask for${left > 50 ? `, ${fmt(left)} still to set aside` : f.spare > 50 ? `, and ${fmt(f.spare)} rolls on to the month after` : ''}.${f.ahead > 50 ? ` Not counted here: ${fmt(f.ahead)} already assigned straight to ${l.label}'s buckets.` : ''}`;
    return box;
  }

  function line(l) {
    if (l.next && l.funding && l.funding.pct != null) return nextMonthBlock(l);
    const row = el('div', 'flex items-center gap-1.5 text-muted-foreground py-1 text-xs');
    row.append(
      el('span', 'truncate text-foreground', l.label),
      el('span', 'min-w-2 flex-1 border-b border-dotted border-current opacity-40'),
      el('span', 'shrink-0 tabular-nums font-medium text-foreground', fmt(l.total)),
    );
    const f = l.funding;
    const pct = f && pctText(f.pct);
    if (pct) {
      const tag = el('span', 'shrink-0 tabular-nums', `(${pct})`);
      if (f.pct >= 0.9995) tag.style.color = 'hsl(var(--success))';
      row.append(tag);
      row.title = `${fmt(f.funded)} of ${fmt(f.need)} needed to fully fund ${l.label}'s quick assign goals (${pct})`;
    }
    return row;
  }

  // The app's own "Next Months" line inside the Assignments dropdown, which
  // this replaces with one line per month.
  const HIDE = 'data-lbt-hidden';
  function hideNextMonths(body) {
    for (const span of body.querySelectorAll('span.truncate')) {
      if (span.textContent.trim().toLowerCase() !== 'next months') continue;
      const row = span.parentElement;
      if (row && row.getAttribute(HIDE) !== 'next-months') row.setAttribute(HIDE, 'next-months');
    }
  }
  function showNextMonths() {
    document.querySelectorAll(`[${HIDE}="next-months"]`).forEach((r) => r.removeAttribute(HIDE));
  }

  // The app's "Future Assignments" row above the budget table: hidden while the
  // widget is listing future months, shown again otherwise.
  function setFutureRowHidden(hide) {
    for (const span of document.querySelectorAll('main tr span.font-semibold')) {
      if (span.textContent.trim().toLowerCase() !== 'future assignments') continue;
      const table = span.closest('table');
      if (!table) continue;
      if (hide && table.getAttribute(HIDE) !== 'future-assignments') table.setAttribute(HIDE, 'future-assignments');
    }
    if (!hide) document.querySelectorAll(`[${HIDE}="future-assignments"]`).forEach((t) => t.removeAttribute(HIDE));
  }

  function sync() {
    const existing = document.querySelector(`[${BOX}]`);
    const id = budgetIdFromPath();
    const w = on && id ? widget() : null;
    if (!w) {
      if (existing && (!on || !id)) existing.remove();
      if (!on) {
        showNextMonths();
        setFutureRowHidden(false);
      }
      lastSig = '';
      return;
    }
    hideNextMonths(w.body);
    if (state.budgetId !== id) {
      state.budgetId = id;
      state.byMonth = null;
      state.fetchedAt = 0;
      openedAssignments = false;
    }
    openAssignments(w.card);
    if (!state.loading && (!state.fetchedAt || Date.now() - state.fetchedAt > MAX_AGE_MS)) load();
    if (!state.byMonth) return;

    const lines = futureLines(w);
    setFutureRowHidden(lines.length > 0);
    const cur = globalThis.LBTCurrency;
    const sig = JSON.stringify([w.year, w.month, lines, state.currency, cur ? cur.strip('$1') : '', nextMode, nextBucketName]);
    // At the very bottom of the widget, below the Accounts / Assignments
    // dropdown, so opening the dropdown doesn't push the lines around.
    const placed = existing && existing.parentElement === w.body && existing === w.body.lastElementChild;
    if (placed && sig === lastSig) return;
    if (existing) existing.remove();
    lastSig = sig;
    if (!lines.length) return;
    const box = el('div', 'flow-root mt-2 pt-1.5 px-2 border-t');
    box.setAttribute(BOX, '');
    box.title = 'Money already assigned in later months (buckets and payment pools); in brackets, how much of each month\'s quick assign goals is funded. Added by Toolkit for Liquid Budget';
    lines.forEach((l, i) => {
      box.append(line(l));
      if (l.next && i < lines.length - 1) box.append(el('div', 'lbt-fut-rule'));
    });
    w.body.append(box);
  }

  chrome.storage.sync.get({ [KEY]: true, [KEY_MODE]: 'assigned', [KEY_BUCKET]: 'Next Month' }, (s) => {
    on = s[KEY] !== false;
    nextMode = s[KEY_MODE] === 'bucket' ? 'bucket' : 'assigned';
    nextBucketName = s[KEY_BUCKET] || 'Next Month';
    sync();
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'sync' && (changes[KEY] || changes[KEY_MODE] || changes[KEY_BUCKET] || changes.hideCurrency)) {
      if (changes[KEY]) on = changes[KEY].newValue !== false;
      if (changes[KEY_MODE]) nextMode = changes[KEY_MODE].newValue === 'bucket' ? 'bucket' : 'assigned';
      if (changes[KEY_BUCKET]) nextBucketName = changes[KEY_BUCKET].newValue || 'Next Month';
      lastSig = '';
      sync();
    }
  });
  // The widget re-renders as you move between months; keep the lines in step.
  setInterval(sync, 1000);
})();
