/**
 * Mavity — A modular enhancement toolkit for Antigravity
 * Copyright (c) 2026 凯风 / kaifeng (Skye-K). All Rights Reserved.
 * Licensed under Mavity Personal Non-Commercial License. See LICENSE file.
 */

'use strict';

const { MESSAGES } = require('./i18n.js');

const DEFAULT_CONFIG = {
  enabled: true,
  kofiUrl: '',
  afdianUrl: '',
  wechatQr: '',
  supportersUrl: '',
  supportersFallbackUrl: '',
  supporters: [],
  pageSize: 8,
  storageKey: 'mavity:sponsor:cache'
};

const AVATAR_PALETTE = [
  '#4f7df3',
  '#10b981',
  '#f97316',
  '#a855f7',
  '#06b6d4',
  '#ec4899',
  '#eab308',
  '#ef4444'
];

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function hashColor(name) {
  const s = String(name || 'M');
  let h = 0;
  for (let i = 0; i < s.length; i++) {
    h = ((h << 5) - h + s.charCodeAt(i)) | 0;
  }
  return AVATAR_PALETTE[Math.abs(h) % AVATAR_PALETTE.length];
}

function formatDateShort(dateStr) {
  const s = String(dateStr || '').trim();
  const m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (m) {
    return m[1].slice(2) + '/' + m[2].padStart(2, '0') + '/' + m[3].padStart(2, '0');
  }
  return s || '--/--/--';
}

function parseDateMs(dateStr) {
  const s = String(dateStr || '').trim();
  if (/^\d{2}\/\d{2}\/\d{2}$/.test(s)) {
    const parts = s.split('/');
    return new Date('20' + parts[0] + '-' + parts[1] + '-' + parts[2]).getTime() || 0;
  }
  return Date.parse(s.replace(/\//g, '-')) || 0;
}

function loadCachedSupporters(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : null;
  } catch (_) {
    return null;
  }
}

function saveCachedSupporters(key, list) {
  try {
    localStorage.setItem(key, JSON.stringify(list));
  } catch (_) {}
}

let instance = null;

function mount(ctx) {
  const cfg = Object.assign({}, DEFAULT_CONFIG, ctx.config || {});
  const t = ctx.createTranslator(MESSAGES);

  let isOpen = false;
  let isLoading = false;
  let sortMode = 'default'; // 'default' | 'amount' | 'recent'
  let amountFilter = 'all'; // 'all' | '50' | '100'
  let timeFilter = 'all';   // 'all' | '30d' | '90d'
  let currentPage = 1;
  const pageSize = Math.max(1, Number(cfg.pageSize) || 8);
  let supporters = Array.isArray(cfg.supporters) && cfg.supporters.length > 0
    ? cfg.supporters.slice()
    : (loadCachedSupporters(cfg.storageKey) || []);

  const backdrop = document.createElement('div');
  backdrop.id = 'mavity-sponsor-backdrop';

  const modal = document.createElement('div');
  modal.id = 'mavity-sponsor-modal';
  backdrop.appendChild(modal);

  const lightbox = document.createElement('div');
  lightbox.className = 'mavity-sp-qr-lightbox';
  lightbox.innerHTML = '<div class="mavity-sp-qr-lightbox-card"><img alt="WeChat QR" /></div>';

  function getFilteredSupporters() {
    const now = Date.now();
    let list = supporters.filter((item) => {
      const amt = Number(item.amount) || 0;
      if (amountFilter === '50' && amt < 50) return false;
      if (amountFilter === '100' && amt < 100) return false;
      if (timeFilter !== 'all') {
        const ms = parseDateMs(item.date);
        const days = timeFilter === '30d' ? 30 : 90;
        if (!ms || (now - ms) > days * 86400 * 1000) return false;
      }
      return true;
    });

    if (sortMode === 'amount') {
      list = list.slice().sort((a, b) => (Number(b.amount) || 0) - (Number(a.amount) || 0));
    } else if (sortMode === 'recent') {
      list = list.slice().sort((a, b) => parseDateMs(b.date) - parseDateMs(a.date));
    }
    return list;
  }

  function render() {
    const filtered = getFilteredSupporters();
    const sortLabel = sortMode === 'amount' ? t('sortAmount') : (sortMode === 'recent' ? t('sortRecent') : t('sortDefault'));
    const amountLabel = amountFilter === '100' ? t('amount100') : (amountFilter === '50' ? t('amount50') : t('amountAll'));
    const timeLabel = timeFilter === '30d' ? t('time30d') : (timeFilter === '90d' ? t('time90d') : t('timeAll'));

    const hasKofi = Boolean(cfg.kofiUrl && String(cfg.kofiUrl).trim());
    const hasAfdian = Boolean(cfg.afdianUrl && String(cfg.afdianUrl).trim());
    const coffeeHref = hasKofi ? cfg.kofiUrl : (hasAfdian ? cfg.afdianUrl : '');

    const hasQr = Boolean(cfg.wechatQr && String(cfg.wechatQr).trim());

    let listHtml = '';
    if (isLoading && supporters.length === 0) {
      listHtml = '<div class="mavity-sp-empty"><div class="mavity-sp-empty-desc">' + t('loading') + '</div></div>';
    } else if (supporters.length === 0) {
      listHtml =
        '<div class="mavity-sp-empty">' +
          '<div class="mavity-sp-empty-title">' + t('emptyTitle') + '</div>' +
          '<div class="mavity-sp-empty-desc">' + t('emptyDesc') + '</div>' +
        '</div>';
    } else if (filtered.length === 0) {
      listHtml = '<div class="mavity-sp-empty"><div class="mavity-sp-empty-desc">' + t('noMatch') + '</div></div>';
    } else {
      const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
      if (currentPage > totalPages) currentPage = totalPages;
      if (currentPage < 1) currentPage = 1;
      const startIdx = (currentPage - 1) * pageSize;
      const pageItems = filtered.slice(startIdx, startIdx + pageSize);

      const rowsHtml = pageItems.map((item) => {
        const name = String(item.name || 'Anonymous').trim();
        const initial = name.slice(0, 1).toUpperCase();
        const bg = hashColor(name);
        const amt = Number(item.amount);
        const currency = item.currency || '¥';
        const amtStr = Number.isFinite(amt) ? amt.toFixed(2) + ' ' + currency : '';
        return (
          '<div class="mavity-sp-row">' +
            '<span class="mavity-sp-date">' + escapeHtml(formatDateShort(item.date)) + '</span>' +
            '<span class="mavity-sp-avatar" style="background:' + bg + '">' + escapeHtml(initial) + '</span>' +
            '<span class="mavity-sp-name" title="' + escapeHtml(name) + '">' + escapeHtml(name) + '</span>' +
            '<span class="mavity-sp-msg" title="' + escapeHtml(item.message || '') + '">' + escapeHtml(item.message || '') + '</span>' +
            (amtStr ? '<span class="mavity-sp-amount">' + escapeHtml(amtStr) + '</span>' : '') +
          '</div>'
        );
      }).join('');

      let pagerHtml = '';
      if (totalPages > 1) {
        let numBtns = '';
        for (let p = 1; p <= totalPages; p++) {
          numBtns += '<button type="button" class="mavity-sp-page-btn' + (p === currentPage ? ' mavity-active' : '') + '" data-sp-page="' + p + '">' + p + '</button>';
        }
        pagerHtml =
          '<div class="mavity-sp-pager">' +
            '<span>' + t('pageInfo', filtered.length, currentPage, totalPages) + '</span>' +
            '<div class="mavity-sp-pager-btns">' +
              '<button type="button" class="mavity-sp-page-btn" data-sp-page="' + (currentPage - 1) + '"' + (currentPage <= 1 ? ' disabled' : '') + '>' + t('prevPage') + '</button>' +
              numBtns +
              '<button type="button" class="mavity-sp-page-btn" data-sp-page="' + (currentPage + 1) + '"' + (currentPage >= totalPages ? ' disabled' : '') + '>' + t('nextPage') + '</button>' +
            '</div>' +
          '</div>';
      }

      listHtml = '<div class="mavity-sp-list">' + rowsHtml + '</div>' + pagerHtml;
    }

    modal.innerHTML =
      '<div class="mavity-sp-header">' +
        '<div class="mavity-sp-title">' +
          ctx.icon('heart', { size: 17 }) +
          '<span>' + t('title') + '</span>' +
          '<span class="mavity-sp-author-tag">' + t('authorTag') + '</span>' +
        '</div>' +
        '<div class="mavity-sp-header-actions">' +
          '<button type="button" class="mavity-sp-icon-btn' + (isLoading ? ' mavity-spinning' : '') + '" data-sp-action="refresh" title="' + t('refresh') + '">' + ctx.icon('refresh', { size: 15 }) + '</button>' +
          '<button type="button" class="mavity-sp-icon-btn" data-sp-action="close" title="' + t('close') + '">' + ctx.icon('close', { size: 15 }) + '</button>' +
        '</div>' +
      '</div>' +
      '<div class="mavity-sp-body">' +
        '<div class="mavity-sp-intro">' + t('intro') + '</div>' +
        '<div class="mavity-sp-methods">' +
          '<div class="mavity-sp-card">' +
            '<div class="mavity-sp-card-head">' +
              '<span class="mavity-sp-badge-coffee">' + ctx.icon('coffee', { size: 15 }) + '</span>' +
              '<span>' + t('coffeeTitle') + '</span>' +
            '</div>' +
            '<div class="mavity-sp-card-content">' +
              (coffeeHref
                ? '<a class="mavity-sp-kofi-btn" href="' + escapeHtml(coffeeHref) + '" target="_blank" rel="noopener noreferrer">' +
                    '<span class="mavity-sp-kofi-icon">' + ctx.icon('coffee', { size: 15, strokeWidth: 1.6 }) + '</span>' +
                    '<span class="mavity-sp-kofi-label">' + (hasKofi ? t('kofiCta') : t('afdianLabel')) + '</span>' +
                    '<span class="mavity-sp-kofi-ext">' + ctx.icon('external-link', { size: 13 }) + '</span>' +
                  '</a>' +
                  '<span class="mavity-sp-qr-hint">' + t('kofiNote') + '</span>'
                : '<button type="button" class="mavity-sp-kofi-btn mavity-disabled" disabled>' +
                    '<span class="mavity-sp-kofi-icon">' + ctx.icon('coffee', { size: 15, strokeWidth: 1.6 }) + '</span>' +
                    '<span class="mavity-sp-kofi-label">' + t('kofiCta') + '</span>' +
                  '</button>' +
                  '<span class="mavity-sp-qr-hint">' + t('linkPending') + '</span>') +
              (hasKofi && hasAfdian
                ? '<a class="mavity-sp-sub-link" href="' + escapeHtml(cfg.afdianUrl) + '" target="_blank" rel="noopener noreferrer">' + t('afdianLabel') + '</a>'
                : '') +
            '</div>' +
          '</div>' +
          '<div class="mavity-sp-card">' +
            '<div class="mavity-sp-card-head">' +
              '<span class="mavity-sp-badge-wechat">' + ctx.icon('heart', { size: 15 }) + '</span>' +
              '<span>' + t('wechatTitle') + '</span>' +
            '</div>' +
            '<div class="mavity-sp-card-content">' +
              '<div class="mavity-sp-qr-frame" data-sp-action="zoom-qr">' +
                (hasQr
                  ? '<img src="' + escapeHtml(cfg.wechatQr) + '" alt="WeChat QR" />'
                  : '<div class="mavity-sp-qr-placeholder">' + escapeHtml(t('wechatPlaceholder')) + '</div>') +
              '</div>' +
              (hasQr ? '<span class="mavity-sp-qr-hint">' + t('wechatZoomHint') + '</span>' : '') +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="mavity-sp-list-head">' +
          '<div class="mavity-sp-list-title">' +
            ctx.icon('trophy', { size: 14 }) +
            '<span>' + t('listTitle') + '</span>' +
            '<span class="mavity-sp-list-sub">' + t('listSub') + '</span>' +
          '</div>' +
          '<div class="mavity-sp-filters">' +
            '<button type="button" class="mavity-sp-filter-btn' + (sortMode !== 'default' ? ' mavity-active' : '') + '" data-sp-cycle="sort">' + sortLabel + '</button>' +
            '<span class="mavity-sp-filter-sep"></span>' +
            '<button type="button" class="mavity-sp-filter-btn' + (amountFilter !== 'all' ? ' mavity-active' : '') + '" data-sp-cycle="amount">' + amountLabel + '</button>' +
            '<span class="mavity-sp-filter-sep"></span>' +
            '<button type="button" class="mavity-sp-filter-btn' + (timeFilter !== 'all' ? ' mavity-active' : '') + '" data-sp-cycle="time">' + timeLabel + '</button>' +
          '</div>' +
        '</div>' +
        listHtml +
      '</div>';
  }

  async function fetchSupportersFromUrl(url) {
    if (!url) return null;
    try {
      const sep = url.includes('?') ? '&' : '?';
      const res = await fetch(url + sep + '_t=' + Math.floor(Date.now() / 60000), { cache: 'no-cache' });
      if (!res.ok) return null;
      const data = await res.json();
      const items = Array.isArray(data) ? data : (Array.isArray(data && data.supporters) ? data.supporters : null);
      return items;
    } catch (_) {
      return null;
    }
  }

  async function refreshSupporters() {
    const urls = [cfg.supportersUrl, cfg.supportersFallbackUrl].filter(Boolean);
    if (urls.length === 0) {
      isLoading = true;
      render();
      setTimeout(() => {
        isLoading = false;
        if (isOpen) render();
      }, 360);
      return;
    }
    isLoading = true;
    render();
    for (const url of urls) {
      const items = await fetchSupportersFromUrl(url);
      if (items) {
        supporters = items;
        saveCachedSupporters(cfg.storageKey, items);
        break;
      }
    }
    isLoading = false;
    if (isOpen) render();
  }

  function setOpen(open) {
    isOpen = Boolean(open);
    backdrop.classList.toggle('mavity-open', isOpen);
    if (isOpen) {
      render();
      if (cfg.supportersUrl) refreshSupporters();
    } else {
      lightbox.classList.remove('mavity-open');
    }
  }

  backdrop.addEventListener('click', (ev) => {
    if (ev.target === backdrop) {
      setOpen(false);
      return;
    }
    const actEl = ev.target.closest('[data-sp-action]');
    if (actEl) {
      const act = actEl.getAttribute('data-sp-action');
      if (act === 'close') setOpen(false);
      else if (act === 'refresh') refreshSupporters();
      else if (act === 'zoom-qr' && cfg.wechatQr) {
        const img = lightbox.querySelector('img');
        if (img) img.src = cfg.wechatQr;
        lightbox.classList.add('mavity-open');
      }
      return;
    }

    const pageEl = ev.target.closest('[data-sp-page]');
    if (pageEl && !pageEl.disabled) {
      const targetPage = Number(pageEl.getAttribute('data-sp-page'));
      if (Number.isFinite(targetPage) && targetPage >= 1) {
        currentPage = targetPage;
        render();
      }
      return;
    }

    const cycleEl = ev.target.closest('[data-sp-cycle]');
    if (cycleEl) {
      const kind = cycleEl.getAttribute('data-sp-cycle');
      if (kind === 'sort') {
        sortMode = sortMode === 'default' ? 'amount' : (sortMode === 'amount' ? 'recent' : 'default');
      } else if (kind === 'amount') {
        amountFilter = amountFilter === 'all' ? '50' : (amountFilter === '50' ? '100' : 'all');
      } else if (kind === 'time') {
        timeFilter = timeFilter === 'all' ? '30d' : (timeFilter === '30d' ? '90d' : 'all');
      }
      currentPage = 1;
      render();
    }
  });

  lightbox.addEventListener('click', () => {
    lightbox.classList.remove('mavity-open');
  });

  function onKeyDown(ev) {
    if (ev.key === 'Escape' && isOpen) {
      if (lightbox.classList.contains('mavity-open')) {
        lightbox.classList.remove('mavity-open');
      } else {
        setOpen(false);
      }
    }
  }
  document.addEventListener('keydown', onKeyDown);

  document.body.appendChild(backdrop);
  document.body.appendChild(lightbox);

  window.__MAVITY_SPONSOR__ = {
    open: () => setOpen(true),
    close: () => setOpen(false),
    toggle: () => setOpen(!isOpen),
    refresh: refreshSupporters
  };

  instance = {
    cleanup() {
      document.removeEventListener('keydown', onKeyDown);
      backdrop.remove();
      lightbox.remove();
      delete window.__MAVITY_SPONSOR__;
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
  name: 'sponsor',
  mount,
  unmount
};
