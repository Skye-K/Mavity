/**
 * Mavity — A modular enhancement toolkit for Antigravity
 * Copyright (c) 2026 凯风 / kaifeng (Skye-K). All Rights Reserved.
 * Licensed under Mavity Personal Non-Commercial License. See LICENSE file.
 */

'use strict';

const { MESSAGES } = require('./i18n.js');

const DEFAULT_CONFIG = {
  storageKey: 'mavity:chat-outline:bookmarks',
  showFloatingButton: true
};

function getConvId() {
  const m = (location.pathname || '').match(/\/c\/([a-f0-9-]+)/i);
  return m ? m[1] : 'global';
}

function loadBookmarks(storageKey) {
  try {
    const raw = localStorage.getItem(storageKey);
    return raw ? JSON.parse(raw) : {};
  } catch (_) {
    return {};
  }
}

function saveBookmarks(storageKey, data) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(data));
  } catch (_) {}
}

function collectTurns() {
  const userMsgs = Array.from(document.querySelectorAll('[data-testid="user-message"]'));
  return userMsgs.map((el, idx) => {
    const contentEl = el.querySelector('[data-testid="user-message-content"]') || el;
    const rawText = (contentEl.innerText || contentEl.textContent || '').trim().replace(/\s+/g, ' ');
    const text = rawText.slice(0, 120) || ('#' + (idx + 1));
    const key = idx + ':' + rawText.slice(0, 32);
    return { idx, key, text, el };
  });
}

let instance = null;

function mount(ctx) {
  const cfg = Object.assign({}, DEFAULT_CONFIG, ctx.config || {});
  const t = ctx.createTranslator(MESSAGES);
  let allBookmarks = loadBookmarks(cfg.storageKey);
  let panelOpen = false;
  let filterBookmarks = false;
  let cachedTurns = [];
  let debounceTimer = null;

  const fab = document.createElement('button');
  fab.id = 'mavity-outline-fab';
  fab.type = 'button';
  fab.title = t('fabTooltip');
  fab.innerHTML = ctx.icon('list', { size: 13 }) + '<span>' + t('fabLabel') + '</span>';
  if (!cfg.showFloatingButton) fab.style.display = 'none';

  const panel = document.createElement('div');
  panel.id = 'mavity-outline-panel';

  function getConvBookmarkSet() {
    const cid = getConvId();
    const arr = Array.isArray(allBookmarks[cid]) ? allBookmarks[cid] : [];
    return new Set(arr);
  }

  function toggleBookmark(turnKey) {
    const cid = getConvId();
    const set = getConvBookmarkSet();
    if (set.has(turnKey)) set.delete(turnKey);
    else set.add(turnKey);
    allBookmarks[cid] = Array.from(set);
    saveBookmarks(cfg.storageKey, allBookmarks);
    renderPanel();
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderPanel() {
    cachedTurns = collectTurns();
    const bmSet = getConvBookmarkSet();
    const visible = filterBookmarks
      ? cachedTurns.filter((item) => bmSet.has(item.key))
      : cachedTurns;

    const listHtml = visible.length > 0
      ? visible.map((item) => {
          const isBm = bmSet.has(item.key);
          return (
            '<div class="mavity-ol-item" data-turn-idx="' + item.idx + '">' +
              '<span class="mavity-ol-num">#' + (item.idx + 1) + '</span>' +
              '<span class="mavity-ol-text">' + escapeHtml(item.text) + '</span>' +
              '<button type="button" class="mavity-ol-bm' + (isBm ? ' mavity-bookmarked' : '') + '" data-bm-key="' + escapeHtml(item.key) + '" title="' + t('bookmarkTurn') + '">' +
                ctx.icon('bookmark', { size: 12 }) +
              '</button>' +
            '</div>'
          );
        }).join('')
      : '<div class="mavity-ol-empty">' + (filterBookmarks ? t('emptyBookmarks') : t('empty')) + '</div>';

    panel.innerHTML =
      '<div class="mavity-ol-header">' +
        '<div class="mavity-ol-title">' + ctx.icon('list', { size: 14 }) + '<span>' + t('panelTitle') + '</span></div>' +
        '<button type="button" class="mavity-ol-close" data-action="close" title="' + t('close') + '">' + ctx.icon('close', { size: 13 }) + '</button>' +
      '</div>' +
      '<div class="mavity-ol-toolbar">' +
        '<div class="mavity-ol-tabs">' +
          '<button type="button" class="mavity-ol-tab' + (!filterBookmarks ? ' mavity-active' : '') + '" data-filter="all">' + t('allTurns') + '</button>' +
          '<button type="button" class="mavity-ol-tab' + (filterBookmarks ? ' mavity-active' : '') + '" data-filter="bm">' + t('bookmarkedOnly') + '</button>' +
        '</div>' +
        '<span class="mavity-ol-count">' + t('turnCount', cachedTurns.length) + '</span>' +
      '</div>' +
      '<div class="mavity-ol-list">' + listHtml + '</div>';
  }

  function setOpen(open) {
    panelOpen = Boolean(open);
    panel.classList.toggle('mavity-panel-open', panelOpen);
    fab.classList.toggle('mavity-open', panelOpen);
    if (panelOpen) renderPanel();
  }

  fab.addEventListener('click', (ev) => {
    ev.stopPropagation();
    setOpen(!panelOpen);
  });

  panel.addEventListener('click', (ev) => {
    const bmBtn = ev.target.closest('[data-bm-key]');
    if (bmBtn) {
      ev.stopPropagation();
      toggleBookmark(bmBtn.getAttribute('data-bm-key'));
      return;
    }

    const filterBtn = ev.target.closest('[data-filter]');
    if (filterBtn) {
      filterBookmarks = filterBtn.getAttribute('data-filter') === 'bm';
      renderPanel();
      return;
    }

    const closeBtn = ev.target.closest('[data-action="close"]');
    if (closeBtn) {
      setOpen(false);
      return;
    }

    const itemEl = ev.target.closest('[data-turn-idx]');
    if (itemEl) {
      const idx = Number(itemEl.getAttribute('data-turn-idx'));
      const entry = cachedTurns[idx];
      if (entry && entry.el && document.contains(entry.el)) {
        entry.el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        entry.el.classList.remove('mavity-turn-highlight');
        void entry.el.offsetWidth;
        entry.el.classList.add('mavity-turn-highlight');
      }
    }
  });

  const observer = new MutationObserver(() => {
    if (!panelOpen) return;
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      renderPanel();
    }, 350);
  });
  observer.observe(document.body, { childList: true, subtree: true });

  document.body.appendChild(fab);
  document.body.appendChild(panel);

  window.__MAVITY_OUTLINE__ = {
    open: () => setOpen(true),
    close: () => setOpen(false),
    toggle: () => setOpen(!panelOpen),
    refresh: () => { if (panelOpen) renderPanel(); }
  };

  instance = {
    cleanup() {
      clearTimeout(debounceTimer);
      observer.disconnect();
      fab.remove();
      panel.remove();
      delete window.__MAVITY_OUTLINE__;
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
  name: 'chat-outline',
  mount,
  unmount
};
