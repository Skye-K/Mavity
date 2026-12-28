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
  let diagExpanded = false;
  let cachedDiag = { online: false, header: '', lines: [] };
  let cachedUpd = { loading: false, ok: false, hasUpdate: false, latestVersion: '', releaseUrl: '', error: '', applying: false, doneMsg: '' };

  const BRIDGE_URL = 'http://127.0.0.1:37821';

  const panel = document.createElement('div');
  panel.id = 'mavity-control-center';

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function flashButton(btn, doneText) {
    if (!btn) return;
    const origHtml = btn.innerHTML;
    btn.classList.add('mavity-done');
    btn.innerHTML = ctx.icon('check', { size: 13 }) + '<span>' + doneText + '</span>';
    setTimeout(() => {
      if (!btn.isConnected) return;
      btn.classList.remove('mavity-done');
      btn.innerHTML = origHtml;
    }, 1500);
  }

  function buildDiagnosticsText(data) {
    const browserLogs = (window.__MAVITY__ && typeof window.__MAVITY__.logs === 'function')
      ? window.__MAVITY__.logs()
      : [];
    const header = (data && data.header) || ('Mavity v' + (window.__MAVITY__ ? window.__MAVITY__.version : '') + ' Diagnostics');
    const bridgeLines = (data && Array.isArray(data.lines)) ? data.lines : [];
    return (
      header + '\n\n--- Bridge & Host Logs ---\n' +
      (bridgeLines.join('\n') || '(none)') +
      '\n\n--- Browser Runtime Logs ---\n' +
      (browserLogs.join('\n') || '(none)') + '\n'
    );
  }

  function updateDiagUI() {
    const dot = panel.querySelector('.mavity-cc-diag-dot');
    const statusText = panel.querySelector('.mavity-cc-diag-status-text');
    const viewer = panel.querySelector('.mavity-cc-diag-viewer');
    if (!dot || !statusText || !viewer) return;

    const browserLogs = (window.__MAVITY__ && typeof window.__MAVITY__.logs === 'function')
      ? window.__MAVITY__.logs()
      : [];
    const allLines = cachedDiag.lines.concat(browserLogs);
    // Only count errors from the current active session (since the latest successful injection)
    let sessionStart = 0;
    for (let i = cachedDiag.lines.length - 1; i >= 0; i--) {
      if (cachedDiag.lines[i].includes('Injected runtime')) {
        sessionStart = i;
        break;
      }
    }
    const activeSessionLines = cachedDiag.lines.slice(sessionStart).concat(browserLogs);
    const errCount = activeSessionLines.filter((l) => /\[ERROR\]/i.test(l)).length;

    dot.classList.remove('mavity-ok', 'mavity-warn');
    if (!cachedDiag.online) {
      statusText.textContent = t('diagOffline', browserLogs.length);
    } else if (errCount > 0) {
      dot.classList.add('mavity-warn');
      statusText.textContent = t('diagWithErrors', allLines.length, errCount);
    } else {
      dot.classList.add('mavity-ok');
      statusText.textContent = t('diagHealthy', allLines.length);
    }

    if (allLines.length === 0) {
      viewer.innerHTML = '<div class="mavity-cc-diag-empty">' + t('diagEmpty') + '</div>';
    } else {
      const recent = allLines.slice(-30);
      viewer.innerHTML = recent.map((line) => {
        let cls = 'mavity-cc-diag-line';
        if (/\[ERROR\]/i.test(line)) cls += ' mavity-lvl-error';
        else if (/\[WARN\]/i.test(line)) cls += ' mavity-lvl-warn';
        return '<div class="' + cls + '">' + escapeHtml(line) + '</div>';
      }).join('');
      if (diagExpanded) viewer.scrollTop = viewer.scrollHeight;
    }
  }

  function updateUpdUI() {
    const dot = panel.querySelector('.mavity-cc-upd-dot');
    const text = panel.querySelector('.mavity-cc-upd-text');
    const actions = panel.querySelector('.mavity-cc-upd-actions');
    if (!dot || !text || !actions) return;

    const curVer = (window.__MAVITY__ && window.__MAVITY__.version) || '';
    dot.classList.remove('mavity-ok', 'mavity-warn');

    if (cachedUpd.applying) {
      dot.classList.add('mavity-warn');
      text.textContent = t('updApplying');
    } else if (cachedUpd.doneMsg) {
      dot.classList.add('mavity-ok');
      text.textContent = cachedUpd.doneMsg;
    } else if (cachedUpd.loading) {
      text.textContent = t('updChecking');
    } else if (!cachedUpd.ok) {
      text.textContent = cachedUpd.error || t('updOffline');
    } else if (cachedUpd.hasUpdate) {
      dot.classList.add('mavity-warn');
      text.textContent = t('updAvailable', cachedUpd.latestVersion);
    } else {
      dot.classList.add('mavity-ok');
      text.textContent = t('updLatest', cachedUpd.currentVersion || curVer);
    }

    let btnsHtml = '';
    if (cachedUpd.hasUpdate && !cachedUpd.doneMsg) {
      btnsHtml +=
        '<button type="button" class="mavity-cc-diag-btn mavity-cc-upd-primary" data-action="apply-update"' + (cachedUpd.applying ? ' disabled' : '') + '>' +
          ctx.icon('download', { size: 13 }) + '<span>' + (cachedUpd.applying ? t('updApplying') : t('updApplyBtn')) + '</span>' +
        '</button>';
      if (cachedUpd.releaseUrl) {
        btnsHtml +=
          '<a class="mavity-cc-diag-btn mavity-cc-upd-link" href="' + escapeHtml(cachedUpd.releaseUrl) + '" target="_blank" rel="noopener noreferrer">' +
            ctx.icon('external-link', { size: 12 }) + '<span>' + t('updNotesBtn') + '</span>' +
          '</a>';
      }
    } else {
      btnsHtml =
        '<button type="button" class="mavity-cc-diag-btn" data-action="check-update"' + (cachedUpd.loading ? ' disabled' : '') + '>' +
          ctx.icon('refresh', { size: 12 }) + '<span>' + t('updCheckBtn') + '</span>' +
        '</button>';
    }
    actions.innerHTML = btnsHtml;
  }

  function refreshUpdateStatus(force) {
    if (!window.__MAVITY__ || !window.__MAVITY__.config || window.__MAVITY__.config.autoUpdate === false) return;
    cachedUpd.loading = true;
    cachedUpd.error = '';
    if (panelOpen) updateUpdUI();
    fetch(BRIDGE_URL + '/api/update/check' + (force ? '?force=1' : ''), { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        cachedUpd.loading = false;
        if (data && data.ok && !data.disabled) {
          cachedUpd.ok = true;
          cachedUpd.currentVersion = data.currentVersion || '';
          cachedUpd.latestVersion = data.latestVersion || '';
          cachedUpd.hasUpdate = Boolean(data.hasUpdate);
          cachedUpd.releaseUrl = data.releaseUrl || '';
          cachedUpd.error = '';
        } else {
          cachedUpd.ok = false;
          cachedUpd.error = (data && data.error) || '';
        }
        if (panelOpen) updateUpdUI();
      })
      .catch(() => {
        cachedUpd.loading = false;
        cachedUpd.ok = false;
        if (panelOpen) updateUpdUI();
      });
  }

  function refreshDiagnostics() {
    fetch(BRIDGE_URL + '/api/logs/recent?lines=120')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && data.ok) {
          cachedDiag = {
            online: true,
            header: data.header || '',
            lines: Array.isArray(data.lines) ? data.lines : []
          };
        } else {
          cachedDiag = { online: false, header: '', lines: [] };
        }
        if (panelOpen) updateDiagUI();
      })
      .catch(() => {
        cachedDiag = { online: false, header: '', lines: [] };
        if (panelOpen) updateDiagUI();
      });
  }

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

    const units = mavity.list().filter((u) => u.name !== 'control-center' && u.name !== 'sponsor');
    const sponsorCfg = mavity.getUnitConfig('sponsor') || {};
    const sponsorVisible = sponsorCfg.enabled !== false && Boolean(window.__MAVITY_SPONSOR__);
    const vaultVisible = Boolean(window.__MAVITY_VAULT__);
    const autoUpdateVisible = Boolean(mavity.config && mavity.config.autoUpdate !== false);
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

    const renderDropdown = (cfgKey, curVal, items) => {
      const active = items.find((it) => it.val === curVal) || items[0];
      const menuHtml = items.map((it) =>
        '<button type="button" class="mavity-cc-dd-item' + (it.val === curVal ? ' mavity-selected' : '') + '" data-cc-dd-key="' + cfgKey + '" data-cc-dd-val="' + it.val + '">' +
          '<span>' + it.label + '</span>' +
          (it.val === curVal ? ctx.icon('check', { size: 12 }) : '') +
        '</button>'
      ).join('');
      return (
        '<div class="mavity-cc-dd" data-cc-dd="' + cfgKey + '">' +
          '<button type="button" class="mavity-cc-dd-trigger" data-cc-dd-trigger="' + cfgKey + '">' +
            '<span>' + active.label + '</span>' +
            '<span class="mavity-cc-dd-arrow">' + ctx.icon('chevron-down', { size: 12 }) + '</span>' +
          '</button>' +
          '<div class="mavity-cc-dd-menu">' + menuHtml + '</div>' +
        '</div>'
      );
    };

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
          '<button type="button" class="mavity-cc-quick-btn" data-quick="quota">' + ctx.icon('gauge', { size: 15 }) + '<span>' + t('openQuota') + '</span></button>' +
          '<button type="button" class="mavity-cc-quick-btn" data-quick="context">' + ctx.icon('shield', { size: 15 }) + '<span>' + t('openContext') + '</span></button>' +
          '<button type="button" class="mavity-cc-quick-btn" data-quick="guard">' + ctx.icon('shield-check', { size: 15 }) + '<span>' + t('openGuard') + '</span></button>' +
          '<button type="button" class="mavity-cc-quick-btn" data-quick="projects">' + ctx.icon('folder', { size: 15 }) + '<span>' + t('openProjects') + '</span></button>' +
          (vaultVisible
            ? '<button type="button" class="mavity-cc-quick-btn" data-quick="vault">' + ctx.icon('key', { size: 15 }) + '<span>' + t('openVault') + '</span></button>'
            : '') +
          (sponsorVisible
            ? '<button type="button" class="mavity-cc-quick-btn" data-quick="sponsor"><span style="color:#ef4444;display:inline-flex">' + ctx.icon('heart', { size: 15 }) + '</span><span>' + t('openSponsor') + '</span></button>'
            : '') +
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
          renderDropdown('folderPosition', fPos, [
            { val: 'top', label: t('posTop') },
            { val: 'bottom', label: t('posBottom') },
            { val: 'inline', label: t('posInline') }
          ]) +
        '</div>' +
        '<div class="mavity-cc-field">' +
          '<span>' + t('folderSort') + '</span>' +
          renderDropdown('folderSort', fSort, [
            { val: 'recent', label: t('sortRecent') },
            { val: 'oldest', label: t('sortOldest') },
            { val: 'name-asc', label: t('sortNameAsc') },
            { val: 'name-desc', label: t('sortNameDesc') },
            { val: 'count-desc', label: t('sortCountDesc') }
          ]) +
        '</div>' +
        '<div class="mavity-cc-field">' +
          '<span>' + t('itemSort') + '</span>' +
          renderDropdown('folderItemSort', iSort, [
            { val: 'recent', label: t('sortRecent') },
            { val: 'oldest', label: t('sortOldest') },
            { val: 'name-asc', label: t('sortNameAsc') },
            { val: 'name-desc', label: t('sortNameDesc') }
          ]) +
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
      (autoUpdateVisible
        ? '<div class="mavity-cc-section">' +
            '<div class="mavity-cc-label">' + t('updSection') + '</div>' +
            '<div class="mavity-cc-diag-card">' +
              '<div class="mavity-cc-diag-header">' +
                '<div class="mavity-cc-diag-status">' +
                  '<span class="mavity-cc-diag-dot mavity-cc-upd-dot"></span>' +
                  '<span class="mavity-cc-diag-status-text mavity-cc-upd-text">' + t('updChecking') + '</span>' +
                '</div>' +
              '</div>' +
              '<div class="mavity-cc-upd-actions"></div>' +
            '</div>' +
          '</div>'
        : '') +
      '<div class="mavity-cc-section">' +
        '<div class="mavity-cc-label">' + t('diagSection') + '</div>' +
        '<div class="mavity-cc-diag-card">' +
          '<div class="mavity-cc-diag-header">' +
            '<div class="mavity-cc-diag-status">' +
              '<span class="mavity-cc-diag-dot"></span>' +
              '<span class="mavity-cc-diag-status-text">' + t('diagLoading') + '</span>' +
            '</div>' +
            '<button type="button" class="mavity-cc-diag-toggle' + (diagExpanded ? ' mavity-open' : '') + '" data-action="toggle-logs-preview">' +
              ctx.icon('terminal', { size: 12 }) +
              '<span>' + (diagExpanded ? t('diagHide') : t('diagPreview')) + '</span>' +
            '</button>' +
          '</div>' +
          '<div class="mavity-cc-diag-viewer' + (diagExpanded ? ' mavity-open' : '') + '"></div>' +
          '<div class="mavity-cc-diag-actions">' +
            '<button type="button" class="mavity-cc-diag-btn" data-action="export-logs">' + ctx.icon('download', { size: 13 }) + '<span>' + t('diagExport') + '</span></button>' +
            '<button type="button" class="mavity-cc-diag-btn" data-action="copy-logs">' + ctx.icon('copy', { size: 13 }) + '<span>' + t('diagCopy') + '</span></button>' +
            '<button type="button" class="mavity-cc-diag-btn" data-action="open-logs-dir">' + ctx.icon('folder-open', { size: 13 }) + '<span>' + t('diagOpenDir') + '</span></button>' +
          '</div>' +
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
    if (panelOpen) {
      renderPanel();
      updateDiagUI();
      updateUpdUI();
      refreshDiagnostics();
      refreshUpdateStatus(false);
    }
  }

  panel.addEventListener('click', (ev) => {
    const ddItem = ev.target.closest('[data-cc-dd-key]');
    if (ddItem) {
      const key = ddItem.getAttribute('data-cc-dd-key');
      const val = ddItem.getAttribute('data-cc-dd-val');
      window.__MAVITY__.updateUnitConfig('sidebar-tree', { [key]: val });
      renderPanel();
      updateDiagUI();
      return;
    }

    const ddTrigger = ev.target.closest('[data-cc-dd-trigger]');
    if (ddTrigger) {
      const wrap = ddTrigger.closest('.mavity-cc-dd');
      const wasOpen = wrap && wrap.classList.contains('mavity-dd-open');
      panel.querySelectorAll('.mavity-cc-dd.mavity-dd-open').forEach((el) => el.classList.remove('mavity-dd-open'));
      if (wrap && !wasOpen) wrap.classList.add('mavity-dd-open');
      return;
    }

    if (!ev.target.closest('.mavity-cc-dd')) {
      panel.querySelectorAll('.mavity-cc-dd.mavity-dd-open').forEach((el) => el.classList.remove('mavity-dd-open'));
    }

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

    const checkUpdBtn = ev.target.closest('[data-action="check-update"]');
    if (checkUpdBtn) {
      refreshUpdateStatus(true);
      return;
    }

    const applyUpdBtn = ev.target.closest('[data-action="apply-update"]');
    if (applyUpdBtn) {
      if (cachedUpd.applying) return;
      cachedUpd.applying = true;
      cachedUpd.error = '';
      updateUpdUI();
      fetch(BRIDGE_URL + '/api/update/apply', { method: 'POST' })
        .then((r) => r.json())
        .then((data) => {
          cachedUpd.applying = false;
          if (data && data.ok) {
            cachedUpd.hasUpdate = false;
            cachedUpd.doneMsg = t('updDone', data.afterVersion || cachedUpd.latestVersion);
          } else {
            cachedUpd.ok = false;
            cachedUpd.error = (data && data.error) || 'Update failed';
          }
          if (panelOpen) updateUpdUI();
        })
        .catch(() => {
          cachedUpd.applying = false;
          cachedUpd.ok = false;
          if (panelOpen) updateUpdUI();
        });
      return;
    }

    const togglePreviewBtn = ev.target.closest('[data-action="toggle-logs-preview"]');
    if (togglePreviewBtn) {
      diagExpanded = !diagExpanded;
      togglePreviewBtn.classList.toggle('mavity-open', diagExpanded);
      const labelSpan = togglePreviewBtn.querySelector('span');
      if (labelSpan) labelSpan.textContent = diagExpanded ? t('diagHide') : t('diagPreview');
      const viewer = panel.querySelector('.mavity-cc-diag-viewer');
      if (viewer) {
        viewer.classList.toggle('mavity-open', diagExpanded);
        if (diagExpanded) viewer.scrollTop = viewer.scrollHeight;
      }
      if (diagExpanded) refreshDiagnostics();
      return;
    }

    const exportLogsBtn = ev.target.closest('[data-action="export-logs"]');
    if (exportLogsBtn) {
      fetch(BRIDGE_URL + '/api/logs/recent?lines=300')
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null)
        .then((data) => {
          const content = buildDiagnosticsText(data || cachedDiag);
          const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = 'mavity-diagnostics-' + new Date().toISOString().slice(0, 10) + '.log';
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 1500);
          flashButton(exportLogsBtn, t('diagExported'));
        });
      return;
    }

    const copyLogsBtn = ev.target.closest('[data-action="copy-logs"]');
    if (copyLogsBtn) {
      fetch(BRIDGE_URL + '/api/logs/recent?lines=200')
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null)
        .then((data) => {
          const content = buildDiagnosticsText(data || cachedDiag);
          if (navigator.clipboard && navigator.clipboard.writeText) {
            return navigator.clipboard.writeText(content).then(() => flashButton(copyLogsBtn, t('diagCopied')));
          }
          const ta = document.createElement('textarea');
          ta.value = content;
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          try { document.execCommand('copy'); } catch (_) {}
          ta.remove();
          flashButton(copyLogsBtn, t('diagCopied'));
        });
      return;
    }

    const openLogsBtn = ev.target.closest('[data-action="open-logs-dir"]');
    if (openLogsBtn) {
      fetch(BRIDGE_URL + '/api/logs/open', { method: 'POST' })
        .then(() => flashButton(openLogsBtn, t('diagOpened')))
        .catch(() => {});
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
      ev.stopPropagation();
      const action = quickBtn.getAttribute('data-quick');
      if (window.__MAVITY__ && typeof window.__MAVITY__.closeOtherPanels === 'function') {
        window.__MAVITY__.closeOtherPanels('');
      }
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
      } else if (action === 'quota') {
        if (!window.__MAVITY_QUOTA__) window.__MAVITY__.enable('quota-monitor');
        if (window.__MAVITY_QUOTA__) window.__MAVITY_QUOTA__.open();
      } else if (action === 'context') {
        if (!window.__MAVITY_CONTEXT__) window.__MAVITY__.enable('context-guard');
        if (window.__MAVITY_CONTEXT__) window.__MAVITY_CONTEXT__.open();
      } else if (action === 'guard') {
        if (!window.__MAVITY_GUARD__) window.__MAVITY__.enable('auto-guard');
        if (window.__MAVITY_GUARD__) window.__MAVITY_GUARD__.open();
      } else if (action === 'projects') {
        if (!window.__MAVITY_PROJECTS__) window.__MAVITY__.enable('projects-hub');
        if (window.__MAVITY_PROJECTS__) window.__MAVITY_PROJECTS__.open();
      } else if (action === 'vault') {
        if (!window.__MAVITY_VAULT__) window.__MAVITY__.enable('browser-vault');
        if (window.__MAVITY_VAULT__) window.__MAVITY_VAULT__.open();
      } else if (action === 'sponsor') {
        if (window.__MAVITY_SPONSOR__) window.__MAVITY_SPONSOR__.open();
      }
      if (window.__MAVITY__ && typeof window.__MAVITY__.attachBackToControlCenter === 'function') {
        window.__MAVITY__.attachBackToControlCenter(action);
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
