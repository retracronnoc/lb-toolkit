// Shared by the popup and the settings page. Feature toggles live in
// chrome.storage.sync; the API token stays in chrome.storage.local (not synced).
const DEFAULTS = {
  thickMonthDividers: true,
  colorTheme: 'app',
  forecastMenu: true, // "Show Pacing in the left menu" (key kept from Forecast)
  fireMenu: true, // "FIRE Forecast" page in the left menu
  goalsMenu: true, // "Goals" page in the left menu
  compactMenu: true,
  hideNetWorth: true,
  hideCurrency: false,
  highlightErrors: true,
  futureAssigned: true,
  futureNextMode: 'assigned', // next month in All Money Assigned: 'assigned' to it, or held in a 'bucket'
  futureNextBucket: 'Next Month',
  reportsIncludeAll: true,
  cashFlowTab: true,
  availIncludesUpcoming: false,
  bufferWidget: true,
  bufferGroup: 'Liquid',
  bufferDays: 90,
  bufferIncludeCards: false,
  bufferCardsGroup: 'Credit Cards',
  retireWidget: true,
  panelReorder: true,
  panelPinAlerts: true,
};

const $ = (id) => document.getElementById(id);

function flash(text) {
  const status = $('status');
  if (!status) return;
  status.textContent = text;
  setTimeout(() => (status.textContent = ''), 900);
}

function loadToggles() {
  chrome.storage.sync.get(DEFAULTS, (stored) => {
    document.querySelectorAll('input[data-setting]').forEach((el) => {
      el.checked = !!stored[el.dataset.setting];
    });
    document.querySelectorAll('input[data-text-setting], select[data-text-setting]').forEach((el) => {
      el.value = stored[el.dataset.textSetting] || '';
    });
    document.querySelectorAll('select[data-number-setting]').forEach((el) => {
      el.value = String(stored[el.dataset.numberSetting]);
    });
  });
}

document.querySelectorAll('select[data-number-setting]').forEach((el) => {
  el.addEventListener('change', () => {
    chrome.storage.sync.set({ [el.dataset.numberSetting]: Number(el.value) }, () => flash('Saved'));
  });
});

document.querySelectorAll('input[data-text-setting], select[data-text-setting]').forEach((el) => {
  el.addEventListener('change', () => {
    const v = el.value.trim() || DEFAULTS[el.dataset.textSetting];
    el.value = v;
    chrome.storage.sync.set({ [el.dataset.textSetting]: v }, () => flash('Saved'));
  });
});

document.querySelectorAll('input[data-setting]').forEach((el) => {
  el.addEventListener('change', () => {
    chrome.storage.sync.set({ [el.dataset.setting]: el.checked }, () => flash('Saved'));
  });
});

// Reset the right panel's card order (settings page only)
if ($('resetPanelOrder')) {
  $('resetPanelOrder').addEventListener('click', () => {
    chrome.storage.sync.remove('panelOrder', () => flash('Panel order reset'));
  });
}

// Token (settings page only)
function setTokenStatus(kind, text) {
  const el = $('tokenStatus');
  if (!el) return;
  el.className = kind;
  el.textContent = text;
}

if ($('lbToken')) {
  chrome.storage.local.get('lbToken', ({ lbToken }) => {
    $('lbToken').value = lbToken || '';
  });
  $('saveToken').addEventListener('click', async () => {
    const token = $('lbToken').value.trim();
    if (!token) {
      await chrome.storage.local.remove('lbToken');
      setTokenStatus('', 'Token removed.');
      return;
    }
    setTokenStatus('', 'Testing…');
    const res = await chrome.runtime.sendMessage({ type: 'lbt-test-token', token });
    if (!res || !res.ok) {
      setTokenStatus('err', (res && res.error) || 'Could not test the token.');
      return;
    }
    await chrome.storage.local.set({ lbToken: token });
    await chrome.runtime.sendMessage({ type: 'lbt-clear-cache' });
    const n = res.result.budgets.length;
    setTokenStatus('ok', `Saved. Token works and can see ${n} budget${n === 1 ? '' : 's'}.`);
  });
  $('showToken').addEventListener('click', () => {
    const show = $('lbToken').type === 'password';
    $('lbToken').type = show ? 'text' : 'password';
    $('showToken').textContent = show ? 'Hide' : 'Show';
  });
}

// Backup & restore (settings page only). Everything the Toolkit stores lives in
// chrome.storage.sync, except the API token, which stays local to the machine.
const LOCAL_KEYS = ['lbToken'];
const SKIP_SYNC = []; // nothing to leave out of sync storage today
// Settings that belong in sync storage but may have ended up local if a sync
// write failed; the backup picks them up either way.
const RESCUE_KEYS = ['fireSettings', 'fireGoals', 'lbtForecastPrefs'];

// The settings file kept beside the manifest, for folders that live in a
// synced drive. The handle to it is remembered so later saves are one click.
const HANDLE_DB = 'lbtFolder';
const HANDLE_KEY = 'settingsFile';

function idb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(HANDLE_DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore('handles');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function handleGet() {
  try {
    const db = await idb();
    return await new Promise((resolve, reject) => {
      const r = db.transaction('handles').objectStore('handles').get(HANDLE_KEY);
      r.onsuccess = () => resolve(r.result || null);
      r.onerror = () => reject(r.error);
    });
  } catch {
    return null;
  }
}
async function handleSet(h) {
  try {
    const db = await idb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction('handles', 'readwrite');
      tx.objectStore('handles').put(h, HANDLE_KEY);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
  } catch { /* the handle just won't be remembered */ }
}

if ($('exportSettings')) {
  const say = (kind, text) => {
    const el = $('backupStatus');
    if (!el) return;
    el.className = kind;
    el.textContent = text;
  };

  async function backupPayload() {
    const sync = await chrome.storage.sync.get(null);
    for (const k of SKIP_SYNC) delete sync[k];
    const stray = await chrome.storage.local.get(RESCUE_KEYS);
    for (const k of RESCUE_KEYS) if (sync[k] === undefined && stray[k] !== undefined) sync[k] = stray[k];
    const payload = {
      app: 'toolkit-for-liquid-budget',
      kind: 'settings-backup',
      version: chrome.runtime.getManifest().version,
      savedAt: new Date().toISOString(),
      sync,
    };
    if ($('includeToken') && $('includeToken').checked) {
      const local = await chrome.storage.local.get(LOCAL_KEYS);
      if (local.lbToken) payload.local = { lbToken: local.lbToken };
    }
    return payload;
  }

  $('exportSettings').addEventListener('click', async () => {
    const payload = await backupPayload();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `liquid-budget-toolkit-settings-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    say('ok', `Saved ${Object.keys(payload.sync).length} settings${payload.local ? ', API token included' : ''}.`);
  });

  $('importSettings').addEventListener('click', () => $('importFile').click());

  // Write settings.json into the extension's own folder.
  // The handle is looked up when the page loads, so the click itself can open
  // the picker straight away: browsers only allow it while the click is fresh.
  let folderHandle = null;
  const withTimeout = (p, ms, fallback) => Promise.race([p, new Promise((r) => setTimeout(() => r(fallback), ms))]);
  withTimeout(handleGet(), 2000, null).then((h) => { folderHandle = h; showFolderName(); });

  function showFolderName() {
    const el = $('folderFileName');
    if (!el) return;
    el.textContent = folderHandle ? `Saving to ${folderHandle.name}.` : '';
  }

  const folderBtn = $('saveToFolder');
  if (folderBtn) {
    folderBtn.addEventListener('click', async () => {
      if (!window.showSaveFilePicker) {
        say('err', "This browser won't let the extension write files directly. Use Download settings file and put it in the folder yourself.");
        return;
      }
      let handle = folderHandle;
      try {
        if (handle && handle.queryPermission) {
          let perm = await handle.queryPermission({ mode: 'readwrite' });
          if (perm !== 'granted') perm = await handle.requestPermission({ mode: 'readwrite' });
          if (perm !== 'granted') handle = null;
        }
        if (!handle) {
          handle = await window.showSaveFilePicker({
            suggestedName: 'settings.json',
            types: [{ description: 'Toolkit settings', accept: { 'application/json': ['.json'] } }],
          });
          folderHandle = handle;
          showFolderName();
          withTimeout(handleSet(handle), 2000, null);
        }
        say('', 'Saving…');
        const payload = await backupPayload();
        const w = await handle.createWritable();
        await w.write(JSON.stringify(payload, null, 2));
        await w.close();
        await chrome.storage.local.set({ lbtFolderImportedAt: payload.savedAt }); // don't re-read what we just wrote
        say('ok', `Saved to ${handle.name}. Reload the extension on your other computers once the drive has caught up.`);
      } catch (err) {
        if (err && err.name === 'AbortError') { say('', ''); return; } // picker dismissed
        console.error('[Toolkit] save to folder failed', err);
        say('err', `Could not write the file: ${err && err.name ? err.name + ' — ' : ''}${(err && err.message) || err}`);
      }
    });
  }

  const reloadBtn = $('reloadFromFolder');
  if (reloadBtn) {
    reloadBtn.addEventListener('click', async () => {
      const res = await chrome.runtime.sendMessage({ type: 'lbt-folder-import' });
      const r = res && res.result;
      if (!res || !res.ok || !r || !r.ok) {
        say('err', r && r.reason === 'no-file' ? 'No settings.json in the extension folder yet.' : "The file in the folder isn't a Toolkit settings file.");
        return;
      }
      if (!r.imported) { say('ok', 'Already up to date with the file in the folder.'); return; }
      loadToggles();
      say('ok', `Loaded ${r.count} settings from the folder. Reload any open Liquid Budget tabs.`);
    });
  }

  const pickAgain = $('pickFolderFile');
  if (pickAgain) {
    pickAgain.addEventListener('click', async () => {
      folderHandle = null;
      showFolderName();
      await withTimeout(handleSet(null), 2000, null);
      say('ok', 'Forgotten. The next save will ask where to put the file.');
    });
  }

  $('importFile').addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    let data;
    try {
      data = JSON.parse(await file.text());
    } catch {
      say('err', "That file isn't readable as a settings file.");
      return;
    }
    if (!data || data.app !== 'toolkit-for-liquid-budget' || !data.sync || typeof data.sync !== 'object') {
      say('err', "That doesn't look like a Toolkit settings file.");
      return;
    }
    const count = Object.keys(data.sync).length;
    const when = data.savedAt ? new Date(data.savedAt).toLocaleString() : 'an unknown date';
    if (!confirm(`Replace this browser's Toolkit settings with the ${count} from the file saved ${when}?\n\nYour budget itself is not touched.`)) return;
    try {
      await chrome.storage.sync.set(data.sync);
      if (data.local && data.local.lbToken) {
        await chrome.storage.local.set({ lbToken: data.local.lbToken });
        if ($('lbToken')) $('lbToken').value = data.local.lbToken;
      }
    } catch (err) {
      say('err', `Could not save everything: ${err && err.message ? err.message : err}`);
      return;
    }
    loadToggles();
    say('ok', `Loaded ${count} settings${data.local ? ' and the API token' : ''}. Reload any open Liquid Budget tabs.`);
  });
}

// Popup only
if ($('openSettings')) {
  $('openSettings').addEventListener('click', () => chrome.runtime.openOptionsPage());
  if ($('ver')) $('ver').textContent = `Version ${chrome.runtime.getManifest().version}`;
  chrome.storage.local.get(['lbToken', 'lbtTheme'], ({ lbToken, lbtTheme }) => {
    // Match whichever Liquid Budget theme was last on screen.
    if (lbtTheme && typeof lbtTheme === 'object') {
      for (const [k, v] of Object.entries(lbtTheme)) if (/^[a-z-]+$/.test(k) && typeof v === 'string' && v) document.documentElement.style.setProperty(`--${k}`, v);
    }
    const dot = $('apiDot');
    const text = $('apiText');
    if (lbToken) {
      dot.classList.add('ok');
      text.textContent = 'API token connected';
    } else {
      text.textContent = 'No API token yet';
      $('openSettings').classList.add('primary');
    }
  });
}

loadToggles();
