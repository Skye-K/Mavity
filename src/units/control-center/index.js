/**
 * Mavity — A modular enhancement toolkit for Antigravity
 * Copyright (c) 2026 凯风 / kaifeng (Skye-K). All Rights Reserved.
 * Licensed under Mavity Personal Non-Commercial License. See LICENSE file.
 */

'use strict';

const { MESSAGES } = require('./i18n.js');

let instance = null;

function mount(ctx) {
  const t = ctx.createTranslator(MESSAGES);
  let panelOpen = false;

  const panel = document.createElement('div');
  panel.id = 'mavity-control-center';

  function getSavedLocaleSetting() {
    try {
      return localStorage.getItem('mavity:core:locale') || 'auto';
    } catch (_) {
      return 'auto';
    }
  }

  function renderPanel() {
    const mavity = window.__MAVITY__;
    if (!mavity) return;

    const units = mavity.list().filter((u) => u.name !== 'control-center');
    const unitRowsHtml = units.map((u) => {
      const labelKey = 'unit.' + u.name;
      const descKey = 'unit.' + u.name + '.desc';
      const displayName = t(labelKey) !== labelKey ? t(labelKey) : u.name;
      const desc = t(descKey) !== descKey ? t(descKey) : '';
      return (
        '<div class="mavity-cc-unit-row">' +
          '<div class="mavity-cc-unit-info">' +
            '<div class="mavity-cc-unit-name">' + displayName + '</div>' +
            (desc ? '<div class="mavity-cc-unit-desc">' + desc + '</div>' : '') +
          '</div>' +
          '<button type="button" class="mavity-cc-switch' + (u.active ? ' mavity-on' : '') + '" data-toggle-unit="' + u.name + '" aria-pressed="' + String(u.active) + '"></button>' +
        '</div>'
      );
    }).join('');

    const stCfg = mavity.getUnitConfig('sidebar-tree') || {};
    const fPos = stCfg.folderPosition || 'top';
    const fSort = stCfg.folderSort || 'recent';
    const iSort = stCfg.folderItemSort || 'recent';
    const diCfg = mavity.getUnitConfig('dynamic-island') || {};
    const diAutoRotate = diCfg.autoRotate !== false;
    const diAnchorMode = diCfg.anchorMode || 'auto';
    const diDesktopMode = diCfg.desktopMode || 'background';
    const locSetting = getSavedLocaleSetting();

    const opt = (val, cur, label) =>
      '<option value="' + val + '"' + (val === cur ? ' selected' : '') + '>' + label + '</option>';

    panel.innerHTML =
      '<div class="mavity-cc-header">' +
        '<div class="mavity-cc-title">' + ctx.icon('sliders', { size: 14 }) + '<span>' + t('title') + '</span></div>' +
        '<button type="button" class="mavity-cc-close" data-action="close" title="' + t('close') + '">' + ctx.icon('close', { size: 13 }) + '</button>' +
      '</div>' +
      '<div class="mavity-cc-section">' +
        '<div class="mavity-cc-label">' + t('quickActions') + '</div>' +
        '<div class="mavity-cc-quick-grid">' +
          '<button type="button" class="mavity-cc-quick-btn" data-quick="theme">' + ctx.icon('palette', { size: 15 }) + '<span>' + t('openTheme') + '</span></button>' +
          '<button type="button" class="mavity-cc-quick-btn" data-quick="outline">' + ctx.icon('list', { size: 15 }) + '<span>' + t('openOutline') + '</span></button>' +
          '<button type="button" class="mavity-cc-quick-btn" data-quick="export">' + ctx.icon('download', { size: 15 }) + '<span>' + t('openExport') + '</span></button>' +
          '<button type="button" class="mavity-cc-quick-btn" data-quick="reading">' + ctx.icon('book-open', { size: 15 }) + '<span>' + t('openReading') + '</span></button>' +
          '<button type="button" class="mavity-cc-quick-btn" data-quick="calendar">' + ctx.icon('calendar', { size: 15 }) + '<span>' + t('openCalendar') + '</span></button>' +
          '<button type="button" class="mavity-cc-quick-btn" data-quick="files">' + ctx.icon('folder-open', { size: 15 }) + '<span>' + t('openFiles') + '</span></button>' +
          '<button type="button" class="mavity-cc-quick-btn" data-quick="stats">' + ctx.icon('bar-chart', { size: 15 }) + '<span>' + t('openStats') + '</span></button>' +
        '</div>' +
      '</div>' +
      '<div class="mavity-cc-section">' +
        '<div class="mavity-cc-label">' + t('unitsSection') + '</div>' +
        '<div class="mavity-cc-unit-list">' + unitRowsHtml + '</div>' +
      '</div>' +
      '<div class="mavity-cc-section">' +
        '<div class="mavity-cc-label">' + t('sidebarSettings') + '</div>' +
        '<div class="mavity-cc-field">' +
          '<span>' + t('folderPosition') + '</span>' +
          '<select class="mavity-cc-select" data-st-cfg="folderPosition">' +
            opt('top', fPos, t('posTop')) +
            opt('bottom', fPos, t('posBottom')) +
            opt('inline', fPos, t('posInline')) +
          '</select>' +
        '</div>' +
        '<div class="mavity-cc-field">' +
          '<span>' + t('folderSort') + '</span>' +
          '<select class="mavity-cc-select" data-st-cfg="folderSort">' +
            opt('recent', fSort, t('sortRecent')) +
            opt('oldest', fSort, t('sortOldest')) +
            opt('name-asc', fSort, t('sortNameAsc')) +
            opt('name-desc', fSort, t('sortNameDesc')) +
            opt('count-desc', fSort, t('sortCountDesc')) +
          '</select>' +
        '</div>' +
        '<div class="mavity-cc-field">' +
          '<span>' + t('itemSort') + '</span>' +
          '<select class="mavity-cc-select" data-st-cfg="folderItemSort">' +
            opt('recent', iSort, t('sortRecent')) +
            opt('oldest', iSort, t('sortOldest')) +
            opt('name-asc', iSort, t('sortNameAsc')) +
            opt('name-desc', iSort, t('sortNameDesc')) +
          '</select>' +
        '</div>' +
      '</div>' +
      '<div class="mavity-cc-section">' +
        '<div class="mavity-cc-label">' + t('islandSection') + '</div>' +
        '<div class="mavity-cc-field">' +
          '<span>' + t('islandAnchor') + '</span>' +
        '</div>' +
        '<div class="mavity-cc-seg" style="margin-bottom:8px">' +
          '<button type="button" class="mavity-cc-seg-btn' + (diAnchorMode === 'auto' ? ' mavity-active' : '') + '" data-di-anchor="auto">' + t('anchorAuto') + '</button>' +
          '<button type="button" class="mavity-cc-seg-btn' + (diAnchorMode === 'chat' ? ' mavity-active' : '') + '" data-di-anchor="chat">' + t('anchorChat') + '</button>' +
          '<button type="button" class="mavity-cc-seg-btn' + (diAnchorMode === 'window' ? ' mavity-active' : '') + '" data-di-anchor="window">' + t('anchorWindow') + '</button>' +
        '</div>' +
        '<div class="mavity-cc-field">' +
          '<span>' + t('islandDesktop') + '</span>' +
        '</div>' +
        '<div class="mavity-cc-seg" style="margin-bottom:8px">' +
          '<button type="button" class="mavity-cc-seg-btn' + (diDesktopMode === 'background' ? ' mavity-active' : '') + '" data-di-desktop="background">' + t('desktopBg') + '</button>' +
          '<button type="button" class="mavity-cc-seg-btn' + (diDesktopMode === 'always' ? ' mavity-active' : '') + '" data-di-desktop="always">' + t('desktopAlways') + '</button>' +
          '<button type="button" class="mavity-cc-seg-btn' + (diDesktopMode === 'off' ? ' mavity-active' : '') + '" data-di-desktop="off">' + t('desktopOff') + '</button>' +
        '</div>' +
        '<div class="mavity-cc-field">' +
          '<span>' + t('islandAutoRotate') + '</span>' +
          '<button type="button" class="mavity-cc-switch' + (diAutoRotate ? ' mavity-on' : '') + '" data-di-rotate="' + String(diAutoRotate) + '"></button>' +
        '</div>' +
        '<div class="mavity-cc-field" style="margin-bottom:0">' +
          '<span>' + t('islandDemo') + '</span>' +
          '<button type="button" class="mavity-cc-select" data-action="island-demo">' + t('islandDemo') + '</button>' +
        '</div>' +
      '</div>' +
      '<div class="mavity-cc-section">' +
        '<div class="mavity-cc-label">' + t('languageSection') + '</div>' +
        '<div class="mavity-cc-seg">' +
          '<button type="button" class="mavity-cc-seg-btn' + (locSetting === 'auto' ? ' mavity-active' : '') + '" data-locale="auto">' + t('langAuto') + '</button>' +
          '<button type="button" class="mavity-cc-seg-btn' + (locSetting === 'en' ? ' mavity-active' : '') + '" data-locale="en">' + t('langEn') + '</button>' +
          '<button type="button" class="mavity-cc-seg-btn' + (locSetting === 'zh' ? ' mavity-active' : '') + '" data-locale="zh">' + t('langZh') + '</button>' +
        '</div>' +
      '</div>' +
      '<div class="mavity-cc-section">' +
        '<div class="mavity-cc-label">' + t('diagSection') + '</div>' +
        '<div class="mavity-cc-field" style="margin-bottom:0;gap:6px">' +
          '<button type="button" class="mavity-cc-select" style="flex:1" data-action="export-logs">' + t('diagExport') + '</button>' +
          '<button type="button" class="mavity-cc-select" style="flex:1" data-action="open-logs-dir">' + t('diagOpenDir') + '</button>' +
        '</div>' +
      '</div>' +
      '<div class="mavity-cc-footer">' +
        '<div class="mavity-cc-footer-tagline">A modular enhancement toolkit for Antigravity</div>' +
        '<div class="mavity-cc-footer-row">' +
          '<span>' + t('footerVersion', mavity.version) + '</span>' +
          '<span>© 2026 凯风 (kaifeng)</span>' +
        '</div>' +
      '</div>';
  }

  function setOpen(open) {
    panelOpen = Boolean(open);
    panel.classList.toggle('mavity-panel-open', panelOpen);
    if (panelOpen) renderPanel();
  }

  panel.addEventListener('click', (ev) => {
    const closeBtn = ev.target.closest('[data-action="close"]');
    if (closeBtn) {
      setOpen(false);
      return;
    }

    const demoBtn = ev.target.closest('[data-action="island-demo"]');
    if (demoBtn) {
      setOpen(false);
      if (!window.__MAVITY_ISLAND__) window.__MAVITY__.enable('dynamic-island');
      if (window.__MAVITY_ISLAND__) window.__MAVITY_ISLAND__.demo();
      return;
    }

    const exportLogsBtn = ev.target.closest('[data-action="export-logs"]');
    if (exportLogsBtn) {
      const bridgeUrl = 'http://127.0.0.1:37821';
      fetch(bridgeUrl + '/api/logs/recent?lines=300')
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          const browserLogs = (window.__MAVITY__ && typeof window.__MAVITY__.logs === 'function')
            ? window.__MAVITY__.logs()
            : [];
          const header = (data && data.header) || ('Mavity v' + (window.__MAVITY__ ? window.__MAVITY__.version : '') + ' Diagnostics');
          const bridgeLines = (data && Array.isArray(data.lines)) ? data.lines : [];
          const content =
            header + '\n\n--- Bridge & Host Logs ---\n' +
            (bridgeLines.join('\n') || '(none)') +
            '\n\n--- Browser Runtime Logs ---\n' +
            (browserLogs.join('\n') || '(none)') + '\n';
          const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = 'mavity-diagnostics-' + new Date().toISOString().slice(0, 10) + '.log';
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 1500);
        })
        .catch(() => {});
      return;
    }

    const openLogsBtn = ev.target.closest('[data-action="open-logs-dir"]');
    if (openLogsBtn) {
      fetch('http://127.0.0.1:37821/api/logs/open', { method: 'POST' }).catch(() => {});
      return;
    }

    const diDesktopBtn = ev.target.closest('[data-di-desktop]');
    if (diDesktopBtn) {
      window.__MAVITY__.updateUnitConfig('dynamic-island', {
        desktopMode: diDesktopBtn.getAttribute('data-di-desktop')
      });
      renderPanel();
      return;
    }

    const diAnchorBtn = ev.target.closest('[data-di-anchor]');
    if (diAnchorBtn) {
      window.__MAVITY__.updateUnitConfig('dynamic-island', {
        anchorMode: diAnchorBtn.getAttribute('data-di-anchor')
      });
      renderPanel();
      return;
    }

    const diRotateBtn = ev.target.closest('[data-di-rotate]');
    if (diRotateBtn) {
      const cur = diRotateBtn.getAttribute('data-di-rotate') === 'true';
      window.__MAVITY__.updateUnitConfig('dynamic-island', { autoRotate: !cur });
      renderPanel();
      return;
    }

    const quickBtn = ev.target.closest('[data-quick]');
    if (quickBtn) {
      const action = quickBtn.getAttribute('data-quick');
      setOpen(false);
      if (action === 'theme') {
        if (!window.__MAVITY_THEME__) window.__MAVITY__.enable('theme-studio');
        if (window.__MAVITY_THEME__) window.__MAVITY_THEME__.open();
      } else if (action === 'outline') {
        if (!window.__MAVITY_OUTLINE__) window.__MAVITY__.enable('chat-outline');
        if (window.__MAVITY_OUTLINE__) window.__MAVITY_OUTLINE__.open();
      } else if (action === 'export') {
        if (!window.__MAVITY_EXPORTER__) window.__MAVITY__.enable('chat-exporter');
        if (window.__MAVITY_EXPORTER__) window.__MAVITY_EXPORTER__.open();
      } else if (action === 'reading') {
        if (!window.__MAVITY_READING__) window.__MAVITY__.enable('reading-enhancer');
        if (window.__MAVITY_READING__) window.__MAVITY_READING__.open();
      } else if (action === 'calendar') {
        if (!window.__MAVITY_CALENDAR__) window.__MAVITY__.enable('calendar-sync');
        if (window.__MAVITY_CALENDAR__) window.__MAVITY_CALENDAR__.open();
      } else if (action === 'files') {
        if (!window.__MAVITY_FILES__) window.__MAVITY__.enable('project-files');
        if (window.__MAVITY_FILES__) window.__MAVITY_FILES__.open();
      } else if (action === 'stats') {
        if (!window.__MAVITY_STATS__) window.__MAVITY__.enable('usage-dashboard');
        if (window.__MAVITY_STATS__) window.__MAVITY_STATS__.open();
      }
      return;
    }

    const toggleUnitBtn = ev.target.closest('[data-toggle-unit]');
    if (toggleUnitBtn) {
      const unitName = toggleUnitBtn.getAttribute('data-toggle-unit');
      window.__MAVITY__.toggle(unitName);
      renderPanel();
      return;
    }

    const locBtn = ev.target.closest('[data-locale]');
    if (locBtn) {
      const nextLoc = locBtn.getAttribute('data-locale');
      window.__MAVITY__.setLocale(nextLoc);
      // After setLocale re-mounts control-center, re-open it seamlessly
      setTimeout(() => {
        if (window.__MAVITY_CONTROL_CENTER__) {
          window.__MAVITY_CONTROL_CENTER__.open();
        }
      }, 20);
    }
  });

  panel.addEventListener('change', (ev) => {
    const sel = ev.target.closest('[data-st-cfg]');
    if (!sel) return;
    const key = sel.getAttribute('data-st-cfg');
    window.__MAVITY__.updateUnitConfig('sidebar-tree', { [key]: sel.value });
  });

  function onDocumentClick(ev) {
    if (!panelOpen) return;
    if (panel.contains(ev.target)) return;
    if (ev.target.closest('#mavity-status-badge')) return;
    setOpen(false);
  }
  document.addEventListener('click', onDocumentClick);

  document.body.appendChild(panel);

  window.__MAVITY_CONTROL_CENTER__ = {
    open: () => setOpen(true),
    close: () => setOpen(false),
    toggle: () => setOpen(!panelOpen)
  };

  instance = {
    cleanup() {
      document.removeEventListener('click', onDocumentClick);
      panel.remove();
      delete window.__MAVITY_CONTROL_CENTER__;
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
  name: 'control-center',
  mount,
  unmount
};
