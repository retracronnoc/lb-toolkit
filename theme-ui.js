/**
 * Toolkit for Liquid Budget — extra color themes.
 *
 * Liquid Budget applies its palettes by writing CSS custom properties onto
 * <html> (inline styles) and toggles light/dark with the html "dark" class.
 * A Toolkit theme (lib/themes.js) overrides those same properties, light or
 * dark to match the app's mode, and re-applies itself whenever the app
 * rewrites them (switching palette or mode). "App default" restores whatever
 * the app last set. Setting: `colorTheme` in chrome.storage.sync.
 */
(function () {
  'use strict';
  const THEMES = globalThis.LBTThemes || {};
  const html = document.documentElement;
  let theme = 'app';
  let applying = false;
  let appValues = null; // the app's own values, kept so "App default" can restore them
  let lastKey = '';

  const isDark = () => html.classList.contains('dark');
  const read = () => { const o = {}; for (const p of [...html.style]) if (p.startsWith('--')) o[p] = html.style.getPropertyValue(p).trim(); return o; };
  const palette = () => { const t = THEMES[theme]; return t ? (isDark() ? t.dark : t.light) : null; };

  function apply() {
    const pal = palette();
    const key = theme + '|' + (isDark() ? 'dark' : 'light');
    if (!pal) {
      if (appValues) { // back to the app's palette
        applying = true;
        for (const [k, v] of Object.entries(appValues)) html.style.setProperty(k, v);
        applying = false;
        appValues = null;
      }
      lastKey = key;
      return;
    }
    if (!appValues) appValues = read(); // first time: remember what the app had (later app writes refresh it)
    applying = true;
    for (const [name, value] of Object.entries(pal)) html.style.setProperty('--' + name, value);
    applying = false;
    lastKey = key;
  }

  // The app rewrites the variables when the user picks a palette or flips
  // light/dark; keep the Toolkit theme on top of whatever it writes.
  let pending = null;
  const observer = new MutationObserver((muts) => {
    if (applying) return;
    for (const m of muts) {
      if (m.attributeName === 'class' || m.attributeName === 'style') {
        if (m.attributeName === 'style' && theme !== 'app') {
          // the app wrote new values: adopt them as the base, then repaint ours
          const now = read();
          const pal = palette();
          const changedByApp = Object.entries(now).some(([k, v]) => pal && pal[k.slice(2)] !== undefined && pal[k.slice(2)] !== v);
          if (!changedByApp) continue;
          appValues = now;
        }
        clearTimeout(pending);
        pending = setTimeout(apply, 0);
        return;
      }
    }
  });
  observer.observe(html, { attributes: true, attributeFilter: ['class', 'style'] });

  chrome.storage.sync.get({ colorTheme: 'app' }, (s) => {
    theme = THEMES[s.colorTheme] ? s.colorTheme : 'app';
    apply();
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'sync' || !changes.colorTheme) return;
    const next = changes.colorTheme.newValue;
    theme = THEMES[next] ? next : 'app';
    apply();
  });
  // Safety net: if the app's variables are rebuilt without a mutation we caught.
  setInterval(() => { const pal = palette(); if (!pal) return; const cur = read(); if (cur['--primary'] !== pal.primary) apply(); }, 1500);
})();
