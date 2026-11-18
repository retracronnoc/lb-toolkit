/**
 * Toolkit for Liquid Budget — "Retirement Horizon" widget on the budget screen.
 *
 * A right-panel widget (below All Money Assigned and Days of Buffer): a
 * compact view of the FIRE Forecast page. It uses the very same model and
 * settings (lib/fire-math.js, `fireSettings` in chrome.storage.sync), so the
 * % to FI, FI date, coasting date and runway here are exactly the page's.
 * The cog opens the FIRE Forecast page's Assumptions.
 */
(function () {
  'use strict';

  const F = globalThis.LBTForecast;
  const M = globalThis.LBTFire;
  const D = globalThis.LBTFireData;
  const U = M.util;
  const WIDGET_ID = 'lbt-retire-widget';
  const OPEN_KEY = 'lbtRetireOpen';
  const MAX_AGE_MS = 10 * 60 * 1000;
  const WINDOWS = [6, 12, 24];
  const DEFAULTS = { retireWidget: true, fireMenu: true };

  let cfg = { ...DEFAULTS };
  let open = true;
  const state = { budgetId: null, data: null, settings: null, error: null, loading: false, fetchedAt: 0 };
  let lastSig = '';

  const CHEVRON = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-chevron-right h-4 w-4 shrink-0 transition-transform duration-200" aria-hidden="true"><path d="m9 18 6-6-6-6"></path></svg>';
  const COG = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-settings h-3.5 w-3.5 text-muted-foreground" aria-hidden="true"><path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915"></path><circle cx="12" cy="12" r="3"></circle></svg>';

  function budgetIdFromPath() {
    const m = location.pathname.match(/^\/budget\/([0-9a-f-]{36})(?:\/|$)/i);
    return m ? m[1] : null;
  }

  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'html') el.innerHTML = v;
      else if (k === 'style') el.style.cssText = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat()) {
      if (kid == null || kid === false) continue;
      el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
    }
    return el;
  }

  // ---------- data (shared with the FIRE Forecast page) ----------

  async function load() {
    const id = state.budgetId;
    state.loading = true;
    try {
      const [data, settings] = await Promise.all([D.loadData(id), D.loadSettings(id)]);
      if (state.budgetId !== id) return;
      state.data = data;
      state.settings = settings;
      state.error = null;
    } catch (e) {
      if (state.budgetId !== id) return;
      state.error = "Couldn't read your accounts. Make sure you're signed in, then reload the page.";
    }
    state.loading = false;
    state.fetchedAt = Date.now();
    lastSig = '';
    sync();
  }

  function compute() {
    return M.buildModel(state.data, D.modelSettings(state.settings));
  }

  // ---------- formatting ----------

  const strip = (t) => (globalThis.LBTCurrency ? globalThis.LBTCurrency.strip(t) : t);
  const fmt = (v) => strip(U.money(v));
  const short = (v) => strip(U.compact(v));
  const pct = (x) => U.pct(x);
  const num = (x) => String(Math.round(x * 100) / 100);
  const when = (months) => (months === null || !isFinite(months) ? null : U.fmtMonthDate(U.dateAfterMonths(months)));
  const yearsText = (months) => {
    if (months === 0) return 'Reached';
    if (months === null || !isFinite(months)) return 'Not at this pace';
    return `${U.yrs(months)} · ${when(months)}`;
  };

  // ---------- render ----------

  function line(label, value, title) {
    return h('div', { class: 'flex items-center gap-1.5 text-muted-foreground py-1 text-xs', title },
      h('span', { class: 'truncate text-foreground' }, label),
      h('span', { class: 'min-w-2 flex-1 border-b border-dotted border-current opacity-40' }),
      h('span', { class: 'shrink-0 tabular-nums font-medium text-foreground' }, value),
    );
  }

  function runwaySection(m) {
    if (!(m.spendFI > 0)) return null;
    const g = num(m.realAnnual * 100);
    return h('div', { class: 'mt-2 pt-2 border-t px-2 pb-1', title: `${fmt(m.total)} (invested + cash − cards) ÷ ${fmt(m.spendFI)} a month of spending, starting today.` },
      h('p', { class: 'text-center text-xs font-medium text-muted-foreground' }, 'If you stop working, your money will last'),
      h('div', { class: 'flow-root mt-1' },
        line('With no growth', U.yrsMos(m.lastsNoGrowth), `${fmt(m.total)} ÷ ${fmt(m.spendFI)} a month with nothing earned on what's left`),
        Math.abs(m.realAnnual) > 1e-9 ? line(`With ${g}% growth`, U.yrsMos(m.lastsGrowth), `What's left keeps growing at ${g}% a year after inflation while you spend ${fmt(m.spendFI)} a month`) : null,
      ),
    );
  }

  function bodyContent() {
    const muted = (text) => h('p', { class: 'text-xs text-muted-foreground' }, text);
    if (state.error) return h('div', { class: 'pt-2 pb-3 text-center' }, muted(state.error));
    if (!state.data || !state.settings) return h('div', { class: 'pt-2 pb-4 text-center' }, muted('Working it out…'));
    const m = compute();
    const s = state.settings;
    const b = m.base;
    if (!m.win.length) return h('div', { class: 'pt-2 pb-3 text-center' }, muted('Needs at least one full month of budget history.'));
    const reached = b.fiMonth === 0;
    const bar = Math.min(1, m.progress);
    const title = [
      `Invested: ${fmt(m.invested)} today in ${m.investedIds.size} accounts.`,
      `Spending: ${fmt(m.spendFI)} a month (${m.N}-month average of the categories you count).`,
      s.fiMultiple ? `FI target: ${s.fiMultiple}× a year of spending = ${fmt(b.targetNow)}.` : `FI target: a year of spending ÷ ${s.wr}% = ${fmt(b.targetNow)} (${(1 / m.wr).toFixed(1)}× spending).`,
      `Saving: ${fmt(m.saving)} a month (budget surplus ${fmt(m.budgetSaving)} + ${fmt(m.outsideMonthly)} outside the budget).`,
      `Growth: ${s.growth}% − ${s.inflation}% inflation = ${num(m.realAnnual * 100)}% a year, so every amount is in today's money.`,
      'Same numbers as the FIRE Forecast page; the cog opens its Assumptions.',
    ].join('\n');
    return h('div', { title },
      h('div', { class: 'pt-2 pb-3 text-center' },
        h('p', { class: 'text-xs font-semibold uppercase tracking-widest text-muted-foreground' }, 'To financial independence'),
        h('p', { class: `mt-0.5 text-lg font-bold tabular-nums ${reached ? 'text-inflow' : 'text-foreground'}` }, pct(bar)),
        h('div', { class: 'lbt-rh-bar' }, h('div', { style: `width:${(bar * 100).toFixed(1)}%` })),
        h('p', { class: 'text-xs text-muted-foreground tabular-nums' }, `${short(m.invested)} of ${short(b.targetNow)} · ${(b.targetNow / Math.max(1, m.spendFI * 12)).toFixed(1)}× spending`),
      ),
      h('div', { class: 'flow-root px-2 pb-1' },
        line(`${s.wr}% withdrawal`, `${fmt(m.withdrawNow)}/mo`, `${s.wr}% of ${fmt(m.invested)} a year, split over 12 months`),
        line('', `${fmt(m.withdrawNow * 12)}/yr`),
        line('Spending', `${fmt(m.spendFI)}/mo`, `${fmt(m.spendFI * 12)} a year`),
        line('Saving', `${fmt(m.saving)}/mo · ${pct(m.savingsRate)}`, `${pct(m.savingsRate)} of budget inflow plus money saved outside the budget`),
        line('FI in', yearsText(b.fiMonth), `At ${num(m.realAnnual * 100)}% growth after inflation, saving ${fmt(m.saving)} a month${m.debts.some((d) => d.inSpending && d.months !== null) && s.debtAware ? ', loan payments redirected to savings once paid off' : ''}`),
        reached ? null : line('Coasting', yearsText(b.coastMonth), 'Growth alone, with no more saving'),
        m.lean.fiMonth !== null && !reached ? line('Lean FI', yearsText(m.lean.fiMonth), `Essentials only: ${fmt(m.spendEss)} a month`) : null,
      ),
      runwaySection(m),
    );
  }

  // ---------- cog → FIRE Forecast assumptions ----------

  function openAssumptions() {
    const id = budgetIdFromPath();
    if (!id) return;
    globalThis.__lbrOpenAssumptions = true;
    const target = `/budget/${id}#lbr-horizon`;
    if (location.pathname !== `/budget/${id}`) { history.pushState({}, '', target); window.dispatchEvent(new PopStateEvent('popstate')); }
    else if (location.hash !== '#lbr-horizon') location.hash = '#lbr-horizon';
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  }
  function closeMenu() { /* no inline menu any more; assumptions live on the FIRE Forecast page */ }
  function refreshMenu() {}

  function build() {
    const toggle = () => {
      open = !open;
      try { chrome.storage.local.set({ [OPEN_KEY]: open }); } catch { /* ignore */ }
      lastSig = '';
      sync();
    };
    const chevron = h('span', { class: 'contents', html: CHEVRON });
    const chevSvg = chevron.firstElementChild;
    if (open && chevSvg) chevSvg.style.transform = 'rotate(90deg)';
    return h('div', { id: WIDGET_ID, class: 'w-full mt-3' },
      h('div', { class: 'relative border border-input rounded-lg shadow-sm overflow-hidden mb-4' },
        h('h3', { class: 'flex' },
          h('button', {
            type: 'button',
            class: 'flex flex-1 items-center justify-between font-medium transition-all hover:no-underline w-full px-3 py-2 pr-10 text-sm relative bg-background text-foreground',
            'aria-expanded': String(open),
            onclick: toggle,
          },
            chevSvg,
            h('div', { class: 'ml-1 flex justify-between items-center w-full' }, h('span', { class: 'font-semibold' }, 'Retirement Horizon')),
          ),
        ),
        h('div', { class: 'absolute right-2 top-1.5 z-10' },
          h('button', {
            type: 'button',
            'data-lbt-retire-cog': '',
            'aria-label': 'Retirement Horizon Settings',
            title: cfg.fireMenu === false ? 'Turn on the FIRE Forecast page (Toolkit popup) to change these assumptions' : 'Assumptions: opens the FIRE Forecast page',
            class: 'inline-flex items-center justify-center whitespace-nowrap font-medium transition-colors hover:bg-accent hover:text-accent-foreground h-6 rounded-md px-1 text-xs',
            html: COG,
            onclick: (e) => { e.stopPropagation(); if (cfg.fireMenu !== false) openAssumptions(); },
          }),
        ),
        open ? h('div', { class: 'overflow-hidden text-sm' }, h('div', { class: 'px-3 py-2.5 bg-card' }, bodyContent())) : null,
      ),
    );
  }

  // The wrapper (div.w-full.mt-3) around the All Money Assigned widget.
  function assignedWrapper() {
    const title = [...document.querySelectorAll('span.font-semibold')].find((el) => el.textContent.trim() === 'All Money Assigned');
    const card = title && title.closest('div.border');
    return card && card.parentElement ? card.parentElement : null;
  }

  // Where the Toolkit widgets go in the right panel: just below the panel's
  // header and any cards the app puts first: All Money Assigned, Budget
  // Errors, or a selected bucket's Bucket Warning. That way errors and
  // warnings stay at the top.
  function topCard() {
    const ama = assignedWrapper();
    // The right panel: All Money Assigned's parent, or (while a bucket is
    // selected and that card is gone) wherever the Toolkit widgets already are.
    const own = document.getElementById('lbt-buffer-widget') || document.getElementById('lbt-retire-widget');
    const panel = ama ? ama.parentElement : own ? own.parentElement : null;
    if (!panel) return null;
    let anchor = null;
    for (const c of panel.children) {
      if (c.id && c.id.startsWith('lbt-')) continue;
      const header = !anchor && c.matches('div.flex.items-center.justify-between'); // "My Budget" / the bucket's name
      const alert = c.matches('div.overflow-hidden.rounded-lg.border') &&
        (/\bborder-(warning|destructive)/.test(String(c.className)) || /^(budget errors|bucket warning)/i.test(c.textContent.trim()));
      if (header || c === ama || alert) anchor = c;
      else break; // only the cards at the very top
    }
    return anchor || ama;
  }



  const settingsSig = () => (state.settings ? JSON.stringify(state.settings) : '') + '|' + JSON.stringify(D.buffer);
  function sync() {
    const existing = document.getElementById(WIDGET_ID);
    const id = budgetIdFromPath();
    const wrapper = cfg.retireWidget && id ? topCard() : null;
    if (!wrapper) {
      if (existing && (!cfg.retireWidget || !id)) {
        existing.remove();
        closeMenu();
      }
      return;
    }
    if (state.budgetId !== id) {
      state.budgetId = id;
      state.data = null;
      state.error = null;
      state.fetchedAt = 0;
      closeMenu();
    }
    if (!state.loading && (!state.fetchedAt || Date.now() - state.fetchedAt > MAX_AGE_MS)) load();
    const cur = globalThis.LBTCurrency;
    const sig = [id, open, JSON.stringify(cfg), state.fetchedAt, F.localToday(), state.error, cur ? cur.strip('$1') : '', settingsSig()].join('|');
    // Below All Money Assigned (or Budget Errors), after Days of Buffer when that's showing.
    const buffer = document.getElementById('lbt-buffer-widget');
    const anchor = buffer && buffer.previousElementSibling === wrapper ? buffer : wrapper;
    const placed = existing && existing.previousElementSibling === anchor;
    if (placed && sig === lastSig) return;
    const fresh = build();
    if (existing) existing.remove();
    anchor.after(fresh);
    lastSig = sig;
    refreshMenu();
  }

  // ---------- wiring ----------

  chrome.storage.sync.get(DEFAULTS, (st) => {
    cfg = { ...DEFAULTS, ...st };
    chrome.storage.local.get(OPEN_KEY, (l) => {
      if (l && typeof l[OPEN_KEY] === 'boolean') open = l[OPEN_KEY];
      sync();
    });
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'sync') return;
    let hit = false;
    for (const k of Object.keys(DEFAULTS)) {
      if (changes[k]) {
        cfg[k] = changes[k].newValue === undefined ? DEFAULTS[k] : changes[k].newValue;
        hit = true;
      }
    }
    if (changes.fireSettings && state.budgetId) {
      const mine = (changes.fireSettings.newValue || {})[state.budgetId];
      if (mine) { state.settings = Object.assign({}, M.DEFAULTS, mine); hit = true; }
    }
    if (changes.bufferDays || changes.bufferIncludeCards || changes.bufferGroup || changes.bufferCardsGroup) hit = true;
    if (hit || changes.hideCurrency) {
      lastSig = '';
      sync();
    }
  });
  setInterval(sync, 1000);
})();
