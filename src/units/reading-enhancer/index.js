/**
 * Mavity — A modular enhancement toolkit for Antigravity
 * Copyright (c) 2026 凯风 / kaifeng (Skye-K). All Rights Reserved.
 * Licensed under Mavity Personal Non-Commercial License. See LICENSE file.
 */

'use strict';

const { MESSAGES } = require('./i18n.js');

const DEFAULT_CONFIG = {
  storageKey: 'mavity:reading-enhancer:state'
};

const DYNAMIC_STYLE_ID = 'mavity-reading-enhancer-vars';

const FONT_STACKS = {
  default: '',
  wenkai: '"LXGW WenKai", "霞鹜文楷", "LXGW WenKai Screen", "Kaiti SC", "STKaiti", "楷体", serif',
  serif: '"Source Han Serif SC", "思源宋体", "Noto Serif CJK SC", "Songti SC", "STSong", Georgia, serif',
  sans: '"Source Han Sans SC", "思源黑体", "Noto Sans CJK SC", "PingFang SC", "Microsoft YaHei", sans-serif',
  mono: '"JetBrains Mono", "Google Sans Code", "Cascadia Code", ui-monospace, SFMono-Regular, monospace'
};

const DEFAULT_STATE = {
  chatWidthPx: 768,      // 600..1400, or 0 for 100% full width
  fontPreset: 'default',
  customFont: '',
  fontSizePx: 14,        // 12..20
  lineHeight: 1.65,      // 1.35..2.1
  collapseLongCode: false,
  compactToolLogs: false
};

function loadState(storageKey) {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return Object.assign({}, DEFAULT_STATE);
    return Object.assign({}, DEFAULT_STATE, JSON.parse(raw) || {});
  } catch (_) {
    return Object.assign({}, DEFAULT_STATE);
  }
}

function saveState(storageKey, st) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(st));
  } catch (_) {}
}

let instance = null;

function mount(ctx) {
  const cfg = Object.assign({}, DEFAULT_CONFIG, ctx.config || {});
  const t = ctx.createTranslator(MESSAGES);
  let st = loadState(cfg.storageKey);
  let panelOpen = false;

  function setDynamicCss(cssText) {
    let el = document.querySelector('style[data-mavity-style="' + DYNAMIC_STYLE_ID + '"]');
    if (!cssText) {
      if (el) el.remove();
      return;
    }
    if (!el) {
      el = document.createElement('style');
      el.setAttribute('data-mavity-style', DYNAMIC_STYLE_ID);
      (document.head || document.documentElement).appendChild(el);
    }
    el.textContent = cssText;
  }

  function resolveFontFamily() {
    if (st.customFont && st.customFont.trim()) {
      return '"' + st.customFont.trim().replace(/"/g, '') + '", system-ui, sans-serif';
    }
    return FONT_STACKS[st.fontPreset] || '';
  }

  function applyReadingStyles() {
    const html = document.documentElement;
    if (st.collapseLongCode) html.setAttribute('data-mavity-collapse-code', 'true');
    else html.removeAttribute('data-mavity-collapse-code');

    if (st.compactToolLogs) html.setAttribute('data-mavity-compact-tools', 'true');
    else html.removeAttribute('data-mavity-compact-tools');

    const rules = [];

    // Chat reading width
    if (st.chatWidthPx === 0) {
      rules.push('[data-testid="autoscroll-viewport"] > div { max-width: calc(100% - 32px) !important; }');
    } else if (st.chatWidthPx !== 768) {
      rules.push('[data-testid="autoscroll-viewport"] > div { max-width: ' + st.chatWidthPx + 'px !important; }');
    }

    // Typography
    const fontDecls = [];
    const family = resolveFontFamily();
    if (family) fontDecls.push('font-family: ' + family + ' !important;');
    if (st.fontSizePx !== 14) fontDecls.push('font-size: ' + st.fontSizePx + 'px !important;');
    if (Math.abs(st.lineHeight - 1.65) > 0.01) fontDecls.push('line-height: ' + st.lineHeight + ' !important;');

    if (fontDecls.length > 0) {
      rules.push(
        '[data-markdown-root], [data-testid="user-message-content"] {\n  ' +
        fontDecls.join('\n  ') +
        '\n}'
      );
    }

    setDynamicCss(rules.join('\n\n'));
  }

  // Click any collapsed <pre> to toggle its individual expansion
  function onPreClick(ev) {
    if (!st.collapseLongCode) return;
    const pre = ev.target && ev.target.closest ? ev.target.closest('[data-markdown-root] pre') : null;
    if (!pre) return;
    if (ev.target.closest('button')) return;
    if (pre.getAttribute('data-mavity-expanded') === 'true') {
      pre.removeAttribute('data-mavity-expanded');
    } else {
      pre.setAttribute('data-mavity-expanded', 'true');
    }
  }
  document.addEventListener('click', onPreClick);

  const panel = document.createElement('div');
  panel.id = 'mavity-reading-panel';

  function sliderPct(val, min, max) {
    const p = ((Number(val) - min) / (max - min)) * 100;
    return Math.max(0, Math.min(100, p)).toFixed(1) + '%';
  }

  function renderPanel() {
    const opt = (val, cur, label) =>
      '<option value="' + val + '"' + (val === cur ? ' selected' : '') + '>' + label + '</option>';

    const widthLabel = st.chatWidthPx === 0 ? '100%' : st.chatWidthPx + 'px';
    const sliderWidthVal = st.chatWidthPx === 0 ? 1400 : st.chatWidthPx;

    panel.innerHTML =
      '<div class="mavity-re-header">' +
        '<div class="mavity-re-title">' + ctx.icon('book-open', { size: 14 }) + '<span>' + t('panelTitle') + '</span></div>' +
        '<button type="button" class="mavity-re-close" data-action="close" title="' + t('close') + '">' + ctx.icon('close', { size: 13 }) + '</button>' +
      '</div>' +
      '<div class="mavity-re-section">' +
        '<div class="mavity-re-label">' + t('layoutSection') + '</div>' +
        '<div class="mavity-re-presets">' +
          '<button type="button" class="mavity-re-chip' + (st.chatWidthPx === 660 ? ' mavity-active' : '') + '" data-width="660">' + t('widthPresetNarrow') + '</button>' +
          '<button type="button" class="mavity-re-chip' + (st.chatWidthPx === 768 ? ' mavity-active' : '') + '" data-width="768">' + t('widthPresetDefault') + '</button>' +
          '<button type="button" class="mavity-re-chip' + (st.chatWidthPx === 1080 ? ' mavity-active' : '') + '" data-width="1080">' + t('widthPresetWide') + '</button>' +
          '<button type="button" class="mavity-re-chip' + (st.chatWidthPx === 0 ? ' mavity-active' : '') + '" data-width="0">' + t('widthPresetFull') + '</button>' +
        '</div>' +
        '<div class="mavity-re-slider-row">' +
          '<input type="range" class="mavity-slider" min="600" max="1400" step="20" data-slider="chatWidthPx" value="' + sliderWidthVal + '" style="--mavity-pct:' + sliderPct(sliderWidthVal, 600, 1400) + '" />' +
          '<span class="mavity-re-val" data-val="chatWidthPx">' + widthLabel + '</span>' +
        '</div>' +
      '</div>' +
      '<div class="mavity-re-section">' +
        '<div class="mavity-re-label">' + t('typographySection') + '</div>' +
        '<div class="mavity-re-field">' +
          '<span>' + t('fontFamily') + '</span>' +
          '<select class="mavity-re-select" data-select="fontPreset">' +
            opt('default', st.fontPreset, t('font.default')) +
            opt('wenkai', st.fontPreset, t('font.wenkai')) +
            opt('serif', st.fontPreset, t('font.serif')) +
            opt('sans', st.fontPreset, t('font.sans')) +
            opt('mono', st.fontPreset, t('font.mono')) +
          '</select>' +
        '</div>' +
        '<input type="text" class="mavity-re-input" data-input="customFont" placeholder="' + t('customFontPlaceholder') + '" value="' + (st.customFont || '').replace(/"/g, '&quot;') + '" />' +
        '<div class="mavity-re-slider-row">' +
          '<span>' + t('fontSize') + '</span>' +
          '<input type="range" class="mavity-slider" min="12" max="20" step="1" data-slider="fontSizePx" value="' + st.fontSizePx + '" style="--mavity-pct:' + sliderPct(st.fontSizePx, 12, 20) + '" />' +
          '<span class="mavity-re-val" data-val="fontSizePx">' + st.fontSizePx + 'px</span>' +
        '</div>' +
        '<div class="mavity-re-slider-row">' +
          '<span>' + t('lineHeight') + '</span>' +
          '<input type="range" class="mavity-slider" min="1.35" max="2.1" step="0.05" data-slider="lineHeight" value="' + st.lineHeight + '" style="--mavity-pct:' + sliderPct(st.lineHeight, 1.35, 2.1) + '" />' +
          '<span class="mavity-re-val" data-val="lineHeight">' + st.lineHeight.toFixed(2) + '</span>' +
        '</div>' +
      '</div>' +
      '<div class="mavity-re-section">' +
        '<div class="mavity-re-label">' + t('blocksSection') + '</div>' +
        '<div class="mavity-re-toggle-row">' +
          '<span>' + t('collapseCode') + '</span>' +
          '<button type="button" class="mavity-cc-switch' + (st.collapseLongCode ? ' mavity-on' : '') + '" data-toggle="collapseLongCode"></button>' +
        '</div>' +
        '<div class="mavity-re-toggle-row">' +
          '<span>' + t('hideToolLogs') + '</span>' +
          '<button type="button" class="mavity-cc-switch' + (st.compactToolLogs ? ' mavity-on' : '') + '" data-toggle="compactToolLogs"></button>' +
        '</div>' +
      '</div>' +
      '<div class="mavity-re-footer">' +
        '<span>' + t('savedHint') + '</span>' +
        '<button type="button" class="mavity-re-btn" data-action="reset">' + ctx.icon('reset', { size: 12 }) + '<span>' + t('reset') + '</span></button>' +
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

    const resetBtn = ev.target.closest('[data-action="reset"]');
    if (resetBtn) {
      st = Object.assign({}, DEFAULT_STATE);
      saveState(cfg.storageKey, st);
      applyReadingStyles();
      renderPanel();
      return;
    }

    const widthBtn = ev.target.closest('[data-width]');
    if (widthBtn) {
      st.chatWidthPx = Number(widthBtn.getAttribute('data-width'));
      saveState(cfg.storageKey, st);
      applyReadingStyles();
      renderPanel();
      return;
    }

    const toggleBtn = ev.target.closest('[data-toggle]');
    if (toggleBtn) {
      const key = toggleBtn.getAttribute('data-toggle');
      st[key] = !st[key];
      if (key === 'collapseLongCode' && !st[key]) {
        document.querySelectorAll('[data-mavity-expanded="true"]').forEach((el) => el.removeAttribute('data-mavity-expanded'));
      }
      saveState(cfg.storageKey, st);
      applyReadingStyles();
      renderPanel();
    }
  });

  panel.addEventListener('input', (ev) => {
    const slider = ev.target.getAttribute('data-slider');
    if (slider) {
      const val = parseFloat(ev.target.value);
      if (!Number.isFinite(val)) return;
      const min = parseFloat(ev.target.min);
      const max = parseFloat(ev.target.max);
      ev.target.style.setProperty('--mavity-pct', sliderPct(val, min, max));
      st[slider] = val;
      const valEl = panel.querySelector('[data-val="' + slider + '"]');
      if (valEl) {
        valEl.textContent = slider === 'lineHeight' ? val.toFixed(2) : val + 'px';
      }
      applyReadingStyles();
      return;
    }

    const inp = ev.target.getAttribute('data-input');
    if (inp === 'customFont') {
      st.customFont = ev.target.value;
      applyReadingStyles();
    }
  });

  panel.addEventListener('change', (ev) => {
    const sel = ev.target.getAttribute('data-select');
    if (sel === 'fontPreset') {
      st.fontPreset = ev.target.value;
      st.customFont = '';
      saveState(cfg.storageKey, st);
      applyReadingStyles();
      renderPanel();
      return;
    }
    if (ev.target.getAttribute('data-slider') || ev.target.getAttribute('data-input')) {
      saveState(cfg.storageKey, st);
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
  applyReadingStyles();

  window.__MAVITY_READING__ = {
    open: () => setOpen(true),
    close: () => setOpen(false),
    toggle: () => setOpen(!panelOpen),
    setOptions(patch) {
      Object.assign(st, patch || {});
      saveState(cfg.storageKey, st);
      applyReadingStyles();
      if (panelOpen) renderPanel();
    },
    reset() {
      st = Object.assign({}, DEFAULT_STATE);
      saveState(cfg.storageKey, st);
      applyReadingStyles();
      if (panelOpen) renderPanel();
    }
  };

  instance = {
    cleanup() {
      document.removeEventListener('click', onPreClick);
      document.removeEventListener('click', onDocumentClick);
      panel.remove();
      setDynamicCss('');
      document.documentElement.removeAttribute('data-mavity-collapse-code');
      document.documentElement.removeAttribute('data-mavity-compact-tools');
      document.querySelectorAll('[data-mavity-expanded="true"]').forEach((el) => el.removeAttribute('data-mavity-expanded'));
      delete window.__MAVITY_READING__;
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
  name: 'reading-enhancer',
  mount,
  unmount
};
