/**
 * Toolkit for Liquid Budget — "Days of Buffer" widget on the budget screen.
 *
 * Adds a widget to the right-hand panel, below All Money Assigned: how many
 * days the balance of one account group (Liquid by default) would last at the
 * average daily spending of the last 90, 180 or 360 days (picked from the
 * widget's cog menu, like the app's own Overview widget). The same menu can
 * also take what's owed on credit cards (the Credit Cards group's total) off
 * the balance first.
 *
 * - Balance: read from the group's total in the left sidebar, so it always
 *   matches what the app shows.
 * - Spending: every bucket's net spending over the chosen window (today
 *   included, nothing dated later), from the same cached Developer API data
 *   Pacing uses. Transfers with a bucket count, since mortgage and loan
 *   payments are usually recorded that way.
 * - Age of money (below the rule): the average age of the money in the group,
 *   with six months of history. See LBTPacing.ageOfMoney for why it weights
 *   every dollar held rather than averaging the last few transactions.
 *
 * Built against Liquid Budget's markup: each right-panel widget is a
 * div.w-full.mt-3 wrapping a bordered card whose header reads its title. The
 * widget reuses the app's own classes so it matches the others. If the app's
 * markup changes, this quietly does nothing.
 */
(function () {
  'use strict';

  const P = globalThis.LBTPacing;
  const F = globalThis.LBTForecast;
  const WIDGET_ID = 'lbt-buffer-widget';
  const OPEN_KEY = 'lbtBufferOpen';
  const WINDOWS = [90, 180, 360];
  const MENU_ID = 'lbt-buffer-menu';
  const MAX_AGE_MS = 10 * 60 * 1000;

  let enabled = true;
  let group = 'Liquid';
  let open = true;
  let windowDays = 90;
  let includeCards = false; // subtract what's owed on credit cards from the balance
  let showAge = true;       // the age-of-money block under the buffer
  let cardsGroup = 'Credit Cards';
  const state = { budgetId: null, rows: null, firstDate: null, groupOf: null, currency: 'USD', loading: false, error: null, fetchedAt: 0 };
  let lastSig = '';

  const CHEVRON = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-chevron-right h-4 w-4 shrink-0 transition-transform duration-200" aria-hidden="true"><path d="m9 18 6-6-6-6"></path></svg>';
  const CHECK = '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"></path></svg>';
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
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat()) {
      if (kid == null || kid === false) continue;
      el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
    }
    return el;
  }

  function send(msg) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(msg, (res) => {
          if (chrome.runtime.lastError) resolve({ ok: false, error: 'The Toolkit extension was updated or reloaded. Refresh this page.' });
          else resolve(res || { ok: false, error: 'No response from the Toolkit extension.' });
        });
      } catch {
        resolve({ ok: false, error: 'The Toolkit extension was updated or reloaded. Refresh this page.' });
      }
    });
  }

  // ---------- reading the page ----------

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



  function parseMoney(text) {
    const m = String(text).replace(/\s/g, '').match(/^(-)?\$?(-)?([\d,]+(?:\.\d+)?)$/);
    if (!m) return null;
    const v = Math.round(parseFloat(m[3].replace(/,/g, '')) * 10000);
    return m[1] || m[2] ? -v : v;
  }

  // The group's total: from its header row in the left sidebar when it's
  // showing, otherwise worked out from the transactions (sidebar collapsed).
  function groupBalance(name) {
    const v = sidebarGroupBalance(name);
    return v !== null ? v : computedGroupBalance(name);
  }

  function groupIds(name) {
    if (!state.rows || !state.groupOf) return null;
    const want = name.trim().toLowerCase();
    const ids = new Set([...state.groupOf].filter(([, g]) => g === want).map(([id]) => id));
    return ids.size ? ids : null;
  }

  // The group's balance on a given day, worked out from the transactions.
  function balanceOn(name, date) {
    const ids = groupIds(name);
    if (!ids) return null;
    let total = 0;
    for (const [acct, epoch, amount] of state.rows) if (ids.has(acct) && epoch && F.txDate(epoch) <= date) total += amount;
    return total;
  }

  function computedGroupBalance(name) {
    return balanceOn(name, F.localToday());
  }

  function sidebarGroupBalance(name) {
    const want = name.trim().toLowerCase();
    for (const el of document.querySelectorAll('span')) {
      if (el.childElementCount || el.textContent.trim().toLowerCase() !== want) continue;
      if (el.closest(`#${WIDGET_ID}`) || el.closest('main')) continue;
      const row = el.parentElement;
      if (!row) continue;
      for (const sib of row.children) {
        if (sib === el) continue;
        const v = parseMoney(sib.textContent);
        if (v !== null) return v;
      }
    }
    return null;
  }

  // ---------- data ----------

  async function load() {
    const id = state.budgetId;
    state.loading = true;
    state.error = null;
    sync();
    const [res, accounts] = await Promise.all([
      send({ type: 'lbt-pacing-data', budgetId: id }),
      // Account groups, for when the sidebar is collapsed and its totals can't be read.
      fetch(`/api/account/budget/${encodeURIComponent(id)}`, { credentials: 'same-origin', headers: { Accept: 'application/json' } })
        .then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]);
    if (state.budgetId !== id) return;
    state.groupOf = Array.isArray(accounts)
      ? new Map(accounts.filter((a) => a && a.id).map((a) => [a.id, String((a.accountGroup && typeof a.accountGroup === 'object' ? a.accountGroup.name : a.accountGroup) || '').trim().toLowerCase()]))
      : null;
    state.loading = false;
    state.fetchedAt = Date.now();
    if (!res.ok) {
      state.error = { message: res.error, status: res.status || 0 };
      state.rows = null;
    } else {
      const d = res.result;
      state.currency = (d.budget && d.budget.currency) || 'USD';
      state.rows = d.rows || [];
      // Oldest bucketed transaction: a window reaching further back than the
      // budget's history is shortened so the average isn't understated.
      let first = null;
      for (const [, epoch, , , bucket] of state.rows) {
        if (!bucket || !epoch) continue;
        const date = F.txDate(epoch);
        if (!first || date < first) first = date;
      }
      state.firstDate = first;
    }
    sync();
  }

  // ---------- render ----------

  function fmt(scale4, whole) {
    const base = state.currency && state.currency !== 'NONE' ? { style: 'currency', currency: state.currency } : {};
    const digits = whole ? 0 : 2;
    try {
      return new Intl.NumberFormat('en-US', { ...base, minimumFractionDigits: digits, maximumFractionDigits: digits }).format(scale4 / 10000);
    } catch {
      return (scale4 / 10000).toFixed(digits);
    }
  }
  const shortDate = (ymd) => new Date(`${ymd}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

  function bodyContent(balance, cards) {
    const muted = (text) => h('p', { class: 'text-xs text-muted-foreground' }, text);
    if (state.error) {
      const needsToken = state.error.status === 401;
      return h('div', { class: 'pt-2 pb-3 text-center' },
        muted(needsToken ? 'Days of Buffer needs your Liquid Budget API token.' : state.error.message),
        h('button', {
          type: 'button',
          class: 'mt-2 cursor-pointer underline decoration-dotted underline-offset-4 hover:text-foreground font-medium text-muted-foreground text-xs',
          onclick: () => (needsToken ? send({ type: 'lbt-open-options' }) : load()),
        }, needsToken ? 'Open Toolkit settings' : 'Try again'),
      );
    }
    if (balance === null) {
      return h('div', { class: 'pt-2 pb-3 text-center' }, muted(state.rows ? `No account group named “${group}”. You can change the group in Toolkit settings.` : 'Working it out…'));
    }
    if (!state.rows) {
      return h('div', { class: 'pt-2 pb-4 text-center' }, muted('Working it out…'));
    }
    const s = spending();
    // Owed on cards = the card group's total when it's negative (a credit balance isn't added).
    const owed = includeCards && cards !== null ? Math.max(0, -cards) : 0;
    const net = balance - owed;
    const days = P.daysOfBuffer(net, s.perDay);
    const big = days === null ? '—' : `${days.toLocaleString('en-US')} ${days === 1 ? 'day' : 'days'}`;
    const sub = days === null ? `No spending in the last ${s.days} days` : days >= 45 ? `about ${(days / 30.44).toFixed(1)} months` : days >= 14 ? `about ${Math.round(days / 7)} weeks` : null;
    const short = s.days < windowDays ? ` Your budget only has ${s.days} days of history, so that's what's averaged.` : '';
    const cardText = includeCards ? (cards === null ? ` No “${cardsGroup}” group was found, so nothing was taken off for cards.` : ` Minus ${fmt(owed)} owed on ${cardsGroup}.`) : '';
    const title = `${group} balance today (${fmt(balance)})${owed ? ` minus ${fmt(owed)} owed on ${cardsGroup} = ${fmt(net)}` : ''} ÷ average daily bucket spending from ${shortDate(s.start)} to ${shortDate(s.end)}: ${fmt(s.total, true)} over ${s.days} days, mortgage and loan payments included.${short}${cards === null && includeCards ? cardText : ''}`;
    return h('div', { title },
      h('div', { class: 'pt-2 pb-4 text-center' },
        h('p', { class: 'text-xs font-semibold uppercase tracking-widest text-muted-foreground' }, `At ${windowDays}-day pace${s.days < windowDays ? '*' : ''}`),
        h('p', { class: 'mt-0.5 text-lg font-bold tabular-nums text-inflow' }, big),
        sub ? muted(sub) : null,
      ),
      includeCards
        ? h('div', { class: 'px-2 pb-1 text-xs text-muted-foreground tabular-nums text-center' },
            h('div', { class: 'flex justify-center gap-2' },
              h('span', null, `${fmt(balance, true)} ${group}`),
              h('span', null, '−'),
              h('span', null, cards === null ? `${cardsGroup} not found` : `${fmt(owed, true)} cards`),
            ),
            h('div', { class: 'flex justify-center gap-2 mt-0.5' },
              h('span', null, `= ${fmt(net, true)}`),
              h('span', null, '÷'),
              h('span', null, `${fmt(s.perDay, true)}/day`),
            ),
          )
        : h('div', { class: 'flex justify-center gap-4 px-2 pb-1 text-xs text-muted-foreground tabular-nums' },
            h('span', null, `${fmt(balance, true)} ${group}`),
            h('span', null, '÷'),
            h('span', null, `${fmt(s.perDay, true)}/day`),
          ),
      ageBlock(net),
    );
  }

  // ---------- age of money ----------

  const ABBR = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  // Income into the counted group: money in that isn't a transfer between your
  // own accounts and isn't bucket activity. Starting balances count — that
  // money really is as old as it says.
  function inflows() {
    const ids = groupIds(group);
    if (!ids) return null;
    const out = [];
    for (const [acct, epoch, amount, , bucket, , type] of state.rows) {
      if (!epoch || amount <= 0 || bucket || type === 'X' || !ids.has(acct)) continue;
      out.push([F.txDate(epoch), amount]);
    }
    return out.length ? out : null;
  }

  // The last five month ends, then today.
  function monthEnds(today) {
    const [y, m] = today.split('-').map(Number);
    const out = [];
    for (let i = 5; i >= 1; i--) {
      const d = new Date(y, m - i, 0);
      out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
    }
    out.push(today);
    return out;
  }

  // Six readings, today's taken from the same net the buffer above it uses.
  function ageSeries(netToday, today) {
    const list = inflows();
    if (!list || !P.ageOfMoney) return null;
    const ends = monthEnds(today);
    const pts = [];
    for (let i = 0; i < ends.length; i++) {
      const date = ends[i];
      let net = netToday;
      if (i < ends.length - 1) {
        const bal = balanceOn(group, date);
        if (bal === null) return null;
        const owedThen = includeCards ? balanceOn(cardsGroup, date) : null;
        net = bal - (owedThen !== null ? Math.max(0, -owedThen) : 0);
      }
      const a = P.ageOfMoney(list, net, date);
      pts.push({ date, net, days: a.days, short: a.short });
    }
    return pts;
  }

  const spellDays = (d) => (d >= 45 ? `${(d / 30.44).toFixed(1)} months` : d >= 10 ? `${Math.round(d / 7)} weeks` : `${d} days`);

  function ageBlock(net) {
    if (!showAge) return null;
    const today = F.localToday();
    const pts = ageSeries(net, today);
    if (!pts) return null;
    const now = pts[pts.length - 1];
    const days = Math.round(now.days);
    const delta = days - Math.round(pts[pts.length - 2].days);
    // Six months of a figure that lives between about 25 and 40 days would all
    // but flatten against a zero baseline, so the bars start a little under the
    // lowest month. It's a shape, not a scale — the tooltip has the numbers.
    const vals = pts.map((p) => p.days);
    const top = Math.max(...vals), low = Math.min(...vals);
    const base = top > low ? Math.max(0, low - (top - low) * 0.25) : 0;
    const height = (v) => (top > base ? Math.max(10, Math.round(((v - base) / (top - base)) * 100)) : 60);
    const label = (d) => ABBR[Number(d.slice(5, 7)) - 1];
    const bars = h('div', { class: 'lbt-aom-spark' }, pts.map((p, i) =>
      h('i', { style: `height:${height(p.days)}%`, 'data-now': i === pts.length - 1 })));
    const tip = `The money sitting in your ${group} accounts is ${days} days old on average: every dollar you hold matched to the income it came from, weighted by how long ago that arrived. One large purchase moves it only by the income it really used up, so it doesn't lurch the way a figure built from the last few transactions does.\n\n`
      + pts.map((p) => `${label(p.date)} ${Math.round(p.days)}`).join('  ·  ')
      + (now.short > 1 ? '\n\nPart of the balance is older than your recorded income goes back, so this is a floor.' : '');
    return h('div', { class: 'mt-1 pt-2 pb-1 border-t text-center', title: tip },
      h('p', { class: 'text-xs font-semibold uppercase tracking-widest text-muted-foreground' }, 'Age of money'),
      h('p', { class: 'mt-0.5 text-base font-bold tabular-nums text-inflow' },
        `${days} ${days === 1 ? 'day' : 'days'}`,
        delta ? h('span', { class: `lbt-aom-delta ${delta > 0 ? 'up' : 'down'}` }, `${delta > 0 ? '▲' : '▼'} ${Math.abs(delta)}`) : null),
      h('p', { class: 'text-xs text-muted-foreground' }, `about ${spellDays(days)} before it's spent`),
      bars,
      h('div', { class: 'lbt-aom-scale' }, h('span', null, label(pts[0].date)), h('span', null, 'now')),
    );
  }

  // Spending over the chosen window, cut back to the budget's history if shorter.
  function spending() {
    const today = F.localToday();
    let days = windowDays;
    if (state.firstDate) {
      const span = Math.round((new Date(`${today}T12:00:00`) - new Date(`${state.firstDate}T12:00:00`)) / 86400000) + 1;
      days = Math.max(1, Math.min(days, span));
    }
    return P.recentSpending(state.rows, today, days);
  }

  // ---------- cog menu (styled like the app's widget menus) ----------

  function closeMenu() {
    const m = document.getElementById(MENU_ID);
    if (m) m.remove();
    document.removeEventListener('pointerdown', outside, true);
    document.removeEventListener('keydown', onKey, true);
    window.removeEventListener('scroll', closeMenu, true);
    window.removeEventListener('resize', closeMenu);
    const cog = document.querySelector(`#${WIDGET_ID} [data-lbt-cog]`);
    if (cog) cog.setAttribute('aria-expanded', 'false');
  }
  function outside(e) {
    const m = document.getElementById(MENU_ID);
    if (m && !m.contains(e.target) && !e.target.closest('[data-lbt-cog]')) closeMenu();
  }
  function onKey(e) {
    if (e.key === 'Escape') closeMenu();
  }

  function openMenu(cog) {
    if (document.getElementById(MENU_ID)) return closeMenu();
    const r = cog.getBoundingClientRect();
    const item = (d) => {
      const on = d === windowDays;
      return h('div', {
        role: 'menuitemradio',
        'aria-checked': String(on),
        tabindex: '-1',
        class: 'group flex cursor-pointer select-none items-start gap-2 rounded-sm px-2 py-1.5 text-sm outline-none transition-colors hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground',
        onclick: () => {
          closeMenu();
          chrome.storage.sync.set({ bufferDays: d });
        },
      },
        h('span', { class: 'flex h-5 shrink-0 items-center' },
          h('span', { class: `flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border transition-colors ${on ? 'border-primary' : 'border-muted-foreground/40 group-hover:border-muted-foreground/70'}` },
            on ? h('span', { class: 'h-1.5 w-1.5 rounded-full bg-primary' }) : null)),
        h('div', { class: 'min-w-0 flex-1' }, `Last ${d} days`),
      );
    };
    const menu = h('div', {
      id: MENU_ID,
      role: 'menu',
      class: 'z-50 min-w-[8rem] overflow-hidden rounded-md border bg-popover text-popover-foreground shadow-md p-1',
      style: `position:fixed;top:${Math.round(r.bottom + 4)}px;right:${Math.round(window.innerWidth - r.right)}px;z-index:60;min-width:13rem`,
    },
      h('div', { class: 'py-1.5 px-1.5 pb-1 pt-0 text-xs font-medium text-muted-foreground' }, 'Spending to average'),
      h('div', { role: 'group' }, WINDOWS.map(item)),
      h('div', { role: 'separator', class: '-mx-1 my-1 h-px bg-muted' }),
      h('div', {
        role: 'menuitemcheckbox',
        'aria-checked': String(includeCards),
        tabindex: '-1',
        class: 'group flex cursor-pointer select-none items-start gap-2 rounded-sm px-2 py-1.5 text-sm outline-none transition-colors hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground',
        onclick: () => {
          closeMenu();
          chrome.storage.sync.set({ bufferIncludeCards: !includeCards });
        },
      },
        h('span', { class: 'flex h-5 shrink-0 items-center' },
          h('span', { class: `flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-sm border transition-colors ${includeCards ? 'border-primary bg-primary text-primary-foreground' : 'border-muted-foreground/40 group-hover:border-muted-foreground/70'}`, html: includeCards ? CHECK : '' })),
        h('div', { class: 'min-w-0 flex-1' }, 'Subtract credit card balances'),
      ),
      h('div', {
        role: 'menuitemcheckbox',
        'aria-checked': String(showAge),
        tabindex: '-1',
        class: 'group flex cursor-pointer select-none items-start gap-2 rounded-sm px-2 py-1.5 text-sm outline-none transition-colors hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground',
        onclick: () => {
          closeMenu();
          chrome.storage.sync.set({ bufferAge: !showAge });
        },
      },
        h('span', { class: 'flex h-5 shrink-0 items-center' },
          h('span', { class: `flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-sm border transition-colors ${showAge ? 'border-primary bg-primary text-primary-foreground' : 'border-muted-foreground/40 group-hover:border-muted-foreground/70'}`, html: showAge ? CHECK : '' })),
        h('div', { class: 'min-w-0 flex-1' }, 'Show age of money'),
      ),
    );
    document.body.append(menu);
    cog.setAttribute('aria-expanded', 'true');
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('scroll', closeMenu, true);
    window.addEventListener('resize', closeMenu);
  }

  function build(balance, cards) {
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
            h('div', { class: 'ml-1 flex justify-between items-center w-full' }, h('span', { class: 'font-semibold' }, 'Days of Buffer')),
          ),
        ),
        h('div', { class: 'absolute right-2 top-1.5 z-10' },
          h('button', {
            type: 'button',
            'data-lbt-cog': '',
            'aria-label': 'Days of Buffer Settings',
            'aria-haspopup': 'menu',
            'aria-expanded': 'false',
            title: `Averaging the last ${windowDays} days of spending`,
            class: 'inline-flex items-center justify-center whitespace-nowrap font-medium transition-colors hover:bg-accent hover:text-accent-foreground h-6 rounded-md px-1 text-xs',
            html: COG,
            onclick: (e) => { e.stopPropagation(); openMenu(e.currentTarget); },
          }),
        ),
        open ? h('div', { class: 'overflow-hidden text-sm' }, h('div', { class: 'px-3 py-2.5 bg-card' }, bodyContent(balance, cards))) : null,
      ),
    );
  }

  function sync() {
    const existing = document.getElementById(WIDGET_ID);
    const id = budgetIdFromPath();
    const wrapper = enabled && id ? topCard() : null;
    if (!wrapper) {
      if (existing && !enabled) existing.remove();
      return;
    }
    if (state.budgetId !== id) {
      state.budgetId = id;
      state.rows = null;
      state.error = null;
      state.fetchedAt = 0;
    }
    if (!state.loading && (!state.fetchedAt || Date.now() - state.fetchedAt > MAX_AGE_MS) && !(state.error && Date.now() - state.fetchedAt < MAX_AGE_MS)) {
      load();
      return;
    }
    const balance = groupBalance(group);
    const cards = includeCards ? groupBalance(cardsGroup) : null;
    const sig = [id, open, group, windowDays, balance, includeCards, cardsGroup, cards, showAge, state.fetchedAt, F.localToday(), state.error && state.error.message, state.loading].join('|');
    // Just below All Money Assigned (or Budget Errors), above Retirement Horizon.
    const placed = existing && existing.previousElementSibling === wrapper;
    if (placed && sig === lastSig) return;
    closeMenu();
    const fresh = build(balance, cards);
    if (existing) existing.remove();
    wrapper.after(fresh);
    lastSig = sig;
  }

  // ---------- wiring ----------

  const toWindow = (v) => (WINDOWS.includes(Number(v)) ? Number(v) : 90);

  chrome.storage.sync.get({ bufferWidget: true, bufferGroup: 'Liquid', bufferDays: 90, bufferIncludeCards: false, bufferCardsGroup: 'Credit Cards', bufferAge: true }, (st) => {
    enabled = st.bufferWidget !== false;
    showAge = st.bufferAge !== false;
    includeCards = st.bufferIncludeCards === true;
    cardsGroup = (st.bufferCardsGroup || 'Credit Cards').trim() || 'Credit Cards';
    windowDays = toWindow(st.bufferDays);
    group = (st.bufferGroup || 'Liquid').trim() || 'Liquid';
    chrome.storage.local.get(OPEN_KEY, (l) => {
      if (l && typeof l[OPEN_KEY] === 'boolean') open = l[OPEN_KEY];
      sync();
    });
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'sync' && (changes.bufferWidget || changes.bufferGroup || changes.bufferDays || changes.bufferIncludeCards || changes.bufferCardsGroup || changes.bufferAge)) {
      if (changes.bufferAge) showAge = changes.bufferAge.newValue !== false;
      if (changes.bufferIncludeCards) includeCards = changes.bufferIncludeCards.newValue === true;
      if (changes.bufferCardsGroup) cardsGroup = (changes.bufferCardsGroup.newValue || 'Credit Cards').trim() || 'Credit Cards';
      if (changes.bufferWidget) enabled = changes.bufferWidget.newValue !== false;
      if (changes.bufferDays) windowDays = toWindow(changes.bufferDays.newValue);
      if (changes.bufferGroup) group = (changes.bufferGroup.newValue || 'Liquid').trim() || 'Liquid';
      lastSig = '';
      sync();
    }
    if (area === 'local' && changes.lbToken) {
      state.rows = null;
      state.error = null;
      state.fetchedAt = 0;
      lastSig = '';
      sync();
    }
  });

  // The budget screen re-renders often; a light poll keeps the widget in place
  // and its balance current.
  setInterval(sync, 1000);
})();
