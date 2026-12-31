/**
 * Mavity — A modular enhancement toolkit for Antigravity
 * Copyright (c) 2026 凯风 / kaifeng (Skye-K). All Rights Reserved.
 * Licensed under Mavity Personal Non-Commercial License. See LICENSE file.
 */

'use strict';

const { THEMES, WALLPAPERS } = require('./presets.js');
const { MESSAGES } = require('./i18n.js');

const DEFAULT_CONFIG = {
  storageKey: 'mavity:theme-studio:state',
  bridgeUrl: 'http://127.0.0.1:37821',
  syncThirdPartyPlugins: true,
  defaultTheme: 'native',
  defaultWallpaper: 'none',
  defaultCustomWallpaper: '',
  defaultGlassOpacity: 0.82,
  defaultBlurPx: 0,
  defaultScrimOpacity: 0.16,
  showFloatingButton: true
};

const DYNAMIC_STYLE_ID = 'mavity-theme-studio-vars';

function loadState(storageKey, cfg) {
  const defaults = {
    themeId: cfg.defaultTheme || 'native',
    colorMode: 'auto', // 'auto' | 'light' | 'dark'
    wallpaperId: cfg.defaultWallpaper || 'none',
    customWallpaper: cfg.defaultCustomWallpaper || '',
    customWallpaperType: 'image', // 'image' | 'video'
    wallpaperPosition: 'center', // 'top' | 'center' | 'bottom'
    wallpaperSetAt: 0,
    wallpaperSavedKey: '',
    screensaverIdleMin: 3, // 0 = off, or idle minutes (1 / 3 / 5 / 10)
    glassOpacity: Number.isFinite(cfg.defaultGlassOpacity) ? cfg.defaultGlassOpacity : 0.82,
    blurPx: Number.isFinite(cfg.defaultBlurPx) ? cfg.defaultBlurPx : 0,
    scrimOpacity: Number.isFinite(cfg.defaultScrimOpacity) ? cfg.defaultScrimOpacity : 0.16
  };
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return Object.assign({}, defaults, parsed || {});
  } catch (_) {
    return defaults;
  }
}

function saveState(storageKey, st, bridgeUrl) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(st));
  } catch (err) {
    console.warn('[Mavity][theme-studio] Failed to save state to localStorage (image may be too large):', err);
  }
  if (bridgeUrl) {
    try {
      const compact = {
        themeId: st.themeId,
        colorMode: st.colorMode,
        wallpaperId: st.wallpaperId,
        customWallpaper: typeof st.customWallpaper === 'string' && !st.customWallpaper.startsWith('data:') ? st.customWallpaper : '',
        customWallpaperType: st.customWallpaperType,
        wallpaperPosition: st.wallpaperPosition || 'center',
        wallpaperSetAt: Number(st.wallpaperSetAt) || 0,
        wallpaperSavedKey: String(st.wallpaperSavedKey || ''),
        screensaverIdleMin: Number.isFinite(Number(st.screensaverIdleMin)) ? Number(st.screensaverIdleMin) : 3,
        glassOpacity: st.glassOpacity,
        blurPx: st.blurPx,
        scrimOpacity: st.scrimOpacity
      };
      fetch(bridgeUrl + '/api/theme/state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(compact)
      }).catch(() => {});
    } catch (_) {}
  }
}

/**
 * Compress a local image File to a reasonable JPEG/WebP data URL so it fits comfortably in localStorage.
 */
function readAndCompressImage(file, maxDim = 1920, quality = 0.86) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        let w = img.naturalWidth || img.width;
        let h = img.naturalHeight || img.height;
        if (w > maxDim || h > maxDim) {
          const ratio = Math.min(maxDim / w, maxDim / h);
          w = Math.round(w * ratio);
          h = Math.round(h * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx2d = canvas.getContext('2d');
        ctx2d.drawImage(img, 0, 0, w, h);
        try {
          resolve(canvas.toDataURL('image/jpeg', quality));
        } catch (e) {
          resolve(String(reader.result));
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function compressImageElement(img, maxDim = 1920, quality = 0.86) {
  try {
    let w = img.naturalWidth || img.width;
    let h = img.naturalHeight || img.height;
    if (!w || !h) return img.currentSrc || img.src;
    if (w > maxDim || h > maxDim) {
      const ratio = Math.min(maxDim / w, maxDim / h);
      w = Math.round(w * ratio);
      h = Math.round(h * ratio);
    }
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    canvas.getContext('2d').drawImage(img, 0, 0, w, h);
    return canvas.toDataURL('image/jpeg', quality);
  } catch (_) {
    return img.currentSrc || img.src;
  }
}

function isEligibleChatImage(img) {
  if (!img || img.tagName !== 'IMG') return false;
  if (img.closest('#mavity-theme-panel, #mavity-wallpaper-layer, #mavity-theme-fab, #mavity-status-badge')) {
    return false;
  }
  const src = img.currentSrc || img.src || '';
  if (!src || src.startsWith('data:image/svg')) return false;
  const rect = img.getBoundingClientRect();
  if (rect.width < 140 || rect.height < 100) return false;
  if (img.naturalWidth && img.naturalHeight && (img.naturalWidth < 180 || img.naturalHeight < 120)) {
    return false;
  }
  return true;
}

function collectChatImages(limit = 8) {
  const imgs = Array.from(document.querySelectorAll('img')).filter(isEligibleChatImage);
  const seen = new Set();
  const result = [];
  for (let i = imgs.length - 1; i >= 0 && result.length < limit; i--) {
    const img = imgs[i];
    const src = img.currentSrc || img.src;
    if (seen.has(src)) continue;
    seen.add(src);
    result.push({ src, img });
  }
  return result;
}

function detectNativeIsDark() {
  const cls = (document.body && document.body.className) || '';
  if (cls.includes('theme-dark')) return true;
  if (cls.includes('theme-light')) return false;
  const scheme = getComputedStyle(document.documentElement).colorScheme || '';
  return scheme.includes('dark');
}

const wpLumaCache = new Map();
const wpLumaPending = new Set();

function getWpLumaKey(src) {
  const s = String(src || '');
  return s.length > 160 ? (s.slice(0, 120) + ':' + s.length + ':' + s.slice(-24)) : s;
}

/**
 * Sample average perceived luminance (0..255) of an image wallpaper on a tiny 24x24 canvas.
 * Returns cached value synchronously if available, or triggers onLoaded(luma) asynchronously.
 */
function sampleWallpaperLuminance(src, onLoaded) {
  if (!src) return null;
  const key = getWpLumaKey(src);
  if (wpLumaCache.has(key)) return wpLumaCache.get(key);
  if (wpLumaPending.has(key)) return null;
  wpLumaPending.add(key);

  const img = new Image();
  if (/^https?:\/\//i.test(src)) {
    img.crossOrigin = 'anonymous';
  }
  img.onload = () => {
    wpLumaPending.delete(key);
    try {
      const c = document.createElement('canvas');
      c.width = 24;
      c.height = 24;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, 0, 0, 24, 24);
      const data = g.getImageData(0, 0, 24, 24).data;
      let total = 0;
      let count = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] < 20) continue;
        total += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        count++;
      }
      const luma = count > 0 ? Math.round(total / count) : null;
      wpLumaCache.set(key, luma);
      if (typeof onLoaded === 'function' && luma !== null) onLoaded(luma);
    } catch (_) {
      wpLumaCache.set(key, null);
    }
  };
  img.onerror = () => {
    wpLumaPending.delete(key);
    wpLumaCache.set(key, null);
  };
  img.src = src;
  return null;
}

const DARK_PRESET_WALLPAPERS = new Set(['deep-ocean', 'starlight-blue']);

let instance = null;

function mount(ctx) {
  const cfg = Object.assign({}, DEFAULT_CONFIG, ctx.config || {});
  const t = ctx.createTranslator(MESSAGES);
  let st = loadState(cfg.storageKey, cfg);
  let panelOpen = false;
  let bridgeHydrated = false;
  try { bridgeHydrated = Boolean(localStorage.getItem(cfg.storageKey)); } catch (_) {}

  // 1. Wallpaper layer
  let wpLayer = document.getElementById('mavity-wallpaper-layer');
  if (!wpLayer) {
    wpLayer = document.createElement('div');
    wpLayer.id = 'mavity-wallpaper-layer';
    wpLayer.innerHTML =
      '<div class="mavity-wp-media"></div>' +
      '<video class="mavity-wp-video" autoplay loop muted playsinline></video>' +
      '<div class="mavity-wp-scrim"></div>';
    document.body.prepend(wpLayer);
  }
  const wpMedia = wpLayer.querySelector('.mavity-wp-media');
  let wpVideo = wpLayer.querySelector('.mavity-wp-video');
  if (!wpVideo) {
    wpVideo = document.createElement('video');
    wpVideo.className = 'mavity-wp-video';
    wpVideo.autoplay = true;
    wpVideo.loop = true;
    wpVideo.muted = true;
    wpVideo.playsInline = true;
    wpLayer.insertBefore(wpVideo, wpLayer.querySelector('.mavity-wp-scrim'));
  }

  // 2. Dynamic CSS variable stylesheet
  function setDynamicCss(cssText) {
    let styleEl = document.querySelector('style[data-mavity-style="' + DYNAMIC_STYLE_ID + '"]');
    if (!cssText) {
      if (styleEl) styleEl.remove();
      return;
    }
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.setAttribute('data-mavity-style', DYNAMIC_STYLE_ID);
      (document.head || document.documentElement).appendChild(styleEl);
    }
    styleEl.textContent = cssText;
  }

  function isVideoUrl(url) {
    return /\.(mp4|webm|mov)(\?|#|$)/i.test(String(url || ''));
  }

  let detectedWpLuma = null;
  let lastAutoContrastTone = null; // 'dark' | 'light' | null

  function resolveWallpaperInfo() {
    if (st.wallpaperId === 'custom' && st.customWallpaper) {
      const isVid = st.customWallpaperType === 'video' || isVideoUrl(st.customWallpaper);
      if (isVid) {
        return { active: true, kind: 'video', src: st.customWallpaper };
      }
      const escaped = st.customWallpaper.replace(/"/g, '\\"');
      return { active: true, kind: 'image', src: st.customWallpaper, css: 'url("' + escaped + '")' };
    }
    const preset = WALLPAPERS.find((w) => w.id === st.wallpaperId);
    if (!preset || preset.type === 'none') return { active: false, kind: 'none', css: 'none' };
    return { active: true, kind: preset.type === 'live' ? 'live' : 'gradient', id: preset.id, css: preset.css };
  }

  function applyThemeAndWallpaper() {
    const html = document.documentElement;
    const theme = THEMES.find((t) => t.id === st.themeId) || THEMES[0];
    const modeOverride = st.colorMode === 'light' || st.colorMode === 'dark' ? st.colorMode : 'auto';
    const wpInfo = resolveWallpaperInfo();
    const hasWallpaper = wpInfo.active;

    // Auto-detect wallpaper brightness so a dark photo in Light mode never produces invisible black text
    detectedWpLuma = null;
    lastAutoContrastTone = null;
    if (hasWallpaper) {
      if (wpInfo.kind === 'image' && wpInfo.src) {
        detectedWpLuma = sampleWallpaperLuminance(wpInfo.src, () => {
          applyThemeAndWallpaper();
          if (panelOpen) renderPanel();
        });
      } else if (wpInfo.id && DARK_PRESET_WALLPAPERS.has(wpInfo.id)) {
        detectedWpLuma = 42;
      }
    }

    const baseMode = theme.mode === 'dark' || (theme.mode === 'auto' && detectNativeIsDark()) ? 'dark' : 'light';
    const autoDarkFromWallpaper = modeOverride === 'auto' && hasWallpaper && detectedWpLuma !== null && detectedWpLuma < 122;
    if (modeOverride === 'auto' && hasWallpaper && detectedWpLuma !== null) {
      lastAutoContrastTone = detectedWpLuma < 122 ? 'dark' : 'light';
    }
    const effectiveMode = modeOverride !== 'auto'
      ? modeOverride
      : (autoDarkFromWallpaper ? 'dark' : baseMode);

    // Update wallpaper layer (supports static image, animated GIF, live CSS gradient, and hardware-decoded MP4/WebM video)
    if (hasWallpaper) {
      html.setAttribute('data-mavity-wallpaper-active', 'true');
      wpLayer.classList.add('mavity-wp-active');
      wpLayer.style.setProperty('--mavity-wp-blur', st.blurPx + 'px');
      const posMap = { top: '50% 18%', center: '50% 50%', bottom: '50% 82%' };
      wpLayer.style.setProperty('--mavity-wp-position', posMap[st.wallpaperPosition] || '50% 50%');
      const scrimRgb = effectiveMode === 'dark' ? '8, 10, 16' : '250, 251, 253';
      wpLayer.style.setProperty('--mavity-wp-scrim', 'rgba(' + scrimRgb + ', ' + st.scrimOpacity + ')');

      if (wpInfo.kind === 'video') {
        wpMedia.style.backgroundImage = 'none';
        wpMedia.classList.remove('mavity-wp-live');
        if (wpVideo.getAttribute('data-src') !== wpInfo.src) {
          wpVideo.setAttribute('data-src', wpInfo.src);
          wpVideo.src = wpInfo.src;
        }
        wpVideo.classList.add('mavity-wp-video-active');
        if (!document.hidden) {
          wpVideo.play().catch(() => {});
        }
      } else {
        wpVideo.classList.remove('mavity-wp-video-active');
        wpVideo.pause();
        wpMedia.style.backgroundImage = wpInfo.css;
        wpMedia.classList.toggle('mavity-wp-live', wpInfo.kind === 'live');
      }
    } else {
      html.removeAttribute('data-mavity-wallpaper-active');
      wpLayer.classList.remove('mavity-wp-active');
      wpMedia.style.backgroundImage = 'none';
      wpMedia.classList.remove('mavity-wp-live');
      wpVideo.classList.remove('mavity-wp-video-active');
      wpVideo.pause();
    }

    // Build CSS variable overrides
    const declarations = [];
    const alpha = Math.min(0.96, Math.max(0.2, Number(st.glassOpacity) || 0.78));
    const sidebarAlpha = Math.min(0.96, Math.max(0.25, alpha - 0.06));
    const cardAlpha = Math.min(0.96, Math.max(0.42, alpha + 0.08));
    const contentGlassAlpha = Number(Math.min(0.86, Math.max(0.22, alpha * 0.56)).toFixed(2));
    const sidebarTintAlpha = Number(Math.min(0.56, Math.max(0.10, alpha * 0.36)).toFixed(2));
    const glassBlurPx = Math.round(8 + alpha * 10);
    const scrimBlurPx = Math.round(4 + alpha * 8);

    const modeFlipped = (modeOverride !== 'auto' || autoDarkFromWallpaper) && theme.vars && theme.mode !== effectiveMode;
    const fallbackDarkVars = {
      '--background': '#14161d',
      '--content': '#14161d',
      '--shell': '#101218',
      '--sidebar': '#101218',
      '--card': '#1b1e28',
      '--card-border': 'rgba(255, 255, 255, 0.11)',
      '--border': 'rgba(255, 255, 255, 0.09)',
      '--foreground': '#eef0f6',
      '--secondary': 'rgba(255, 255, 255, 0.08)',
      '--secondary-foreground': '#d0d5e2',
      '--muted': 'rgba(255, 255, 255, 0.06)',
      '--muted-foreground': '#9aa2b8',
      '--placeholder': '#7a8298',
      '--link': '#7dd3fc',
      '--glass': '#1b1e28',
      '--onyx-frame': '#111319',
      '--onyx-raised': '#212532',
      '--onyx-key': '#212532',
      '--ag-host-chat-bg': '#14161d'
    };
    const fallbackLightVars = {
      '--background': '#f8f9fb',
      '--content': '#f8f9fb',
      '--shell': '#f1f3f6',
      '--sidebar': '#f1f3f6',
      '--card': '#ffffff',
      '--card-border': 'rgba(15, 23, 42, 0.08)',
      '--border': 'rgba(15, 23, 42, 0.07)',
      '--foreground': '#18181b',
      '--secondary': 'rgba(15, 23, 42, 0.05)',
      '--secondary-foreground': '#3f3f46',
      '--muted': 'rgba(15, 23, 42, 0.04)',
      '--muted-foreground': '#71717a',
      '--placeholder': '#9ca3af',
      '--glass': '#ffffff',
      '--onyx-frame': '#f1f3f6',
      '--onyx-raised': '#ffffff',
      '--onyx-key': '#ffffff',
      '--ag-host-chat-bg': '#f8f9fb'
    };

    if (theme.vars || modeOverride !== 'auto' || autoDarkFromWallpaper) {
      html.setAttribute('data-mavity-theme-active', theme.vars ? theme.id : ('override-' + effectiveMode));
      html.setAttribute('data-mavity-theme-mode', effectiveMode);
      declarations.push('color-scheme: ' + effectiveMode + ' !important;');

      const mergedVars = Object.assign(
        {},
        theme.vars || {},
        (!theme.vars || modeFlipped) ? (effectiveMode === 'dark' ? fallbackDarkVars : fallbackLightVars) : {}
      );
      // Preserve theme accent colors (--primary, --link) even when flipping light <-> dark
      if (theme.vars) {
        if (theme.vars['--primary']) mergedVars['--primary'] = theme.vars['--primary'];
        if (theme.vars['--primary-foreground']) mergedVars['--primary-foreground'] = theme.vars['--primary-foreground'];
        if (theme.vars['--link'] && !modeFlipped) mergedVars['--link'] = theme.vars['--link'];
      }

      for (const [k, v] of Object.entries(mergedVars)) {
        declarations.push(k + ': ' + v + ' !important;');
      }
      declarations.push('--mavity-surface-solid: ' + (mergedVars['--background'] || mergedVars['--card'] || '#ffffff') + ' !important;');

      // Unify common third-party Antigravity plugin CSS tokens in main DOM
      if (cfg.syncThirdPartyPlugins !== false) {
        declarations.push('--ag-pt-bg-card: ' + (mergedVars['--card'] || 'var(--card)') + ' !important;');
        declarations.push('--ag-pt-bg-elev: ' + (mergedVars['--onyx-raised'] || 'var(--card)') + ' !important;');
        declarations.push('--ag-pt-bg-input: ' + (mergedVars['--onyx-raised'] || 'var(--card)') + ' !important;');
        declarations.push('--ag-pt-border: ' + (mergedVars['--border'] || 'var(--border)') + ' !important;');
        declarations.push('--ag-pt-border-strong: ' + (mergedVars['--card-border'] || 'var(--card-border)') + ' !important;');
        declarations.push('--ag-pt-text-1: ' + (mergedVars['--foreground'] || 'var(--foreground)') + ' !important;');
        declarations.push('--ag-pt-text-2: ' + (mergedVars['--secondary-foreground'] || 'var(--secondary-foreground)') + ' !important;');
        declarations.push('--ag-pt-text-3: ' + (mergedVars['--muted-foreground'] || 'var(--muted-foreground)') + ' !important;');
        declarations.push('--ag-hs-surface: ' + (mergedVars['--card'] || 'var(--card)') + ' !important;');
        declarations.push('--t-accent: ' + (mergedVars['--primary'] || 'var(--primary)') + ' !important;');
        declarations.push('--t-text: ' + (mergedVars['--foreground'] || 'var(--foreground)') + ' !important;');
        declarations.push('--t-badge-bg: color-mix(in srgb, ' + (mergedVars['--primary'] || '#2f75c3') + ' 14%, transparent) !important;');
        declarations.push('--t-cap-bg: ' + (mergedVars['--muted'] || 'var(--muted)') + ' !important;');
      }

      if (hasWallpaper) {
        const surfRgb = (!modeFlipped && theme.surfaceRgb) ? theme.surfaceRgb : (effectiveMode === 'dark' ? '16, 18, 25' : '248, 249, 251');
        const sideRgb = (!modeFlipped && theme.sidebarRgb) ? theme.sidebarRgb : (effectiveMode === 'dark' ? '13, 15, 21' : '243, 245, 248');
        const cardRgb = (!modeFlipped && theme.cardRgb) ? theme.cardRgb : (effectiveMode === 'dark' ? '26, 29, 39' : '255, 255, 255');
        const fullVeilAlpha = Number(Math.min(0.88, Math.max(0.14, contentGlassAlpha * 0.78 + Number(st.scrimOpacity || 0) * 0.7)).toFixed(2));
        wpLayer.style.setProperty('--mavity-wp-scrim', 'rgba(' + surfRgb + ', ' + fullVeilAlpha + ')');
        wpLayer.style.setProperty('--mavity-wp-scrim-blur', scrimBlurPx + 'px');
        declarations.push('--background: transparent !important;');
        declarations.push('--shell: transparent !important;');
        declarations.push('--content: rgba(' + surfRgb + ', ' + alpha + ') !important;');
        declarations.push('--ag-host-chat-bg: rgba(' + surfRgb + ', ' + alpha + ') !important;');
        declarations.push('--sidebar: rgba(' + sideRgb + ', ' + sidebarAlpha + ') !important;');
        declarations.push('--onyx-frame: rgba(' + sideRgb + ', ' + sidebarAlpha + ') !important;');
        declarations.push('--card: rgba(' + cardRgb + ', ' + cardAlpha + ') !important;');
        declarations.push('--glass: rgba(' + cardRgb + ', ' + cardAlpha + ') !important;');
        declarations.push('--mavity-wp-sidebar-bg: rgba(' + sideRgb + ', ' + sidebarTintAlpha + ') !important;');
        declarations.push('--mavity-wp-glass-blur: ' + glassBlurPx + 'px !important;');
        declarations.push('--mavity-wp-border: ' + (effectiveMode === 'dark' ? 'rgba(255, 255, 255, 0.10)' : 'rgba(15, 23, 42, 0.08)') + ' !important;');
      }
    } else if (hasWallpaper) {
      html.setAttribute('data-mavity-theme-active', 'native-wallpaper');
      html.setAttribute('data-mavity-theme-mode', effectiveMode);
      const isDark = effectiveMode === 'dark';
      const surfRgb = isDark ? '16, 18, 25' : '252, 253, 255';
      const sideRgb = isDark ? '13, 15, 21' : '246, 248, 251';
      const fullVeilAlpha = Number(Math.min(0.88, Math.max(0.14, contentGlassAlpha * 0.78 + Number(st.scrimOpacity || 0) * 0.7)).toFixed(2));
      wpLayer.style.setProperty('--mavity-wp-scrim', 'rgba(' + surfRgb + ', ' + fullVeilAlpha + ')');
      wpLayer.style.setProperty('--mavity-wp-scrim-blur', scrimBlurPx + 'px');
      declarations.push('--mavity-surface-solid: ' + (isDark ? '#181a20' : '#ffffff') + ' !important;');
      declarations.push('--background: transparent !important;');
      declarations.push('--shell: transparent !important;');
      declarations.push('--content: rgba(' + surfRgb + ', ' + alpha + ') !important;');
      declarations.push('--ag-host-chat-bg: rgba(' + surfRgb + ', ' + alpha + ') !important;');
      declarations.push('--sidebar: rgba(' + sideRgb + ', ' + sidebarAlpha + ') !important;');
      declarations.push('--onyx-frame: rgba(' + sideRgb + ', ' + sidebarAlpha + ') !important;');
      declarations.push('--card: rgba(' + surfRgb + ', ' + cardAlpha + ') !important;');
      declarations.push('--glass: rgba(' + surfRgb + ', ' + cardAlpha + ') !important;');
      declarations.push('--mavity-wp-sidebar-bg: rgba(' + sideRgb + ', ' + sidebarTintAlpha + ') !important;');
      declarations.push('--mavity-wp-glass-blur: ' + glassBlurPx + 'px !important;');
      declarations.push('--mavity-wp-border: ' + (isDark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(15, 23, 42, 0.08)') + ' !important;');
    } else {
      html.removeAttribute('data-mavity-theme-active');
      html.removeAttribute('data-mavity-theme-mode');
    }

    if (declarations.length > 0) {
      setDynamicCss('html[data-mavity-theme-active] {\n  ' + declarations.join('\n  ') + '\n}');
    } else {
      setDynamicCss('');
    }

    syncBrowserHoleCutout();

    // Immediately notify Desktop Dynamic Island so its accent & surface match the new theme
    if (window.__MAVITY_ISLAND__ && typeof window.__MAVITY_ISLAND__.syncTheme === 'function') {
      window.__MAVITY_ISLAND__.syncTheme();
    }
    if (cfg.bridgeUrl && bridgeHydrated) {
      saveState(cfg.storageKey, st, cfg.bridgeUrl);
    }

    // Sync active theme to cross-origin plugin:// iframes via local Mavity CDP bridge
    if (cfg.syncThirdPartyPlugins !== false && cfg.bridgeUrl) {
      const iframeCss = theme.vars
        ? ':root, html, body {\n  ' + declarations.join('\n  ') + '\n}\nhtml, body {\n  background-color: var(--background) !important;\n  color: var(--foreground) !important;\n}'
        : '';
      fetch(cfg.bridgeUrl + '/api/theme/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          active: Boolean(theme.vars),
          themeId: theme.id,
          mode: theme.mode,
          cssText: iframeCss
        })
      }).catch(() => {});
    }
  }

  // 3. Build Floating Button & Theme Studio Panel
  const fab = document.createElement('div');
  fab.id = 'mavity-theme-fab';
  fab.title = t('fabTooltip');
  fab.innerHTML = ctx.icon('palette', { size: 12 }) + '<span>' + t('fabLabel') + '</span>';
  if (!cfg.showFloatingButton) fab.style.display = 'none';

  const panel = document.createElement('div');
  panel.id = 'mavity-theme-panel';

  const fileInput = document.createElement('input');
  fileInput.type = 'file';
  fileInput.accept = 'image/*,video/mp4,video/webm';
  fileInput.style.display = 'none';

  // Floating hover action over chat-generated images (non-destructive: lives on document.body)
  const imgActionBtn = document.createElement('button');
  imgActionBtn.id = 'mavity-img-wp-action';
  imgActionBtn.type = 'button';
  imgActionBtn.innerHTML = ctx.icon('image', { size: 12 }) + '<span>' + t('setAsWallpaper') + '</span>';

  let hoveredImg = null;
  let hideActionTimer = null;

  function positionImgAction(img) {
    const rect = img.getBoundingClientRect();
    if (rect.width < 140 || rect.height < 100 || rect.bottom < 0 || rect.top > window.innerHeight) {
      imgActionBtn.classList.remove('mavity-visible');
      return;
    }
    imgActionBtn.classList.add('mavity-visible');
    const btnRect = imgActionBtn.getBoundingClientRect();
    const left = Math.max(8, Math.min(window.innerWidth - btnRect.width - 8, rect.right - btnRect.width - 10));
    const top = Math.max(8, Math.min(window.innerHeight - btnRect.height - 8, rect.top + 10));
    imgActionBtn.style.left = Math.round(left) + 'px';
    imgActionBtn.style.top = Math.round(top) + 'px';
  }

  const ONE_DAY_MS = 24 * 60 * 60 * 1000;
  let savedWallpapers = [];
  let autoSaveInFlight = false;

  // If user already has a custom wallpaper set from before this update, start its 24h clock now
  if (st.wallpaperId === 'custom' && st.customWallpaper && !st.wallpaperSetAt) {
    st.wallpaperSetAt = Date.now();
    saveState(cfg.storageKey, st, cfg.bridgeUrl);
  }

  function fetchSavedWallpapers() {
    if (!cfg.bridgeUrl) return Promise.resolve([]);
    return fetch(cfg.bridgeUrl + '/api/wallpaper/saved')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && data.ok && Array.isArray(data.items)) {
          savedWallpapers = data.items;
          if (panelOpen) renderPanel();
        }
        return savedWallpapers;
      })
      .catch(() => savedWallpapers);
  }

  function saveWallpaperToVault(src, mediaType, position, usedMs) {
    if (!cfg.bridgeUrl || !src) return Promise.resolve(false);
    const key = getWpLumaKey(src);
    if (autoSaveInFlight) return Promise.resolve(false);
    autoSaveInFlight = true;
    return fetch(cfg.bridgeUrl + '/api/wallpaper/saved', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        src,
        mediaType: mediaType === 'video' ? 'video' : 'image',
        position: position || 'center',
        usedMs: Number(usedMs) || ONE_DAY_MS
      })
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        autoSaveInFlight = false;
        if (data && data.ok) {
          if (Array.isArray(data.items)) savedWallpapers = data.items;
          if (getWpLumaKey(st.customWallpaper) === key) {
            st.wallpaperSavedKey = key;
            saveState(cfg.storageKey, st, cfg.bridgeUrl);
          }
          if (panelOpen) renderPanel();
          return true;
        }
        return false;
      })
      .catch(() => {
        autoSaveInFlight = false;
        return false;
      });
  }

  function maybeAutoSaveWallpaper(forceCheck) {
    if (!cfg.bridgeUrl) return;
    if (st.wallpaperId !== 'custom' || !st.customWallpaper) return;
    if (/\/api\/wallpaper\/saved\//i.test(st.customWallpaper)) return;
    const setAt = Number(st.wallpaperSetAt) || 0;
    if (!setAt) return;
    const elapsed = Date.now() - setAt;
    if (elapsed < ONE_DAY_MS) return;
    const curKey = getWpLumaKey(st.customWallpaper);
    if (!forceCheck && st.wallpaperSavedKey === curKey) return;
    if (st.wallpaperSavedKey === curKey) return;
    saveWallpaperToVault(st.customWallpaper, st.customWallpaperType, st.wallpaperPosition, elapsed);
  }

  function setCustomWallpaper(src, mediaType, opts) {
    // Before replacing, silently archive the previous wallpaper if it was used >= 24h
    maybeAutoSaveWallpaper(true);
    st.customWallpaper = src;
    st.customWallpaperType = mediaType === 'video' ? 'video' : 'image';
    st.wallpaperId = 'custom';
    if (opts && opts.fromSaved) {
      st.wallpaperSavedKey = getWpLumaKey(src);
      st.wallpaperSetAt = Date.now();
      if (opts.position) st.wallpaperPosition = opts.position;
    } else {
      st.wallpaperSetAt = Date.now();
      st.wallpaperSavedKey = '';
    }
    saveState(cfg.storageKey, st, cfg.bridgeUrl);
    applyThemeAndWallpaper();
    if (panelOpen) renderPanel();
  }

  function applyImageElementAsWallpaper(img) {
    const src = compressImageElement(img);
    if (!src) return false;
    setCustomWallpaper(src, 'image');
    return true;
  }

  imgActionBtn.addEventListener('mouseenter', () => {
    clearTimeout(hideActionTimer);
  });

  imgActionBtn.addEventListener('mouseleave', () => {
    hideActionTimer = setTimeout(() => {
      hoveredImg = null;
      imgActionBtn.classList.remove('mavity-visible');
    }, 150);
  });

  imgActionBtn.addEventListener('click', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    if (!hoveredImg) return;
    if (applyImageElementAsWallpaper(hoveredImg)) {
      const labelSpan = imgActionBtn.querySelector('span');
      if (labelSpan) {
        labelSpan.textContent = t('wallpaperApplied');
        setTimeout(() => {
          labelSpan.textContent = t('setAsWallpaper');
        }, 1200);
      }
    }
  });

  function onPointerOver(ev) {
    const target = ev.target;
    if (target === imgActionBtn || imgActionBtn.contains(target)) {
      clearTimeout(hideActionTimer);
      return;
    }
    const img = target && target.tagName === 'IMG' ? target : null;
    if (img && isEligibleChatImage(img)) {
      clearTimeout(hideActionTimer);
      hoveredImg = img;
      positionImgAction(img);
    } else if (hoveredImg) {
      clearTimeout(hideActionTimer);
      hideActionTimer = setTimeout(() => {
        hoveredImg = null;
        imgActionBtn.classList.remove('mavity-visible');
      }, 180);
    }
  }
  document.addEventListener('mouseover', onPointerOver, true);

  function sliderPct(val, min, max) {
    const p = ((Number(val) - min) / (max - min)) * 100;
    return Math.max(0, Math.min(100, p)).toFixed(1) + '%';
  }

  function renderPanel() {
    const themeCardsHtml = THEMES.map((theme) => {
      const selected = st.themeId === theme.id ? ' mavity-selected' : '';
      const dots = theme.preview
        .map((c) => '<span class="mavity-tp-swatch" style="background:' + c + '"></span>')
        .join('');
      return (
        '<button type="button" class="mavity-tp-card' + selected + '" data-theme-id="' + theme.id + '">' +
          '<span class="mavity-tp-swatches">' + dots + '</span>' +
          '<span>' + t('theme.' + theme.id) + '</span>' +
        '</button>'
      );
    }).join('');

    const wpTilesHtml = WALLPAPERS.map((w) => {
      const selected = st.wallpaperId === w.id ? ' mavity-selected' : '';
      const bg = w.preview || w.css;
      return (
        '<button type="button" class="mavity-wp-tile' + selected + '" data-wp-id="' + w.id + '" style="background-image:' + bg + '">' +
          '<span class="mavity-wp-tile-label">' + t('wp.' + w.id) + '</span>' +
        '</button>'
      );
    }).join('');

    const urlVal = st.customWallpaper && !st.customWallpaper.startsWith('data:')
      ? st.customWallpaper.replace(/"/g, '&quot;')
      : '';

    const chatImages = collectChatImages(8);
    const chatImgsHtml = chatImages.length > 0
      ? '<div class="mavity-chat-imgs-wrap">' +
          '<div class="mavity-chat-imgs-label">' + t('detectedImages') + ' (' + chatImages.length + ')</div>' +
          '<div class="mavity-chat-imgs-grid">' +
            chatImages.map((item, idx) =>
              '<button type="button" class="mavity-chat-img-tile" data-chat-img-idx="' + idx + '" style="background-image:url(&quot;' + item.src.replace(/"/g, '&quot;') + '&quot;)" title="' + t('setAsWallpaper') + '"></button>'
            ).join('') +
          '</div>' +
        '</div>'
      : '';

    const savedWpsHtml = savedWallpapers.length > 0
      ? '<div class="mavity-chat-imgs-wrap">' +
          '<div class="mavity-chat-imgs-label">' + t('savedWallpapers') + ' (' + savedWallpapers.length + ')</div>' +
          '<div class="mavity-chat-imgs-grid">' +
            savedWallpapers.map((item) => {
              const isSel = st.wallpaperId === 'custom' && st.customWallpaper === item.url;
              const isVid = item.mediaType === 'video';
              const bgStyle = isVid ? '' : 'background-image:url(&quot;' + String(item.url || '').replace(/"/g, '&quot;') + '&quot;)';
              const vidBadge = isVid ? '<span class="mavity-saved-wp-vid-badge">VIDEO</span>' : '';
              return (
                '<div class="mavity-saved-wp-tile' + (isSel ? ' mavity-selected' : '') + '" data-saved-wp-id="' + item.id + '" style="' + bgStyle + '">' +
                  vidBadge +
                  '<button type="button" class="mavity-saved-wp-del" data-del-saved-wp="' + item.id + '" title="' + t('removeSaved') + '">×</button>' +
                '</div>'
              );
            }).join('') +
          '</div>' +
        '</div>'
      : '';

    panel._mavityChatImages = chatImages;

    const curMode = st.colorMode || 'auto';
    const curPos = st.wallpaperPosition || 'center';
    const autoHintHtml = (curMode === 'auto' && lastAutoContrastTone)
      ? '<div class="mavity-tp-auto-hint">' + t(lastAutoContrastTone === 'dark' ? 'autoDarkHint' : 'autoLightHint') + '</div>'
      : '';

    panel.innerHTML =
      '<div class="mavity-tp-header">' +
        '<div class="mavity-tp-title">' + ctx.icon('palette', { size: 14 }) + '<span>' + t('panelTitle') + '</span></div>' +
        '<button type="button" class="mavity-tp-close" data-action="close" title="' + t('close') + '">' + ctx.icon('close', { size: 13 }) + '</button>' +
      '</div>' +
      '<div class="mavity-tp-section">' +
        '<div class="mavity-tp-section-label">' + t('sectionMode') + '</div>' +
        '<div class="mavity-tp-seg">' +
          '<button type="button" class="mavity-tp-seg-btn' + (curMode === 'auto' ? ' mavity-active' : '') + '" data-color-mode="auto">' + t('modeAuto') + '</button>' +
          '<button type="button" class="mavity-tp-seg-btn' + (curMode === 'light' ? ' mavity-active' : '') + '" data-color-mode="light">' + t('modeLight') + '</button>' +
          '<button type="button" class="mavity-tp-seg-btn' + (curMode === 'dark' ? ' mavity-active' : '') + '" data-color-mode="dark">' + t('modeDark') + '</button>' +
        '</div>' +
        autoHintHtml +
      '</div>' +
      '<div class="mavity-tp-section">' +
        '<div class="mavity-tp-section-label">' + t('sectionThemes') + '</div>' +
        '<div class="mavity-tp-grid">' + themeCardsHtml + '</div>' +
      '</div>' +
      '<div class="mavity-tp-section">' +
        '<div class="mavity-tp-section-label">' + t('sectionWallpapers') + '</div>' +
        '<div class="mavity-wp-grid">' + wpTilesHtml + '</div>' +
        '<div class="mavity-tp-row">' +
          '<input type="text" class="mavity-tp-input" id="mavity-wp-url" placeholder="' + t('urlPlaceholder') + '" value="' + urlVal + '" />' +
          '<button type="button" class="mavity-tp-btn mavity-tp-btn-primary" data-action="apply-url">' + t('apply') + '</button>' +
        '</div>' +
        '<div class="mavity-tp-row">' +
          '<button type="button" class="mavity-tp-btn" style="flex:1;display:inline-flex;align-items:center;justify-content:center;gap:6px" data-action="upload-file">' + ctx.icon('upload', { size: 13 }) + '<span>' + t('uploadLocal') + '</span></button>' +
        '</div>' +
        savedWpsHtml +
        chatImgsHtml +
      '</div>' +
      '<div class="mavity-tp-section">' +
        '<div class="mavity-tp-section-label">' + t('sectionAppearance') + '</div>' +
        '<div class="mavity-tp-slider-row">' +
          '<span>' + t('glassOpacity') + '</span>' +
          '<input type="range" class="mavity-slider" min="0.20" max="0.96" step="0.01" data-slider="glassOpacity" value="' + st.glassOpacity + '" style="--mavity-pct:' + sliderPct(st.glassOpacity, 0.20, 0.96) + '" />' +
          '<span class="mavity-tp-slider-val" data-val="glassOpacity">' + Math.round(st.glassOpacity * 100) + '%</span>' +
        '</div>' +
        '<div class="mavity-tp-slider-row">' +
          '<span>' + t('wallpaperBlur') + '</span>' +
          '<input type="range" class="mavity-slider" min="0" max="24" step="1" data-slider="blurPx" value="' + st.blurPx + '" style="--mavity-pct:' + sliderPct(st.blurPx, 0, 24) + '" />' +
          '<span class="mavity-tp-slider-val" data-val="blurPx">' + st.blurPx + 'px</span>' +
        '</div>' +
        '<div class="mavity-tp-slider-row">' +
          '<span>' + t('scrimOpacity') + '</span>' +
          '<input type="range" class="mavity-slider" min="0" max="0.65" step="0.02" data-slider="scrimOpacity" value="' + st.scrimOpacity + '" style="--mavity-pct:' + sliderPct(st.scrimOpacity, 0, 0.65) + '" />' +
          '<span class="mavity-tp-slider-val" data-val="scrimOpacity">' + Math.round(st.scrimOpacity * 100) + '%</span>' +
        '</div>' +
        '<div class="mavity-tp-slider-row" style="margin-top:10px">' +
          '<span>' + t('wpPosition') + '</span>' +
          '<div class="mavity-tp-seg" style="flex:1">' +
            '<button type="button" class="mavity-tp-seg-btn' + (curPos === 'top' ? ' mavity-active' : '') + '" data-wp-pos="top">' + t('posTop') + '</button>' +
            '<button type="button" class="mavity-tp-seg-btn' + (curPos === 'center' ? ' mavity-active' : '') + '" data-wp-pos="center">' + t('posCenter') + '</button>' +
            '<button type="button" class="mavity-tp-seg-btn' + (curPos === 'bottom' ? ' mavity-active' : '') + '" data-wp-pos="bottom">' + t('posBottom') + '</button>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="mavity-tp-section">' +
        '<div class="mavity-tp-section-label">' + t('sectionScreensaver') + '</div>' +
        '<div class="mavity-tp-seg mavity-tp-seg-5">' +
          [0, 1, 3, 5, 10].map((m) => {
            const curMin = Number.isFinite(Number(st.screensaverIdleMin)) ? Number(st.screensaverIdleMin) : 3;
            const lbl = m === 0 ? t('ssOff') : (m + t('ssMin'));
            return '<button type="button" class="mavity-tp-seg-btn' + (curMin === m ? ' mavity-active' : '') + '" data-ss-min="' + m + '">' + lbl + '</button>';
          }).join('') +
        '</div>' +
        '<div class="mavity-tp-ss-row">' +
          '<button type="button" class="mavity-tp-btn mavity-tp-btn-primary" style="flex:1" data-action="preview-screensaver"' + (resolveWallpaperInfo().active ? '' : ' disabled style="flex:1;opacity:0.45;cursor:not-allowed" title="' + t('ssNeedWallpaper') + '"') + '>' + t('ssPreview') + '</button>' +
        '</div>' +
      '</div>' +
      '<div class="mavity-tp-footer">' +
        '<span class="mavity-tp-hint">' + t('savedHint') + '</span>' +
        '<button type="button" class="mavity-tp-btn" style="display:inline-flex;align-items:center;gap:5px" data-action="reset">' + ctx.icon('reset', { size: 12 }) + '<span>' + t('reset') + '</span></button>' +
      '</div>';
  }

  function setPanelOpen(open) {
    panelOpen = Boolean(open);
    panel.classList.toggle('mavity-panel-open', panelOpen);
    fab.classList.toggle('mavity-open', panelOpen);
    if (panelOpen) {
      renderPanel();
      fetchSavedWallpapers();
    }
  }

  fab.addEventListener('click', (ev) => {
    ev.stopPropagation();
    setPanelOpen(!panelOpen);
  });

  panel.addEventListener('click', (ev) => {
    const target = ev.target.closest('[data-del-saved-wp], [data-saved-wp-id], [data-color-mode], [data-wp-pos], [data-ss-min], [data-theme-id], [data-wp-id], [data-chat-img-idx], [data-action]');
    if (!target) return;

    const delSavedId = target.getAttribute('data-del-saved-wp');
    if (delSavedId) {
      ev.stopPropagation();
      if (cfg.bridgeUrl) {
        fetch(cfg.bridgeUrl + '/api/wallpaper/saved/' + encodeURIComponent(delSavedId), { method: 'DELETE' })
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            if (data && data.ok && Array.isArray(data.items)) {
              savedWallpapers = data.items;
              renderPanel();
            }
          })
          .catch(() => {});
      }
      return;
    }

    const savedWpId = target.getAttribute('data-saved-wp-id');
    if (savedWpId) {
      const item = savedWallpapers.find((x) => x.id === savedWpId);
      if (item && item.url) {
        setCustomWallpaper(item.url, item.mediaType || 'image', { fromSaved: true, position: item.position });
      }
      return;
    }

    const colorMode = target.getAttribute('data-color-mode');
    if (colorMode) {
      st.colorMode = colorMode;
      saveState(cfg.storageKey, st);
      applyThemeAndWallpaper();
      renderPanel();
      return;
    }

    const wpPos = target.getAttribute('data-wp-pos');
    if (wpPos) {
      st.wallpaperPosition = wpPos;
      saveState(cfg.storageKey, st);
      applyThemeAndWallpaper();
      renderPanel();
      return;
    }

    const ssMin = target.getAttribute('data-ss-min');
    if (ssMin !== null) {
      st.screensaverIdleMin = Number(ssMin) || 0;
      saveState(cfg.storageKey, st);
      renderPanel();
      return;
    }

    const chatIdx = target.getAttribute('data-chat-img-idx');
    if (chatIdx !== null && panel._mavityChatImages) {
      const entry = panel._mavityChatImages[Number(chatIdx)];
      if (entry && entry.img) {
        applyImageElementAsWallpaper(entry.img);
      }
      return;
    }

    const themeId = target.getAttribute('data-theme-id');
    if (themeId) {
      st.themeId = themeId;
      saveState(cfg.storageKey, st);
      applyThemeAndWallpaper();
      renderPanel();
      return;
    }

    const wpId = target.getAttribute('data-wp-id');
    if (wpId) {
      maybeAutoSaveWallpaper(true);
      st.wallpaperId = wpId;
      saveState(cfg.storageKey, st);
      applyThemeAndWallpaper();
      renderPanel();
      return;
    }

    const action = target.getAttribute('data-action');
    if (action === 'close') {
      setPanelOpen(false);
    } else if (action === 'upload-file') {
      fileInput.value = '';
      fileInput.click();
    } else if (action === 'apply-url') {
      const input = panel.querySelector('#mavity-wp-url');
      const url = input ? input.value.trim() : '';
      if (url) {
        setCustomWallpaper(url, isVideoUrl(url) ? 'video' : 'image');
      }
    } else if (action === 'preview-screensaver') {
      if (resolveWallpaperInfo().active) {
        enterScreensaver({ preview: true });
      }
    } else if (action === 'reset') {
      st = {
        themeId: 'native',
        colorMode: 'auto',
        wallpaperId: 'none',
        customWallpaper: '',
        customWallpaperType: 'image',
        wallpaperPosition: 'center',
        screensaverIdleMin: 3,
        glassOpacity: 0.82,
        blurPx: 0,
        scrimOpacity: 0.16
      };
      saveState(cfg.storageKey, st);
      applyThemeAndWallpaper();
      renderPanel();
    }
  });

  panel.addEventListener('input', (ev) => {
    const slider = ev.target.getAttribute('data-slider');
    if (!slider) return;
    const val = parseFloat(ev.target.value);
    if (!Number.isFinite(val)) return;
    const min = parseFloat(ev.target.min);
    const max = parseFloat(ev.target.max);
    ev.target.style.setProperty('--mavity-pct', sliderPct(val, min, max));
    st[slider] = val;
    const valEl = panel.querySelector('[data-val="' + slider + '"]');
    if (valEl) {
      valEl.textContent = slider === 'blurPx' ? val + 'px' : Math.round(val * 100) + '%';
    }
    applyThemeAndWallpaper();
  });

  panel.addEventListener('change', (ev) => {
    if (ev.target.getAttribute('data-slider')) {
      saveState(cfg.storageKey, st);
    }
  });

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files && fileInput.files[0];
    if (!file) return;
    try {
      const isVideo = /^video\//i.test(file.type) || isVideoUrl(file.name);
      const isGif = file.type === 'image/gif' || /\.gif$/i.test(file.name);

      // Stream videos & animated GIFs to local bridge (no 5MB localStorage cap & preserves animation!)
      if ((isVideo || isGif) && cfg.bridgeUrl) {
        const res = await fetch(cfg.bridgeUrl + '/api/wallpaper/upload', {
          method: 'POST',
          headers: { 'Content-Type': file.type || (isVideo ? 'video/mp4' : 'image/gif') },
          body: file
        });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const data = await res.json();
        if (data && data.ok && data.url) {
          setCustomWallpaper(data.url, data.mediaType || (isVideo ? 'video' : 'image'));
          ctx.log('Applied dynamic wallpaper:', file.name);
          return;
        }
      }

      const dataUrl = await readAndCompressImage(file);
      setCustomWallpaper(dataUrl, 'image');
      ctx.log('Applied local wallpaper:', file.name);
    } catch (err) {
      console.error('[Mavity][theme-studio] Failed to load local wallpaper:', err);
    }
  });

  // Cut out embedded browser WebContentsView hole from the wallpaper layer
  // so Antigravity's native browser surface underneath is never occluded.
  let holeRaf = null;
  let lastHoleKey = '';
  let observedHoleEl = null;

  function findBrowserHoleElement() {
    return (
      document.querySelector('[data-testid="builtin-browser-placeholder"]') ||
      document.querySelector('[data-testid="wcv-browser-proxy"]')
    );
  }

  function syncBrowserHoleCutout() {
    if (!wpLayer.classList.contains('mavity-wp-active')) {
      if (lastHoleKey !== '') {
        wpLayer.style.clipPath = '';
        lastHoleKey = '';
      }
      return;
    }

    const holeEl = findBrowserHoleElement();
    if (holeEl !== observedHoleEl) {
      if (observedHoleEl && holeResizeObserver) {
        try { holeResizeObserver.unobserve(observedHoleEl); } catch (_) {}
      }
      observedHoleEl = holeEl || null;
      if (observedHoleEl && holeResizeObserver) {
        try { holeResizeObserver.observe(observedHoleEl); } catch (_) {}
      }
    }

    if (!holeEl) {
      if (lastHoleKey !== '') {
        wpLayer.style.clipPath = '';
        lastHoleKey = '';
      }
      return;
    }

    const rect = holeEl.getBoundingClientRect();
    if (rect.width < 40 || rect.height < 40) {
      if (lastHoleKey !== '') {
        wpLayer.style.clipPath = '';
        lastHoleKey = '';
      }
      return;
    }

    const l = Math.max(0, Math.floor(rect.left));
    const t = Math.max(0, Math.floor(rect.top));
    const r = Math.min(window.innerWidth, Math.ceil(rect.right));
    const b = Math.min(window.innerHeight, Math.ceil(rect.bottom));
    const key = l + ',' + t + ',' + r + ',' + b;
    if (key === lastHoleKey) return;
    lastHoleKey = key;
    wpLayer.style.clipPath =
      'polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ' +
      l + 'px ' + t + 'px, ' +
      r + 'px ' + t + 'px, ' +
      r + 'px ' + b + 'px, ' +
      l + 'px ' + b + 'px, ' +
      l + 'px ' + t + 'px)';
  }

  function scheduleBrowserHoleSync() {
    if (holeRaf) return;
    holeRaf = requestAnimationFrame(() => {
      holeRaf = null;
      syncBrowserHoleCutout();
    });
  }

  const holeResizeObserver = typeof ResizeObserver !== 'undefined'
    ? new ResizeObserver(scheduleBrowserHoleSync)
    : null;
  if (holeResizeObserver && document.body) {
    holeResizeObserver.observe(document.body);
  }
  const holeMutationObserver = new MutationObserver(scheduleBrowserHoleSync);
  if (document.body) {
    holeMutationObserver.observe(document.body, { childList: true, subtree: true });
  }
  window.addEventListener('resize', scheduleBrowserHoleSync, { passive: true });

  // Power-saving auto-pause for dynamic video wallpapers when window is minimized/hidden
  function onVisibilityChange() {
    if (document.hidden) {
      if (wpVideo.classList.contains('mavity-wp-video-active')) wpVideo.pause();
    } else {
      lastActivityAt = Date.now();
      if (wpVideo.classList.contains('mavity-wp-video-active')) wpVideo.play().catch(() => {});
    }
  }
  document.addEventListener('visibilitychange', onVisibilityChange);

  // ============================================================================
  // Wallpaper Screensaver Mode (4-way edge glide-out when idle + wallpaper active)
  // ============================================================================
  let screensaverActive = false;
  let screensaverArmedAt = 0;
  let screensaverCleanupTimer = null;
  let lastActivityAt = Date.now();
  let lastActivityThrottle = 0;
  let wakeAnchorX = -1;
  let wakeAnchorY = -1;

  function clearScreensaverTags() {
    document.querySelectorAll('[data-mavity-ss]').forEach((el) => {
      el.removeAttribute('data-mavity-ss');
    });
  }

  function tagScreensaverElements() {
    clearScreensaverTags();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const tagged = new Set();

    function mark(el, dir) {
      if (!el || el === document.body || el === document.documentElement || el.id === 'root') return;
      // Avoid tagging an ancestor or descendant of an already tagged element
      for (const prev of tagged) {
        if (prev === el || prev.contains(el) || el.contains(prev)) return;
      }
      el.setAttribute('data-mavity-ss', dir);
      tagged.add(el);
    }

    // 1. Left edge: entire left sidebar rail (walk up all wrapper levels while strictly a left column,
    // so "+ 新建对话 / 自动化 / 插件", conversation list, and bottom account switcher all glide left together)
    const sidebar = document.querySelector('[data-testid="conversation-list-sidebar"]');
    if (sidebar) {
      let leftTarget = sidebar;
      let p = sidebar.parentElement;
      for (let i = 0; i < 12 && p && p.id !== 'root' && p !== document.body; i++) {
        const r = p.getBoundingClientRect();
        if (r.left <= 12 && r.width > 120 && r.width <= Math.min(480, vw * 0.42)) {
          leftTarget = p;
          p = p.parentElement;
        } else {
          break;
        }
      }
      mark(leftTarget, 'left');
    }

    // 2. Bottom edge: chat composer / input box
    let bottomTarget = null;
    const inputBox = document.querySelector('[data-testid="agent-input-box"]');
    if (inputBox) {
      bottomTarget = inputBox;
      let p = inputBox.parentElement;
      for (let i = 0; i < 3 && p && p.id !== 'root' && p !== document.body; i++) {
        const r = p.getBoundingClientRect();
        if (r.bottom >= vh - 96 && r.height > 40 && r.height <= 260 && r.top > vh * 0.55) {
          bottomTarget = p;
          p = p.parentElement;
        } else {
          break;
        }
      }
      mark(bottomTarget, 'bottom');
    }

    // 3. Top edge: top header / titlebar strip inside #root
    const root = document.getElementById('root');
    if (root) {
      const candidates = root.querySelectorAll('header, [class*="titlebar"], [class*="header"], [data-testid*="header"], [data-testid*="toolbar"]');
      for (const el of candidates) {
        const r = el.getBoundingClientRect();
        if (r.top <= 6 && r.height >= 24 && r.height <= 68 && r.width >= vw * 0.35) {
          mark(el, 'top');
        }
      }
      // Fallback: inspect shallow children of #root for a top strip not yet tagged
      const shallow = root.querySelectorAll(':scope > div > div, :scope > div > div > div');
      for (const el of shallow) {
        const r = el.getBoundingClientRect();
        if (r.top <= 6 && r.height >= 28 && r.height <= 64 && r.width >= vw * 0.45) {
          mark(el, 'top');
        }
      }
    }

    // 4. Right edge: any right-side panel / inspector / files drawer
    const convView = document.querySelector('[data-testid="conversation-view"]');
    if (convView && convView.parentElement) {
      const siblings = Array.from(convView.parentElement.children);
      for (const sib of siblings) {
        if (sib === convView) continue;
        const r = sib.getBoundingClientRect();
        if (r.width >= 140 && r.width <= vw * 0.55 && r.height >= vh * 0.45) {
          if (r.right >= vw - 16 && r.left >= vw * 0.45) {
            mark(sib, 'right');
          } else if (r.left <= 12 && r.right <= vw * 0.45) {
            mark(sib, 'left');
          }
        }
      }
    }
    // Also check any right-anchored aside / panel inside #root
    if (root) {
      for (const el of root.querySelectorAll('aside, [data-testid*="panel"], [data-testid*="sidebar"]')) {
        const r = el.getBoundingClientRect();
        if (r.width >= 140 && r.width <= vw * 0.5 && r.height >= vh * 0.45 && r.right >= vw - 16 && r.left >= vw * 0.48) {
          mark(el, 'right');
        }
      }
    }

    // Helper: check if an element overlaps any already-tagged node
    function overlapsTagged(el) {
      for (const prev of tagged) {
        if (prev === el || prev.contains(el) || el.contains(prev)) return true;
      }
      return false;
    }

    // 5. Center chat / main content area (pure single-layer fade-out -> opacity: 0)
    // Start directly from actual message/viewport nodes and climb to the highest ancestor
    // that does NOT overlap any tagged left/right/top/bottom region — 100% guaranteed hit!
    const centerSeeds = Array.from(document.querySelectorAll(
      '[data-testid="autoscroll-viewport"], [data-testid="planner-response-text"], [data-testid="user-message"], [data-markdown-root]'
    ));
    for (const seed of centerSeeds) {
      if (overlapsTagged(seed)) continue;
      let best = seed;
      let p = seed.parentElement;
      while (p && p.id !== 'root' && p !== document.body && !overlapsTagged(p)) {
        best = p;
        p = p.parentElement;
      }
      mark(best, 'center');
    }
    if (bottomTarget) {
      let cur = bottomTarget;
      for (let depth = 0; depth < 8 && cur && cur.parentElement && cur.parentElement.id !== 'root' && cur.parentElement !== document.body; depth++) {
        const parent = cur.parentElement;
        for (const sib of Array.from(parent.children)) {
          if (sib === cur || overlapsTagged(sib)) continue;
          const r = sib.getBoundingClientRect();
          if (r.width < 40 || r.height < 20) continue;
          if (r.top <= 6 && r.height <= 68 && r.width >= vw * 0.35) {
            mark(sib, 'top');
          } else {
            mark(sib, 'center');
          }
        }
        cur = parent;
      }
    } else if (root) {
      // Fallback for non-chat views (e.g. Home / Settings)
      const mainEl = root.querySelector('main');
      if (mainEl && !overlapsTagged(mainEl)) mark(mainEl, 'center');
    }

    // 6. Sweep any remaining untagged floating buttons/overlays inside #root
    // (e.g. Scroll-to-Top ↑, Scroll-to-Bottom ↓, top titlebar icons) so nothing lingers on the wallpaper
    if (root) {
      for (const btn of root.querySelectorAll('button')) {
        if (overlapsTagged(btn)) continue;
        const r = btn.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) continue;
        if (r.top <= 48) {
          mark(btn, 'top');
        } else if (r.bottom >= vh - 80) {
          mark(btn, 'bottom');
        } else {
          mark(btn, 'center');
        }
      }
    }
  }

  function enterScreensaver(opts) {
    if (screensaverActive) return false;
    if (!resolveWallpaperInfo().active) return false;
    clearTimeout(screensaverCleanupTimer);
    if (panelOpen) setPanelOpen(false);

    tagScreensaverElements();
    // Force layout flush so the 4-way glide-out transition animates smoothly from 0 -> off-edge
    void document.documentElement.offsetHeight;

    screensaverActive = true;
    screensaverArmedAt = Date.now() + (opts && opts.preview ? 520 : 180);
    wakeAnchorX = -1;
    wakeAnchorY = -1;
    document.documentElement.setAttribute('data-mavity-screensaver', 'true');
    return true;
  }

  function exitScreensaver() {
    if (!screensaverActive) return false;
    screensaverActive = false;
    lastActivityAt = Date.now();
    document.documentElement.removeAttribute('data-mavity-screensaver');

    clearTimeout(screensaverCleanupTimer);
    screensaverCleanupTimer = setTimeout(() => {
      if (!screensaverActive) clearScreensaverTags();
    }, 2100);
    return true;
  }

  function onScreensaverShortcut(ev) {
    if (ev.altKey && ev.shiftKey && !ev.ctrlKey && !ev.metaKey && ev.code === 'KeyW') {
      if (ev.repeat) {
        ev.preventDefault();
        ev.stopPropagation();
        return;
      }
      if (!resolveWallpaperInfo().active) return;
      ev.preventDefault();
      ev.stopPropagation();
      if (screensaverActive) {
        if (Date.now() >= screensaverArmedAt) exitScreensaver();
      } else {
        enterScreensaver({ preview: true });
      }
    }
  }
  window.addEventListener('keydown', onScreensaverShortcut, true);

  function onUserActivity(ev) {
    const now = Date.now();
    if (screensaverActive) {
      if (now < screensaverArmedAt) return;
      if (ev.type === 'keydown') {
        if (ev.repeat || ev.key === 'Alt' || ev.key === 'Shift' || ev.key === 'Control' || ev.key === 'Meta') return;
        if (ev.altKey && ev.shiftKey && ev.code === 'KeyW') return;
      }
      if (ev.type === 'mousemove') {
        if (wakeAnchorX < 0) {
          wakeAnchorX = ev.clientX;
          wakeAnchorY = ev.clientY;
          return;
        }
        const dx = ev.clientX - wakeAnchorX;
        const dy = ev.clientY - wakeAnchorY;
        if (dx * dx + dy * dy < 64) return; // Ignore tiny 8px desk vibration
      }
      exitScreensaver();
      return;
    }
    if (now - lastActivityThrottle > 1000) {
      lastActivityThrottle = now;
      lastActivityAt = now;
    }
  }

  const activityEvents = ['mousemove', 'mousedown', 'keydown', 'wheel', 'touchstart'];
  for (const evt of activityEvents) {
    window.addEventListener(evt, onUserActivity, { passive: true, capture: true });
  }

  const screensaverIdleTimer = setInterval(() => {
    if (screensaverActive || document.hidden) return;
    const idleMin = Number(st.screensaverIdleMin) || 0;
    if (idleMin <= 0) return;
    if (!resolveWallpaperInfo().active) return;
    if (Date.now() - lastActivityAt >= idleMin * 60000) {
      enterScreensaver();
    }
  }, 5000);

  function onDocumentClick(ev) {
    if (!panelOpen) return;
    if (panel.contains(ev.target) || fab.contains(ev.target) || ev.target === fileInput) return;
    setPanelOpen(false);
  }
  document.addEventListener('click', onDocumentClick);

  (ctx.getDock ? ctx.getDock() : document.body).appendChild(fab);
  document.body.appendChild(panel);
  document.body.appendChild(fileInput);
  document.body.appendChild(imgActionBtn);

  applyThemeAndWallpaper();
  fetchSavedWallpapers();
  const wpAutoSaveInitTimer = setTimeout(() => maybeAutoSaveWallpaper(false), 3000);
  const wpAutoSaveInterval = setInterval(() => maybeAutoSaveWallpaper(false), 15 * 60 * 1000);

  // If Antigravity restarted on a fresh random localhost port (empty localStorage),
  // automatically restore the user's saved theme from local-bridge.
  if (cfg.bridgeUrl && !bridgeHydrated) {
    fetch(cfg.bridgeUrl + '/api/theme/state')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        bridgeHydrated = true;
        if (data && data.ok && data.state && typeof data.state === 'object') {
          st = Object.assign({}, st, data.state);
          saveState(cfg.storageKey, st);
          applyThemeAndWallpaper();
          if (panelOpen) renderPanel();
        }
      })
      .catch(() => { bridgeHydrated = true; });
  }

  // Console helper API
  window.__MAVITY_THEME__ = {
    open: () => setPanelOpen(true),
    close: () => setPanelOpen(false),
    enterScreensaver: () => enterScreensaver({ preview: true }),
    exitScreensaver: () => exitScreensaver(),
    listThemes: () => THEMES.map((t) => ({ id: t.id, name: t.name, mode: t.mode })),
    listWallpapers: () => WALLPAPERS.map((w) => ({ id: w.id, name: w.name })),
    listSavedWallpapers: () => savedWallpapers.slice(),
    saveCurrentWallpaperNow: () => (st.wallpaperId === 'custom' && st.customWallpaper
      ? saveWallpaperToVault(st.customWallpaper, st.customWallpaperType, st.wallpaperPosition, Date.now() - (Number(st.wallpaperSetAt) || Date.now()))
      : Promise.resolve(false)),
    setTheme(themeId) {
      if (!THEMES.some((t) => t.id === themeId)) return false;
      st.themeId = themeId;
      saveState(cfg.storageKey, st);
      applyThemeAndWallpaper();
      if (panelOpen) renderPanel();
      return true;
    },
    setWallpaper(idOrUrl) {
      if (!idOrUrl || idOrUrl === 'none') {
        st.wallpaperId = 'none';
      } else if (WALLPAPERS.some((w) => w.id === idOrUrl)) {
        st.wallpaperId = idOrUrl;
      } else {
        st.customWallpaper = idOrUrl;
        st.wallpaperId = 'custom';
      }
      saveState(cfg.storageKey, st);
      applyThemeAndWallpaper();
      if (panelOpen) renderPanel();
      return true;
    },
    listChatImages: () => collectChatImages(12).map((x) => x.src),
    applyLatestChatImage() {
      const list = collectChatImages(1);
      if (list.length === 0) return false;
      return applyImageElementAsWallpaper(list[0].img);
    },
    setOptions(opts) {
      if (!opts || typeof opts !== 'object') return;
      if (Number.isFinite(opts.glassOpacity)) st.glassOpacity = opts.glassOpacity;
      if (Number.isFinite(opts.blurPx)) st.blurPx = opts.blurPx;
      if (Number.isFinite(opts.scrimOpacity)) st.scrimOpacity = opts.scrimOpacity;
      saveState(cfg.storageKey, st);
      applyThemeAndWallpaper();
      if (panelOpen) renderPanel();
    },
    reset() {
      st.themeId = 'native';
      st.wallpaperId = 'none';
      st.customWallpaper = '';
      saveState(cfg.storageKey, st);
      applyThemeAndWallpaper();
      if (panelOpen) renderPanel();
    }
  };

  instance = {
    cleanup() {
      clearTimeout(hideActionTimer);
      clearTimeout(screensaverCleanupTimer);
      clearTimeout(wpAutoSaveInitTimer);
      clearInterval(wpAutoSaveInterval);
      clearInterval(screensaverIdleTimer);
      if (holeRaf) cancelAnimationFrame(holeRaf);
      if (holeResizeObserver) holeResizeObserver.disconnect();
      holeMutationObserver.disconnect();
      window.removeEventListener('resize', scheduleBrowserHoleSync);
      window.removeEventListener('keydown', onScreensaverShortcut, true);
      for (const evt of activityEvents) {
        window.removeEventListener(evt, onUserActivity, { capture: true });
      }
      document.removeEventListener('click', onDocumentClick);
      document.removeEventListener('mouseover', onPointerOver, true);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      exitScreensaver();
      clearScreensaverTags();
      wpVideo.pause();
      fab.remove();
      panel.remove();
      fileInput.remove();
      imgActionBtn.remove();
      wpLayer.remove();
      setDynamicCss('');
      document.documentElement.removeAttribute('data-mavity-theme-active');
      document.documentElement.removeAttribute('data-mavity-theme-mode');
      document.documentElement.removeAttribute('data-mavity-wallpaper-active');
      document.documentElement.removeAttribute('data-mavity-screensaver');
      delete window.__MAVITY_THEME__;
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
  name: 'theme-studio',
  mount,
  unmount
};
