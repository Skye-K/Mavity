/**
 * Mavity — A modular enhancement toolkit for Antigravity
 * Copyright (c) 2026 凯风 / kaifeng (Skye-K). All Rights Reserved.
 * Licensed under Mavity Personal Non-Commercial License. See LICENSE file.
 */

'use strict';

const { MESSAGES } = require('./i18n.js');

const DEFAULT_CONFIG = {
  bridgeUrl: 'http://127.0.0.1:37821',
  storageKey: 'mavity:browser-zoom:level',
  defaultZoom: 'auto'
};

function loadZoom(storageKey, fallback) {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return fallback;
    if (raw === 'auto') return 'auto';
    const n = parseFloat(raw);
    return Number.isFinite(n) ? n : fallback;
  } catch (_) {
    return fallback;
  }
}

function saveZoom(storageKey, val) {
  try {
    localStorage.setItem(storageKey, String(val));
  } catch (_) {}
}

let instance = null;

function mount(ctx) {
  const cfg = Object.assign({}, DEFAULT_CONFIG, ctx.config || {});
  const t = ctx.createTranslator(MESSAGES);

  let currentZoom = loadZoom(cfg.storageKey, cfg.defaultZoom);
  let hasBrowser = false;

  const bar = document.createElement('div');
  bar.id = 'mavity-browser-zoom-bar';

  function render() {
    bar.classList.toggle('mavity-bz-visible', hasBrowser);
    const valLabel = currentZoom === 'auto' ? t('fit') : Math.round(currentZoom * 100) + '%';
    bar.innerHTML =
      '<button type="button" class="mavity-bz-btn" data-bz="dec" title="' + t('zoomOut') + '">−</button>' +
      '<button type="button" class="mavity-bz-btn mavity-bz-val" data-bz="reset" title="' + t('reset') + '">' + valLabel + '</button>' +
      '<button type="button" class="mavity-bz-btn" data-bz="inc" title="' + t('zoomIn') + '">+</button>' +
      '<button type="button" class="mavity-bz-btn' + (currentZoom === 'auto' ? ' mavity-active' : '') + '" data-bz="auto" title="' + t('fitTitle') + '">' + t('fit') + '</button>';
  }

  async function applyZoom(nextZoom) {
    currentZoom = nextZoom;
    saveZoom(cfg.storageKey, currentZoom);
    render();
    try {
      await fetch(cfg.bridgeUrl + '/api/browser/zoom', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ zoom: currentZoom })
      });
    } catch (_) {}
  }

  async function checkStatus() {
    try {
      const res = await fetch(cfg.bridgeUrl + '/api/browser/status');
      if (!res.ok) return;
      const data = await res.json();
      const prev = hasBrowser;
      hasBrowser = Boolean(data.hasBrowserTab);
      if (hasBrowser && !prev) {
        applyZoom(currentZoom);
      } else {
        if (hasBrowser && data.zoom !== undefined && data.zoom !== currentZoom) {
          currentZoom = data.zoom;
          saveZoom(cfg.storageKey, currentZoom);
        }
        render();
      }
    } catch (_) {
      hasBrowser = false;
      render();
    }
  }

  bar.addEventListener('click', (ev) => {
    const btn = ev.target.closest('[data-bz]');
    if (!btn) return;
    const act = btn.getAttribute('data-bz');
    if (act === 'auto') {
      applyZoom('auto');
    } else if (act === 'reset') {
      applyZoom(1);
    } else if (act === 'dec') {
      const base = currentZoom === 'auto' ? 0.8 : currentZoom;
      applyZoom(Math.max(0.35, Number((base - 0.1).toFixed(2))));
    } else if (act === 'inc') {
      const base = currentZoom === 'auto' ? 0.8 : currentZoom;
      applyZoom(Math.min(2.5, Number((base + 0.1).toFixed(2))));
    }
  });

  (ctx.getDock ? ctx.getDock() : document.body).appendChild(bar);
  render();
  checkStatus();
  const pollTimer = setInterval(checkStatus, 3000);

  window.__MAVITY_BROWSER_ZOOM__ = {
    setZoom: applyZoom,
    fit: () => applyZoom('auto'),
    reset: () => applyZoom(1),
    getZoom: () => currentZoom
  };

  instance = {
    cleanup() {
      clearInterval(pollTimer);
      bar.remove();
      delete window.__MAVITY_BROWSER_ZOOM__;
    }
  };
}

function unmount() {
  if (instance && typeof instance.cleanup === 'function') {
    instance.cleanup();
    instance = null;
  }
}

module.exports = {
  name: 'browser-zoom',
  mount,
  unmount
};
