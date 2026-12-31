/**
 * Mavity — A modular enhancement toolkit for Antigravity
 * Copyright (c) 2026 凯风 / kaifeng (Skye-K). All Rights Reserved.
 * Licensed under Mavity Personal Non-Commercial License. See LICENSE file.
 */

'use strict';

/**
 * Unified Mavity Local Bridge Server (zero external dependencies)
 *
 * Powers both:
 * 1. Calendar & Reminders Sync (`/api/status`, `/api/reminders`, `/mavity.ics`, `/mavity-reminders.ics`)
 * 2. Project Files Explorer (`/api/files/list`, `/api/files/read`, `/api/files/open`, `/api/files/reveal`)
 */

const fs = require('fs');
const path = require('path');
const http = require('http');
const os = require('os');
const crypto = require('crypto');
const { spawn, exec } = require('child_process');
const { fetchCdpTargets } = require('./cdp-client');
const { logger, LOGS_DIR } = require('./logger');
const { syncItemsToICloud, discoverICloudCalendars } = require('./icloud-caldav');
const vaultStore = require('./vault-store');
const updater = require('./updater');
const { buildIcs } = require('../units/calendar-sync/ics');
const { parseMarkdownReminders } = require('../units/calendar-sync/markdown-parser');

let WSImpl;
try { WSImpl = require('ws'); } catch (_) { WSImpl = globalThis.WebSocket; }

const ROOT_DIR = path.resolve(__dirname, '..', '..');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const REMINDERS_FILE = path.join(DATA_DIR, 'reminders.json');
const WATCHED_MD_FILE = path.join(DATA_DIR, 'watched-markdown.json');
const PATH_MAP_FILE = path.join(DATA_DIR, 'project-paths.json');
const LAN_CLIENTS_FILE = path.join(DATA_DIR, 'lan-clients.json');
const WALLPAPER_META_FILE = path.join(DATA_DIR, 'custom-wallpaper.json');
const SAVED_WALLPAPERS_DIR = path.join(DATA_DIR, 'wallpapers');
const SAVED_WALLPAPERS_INDEX = path.join(SAVED_WALLPAPERS_DIR, 'index.json');
const CAL_SYNC_STATE_FILE = path.join(DATA_DIR, 'calendar-sync-state.json');

function hashReminderItem(item) {
  const payload = JSON.stringify([
    String(item.title || ''),
    String(item.dueAt || ''),
    String(item.notes || ''),
    String(item.sourceTitle || ''),
    Boolean(item.done)
  ]);
  return crypto.createHash('sha1').update(payload).digest('hex').slice(0, 16);
}

function loadCalSyncState() {
  const st = readJsonSafe(CAL_SYNC_STATE_FILE, null);
  return {
    items: (st && st.items && typeof st.items === 'object') ? st.items : {},
    icloud: (st && st.icloud && typeof st.icloud === 'object') ? st.icloud : {}
  };
}

/**
 * Enrich reminder items with stable `_syncHash`, `sequence`, and `updatedAt`
 * so unchanged items keep identical ICS fields and changed items increment SEQUENCE.
 */
function enrichItemsWithRevisions(items) {
  const state = loadCalSyncState();
  let dirty = false;
  const nowIso = new Date().toISOString();

  const enriched = (items || []).map((item) => {
    const id = String(item.id || '');
    const hash = hashReminderItem(item);
    if (!id) return Object.assign({}, item, { _syncHash: hash, sequence: 0, updatedAt: nowIso });

    const prev = state.items[id];
    if (!prev) {
      state.items[id] = { hash, sequence: 0, updatedAt: nowIso };
      dirty = true;
    } else if (prev.hash !== hash) {
      state.items[id] = { hash, sequence: (prev.sequence || 0) + 1, updatedAt: nowIso };
      dirty = true;
    }
    const rec = state.items[id];
    return Object.assign({}, item, {
      _syncHash: rec.hash,
      sequence: rec.sequence || 0,
      updatedAt: rec.updatedAt || nowIso
    });
  });

  if (dirty) writeJsonSafe(CAL_SYNC_STATE_FILE, state);
  return enriched;
}

function buildFeedEtag(items, mode, calName) {
  const sig = [mode, calName || '']
    .concat((items || []).map((i) => `${i.id || ''}:${i._syncHash || ''}:${i.sequence || 0}`))
    .join('|');
  return '"mavity-' + crypto.createHash('sha1').update(sig).digest('hex').slice(0, 20) + '"';
}

const VIDEO_MIMES = {
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime'
};

const IGNORED_NAMES = new Set(['node_modules', '.git', '.DS_Store', 'Thumbs.db', '$RECYCLE.BIN']);

const IMAGE_MIMES = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.bmp': 'image/bmp'
};

function getLanIp() {
  const ifaces = os.networkInterfaces();
  for (const list of Object.values(ifaces)) {
    for (const info of list || []) {
      if (info.family === 'IPv4' && !info.internal) return info.address;
    }
  }
  return '127.0.0.1';
}

function readJsonSafe(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (_) {
    return fallback;
  }
}

function writeJsonSafe(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
}

function expandHome(p) {
  if (!p) return '';
  if (p.startsWith('~')) return path.join(os.homedir(), p.slice(1));
  return p;
}

function getDefaultSearchRoots(config) {
  const home = os.homedir();
  const defaults = [
    path.join(home, 'Desktop'),
    path.join(home, 'Documents'),
    path.join(home, 'Desktop', 'Antigravity-Plugins'),
    path.join(home, 'Projects'),
    home
  ];
  const configured = Array.isArray(config.projectFiles?.searchRoots)
    ? config.projectFiles.searchRoots.map(expandHome)
    : [];
  return Array.from(new Set([...configured, ...defaults])).filter((d) => {
    try { return fs.existsSync(d) && fs.statSync(d).isDirectory(); } catch (_) { return false; }
  });
}

function normalizeDisplayPath(p) {
  if (!p) return p;
  return String(p).replace(/^([a-z]):/, (_, d) => d.toUpperCase() + ':');
}

function resolveProjectFolder(projectName, hintUri, config) {
  if (!projectName) return null;

  // 1. Check saved user overrides
  const savedMap = readJsonSafe(PATH_MAP_FILE, {});
  if (savedMap[projectName] && fs.existsSync(savedMap[projectName])) {
    return savedMap[projectName];
  }

  // 2. Check config.json static map
  const cfgMap = (config.projectFiles && config.projectFiles.projectPathMap) || {};
  if (cfgMap[projectName] && fs.existsSync(expandHome(cfgMap[projectName]))) {
    return expandHome(cfgMap[projectName]);
  }

  // 3. Extract from chat file:/// URI hint if present
  if (hintUri) {
    try {
      let decoded = decodeURIComponent(hintUri).replace(/^file:\/+/i, '');
      if (process.platform === 'win32' && /^[a-zA-Z]:/.test(decoded)) {
        decoded = decoded.replace(/\//g, '\\');
      } else if (process.platform !== 'win32' && !decoded.startsWith('/')) {
        decoded = '/' + decoded;
      }
      const parts = decoded.split(path.sep);
      const idx = parts.lastIndexOf(projectName);
      if (idx !== -1) {
        const candidate = normalizeDisplayPath(parts.slice(0, idx + 1).join(path.sep));
        if (fs.existsSync(candidate) && fs.statSync(candidate).isDirectory()) {
          return candidate;
        }
      }
    } catch (_) {}
  }

  // 4. Search configured + default roots (depth 1 and depth 2)
  const roots = getDefaultSearchRoots(config);
  for (const root of roots) {
    const direct = path.join(root, projectName);
    try {
      if (fs.existsSync(direct) && fs.statSync(direct).isDirectory()) return direct;
    } catch (_) {}
  }

  for (const root of roots.slice(0, 3)) {
    try {
      const subdirs = fs.readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory() && !IGNORED_NAMES.has(d.name));
      for (const sub of subdirs) {
        const nested = path.join(root, sub.name, projectName);
        if (fs.existsSync(nested) && fs.statSync(nested).isDirectory()) return nested;
      }
    } catch (_) {}
  }

  return null;
}

function listDirectory(dirPath) {
  const dirents = fs.readdirSync(dirPath, { withFileTypes: true });
  const entries = [];
  for (const d of dirents) {
    if (IGNORED_NAMES.has(d.name)) continue;
    const fullPath = path.join(dirPath, d.name);
    let stat;
    try {
      stat = fs.statSync(fullPath);
    } catch (_) {
      continue;
    }
    const isDir = stat.isDirectory();
    entries.push({
      name: d.name,
      path: fullPath,
      isDir,
      size: isDir ? 0 : stat.size,
      mtimeMs: stat.mtimeMs,
      ext: isDir ? '' : path.extname(d.name).toLowerCase()
    });
  }

  // Folders first (alphabetical), then files sorted by newest modified first
  entries.sort((a, b) => {
    if (a.isDir !== b.isDir) return a.isDir ? -1 : 1;
    if (a.isDir) return a.name.localeCompare(b.name, 'zh-CN', { numeric: true });
    return b.mtimeMs - a.mtimeMs;
  });

  return entries.slice(0, 300);
}

function openWithOs(targetPath, revealOnly = false) {
  if (process.platform === 'win32') {
    if (revealOnly) {
      spawn('explorer.exe', ['/select,', targetPath], { detached: true, stdio: 'ignore' }).unref();
    } else {
      spawn('cmd.exe', ['/c', 'start', '', targetPath], { detached: true, stdio: 'ignore' }).unref();
    }
  } else if (process.platform === 'darwin') {
    const args = revealOnly ? ['-R', targetPath] : [targetPath];
    spawn('open', args, { detached: true, stdio: 'ignore' }).unref();
  } else {
    const p = revealOnly ? path.dirname(targetPath) : targetPath;
    spawn('xdg-open', [p], { detached: true, stdio: 'ignore' }).unref();
  }
}

async function syncAllToICloud(syncCfg, items) {
  const ic = syncCfg.icloud;
  if (!ic || !ic.enabled || !ic.appleId || !ic.appPassword) return { skipped: true };
  try {
    const state = loadCalSyncState();
    const enriched = enrichItemsWithRevisions(items);
    const res = await syncItemsToICloud(ic, enriched, syncCfg.calendarName, state.icloud);
    if (res && res.nextHashes) {
      state.icloud = res.nextHashes;
      writeJsonSafe(CAL_SYNC_STATE_FILE, state);
    }
    if (res && res.discoveredEventUrl && !ic.calendarUrl) {
      ic.calendarUrl = res.discoveredEventUrl;
    }
    if (res && res.discoveredTodoUrl && !ic.remindersUrl) {
      ic.remindersUrl = res.discoveredTodoUrl;
    }
    console.log(
      `[Mavity:icloud] Incremental sync: ${res.okCount} updated, ${res.skippedCount || 0} unchanged, ${res.deletedCount || 0} deleted (${res.errCount} failed).`
    );
    return res;
  } catch (err) {
    console.warn(`[Mavity:icloud] Sync error: ${err.message}`);
    return { ok: false, error: err.message };
  }
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      try { resolve(JSON.parse(raw || '{}')); } catch (err) { reject(err); }
    });
    req.on('error', reject);
  });
}

function evalOnTargetWs(wsUrl, expression, timeoutMs = 4000) {
  if (!WSImpl || !wsUrl) return Promise.resolve(false);
  return new Promise((resolve) => {
    let done = false;
    const finish = (ok) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      try { ws.close(); } catch (_) {}
      resolve(ok);
    };
    const ws = new WSImpl(wsUrl);
    const timer = setTimeout(() => finish(false), timeoutMs);

    const onOpen = () => {
      try {
        ws.send(JSON.stringify({
          id: 1,
          method: 'Runtime.evaluate',
          params: { expression, returnByValue: true }
        }));
      } catch (_) {
        finish(false);
      }
    };
    const onMessage = () => finish(true);
    const onError = () => finish(false);

    if (typeof ws.on === 'function') {
      ws.on('open', onOpen);
      ws.on('message', onMessage);
      ws.on('error', onError);
    } else {
      ws.addEventListener('open', onOpen);
      ws.addEventListener('message', onMessage);
      ws.addEventListener('error', onError);
    }
  });
}

async function syncThemeToPluginIframes(cdpConfig, themePayload) {
  const { targets } = await fetchCdpTargets(cdpConfig);
  if (!Array.isArray(targets) || targets.length === 0) return { synced: 0 };

  const pluginFrames = targets.filter((t) =>
    t &&
    t.type === 'iframe' &&
    t.webSocketDebuggerUrl &&
    (String(t.url || '').startsWith('plugin://') || String(t.url || '').includes('mcp-app'))
  );

  if (pluginFrames.length === 0) return { synced: 0 };

  const cssJson = JSON.stringify(themePayload && themePayload.active ? (themePayload.cssText || '') : '');
  const expr = `
    (function applyMavityPluginTheme() {
      const css = ${cssJson};
      const existing = document.querySelectorAll('style[data-mavity-plugin-theme="true"]');
      existing.forEach((el) => el.remove());
      if (!css) return 'cleared';
      const style = document.createElement('style');
      style.setAttribute('data-mavity-plugin-theme', 'true');
      style.textContent = css;
      (document.head || document.documentElement).appendChild(style);
      return 'applied';
    })();
  `;

  let synced = 0;
  for (const frame of pluginFrames) {
    const ok = await evalOnTargetWs(frame.webSocketDebuggerUrl, expr);
    if (ok) synced++;
  }
  return { synced, total: pluginFrames.length };
}

async function listEmbeddedBrowserTargets(cdpConfig) {
  const { targets } = await fetchCdpTargets(cdpConfig);
  if (!Array.isArray(targets) || targets.length === 0) return [];
  return targets.filter((t) => {
    if (!t || t.type !== 'page' || !t.webSocketDebuggerUrl) return false;
    const u = String(t.url || '');
    if (!/^https?:\/\//i.test(u)) return false;
    if (/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/i.test(u)) return false;
    return true;
  });
}

async function applyZoomToEmbeddedBrowsers(cdpConfig, zoomSetting, bridgePort = 37821, onlyPages = null) {
  const pages = Array.isArray(onlyPages) ? onlyPages : await listEmbeddedBrowserTargets(cdpConfig);
  if (pages.length === 0) return { applied: 0, pages: [] };

  const wheelHelper = `
    (function installMavityWheelZoom() {
      if (window.__MAVITY_WHEEL_ZOOM__ && window.__MAVITY_WHEEL_ZOOM__.ver === 2) return;
      if (window.__MAVITY_WHEEL_ZOOM__ && typeof window.__MAVITY_WHEEL_ZOOM__.destroy === 'function') {
        window.__MAVITY_WHEEL_ZOOM__.destroy();
      }
      const BRIDGE = 'http://127.0.0.1:${Number(bridgePort) || 37821}';
      let hudTimer = null;
      let syncTimer = null;

      function showHud(z) {
        let hud = document.getElementById('mavity-page-zoom-hud');
        if (!hud) {
          hud = document.createElement('div');
          hud.id = 'mavity-page-zoom-hud';
          hud.style.cssText =
            'position:fixed;top:14px;right:14px;z-index:2147483647;' +
            'padding:5px 11px;border-radius:999px;' +
            'background:rgba(20,22,26,0.82);color:#fff;' +
            'font:600 12px/1.2 -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif;' +
            'letter-spacing:0.2px;box-shadow:0 4px 14px rgba(0,0,0,0.22);' +
            'backdrop-filter:blur(8px);pointer-events:none;' +
            'opacity:0;transition:opacity 0.16s ease;';
          (document.body || document.documentElement).appendChild(hud);
        }
        hud.textContent = Math.round(z * 100) + '%';
        hud.style.opacity = '1';
        clearTimeout(hudTimer);
        hudTimer = setTimeout(() => {
          if (hud) hud.style.opacity = '0';
        }, 950);
      }

      function syncToBridge(z) {
        clearTimeout(syncTimer);
        syncTimer = setTimeout(() => {
          try {
            fetch(BRIDGE + '/api/browser/zoom', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ zoom: z, fromPage: true })
            }).catch(() => {});
          } catch (_) {}
        }, 160);
      }

      function getCurrentZoom() {
        const raw = parseFloat(document.documentElement.style.zoom);
        return Number.isFinite(raw) && raw > 0 ? raw : 1;
      }

      function findScrollContainer(el) {
        let cur = el;
        while (cur && cur !== document.body && cur !== document.documentElement) {
          try {
            const cs = getComputedStyle(cur);
            const oy = cs.overflowY;
            const ox = cs.overflowX;
            const canY = (oy === 'auto' || oy === 'scroll' || oy === 'overlay') && cur.scrollHeight > cur.clientHeight + 2;
            const canX = (ox === 'auto' || ox === 'scroll' || ox === 'overlay') && cur.scrollWidth > cur.clientWidth + 2;
            if (canY || canX) return cur;
          } catch (_) {}
          cur = cur.parentElement;
        }
        return document.scrollingElement || document.documentElement;
      }

      function setManualZoom(nextZ, anchorPoint) {
        if (window.__MAVITY_AUTO_FIT__) {
          window.__MAVITY_AUTO_FIT__.destroy();
        }
        const oldZ = getCurrentZoom();
        const clamped = Math.max(0.35, Math.min(2.5, Number(nextZ.toFixed(2))));
        if (Math.abs(clamped - oldZ) < 0.001) {
          showHud(clamped);
          return;
        }

        let anchorEl = null;
        let relX = 0;
        let relY = 0;
        let sc = document.scrollingElement || document.documentElement;
        let isRootScroll = true;
        let oldScrollX = window.scrollX || 0;
        let oldScrollY = window.scrollY || 0;

        if (anchorPoint && Number.isFinite(anchorPoint.x) && Number.isFinite(anchorPoint.y)) {
          const hit = document.elementFromPoint(anchorPoint.x, anchorPoint.y);
          if (hit && hit !== document.documentElement && hit !== document.body && hit.id !== 'mavity-page-zoom-hud') {
            const rect = hit.getBoundingClientRect();
            if (rect.width > 0 && rect.height > 0) {
              anchorEl = hit;
              relX = (anchorPoint.x - rect.left) / rect.width;
              relY = (anchorPoint.y - rect.top) / rect.height;
            }
          }
          sc = findScrollContainer(hit || anchorPoint.target);
          isRootScroll = !sc || sc === document.scrollingElement || sc === document.documentElement || sc === document.body;
          if (!isRootScroll) {
            oldScrollX = sc.scrollLeft;
            oldScrollY = sc.scrollTop;
          }
        }

        document.documentElement.style.zoom = Math.abs(clamped - 1) < 0.005 ? '' : String(clamped);
        window.__MAVITY_PAGE_ZOOM__ = clamped;

        if (anchorPoint && Number.isFinite(anchorPoint.x) && Number.isFinite(anchorPoint.y)) {
          let dx = 0;
          let dy = 0;
          if (anchorEl && anchorEl.isConnected) {
            const after = anchorEl.getBoundingClientRect();
            const movedX = after.left + relX * after.width;
            const movedY = after.top + relY * after.height;
            dx = movedX - anchorPoint.x;
            dy = movedY - anchorPoint.y;
          } else {
            const ratio = clamped / oldZ;
            dx = (oldScrollX + anchorPoint.x) * ratio - anchorPoint.x - oldScrollX;
            dy = (oldScrollY + anchorPoint.y) * ratio - anchorPoint.y - oldScrollY;
          }

          if (isRootScroll) {
            if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
              window.scrollBy({ left: dx, top: dy, behavior: 'instant' });
            }
          } else if (sc) {
            const invZ = clamped > 0 ? (1 / clamped) : 1;
            if (Math.abs(dx) > 0.5) sc.scrollLeft += dx * invZ;
            if (Math.abs(dy) > 0.5) sc.scrollTop += dy * invZ;
          }
        }

        showHud(clamped);
        syncToBridge(clamped);
      }

      function onWheel(ev) {
        if (!ev.ctrlKey && !ev.metaKey) return;
        if (!ev.deltaY) return;
        ev.preventDefault();
        ev.stopPropagation();
        const cur = getCurrentZoom();
        const step = ev.deltaY < 0 ? 0.05 : -0.05;
        setManualZoom(cur + step, { x: ev.clientX, y: ev.clientY, target: ev.target });
      }

      function onKeyDown(ev) {
        if (!ev.ctrlKey && !ev.metaKey) return;
        const center = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
        if (ev.key === '0') {
          ev.preventDefault();
          setManualZoom(1, center);
        } else if (ev.key === '=' || ev.key === '+') {
          ev.preventDefault();
          setManualZoom(getCurrentZoom() + 0.1, center);
        } else if (ev.key === '-') {
          ev.preventDefault();
          setManualZoom(getCurrentZoom() - 0.1, center);
        }
      }

      window.addEventListener('wheel', onWheel, { passive: false, capture: true });
      window.addEventListener('keydown', onKeyDown, { capture: true });
      window.__MAVITY_WHEEL_ZOOM__ = {
        ver: 2,
        setManualZoom,
        destroy() {
          window.removeEventListener('wheel', onWheel, { capture: true });
          window.removeEventListener('keydown', onKeyDown, { capture: true });
          delete window.__MAVITY_WHEEL_ZOOM__;
        }
      };
    })();
  `;

  const expr = zoomSetting === 'auto'
    ? `(function() {
        ${wheelHelper}
        if (!window.__MAVITY_AUTO_FIT__) {
          const calcBaseWidth = () => {
            const prev = document.documentElement.style.zoom;
            document.documentElement.style.zoom = '1';
            const sw = Math.max(
              document.documentElement.scrollWidth || 0,
              document.body ? document.body.scrollWidth : 0,
              1280
            );
            document.documentElement.style.zoom = prev;
            return Math.min(sw, 1600);
          };
          let baseW = calcBaseWidth();
          let rafId = null;
          const applyFit = () => {
            const iw = window.innerWidth || 900;
            const factor = Math.max(0.45, Math.min(1, Number((iw / baseW).toFixed(3))));
            document.documentElement.style.zoom = factor >= 0.995 ? '' : String(factor);
          };
          const onResize = () => {
            if (rafId) cancelAnimationFrame(rafId);
            rafId = requestAnimationFrame(applyFit);
          };
          window.addEventListener('resize', onResize, { passive: true });
          window.__MAVITY_AUTO_FIT__ = {
            applyFit,
            destroy() {
              window.removeEventListener('resize', onResize);
              if (rafId) cancelAnimationFrame(rafId);
              delete window.__MAVITY_AUTO_FIT__;
            }
          };
        }
        window.__MAVITY_AUTO_FIT__.applyFit();
        return 'auto';
      })();`
    : `(function() {
        ${wheelHelper}
        if (window.__MAVITY_AUTO_FIT__) {
          window.__MAVITY_AUTO_FIT__.destroy();
        }
        const z = ${Number(zoomSetting) || 1};
        document.documentElement.style.zoom = Math.abs(z - 1) < 0.005 ? '' : String(z);
        return z;
      })();`;

  let applied = 0;
  for (const p of pages) {
    const ok = await evalOnTargetWs(p.webSocketDebuggerUrl, expr);
    if (ok) applied++;
  }
  return {
    applied,
    pages: pages.map((p) => ({ title: p.title, url: p.url }))
  };
}

async function fillCredentialsOnEmbeddedBrowser(cdpConfig, entry, targetUrl = '') {
  const pages = await listEmbeddedBrowserTargets(cdpConfig);
  if (pages.length === 0) return { ok: false, error: 'No embedded browser tab open' };

  const pickHost = (u) => {
    try { return new URL(u).hostname.toLowerCase(); } catch (_) { return ''; }
  };

  let matchingPages = pages.filter((p) => vaultStore.domainMatches(entry.domain, pickHost(p.url)));
  if (targetUrl) {
    const exact = matchingPages.filter((p) => p.url === targetUrl);
    if (exact.length > 0) matchingPages = exact;
  }
  if (matchingPages.length === 0) {
    return { ok: false, error: 'Current browser tab domain does not match ' + entry.domain };
  }

  const uJson = JSON.stringify(String(entry.username || ''));
  const pJson = JSON.stringify(String(entry.password || ''));

  const expr = `
    (function mavityVaultFill() {
      const userVal = ${uJson};
      const passVal = ${pJson};

      function isVisible(el) {
        if (!el || el.disabled || el.readOnly) return false;
        const r = el.getBoundingClientRect();
        if (r.width < 10 || r.height < 10) return false;
        const cs = getComputedStyle(el);
        return cs.visibility !== 'hidden' && cs.display !== 'none' && cs.opacity !== '0';
      }

      function setNativeValue(input, val) {
        const proto = window.HTMLInputElement && window.HTMLInputElement.prototype;
        const desc = proto && Object.getOwnPropertyDescriptor(proto, 'value');
        if (desc && typeof desc.set === 'function') {
          desc.set.call(input, val);
        } else {
          input.value = val;
        }
        input.dispatchEvent(new Event('focus', { bubbles: true }));
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
      }

      function fillInDoc(doc) {
        let filledUser = false;
        let filledPass = false;
        const inputs = Array.from(doc.querySelectorAll('input')).filter(isVisible);
        const passInputs = inputs.filter((el) => (el.type || '').toLowerCase() === 'password');
        const passEl = passInputs[0] || null;

        let userEl = null;
        if (passEl) {
          const scope = passEl.form || passEl.closest('form, [role="dialog"], .login, .auth, main') || doc;
          const scopedInputs = Array.from(scope.querySelectorAll('input')).filter(isVisible);
          const idx = scopedInputs.indexOf(passEl);
          for (let i = (idx > 0 ? idx - 1 : scopedInputs.length - 1); i >= 0; i--) {
            const t = (scopedInputs[i].type || 'text').toLowerCase();
            if (['text', 'email', 'tel', 'search'].includes(t) && scopedInputs[i] !== passEl) {
              userEl = scopedInputs[i];
              break;
            }
          }
        }
        if (!userEl) {
          userEl = inputs.find((el) => {
            const t = (el.type || 'text').toLowerCase();
            if (!['text', 'email', 'tel'].includes(t)) return false;
            const hint = [el.name, el.id, el.autocomplete, el.placeholder, el.getAttribute('aria-label')].join(' ');
            return /user|account|email|mail|phone|mobile|login|账号|帐号|手机|邮箱|用户名/i.test(hint);
          }) || null;
        }

        if (userEl && userVal) {
          userEl.focus();
          setNativeValue(userEl, userVal);
          filledUser = true;
        }
        if (passEl && passVal) {
          passEl.focus();
          setNativeValue(passEl, passVal);
          filledPass = true;
        }
        return { filledUser, filledPass };
      }

      let res = fillInDoc(document);
      if (!res.filledUser && !res.filledPass) {
        const frames = Array.from(document.querySelectorAll('iframe'));
        for (const f of frames) {
          try {
            if (f.contentDocument) {
              const r = fillInDoc(f.contentDocument);
              if (r.filledUser || r.filledPass) {
                res = r;
                break;
              }
            }
          } catch (_) {}
        }
      }
      return JSON.stringify(res);
    })();
  `;

  let filledTabs = 0;
  for (const p of matchingPages) {
    const ok = await evalOnTargetWs(p.webSocketDebuggerUrl, expr);
    if (ok) filledTabs++;
  }
  return { ok: filledTabs > 0, filledTabs };
}

async function startManualPickFillOnEmbeddedBrowser(cdpConfig, entry, locale = 'zh') {
  const pages = await listEmbeddedBrowserTargets(cdpConfig);
  if (pages.length === 0) return { ok: false, error: 'No embedded browser tab open' };

  const pickHost = (u) => {
    try { return new URL(u).hostname.toLowerCase(); } catch (_) { return ''; }
  };
  const matchingPages = pages.filter((p) => vaultStore.domainMatches(entry.domain, pickHost(p.url)));
  if (matchingPages.length === 0) {
    return { ok: false, error: 'Current browser tab domain does not match ' + entry.domain };
  }

  const uJson = JSON.stringify(String(entry.username || ''));
  const pJson = JSON.stringify(String(entry.password || ''));
  const isZh = locale === 'zh';

  const expr = `
    (function startMavityManualVaultPicker() {
      if (window.__MAVITY_VAULT_PICKER__ && typeof window.__MAVITY_VAULT_PICKER__.cancel === 'function') {
        window.__MAVITY_VAULT_PICKER__.cancel();
      }

      const steps = [];
      const userVal = ${uJson};
      const passVal = ${pJson};
      const isZh = ${JSON.stringify(isZh)};
      if (userVal) steps.push({ key: 'user', val: userVal, label: isZh ? '账号输入框' : 'Username input' });
      if (passVal) steps.push({ key: 'pass', val: passVal, label: isZh ? '密码输入框' : 'Password input' });
      if (steps.length === 0) return 'empty';

      let stepIdx = 0;
      let hoveredEl = null;
      let prevOutline = '';
      let prevOutlineOffset = '';

      function setNativeValue(el, val) {
        if (el.isContentEditable) {
          el.focus();
          el.textContent = val;
          el.dispatchEvent(new Event('input', { bubbles: true }));
          return;
        }
        const proto = el.tagName === 'TEXTAREA'
          ? window.HTMLTextAreaElement && window.HTMLTextAreaElement.prototype
          : window.HTMLInputElement && window.HTMLInputElement.prototype;
        const desc = proto && Object.getOwnPropertyDescriptor(proto, 'value');
        if (desc && typeof desc.set === 'function') {
          desc.set.call(el, val);
        } else {
          el.value = val;
        }
        el.dispatchEvent(new Event('focus', { bubbles: true }));
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }

      function clearHighlight() {
        if (hoveredEl) {
          try {
            hoveredEl.style.outline = prevOutline;
            hoveredEl.style.outlineOffset = prevOutlineOffset;
          } catch (_) {}
          hoveredEl = null;
        }
      }

      const banner = document.createElement('div');
      banner.id = 'mavity-vault-picker-banner';
      banner.style.cssText =
        'position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:2147483647;' +
        'display:flex;align-items:center;gap:10px;padding:8px 14px;border-radius:999px;' +
        'background:rgba(20,24,22,0.92);color:#fff;font:500 12px/1.3 -apple-system,BlinkMacSystemFont,Segoe UI,PingFang SC,sans-serif;' +
        'box-shadow:0 8px 28px rgba(0,0,0,0.3);backdrop-filter:blur(10px);border:1px solid rgba(255,255,255,0.16);';

      const msgSpan = document.createElement('span');
      const skipBtn = document.createElement('button');
      skipBtn.type = 'button';
      skipBtn.textContent = isZh ? '跳过此项' : 'Skip';
      skipBtn.style.cssText = 'border:1px solid rgba(255,255,255,0.24);background:rgba(255,255,255,0.1);color:#fff;border-radius:999px;padding:3px 9px;font-size:11px;cursor:pointer;';

      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.textContent = isZh ? '取消 (Esc)' : 'Cancel (Esc)';
      cancelBtn.style.cssText = 'border:none;background:transparent;color:#cbd5e1;font-size:11px;cursor:pointer;';

      banner.appendChild(msgSpan);
      banner.appendChild(skipBtn);
      banner.appendChild(cancelBtn);
      (document.body || document.documentElement).appendChild(banner);

      function updateBanner() {
        const cur = steps[stepIdx];
        if (!cur) return cleanup();
        msgSpan.textContent = isZh
          ? ('Mavity 手动填充 (' + (stepIdx + 1) + '/' + steps.length + ')：请点击页面上的「' + cur.label + '」')
          : ('Mavity Pick (' + (stepIdx + 1) + '/' + steps.length + '): Click the ' + cur.label);
        skipBtn.style.display = stepIdx < steps.length - 1 ? 'inline-block' : 'none';
      }

      function findEditableTarget(node) {
        if (!node || banner.contains(node)) return null;
        if (node.matches && node.matches('input, textarea, [contenteditable="true"]')) return node;
        return node.closest ? node.closest('input, textarea, [contenteditable="true"]') : null;
      }

      function onMouseOver(ev) {
        const target = findEditableTarget(ev.target);
        if (target === hoveredEl) return;
        clearHighlight();
        if (target) {
          hoveredEl = target;
          prevOutline = target.style.outline;
          prevOutlineOffset = target.style.outlineOffset;
          target.style.outline = '2px solid #22c55e';
          target.style.outlineOffset = '2px';
        }
      }

      function onClick(ev) {
        if (banner.contains(ev.target)) return;
        const target = findEditableTarget(ev.target);
        if (!target) return;
        ev.preventDefault();
        ev.stopPropagation();
        const cur = steps[stepIdx];
        if (cur) {
          clearHighlight();
          target.focus();
          setNativeValue(target, cur.val);
        }
        stepIdx++;
        if (stepIdx >= steps.length) {
          cleanup();
        } else {
          updateBanner();
        }
      }

      function onKeyDown(ev) {
        if (ev.key === 'Escape') {
          ev.preventDefault();
          cleanup();
        }
      }

      function cleanup() {
        clearHighlight();
        document.removeEventListener('mouseover', onMouseOver, true);
        document.removeEventListener('click', onClick, true);
        window.removeEventListener('keydown', onKeyDown, true);
        banner.remove();
        delete window.__MAVITY_VAULT_PICKER__;
      }

      skipBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        stepIdx++;
        if (stepIdx >= steps.length) cleanup();
        else updateBanner();
      });
      cancelBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        cleanup();
      });

      document.addEventListener('mouseover', onMouseOver, true);
      document.addEventListener('click', onClick, true);
      window.addEventListener('keydown', onKeyDown, true);
      window.__MAVITY_VAULT_PICKER__ = { cancel: cleanup };
      updateBanner();
      return 'started';
    })();
  `;

  const ok = await evalOnTargetWs(matchingPages[0].webSocketDebuggerUrl, expr);
  return { ok };
}

function startLocalBridge(config = {}) {
  const syncCfg = Object.assign(
    { port: 37821, calendarName: 'Mavity Reminders', syncIntervalMinutes: 15, icloud: { enabled: false } },
    config.calendarSync || {}
  );
  const port = syncCfg.port || 37821;
  const getFeedUrls = () => {
    const ip = getLanIp();
    return {
      lanIp: ip,
      feedUrl: `http://${ip}:${port}/mavity.ics`,
      todoFeedUrl: `http://${ip}:${port}/mavity-reminders.ics`
    };
  };

  let icloudDirty = false;
  let lastIcloudSyncAt = 0;
  let lastClientSyncAt = 0;
  let lastClientIp = '';
  const knownClientIps = new Set(readJsonSafe(LAN_CLIENTS_FILE, []));
  const clientPresentState = new Map(); // ip -> boolean (last seen in ARP table)

  function recordClientSync(req) {
    const rawIp = String(req.socket?.remoteAddress || '').replace(/^::ffff:/, '');
    lastClientSyncAt = Date.now();
    if (rawIp && rawIp !== '127.0.0.1' && rawIp !== '::1') {
      lastClientIp = rawIp;
      clientPresentState.set(rawIp, true);
      if (!knownClientIps.has(rawIp)) {
        knownClientIps.add(rawIp);
        writeJsonSafe(LAN_CLIENTS_FILE, Array.from(knownClientIps));
      }
    }
  }

  async function flushICloudSync(reason) {
    if (!syncCfg.icloud || !syncCfg.icloud.enabled) return;
    icloudDirty = true;
    try {
      const res = await syncAllToICloud(syncCfg, getAllActiveAndDoneReminders());
      if (res && res.ok !== false) {
        icloudDirty = false;
        lastIcloudSyncAt = Date.now();
        console.log(`[Mavity:bridge] iCloud sync completed (${reason}).`);
      }
    } catch (err) {
      console.warn(`[Mavity:bridge] iCloud sync deferred (${reason}): ${err.message}`);
    }
  }

  let manualReminders = readJsonSafe(REMINDERS_FILE, []);
  if (!Array.isArray(manualReminders)) manualReminders = [];

  let watchedFiles = Array.from(new Set([
    ...((Array.isArray(syncCfg.watchMarkdownFiles) ? syncCfg.watchMarkdownFiles : []).map(expandHome)),
    ...((Array.isArray(readJsonSafe(WATCHED_MD_FILE, [])) ? readJsonSafe(WATCHED_MD_FILE, []) : []).map(expandHome))
  ])).filter(Boolean);

  let markdownReminders = [];
  const fileWatchers = new Map();
  let mdDebounce = null;
  let activeThemePayload = null;
  let activeBrowserZoom = 'auto'; // number (0.35..2.5) or 'auto' (live resize-synced fit)
  const knownBrowserTargets = new Map(); // targetId -> url (auto-attach wheel zoom on new/navigated pages)
  const externalTaskSources = new Map(); // source -> { updatedAt, tasks: [...] }

  function getAllActiveAndDoneReminders() {
    // Merge markdown-sourced reminders + manual UI reminders (one-way: MD -> iOS)
    return [...markdownReminders, ...manualReminders];
  }

  function reloadWatchedMarkdown(pushToICloud = false) {
    const parsedAll = [];
    for (const filePath of watchedFiles) {
      try {
        if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) continue;
        const content = fs.readFileSync(filePath, 'utf8');
        const items = parseMarkdownReminders(content, filePath);
        parsedAll.push(...items);
      } catch (err) {
        console.warn(`[Mavity:bridge] Failed reading watched markdown "${filePath}": ${err.message}`);
      }
    }
    markdownReminders = parsedAll;
    const activeCount = markdownReminders.filter((i) => !i.done).length;
    if (watchedFiles.length > 0) {
      console.log(`[Mavity:bridge] Parsed ${activeCount} active (${markdownReminders.length} total) reminder(s) from ${watchedFiles.length} Markdown file(s).`);
    }
    if (pushToICloud && syncCfg.icloud && syncCfg.icloud.enabled) {
      flushICloudSync('markdown-update');
    }
  }

  function refreshMarkdownWatchers() {
    for (const [fp, w] of fileWatchers.entries()) {
      if (!watchedFiles.includes(fp)) {
        try { w.close(); } catch (_) {}
        fileWatchers.delete(fp);
      }
    }
    for (const fp of watchedFiles) {
      if (fileWatchers.has(fp)) continue;
      if (!fs.existsSync(fp)) continue;
      try {
        // Watch parent dir so atomic editor saves (rename/replace) are always caught
        const dir = path.dirname(fp);
        const base = path.basename(fp).toLowerCase();
        const watcher = fs.watch(dir, (_ev, filename) => {
          if (filename && filename.toLowerCase() !== base) return;
          clearTimeout(mdDebounce);
          mdDebounce = setTimeout(() => {
            reloadWatchedMarkdown(true);
          }, 400);
        });
        fileWatchers.set(fp, watcher);
      } catch (err) {
        console.warn(`[Mavity:bridge] Watch unavailable for "${fp}": ${err.message}`);
      }
    }
  }

  reloadWatchedMarkdown(true);
  refreshMarkdownWatchers();

  // Desktop Dynamic Island state + auto-managed Windows WPF overlay process
  let islandSnapshot = {
    updatedAt: 0,
    desktopMode: (config.dynamicIsland && config.dynamicIsland.desktopMode) || 'background',
    windowHidden: false,
    locale: 'zh',
    theme: { bg: '#f4f6f0', fg: '#18241c', primary: '#3e7a55', muted: '#6e7c72' },
    tasks: []
  };
  let desktopIslandVisible = false;
  let desktopIslandProc = null;

  function syncDesktopIslandProcess(mode) {
    if (process.platform !== 'win32') return;
    if (mode === 'off') {
      if (desktopIslandProc && !desktopIslandProc.killed) {
        try { desktopIslandProc.kill(); } catch (_) {}
      }
      desktopIslandProc = null;
      return;
    }
    if (desktopIslandProc && !desktopIslandProc.killed) return;
    const psScript = path.join(ROOT_DIR, 'scripts', 'desktop-island.ps1');
    if (!fs.existsSync(psScript)) return;
    try {
      const child = spawn(
        'powershell.exe',
        ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', psScript, '-BridgePort', String(port)],
        { detached: false, stdio: 'ignore', windowsHide: true }
      );
      child.on('exit', () => {
        if (desktopIslandProc === child) desktopIslandProc = null;
      });
      desktopIslandProc = child;
    } catch (_) {}
  }

  const server = http.createServer(async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      return res.end();
    }

    const parsedUrl = new URL(req.url || '/', `http://127.0.0.1:${port}`);
    const pathname = parsedUrl.pathname;

    try {
      // --- Official Release Auto-Update Endpoints ---
      if (req.method === 'GET' && pathname === '/api/update/check') {
        const enabled = config.runtime?.autoUpdate !== false;
        if (!enabled) {
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          return res.end(JSON.stringify({ ok: true, disabled: true, currentVersion: updater.getLocalVersion(), hasUpdate: false }));
        }
        const force = parsedUrl.searchParams.get('force') === '1';
        const info = await updater.checkForUpdates(force);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-cache' });
        return res.end(JSON.stringify(info));
      }

      if (req.method === 'POST' && pathname === '/api/update/apply') {
        const enabled = config.runtime?.autoUpdate !== false;
        if (!enabled) {
          res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
          return res.end(JSON.stringify({ ok: false, error: 'Updater disabled in local config' }));
        }
        const result = await updater.applyUpdate();
        if (result && result.ok) {
          // Trigger fresh re-injection with the newly updated code
          try {
            spawn(process.execPath, [path.join(ROOT_DIR, 'scripts', 'launch.js'), '--once'], {
              cwd: ROOT_DIR,
              detached: true,
              stdio: 'ignore',
              windowsHide: true
            }).unref();
          } catch (_) {}
        }
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify(result));
      }

      // --- Built-in Static Assets Endpoint (e.g. sponsor QR images in assets/) ---
      if (req.method === 'GET' && pathname.startsWith('/api/assets/')) {
        const relName = path.basename(decodeURIComponent(pathname.slice('/api/assets/'.length)));
        const assetPath = path.join(ROOT_DIR, 'assets', relName);
        const ext = path.extname(relName).toLowerCase();
        if (!relName || !IMAGE_MIMES[ext] || !fs.existsSync(assetPath) || !fs.statSync(assetPath).isFile()) {
          res.writeHead(404, { 'Content-Type': 'text/plain' });
          return res.end('Asset not found');
        }
        res.writeHead(200, {
          'Content-Type': IMAGE_MIMES[ext],
          'Cache-Control': 'public, max-age=3600'
        });
        return fs.createReadStream(assetPath).pipe(res);
      }

      // --- Production Diagnostics & Log Collection Endpoints ---
      if (req.method === 'POST' && pathname === '/api/logs/ingest') {
        const body = await readJsonBody(req);
        const level = ['debug', 'info', 'warn', 'error'].includes(body.level) ? body.level : 'info';
        const scope = 'ui:' + String(body.scope || 'runtime').slice(0, 32);
        const msg = String(body.message || '').slice(0, 800);
        if (msg) logger.write(level, scope, msg, body.meta || null);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ ok: true }));
      }

      if (req.method === 'GET' && pathname === '/api/logs/recent') {
        const maxLines = Math.min(1000, Math.max(20, Number(parsedUrl.searchParams.get('lines') || 200)));
        const lines = logger.readRecentLines(maxLines);
        const header = logger.buildDiagnosticHeader({ bridgePort: port });
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-cache' });
        return res.end(JSON.stringify({ ok: true, header, lines, logsDir: LOGS_DIR }));
      }

      if (req.method === 'POST' && pathname === '/api/logs/open') {
        fs.mkdirSync(LOGS_DIR, { recursive: true });
        openWithOs(LOGS_DIR, false);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ ok: true, logsDir: LOGS_DIR }));
      }

      // --- Dynamic Wallpaper Upload & Range-Streaming Endpoints (MP4 / WebM / GIF / Image) ---
      if (req.method === 'POST' && pathname === '/api/wallpaper/upload') {
        const mime = String(req.headers['content-type'] || 'application/octet-stream').split(';')[0].trim().toLowerCase();
        const isVideo = mime.startsWith('video/');
        const extMap = {
          'video/mp4': '.mp4',
          'video/webm': '.webm',
          'video/quicktime': '.mp4',
          'image/gif': '.gif',
          'image/webp': '.webp',
          'image/png': '.png',
          'image/jpeg': '.jpg'
        };
        const ext = extMap[mime] || (isVideo ? '.mp4' : '.png');
        const chunks = [];
        let totalBytes = 0;
        const MAX_BYTES = 150 * 1024 * 1024; // 150MB cap
        await new Promise((resolve, reject) => {
          req.on('data', (chunk) => {
            totalBytes += chunk.length;
            if (totalBytes > MAX_BYTES) {
              req.destroy();
              return reject(new Error('File too large (max 150MB)'));
            }
            chunks.push(chunk);
          });
          req.on('end', resolve);
          req.on('error', reject);
        });
        fs.mkdirSync(DATA_DIR, { recursive: true });
        const filePath = path.join(DATA_DIR, 'custom-wallpaper' + ext);
        fs.writeFileSync(filePath, Buffer.concat(chunks));
        writeJsonSafe(WALLPAPER_META_FILE, {
          filePath,
          mime,
          mediaType: isVideo ? 'video' : 'image',
          updatedAt: Date.now()
        });
        const ts = Date.now();
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({
          ok: true,
          mediaType: isVideo ? 'video' : 'image',
          url: `http://127.0.0.1:${port}/api/wallpaper/current?t=${ts}`
        }));
      }

      if (req.method === 'GET' && pathname === '/api/wallpaper/current') {
        const meta = readJsonSafe(WALLPAPER_META_FILE, null);
        if (!meta || !meta.filePath || !fs.existsSync(meta.filePath)) {
          res.writeHead(404, { 'Content-Type': 'text/plain' });
          return res.end('No custom wallpaper');
        }
        const stat = fs.statSync(meta.filePath);
        const ext = path.extname(meta.filePath).toLowerCase();
        const mime = meta.mime || VIDEO_MIMES[ext] || IMAGE_MIMES[ext] || 'application/octet-stream';
        const range = req.headers.range;
        if (range) {
          const m = range.match(/bytes=(\d+)-(\d*)/);
          const start = m ? parseInt(m[1], 10) : 0;
          const end = m && m[2] ? Math.min(parseInt(m[2], 10), stat.size - 1) : stat.size - 1;
          res.writeHead(206, {
            'Content-Range': `bytes ${start}-${end}/${stat.size}`,
            'Accept-Ranges': 'bytes',
            'Content-Length': (end - start) + 1,
            'Content-Type': mime,
            'Cache-Control': 'no-cache'
          });
          return fs.createReadStream(meta.filePath, { start, end }).pipe(res);
        }
        res.writeHead(200, {
          'Content-Length': stat.size,
          'Accept-Ranges': 'bytes',
          'Content-Type': mime,
          'Cache-Control': 'no-cache'
        });
        return fs.createReadStream(meta.filePath).pipe(res);
      }

      // --- Saved Wallpapers Vault (auto-saved after >= 24h of use) ---
      const listSavedWallpapers = () => {
        const raw = readJsonSafe(SAVED_WALLPAPERS_INDEX, []);
        const arr = Array.isArray(raw) ? raw : [];
        const valid = [];
        for (const item of arr) {
          if (!item || !item.id) continue;
          if (item.filename) {
            const fp = path.join(SAVED_WALLPAPERS_DIR, item.filename);
            if (!fs.existsSync(fp)) continue;
            valid.push({
              ...item,
              url: `http://127.0.0.1:${port}/api/wallpaper/saved/${encodeURIComponent(item.filename)}`
            });
          } else if (item.sourceUrl) {
            valid.push({
              ...item,
              url: item.sourceUrl
            });
          }
        }
        return valid;
      };

      if (req.method === 'GET' && pathname === '/api/wallpaper/saved') {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-cache' });
        return res.end(JSON.stringify({ ok: true, items: listSavedWallpapers() }));
      }

      if (req.method === 'POST' && pathname === '/api/wallpaper/saved') {
        const body = await readJsonBody(req);
        const src = String(body.src || '').trim();
        if (!src) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          return res.end(JSON.stringify({ ok: false, error: 'Missing src' }));
        }
        fs.mkdirSync(SAVED_WALLPAPERS_DIR, { recursive: true });
        const extByMime = {
          'image/jpeg': '.jpg',
          'image/jpg': '.jpg',
          'image/png': '.png',
          'image/webp': '.webp',
          'image/gif': '.gif',
          'video/mp4': '.mp4',
          'video/webm': '.webm',
          'video/quicktime': '.mp4'
        };
        let hash = '';
        let filename = '';
        let mime = 'image/jpeg';
        let mediaType = body.mediaType === 'video' ? 'video' : 'image';
        let sourceUrl = '';

        const dataMatch = src.match(/^data:([^;]+);base64,(.+)$/i);
        if (dataMatch) {
          mime = dataMatch[1].toLowerCase().trim();
          const buf = Buffer.from(dataMatch[2], 'base64');
          hash = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16);
          const ext = extByMime[mime] || '.jpg';
          filename = `wp-${hash}${ext}`;
          mediaType = mime.startsWith('video/') ? 'video' : 'image';
          const dest = path.join(SAVED_WALLPAPERS_DIR, filename);
          if (!fs.existsSync(dest)) fs.writeFileSync(dest, buf);
        } else if (/^http:\/\/127\.0\.0\.1:\d+\/api\/wallpaper\/current/i.test(src)) {
          const meta = readJsonSafe(WALLPAPER_META_FILE, null);
          if (!meta || !meta.filePath || !fs.existsSync(meta.filePath)) {
            res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
            return res.end(JSON.stringify({ ok: false, error: 'Current wallpaper file not found' }));
          }
          const buf = fs.readFileSync(meta.filePath);
          hash = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16);
          const ext = path.extname(meta.filePath).toLowerCase() || '.jpg';
          mime = meta.mime || VIDEO_MIMES[ext] || IMAGE_MIMES[ext] || 'application/octet-stream';
          mediaType = meta.mediaType || (mime.startsWith('video/') ? 'video' : 'image');
          filename = `wp-${hash}${ext}`;
          const dest = path.join(SAVED_WALLPAPERS_DIR, filename);
          if (!fs.existsSync(dest)) fs.writeFileSync(dest, buf);
        } else {
          sourceUrl = src;
          hash = crypto.createHash('sha256').update(src).digest('hex').slice(0, 16);
          mediaType = /\.(mp4|webm|mov)(\?|#|$)/i.test(src) ? 'video' : mediaType;
        }

        const existing = readJsonSafe(SAVED_WALLPAPERS_INDEX, []);
        const arr = Array.isArray(existing) ? existing.filter((x) => x && x.hash !== hash) : [];
        const entry = {
          id: 'wp_' + hash,
          hash,
          filename: filename || undefined,
          sourceUrl: sourceUrl || undefined,
          mime,
          mediaType,
          position: ['top', 'center', 'bottom'].includes(body.position) ? body.position : 'center',
          usedMs: Number(body.usedMs) || 86400000,
          savedAt: Date.now()
        };
        arr.unshift(entry);

        // Cap at 30 saved wallpapers; clean up oldest pruned file
        while (arr.length > 30) {
          const removed = arr.pop();
          if (removed && removed.filename) {
            try { fs.unlinkSync(path.join(SAVED_WALLPAPERS_DIR, removed.filename)); } catch (_) {}
          }
        }
        writeJsonSafe(SAVED_WALLPAPERS_INDEX, arr);

        const items = listSavedWallpapers();
        const savedItem = items.find((x) => x.id === entry.id) || entry;
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ ok: true, item: savedItem, items }));
      }

      if (req.method === 'GET' && pathname.startsWith('/api/wallpaper/saved/')) {
        const fname = decodeURIComponent(pathname.slice('/api/wallpaper/saved/'.length));
        if (!/^[a-zA-Z0-9._-]+$/.test(fname)) {
          res.writeHead(400, { 'Content-Type': 'text/plain' });
          return res.end('Invalid filename');
        }
        const fp = path.join(SAVED_WALLPAPERS_DIR, fname);
        if (!fs.existsSync(fp)) {
          res.writeHead(404, { 'Content-Type': 'text/plain' });
          return res.end('Not found');
        }
        const stat = fs.statSync(fp);
        const ext = path.extname(fp).toLowerCase();
        const mime = VIDEO_MIMES[ext] || IMAGE_MIMES[ext] || 'application/octet-stream';
        const range = req.headers.range;
        if (range) {
          const m = range.match(/bytes=(\d+)-(\d*)/);
          const start = m ? parseInt(m[1], 10) : 0;
          const end = m && m[2] ? Math.min(parseInt(m[2], 10), stat.size - 1) : stat.size - 1;
          res.writeHead(206, {
            'Content-Range': `bytes ${start}-${end}/${stat.size}`,
            'Accept-Ranges': 'bytes',
            'Content-Length': (end - start) + 1,
            'Content-Type': mime,
            'Cache-Control': 'public, max-age=86400'
          });
          return fs.createReadStream(fp, { start, end }).pipe(res);
        }
        res.writeHead(200, {
          'Content-Length': stat.size,
          'Accept-Ranges': 'bytes',
          'Content-Type': mime,
          'Cache-Control': 'public, max-age=86400'
        });
        return fs.createReadStream(fp).pipe(res);
      }

      if (req.method === 'DELETE' && pathname.startsWith('/api/wallpaper/saved/')) {
        const targetId = decodeURIComponent(pathname.slice('/api/wallpaper/saved/'.length));
        const existing = readJsonSafe(SAVED_WALLPAPERS_INDEX, []);
        const arr = Array.isArray(existing) ? existing : [];
        const removed = arr.find((x) => x && x.id === targetId);
        const next = arr.filter((x) => x && x.id !== targetId);
        if (removed && removed.filename) {
          try { fs.unlinkSync(path.join(SAVED_WALLPAPERS_DIR, removed.filename)); } catch (_) {}
        }
        writeJsonSafe(SAVED_WALLPAPERS_INDEX, next);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ ok: true, items: listSavedWallpapers() }));
      }

      // --- Embedded Browser Encrypted Credential Vault Endpoints ---
      if (req.method === 'GET' && pathname === '/api/vault/status') {
        const pages = await listEmbeddedBrowserTargets(config.cdp);
        const hosts = pages.map((p) => {
          try { return new URL(p.url).hostname.toLowerCase(); } catch (_) { return ''; }
        }).filter(Boolean);
        const activeHost = hosts[0] || '';
        const entries = vaultStore.listSanitized(activeHost);
        const matchingCount = entries.filter((e) => hosts.some((h) => vaultStore.domainMatches(e.domain, h))).length;
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-cache' });
        return res.end(JSON.stringify({
          ok: true,
          hasBrowserTab: pages.length > 0,
          activeHost,
          activeHosts: Array.from(new Set(hosts)),
          matchingCount,
          engine: vaultStore.getEngineName(),
          entries
        }));
      }

      if (req.method === 'POST' && pathname === '/api/vault/save') {
        const body = await readJsonBody(req);
        const id = vaultStore.upsertEntry({
          id: body.id || '',
          domain: body.domain || '',
          label: body.label || '',
          username: body.username || '',
          password: body.password || ''
        });
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ ok: true, id }));
      }

      if (req.method === 'POST' && pathname === '/api/vault/delete') {
        const body = await readJsonBody(req);
        const deleted = vaultStore.deleteEntry(String(body.id || ''));
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ ok: true, deleted }));
      }

      if (req.method === 'POST' && pathname === '/api/vault/fill') {
        const body = await readJsonBody(req);
        const secret = vaultStore.getSecretById(String(body.id || ''));
        if (!secret) {
          res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
          return res.end(JSON.stringify({ ok: false, error: 'Credential not found' }));
        }
        const result = await fillCredentialsOnEmbeddedBrowser(config.cdp, secret, body.targetUrl || '');
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify(result));
      }

      if (req.method === 'POST' && pathname === '/api/vault/pick-fill') {
        const body = await readJsonBody(req);
        const secret = vaultStore.getSecretById(String(body.id || ''));
        if (!secret) {
          res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
          return res.end(JSON.stringify({ ok: false, error: 'Credential not found' }));
        }
        const result = await startManualPickFillOnEmbeddedBrowser(config.cdp, secret, body.locale || 'zh');
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify(result));
      }

      // --- Embedded Browser Zoom Endpoints ---
      if (req.method === 'GET' && pathname === '/api/browser/status') {
        const pages = await listEmbeddedBrowserTargets(config.cdp);
        const activeIds = new Set(pages.map((p) => p.id));
        for (const id of knownBrowserTargets.keys()) {
          if (!activeIds.has(id)) knownBrowserTargets.delete(id);
        }
        const newlyOpened = pages.filter((p) => knownBrowserTargets.get(p.id) !== p.url);
        if (newlyOpened.length > 0) {
          for (const p of newlyOpened) knownBrowserTargets.set(p.id, p.url);
          applyZoomToEmbeddedBrowsers(config.cdp, activeBrowserZoom, port, newlyOpened).catch(() => {});
        }
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({
          ok: true,
          hasBrowserTab: pages.length > 0,
          zoom: activeBrowserZoom,
          pages: pages.map((p) => ({ title: p.title, url: p.url }))
        }));
      }

      if (req.method === 'POST' && pathname === '/api/browser/zoom') {
        const body = await readJsonBody(req);
        const nextZoom = body.zoom === 'auto'
          ? 'auto'
          : Math.max(0.35, Math.min(2.5, Number(body.zoom) || 1));
        activeBrowserZoom = nextZoom;
        if (body.fromPage) {
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          return res.end(JSON.stringify({ ok: true, zoom: activeBrowserZoom, syncedFromPage: true }));
        }
        const result = await applyZoomToEmbeddedBrowsers(config.cdp, activeBrowserZoom, port);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ ok: true, zoom: activeBrowserZoom, ...result }));
      }

      // --- External / IDE Task Reporting Endpoints (for Dynamic Island) ---
      if (req.method === 'POST' && pathname === '/api/tasks/report') {
        const body = await readJsonBody(req);
        const source = String(body.source || 'IDE').trim().slice(0, 24);
        const tasks = Array.isArray(body.tasks) ? body.tasks.slice(0, 50) : [];
        externalTaskSources.set(source, { updatedAt: Date.now(), tasks });
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ ok: true, source, count: tasks.length }));
      }

      if (req.method === 'GET' && pathname === '/api/tasks/live') {
        const now = Date.now();
        const merged = [];
        for (const [source, entry] of externalTaskSources.entries()) {
          if (now - entry.updatedAt > 20000) {
            externalTaskSources.delete(source);
            continue;
          }
          for (const task of entry.tasks) {
            merged.push(Object.assign({ source }, task));
          }
        }
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ ok: true, tasks: merged }));
      }

      // --- Theme State Persistence (survives Antigravity random localhost port changes) ---
      if (req.method === 'GET' && pathname === '/api/theme/state') {
        const saved = readJsonSafe(path.join(DATA_DIR, 'theme-state.json'), null);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-cache' });
        return res.end(JSON.stringify({ ok: true, state: saved }));
      }

      if (req.method === 'POST' && pathname === '/api/theme/state') {
        const body = await readJsonBody(req);
        if (body && typeof body === 'object') {
          writeJsonSafe(path.join(DATA_DIR, 'theme-state.json'), body);
        }
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ ok: true }));
      }

      // --- Quota Monitor State Persistence (per-account, survives random localhost port changes) ---
      if (req.method === 'GET' && pathname === '/api/quota/state') {
        const acct = String(parsedUrl.searchParams.get('account') || 'default').replace(/[^a-zA-Z0-9_.-]/g, '').slice(0, 64) || 'default';
        const store = readJsonSafe(path.join(DATA_DIR, 'quota-state.json'), null);
        const saved = (store && store.accounts && store.accounts[acct]) ? store.accounts[acct] : null;
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-cache' });
        return res.end(JSON.stringify({ ok: true, account: acct, state: saved }));
      }

      if (req.method === 'POST' && pathname === '/api/quota/state') {
        const acct = String(parsedUrl.searchParams.get('account') || 'default').replace(/[^a-zA-Z0-9_.-]/g, '').slice(0, 64) || 'default';
        const body = await readJsonBody(req);
        if (body && typeof body === 'object') {
          const filePath = path.join(DATA_DIR, 'quota-state.json');
          const store = readJsonSafe(filePath, {});
          const nextStore = (store && typeof store === 'object' && store.accounts && typeof store.accounts === 'object')
            ? store
            : { accounts: {} };
          nextStore.accounts[acct] = body;
          writeJsonSafe(filePath, nextStore);
        }
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ ok: true, account: acct }));
      }

      // --- Full Conversation Outline from Local Transcript (bypasses virtual-scroll DOM truncation) ---
      if (req.method === 'GET' && pathname === '/api/chat/outline') {
        const convId = String(parsedUrl.searchParams.get('convId') || '').trim();
        if (!/^[a-f0-9-]{8,64}$/i.test(convId)) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          return res.end(JSON.stringify({ ok: false, error: 'Invalid convId' }));
        }
        const transcriptPath = path.join(os.homedir(), '.gemini', 'antigravity', 'brain', convId, '.system_generated', 'logs', 'transcript.jsonl');
        if (!fs.existsSync(transcriptPath)) {
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-cache' });
          return res.end(JSON.stringify({ ok: true, convId, source: 'none', turns: [] }));
        }
        try {
          const raw = fs.readFileSync(transcriptPath, 'utf8');
          const lines = raw.split(/\r?\n/);
          const turns = [];
          for (let i = 0; i < lines.length; i++) {
            const ln = lines[i].trim();
            if (!ln || ln[0] !== '{') continue;
            let obj;
            try { obj = JSON.parse(ln); } catch (_) { continue; }
            if (obj.type !== 'USER_INPUT') continue;
            if (obj.source && obj.source !== 'USER_EXPLICIT') continue;
            let content = String(obj.content || '');
            const reqMatch = content.match(/<USER_REQUEST>([\s\S]*?)<\/USER_REQUEST>/i);
            if (reqMatch) content = reqMatch[1];
            const clean = content.trim().replace(/\s+/g, ' ');
            if (!clean) continue;
            const idx = turns.length;
            turns.push({
              idx,
              key: idx + ':' + clean.slice(0, 32),
              text: clean.slice(0, 120),
              matchPrefix: clean.slice(0, 40),
              createdAt: obj.created_at || ''
            });
          }
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-cache' });
          return res.end(JSON.stringify({ ok: true, convId, source: 'transcript', turns }));
        } catch (err) {
          res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
          return res.end(JSON.stringify({ ok: false, error: err.message }));
        }
      }

      // --- Exact Conversation Context Window & Token Stats from Local Transcript ---
      if (req.method === 'GET' && pathname === '/api/chat/context') {
        const convId = String(parsedUrl.searchParams.get('convId') || '').trim();
        if (!/^[a-f0-9-]{8,64}$/i.test(convId)) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          return res.end(JSON.stringify({ ok: false, error: 'Invalid convId' }));
        }
        const transcriptPath = path.join(os.homedir(), '.gemini', 'antigravity', 'brain', convId, '.system_generated', 'logs', 'transcript.jsonl');
        if (!fs.existsSync(transcriptPath)) {
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-cache' });
          return res.end(JSON.stringify({ ok: true, convId, source: 'none' }));
        }
        try {
          const raw = fs.readFileSync(transcriptPath, 'utf8');
          const lines = raw.split(/\r?\n/);
          let userTurns = 0;
          let aiTurns = 0;
          let maxStep = 0;
          let lastModel = '';
          let contextTokens = 0;
          let cacheReadTokens = 0;
          let inputTokens = 0;
          let toolChars = 0;
          let proseChars = 0;

          for (let i = 0; i < lines.length; i++) {
            const ln = lines[i].trim();
            if (!ln || ln[0] !== '{') continue;
            let obj;
            try { obj = JSON.parse(ln); } catch (_) { continue; }
            if (typeof obj.step_index === 'number' && obj.step_index + 1 > maxStep) {
              maxStep = obj.step_index + 1;
            }
            const cLen = typeof obj.content === 'string' ? obj.content.length : 0;
            if (obj.type === 'USER_INPUT' && (!obj.source || obj.source === 'USER_EXPLICIT')) {
              userTurns += 1;
              proseChars += cLen;
            } else if (obj.type === 'PLANNER_RESPONSE') {
              aiTurns += 1;
              proseChars += cLen;
              if (obj.model) lastModel = String(obj.model);
              const inp = Number(obj.input_tokens) || 0;
              const cache = Number(obj.cache_read_tokens) || 0;
              const out = Number(obj.output_tokens) || 0;
              if (inp + cache + out > 0) {
                inputTokens = inp;
                cacheReadTokens = cache;
                contextTokens = inp + cache + out;
              }
            } else if (obj.type === 'GENERIC') {
              toolChars += cLen;
            }
          }

          const totalChars = proseChars + toolChars;
          const noisePct = totalChars > 0 ? Math.min(100, Math.round((toolChars / totalChars) * 100)) : 0;
          const windowTokens = /claude|sonnet|opus|haiku/i.test(lastModel) ? 200000 : 1000000;
          const fillPct = Math.min(100, Math.round((contextTokens / windowTokens) * 100));

          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-cache' });
          return res.end(JSON.stringify({
            ok: true,
            convId,
            source: 'transcript',
            model: lastModel,
            contextTokens,
            windowTokens,
            fillPct,
            userTurns,
            aiTurns,
            totalSteps: maxStep,
            noisePct,
            cacheReadTokens,
            inputTokens
          }));
        } catch (err) {
          res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
          return res.end(JSON.stringify({ ok: false, error: err.message }));
        }
      }

      // --- Third-Party Plugin Theme Sync Endpoint ---
      if (req.method === 'POST' && pathname === '/api/theme/sync') {
        const body = await readJsonBody(req);
        activeThemePayload = {
          active: Boolean(body.active),
          themeId: body.themeId || 'native',
          mode: body.mode || 'auto',
          cssText: String(body.cssText || '')
        };
        const result = await syncThemeToPluginIframes(config.cdp, activeThemePayload);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ ok: true, ...result }));
      }

      // --- Desktop Dynamic Island Relay Endpoints ---
      if (req.method === 'POST' && pathname === '/api/island/state') {
        const body = await readJsonBody(req);
        const mode = ['background', 'always', 'off'].includes(body.desktopMode) ? body.desktopMode : 'background';
        islandSnapshot = {
          updatedAt: Date.now(),
          desktopMode: mode,
          windowHidden: Boolean(body.windowHidden),
          locale: body.locale === 'en' ? 'en' : 'zh',
          theme: body.theme && typeof body.theme === 'object' ? body.theme : islandSnapshot.theme,
          tasks: Array.isArray(body.tasks) ? body.tasks : []
        };
        if (mode === 'off') desktopIslandVisible = false;
        syncDesktopIslandProcess(mode);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ ok: true, desktopVisible: desktopIslandVisible }));
      }

      if (req.method === 'POST' && pathname === '/api/island/handoff') {
        const body = await readJsonBody(req);
        desktopIslandVisible = Boolean(body.desktopVisible);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ ok: true, desktopVisible: desktopIslandVisible }));
      }

      if (req.method === 'POST' && pathname === '/api/island/jump') {
        const body = await readJsonBody(req);
        const taskId = String(body.taskId || '').replace(/^ide:/, '').trim();
        const title = String(body.title || '').trim();
        let jumped = false;
        if (taskId || title) {
          const { targets } = await fetchCdpTargets(config.cdp);
          const mainPage = targets.find((t) =>
            t && t.type === 'page' && t.webSocketDebuggerUrl &&
            /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/i.test(String(t.url || ''))
          );
          if (mainPage) {
            const expr = `(() => {
              if (window.__MAVITY_ISLAND__ && typeof window.__MAVITY_ISLAND__.jump === 'function') {
                return window.__MAVITY_ISLAND__.jump(${JSON.stringify(taskId)}, ${JSON.stringify(title)});
              }
              return false;
            })()`;
            jumped = await evalOnTargetWs(mainPage.webSocketDebuggerUrl, expr);
          }
        }
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ ok: true, jumped }));
      }

      if (req.method === 'GET' && pathname === '/api/island/state') {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-cache' });
        return res.end(JSON.stringify(islandSnapshot));
      }

      // --- Calendar Sync Endpoints ---
      if (req.method === 'GET' && pathname === '/api/status') {
        const allItems = getAllActiveAndDoneReminders();
        const urls = getFeedUrls();
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({
          ok: true,
          count: allItems.filter((i) => !i.done).length,
          totalCount: allItems.length,
          markdownItems: markdownReminders,
          watchedFiles,
          feedUrl: urls.feedUrl,
          todoFeedUrl: urls.todoFeedUrl,
          icloudEnabled: Boolean(syncCfg.icloud && syncCfg.icloud.enabled),
          icloudDirty,
          lastIcloudSyncAt,
          lastClientSyncAt,
          lastClientIp,
          knownClientCount: knownClientIps.size
        }));
      }

      if (req.method === 'GET' && (pathname === '/mavity.ics' || pathname === '/mavity-reminders.ics')) {
        recordClientSync(req);
        reloadWatchedMarkdown(false);
        const mode = pathname === '/mavity-reminders.ics' ? 'vtodo' : 'vevent';
        const activeItems = enrichItemsWithRevisions(
          getAllActiveAndDoneReminders().filter((i) => !i.done)
        );
        const etag = buildFeedEtag(activeItems, mode, syncCfg.calendarName);
        const ifNoneMatch = String(req.headers['if-none-match'] || '').trim();
        if (ifNoneMatch && (ifNoneMatch === etag || ifNoneMatch === 'W/' + etag)) {
          res.writeHead(304, {
            'ETag': etag,
            'Cache-Control': 'no-cache, must-revalidate'
          });
          return res.end();
        }
        res.writeHead(200, {
          'Content-Type': 'text/calendar; charset=utf-8',
          'ETag': etag,
          'Cache-Control': 'no-cache, must-revalidate'
        });
        return res.end(buildIcs(activeItems, mode, syncCfg.calendarName));
      }

      if (req.method === 'POST' && pathname === '/api/reminders') {
        const body = await readJsonBody(req);
        if (!Array.isArray(body.items)) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ ok: false, error: 'items array required' }));
        }
        manualReminders = body.items;
        writeJsonSafe(REMINDERS_FILE, manualReminders);
        if (syncCfg.icloud && syncCfg.icloud.enabled) {
          flushICloudSync('manual-update');
        }
        const urls = getFeedUrls();
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({
          ok: true,
          count: getAllActiveAndDoneReminders().filter((i) => !i.done).length,
          markdownItems: markdownReminders,
          watchedFiles,
          feedUrl: urls.feedUrl,
          todoFeedUrl: urls.todoFeedUrl
        }));
      }

      if (req.method === 'POST' && pathname === '/api/capture/append') {
        const body = await readJsonBody(req);
        const title = String(body.title || '').trim();
        if (!title) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ ok: false, error: 'Title is required' }));
        }
        const targetFile = expandHome(String(body.targetFile || '').trim()) || watchedFiles[0];
        if (!targetFile) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ ok: false, error: 'No watched Markdown file configured in config.local.json' }));
        }

        fs.mkdirSync(path.dirname(targetFile), { recursive: true });
        const existing = fs.existsSync(targetFile) ? fs.readFileSync(targetFile, 'utf8') : '';
        const todayStr = new Date().toISOString().slice(0, 10);
        const dueStr = String(body.dueDate || '').trim() || '无';
        const priority = String(body.priority || '中').trim();
        const notes = String(body.notes || '').trim();

        // Detect whether the file uses numbered `## N. Title` format
        const numRe = /^##\s+(\d+)[.、\s]/gm;
        let maxNum = 0;
        let nm;
        while ((nm = numRe.exec(existing)) !== null) {
          const n = Number(nm[1]);
          if (n > maxNum) maxNum = n;
        }

        let block = '';
        if (maxNum > 0 || /##\s+\d+\./.test(existing) || existing.includes('跟进清单')) {
          const nextNum = maxNum + 1;
          block =
            `\n---\n\n## ${nextNum}. ${title}\n` +
            `- **状态**：待处理\n` +
            `- **优先级**：${priority}\n` +
            `- **记录日期**：${todayStr}\n` +
            `- **提醒节奏**：单次提醒\n` +
            `- **下次提醒**：${dueStr}\n` +
            (notes ? `- **备注**：${notes}\n` : '') +
            `- **跟进清单**：\n` +
            `  - [ ] ${title}\n`;
        } else {
          block = `\n- [ ] ${title}${dueStr !== '无' ? ` (${dueStr})` : ''}\n`;
        }

        fs.appendFileSync(targetFile, block, 'utf8');
        reloadWatchedMarkdown(true);

        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({
          ok: true,
          file: path.basename(targetFile),
          activeCount: markdownReminders.filter((i) => !i.done).length
        }));
      }

      if (req.method === 'POST' && pathname === '/api/reminders/icloud-test') {
        const ic = syncCfg.icloud || {};
        if (!ic.appleId || !ic.appPassword) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ ok: false, error: 'Please configure calendarSync.icloud.appleId and appPassword in config.json.' }));
        }
        const discovered = await discoverICloudCalendars(ic.appleId, ic.appPassword);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ ok: true, calendars: discovered.calendars }));
      }

      if (req.method === 'POST' && pathname === '/api/reminders/watch') {
        const body = await readJsonBody(req);
        const fp = expandHome(String(body.filePath || '').trim());
        if (!fp || !fs.existsSync(fp) || !fs.statSync(fp).isFile()) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ ok: false, error: 'Markdown file not found' }));
        }
        if (!watchedFiles.includes(fp)) {
          watchedFiles.push(fp);
          writeJsonSafe(WATCHED_MD_FILE, watchedFiles);
          refreshMarkdownWatchers();
        }
        reloadWatchedMarkdown(true);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ ok: true, watchedFiles, markdownItems: markdownReminders }));
      }

      // --- Project Files Explorer Endpoints ---
      if (req.method === 'GET' && pathname === '/api/files/list') {
        const project = parsedUrl.searchParams.get('project') || '';
        const dirParam = parsedUrl.searchParams.get('dir') || '';
        const hintUri = parsedUrl.searchParams.get('hintUri') || '';

        const rootPath = resolveProjectFolder(project, hintUri, config);
        const currentPath = dirParam && fs.existsSync(dirParam) ? dirParam : rootPath;

        if (!currentPath || !fs.existsSync(currentPath)) {
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          return res.end(JSON.stringify({ ok: false, notFound: true, projectName: project }));
        }

        const entries = listDirectory(currentPath).map((e) => Object.assign({}, e, { path: normalizeDisplayPath(e.path) }));
        const normRoot = normalizeDisplayPath(rootPath || currentPath);
        const normCurrent = normalizeDisplayPath(currentPath);
        const parentPath = rootPath && path.resolve(currentPath) !== path.resolve(rootPath)
          ? normalizeDisplayPath(path.dirname(currentPath))
          : null;

        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({
          ok: true,
          projectName: project || path.basename(currentPath),
          rootPath: normRoot,
          currentPath: normCurrent,
          parentPath,
          entries
        }));
      }

      if (req.method === 'POST' && pathname === '/api/files/bind') {
        const body = await readJsonBody(req);
        const targetDir = expandHome(String(body.dir || '').trim());
        if (!body.project || !targetDir || !fs.existsSync(targetDir) || !fs.statSync(targetDir).isDirectory()) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ ok: false, error: 'Invalid folder path' }));
        }
        const savedMap = readJsonSafe(PATH_MAP_FILE, {});
        savedMap[body.project] = targetDir;
        writeJsonSafe(PATH_MAP_FILE, savedMap);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ ok: true, dir: targetDir }));
      }

      if (req.method === 'GET' && pathname === '/api/files/read') {
        const filePath = parsedUrl.searchParams.get('path') || '';
        if (!filePath || !fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ ok: false, error: 'File not found' }));
        }
        const ext = path.extname(filePath).toLowerCase();
        if (IMAGE_MIMES[ext]) {
          res.writeHead(200, { 'Content-Type': IMAGE_MIMES[ext], 'Cache-Control': 'no-cache' });
          return fs.createReadStream(filePath).pipe(res);
        }
        const fd = fs.openSync(filePath, 'r');
        const buf = Buffer.alloc(32768);
        const bytesRead = fs.readSync(fd, buf, 0, buf.length, 0);
        fs.closeSync(fd);
        const text = buf.slice(0, bytesRead).toString('utf8');
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ ok: true, text, truncated: bytesRead === buf.length }));
      }

      if (req.method === 'POST' && (pathname === '/api/files/open' || pathname === '/api/files/reveal')) {
        const body = await readJsonBody(req);
        if (!body.path || !fs.existsSync(body.path)) {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ ok: false, error: 'Path not found' }));
        }
        openWithOs(body.path, pathname === '/api/files/reveal');
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ ok: true }));
      }

      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not Found');
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: false, error: err.message }));
    }
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.log(`[Mavity:bridge] Port ${port} already active (reusing existing bridge).`);
    } else {
      console.warn(`[Mavity:bridge] Server error: ${err.message}`);
    }
  });

  server.listen(port, '0.0.0.0', () => {
    const urls = getFeedUrls();
    logger.info('bridge', `Local bridge listening on http://127.0.0.1:${port}`);
    logger.info('bridge', `Calendar feed: ${urls.feedUrl}`);
  });

  let icloudTimer = null;
  if (syncCfg.icloud && syncCfg.icloud.enabled && syncCfg.syncIntervalMinutes > 0) {
    icloudTimer = setInterval(() => {
      flushICloudSync('periodic');
    }, syncCfg.syncIntervalMinutes * 60 * 1000);
  }

  // Network / Sleep-Wake / iPhone LAN-Return Watchdog (every 30s):
  // - Detects PC wake from sleep or Wi-Fi reconnection
  // - Detects previously synced iPhone/device reappearing on the home LAN (via ARP table)
  // - Automatically reloads 待办事项.md and flushes any pending iCloud sync
  let lastWatchdogTick = Date.now();
  let lastLanIp = getLanIp();
  const networkWatchdog = setInterval(() => {
    const now = Date.now();
    const wokeFromSleep = now - lastWatchdogTick > 45000;
    lastWatchdogTick = now;

    const curLanIp = getLanIp();
    const lanReconnected = curLanIp !== '127.0.0.1' && curLanIp !== lastLanIp;
    lastLanIp = curLanIp;

    if (wokeFromSleep || lanReconnected) {
      console.log(`[Mavity:bridge] Network/wake event detected (${wokeFromSleep ? 'sleep-wake' : 'lan-reconnect:' + curLanIp}), refreshing reminders...`);
      reloadWatchedMarkdown(true);
      return;
    }

    // Retry any pending iCloud sync that failed while offline
    if (icloudDirty && curLanIp !== '127.0.0.1') {
      flushICloudSync('retry-online');
    }

    // Check if any previously synced iPhone/device just returned to the home Wi-Fi LAN
    if (knownClientIps.size > 0 && curLanIp !== '127.0.0.1') {
      exec('arp -a', { timeout: 3000, windowsHide: true }, (err, stdout) => {
        if (err || !stdout) return;
        let deviceReturned = false;
        for (const ip of knownClientIps) {
          const present = stdout.includes(ip);
          const wasPresent = clientPresentState.get(ip);
          clientPresentState.set(ip, present);
          if (present && wasPresent === false) {
            console.log(`[Mavity:bridge] Synced device (${ip}) returned to home LAN! Refreshing reminders...`);
            deviceReturned = true;
          }
        }
        if (deviceReturned) {
          reloadWatchedMarkdown(true);
        }
      });
    }
  }, 30000);

  // Keep newly opened plugin:// iframes themed & embedded browser tabs zoomed
  const pluginThemeTimer = setInterval(() => {
    if (activeThemePayload && activeThemePayload.active) {
      syncThemeToPluginIframes(config.cdp, activeThemePayload).catch(() => {});
    }
    if (activeBrowserZoom !== 1) {
      applyZoomToEmbeddedBrowsers(config.cdp, activeBrowserZoom).catch(() => {});
    }
  }, 4000);

  return {
    server,
    port,
    close() {
      clearTimeout(mdDebounce);
      clearInterval(pluginThemeTimer);
      clearInterval(networkWatchdog);
      if (icloudTimer) clearInterval(icloudTimer);
      if (desktopIslandProc && !desktopIslandProc.killed) {
        try { desktopIslandProc.kill(); } catch (_) {}
      }
      desktopIslandProc = null;
      for (const w of fileWatchers.values()) { try { w.close(); } catch (_) {} }
      fileWatchers.clear();
      try { server.close(); } catch (_) {}
    }
  };
}

module.exports = { startLocalBridge };
