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

const IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg', '.bmp']);
const TEXT_EXTS = new Set([
  '.md', '.txt', '.json', '.js', '.ts', '.tsx', '.jsx', '.css', '.html', '.xml', '.yml', '.yaml',
  '.py', '.java', '.go', '.rs', '.c', '.cpp', '.h', '.sh', '.ps1', '.bat', '.sql', '.csv', '.log', '.env', '.toml', '.ini'
]);

function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatSize(bytes) {
  if (!bytes) return '';
  if (bytes < 1024) return bytes + 'B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + 'K';
  return (bytes / (1024 * 1024)).toFixed(1) + 'M';
}

/**
 * Detect the active conversation's project name from Antigravity's breadcrumbs or title.
 */
function detectActiveProject() {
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

/**
 * Open a local file inside Antigravity's native right-hand editor/preview tab.
 */
function openInAntigravityNative(localPath) {
  if (!localPath) return;
  try {
    const uri = toAntigravityFileUri(localPath);
    const nextUrl = new URL(location.href);
    nextUrl.searchParams.set('tab', 'file__' + uri);
    window.history.pushState(window.history.state, '', nextUrl.toString());
    window.dispatchEvent(new PopStateEvent('popstate', { state: window.history.state }));
  } catch (_) {}
}

function detectFileUriHint() {
  // 1. Authoritative workspace URI from Antigravity Redux store (exact folder path, zero guessing!)
  const st = window.__MAVITY__ && typeof window.__MAVITY__.getHostState === 'function'
    ? window.__MAVITY__.getHostState()
    : null;
  if (st) {
    const cid = (st.conversation && st.conversation.convoState && st.conversation.convoState.cascadeId) ||
      ((location.pathname || '').match(/\/c\/([a-f0-9-]+)/i) || [])[1] || '';
    const sum = cid && st.trajectorySummaries && st.trajectorySummaries.summaries && st.trajectorySummaries.summaries[cid];
    const wsUri = sum && Array.isArray(sum.workspaces) && sum.workspaces[0] && sum.workspaces[0].workspaceFolderAbsoluteUri;
    if (wsUri) return wsUri;

    try {
      const pid = new URLSearchParams(location.search).get('project');
      if (pid && st.sidebarProjects && Array.isArray(st.sidebarProjects.projects)) {
        const proj = st.sidebarProjects.projects.find((p) => p && p.id === pid);
        if (proj && Array.isArray(proj.folderUris) && proj.folderUris[0]) {
          return proj.folderUris[0];
        }
      }
    } catch (_) {}
  }

  const el = document.querySelector('bdi.context-scope-mention [data-uri^="file:"], a[href^="file:"]');
  return el ? (el.getAttribute('data-uri') || el.getAttribute('href') || '') : '';
}

let instance = null;

function mount(ctx) {
  const cfg = Object.assign({}, DEFAULT_CONFIG, ctx.config || {});
  const t = ctx.createTranslator(MESSAGES);

  let panelOpen = false;
  let lastProject = '';
  let currentDir = '';
  let filterText = '';
  let stateData = { loading: false, offline: false, notFound: false, projectName: '', rootPath: '', currentPath: '', parentPath: null, entries: [] };
  let previewFile = null; // { entry, kind: 'image'|'text'|'binary', text, truncated }

  const fab = document.createElement('button');
  fab.id = 'mavity-files-fab';
  fab.type = 'button';
  fab.title = t('fabTooltip');
  fab.innerHTML = ctx.icon('folder-open', { size: 13 }) + '<span>' + t('fabLabel') + '</span>';
  if (!cfg.showFloatingButton) fab.style.display = 'none';

  const panel = document.createElement('div');
  panel.id = 'mavity-files-panel';

  async function loadFiles(dirOverride = '') {
    const projectName = detectActiveProject();
    lastProject = projectName;
    previewFile = null;

    if (!projectName && !dirOverride) {
      stateData = { loading: false, offline: false, notFound: false, projectName: '', entries: [] };
      renderPanel();
      return;
    }

    const hintUri = detectFileUriHint();
    const qs = new URLSearchParams();
    if (projectName) qs.set('project', projectName);
    if (dirOverride) qs.set('dir', dirOverride);
    if (hintUri) qs.set('hintUri', hintUri);

    try {
      const res = await fetch(cfg.bridgeUrl + '/api/files/list?' + qs.toString());
      const data = await res.json();
      if (!data.ok) {
        stateData = { loading: false, offline: false, notFound: true, projectName, entries: [] };
      } else {
        currentDir = data.currentPath;
        stateData = Object.assign({ loading: false, offline: false, notFound: false }, data);
      }
    } catch (_) {
      stateData = { loading: false, offline: true, notFound: false, projectName, entries: [] };
    }
    renderPanel();
  }

  async function openPreview(entry) {
    if (IMAGE_EXTS.has(entry.ext)) {
      previewFile = {
        entry,
        kind: 'image',
        url: cfg.bridgeUrl + '/api/files/read?path=' + encodeURIComponent(entry.path)
      };
      renderPanel();
      return;
    }

    if (TEXT_EXTS.has(entry.ext) || entry.size < 65536) {
      try {
        const res = await fetch(cfg.bridgeUrl + '/api/files/read?path=' + encodeURIComponent(entry.path));
        const data = await res.json();
        if (data.ok && !/\u0000/.test(data.text)) {
          previewFile = { entry, kind: 'text', text: data.text, truncated: Boolean(data.truncated) };
          renderPanel();
          return;
        }
      } catch (_) {}
    }

    previewFile = { entry, kind: 'binary' };
    renderPanel();
  }

  async function callFileAction(endpoint, targetPath) {
    try {
      await fetch(cfg.bridgeUrl + endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: targetPath })
      });
    } catch (_) {}
  }

  function renderPanel() {
    const titleText = stateData.projectName || t('panelTitle');
    const canOpenRoot = Boolean(stateData.currentPath);

    let bodyHtml = '';

    if (previewFile) {
      const pe = previewFile.entry;
      let contentHtml = '';
      if (previewFile.kind === 'image') {
        contentHtml = '<img class="mavity-pf-preview-img" src="' + escapeHtml(previewFile.url) + '" alt="' + escapeHtml(pe.name) + '" />';
      } else if (previewFile.kind === 'text') {
        contentHtml = escapeHtml(previewFile.text) + (previewFile.truncated ? '\n\n--- ' + t('truncatedHint') + ' ---' : '');
      } else {
        contentHtml = '<div class="mavity-pf-empty">' + t('binaryPreview') + '</div>';
      }

      bodyHtml =
        '<div class="mavity-pf-preview-wrap">' +
          '<div class="mavity-pf-preview-bar">' +
            '<button type="button" class="mavity-pf-btn" data-action="back-list">' + ctx.icon('arrow-left', { size: 12 }) + '<span>' + t('backToList') + '</span></button>' +
            '<div style="display:flex;gap:5px">' +
              '<button type="button" class="mavity-pf-btn" data-action="reveal-preview" title="' + t('revealInExplorer') + '">' + ctx.icon('folder-open', { size: 12 }) + '</button>' +
              '<button type="button" class="mavity-pf-btn mavity-pf-btn-primary" data-action="open-preview">' + ctx.icon('external-link', { size: 12 }) + '<span>' + t('openFile') + '</span></button>' +
            '</div>' +
          '</div>' +
          '<div class="mavity-pf-path-bar" title="' + escapeHtml(pe.path) + '">' + escapeHtml(pe.name) + '</div>' +
          '<div class="mavity-pf-preview-content">' + contentHtml + '</div>' +
        '</div>';
    } else if (stateData.offline) {
      bodyHtml = '<div class="mavity-pf-empty">' + t('bridgeOffline') + '</div>';
    } else if (!stateData.projectName) {
      bodyHtml = '<div class="mavity-pf-empty">' + t('noProject') + '</div>';
    } else if (stateData.notFound) {
      bodyHtml =
        '<div class="mavity-pf-empty">' +
          '<div>' + escapeHtml(t('folderNotFound', stateData.projectName)) + '</div>' +
          '<div class="mavity-pf-bind-box">' +
            '<input type="text" class="mavity-pf-filter" id="mavity-pf-bind-input" placeholder="' + t('bindPlaceholder') + '" />' +
            '<button type="button" class="mavity-pf-btn mavity-pf-btn-primary" data-action="bind-path">' + t('bindBtn') + '</button>' +
          '</div>' +
        '</div>';
    } else {
      const q = filterText.trim().toLowerCase();
      const filtered = q
        ? stateData.entries.filter((e) => e.name.toLowerCase().includes(q))
        : stateData.entries;

      const parentRowHtml = stateData.parentPath
        ? '<div class="mavity-pf-row" data-dir-path="' + escapeHtml(stateData.parentPath) + '">' +
            ctx.icon('arrow-left', { size: 13 }) +
            '<span class="mavity-pf-row-name">.. (' + t('backToParent') + ')</span>' +
          '</div>'
        : '';

      const rowsHtml = filtered.length > 0
        ? filtered.map((e, idx) => {
            const iconName = e.isDir ? 'folder' : (IMAGE_EXTS.has(e.ext) ? 'image' : 'file-text');
            return (
              '<div class="mavity-pf-row" data-entry-idx="' + idx + '">' +
                ctx.icon(iconName, { size: 13 }) +
                '<span class="mavity-pf-row-name" title="' + escapeHtml(e.name) + '">' + escapeHtml(e.name) + '</span>' +
                (!e.isDir ? '<span class="mavity-pf-row-meta">' + formatSize(e.size) + '</span>' : '') +
                (!e.isDir
                  ? '<button type="button" class="mavity-pf-icon-btn mavity-pf-row-reveal" data-sysopen-idx="' + idx + '" title="' + t('openFile') + '">' +
                      ctx.icon('external-link', { size: 11 }) +
                    '</button>'
                  : '') +
                '<button type="button" class="mavity-pf-icon-btn mavity-pf-row-reveal" data-reveal-idx="' + idx + '" title="' + t('revealInExplorer') + '">' +
                  ctx.icon('folder-open', { size: 11 }) +
                '</button>' +
              '</div>'
            );
          }).join('')
        : '<div class="mavity-pf-empty">' + t('emptyDir') + '</div>';

      panel._mavityEntries = filtered;

      bodyHtml =
        '<div class="mavity-pf-path-bar" title="' + escapeHtml(stateData.currentPath) + '">' + escapeHtml(stateData.currentPath) + '</div>' +
        '<input type="text" class="mavity-pf-filter" id="mavity-pf-filter" placeholder="' + t('filterPlaceholder') + '" value="' + escapeHtml(filterText) + '" />' +
        '<div class="mavity-pf-list">' + parentRowHtml + rowsHtml + '</div>';
    }

    panel.innerHTML =
      '<div class="mavity-pf-header">' +
        '<div class="mavity-pf-title">' + ctx.icon('folder-open', { size: 14 }) + '<span class="mavity-pf-title-text" title="' + escapeHtml(titleText) + '">' + escapeHtml(titleText) + '</span></div>' +
        '<div class="mavity-pf-header-actions">' +
          (canOpenRoot ? '<button type="button" class="mavity-pf-icon-btn" data-action="open-folder" title="' + t('openInExplorer') + '">' + ctx.icon('external-link', { size: 13 }) + '</button>' : '') +
          '<button type="button" class="mavity-pf-icon-btn" data-action="refresh" title="' + t('refresh') + '">' + ctx.icon('refresh', { size: 13 }) + '</button>' +
          '<button type="button" class="mavity-pf-icon-btn" data-action="close" title="' + t('close') + '">' + ctx.icon('close', { size: 13 }) + '</button>' +
        '</div>' +
      '</div>' +
      bodyHtml;
  }

  function setOpen(open) {
    panelOpen = Boolean(open);
    panel.classList.toggle('mavity-panel-open', panelOpen);
    fab.classList.toggle('mavity-open', panelOpen);
    if (panelOpen) {
      filterText = '';
      loadFiles('');
    }
  }

  fab.addEventListener('click', (ev) => {
    ev.stopPropagation();
    setOpen(!panelOpen);
  });

  panel.addEventListener('click', async (ev) => {
    const sysOpenBtn = ev.target.closest('[data-sysopen-idx]');
    if (sysOpenBtn && panel._mavityEntries) {
      ev.stopPropagation();
      const entry = panel._mavityEntries[Number(sysOpenBtn.getAttribute('data-sysopen-idx'))];
      if (entry) callFileAction('/api/files/open', entry.path);
      return;
    }

    const revealBtn = ev.target.closest('[data-reveal-idx]');
    if (revealBtn && panel._mavityEntries) {
      ev.stopPropagation();
      const entry = panel._mavityEntries[Number(revealBtn.getAttribute('data-reveal-idx'))];
      if (entry) callFileAction('/api/files/reveal', entry.path);
      return;
    }

    const dirRow = ev.target.closest('[data-dir-path]');
    if (dirRow) {
      filterText = '';
      loadFiles(dirRow.getAttribute('data-dir-path'));
      return;
    }

    const entryRow = ev.target.closest('[data-entry-idx]');
    if (entryRow && panel._mavityEntries) {
      const entry = panel._mavityEntries[Number(entryRow.getAttribute('data-entry-idx'))];
      if (!entry) return;
      if (entry.isDir) {
        filterText = '';
        loadFiles(entry.path);
      } else {
        openInAntigravityNative(entry.path);
        setOpen(false);
      }
      return;
    }

    const btn = ev.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.getAttribute('data-action');
    if (action === 'close') setOpen(false);
    else if (action === 'refresh') loadFiles(currentDir);
    else if (action === 'open-folder' && stateData.currentPath) callFileAction('/api/files/open', stateData.currentPath);
    else if (action === 'back-list') { previewFile = null; renderPanel(); }
    else if (action === 'open-preview' && previewFile) callFileAction('/api/files/open', previewFile.entry.path);
    else if (action === 'reveal-preview' && previewFile) callFileAction('/api/files/reveal', previewFile.entry.path);
    else if (action === 'bind-path') {
      const inp = panel.querySelector('#mavity-pf-bind-input');
      const dir = inp ? inp.value.trim() : '';
      if (!dir || !stateData.projectName) return;
      try {
        const res = await fetch(cfg.bridgeUrl + '/api/files/bind', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ project: stateData.projectName, dir })
        });
        if (res.ok) loadFiles('');
      } catch (_) {}
    }
  });

  panel.addEventListener('input', (ev) => {
    if (ev.target && ev.target.id === 'mavity-pf-filter') {
      filterText = ev.target.value;
      const pos = ev.target.selectionStart;
      renderPanel();
      const nextInput = panel.querySelector('#mavity-pf-filter');
      if (nextInput) {
        nextInput.focus();
        nextInput.setSelectionRange(pos, pos);
      }
    }
  });

  // Auto-refresh when switching to another conversation's project while drawer is open
  const pollTimer = setInterval(() => {
    if (!panelOpen) return;
    const proj = detectActiveProject();
    if (proj !== lastProject) {
      filterText = '';
      loadFiles('');
    }
  }, 1500);

  (ctx.getDock ? ctx.getDock() : document.body).appendChild(fab);
  document.body.appendChild(panel);

  window.__MAVITY_FILES__ = {
    open: () => setOpen(true),
    close: () => setOpen(false),
    toggle: () => setOpen(!panelOpen),
    refresh: () => loadFiles(currentDir)
  };

  instance = {
    cleanup() {
      clearInterval(pollTimer);
      fab.remove();
      panel.remove();
      delete window.__MAVITY_FILES__;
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
  name: 'project-files',
  mount,
  unmount
};
