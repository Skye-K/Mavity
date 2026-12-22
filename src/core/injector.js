'use strict';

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
      showBadge: this.config.runtime?.showBadge !== false,
      debug: Boolean(this.config.runtime?.debug)
    });

    return `
(function initMavityRuntime() {
  const RUNTIME_VERSION = '1.0.0';
  const runtimeCfg = ${runtimeConfig};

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

  function log(...args) {
    console.log('%c[Mavity]', 'color:#7c6cff;font-weight:700;', ...args);
  }

  function debugLog(...args) {
    if (debugMode) {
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

  function mountBadge() {
    removeBadge();
    if (!runtimeCfg.showBadge) return;

    const style = injectStyle('mavity-badge', \`
      #mavity-status-badge {
        position: fixed;
        right: 12px;
        bottom: 10px;
        z-index: 2147483640;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 3px 9px;
        border-radius: 999px;
        font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        font-size: 11px;
        font-weight: 500;
        line-height: 1.4;
        color: rgba(255, 255, 255, 0.82);
        background: rgba(28, 28, 36, 0.72);
        border: 1px solid rgba(124, 108, 255, 0.35);
        backdrop-filter: blur(8px);
        cursor: pointer;
        user-select: none;
        opacity: 0.45;
        transition: opacity 0.18s ease, transform 0.18s ease;
        pointer-events: auto;
      }
      #mavity-status-badge:hover {
        opacity: 1;
        transform: translateY(-1px);
      }
      #mavity-status-badge .mavity-dot {
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background: #4ade80;
        box-shadow: 0 0 6px rgba(74, 222, 128, 0.75);
      }
      #mavity-status-badge.mavity-paused .mavity-dot {
        background: #94a3b8;
        box-shadow: none;
      }
    \`);

    const badge = document.createElement('div');
    badge.id = 'mavity-status-badge';
    badge.title = 'Mavity Active — Click to toggle all units';
    badge.innerHTML = '<span class="mavity-dot"></span><span class="mavity-label">Mavity</span>';
    badge.addEventListener('click', () => {
      const anyActive = Array.from(registry.values()).some((u) => u.active);
      if (anyActive) {
        api.disableAll();
      } else {
        api.enableAll();
      }
    });
    (document.body || document.documentElement).appendChild(badge);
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
      label.textContent = activeCount > 0 ? 'Mavity (' + activeCount + ')' : 'Mavity (off)';
    }
    badge.title = 'Mavity v' + RUNTIME_VERSION + ' — ' + activeCount + '/' + totalCount + ' units active. Click to toggle.';
  }

  function removeBadge() {
    const existing = document.getElementById('mavity-status-badge');
    if (existing) existing.remove();
    removeStyle('mavity-badge');
  }

  function createUnitContext(entry) {
    return {
      name: entry.name,
      config: entry.config,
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

    registerUnit(bundle) {
      if (!bundle || !bundle.name) {
        throw new Error('Invalid unit bundle');
      }
      if (registry.has(bundle.name)) {
        this.disable(bundle.name);
      }

      const unitImpl = evaluateUnitModules(bundle.modules || {});
      const entry = {
        name: bundle.name,
        impl: unitImpl,
        css: bundle.css || '',
        config: bundle.config || {},
        active: false,
        ctx: null
      };
      registry.set(bundle.name, entry);

      if (bundle.enabled !== false) {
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
        console.error('[Mavity] Failed to mount unit "' + entry.name + '":', err);
        return false;
      }
    },

    disable(unitName) {
      const entry = registry.get(unitName);
      if (!entry) {
        console.warn('[Mavity] Unknown unit:', unitName);
        return false;
      }
      if (!entry.active) return true;

      try {
        if (entry.impl && typeof entry.impl.unmount === 'function') {
          entry.impl.unmount(entry.ctx);
        }
      } catch (err) {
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
        this.disable(name);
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
      this.disableAll();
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
