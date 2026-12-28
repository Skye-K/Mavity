/**
 * Mavity — A modular enhancement toolkit for Antigravity
 * Copyright (c) 2026 凯风 / kaifeng (Skye-K). All Rights Reserved.
 * Licensed under Mavity Personal Non-Commercial License. See LICENSE file.
 */

'use strict';

const { MESSAGES } = require('./i18n.js');

const DEFAULT_CONFIG = {
  bridgeUrl: 'http://127.0.0.1:37821'
};

function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fuzzyScore(query, target) {
  if (!query) return 1;
  const q = query.toLowerCase().trim();
  const str = String(target || '').toLowerCase();
  if (!q) return 1;
  if (str === q) return 100;
  const idx = str.indexOf(q);
  if (idx !== -1) return 80 - Math.min(idx, 30);

  // Subsequence fuzzy match
  let qi = 0;
  let streak = 0;
  let score = 0;
  for (let i = 0; i < str.length && qi < q.length; i++) {
    if (str[i] === q[qi]) {
      qi++;
      streak++;
      score += 10 + streak * 2;
    } else {
      streak = 0;
    }
  }
  return qi === q.length ? score : 0;
}

function toAntigravityFileUri(localPath) {
  const normalized = String(localPath || '').replace(/\\/g, '/');
  const m = normalized.match(/^([a-zA-Z]):\/(.*)$/);
  if (m) {
    const drive = m[1].toLowerCase() + '%3A';
    const rest = m[2].split('/').map((seg) => encodeURIComponent(seg)).join('/');
    return 'file:///' + drive + '/' + rest;
  }
  const rest = normalized.replace(/^\/+/, '').split('/').map((seg) => encodeURIComponent(seg)).join('/');
  return 'file:///' + rest;
}

function openFileInAntigravity(localPath) {
  try {
    const uri = toAntigravityFileUri(localPath);
    const nextUrl = new URL(location.href);
    nextUrl.searchParams.set('tab', 'file__' + uri);
    window.history.pushState(window.history.state, '', nextUrl.toString());
    window.dispatchEvent(new PopStateEvent('popstate', { state: window.history.state }));
  } catch (_) {}
}

function detectActiveProjectName() {
  const crumb = document.querySelector('[data-testid="breadcrumb-segment"][aria-label^="Project:"]');
  if (crumb) {
    const name = (crumb.textContent || '').trim();
    if (name && name.toLowerCase() !== 'outside of project') return name;
  }
  const parts = String(document.title || '').split(' - ');
  if (parts.length >= 3 && parts[parts.length - 1].toLowerCase() === 'antigravity') {
    const proj = parts[parts.length - 2].trim();
    if (proj && proj.toLowerCase() !== 'outside of project') return proj;
  }
  return '';
}

function collectSidebarConversations() {
  const domMap = new Map();
  const rows = Array.from(document.querySelectorAll('[data-testid="conversation-row-sidebar"]'));
  for (const row of rows) {
    const cid = row.getAttribute('data-cascade-id') || '';
    const title = (row.innerText || row.textContent || '').trim().split('\n')[0].trim();
    if (cid) domMap.set(cid, { cid, title, el: row });
  }

  // Prefer authoritative full conversation index from Antigravity Redux store (bypasses virtual scroll!)
  const st = window.__MAVITY__ && typeof window.__MAVITY__.getHostState === 'function'
    ? window.__MAVITY__.getHostState()
    : null;
  const summaries = st && st.trajectorySummaries && st.trajectorySummaries.summaries;
  if (summaries && typeof summaries === 'object') {
    const entries = Object.entries(summaries)
      .filter(([, s]) => s && (s.summary || (s.annotations && s.annotations.title)))
      .map(([cid, s]) => {
        const title = String((s.annotations && s.annotations.title) || s.summary || '').trim();
        const modSec = Number(s.lastModifiedTime && s.lastModifiedTime.seconds) || 0;
        const dom = domMap.get(cid);
        return { cid, title, modSec, el: dom ? dom.el : null };
      })
      .sort((a, b) => b.modSec - a.modSec);
    if (entries.length > 0) return entries.slice(0, 150);
  }

  const seen = new Set();
  const list = [];
  for (const row of rows) {
    const title = (row.innerText || row.textContent || '').trim().split('\n')[0].trim();
    const cid = row.getAttribute('data-cascade-id') || '';
    if (!title || seen.has(title)) continue;
    seen.add(title);
    list.push({ cid, title, el: row });
  }
  return list.slice(0, 40);
}

let instance = null;

function mount(ctx) {
  const cfg = Object.assign({}, DEFAULT_CONFIG, ctx.config || {});
  const t = ctx.createTranslator(MESSAGES);

  let isOpen = false;
  let query = '';
  let selectedIdx = 0;
  let allItems = [];
  let filteredItems = [];
  let cachedProjectFiles = [];

  const backdrop = document.createElement('div');
  backdrop.id = 'mavity-palette-backdrop';
  backdrop.innerHTML =
    '<div id="mavity-palette-box" role="dialog" aria-modal="true">' +
      '<div class="mavity-cp-search-bar">' +
        ctx.icon('search', { size: 15 }) +
        '<input type="text" class="mavity-cp-input" id="mavity-cp-input" autocomplete="off" spellcheck="false" />' +
        '<span class="mavity-cp-kbd">Esc</span>' +
      '</div>' +
      '<div class="mavity-cp-list" id="mavity-cp-list"></div>' +
      '<div class="mavity-cp-footer">' +
        '<span>' + t('footerHint') + '</span>' +
        '<span>Mavity</span>' +
      '</div>' +
    '</div>';

  const inputEl = backdrop.querySelector('#mavity-cp-input');
  const listEl = backdrop.querySelector('#mavity-cp-list');
  inputEl.placeholder = t('placeholder');

  function buildCatalog() {
    const mavity = window.__MAVITY__;
    const items = [];

    // 1. Core Quick Commands
    const addCmd = (id, title, icon, sub, run) => {
      items.push({ id, cat: 'action', title, icon, sub: sub || '', searchText: title + ' ' + (sub || '') + ' ' + id, run });
    };

    addCmd('theme', t('cmd.theme'), 'palette', 'theme-studio', () => {
      if (!window.__MAVITY_THEME__) mavity.enable('theme-studio');
      if (window.__MAVITY_THEME__) window.__MAVITY_THEME__.open();
    });
    addCmd('files', t('cmd.files'), 'folder-open', 'project-files', () => {
      if (!window.__MAVITY_FILES__) mavity.enable('project-files');
      if (window.__MAVITY_FILES__) window.__MAVITY_FILES__.open();
    });
    addCmd('outline', t('cmd.outline'), 'list', 'chat-outline', () => {
      if (!window.__MAVITY_OUTLINE__) mavity.enable('chat-outline');
      if (window.__MAVITY_OUTLINE__) window.__MAVITY_OUTLINE__.toggle();
    });
    addCmd('export-md', t('cmd.exportMd'), 'file-text', 'markdown', () => {
      if (!window.__MAVITY_EXPORTER__) mavity.enable('chat-exporter');
      if (window.__MAVITY_EXPORTER__) window.__MAVITY_EXPORTER__.exportMarkdown();
    });
    addCmd('copy-md', t('cmd.copyMd'), 'copy', 'markdown', () => {
      if (!window.__MAVITY_EXPORTER__) mavity.enable('chat-exporter');
      if (window.__MAVITY_EXPORTER__) window.__MAVITY_EXPORTER__.copyMarkdown();
    });
    addCmd('export-png', t('cmd.exportPng'), 'image', 'png share', () => {
      if (!window.__MAVITY_EXPORTER__) mavity.enable('chat-exporter');
      if (window.__MAVITY_EXPORTER__) window.__MAVITY_EXPORTER__.exportPng();
    });
    addCmd('reading', t('cmd.reading'), 'book-open', 'font width', () => {
      if (!window.__MAVITY_READING__) mavity.enable('reading-enhancer');
      if (window.__MAVITY_READING__) window.__MAVITY_READING__.open();
    });
    addCmd('calendar', t('cmd.calendar'), 'calendar', 'apple ios', () => {
      if (!window.__MAVITY_CALENDAR__) mavity.enable('calendar-sync');
      if (window.__MAVITY_CALENDAR__) window.__MAVITY_CALENDAR__.open();
    });
    addCmd('stats', t('cmd.stats'), 'bar-chart', 'heatmap usage 统计', () => {
      if (!window.__MAVITY_STATS__) mavity.enable('usage-dashboard');
      if (window.__MAVITY_STATS__) window.__MAVITY_STATS__.open();
    });
    addCmd('capture', t('cmd.capture'), 'zap', 'Alt+N 随手记 todo', () => {
      if (!window.__MAVITY_CAPTURE__) mavity.enable('quick-capture');
      if (window.__MAVITY_CAPTURE__) window.__MAVITY_CAPTURE__.open();
    });
    addCmd('privacy', t('cmd.privacy'), 'eye-off', 'Alt+P blur 隐私 打码', () => {
      if (!window.__MAVITY_PRIVACY__) mavity.enable('privacy-blur');
      if (window.__MAVITY_PRIVACY__) window.__MAVITY_PRIVACY__.toggle();
    });
    addCmd('island-demo', t('cmd.islandDemo'), 'activity', 'dynamic island 灵动岛', () => {
      if (!window.__MAVITY_ISLAND__) mavity.enable('dynamic-island');
      if (window.__MAVITY_ISLAND__) window.__MAVITY_ISLAND__.demo();
    });
    addCmd('control', t('cmd.control'), 'sliders', 'settings', () => {
      if (!window.__MAVITY_CONTROL_CENTER__) mavity.enable('control-center');
      if (window.__MAVITY_CONTROL_CENTER__) window.__MAVITY_CONTROL_CENTER__.open();
    });
    addCmd('lang-auto', t('cmd.langAuto'), 'globe', 'i18n', () => mavity.setLocale('auto'));
    addCmd('lang-en', t('cmd.langEn'), 'globe', 'i18n', () => mavity.setLocale('en'));
    addCmd('lang-zh', t('cmd.langZh'), 'globe', 'i18n', () => mavity.setLocale('zh'));

    // 2. Active Project Files (loaded asynchronously from bridge)
    for (const f of cachedProjectFiles) {
      if (f.isDir) continue;
      items.push({
        id: 'file:' + f.path,
        cat: 'file',
        title: f.name,
        icon: /\.(png|jpe?g|webp|gif|svg)$/i.test(f.name) ? 'image' : 'file-text',
        sub: f.projectName || '',
        searchText: f.name + ' ' + (f.projectName || ''),
        run: () => openFileInAntigravity(f.path)
      });
    }

    // 3. Sidebar Conversations
    for (const conv of collectSidebarConversations()) {
      items.push({
        id: 'chat:' + conv.title,
        cat: 'chat',
        title: conv.title,
        icon: 'layers',
        sub: '',
        searchText: conv.title,
        run: () => {
          if (conv.el && document.contains(conv.el)) {
            const clickable = conv.el.querySelector('a, button') || conv.el;
            clickable.click();
            return;
          }
          if (conv.cid) {
            const link = document.querySelector('a[href*="/c/' + conv.cid + '"]');
            if (link) { link.click(); return; }
            window.history.pushState(window.history.state, '', '/c/' + conv.cid);
            window.dispatchEvent(new PopStateEvent('popstate', { state: window.history.state }));
          }
        }
      });
    }

    // 4. Theme Presets
    if (window.__MAVITY_THEME__ && typeof window.__MAVITY_THEME__.listThemes === 'function') {
      for (const th of window.__MAVITY_THEME__.listThemes()) {
        items.push({
          id: 'theme:' + th.id,
          cat: 'theme',
          title: t('themePrefix') + th.name,
          icon: 'palette',
          sub: th.id,
          searchText: th.name + ' ' + th.id + ' theme 主题',
          run: () => window.__MAVITY_THEME__.setTheme(th.id)
        });
      }
    }

    // 5. Toggle Mavity Units
    if (mavity && typeof mavity.list === 'function') {
      for (const u of mavity.list()) {
        if (u.name === 'command-palette') continue;
        items.push({
          id: 'unit:' + u.name,
          cat: 'unit',
          title: (u.active ? t('unitDisable') : t('unitEnable')) + u.name,
          icon: 'sliders',
          sub: u.active ? 'ON' : 'OFF',
          searchText: u.name + ' unit 单元 toggle',
          run: () => mavity.toggle(u.name)
        });
      }
    }

    allItems = items;
  }

  async function refreshProjectFiles() {
    const projectName = detectActiveProjectName();
    if (!projectName) {
      cachedProjectFiles = [];
      return;
    }
    try {
      const res = await fetch(cfg.bridgeUrl + '/api/files/list?project=' + encodeURIComponent(projectName));
      const data = await res.json();
      if (data.ok && Array.isArray(data.entries)) {
        cachedProjectFiles = data.entries.slice(0, 40).map((e) => Object.assign({}, e, { projectName: data.projectName }));
        if (isOpen) {
          buildCatalog();
          renderList();
        }
      }
    } catch (_) {}
  }

  function renderList() {
    const q = query.trim();
    if (!q) {
      // Show top items from each category when query is empty
      const actions = allItems.filter((i) => i.cat === 'action').slice(0, 7);
      const files = allItems.filter((i) => i.cat === 'file').slice(0, 6);
      const chats = allItems.filter((i) => i.cat === 'chat').slice(0, 5);
      filteredItems = actions.concat(files, chats);
    } else {
      filteredItems = allItems
        .map((item) => ({ item, score: fuzzyScore(q, item.searchText) }))
        .filter((x) => x.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, 24)
        .map((x) => x.item);
    }

    if (selectedIdx >= filteredItems.length) selectedIdx = Math.max(0, filteredItems.length - 1);

    if (filteredItems.length === 0) {
      listEl.innerHTML = '<div class="mavity-cp-empty">' + t('empty') + '</div>';
      return;
    }

    let html = '';
    let lastCat = null;
    filteredItems.forEach((item, idx) => {
      if (item.cat !== lastCat) {
        lastCat = item.cat;
        html += '<div class="mavity-cp-group">' + escapeHtml(t('cat.' + item.cat)) + '</div>';
      }
      const selCls = idx === selectedIdx ? ' mavity-selected' : '';
      html +=
        '<div class="mavity-cp-item' + selCls + '" data-cp-idx="' + idx + '">' +
          ctx.icon(item.icon, { size: 14 }) +
          '<span class="mavity-cp-item-title">' + escapeHtml(item.title) + '</span>' +
          (item.sub ? '<span class="mavity-cp-item-sub">' + escapeHtml(item.sub) + '</span>' : '') +
        '</div>';
    });

    listEl.innerHTML = html;
    const activeEl = listEl.querySelector('.mavity-cp-item.mavity-selected');
    if (activeEl) activeEl.scrollIntoView({ block: 'nearest' });
  }

  function executeSelected() {
    const item = filteredItems[selectedIdx];
    if (!item) return;
    close();
    try {
      item.run();
    } catch (err) {
      console.error('[Mavity][command-palette] Command error:', err);
    }
  }

  function open() {
    isOpen = true;
    query = '';
    selectedIdx = 0;
    inputEl.value = '';
    buildCatalog();
    renderList();
    backdrop.classList.add('mavity-open');
    setTimeout(() => inputEl.focus(), 10);
    refreshProjectFiles();
  }

  function close() {
    isOpen = false;
    backdrop.classList.remove('mavity-open');
  }

  function onGlobalKeyDown(ev) {
    const isModK = (ev.ctrlKey || ev.metaKey) && !ev.altKey && !ev.shiftKey && String(ev.key || '').toLowerCase() === 'k';
    if (isModK) {
      ev.preventDefault();
      ev.stopPropagation();
      if (isOpen) close();
      else open();
      return;
    }

    if (!isOpen) return;

    if (ev.key === 'Escape') {
      ev.preventDefault();
      ev.stopPropagation();
      close();
    } else if (ev.key === 'ArrowDown' || (ev.ctrlKey && ev.key === 'n')) {
      ev.preventDefault();
      if (filteredItems.length > 0) {
        selectedIdx = (selectedIdx + 1) % filteredItems.length;
        renderList();
      }
    } else if (ev.key === 'ArrowUp' || (ev.ctrlKey && ev.key === 'p')) {
      ev.preventDefault();
      if (filteredItems.length > 0) {
        selectedIdx = (selectedIdx - 1 + filteredItems.length) % filteredItems.length;
        renderList();
      }
    } else if (ev.key === 'Enter') {
      ev.preventDefault();
      executeSelected();
    }
  }

  inputEl.addEventListener('input', () => {
    query = inputEl.value;
    selectedIdx = 0;
    renderList();
  });

  listEl.addEventListener('mousemove', (ev) => {
    const row = ev.target.closest('[data-cp-idx]');
    if (!row) return;
    const idx = Number(row.getAttribute('data-cp-idx'));
    if (idx !== selectedIdx) {
      selectedIdx = idx;
      listEl.querySelectorAll('.mavity-cp-item.mavity-selected').forEach((el) => el.classList.remove('mavity-selected'));
      row.classList.add('mavity-selected');
    }
  });

  listEl.addEventListener('click', (ev) => {
    const row = ev.target.closest('[data-cp-idx]');
    if (!row) return;
    selectedIdx = Number(row.getAttribute('data-cp-idx'));
    executeSelected();
  });

  backdrop.addEventListener('click', (ev) => {
    if (ev.target === backdrop) close();
  });

  window.addEventListener('keydown', onGlobalKeyDown, true);
  document.body.appendChild(backdrop);

  window.__MAVITY_PALETTE__ = {
    open,
    close,
    toggle: () => (isOpen ? close() : open())
  };

  instance = {
    cleanup() {
      window.removeEventListener('keydown', onGlobalKeyDown, true);
      backdrop.remove();
      delete window.__MAVITY_PALETTE__;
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
  name: 'command-palette',
  mount,
  unmount
};
