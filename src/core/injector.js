/**
 * Mavity — A modular enhancement toolkit for Antigravity
 * Copyright (c) 2026 凯风 / kaifeng (Skye-K). All Rights Reserved.
 * Licensed under Mavity Personal Non-Commercial License. See LICENSE file.
 */

'use strict';

const { ICON_PATHS } = require('./icons');
const { version: PKG_VERSION } = require('../../package.json');

/**
 * Generates the browser-side Mavity runtime script and injects it + units via CDP.
 */
class Injector {
  constructor(cdpClient, config = {}) {
    this.cdp = cdpClient;
    this.config = config;
  }

  /**
   * Build the idempotent browser runtime bootstrap expression.
   */
  buildRuntimeBootstrap() {
    const runtimeConfig = JSON.stringify({
      locale: this.config.runtime?.locale || 'auto',
      showBadge: this.config.runtime?.showBadge !== false,
      autoUpdate: this.config.runtime?.autoUpdate !== false,
      debug: Boolean(this.config.runtime?.debug)
    });
    const iconPathsJson = JSON.stringify(ICON_PATHS);

    return `
(function initMavityRuntime() {
  const RUNTIME_VERSION = ${JSON.stringify(PKG_VERSION || '1.0.0')};
  const runtimeCfg = ${runtimeConfig};
  const ICON_PATHS = ${iconPathsJson};

  function renderIcon(name, opts) {
    const inner = ICON_PATHS[name];
    if (!inner) return '';
    const size = (opts && opts.size) || 14;
    const strokeWidth = (opts && opts.strokeWidth) || 1.4;
    const cls = opts && opts.className ? 'mavity-icon ' + opts.className : 'mavity-icon';
    return (
      '<svg class="' + cls + '" width="' + size + '" height="' + size + '" ' +
      'viewBox="0 0 16 16" fill="none" stroke="currentColor" ' +
      'stroke-width="' + strokeWidth + '" stroke-linecap="round" stroke-linejoin="round" ' +
      'aria-hidden="true" style="display:block;flex-shrink:0">' +
      inner +
      '</svg>'
    );
  }

  // Idempotent teardown if re-injected (e.g. hot reload or reconnect)
  if (window.__MAVITY__ && typeof window.__MAVITY__.destroy === 'function') {
    try {
      window.__MAVITY__.destroy();
    } catch (err) {
      console.warn('[Mavity] Previous instance teardown warning:', err);
    }
  }

  const registry = new Map();
  let debugMode = Boolean(runtimeCfg.debug);
  const LOCALE_STORAGE_KEY = 'mavity:core:locale';
  const DISABLED_UNITS_KEY = 'mavity:core:disabled-units';

  function loadDisabledUnits() {
    try {
      const raw = localStorage.getItem(DISABLED_UNITS_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(arr)) return new Set();
      // Self-heal if an older runtime accidentally persisted disableAll() across almost all units
      if (arr.length >= 12) {
        localStorage.removeItem(DISABLED_UNITS_KEY);
        return new Set();
      }
      return new Set(arr);
    } catch (_) {
      return new Set();
    }
  }

  function saveDisabledUnits(set) {
    try {
      localStorage.setItem(DISABLED_UNITS_KEY, JSON.stringify(Array.from(set)));
    } catch (_) {}
  }

  const disabledUnits = loadDisabledUnits();

  function normalizeLocale(val) {
    if (!val || val === 'auto') return null;
    const lower = String(val).toLowerCase();
    if (lower.startsWith('zh')) return 'zh';
    if (lower.startsWith('en')) return 'en';
    return null;
  }

  function detectAntigravityLocale() {
    // 1. User runtime override saved in localStorage
    try {
      const saved = normalizeLocale(localStorage.getItem(LOCALE_STORAGE_KEY));
      if (saved) return saved;
    } catch (_) {}

    // 2. Explicit config.json override (when not "auto")
    const configured = normalizeLocale(runtimeCfg.locale);
    if (configured) return configured;

    // 3. Check Antigravity's actual rendered UI labels (handles Chinese language packs even when <html lang="en">)
    const mainSection = document.querySelector('[data-testid="section-header"][data-section-id="main-section-header"]');
    const pinnedSection = document.querySelector('[data-testid="pinned-section-header"]');
    const uiSample = ((mainSection && mainSection.textContent) || '') + ' ' + ((pinnedSection && pinnedSection.textContent) || '');
    if (/[\u4e00-\u9fff]/.test(uiSample)) {
      return 'zh';
    }

    // 4. Check document <html lang="...">
    const htmlLang = normalizeLocale(document.documentElement && document.documentElement.lang);
    if (htmlLang) return htmlLang;

    // 5. Fallback to browser/OS navigator.language
    return normalizeLocale(navigator.language) || 'en';
  }

  let currentLocale = detectAntigravityLocale();

  const CORE_MESSAGES = {
    en: {
      badgeTitle: (v, active, total) => 'Mavity v' + v + ' — ' + active + '/' + total + ' units active. Click to toggle.',
      badgeOff: 'Mavity (off)'
    },
    zh: {
      badgeTitle: (v, active, total) => 'Mavity v' + v + ' — 已启用 ' + active + '/' + total + ' 个单元，点击切换',
      badgeOff: 'Mavity (已暂停)'
    }
  };

  function createTranslator(messages) {
    return function t(key, ...args) {
      const dict = (messages && (messages[currentLocale] || messages.en)) || {};
      const fallback = (messages && messages.en) || {};
      const val = Object.prototype.hasOwnProperty.call(dict, key) ? dict[key] : fallback[key];
      if (typeof val === 'function') return val(...args);
      return val !== undefined ? String(val) : key;
    };
  }

  const coreT = createTranslator(CORE_MESSAGES);

  const browserLogRing = [];
  const MAX_BROWSER_LOGS = 150;

  function recordBrowserLog(level, scope, args) {
    const msg = args.map((a) => {
      if (a instanceof Error) return a.stack || a.message;
      if (typeof a === 'object' && a !== null) {
        try { return JSON.stringify(a); } catch (_) { return String(a); }
      }
      return String(a);
    }).join(' ');
    const line = '[' + new Date().toISOString() + '] [' + level.toUpperCase() + '] [' + scope + '] ' + msg;
    browserLogRing.push(line);
    if (browserLogRing.length > MAX_BROWSER_LOGS) browserLogRing.shift();
    if (level === 'warn' || level === 'error') {
      try {
        fetch('http://127.0.0.1:37821/api/logs/ingest', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ level, scope, message: msg.slice(0, 600) })
        }).catch(() => {});
      } catch (_) {}
    }
  }

  function log(...args) {
    recordBrowserLog('info', 'runtime', args);
    console.log('%c[Mavity]', 'color:#7c6cff;font-weight:700;', ...args);
  }

  function debugLog(...args) {
    if (debugMode) {
      recordBrowserLog('debug', 'runtime', args);
      console.debug('%c[Mavity:debug]', 'color:#9aa0a6;', ...args);
    }
  }

  function injectStyle(id, cssText) {
    removeStyle(id);
    if (!cssText) return null;
    const style = document.createElement('style');
    style.setAttribute('data-mavity-style', id);
    style.textContent = cssText;
    (document.head || document.documentElement).appendChild(style);
    return style;
  }

  function removeStyle(id) {
    const existing = document.querySelectorAll('style[data-mavity-style="' + id + '"]');
    existing.forEach((el) => el.remove());
  }

  const PANEL_GLOBALS = [
    '__MAVITY_CONTROL_CENTER__',
    '__MAVITY_THEME__',
    '__MAVITY_CALENDAR__',
    '__MAVITY_FILES__',
    '__MAVITY_READING__',
    '__MAVITY_STATS__',
    '__MAVITY_OUTLINE__',
    '__MAVITY_EXPORTER__',
    '__MAVITY_VAULT__',
    '__MAVITY_QUOTA__',
    '__MAVITY_CONTEXT__',
    '__MAVITY_GUARD__',
    '__MAVITY_PROJECTS__',
    '__MAVITY_SPONSOR__'
  ];

  const PANEL_DOM_MAP = {
    theme: { elId: 'mavity-theme-panel', globalName: '__MAVITY_THEME__' },
    outline: { elId: 'mavity-outline-panel', globalName: '__MAVITY_OUTLINE__' },
    export: { elId: 'mavity-exporter-modal', globalName: '__MAVITY_EXPORTER__' },
    reading: { elId: 'mavity-reading-panel', globalName: '__MAVITY_READING__' },
    calendar: { elId: 'mavity-calendar-panel', globalName: '__MAVITY_CALENDAR__' },
    files: { elId: 'mavity-files-panel', globalName: '__MAVITY_FILES__' },
    stats: { elId: 'mavity-stats-panel', globalName: '__MAVITY_STATS__' },
    vault: { elId: 'mavity-vault-panel', globalName: '__MAVITY_VAULT__' },
    quota: { elId: 'mavity-quota-panel', globalName: '__MAVITY_QUOTA__' },
    context: { elId: 'mavity-context-panel', globalName: '__MAVITY_CONTEXT__' },
    guard: { elId: 'mavity-guard-panel', globalName: '__MAVITY_GUARD__' },
    projects: { elId: 'mavity-projects-panel', globalName: '__MAVITY_PROJECTS__' },
    sponsor: { elId: 'mavity-sponsor-modal', globalName: '__MAVITY_SPONSOR__' }
  };

  function clearBackButtons() {
    document.querySelectorAll('.mavity-back-to-cc').forEach((el) => el.remove());
  }

  function closeOtherPanels(exceptName) {
    clearBackButtons();
    for (const key of PANEL_GLOBALS) {
      if (key === exceptName) continue;
      const ctrl = window[key];
      if (ctrl && typeof ctrl.close === 'function') {
        try { ctrl.close(); } catch (_) {}
      }
    }
  }

  function attachBackToControlCenter(panelKey) {
    const meta = PANEL_DOM_MAP[panelKey];
    if (!meta) return;
    const injectOnce = () => {
      const panelEl = document.getElementById(meta.elId);
      if (!panelEl) return;
      const header = panelEl.firstElementChild;
      const titleBox = header && header.firstElementChild;
      if (!titleBox || titleBox.querySelector('.mavity-back-to-cc')) return;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mavity-back-to-cc';
      btn.title = currentLocale === 'zh' ? '返回控制中心' : 'Back to Control Center';
      btn.innerHTML = renderIcon('arrow-left', { size: 13 });
      btn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        const ctrl = window[meta.globalName];
        if (ctrl && typeof ctrl.close === 'function') ctrl.close();
        clearBackButtons();
        if (window.__MAVITY_CONTROL_CENTER__ && typeof window.__MAVITY_CONTROL_CENTER__.open === 'function') {
          window.__MAVITY_CONTROL_CENTER__.open();
        }
      });
      titleBox.insertBefore(btn, titleBox.firstChild);
    };
    injectOnce();
    // Some panels re-render innerHTML asynchronously after open() (e.g. fetch status); keep back button attached
    setTimeout(injectOnce, 60);
    setTimeout(injectOnce, 220);
  }

  function getDock() {
    let dock = document.getElementById('mavity-bottom-dock');
    if (!dock) {
      dock = document.createElement('div');
      dock.id = 'mavity-bottom-dock';
      dock.addEventListener('click', (ev) => {
        const target = ev.target;
        if (!target || !target.closest) return;
        if (target.closest('#mavity-status-badge')) closeOtherPanels('__MAVITY_CONTROL_CENTER__');
        else if (target.closest('#mavity-theme-fab')) closeOtherPanels('__MAVITY_THEME__');
        else if (target.closest('#mavity-files-fab')) closeOtherPanels('__MAVITY_FILES__');
        else if (target.closest('#mavity-vault-fab')) closeOtherPanels('__MAVITY_VAULT__');
        else if (target.closest('#mavity-quota-fab')) closeOtherPanels('__MAVITY_QUOTA__');
        else if (target.closest('#mavity-ctx-fab')) closeOtherPanels('__MAVITY_CONTEXT__');
        else if (target.closest('#mavity-guard-fab')) closeOtherPanels('__MAVITY_GUARD__');
        else if (target.closest('#mavity-projects-fab')) closeOtherPanels('__MAVITY_PROJECTS__');
      }, true);
      (document.body || document.documentElement).appendChild(dock);
    }
    return dock;
  }

  function mountBadge() {
    removeBadge();
    if (!runtimeCfg.showBadge) return;

    const style = injectStyle('mavity-badge', \`
      :root {
        --mavity-sp-1: 4px;
        --mavity-sp-2: 8px;
        --mavity-sp-3: 12px;
        --mavity-sp-4: 16px;
        --mavity-sp-6: 24px;
      }
      #mavity-bottom-dock {
        position: fixed;
        right: 16px;
        bottom: 12px;
        z-index: 2147483641;
        display: flex;
        align-items: center;
        gap: 8px;
        pointer-events: none;
      }
      #mavity-bottom-dock > * {
        pointer-events: auto;
        flex-shrink: 0;
      }
      #mavity-status-badge {
        order: 40;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 4px 10px;
        border-radius: 999px;
        font-family: inherit;
        font-size: 11.5px;
        font-weight: 500;
        line-height: 1.3;
        color: var(--secondary-foreground, #3f3f46);
        background: var(--glass, var(--card, #ffffff));
        border: 1px solid var(--card-border, var(--border, rgba(10, 10, 12, 0.09)));
        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
        backdrop-filter: blur(12px);
        cursor: pointer;
        user-select: none;
        opacity: 0.78;
        transition: opacity 0.16s ease, transform 0.16s ease, background 0.16s ease, border-color 0.16s ease;
        pointer-events: auto;
      }
      #mavity-status-badge:hover {
        opacity: 1;
        color: var(--foreground, #0a0a0c);
        border-color: color-mix(in srgb, var(--primary, #2f75c3) 38%, transparent);
        transform: translateY(-1px);
      }
      #mavity-status-badge .mavity-dot {
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background: var(--success, #58983f);
      }
      #mavity-status-badge.mavity-paused .mavity-dot {
        background: var(--muted-foreground, #71717a);
      }
      /* Unified theme-aware surface across ALL Mavity panels */
      #mavity-control-center,
      #mavity-theme-panel,
      #mavity-outline-panel,
      #mavity-exporter-modal,
      #mavity-reading-panel,
      #mavity-calendar-panel,
      #mavity-files-panel,
      #mavity-stats-panel,
      #mavity-capture-box,
      #mavity-palette-box,
      #mavity-island {
        background: var(--background, var(--glass, #ffffff)) !important;
        color: var(--foreground, #0a0a0c) !important;
        border-color: color-mix(in srgb, var(--primary, #2f75c3) 18%, var(--border, rgba(10, 10, 12, 0.08))) !important;
      }
      #mavity-control-center .mavity-cc-title svg,
      #mavity-theme-panel .mavity-tp-title svg,
      #mavity-outline-panel .mavity-ol-title svg,
      #mavity-exporter-modal .mavity-ex-title svg,
      #mavity-reading-panel .mavity-re-title svg,
      #mavity-calendar-panel .mavity-cal-title svg,
      #mavity-files-panel .mavity-pf-title svg,
      #mavity-stats-panel .mavity-ud-title svg {
        color: var(--primary, #2f75c3);
      }
      .mavity-back-to-cc {
        width: 24px;
        height: 24px;
        margin-right: 2px;
        margin-left: -4px;
        padding: 0;
        border: none;
        border-radius: 6px;
        background: transparent;
        color: var(--muted-foreground, #71717a);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        flex-shrink: 0;
        transition: background 0.14s ease, color 0.14s ease, transform 0.12s ease;
      }
      .mavity-back-to-cc:hover {
        background: color-mix(in srgb, var(--primary, #2f75c3) 12%, transparent);
        color: var(--primary, #2f75c3) !important;
        transform: translateX(-1px);
      }
      .mavity-back-to-cc svg {
        color: currentColor !important;
      }
      /* Unified Antigravity-native range slider across all Mavity units */
      input[type="range"].mavity-slider {
        -webkit-appearance: none;
        appearance: none;
        height: 4px;
        border-radius: 999px;
        outline: none;
        cursor: pointer;
        background: linear-gradient(
          to right,
          var(--primary, #2f75c3) 0%,
          var(--primary, #2f75c3) var(--mavity-pct, 50%),
          var(--secondary, rgba(10, 10, 12, 0.1)) var(--mavity-pct, 50%),
          var(--secondary, rgba(10, 10, 12, 0.1)) 100%
        );
        transition: background 0.08s ease;
      }
      input[type="range"].mavity-slider::-webkit-slider-runnable-track {
        height: 4px;
        border-radius: 999px;
        background: transparent;
      }
      input[type="range"].mavity-slider::-webkit-slider-thumb {
        -webkit-appearance: none;
        appearance: none;
        width: 14px;
        height: 14px;
        margin-top: -5px;
        border-radius: 50%;
        background: var(--onyx-raised, #ffffff);
        border: 2px solid var(--primary, #2f75c3);
        box-shadow: 0 1px 4px rgba(0, 0, 0, 0.16);
        transition: transform 0.14s ease, box-shadow 0.14s ease, border-color 0.14s ease;
      }
      input[type="range"].mavity-slider:hover::-webkit-slider-thumb {
        transform: scale(1.1);
        box-shadow: 0 0 0 4px color-mix(in srgb, var(--primary, #2f75c3) 16%, transparent), 0 1px 4px rgba(0, 0, 0, 0.18);
      }
      input[type="range"].mavity-slider:active::-webkit-slider-thumb {
        transform: scale(1.15);
        box-shadow: 0 0 0 5px color-mix(in srgb, var(--primary, #2f75c3) 22%, transparent), 0 1px 4px rgba(0, 0, 0, 0.2);
      }
    \`);

    const badge = document.createElement('div');
    badge.id = 'mavity-status-badge';
    badge.title = 'Mavity Active — Click to toggle all units';
    badge.innerHTML = '<span class="mavity-dot"></span><span class="mavity-label">Mavity</span>';
    badge.addEventListener('click', () => {
      if (!window.__MAVITY_CONTROL_CENTER__ && registry.has('control-center')) {
        api.enable('control-center');
      }
      if (window.__MAVITY_CONTROL_CENTER__ && typeof window.__MAVITY_CONTROL_CENTER__.toggle === 'function') {
        window.__MAVITY_CONTROL_CENTER__.toggle();
      }
    });
    getDock().appendChild(badge);
    return style;
  }

  function updateBadge() {
    const badge = document.getElementById('mavity-status-badge');
    if (!badge) return;
    const activeCount = Array.from(registry.values()).filter((u) => u.active).length;
    const totalCount = registry.size;
    badge.classList.toggle('mavity-paused', activeCount === 0);
    const label = badge.querySelector('.mavity-label');
    if (label) {
      label.textContent = activeCount > 0 ? 'Mavity' : coreT('badgeOff');
    }
    badge.title = coreT('badgeTitle', RUNTIME_VERSION, activeCount, totalCount);
  }

  function removeBadge() {
    const existing = document.getElementById('mavity-status-badge');
    if (existing) existing.remove();
    const dock = document.getElementById('mavity-bottom-dock');
    if (dock && dock.childElementCount === 0) dock.remove();
    removeStyle('mavity-badge');
  }

  let cachedHostReduxStore = null;

  function findHostReduxStore() {
    if (cachedHostReduxStore && typeof cachedHostReduxStore.getState === 'function') {
      return cachedHostReduxStore;
    }
    const anchor =
      document.querySelector('[data-testid="conversation-row-sidebar"][data-cascade-id]') ||
      document.querySelector('[data-testid="conversation-list-sidebar"]') ||
      document.getElementById('root');
    if (!anchor) return null;
    const fk = Object.keys(anchor).find((k) => k.startsWith('__reactFiber$'));
    if (!fk) return null;
    let cur = anchor[fk];
    for (let d = 0; d < 32 && cur; d++, cur = cur.return) {
      let dep = cur.dependencies && cur.dependencies.firstContext;
      while (dep) {
        const val = dep.memoizedValue;
        if (val && val.store && typeof val.store.getState === 'function') {
          cachedHostReduxStore = val.store;
          return cachedHostReduxStore;
        }
        dep = dep.next;
      }
    }
    return null;
  }

  function getHostState() {
    const store = findHostReduxStore();
    if (!store) return null;
    try { return store.getState(); } catch (_) { return null; }
  }

  function subscribeHostStore(listener) {
    if (typeof listener !== 'function') return () => {};
    const store = findHostReduxStore();
    if (!store || typeof store.subscribe !== 'function') return () => {};
    try {
      return store.subscribe(listener);
    } catch (_) {
      return () => {};
    }
  }

  function createUnitContext(entry) {
    return {
      name: entry.name,
      config: entry.config,
      get locale() { return currentLocale; },
      createTranslator,
      icon: renderIcon,
      getDock,
      getHostState,
      subscribeHostStore,
      log: (...args) => log('[' + entry.name + ']', ...args),
      debug: (...args) => debugLog('[' + entry.name + ']', ...args),
      injectStyle: (cssText) => injectStyle('unit-' + entry.name, cssText),
      removeStyle: () => removeStyle('unit-' + entry.name)
    };
  }

  function evaluateUnitModules(modulesMap) {
    const cache = {};
    function localRequire(reqPath) {
      let normalized = reqPath;
      if (!normalized.startsWith('./')) normalized = './' + normalized;
      if (!normalized.endsWith('.js') && modulesMap[normalized + '.js']) {
        normalized += '.js';
      }
      if (!Object.prototype.hasOwnProperty.call(modulesMap, normalized)) {
        throw new Error('Module not found in unit bundle: ' + reqPath);
      }
      if (cache[normalized]) return cache[normalized].exports;
      const mod = { exports: {} };
      cache[normalized] = mod;
      const fn = new Function('module', 'exports', 'require', modulesMap[normalized]);
      fn(mod, mod.exports, localRequire);
      return mod.exports;
    }
    return localRequire('./index.js');
  }

  const api = {
    version: RUNTIME_VERSION,
    config: runtimeCfg,
    get locale() { return currentLocale; },
    icon: renderIcon,
    listIcons: () => Object.keys(ICON_PATHS),
    logs: () => browserLogRing.slice(),
    getHostState,
    subscribeHostStore,
    closeOtherPanels,
    attachBackToControlCenter,

    setLocale(nextLocale) {
      try {
        if (!nextLocale || nextLocale === 'auto') {
          localStorage.removeItem(LOCALE_STORAGE_KEY);
        } else {
          localStorage.setItem(LOCALE_STORAGE_KEY, nextLocale);
        }
      } catch (_) {}
      currentLocale = detectAntigravityLocale();
      const activeNames = Array.from(registry.values()).filter((u) => u.active).map((u) => u.name);
      for (const name of activeNames) {
        this.disable(name, false);
        this.enable(name);
      }
      updateBadge();
      log('Locale changed to:', currentLocale);
      return currentLocale;
    },

    getUnitConfig(unitName) {
      const entry = registry.get(unitName);
      if (!entry) return null;
      return Object.assign({}, entry.config);
    },

    updateUnitConfig(unitName, patch) {
      const entry = registry.get(unitName);
      if (!entry || !patch || typeof patch !== 'object') return false;
      entry.config = Object.assign({}, entry.config, patch);
      try {
        localStorage.setItem('mavity:unit-config:' + unitName, JSON.stringify(entry.config));
      } catch (_) {}
      if (entry.active) {
        this.disable(unitName);
        this.enable(unitName);
      }
      return true;
    },

    registerUnit(bundle) {
      if (!bundle || !bundle.name) {
        throw new Error('Invalid unit bundle');
      }
      if (registry.has(bundle.name)) {
        this.disable(bundle.name);
      }

      let mergedConfig = Object.assign({}, bundle.config || {});
      try {
        const savedCfg = localStorage.getItem('mavity:unit-config:' + bundle.name);
        if (savedCfg) {
          mergedConfig = Object.assign(mergedConfig, JSON.parse(savedCfg));
        }
      } catch (_) {}

      const unitImpl = evaluateUnitModules(bundle.modules || {});
      const entry = {
        name: bundle.name,
        impl: unitImpl,
        css: bundle.css || '',
        config: mergedConfig,
        active: false,
        ctx: null
      };
      registry.set(bundle.name, entry);

      if (bundle.enabled !== false && !disabledUnits.has(bundle.name)) {
        this.enable(bundle.name);
      }
      updateBadge();
      return { name: bundle.name, active: entry.active };
    },

    enable(unitName) {
      const entry = registry.get(unitName);
      if (!entry) {
        console.warn('[Mavity] Unknown unit:', unitName);
        return false;
      }
      if (disabledUnits.delete(unitName)) {
        saveDisabledUnits(disabledUnits);
      }
      if (entry.active) return true;

      entry.ctx = createUnitContext(entry);
      if (entry.css) {
        injectStyle('unit-' + entry.name, entry.css);
      }
      try {
        if (entry.impl && typeof entry.impl.mount === 'function') {
          entry.impl.mount(entry.ctx);
        }
        entry.active = true;
        log('Unit enabled:', entry.name);
        updateBadge();
        return true;
      } catch (err) {
        removeStyle('unit-' + entry.name);
        recordBrowserLog('error', entry.name, ['Failed to mount unit:', err]);
        console.error('[Mavity] Failed to mount unit "' + entry.name + '":', err);
        return false;
      }
    },

    disable(unitName, persist = true) {
      const entry = registry.get(unitName);
      if (!entry) {
        console.warn('[Mavity] Unknown unit:', unitName);
        return false;
      }
      if (persist && unitName !== 'control-center') {
        disabledUnits.add(unitName);
        saveDisabledUnits(disabledUnits);
      }
      if (!entry.active) return true;

      try {
        if (entry.impl && typeof entry.impl.unmount === 'function') {
          entry.impl.unmount(entry.ctx);
        }
      } catch (err) {
        recordBrowserLog('error', entry.name, ['Error unmounting unit:', err]);
        console.error('[Mavity] Error unmounting unit "' + entry.name + '":', err);
      }
      removeStyle('unit-' + entry.name);
      entry.active = false;
      log('Unit disabled:', entry.name);
      updateBadge();
      return true;
    },

    toggle(unitName) {
      const entry = registry.get(unitName);
      if (!entry) return false;
      return entry.active ? this.disable(unitName) : this.enable(unitName);
    },

    enableAll() {
      for (const name of registry.keys()) {
        this.enable(name);
      }
    },

    disableAll() {
      for (const name of registry.keys()) {
        this.disable(name, false);
      }
    },

    list() {
      return Array.from(registry.values()).map((e) => ({
        name: e.name,
        active: e.active
      }));
    },

    debug(enabled) {
      debugMode = Boolean(enabled);
      log('Debug mode:', debugMode ? 'ON' : 'OFF');
      return debugMode;
    },

    destroy() {
      for (const name of registry.keys()) {
        this.disable(name, false);
      }
      registry.clear();
      removeBadge();
      log('Runtime destroyed');
    }
  };

  window.__MAVITY__ = api;
  mountBadge();
  log('Connected (v' + RUNTIME_VERSION + ')');
  return { ok: true, version: RUNTIME_VERSION };
})();
`;
  }

  /**
   * Inject the Mavity runtime into the target page.
   */
  async injectRuntime() {
    const expr = this.buildRuntimeBootstrap();
    return this.cdp.evaluate(expr);
  }

  /**
   * Inject and register a single unit bundle.
   */
  async injectUnit(unitBundle) {
    const serialized = JSON.stringify(unitBundle);
    const expr = `
(function() {
  if (!window.__MAVITY__) {
    throw new Error('Mavity runtime is not initialized');
  }
  return window.__MAVITY__.registerUnit(${serialized});
})();
`;
    return this.cdp.evaluate(expr);
  }

  /**
   * Inject runtime + all provided unit bundles.
   */
  async injectAll(unitBundles = []) {
    const runtimeResult = await this.injectRuntime();
    const unitResults = [];
    for (const bundle of unitBundles) {
      const res = await this.injectUnit(bundle);
      unitResults.push(res);
    }
    return { runtime: runtimeResult, units: unitResults };
  }
}

module.exports = { Injector };
