/**
 * Mavity — A modular enhancement toolkit for Antigravity
 * Copyright (c) 2026 凯风 / kaifeng (Skye-K). All Rights Reserved.
 * Licensed under Mavity Personal Non-Commercial License. See LICENSE file.
 */

'use strict';

const { MESSAGES } = require('./i18n.js');

const DEFAULT_CONFIG = {
  bridgeUrl: 'http://127.0.0.1:37821',
  showFloatingButton: true
};

const HIDDEN_PROJECT_IDS = new Set([
  'outside-of-project',
  'default-cli-project'
]);

function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function decodeFolderUri(uri) {
  if (!uri) return '';
  let s = String(uri).trim();
  try { s = decodeURIComponent(s); } catch (_) {}
  s = s.replace(/^file:\/\/\//i, '');
  if (/^[a-z]:\//i.test(s)) {
    s = s[0].toUpperCase() + s.slice(1).replace(/\//g, '\\');
  }
  return s;
}

function shortenPath(fullPath) {
  if (!fullPath) return '';
  const norm = fullPath.replace(/\\/g, '/');
  const idx = norm.toLowerCase().indexOf('/desktop/');
  if (idx !== -1) return 'Desktop/' + norm.slice(idx + '/desktop/'.length);
  const parts = norm.split('/').filter(Boolean);
  if (parts.length > 3) return '…/' + parts.slice(-3).join('/');
  return norm;
}

function getActiveProjectIdFromUrl() {
  try {
    return new URLSearchParams(location.search).get('project') || '';
  } catch (_) {
    return '';
  }
}

let instance = null;

function mount(ctx) {
  const cfg = Object.assign({}, DEFAULT_CONFIG, ctx.config || {});
  const t = ctx.createTranslator(MESSAGES);

  let panelOpen = false;
  let searchQuery = '';
  let sortMode = 'native'; // 'native' | 'name' | 'count'
  let projects = [];
  let lastSig = '';
  let reduxStore = null;
  let unsubscribeRedux = null;

  function findReduxStore() {
    if (reduxStore && typeof reduxStore.getState === 'function') return reduxStore;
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
          reduxStore = val.store;
          return reduxStore;
        }
        dep = dep.next;
      }
    }
    return null;
  }

  function readProjectsFromStore() {
    const store = findReduxStore();
    if (!store) return null;
    let st;
    try { st = store.getState(); } catch (_) { return null; }
    if (!st || !st.sidebarProjects || !Array.isArray(st.sidebarProjects.projects)) return null;

    const byProject = st.trajectorySummaries &&
      st.trajectorySummaries.indexes &&
      st.trajectorySummaries.indexes.byProject;

    const getConvCount = (pid) => {
      if (!byProject) return 0;
      const entry = byProject instanceof Map ? byProject.get(pid) : byProject[pid];
      if (!entry) return 0;
      if (Array.isArray(entry)) return entry.length;
      if (entry instanceof Set || entry instanceof Map) return entry.size;
      if (typeof entry === 'object') return Object.keys(entry).length;
      return 0;
    };

    const list = [];
    for (const p of st.sidebarProjects.projects) {
      if (!p || !p.id || !p.name) continue;
      if (HIDDEN_PROJECT_IDS.has(p.id)) continue;
      const uris = Array.isArray(p.folderUris) ? p.folderUris : [];
      // Filter internal plugin virtual projects (no local folder and slash-namespaced like swarm/swarm_board)
      if (uris.length === 0 && p.name.includes('/')) continue;
      const localPath = uris.length > 0 ? decodeFolderUri(uris[0]) : '';
      list.push({
        id: p.id,
        name: p.name,
        localPath,
        shortPath: shortenPath(localPath),
        convCount: getConvCount(p.id)
      });
    }
    return list;
  }

  function ensureStoreSubscription() {
    if (unsubscribeRedux) return;
    const store = findReduxStore();
    if (store && typeof store.subscribe === 'function') {
      unsubscribeRedux = store.subscribe(() => {
        syncProjects(false);
      });
    }
  }

  // --- Dock Capsule ---
  const fab = document.createElement('button');
  fab.id = 'mavity-projects-fab';
  fab.type = 'button';
  fab.title = t('fabTooltip');

  function updateFab() {
    if (!fab.isConnected) return;
    fab.innerHTML = ctx.icon('folder', { size: 12 }) + '<span>' + t('fabLabel', projects.length) + '</span>';
  }

  // --- Main Panel ---
  const panel = document.createElement('div');
  panel.id = 'mavity-projects-panel';
  panel.setAttribute('role', 'dialog');

  function getFilteredProjects() {
    const q = searchQuery.trim().toLowerCase();
    let list = projects.slice();
    if (q) {
      list = list.filter((p) =>
        p.name.toLowerCase().includes(q) ||
        (p.localPath && p.localPath.toLowerCase().includes(q))
      );
    }
    if (sortMode === 'name') {
      list.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN', { numeric: true }));
    } else if (sortMode === 'count') {
      list.sort((a, b) => (b.convCount - a.convCount) || a.name.localeCompare(b.name, 'zh-CN'));
    }
    return list;
  }

  function renderListOnly() {
    const listEl = panel.querySelector('.mavity-ph-list');
    const liveEl = panel.querySelector('.mavity-ph-live-text');
    if (liveEl) liveEl.textContent = t('liveSynced', projects.length);
    if (!listEl) return;

    const activePid = getActiveProjectIdFromUrl();
    const filtered = getFilteredProjects();

    if (projects.length === 0) {
      listEl.innerHTML = '<div class="mavity-ph-empty"><span>' + escapeHtml(reduxStore ? t('emptyAll') : t('waitingStore')) + '</span></div>';
      return;
    }

    if (filtered.length === 0) {
      listEl.innerHTML =
        '<div class="mavity-ph-empty">' +
          '<span>' + escapeHtml(t('emptySearch', searchQuery.trim())) + '</span>' +
          '<button type="button" class="mavity-ph-empty-cta" data-ph-action="new-project">' +
            ctx.icon('plus', { size: 13 }) + '<span>' + escapeHtml(t('emptyCreateBtn')) + '</span>' +
          '</button>' +
        '</div>';
      return;
    }

    listEl.innerHTML = filtered.map((p) => {
      const isActive = Boolean(activePid && activePid === p.id);
      return (
        '<div class="mavity-ph-item' + (isActive ? ' mavity-is-active' : '') + '" data-ph-id="' + escapeHtml(p.id) + '" data-ph-name="' + escapeHtml(p.name) + '" title="' + escapeHtml(p.localPath || p.name) + '">' +
          '<span class="mavity-ph-item-icon">' + ctx.icon('folder', { size: 14 }) + '</span>' +
          '<div class="mavity-ph-item-body">' +
            '<div class="mavity-ph-item-top">' +
              '<span class="mavity-ph-item-name">' + escapeHtml(p.name) + '</span>' +
              (isActive ? '<span class="mavity-ph-active-tag">' + escapeHtml(t('activeBadge')) + '</span>' : '') +
            '</div>' +
            '<div class="mavity-ph-item-path">' + escapeHtml(p.shortPath || t('noFolder')) + '</div>' +
          '</div>' +
          '<div class="mavity-ph-item-right">' +
            '<span class="mavity-ph-count" title="' + escapeHtml(t('chatCount', p.convCount)) + '">' + p.convCount + '</span>' +
            (p.localPath
              ? '<button type="button" class="mavity-ph-open-btn" data-ph-open="' + escapeHtml(p.localPath) + '" title="' + escapeHtml(t('openFolderTitle')) + '">' + ctx.icon('folder-open', { size: 13 }) + '</button>'
              : '') +
          '</div>' +
        '</div>'
      );
    }).join('');
  }

  function renderPanelShell() {
    const hadBackBtn = Boolean(panel.querySelector('.mavity-back-to-cc'));
    panel.innerHTML =
      '<div class="mavity-ph-header">' +
        '<div class="mavity-ph-title">' + ctx.icon('folder', { size: 15 }) + '<span>' + t('title') + '</span></div>' +
        '<div class="mavity-ph-head-actions">' +
          '<button type="button" class="mavity-ph-new-btn" data-ph-action="new-project">' + ctx.icon('plus', { size: 12 }) + '<span>' + t('newProjectBtn') + '</span></button>' +
          '<button type="button" class="mavity-ph-close" data-ph-action="close" aria-label="Close">' + ctx.icon('close', { size: 14 }) + '</button>' +
        '</div>' +
      '</div>' +
      '<div class="mavity-ph-search-wrap">' +
        '<span class="mavity-ph-search-icon">' + ctx.icon('search', { size: 13 }) + '</span>' +
        '<input type="text" class="mavity-ph-search" id="mavity-ph-search-in" value="' + escapeHtml(searchQuery) + '" placeholder="' + escapeHtml(t('searchPlaceholder')) + '" autocomplete="off" />' +
      '</div>' +
      '<div class="mavity-ph-bar">' +
        '<span class="mavity-ph-live"><span class="mavity-ph-dot"></span><span class="mavity-ph-live-text">' + t('liveSynced', projects.length) + '</span></span>' +
        '<div class="mavity-ph-sorts">' +
          '<button type="button" class="mavity-ph-sort-btn' + (sortMode === 'native' ? ' mavity-active' : '') + '" data-ph-sort="native">' + t('sortNative') + '</button>' +
          '<button type="button" class="mavity-ph-sort-btn' + (sortMode === 'count' ? ' mavity-active' : '') + '" data-ph-sort="count">' + t('sortCount') + '</button>' +
          '<button type="button" class="mavity-ph-sort-btn' + (sortMode === 'name' ? ' mavity-active' : '') + '" data-ph-sort="name">' + t('sortName') + '</button>' +
        '</div>' +
      '</div>' +
      '<div class="mavity-ph-list"></div>';

    renderListOnly();
    if (hadBackBtn && window.__MAVITY__ && typeof window.__MAVITY__.attachBackToControlCenter === 'function') {
      window.__MAVITY__.attachBackToControlCenter('projects');
    }
  }

  function syncProjects(forceRender) {
    ensureStoreSubscription();
    const next = readProjectsFromStore();
    if (!next) return;
    const sig = next.map((p) => p.id + ':' + p.name + ':' + p.convCount + ':' + p.localPath).join('|');
    if (!forceRender && sig === lastSig) return;
    lastSig = sig;
    projects = next;
    updateFab();
    if (panelOpen) renderListOnly();
  }

  function triggerNativeNewProject() {
    const btn = document.querySelector('[data-testid="sidebar-add-project-button"]');
    if (btn) {
      closePanel();
      btn.click();
    }
  }

  function jumpToProject(projectId, projectName) {
    // 1. Try clicking existing sidebar project header link for zero-reload SPA navigation
    const link = document.querySelector('a[href*="/?project=' + projectId + '"]');
    if (link) {
      link.scrollIntoView({ behavior: 'smooth', block: 'center' });
      link.click();
      closePanel();
      return;
    }
    // 2. Fallback: find project-header by exact label
    const headers = document.querySelectorAll('[data-testid="project-header"]');
    for (let i = 0; i < headers.length; i++) {
      const h = headers[i];
      const lbl = (h.getAttribute('data-project-label') || h.textContent || '').trim();
      if (lbl === projectName) {
        h.scrollIntoView({ behavior: 'smooth', block: 'center' });
        const a = h.querySelector('a') || h;
        a.click();
        closePanel();
        return;
      }
    }
  }

  function openPanel() {
    if (window.__MAVITY__ && typeof window.__MAVITY__.closeOtherPanels === 'function') {
      window.__MAVITY__.closeOtherPanels('__MAVITY_PROJECTS__');
    }
    syncProjects(true);
    panelOpen = true;
    renderPanelShell();
    panel.classList.add('mavity-open');
    fab.classList.add('mavity-open');
    setTimeout(() => {
      const inp = panel.querySelector('#mavity-ph-search-in');
      if (inp) inp.focus();
    }, 40);
  }

  function closePanel() {
    panelOpen = false;
    panel.classList.remove('mavity-open');
    fab.classList.remove('mavity-open');
  }

  function togglePanel() {
    if (panelOpen) closePanel();
    else openPanel();
  }

  const onFabClick = (ev) => {
    ev.stopPropagation();
    togglePanel();
  };

  const onPanelClick = (ev) => {
    ev.stopPropagation();
    const target = ev.target;
    if (!target || !target.closest) return;

    const openBtn = target.closest('[data-ph-open]');
    if (openBtn) {
      const dirPath = openBtn.getAttribute('data-ph-open');
      if (dirPath) {
        fetch(cfg.bridgeUrl + '/api/files/open', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ path: dirPath })
        }).catch(() => {});
      }
      return;
    }

    const sortBtn = target.closest('[data-ph-sort]');
    if (sortBtn) {
      sortMode = sortBtn.getAttribute('data-ph-sort');
      panel.querySelectorAll('.mavity-ph-sort-btn').forEach((b) => {
        b.classList.toggle('mavity-active', b.getAttribute('data-ph-sort') === sortMode);
      });
      renderListOnly();
      return;
    }

    const actBtn = target.closest('[data-ph-action]');
    if (actBtn) {
      const act = actBtn.getAttribute('data-ph-action');
      if (act === 'close') closePanel();
      else if (act === 'new-project') triggerNativeNewProject();
      return;
    }

    const row = target.closest('[data-ph-id]');
    if (row) {
      jumpToProject(row.getAttribute('data-ph-id'), row.getAttribute('data-ph-name'));
    }
  };

  const onPanelInput = (ev) => {
    if (ev.target && ev.target.id === 'mavity-ph-search-in') {
      searchQuery = ev.target.value;
      renderListOnly();
    }
  };

  const onDocClick = (ev) => {
    if (!panelOpen) return;
    if (panel.contains(ev.target) || fab.contains(ev.target)) return;
    closePanel();
  };

  fab.addEventListener('click', onFabClick);
  panel.addEventListener('click', onPanelClick);
  panel.addEventListener('input', onPanelInput);
  document.addEventListener('click', onDocClick);

  document.body.appendChild(panel);
  if (cfg.showFloatingButton !== false) {
    const dock = typeof ctx.getDock === 'function' ? ctx.getDock() : document.body;
    dock.appendChild(fab);
    updateFab();
  }

  // Initial sync + real-time Redux subscription + 3s fallback poll
  syncProjects(true);
  const pollTimer = setInterval(() => syncProjects(false), 3000);

  window.__MAVITY_PROJECTS__ = {
    open: openPanel,
    close: closePanel,
    toggle: togglePanel,
    getProjects: () => projects.slice()
  };

  instance = {
    unmount() {
      clearInterval(pollTimer);
      if (typeof unsubscribeRedux === 'function') {
        try { unsubscribeRedux(); } catch (_) {}
        unsubscribeRedux = null;
      }
      fab.removeEventListener('click', onFabClick);
      panel.removeEventListener('click', onPanelClick);
      panel.removeEventListener('input', onPanelInput);
      document.removeEventListener('click', onDocClick);
      fab.remove();
      panel.remove();
      delete window.__MAVITY_PROJECTS__;
    }
  };

  ctx.log('Projects Hub mounted (' + projects.length + ' projects synced)');
}

function unmount() {
  if (instance) {
    instance.unmount();
    instance = null;
  }
}

module.exports = { mount, unmount };
