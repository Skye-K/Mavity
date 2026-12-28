/**
 * Mavity — A modular enhancement toolkit for Antigravity
 * Copyright (c) 2026 凯风 / kaifeng (Skye-K). All Rights Reserved.
 * Licensed under Mavity Personal Non-Commercial License. See LICENSE file.
 */

'use strict';

const { MESSAGES } = require('./i18n.js');

const DEFAULT_CONFIG = {
  storageKey: 'mavity:chat-outline:bookmarks',
  bridgeUrl: 'http://127.0.0.1:37821',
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

function normalizeText(s) {
  return String(s || '').trim().replace(/\s+/g, ' ');
}

function collectDomTurns() {
  const userMsgs = Array.from(document.querySelectorAll('[data-testid="user-message"]'));
  return userMsgs.map((el, idx) => {
    const contentEl = el.querySelector('[data-testid="user-message-content"]') || el;
    const rawText = normalizeText(contentEl.innerText || contentEl.textContent || '');
    const text = rawText.slice(0, 120) || ('#' + (idx + 1));
    const matchPrefix = rawText.slice(0, 40);
    const key = idx + ':' + rawText.slice(0, 32);
    return { idx, key, text, matchPrefix, el };
  });
}

function findDomMessageForEntry(entry) {
  if (entry.el && document.contains(entry.el)) return entry.el;
  const target = normalizeText(entry.matchPrefix || entry.text || '');
  if (!target) return null;
  const probe = target.slice(0, 28);
  const userMsgs = document.querySelectorAll('[data-testid="user-message"]');
  for (let i = 0; i < userMsgs.length; i++) {
    const el = userMsgs[i];
    const contentEl = el.querySelector('[data-testid="user-message-content"]') || el;
    const txt = normalizeText(contentEl.innerText || contentEl.textContent || '');
    if (txt && (txt.startsWith(probe) || txt.includes(probe))) {
      return el;
    }
  }
  return null;
}

function findChatScrollContainer() {
  const sample = document.querySelector('[data-testid="user-message"], [data-testid="planner-response-text"]');
  let cur = sample && sample.parentElement;
  while (cur && cur !== document.body && cur !== document.documentElement) {
    const style = window.getComputedStyle(cur);
    const oy = style.overflowY;
    if ((oy === 'auto' || oy === 'scroll') && cur.scrollHeight > cur.clientHeight + 20) {
      return cur;
    }
    cur = cur.parentElement;
  }
  return null;
}

function highlightAndScroll(el) {
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  el.classList.remove('mavity-turn-highlight');
  void el.offsetWidth;
  el.classList.add('mavity-turn-highlight');
}

/**
 * Jump to a turn even if Antigravity's virtualized chat hasn't mounted it in DOM yet.
 */
function scrollToTurnEntry(entry) {
  const direct = findDomMessageForEntry(entry);
  if (direct) {
    highlightAndScroll(direct);
    return;
  }

  const scroller = findChatScrollContainer();
  if (!scroller) return;

  let attempts = 0;
  const maxAttempts = 22;
  const stepLoad = () => {
    const found = findDomMessageForEntry(entry);
    if (found) {
      highlightAndScroll(found);
      return;
    }
    if (attempts >= maxAttempts) return;
    attempts += 1;

    // Scroll upward in big chunks to trigger Antigravity's lazy-load of earlier turns
    const nextTop = Math.max(0, scroller.scrollTop - Math.max(scroller.clientHeight * 1.4, 900));
    scroller.scrollTop = nextTop;
    scroller.dispatchEvent(new Event('scroll', { bubbles: true }));

    setTimeout(stepLoad, 140);
  };
  stepLoad();
}

let instance = null;

function mount(ctx) {
  const cfg = Object.assign({}, DEFAULT_CONFIG, ctx.config || {});
  const t = ctx.createTranslator(MESSAGES);
  let allBookmarks = loadBookmarks(cfg.storageKey);
  let panelOpen = false;
  let filterBookmarks = false;
  let cachedTurns = [];
  let transcriptCache = { convId: '', turns: null, fetchedAt: 0 };
  let lastRenderSig = '';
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
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fetchFullTranscript(force) {
    const cid = getConvId();
    if (!cid || cid === 'global') return;
    const now = Date.now();
    if (!force && transcriptCache.convId === cid && Array.isArray(transcriptCache.turns) && (now - transcriptCache.fetchedAt) < 4000) {
      return;
    }
    fetch(cfg.bridgeUrl + '/api/chat/outline?convId=' + encodeURIComponent(cid), { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && data.ok && Array.isArray(data.turns) && data.turns.length > 0 && getConvId() === cid) {
          transcriptCache = { convId: cid, turns: data.turns, fetchedAt: Date.now() };
          if (panelOpen) renderPanel();
        }
      })
      .catch(() => {});
  }

  function resolveMergedTurns() {
    const cid = getConvId();
    const domTurns = collectDomTurns();
    const hasTranscript = transcriptCache.convId === cid && Array.isArray(transcriptCache.turns) && transcriptCache.turns.length > 0;

    if (!hasTranscript) return domTurns;

    // Start from full transcript turns, attach live DOM elements where mounted,
    // and append any brand-new DOM turn not yet flushed to transcript.jsonl
    const merged = transcriptCache.turns.map((tr) => ({
      idx: tr.idx,
      key: tr.key,
      text: tr.text,
      matchPrefix: tr.matchPrefix || tr.text.slice(0, 40),
      el: null
    }));

    const seenPrefixes = new Set(merged.map((m) => normalizeText(m.matchPrefix).slice(0, 28)));
    for (const dt of domTurns) {
      const probe = normalizeText(dt.matchPrefix).slice(0, 28);
      const match = merged.find((m) => normalizeText(m.matchPrefix).slice(0, 28) === probe);
      if (match) {
        match.el = dt.el;
      } else if (probe && !seenPrefixes.has(probe)) {
        seenPrefixes.add(probe);
        const idx = merged.length;
        merged.push({
          idx,
          key: idx + ':' + dt.matchPrefix.slice(0, 32),
          text: dt.text,
          matchPrefix: dt.matchPrefix,
          el: dt.el
        });
      }
    }

    return merged;
  }

  function renderPanel(force) {
    cachedTurns = resolveMergedTurns();
    const bmSet = getConvBookmarkSet();
    const visible = filterBookmarks
      ? cachedTurns.filter((item) => bmSet.has(item.key))
      : cachedTurns;

    // Skip DOM rebuild when content hasn't changed (prevents scroll snapping back to top!)
    const sig = [
      getConvId(),
      filterBookmarks ? 'bm' : 'all',
      visible.length,
      visible.length > 0 ? visible[0].key : '',
      visible.length > 0 ? visible[visible.length - 1].key : '',
      Array.from(bmSet).sort().join(',')
    ].join('|');
    if (!force && sig === lastRenderSig && panel.querySelector('.mavity-ol-list')) {
      return;
    }
    lastRenderSig = sig;

    const prevList = panel.querySelector('.mavity-ol-list');
    const prevScrollTop = prevList ? prevList.scrollTop : 0;
    const hadBackBtn = Boolean(panel.querySelector('.mavity-back-to-cc'));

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

    const nextList = panel.querySelector('.mavity-ol-list');
    if (nextList && prevScrollTop > 0) {
      nextList.scrollTop = prevScrollTop;
    }
    if (hadBackBtn && window.__MAVITY__ && typeof window.__MAVITY__.attachBackToControlCenter === 'function') {
      window.__MAVITY__.attachBackToControlCenter('outline');
    }
  }

  function setOpen(open) {
    panelOpen = Boolean(open);
    panel.classList.toggle('mavity-panel-open', panelOpen);
    fab.classList.toggle('mavity-open', panelOpen);
    if (panelOpen) {
      renderPanel(true);
      fetchFullTranscript(true);
    }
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
      if (entry) {
        scrollToTurnEntry(entry);
      }
    }
  });

  const observer = new MutationObserver((mutations) => {
    if (!panelOpen) return;
    // Ignore mutations originating from Mavity's own floating UI (dock, island, panels)
    const hasRelevant = mutations.some((m) => {
      const t = m.target;
      if (!t || !t.closest) return true;
      return !t.closest('#mavity-outline-panel, #mavity-bottom-dock, #mavity-island-dock, #mavity-quota-panel, #mavity-context-panel, #mavity-guard-panel');
    });
    if (!hasRelevant) return;
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      fetchFullTranscript(false);
      renderPanel(false);
    }, 350);
  });
  observer.observe(document.body, { childList: true, subtree: true });

  document.body.appendChild(fab);
  document.body.appendChild(panel);

  window.__MAVITY_OUTLINE__ = {
    open: () => setOpen(true),
    close: () => setOpen(false),
    toggle: () => setOpen(!panelOpen),
    refresh: () => {
      if (panelOpen) {
        fetchFullTranscript(true);
        renderPanel();
      }
    }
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
