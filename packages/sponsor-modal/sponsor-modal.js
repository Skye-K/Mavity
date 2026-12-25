/**
 * SponsorModal — Zero-dependency standalone sponsor & backers modal component.
 * Copyright (c) 2026 凯风 / kaifeng (Skye-K). All Rights Reserved.
 *
 * Works in any web app, Electron app, browser extension, React/Vue project, or plain HTML:
 * - <script src="./sponsor-modal.js"></script>  -> window.SponsorModal
 * - const SponsorModal = require('./sponsor-modal.js')
 * - import SponsorModal from './sponsor-modal.js' (via bundler)
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SponsorModal = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function () {
  'use strict';

  const STYLE_ID = 'skye-sponsor-modal-style';

  const ICONS = {
    heart: '<path d="M8 13.25S2.25 9.7 2.25 5.6A3.1 3.1 0 0 1 8 4.05a3.1 3.1 0 0 1 5.75 1.55c0 4.1-5.75 7.65-5.75 7.65Z"/>',
    trophy: '<path d="M5 2.75h6v3.75a3 3 0 0 1-6 0V2.75Z"/><path d="M5 4H3a1.5 1.5 0 0 0 0 3h2M11 4h2a1.5 1.5 0 0 1 0 3h-2"/><path d="M8 9.5v3.25M5.5 13.25h5"/>',
    coffee: '<path d="M2.75 6.25h7.75v4a3.25 3.25 0 0 1-3.25 3.25H6A3.25 3.25 0 0 1 2.75 10.25v-4Z"/><path d="M10.5 7h1.25a1.75 1.75 0 0 1 0 3.5H10.5"/><path d="M5 3.25v1.25M7.75 2.75v1.75"/>',
    refresh: '<path d="M13.25 8a5.25 5.25 0 1 1-1.3-3.45"/><path d="M13.25 2.75v2.75H10.5"/>',
    close: '<path d="M4 4l8 8M12 4l-8 8"/>',
    ext: '<path d="M9.5 2.75h3.75V6.5M13 3 7.5 8.5"/><path d="M12.25 9.25v2.5a1.5 1.5 0 0 1-1.5 1.5h-6.5a1.5 1.5 0 0 1-1.5-1.5v-6.5a1.5 1.5 0 0 1 1.5-1.5h2.5"/>'
  };

  function iconSvg(name, size, strokeWidth) {
    const inner = ICONS[name] || '';
    const s = size || 15;
    const sw = strokeWidth || 1.5;
    return (
      '<svg width="' + s + '" height="' + s + '" viewBox="0 0 16 16" fill="none" stroke="currentColor" ' +
      'stroke-width="' + sw + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block;flex-shrink:0">' +
      inner + '</svg>'
    );
  }

  const I18N = {
    zh: {
      title: (p) => '支持 ' + p + ' 持续进化',
      authorTag: (a) => '独立开发 · ' + a,
      refresh: '刷新鸣谢榜',
      close: '关闭',
      intro: (p) => p + ' 由个人在业余时间独立打磨。如果这个项目让你的日常工作更顺手，欢迎随心投喂一点动力，助力后续新功能与长期维护。',
      coffeeTitle: '海外赞赏 · Ko-fi',
      kofiCta: '前往 Ko-fi 赞赏',
      kofiNote: '支持 PayPal / 国际信用卡',
      afdianLabel: '或通过爱发电支持',
      linkPending: '通道即将开放',
      wechatTitle: '微信扫码赞赏',
      wechatPlaceholder: '微信赞赏码\n待配置',
      wechatZoomHint: '点击放大扫码',
      listTitle: '同行者鸣谢榜',
      listSub: '· 感谢每一份鼓励',
      sortDefault: '综合',
      sortAmount: '按金额',
      sortRecent: '按最新',
      amountAll: '全额',
      amount50: '≥ 50 ¥',
      amount100: '≥ 100 ¥',
      timeAll: '全部',
      time30d: '30 天内',
      time90d: '90 天内',
      emptyTitle: '鸣谢榜虚位以待',
      emptyDesc: (p) => '你的鼓励将陪伴 ' + p + ' 持续迭代、走得更远。',
      loading: '正在同步鸣谢榜…',
      noMatch: '当前筛选下暂无记录。',
      prevPage: '上一页',
      nextPage: '下一页',
      pageInfo: (total, page, pages) => '共 ' + total + ' 条 · 第 ' + page + ' / ' + pages + ' 页'
    },
    en: {
      title: (p) => 'Back ' + p,
      authorTag: (a) => 'by ' + a,
      refresh: 'Refresh wall',
      close: 'Close',
      intro: (p) => p + ' is crafted independently with care. If it makes your daily workflow smoother, feel free to fuel future updates and long-term maintenance.',
      coffeeTitle: 'Global Tip · Ko-fi',
      kofiCta: 'Tip on Ko-fi',
      kofiNote: 'PayPal & international cards',
      afdianLabel: 'Or support on Afdian',
      linkPending: 'Channel link coming soon',
      wechatTitle: 'WeChat Appreciation',
      wechatPlaceholder: 'WeChat QR\nComing Soon',
      wechatZoomHint: 'Click to enlarge & scan',
      listTitle: 'Hall of Backers',
      listSub: '· Every bit counts',
      sortDefault: 'Featured',
      sortAmount: 'Top Amount',
      sortRecent: 'Newest',
      amountAll: 'Any Amount',
      amount50: '≥ 50 ¥',
      amount100: '≥ 100 ¥',
      timeAll: 'All Time',
      time30d: '30 Days',
      time90d: '90 Days',
      emptyTitle: 'The wall awaits its first backer',
      emptyDesc: (p) => 'Your encouragement keeps ' + p + ' evolving with new ideas and polish.',
      loading: 'Syncing backers…',
      noMatch: 'No entries match this filter.',
      prevPage: 'Prev',
      nextPage: 'Next',
      pageInfo: (total, page, pages) => total + ' total · Page ' + page + ' / ' + pages
    }
  };

  const AVATAR_PALETTE = [
    '#4f7df3', '#10b981', '#f97316', '#a855f7',
    '#06b6d4', '#ec4899', '#eab308', '#ef4444'
  ];

  const CSS_TEXT = `
.skye-sp-backdrop {
  position: fixed;
  inset: 0;
  z-index: 2147483640;
  display: none;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: rgba(0, 0, 0, 0.46);
  backdrop-filter: blur(6px);
  box-sizing: border-box;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "PingFang SC", "Microsoft YaHei", sans-serif;
}
.skye-sp-backdrop.skye-open { display: flex; }

.skye-sp-modal {
  --sp-bg: #ffffff;
  --sp-surface: #f7f8fa;
  --sp-raised: #ffffff;
  --sp-fg: #111827;
  --sp-fg2: #4b5563;
  --sp-muted: #6b7280;
  --sp-border: rgba(17, 24, 39, 0.1);
  --sp-accent: #3d7a5a;
  width: min(92vw, 760px);
  max-height: min(86vh, 760px);
  display: flex;
  flex-direction: column;
  border-radius: 16px;
  overflow: hidden;
  color: var(--sp-fg);
  background: var(--sp-bg);
  border: 1px solid color-mix(in srgb, var(--sp-accent) 22%, var(--sp-border));
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.28), 0 4px 16px rgba(0, 0, 0, 0.1);
  animation: skye-sp-pop 0.2s cubic-bezier(0.22, 1, 0.36, 1);
}
.skye-sp-modal[data-theme="dark"] {
  --sp-bg: #161822;
  --sp-surface: #1e2130;
  --sp-raised: #24283a;
  --sp-fg: #f3f4f6;
  --sp-fg2: #cbd5e1;
  --sp-muted: #94a3b8;
  --sp-border: rgba(255, 255, 255, 0.1);
}
@keyframes skye-sp-pop {
  from { opacity: 0; transform: translateY(8px) scale(0.98); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}
.skye-sp-modal * { box-sizing: border-box; }

.skye-sp-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 20px 12px;
  flex-shrink: 0;
}
.skye-sp-title {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 16px;
  font-weight: 600;
  color: var(--sp-fg);
}
.skye-sp-title svg { color: var(--sp-accent); }
.skye-sp-author-tag {
  font-size: 11px;
  font-weight: 500;
  padding: 2px 8px;
  border-radius: 999px;
  color: var(--sp-accent);
  background: color-mix(in srgb, var(--sp-accent) 13%, transparent);
}
.skye-sp-actions { display: inline-flex; align-items: center; gap: 4px; }
.skye-sp-icon-btn {
  width: 28px;
  height: 28px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: var(--sp-muted);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease;
}
.skye-sp-icon-btn:hover { background: color-mix(in srgb, var(--sp-fg) 8%, transparent); color: var(--sp-fg); }
.skye-sp-icon-btn.skye-spin svg { animation: skye-sp-spin 0.8s linear infinite; }
@keyframes skye-sp-spin { to { transform: rotate(360deg); } }

.skye-sp-body {
  padding: 0 20px 20px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.skye-sp-intro {
  padding: 12px 15px;
  border-radius: 10px;
  border: 1px solid color-mix(in srgb, var(--sp-accent) 14%, var(--sp-border));
  background: color-mix(in srgb, var(--sp-accent) 5%, var(--sp-surface));
  font-size: 12.5px;
  line-height: 1.6;
  color: var(--sp-fg2);
}
.skye-sp-methods {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
@media (max-width: 600px) { .skye-sp-methods { grid-template-columns: 1fr; } }

.skye-sp-card {
  display: flex;
  flex-direction: column;
  padding: 14px 16px 18px;
  border-radius: 12px;
  border: 1px solid color-mix(in srgb, var(--sp-accent) 14%, var(--sp-border));
  background: color-mix(in srgb, var(--sp-accent) 4%, var(--sp-surface));
  min-height: 148px;
}
.skye-sp-card-head {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 13px;
  font-weight: 600;
  color: var(--sp-fg);
  margin-bottom: 12px;
}
.skye-sp-card-content {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
}

.skye-sp-kofi-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  height: 40px;
  padding: 0 20px;
  border-radius: 999px;
  border: 1px solid var(--sp-border);
  background: var(--sp-raised);
  color: var(--sp-fg);
  font-family: inherit;
  font-size: 13px;
  font-weight: 500;
  text-decoration: none;
  cursor: pointer;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.06), 0 1px 2px rgba(0, 0, 0, 0.04);
  transition: transform 0.15s ease, box-shadow 0.15s ease, border-color 0.15s ease, color 0.15s ease;
}
.skye-sp-kofi-btn:hover {
  transform: translateY(-1px);
  border-color: color-mix(in srgb, var(--sp-accent) 45%, transparent);
  box-shadow: 0 6px 18px color-mix(in srgb, var(--sp-accent) 14%, rgba(0, 0, 0, 0.08));
  color: var(--sp-accent);
}
.skye-sp-kofi-btn.skye-disabled { opacity: 0.6; cursor: default; }
.skye-sp-kofi-btn.skye-disabled:hover { transform: none; color: var(--sp-fg); }
.skye-sp-kofi-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: rgba(249, 115, 22, 0.12);
  color: #ea580c;
  flex-shrink: 0;
}
.skye-sp-kofi-ext { display: inline-flex; opacity: 0.55; transition: opacity 0.15s ease, transform 0.15s ease; }
.skye-sp-kofi-btn:hover .skye-sp-kofi-ext { opacity: 1; transform: translate(1px, -1px); }

.skye-sp-sub-link { font-size: 11px; color: var(--sp-muted); text-decoration: none; }
.skye-sp-sub-link:hover { color: var(--sp-accent); text-decoration: underline; }

.skye-sp-qr-frame {
  width: 96px;
  height: 96px;
  padding: 4px;
  border-radius: 12px;
  background: #ffffff;
  border: 2px solid color-mix(in srgb, var(--sp-accent) 38%, transparent);
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.1);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  overflow: hidden;
  transition: transform 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease;
}
.skye-sp-qr-frame:hover {
  transform: scale(1.05);
  border-color: var(--sp-accent);
  box-shadow: 0 6px 18px color-mix(in srgb, var(--sp-accent) 26%, transparent);
}
.skye-sp-qr-frame img { width: 100%; height: 100%; object-fit: contain; display: block; }
.skye-sp-qr-placeholder { font-size: 10.5px; line-height: 1.4; text-align: center; color: #52525b; white-space: pre-line; font-weight: 500; }
.skye-sp-hint { font-size: 10.5px; color: var(--sp-muted); }

.skye-sp-list-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; padding-top: 4px; }
.skye-sp-list-title { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; font-weight: 600; color: var(--sp-fg); }
.skye-sp-list-title svg { color: #f59e0b; }
.skye-sp-list-sub { font-size: 11.5px; font-weight: 400; color: var(--sp-muted); }
.skye-sp-filters { display: inline-flex; align-items: center; gap: 4px; flex-wrap: wrap; }
.skye-sp-filter-btn {
  border: none;
  background: transparent;
  color: var(--sp-muted);
  font-family: inherit;
  font-size: 11.5px;
  padding: 3px 8px;
  border-radius: 6px;
  cursor: pointer;
  transition: background 0.14s ease, color 0.14s ease;
}
.skye-sp-filter-btn:hover { background: color-mix(in srgb, var(--sp-fg) 6%, transparent); color: var(--sp-fg); }
.skye-sp-filter-btn.skye-active { color: var(--sp-fg); font-weight: 600; background: color-mix(in srgb, var(--sp-fg) 8%, transparent); }
.skye-sp-sep { width: 1px; height: 11px; background: var(--sp-border); margin: 0 2px; }

.skye-sp-list { display: flex; flex-direction: column; }
.skye-sp-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 9px 6px;
  border-bottom: 1px solid var(--sp-border);
  font-size: 12.5px;
}
.skye-sp-row:last-child { border-bottom: none; }
.skye-sp-date { width: 64px; flex-shrink: 0; font-size: 11.5px; font-variant-numeric: tabular-nums; color: var(--sp-muted); }
.skye-sp-avatar {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: #ffffff;
  font-size: 11px;
  font-weight: 700;
  user-select: none;
}
.skye-sp-name { font-weight: 600; color: var(--sp-fg); flex-shrink: 0; max-width: 120px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.skye-sp-msg { flex: 1; min-width: 0; color: var(--sp-muted); font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.skye-sp-amount {
  flex-shrink: 0;
  padding: 3px 10px;
  border-radius: 999px;
  border: 1px solid var(--sp-border);
  background: var(--sp-surface);
  color: var(--sp-fg);
  font-size: 11.5px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.skye-sp-empty {
  padding: 28px 16px;
  border-radius: 10px;
  border: 1px dashed var(--sp-border);
  text-align: center;
  color: var(--sp-muted);
}
.skye-sp-empty-title { font-size: 13px; font-weight: 600; color: var(--sp-fg); margin-bottom: 4px; }
.skye-sp-empty-desc { font-size: 11.5px; }

.skye-sp-pager {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding-top: 10px;
  margin-top: 4px;
  border-top: 1px solid var(--sp-border);
  font-size: 11.5px;
  color: var(--sp-muted);
}
.skye-sp-pager-btns { display: inline-flex; align-items: center; gap: 5px; }
.skye-sp-page-btn {
  min-width: 28px;
  height: 26px;
  padding: 0 9px;
  border-radius: 7px;
  border: 1px solid var(--sp-border);
  background: var(--sp-raised);
  color: var(--sp-fg2);
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 500;
  cursor: pointer;
  transition: border-color 0.14s ease, color 0.14s ease, background 0.14s ease;
}
.skye-sp-page-btn:hover:not(:disabled) { border-color: color-mix(in srgb, var(--sp-accent) 45%, transparent); color: var(--sp-accent); }
.skye-sp-page-btn.skye-active { background: var(--sp-accent); border-color: var(--sp-accent); color: #ffffff; }
.skye-sp-page-btn:disabled { opacity: 0.42; cursor: default; }

.skye-sp-lightbox {
  position: fixed;
  inset: 0;
  z-index: 2147483645;
  display: none;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.65);
  backdrop-filter: blur(6px);
}
.skye-sp-lightbox.skye-open { display: flex; }
.skye-sp-lightbox-card {
  padding: 16px;
  border-radius: 16px;
  background: #ffffff;
  border: 2px solid rgba(255, 255, 255, 0.35);
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.45);
}
.skye-sp-lightbox-card img { width: 300px; height: 300px; object-fit: contain; display: block; border-radius: 8px; }
`;

  function ensureStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = CSS_TEXT;
    (document.head || document.documentElement).appendChild(style);
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function hashColor(name) {
    const s = String(name || 'S');
    let h = 0;
    for (let i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0;
    return AVATAR_PALETTE[Math.abs(h) % AVATAR_PALETTE.length];
  }

  function formatDateShort(dateStr) {
    const s = String(dateStr || '').trim();
    const m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    return m ? (m[1].slice(2) + '/' + m[2].padStart(2, '0') + '/' + m[3].padStart(2, '0')) : (s || '--/--/--');
  }

  function parseDateMs(dateStr) {
    const s = String(dateStr || '').trim();
    if (/^\d{2}\/\d{2}\/\d{2}$/.test(s)) {
      const p = s.split('/');
      return new Date('20' + p[0] + '-' + p[1] + '-' + p[2]).getTime() || 0;
    }
    return Date.parse(s.replace(/\//g, '-')) || 0;
  }

  function resolveTheme(mode) {
    if (mode === 'dark' || mode === 'light') return mode;
    try {
      return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    } catch (_) {
      return 'light';
    }
  }

  function create(userOptions) {
    ensureStyles();

    const opts = Object.assign({
      enabled: true,
      projectName: 'Project',
      authorName: '凯风',
      locale: 'zh',       // 'zh' | 'en'
      theme: 'auto',      // 'auto' | 'light' | 'dark'
      accentColor: '#3d7a5a',
      kofiUrl: '',
      afdianUrl: '',
      wechatQr: '',
      supportersUrl: '',
      supportersFallbackUrl: '',
      supporters: [],
      pageSize: 8,
      storageKey: 'skye-sponsor-modal:cache'
    }, userOptions || {});

    let isOpen = false;
    let isLoading = false;
    let sortMode = 'default';
    let amountFilter = 'all';
    let timeFilter = 'all';
    let currentPage = 1;
    let supporters = Array.isArray(opts.supporters) ? opts.supporters.slice() : [];

    if (supporters.length === 0 && opts.storageKey) {
      try {
        const cached = JSON.parse(localStorage.getItem(opts.storageKey) || 'null');
        if (Array.isArray(cached)) supporters = cached;
      } catch (_) {}
    }

    const backdrop = document.createElement('div');
    backdrop.className = 'skye-sp-backdrop';

    const modal = document.createElement('div');
    modal.className = 'skye-sp-modal';
    backdrop.appendChild(modal);

    const lightbox = document.createElement('div');
    lightbox.className = 'skye-sp-lightbox';
    lightbox.innerHTML = '<div class="skye-sp-lightbox-card"><img alt="WeChat QR" /></div>';

    function getFiltered() {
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
      if (sortMode === 'amount') list = list.slice().sort((a, b) => (Number(b.amount) || 0) - (Number(a.amount) || 0));
      else if (sortMode === 'recent') list = list.slice().sort((a, b) => parseDateMs(b.date) - parseDateMs(a.date));
      return list;
    }

    function render() {
      const dict = I18N[opts.locale === 'en' ? 'en' : 'zh'];
      modal.setAttribute('data-theme', resolveTheme(opts.theme));
      if (opts.accentColor) modal.style.setProperty('--sp-accent', opts.accentColor);

      const filtered = getFiltered();
      const sortLabel = sortMode === 'amount' ? dict.sortAmount : (sortMode === 'recent' ? dict.sortRecent : dict.sortDefault);
      const amountLabel = amountFilter === '100' ? dict.amount100 : (amountFilter === '50' ? dict.amount50 : dict.amountAll);
      const timeLabel = timeFilter === '30d' ? dict.time30d : (timeFilter === '90d' ? dict.time90d : dict.timeAll);

      const hasKofi = Boolean(opts.kofiUrl && String(opts.kofiUrl).trim());
      const hasAfdian = Boolean(opts.afdianUrl && String(opts.afdianUrl).trim());
      const coffeeHref = hasKofi ? opts.kofiUrl : (hasAfdian ? opts.afdianUrl : '');
      const hasQr = Boolean(opts.wechatQr && String(opts.wechatQr).trim());

      let listHtml = '';
      if (isLoading && supporters.length === 0) {
        listHtml = '<div class="skye-sp-empty"><div class="skye-sp-empty-desc">' + dict.loading + '</div></div>';
      } else if (supporters.length === 0) {
        listHtml =
          '<div class="skye-sp-empty">' +
            '<div class="skye-sp-empty-title">' + escapeHtml(dict.emptyTitle) + '</div>' +
            '<div class="skye-sp-empty-desc">' + escapeHtml(dict.emptyDesc(opts.projectName)) + '</div>' +
          '</div>';
      } else if (filtered.length === 0) {
        listHtml = '<div class="skye-sp-empty"><div class="skye-sp-empty-desc">' + dict.noMatch + '</div></div>';
      } else {
        const pageSize = Math.max(1, Number(opts.pageSize) || 8);
        const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
        if (currentPage > totalPages) currentPage = totalPages;
        if (currentPage < 1) currentPage = 1;
        const startIdx = (currentPage - 1) * pageSize;
        const pageItems = filtered.slice(startIdx, startIdx + pageSize);

        const rowsHtml = pageItems.map((item) => {
          const name = String(item.name || 'Anonymous').trim();
          const initial = name.slice(0, 1).toUpperCase();
          const amt = Number(item.amount);
          const cur = item.currency || '¥';
          const amtStr = Number.isFinite(amt) ? amt.toFixed(2) + ' ' + cur : '';
          return (
            '<div class="skye-sp-row">' +
              '<span class="skye-sp-date">' + escapeHtml(formatDateShort(item.date)) + '</span>' +
              '<span class="skye-sp-avatar" style="background:' + hashColor(name) + '">' + escapeHtml(initial) + '</span>' +
              '<span class="skye-sp-name" title="' + escapeHtml(name) + '">' + escapeHtml(name) + '</span>' +
              '<span class="skye-sp-msg" title="' + escapeHtml(item.message || '') + '">' + escapeHtml(item.message || '') + '</span>' +
              (amtStr ? '<span class="skye-sp-amount">' + escapeHtml(amtStr) + '</span>' : '') +
            '</div>'
          );
        }).join('');

        let pagerHtml = '';
        if (totalPages > 1) {
          let numBtns = '';
          for (let p = 1; p <= totalPages; p++) {
            numBtns += '<button type="button" class="skye-sp-page-btn' + (p === currentPage ? ' skye-active' : '') + '" data-sp-page="' + p + '">' + p + '</button>';
          }
          pagerHtml =
            '<div class="skye-sp-pager">' +
              '<span>' + dict.pageInfo(filtered.length, currentPage, totalPages) + '</span>' +
              '<div class="skye-sp-pager-btns">' +
                '<button type="button" class="skye-sp-page-btn" data-sp-page="' + (currentPage - 1) + '"' + (currentPage <= 1 ? ' disabled' : '') + '>' + dict.prevPage + '</button>' +
                numBtns +
                '<button type="button" class="skye-sp-page-btn" data-sp-page="' + (currentPage + 1) + '"' + (currentPage >= totalPages ? ' disabled' : '') + '>' + dict.nextPage + '</button>' +
              '</div>' +
            '</div>';
        }

        listHtml = '<div class="skye-sp-list">' + rowsHtml + '</div>' + pagerHtml;
      }

      modal.innerHTML =
        '<div class="skye-sp-header">' +
          '<div class="skye-sp-title">' +
            iconSvg('heart', 17) +
            '<span>' + escapeHtml(dict.title(opts.projectName)) + '</span>' +
            (opts.authorName ? '<span class="skye-sp-author-tag">' + escapeHtml(dict.authorTag(opts.authorName)) + '</span>' : '') +
          '</div>' +
          '<div class="skye-sp-actions">' +
            '<button type="button" class="skye-sp-icon-btn' + (isLoading ? ' skye-spin' : '') + '" data-sp-act="refresh" title="' + dict.refresh + '">' + iconSvg('refresh', 15) + '</button>' +
            '<button type="button" class="skye-sp-icon-btn" data-sp-act="close" title="' + dict.close + '">' + iconSvg('close', 15) + '</button>' +
          '</div>' +
        '</div>' +
        '<div class="skye-sp-body">' +
          '<div class="skye-sp-intro">' + escapeHtml(dict.intro(opts.projectName)) + '</div>' +
          '<div class="skye-sp-methods">' +
            '<div class="skye-sp-card">' +
              '<div class="skye-sp-card-head"><span style="color:#a855f7;display:inline-flex">' + iconSvg('coffee', 15) + '</span><span>' + dict.coffeeTitle + '</span></div>' +
              '<div class="skye-sp-card-content">' +
                (coffeeHref
                  ? '<a class="skye-sp-kofi-btn" href="' + escapeHtml(coffeeHref) + '" target="_blank" rel="noopener noreferrer">' +
                      '<span class="skye-sp-kofi-icon">' + iconSvg('coffee', 15, 1.6) + '</span>' +
                      '<span>' + (hasKofi ? dict.kofiCta : dict.afdianLabel) + '</span>' +
                      '<span class="skye-sp-kofi-ext">' + iconSvg('ext', 13) + '</span>' +
                    '</a>' +
                    '<span class="skye-sp-hint">' + dict.kofiNote + '</span>'
                  : '<button type="button" class="skye-sp-kofi-btn skye-disabled" disabled>' +
                      '<span class="skye-sp-kofi-icon">' + iconSvg('coffee', 15, 1.6) + '</span>' +
                      '<span>' + dict.kofiCta + '</span>' +
                    '</button><span class="skye-sp-hint">' + dict.linkPending + '</span>') +
                (hasKofi && hasAfdian
                  ? '<a class="skye-sp-sub-link" href="' + escapeHtml(opts.afdianUrl) + '" target="_blank" rel="noopener noreferrer">' + dict.afdianLabel + '</a>'
                  : '') +
              '</div>' +
            '</div>' +
            '<div class="skye-sp-card">' +
              '<div class="skye-sp-card-head"><span style="color:#07c160;display:inline-flex">' + iconSvg('heart', 15) + '</span><span>' + dict.wechatTitle + '</span></div>' +
              '<div class="skye-sp-card-content">' +
                '<div class="skye-sp-qr-frame" data-sp-act="zoom-qr">' +
                  (hasQr
                    ? '<img src="' + escapeHtml(opts.wechatQr) + '" alt="WeChat QR" />'
                    : '<div class="skye-sp-qr-placeholder">' + escapeHtml(dict.wechatPlaceholder) + '</div>') +
                '</div>' +
                (hasQr ? '<span class="skye-sp-hint">' + dict.wechatZoomHint + '</span>' : '') +
              '</div>' +
            '</div>' +
          '</div>' +
          '<div class="skye-sp-list-head">' +
            '<div class="skye-sp-list-title">' + iconSvg('trophy', 14) + '<span>' + dict.listTitle + '</span><span class="skye-sp-list-sub">' + dict.listSub + '</span></div>' +
            '<div class="skye-sp-filters">' +
              '<button type="button" class="skye-sp-filter-btn' + (sortMode !== 'default' ? ' skye-active' : '') + '" data-sp-cycle="sort">' + sortLabel + '</button>' +
              '<span class="skye-sp-sep"></span>' +
              '<button type="button" class="skye-sp-filter-btn' + (amountFilter !== 'all' ? ' skye-active' : '') + '" data-sp-cycle="amount">' + amountLabel + '</button>' +
              '<span class="skye-sp-sep"></span>' +
              '<button type="button" class="skye-sp-filter-btn' + (timeFilter !== 'all' ? ' skye-active' : '') + '" data-sp-cycle="time">' + timeLabel + '</button>' +
            '</div>' +
          '</div>' +
          listHtml +
        '</div>';
    }

    async function fetchFromUrl(url) {
      if (!url) return null;
      try {
        const sep = url.includes('?') ? '&' : '?';
        const res = await fetch(url + sep + '_t=' + Math.floor(Date.now() / 60000), { cache: 'no-cache' });
        if (!res.ok) return null;
        const data = await res.json();
        return Array.isArray(data) ? data : (Array.isArray(data && data.supporters) ? data.supporters : null);
      } catch (_) {
        return null;
      }
    }

    async function refresh() {
      const urls = [opts.supportersUrl, opts.supportersFallbackUrl].filter(Boolean);
      if (urls.length === 0) {
        isLoading = true;
        render();
        setTimeout(() => { isLoading = false; if (isOpen) render(); }, 300);
        return;
      }
      isLoading = true;
      render();
      for (const url of urls) {
        const items = await fetchFromUrl(url);
        if (items) {
          supporters = items;
          if (opts.storageKey) {
            try { localStorage.setItem(opts.storageKey, JSON.stringify(items)); } catch (_) {}
          }
          break;
        }
      }
      isLoading = false;
      if (isOpen) render();
    }

    function open() {
      if (opts.enabled === false) return;
      isOpen = true;
      backdrop.classList.add('skye-open');
      render();
      if (opts.supportersUrl) refresh();
    }

    function close() {
      isOpen = false;
      backdrop.classList.remove('skye-open');
      lightbox.classList.remove('skye-open');
    }

    backdrop.addEventListener('click', (ev) => {
      if (ev.target === backdrop) return close();
      const act = ev.target.closest('[data-sp-act]');
      if (act) {
        const name = act.getAttribute('data-sp-act');
        if (name === 'close') close();
        else if (name === 'refresh') refresh();
        else if (name === 'zoom-qr' && opts.wechatQr) {
          const img = lightbox.querySelector('img');
          if (img) img.src = opts.wechatQr;
          lightbox.classList.add('skye-open');
        }
        return;
      }
      const pageEl = ev.target.closest('[data-sp-page]');
      if (pageEl && !pageEl.disabled) {
        const tp = Number(pageEl.getAttribute('data-sp-page'));
        if (Number.isFinite(tp) && tp >= 1) {
          currentPage = tp;
          render();
        }
        return;
      }
      const cyc = ev.target.closest('[data-sp-cycle]');
      if (cyc) {
        const k = cyc.getAttribute('data-sp-cycle');
        if (k === 'sort') sortMode = sortMode === 'default' ? 'amount' : (sortMode === 'amount' ? 'recent' : 'default');
        else if (k === 'amount') amountFilter = amountFilter === 'all' ? '50' : (amountFilter === '50' ? '100' : 'all');
        else if (k === 'time') timeFilter = timeFilter === 'all' ? '30d' : (timeFilter === '30d' ? '90d' : 'all');
        currentPage = 1;
        render();
      }
    });

    lightbox.addEventListener('click', () => lightbox.classList.remove('skye-open'));

    function onKeyDown(ev) {
      if (ev.key === 'Escape' && isOpen) {
        if (lightbox.classList.contains('skye-open')) lightbox.classList.remove('skye-open');
        else close();
      }
    }
    document.addEventListener('keydown', onKeyDown);

    document.body.appendChild(backdrop);
    document.body.appendChild(lightbox);

    return {
      open,
      close,
      toggle: () => (isOpen ? close() : open()),
      refresh,
      update(nextOpts) {
        Object.assign(opts, nextOpts || {});
        if (Array.isArray(nextOpts && nextOpts.supporters)) supporters = nextOpts.supporters.slice();
        if (isOpen) render();
      },
      destroy() {
        document.removeEventListener('keydown', onKeyDown);
        backdrop.remove();
        lightbox.remove();
      }
    };
  }

  return { create };
});
