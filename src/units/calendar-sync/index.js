/**
 * Mavity — A modular enhancement toolkit for Antigravity
 * Copyright (c) 2026 凯风 / kaifeng (Skye-K). All Rights Reserved.
 * Licensed under Mavity Personal Non-Commercial License. See LICENSE file.
 */

'use strict';

const { MESSAGES } = require('./i18n.js');
const { buildIcs, parseDueHint } = require('./ics.js');

const DEFAULT_CONFIG = {
  storageKey: 'mavity:calendar-sync:items',
  bridgeUrl: 'http://127.0.0.1:37821',
  autoSync: true
};

function loadItems(storageKey) {
  try {
    const raw = localStorage.getItem(storageKey);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) {
    return [];
  }
}

function saveItems(storageKey, items) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(items));
  } catch (_) {}
}

function defaultDueLocalValue() {
  const d = new Date(Date.now() + 3600 * 1000);
  d.setMinutes(0, 0, 0);
  const pad = (n) => String(n).padStart(2, '0');
  return (
    d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
    'T' + pad(d.getHours()) + ':' + pad(d.getMinutes())
  );
}

function formatDueDisplay(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function triggerDownload(filename, content) {
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/**
 * Scan the active Antigravity conversation for checklist items & reminder sentences.
 */
function scanActiveChatForReminders() {
  const found = [];
  const seen = new Set();
  const sourceTitle = (document.title || '').replace(/\s*-\s*Antigravity$/i, '').trim();

  function addCandidate(rawText) {
    const title = String(rawText || '').replace(/^[-*•]\s*(\[[ xX]\]\s*)?/, '').trim();
    if (!title || title.length < 3 || title.length > 160) return;
    if (seen.has(title)) return;
    seen.add(title);
    found.push({
      id: 'rem-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
      title,
      dueAt: parseDueHint(title) || new Date(Date.now() + 3600 * 1000).toISOString(),
      done: false,
      sourceTitle
    });
  }

  // 1. Task list items (checkboxes) in markdown responses
  document.querySelectorAll('[data-markdown-root] li.task-list-item, [data-markdown-root] input[type="checkbox"]').forEach((el) => {
    const li = el.closest('li');
    if (!li) return;
    const cb = li.querySelector('input[type="checkbox"]');
    if (cb && cb.checked) return;
    addCandidate(li.innerText || li.textContent);
  });

  // 2. Lines mentioning reminder / todo / deadline keywords in user messages or markdown lists
  const containers = document.querySelectorAll('[data-testid="user-message-content"], [data-markdown-root] li');
  const reminderRe = /(提醒我|待办|TODO|REMINDER|截止|DDL|记得|别忘了|日程|预约)/i;
  containers.forEach((el) => {
    const lines = String(el.innerText || el.textContent || '').split('\n');
    for (const line of lines) {
      if (reminderRe.test(line)) {
        addCandidate(line);
      }
    }
  });

  return found.slice(0, 15);
}

let instance = null;

function mount(ctx) {
  const cfg = Object.assign({}, DEFAULT_CONFIG, ctx.config || {});
  const t = ctx.createTranslator(MESSAGES);
  let items = loadItems(cfg.storageKey);
  let panelOpen = false;
  let bridgeInfo = { online: false, feedUrl: '', watchedFiles: [], markdownItems: [] };
  let statusText = '';

  const panel = document.createElement('div');
  panel.id = 'mavity-calendar-panel';

  async function checkBridge() {
    try {
      const res = await fetch(cfg.bridgeUrl + '/api/status', { method: 'GET' });
      if (res.ok) {
        const data = await res.json();
        bridgeInfo = {
          online: true,
          feedUrl: data.feedUrl || (cfg.bridgeUrl + '/mavity.ics'),
          watchedFiles: Array.isArray(data.watchedFiles) ? data.watchedFiles : [],
          markdownItems: Array.isArray(data.markdownItems) ? data.markdownItems : []
        };
      } else {
        bridgeInfo = { online: false, feedUrl: '', watchedFiles: [], markdownItems: [] };
      }
    } catch (_) {
      bridgeInfo = { online: false, feedUrl: '', watchedFiles: [], markdownItems: [] };
    }
    if (panelOpen) renderPanel();
  }

  async function syncToBridge(silent = false) {
    try {
      const res = await fetch(cfg.bridgeUrl + '/api/reminders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items })
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      bridgeInfo = {
        online: true,
        feedUrl: data.feedUrl || (cfg.bridgeUrl + '/mavity.ics'),
        watchedFiles: Array.isArray(data.watchedFiles) ? data.watchedFiles : (bridgeInfo.watchedFiles || []),
        markdownItems: Array.isArray(data.markdownItems) ? data.markdownItems : (bridgeInfo.markdownItems || [])
      };
      if (!silent) {
        statusText = t('syncedOk', (bridgeInfo.markdownItems || []).filter((i) => !i.done).length + items.length);
        renderPanel();
      }
      return true;
    } catch (_) {
      bridgeInfo = { online: false, feedUrl: '' };
      if (!silent) {
        statusText = t('bridgeOffline');
        renderPanel();
      }
      return false;
    }
  }

  function persistAndMaybeSync() {
    saveItems(cfg.storageKey, items);
    if (cfg.autoSync) {
      syncToBridge(true);
    }
  }

  function renderPanel() {
    const mdActive = (bridgeInfo.markdownItems || []).filter((i) => !i.done);
    const mdRowsHtml = mdActive.map((item) =>
      '<div class="mavity-cal-item" title="' + escapeHtml(item.notes || '') + '">' +
        '<span class="mavity-cal-link-btn" style="font-size:10px;padding:1px 4px;border-radius:4px;background:color-mix(in srgb,var(--primary,#2f75c3) 12%,transparent)">' + t('mdSyncedBadge') + '</span>' +
        '<div class="mavity-cal-item-body">' +
          '<div class="mavity-cal-item-title">' + escapeHtml(item.title) + '</div>' +
          (item.dueAt ? '<div class="mavity-cal-item-due">' + escapeHtml(formatDueDisplay(item.dueAt)) + '</div>' : '') +
        '</div>' +
      '</div>'
    ).join('');

    const manualRowsHtml = items.map((item) =>
      '<div class="mavity-cal-item' + (item.done ? ' mavity-done' : '') + '" data-item-id="' + escapeHtml(item.id) + '">' +
        '<input type="checkbox" class="mavity-cal-check" data-action="toggle-done"' + (item.done ? ' checked' : '') + ' />' +
        '<div class="mavity-cal-item-body">' +
          '<div class="mavity-cal-item-title">' + escapeHtml(item.title) + '</div>' +
          (item.dueAt ? '<div class="mavity-cal-item-due">' + escapeHtml(formatDueDisplay(item.dueAt)) + '</div>' : '') +
        '</div>' +
        '<button type="button" class="mavity-cal-del" data-action="delete" title="Delete">' + ctx.icon('trash', { size: 12 }) + '</button>' +
      '</div>'
    ).join('');

    const totalCount = mdActive.length + items.length;
    const listHtml = totalCount > 0
      ? (mdRowsHtml + manualRowsHtml)
      : '<div class="mavity-cal-empty">' + t('empty') + '</div>';

    const watchedFilesHtml = (bridgeInfo.watchedFiles || []).length > 0
      ? '<div style="font-size:10.5px;color:var(--muted-foreground);margin-bottom:5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="' + escapeHtml(bridgeInfo.watchedFiles.join('\n')) + '">' +
          escapeHtml(bridgeInfo.watchedFiles.join(', ')) +
        '</div>'
      : '';

    panel.innerHTML =
      '<div class="mavity-cal-header">' +
        '<div class="mavity-cal-title">' + ctx.icon('calendar', { size: 14 }) + '<span>' + t('panelTitle') + '</span></div>' +
        '<button type="button" class="mavity-cal-close" data-action="close" title="' + t('close') + '">' + ctx.icon('close', { size: 13 }) + '</button>' +
      '</div>' +
      '<div class="mavity-cal-add-box">' +
        '<div class="mavity-cal-row">' +
          '<input type="text" class="mavity-cal-input" id="mavity-cal-title-input" placeholder="' + t('addPlaceholder') + '" />' +
          '<button type="button" class="mavity-cal-btn mavity-cal-btn-primary" data-action="add">' + ctx.icon('plus', { size: 12 }) + '<span>' + t('addBtn') + '</span></button>' +
        '</div>' +
        '<div class="mavity-cal-row">' +
          '<input type="datetime-local" class="mavity-cal-input" id="mavity-cal-due-input" value="' + defaultDueLocalValue() + '" />' +
          '<button type="button" class="mavity-cal-btn" data-action="scan">' + ctx.icon('refresh', { size: 12 }) + '<span>' + t('scanChat') + '</span></button>' +
        '</div>' +
      '</div>' +
      '<div class="mavity-cal-section-head">' +
        '<span class="mavity-cal-label">' + t('listSection') + ' (' + totalCount + ')</span>' +
        (items.some((i) => i.done) ? '<button type="button" class="mavity-cal-link-btn" data-action="clear-done">' + t('clearDone') + '</button>' : '') +
      '</div>' +
      '<div class="mavity-cal-list">' + listHtml + '</div>' +
      '<div class="mavity-cal-sync-box">' +
        '<span class="mavity-cal-label">' + t('watchedMdSection') + '</span>' +
        watchedFilesHtml +
        '<div class="mavity-cal-row">' +
          '<input type="text" class="mavity-cal-input" id="mavity-cal-watch-input" placeholder="' + t('watchedMdPlaceholder') + '" />' +
          '<button type="button" class="mavity-cal-btn" data-action="add-watch">' + t('addWatchBtn') + '</button>' +
        '</div>' +
        '<span class="mavity-cal-label" style="margin-top:4px">' + t('exportSection') + '</span>' +
        '<div class="mavity-cal-btn-grid">' +
          '<button type="button" class="mavity-cal-btn" data-action="export-vevent">' + ctx.icon('download', { size: 12 }) + '<span>' + t('exportEvents') + '</span></button>' +
          '<button type="button" class="mavity-cal-btn" data-action="export-vtodo">' + ctx.icon('download', { size: 12 }) + '<span>' + t('exportTodos') + '</span></button>' +
        '</div>' +
        '<div class="mavity-cal-bridge-status">' +
          '<span><span class="mavity-cal-dot' + (bridgeInfo.online ? ' mavity-online' : '') + '"></span>' + (bridgeInfo.online ? t('bridgeOnline') : t('bridgeOffline')) + '</span>' +
          (bridgeInfo.online
            ? '<button type="button" class="mavity-cal-link-btn" data-action="copy-feed">' + t('copyFeed') + '</button>'
            : '') +
        '</div>' +
        '<button type="button" class="mavity-cal-btn mavity-cal-btn-primary" data-action="sync-now">' + ctx.icon('refresh', { size: 12 }) + '<span>' + t('syncNow') + '</span></button>' +
        '<div class="mavity-cal-status">' + escapeHtml(statusText) + '</div>' +
      '</div>';
  }

  function setOpen(open) {
    panelOpen = Boolean(open);
    panel.classList.toggle('mavity-panel-open', panelOpen);
    if (panelOpen) {
      statusText = '';
      renderPanel();
      checkBridge();
    }
  }

  panel.addEventListener('click', async (ev) => {
    const btn = ev.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.getAttribute('data-action');

    if (action === 'close') {
      setOpen(false);
    } else if (action === 'add') {
      const titleInput = panel.querySelector('#mavity-cal-title-input');
      const dueInput = panel.querySelector('#mavity-cal-due-input');
      const title = titleInput ? titleInput.value.trim() : '';
      if (!title) return;
      const dueAt = dueInput && dueInput.value ? new Date(dueInput.value).toISOString() : new Date(Date.now() + 3600 * 1000).toISOString();
      items.unshift({
        id: 'rem-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
        title,
        dueAt,
        done: false
      });
      persistAndMaybeSync();
      renderPanel();
    } else if (action === 'scan') {
      const scanned = scanActiveChatForReminders();
      const existingTitles = new Set(items.map((i) => i.title));
      const fresh = scanned.filter((s) => !existingTitles.has(s.title));
      if (fresh.length > 0) {
        items = fresh.concat(items);
        persistAndMaybeSync();
      }
      statusText = t('scannedAdded', fresh.length);
      renderPanel();
    } else if (action === 'delete') {
      const row = btn.closest('[data-item-id]');
      const id = row && row.getAttribute('data-item-id');
      items = items.filter((i) => i.id !== id);
      persistAndMaybeSync();
      renderPanel();
    } else if (action === 'clear-done') {
      items = items.filter((i) => !i.done);
      persistAndMaybeSync();
      renderPanel();
    } else if (action === 'export-vevent') {
      const combined = (bridgeInfo.markdownItems || []).concat(items).filter((i) => !i.done);
      const ics = buildIcs(combined, 'vevent');
      triggerDownload('mavity-calendar.ics', ics);
      statusText = t('exportedOk');
      renderPanel();
    } else if (action === 'export-vtodo') {
      const combined = (bridgeInfo.markdownItems || []).concat(items).filter((i) => !i.done);
      const ics = buildIcs(combined, 'vtodo');
      triggerDownload('mavity-reminders.ics', ics);
      statusText = t('exportedOk');
      renderPanel();
    } else if (action === 'add-watch') {
      const inp = panel.querySelector('#mavity-cal-watch-input');
      const fp = inp ? inp.value.trim() : '';
      if (!fp) return;
      try {
        const res = await fetch(cfg.bridgeUrl + '/api/reminders/watch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ filePath: fp })
        });
        const data = await res.json();
        if (data.ok) {
          bridgeInfo.watchedFiles = data.watchedFiles || [];
          bridgeInfo.markdownItems = data.markdownItems || [];
          statusText = t('syncedOk', bridgeInfo.markdownItems.filter((i) => !i.done).length);
          renderPanel();
        }
      } catch (_) {
        statusText = t('bridgeOffline');
        renderPanel();
      }
    } else if (action === 'sync-now') {
      await syncToBridge(false);
    } else if (action === 'copy-feed' && bridgeInfo.feedUrl) {
      try {
        await navigator.clipboard.writeText(bridgeInfo.feedUrl);
        statusText = t('feedCopied');
        renderPanel();
      } catch (_) {}
    }
  });

  panel.addEventListener('change', (ev) => {
    if (ev.target.getAttribute('data-action') === 'toggle-done') {
      const row = ev.target.closest('[data-item-id]');
      const id = row && row.getAttribute('data-item-id');
      const target = items.find((i) => i.id === id);
      if (target) {
        target.done = Boolean(ev.target.checked);
        persistAndMaybeSync();
        renderPanel();
      }
    }
  });

  function onDocumentClick(ev) {
    if (!panelOpen) return;
    if (panel.contains(ev.target)) return;
    if (ev.target.closest('#mavity-control-center, #mavity-status-badge')) return;
    setOpen(false);
  }
  document.addEventListener('click', onDocumentClick);

  document.body.appendChild(panel);

  // Auto-connect to the local bridge immediately on Mavity startup (no manual open required)
  checkBridge();
  const bridgeHeartbeat = setInterval(() => {
    if (!bridgeInfo.online || panelOpen) {
      checkBridge();
    }
  }, 10000);

  window.__MAVITY_CALENDAR__ = {
    open: () => setOpen(true),
    close: () => setOpen(false),
    toggle: () => setOpen(!panelOpen),
    list: () => items.slice(),
    add(title, dueAt) {
      items.unshift({
        id: 'rem-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
        title: String(title || '').trim(),
        dueAt: dueAt ? new Date(dueAt).toISOString() : new Date(Date.now() + 3600 * 1000).toISOString(),
        done: false
      });
      persistAndMaybeSync();
      if (panelOpen) renderPanel();
      return items[0];
    },
    syncNow: () => syncToBridge(false)
  };

  instance = {
    cleanup() {
      clearInterval(bridgeHeartbeat);
      document.removeEventListener('click', onDocumentClick);
      panel.remove();
      delete window.__MAVITY_CALENDAR__;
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
  name: 'calendar-sync',
  mount,
  unmount
};
