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

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

let instance = null;

function mount(ctx) {
  const cfg = Object.assign({}, DEFAULT_CONFIG, ctx.config || {});
  const t = ctx.createTranslator(MESSAGES);

  let panelOpen = false;
  let statusData = {
    hasBrowserTab: false,
    activeHost: '',
    activeHosts: [],
    matchingCount: 0,
    engine: 'Windows DPAPI',
    entries: []
  };
  let statusMsg = '';

  const fab = document.createElement('button');
  fab.id = 'mavity-vault-fab';
  fab.type = 'button';
  fab.title = t('fabTooltip');
  fab.innerHTML =
    ctx.icon('key', { size: 12 }) +
    '<span>' + t('fabLabel') + '</span>' +
    '<span class="mavity-bv-dot"></span>';

  const panel = document.createElement('div');
  panel.id = 'mavity-vault-panel';

  function updateFab() {
    fab.classList.toggle('mavity-bv-visible', Boolean(statusData.hasBrowserTab));
    fab.classList.toggle('mavity-has-match', statusData.matchingCount > 0);
    fab.classList.toggle('mavity-open', panelOpen);
  }

  function renderPanel() {
    const hosts = Array.isArray(statusData.activeHosts) ? statusData.activeHosts : [];
    const matching = statusData.entries.filter((e) => e.matchesCurrent);
    const others = statusData.entries.filter((e) => !e.matchesCurrent);

    let currentHtml = '';
    if (!statusData.hasBrowserTab || !statusData.activeHost) {
      currentHtml = '<div class="mavity-bv-empty">' + t('noBrowser') + '</div>';
    } else if (matching.length === 0) {
      currentHtml = '<div class="mavity-bv-empty">' + escapeHtml(t('noMatch', statusData.activeHost)) + '</div>';
    } else {
      currentHtml = '<div class="mavity-bv-list">' + matching.map((e) =>
        '<div class="mavity-bv-item mavity-match">' +
          '<div class="mavity-bv-item-info">' +
            '<div class="mavity-bv-item-domain">' + escapeHtml(e.label || e.domain) + '</div>' +
            '<div class="mavity-bv-item-user">' + escapeHtml(e.username || e.domain) + '</div>' +
          '</div>' +
          '<div class="mavity-bv-item-actions">' +
            '<button type="button" class="mavity-bv-fill-btn" data-bv-fill="' + escapeHtml(e.id) + '">' + t('fillBtn') + '</button>' +
            '<button type="button" class="mavity-bv-pick-btn" data-bv-pick="' + escapeHtml(e.id) + '">' + t('pickBtn') + '</button>' +
          '</div>' +
        '</div>'
      ).join('') + '</div>';
    }

    const allHtml = statusData.entries.length === 0
      ? '<div class="mavity-bv-empty">' + t('emptyList') + '</div>'
      : '<div class="mavity-bv-list">' + matching.concat(others).map((e) =>
          '<div class="mavity-bv-item">' +
            '<div class="mavity-bv-item-info">' +
              '<div class="mavity-bv-item-domain">' + escapeHtml(e.label ? (e.label + ' · ' + e.domain) : e.domain) + '</div>' +
              '<div class="mavity-bv-item-user">' + escapeHtml(e.username || '••••••') + '</div>' +
            '</div>' +
            '<div class="mavity-bv-item-actions">' +
              (e.matchesCurrent
                ? '<button type="button" class="mavity-bv-fill-btn" data-bv-fill="' + escapeHtml(e.id) + '">' + t('fillBtn') + '</button>' +
                  '<button type="button" class="mavity-bv-pick-btn" data-bv-pick="' + escapeHtml(e.id) + '">' + t('pickBtn') + '</button>'
                : '') +
              '<button type="button" class="mavity-bv-del-btn" data-bv-del="' + escapeHtml(e.id) + '" title="' + t('deleteTitle') + '">' + ctx.icon('trash', { size: 13 }) + '</button>' +
            '</div>' +
          '</div>'
        ).join('') + '</div>';

    panel.innerHTML =
      '<div class="mavity-bv-header">' +
        '<div class="mavity-bv-title">' + ctx.icon('key', { size: 14 }) + '<span>' + t('title') + '</span></div>' +
        '<button type="button" class="mavity-bv-close" data-bv-act="close" title="' + t('close') + '">' + ctx.icon('close', { size: 13 }) + '</button>' +
      '</div>' +
      '<div>' +
        '<div class="mavity-bv-sec-label">' +
          '<span>' + t('currentSite') + '</span>' +
          (statusData.activeHost ? '<span class="mavity-bv-host-badge" title="' + escapeHtml(hosts.join(', ')) + '">' + escapeHtml(statusData.activeHost) + '</span>' : '') +
        '</div>' +
        currentHtml +
      '</div>' +
      '<div>' +
        '<div class="mavity-bv-sec-label"><span>' + t('addTitle') + '</span></div>' +
        '<div class="mavity-bv-form">' +
          '<input type="text" class="mavity-bv-input" id="mavity-bv-domain" placeholder="' + t('domainPh') + '" value="' + escapeHtml(statusData.activeHost || '') + '" />' +
          '<input type="text" class="mavity-bv-input" id="mavity-bv-label" placeholder="' + t('labelPh') + '" />' +
          '<input type="text" class="mavity-bv-input" id="mavity-bv-user" placeholder="' + t('userPh') + '" autocomplete="off" />' +
          '<input type="password" class="mavity-bv-input" id="mavity-bv-pass" placeholder="' + t('passPh') + '" autocomplete="new-password" />' +
          '<button type="button" class="mavity-bv-save-btn" data-bv-act="save">' + t('saveBtn') + '</button>' +
          (statusMsg ? '<div class="mavity-bv-status">' + escapeHtml(statusMsg) + '</div>' : '') +
        '</div>' +
      '</div>' +
      '<div>' +
        '<div class="mavity-bv-sec-label"><span>' + t('savedList') + ' (' + statusData.entries.length + ')</span></div>' +
        allHtml +
      '</div>' +
      '<div class="mavity-bv-footer">' +
        ctx.icon('key', { size: 12 }) +
        '<span>' + escapeHtml(t('securityHint', statusData.engine || 'Windows DPAPI')) + '</span>' +
      '</div>';
  }

  async function refreshStatus() {
    try {
      const res = await fetch(cfg.bridgeUrl + '/api/vault/status', { cache: 'no-cache' });
      if (!res.ok) return;
      const data = await res.json();
      if (data && data.ok) {
        statusData = data;
        updateFab();
        if (panelOpen) renderPanel();
      }
    } catch (_) {}
  }

  function setOpen(open) {
    panelOpen = Boolean(open);
    panel.classList.toggle('mavity-panel-open', panelOpen);
    statusMsg = '';
    updateFab();
    if (panelOpen) {
      renderPanel();
      refreshStatus();
    }
  }

  fab.addEventListener('click', (ev) => {
    ev.stopPropagation();
    setOpen(!panelOpen);
  });

  panel.addEventListener('click', async (ev) => {
    const closeBtn = ev.target.closest('[data-bv-act="close"]');
    if (closeBtn) {
      setOpen(false);
      return;
    }

    const saveBtn = ev.target.closest('[data-bv-act="save"]');
    if (saveBtn) {
      const domain = (panel.querySelector('#mavity-bv-domain') || {}).value || '';
      const label = (panel.querySelector('#mavity-bv-label') || {}).value || '';
      const username = (panel.querySelector('#mavity-bv-user') || {}).value || '';
      const password = (panel.querySelector('#mavity-bv-pass') || {}).value || '';
      if (!domain.trim() || (!username.trim() && !password)) return;
      try {
        const res = await fetch(cfg.bridgeUrl + '/api/vault/save', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ domain: domain.trim(), label: label.trim(), username: username.trim(), password })
        });
        const data = await res.json();
        if (data && data.ok) {
          statusMsg = t('savedOk');
          await refreshStatus();
        }
      } catch (_) {}
      return;
    }

    const fillBtn = ev.target.closest('[data-bv-fill]');
    if (fillBtn) {
      const id = fillBtn.getAttribute('data-bv-fill');
      try {
        const res = await fetch(cfg.bridgeUrl + '/api/vault/fill', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id })
        });
        const data = await res.json();
        if (data && data.ok) {
          const orig = fillBtn.textContent;
          fillBtn.textContent = t('filledOk');
          setTimeout(() => {
            if (fillBtn.isConnected) fillBtn.textContent = orig;
          }, 1200);
        } else {
          statusMsg = (data && data.error) || t('fillFail');
          renderPanel();
        }
      } catch (_) {}
      return;
    }

    const pickBtn = ev.target.closest('[data-bv-pick]');
    if (pickBtn) {
      const id = pickBtn.getAttribute('data-bv-pick');
      try {
        const res = await fetch(cfg.bridgeUrl + '/api/vault/pick-fill', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id, locale: ctx.locale || 'zh' })
        });
        const data = await res.json();
        if (data && data.ok) {
          setOpen(false);
        } else {
          statusMsg = (data && data.error) || t('fillFail');
          renderPanel();
        }
      } catch (_) {}
      return;
    }

    const delBtn = ev.target.closest('[data-bv-del]');
    if (delBtn) {
      const id = delBtn.getAttribute('data-bv-del');
      try {
        await fetch(cfg.bridgeUrl + '/api/vault/delete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id })
        });
        await refreshStatus();
      } catch (_) {}
    }
  });

  function onDocClick(ev) {
    if (!panelOpen) return;
    if (panel.contains(ev.target) || fab.contains(ev.target)) return;
    setOpen(false);
  }
  document.addEventListener('click', onDocClick);

  (ctx.getDock ? ctx.getDock() : document.body).appendChild(fab);
  document.body.appendChild(panel);
  refreshStatus();
  const pollTimer = setInterval(refreshStatus, 3500);

  window.__MAVITY_VAULT__ = {
    open: () => setOpen(true),
    close: () => setOpen(false),
    toggle: () => setOpen(!panelOpen),
    refresh: refreshStatus
  };

  instance = {
    cleanup() {
      clearInterval(pollTimer);
      document.removeEventListener('click', onDocClick);
      fab.remove();
      panel.remove();
      delete window.__MAVITY_VAULT__;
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
  name: 'browser-vault',
  mount,
  unmount
};
