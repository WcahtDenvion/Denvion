/* ═══════════════════════════════════════════════════════════════════════════
   chrome-shim.js — minimal chrome.* API surface so the WCAHT wallet extension
   engine (engine.js, formerly background/service-worker.js) and the popup UI
   run unmodified inside an Electron renderer (a plain browser context).

   Load order in index.html:  chrome-shim.js → libs → engine.js → popup.js → ticker.js
   Nothing here needs Node — it uses only window/localStorage/setInterval/fetch.
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  const chrome = (window.chrome = window.chrome || {});

  // ── runtime: in-process message bus (popup UI  ⇄  wallet engine) ──────────
  // The engine registers ONE onMessage listener and answers via sendResponse.
  // popup/ticker call chrome.runtime.sendMessage(msg, cb). We deliver in-process.
  const msgListeners = [];
  chrome.runtime = chrome.runtime || {};
  chrome.runtime.id = 'wcaht-wallet-desktop';
  // lastError is only read inside guards (`if (chrome.runtime.lastError) …`);
  // returning undefined makes those guards fall through to the success path.
  Object.defineProperty(chrome.runtime, 'lastError', { get() { return undefined; }, configurable: true });
  chrome.runtime.onMessage = {
    addListener(fn) { if (typeof fn === 'function') msgListeners.push(fn); },
    removeListener(fn) { const i = msgListeners.indexOf(fn); if (i >= 0) msgListeners.splice(i, 1); },
    hasListener(fn) { return msgListeners.indexOf(fn) >= 0; },
  };
  chrome.runtime.onStartup = { addListener() {} };
  chrome.runtime.onInstalled = { addListener() {} };
  chrome.runtime.sendMessage = function (msg, cb) {
    return new Promise((resolve) => {
      let done = false;
      const sendResponse = (resp) => {
        if (done) return;
        done = true;
        const r = (resp === undefined) ? { error: 'No response' } : resp;
        if (typeof cb === 'function') { try { cb(r); } catch (_) { /* ignore */ } }
        resolve(r);
      };
      if (msgListeners.length === 0) { sendResponse({ error: 'Wallet engine not ready' }); return; }
      // Deliver to every listener; the first to answer wins (Chrome semantics).
      for (const fn of msgListeners) {
        try {
          const ret = fn(msg, { id: chrome.runtime.id }, sendResponse);
          if (ret && typeof ret.then === 'function') {
            ret.then(sendResponse).catch((e) => sendResponse({ error: e && e.message }));
          }
        } catch (e) { sendResponse({ error: e && e.message }); }
      }
    });
  };

  // ── storage.local: persisted to localStorage (survives app restarts) ──────
  // The vault (encrypted keys) lives here. localStorage in Electron is scoped
  // to the app's userData partition, so it persists like extension storage did.
  const STORE_KEY = '__wcaht_wallet_store__';
  const readAll = () => { try { return JSON.parse(window.localStorage.getItem(STORE_KEY) || '{}'); } catch (_) { return {}; } };
  const writeAll = (o) => { window.localStorage.setItem(STORE_KEY, JSON.stringify(o)); };
  chrome.storage = {
    local: {
      async get(keys) {
        const all = readAll();
        if (keys == null) return { ...all };
        const out = {};
        if (typeof keys === 'string') { if (keys in all) out[keys] = all[keys]; return out; }
        if (Array.isArray(keys)) { for (const k of keys) if (k in all) out[k] = all[k]; return out; }
        if (typeof keys === 'object') { for (const k of Object.keys(keys)) out[k] = (k in all) ? all[k] : keys[k]; return out; }
        return out;
      },
      async set(obj) { const all = readAll(); Object.assign(all, obj); writeAll(all); },
      async remove(keys) { const all = readAll(); (Array.isArray(keys) ? keys : [keys]).forEach((k) => delete all[k]); writeAll(all); },
      async clear() { writeAll({}); },
    },
  };

  // ── alarms: backed by setInterval ─────────────────────────────────────────
  const alarmListeners = [];
  const timers = {};
  chrome.alarms = {
    create(name, opts) {
      const mins = (opts && opts.periodInMinutes) || 1;
      if (timers[name]) clearInterval(timers[name]);
      timers[name] = setInterval(() => {
        for (const fn of alarmListeners) { try { fn({ name }); } catch (_) { /* ignore */ } }
      }, Math.max(1000, mins * 60000));
    },
    clear(name) { if (timers[name]) { clearInterval(timers[name]); delete timers[name]; } },
    clearAll() { Object.keys(timers).forEach((n) => { clearInterval(timers[n]); delete timers[n]; }); },
    onAlarm: { addListener(fn) { if (typeof fn === 'function') alarmListeners.push(fn); } },
  };

  // ── action (toolbar badge): no-ops in a desktop window ────────────────────
  const noop = async () => {};
  chrome.action = {
    setBadgeText: noop,
    setTitle: noop,
    setBadgeBackgroundColor: noop,
    setBadgeTextColor: noop,
    setIcon: noop,
  };

  // chrome.identity is intentionally left undefined: the engine guards on
  // `if (!chrome.identity || typeof chrome.identity.getAuthToken !== 'function')`
  // and falls back gracefully, so Google-account unlock is simply unavailable
  // in the desktop build (password / PIN unlock work normally).
})();
