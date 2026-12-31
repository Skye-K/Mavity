/**
 * Mavity — A modular enhancement toolkit for Antigravity
 * Copyright (c) 2026 凯风 / kaifeng (Skye-K). All Rights Reserved.
 * Licensed under Mavity Personal Non-Commercial License. See LICENSE file.
 */

'use strict';

const { MESSAGES } = require('./i18n.js');

const DEFAULT_CONFIG = {
  bridgeUrl: 'http://127.0.0.1:37821',
  pollIntervalMs: 1200,
  completedKeepMs: 15000,
  autoRotate: true,
  anchorMode: 'auto',      // 'auto' | 'chat' | 'window'
  desktopMode: 'background' // 'background' | 'always' | 'off'
};

function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const STARTS_STORAGE_KEY = 'mavity:dynamic-island:starts';
const RESUME_GRACE_MS = 30000;   // Keep original startedAt if task resumes/remounts within 30s
const MISS_GRACE_MS = 3600;      // Wait 3.6s before marking done to absorb subagent step gaps

function loadSavedStarts() {
  try {
    const raw = sessionStorage.getItem(STARTS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (_) {
    return {};
  }
}

function saveStarts(mapObj) {
  try {
    sessionStorage.setItem(STARTS_STORAGE_KEY, JSON.stringify(mapObj));
  } catch (_) {}
}

function formatElapsed(ms) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) {
    return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }
  return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
}

function getActiveConvId() {
  const m = (location.pathname || '').match(/\/c\/([a-f0-9-]+)/i);
  return m ? m[1] : null;
}

function getActiveConvTitle() {
  const parts = String(document.title || '').split(' - ');
  if (parts.length >= 2 && parts[parts.length - 1].toLowerCase() === 'antigravity') {
    return parts[0].trim() || 'Conversation';
  }
  return document.title || 'Conversation';
}

function isVisibleEl(el) {
  if (!el || typeof el.getBoundingClientRect !== 'function') return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
}

function isInsideChatProse(el) {
  return Boolean(
    el && el.closest('[data-testid="user-message"], [data-testid="planner-response-text"], #mavity-island-dock')
  );
}

function getLastUserMessageEl(root) {
  if (!root) return null;
  const msgs = root.querySelectorAll('[data-testid="user-message"]');
  return msgs.length > 0 ? msgs[msgs.length - 1] : null;
}

function isAfterEl(node, refEl) {
  if (!refEl) return true;
  if (!node || node === refEl) return false;
  return Boolean(refEl.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING);
}

function detectQuotaBlocker(paneRoot, convView) {
  if (!paneRoot) return '';
  // 1. Live bottom quota banner action buttons outside chat message bubbles (never historical)
  const btns = paneRoot.querySelectorAll('button, a');
  for (let i = 0; i < btns.length; i++) {
    const btn = btns[i];
    if (isInsideChatProse(btn) || !isVisibleEl(btn)) continue;
    const txt = (btn.textContent || '').trim();
    if (/^(Enable Overages|See Plans|Upgrade Plan)$/i.test(txt)) {
      return 'Baseline model quota reached';
    }
  }
  // 2. Visible quota alert heading: ignore historical errors from earlier turns before the last user message!
  const lastUserMsg = getLastUserMessageEl(convView || paneRoot);
  const candidates = paneRoot.querySelectorAll('[role="alert"], [class*="banner"], [class*="quota"], [class*="error"], div, span, p');
  for (let i = candidates.length - 1; i >= 0; i--) {
    const el = candidates[i];
    if (el.children.length > 3 || isInsideChatProse(el) || !isVisibleEl(el)) continue;
    const txt = (el.textContent || '').trim();
    if (txt.length > 0 && txt.length < 220) {
      if (/(Baseline model quota reached|Your plan's baseline quota will refresh)/i.test(txt)) {
        return txt.slice(0, 64);
      }
      if (/Error\s*Individual quota reached/i.test(txt) && isAfterEl(el, lastUserMsg)) {
        return txt.slice(0, 64);
      }
    }
  }
  return '';
}

function hasVisibleSpinner(row) {
  const els = row.querySelectorAll('[class*="animate-spin"], [class*="animate-pulse"], .shimmer-text-content, [role="progressbar"], [data-testid*="spinner"], [data-testid*="loading"]');
  for (let i = 0; i < els.length; i++) {
    if (isVisibleEl(els[i])) return true;
  }
  return false;
}

function getActiveShimmerText(convView) {
  if (!convView) return '';
  const lastUserMsg = getLastUserMessageEl(convView);
  const shimmers = Array.from(convView.querySelectorAll('.shimmer-text-content')).filter(
    (el) => !isInsideChatProse(el) && isVisibleEl(el) && isAfterEl(el, lastUserMsg)
  );

  // Also detect live background subagent/task footer badges (e.g. "2 subagents/tasks running")
  let activeNode = shimmers.length > 0 ? shimmers[shimmers.length - 1] : null;
  let activeText = activeNode ? (activeNode.textContent || '').trim() : '';

  if (!activeText || /^(Error|Failed|Stopped|Cancelled)/i.test(activeText) || /quota reached/i.test(activeText)) {
    activeNode = null;
    activeText = '';
    const nodes = convView.querySelectorAll('button, span, div');
    for (let i = nodes.length - 1; i >= 0; i--) {
      const n = nodes[i];
      if (n.children.length > 2 || isInsideChatProse(n) || !isVisibleEl(n) || !isAfterEl(n, lastUserMsg)) continue;
      const txt = (n.textContent || '').trim();
      if (txt.length > 0 && txt.length < 60 && /^\d+\s+subagents?(?:\/tasks?)?\s+running$/i.test(txt)) {
        activeNode = n;
        activeText = txt;
        break;
      }
    }
  }

  if (!activeNode || !activeText) return '';

  // If a visible error step appears AFTER the active node in DOM order, it is stale
  const errorNodes = convView.querySelectorAll('div, span, p');
  for (let i = errorNodes.length - 1; i >= 0; i--) {
    const node = errorNodes[i];
    if (node.children.length > 2 || isInsideChatProse(node) || !isVisibleEl(node)) continue;
    const txt = (node.textContent || '').trim();
    if (txt.length > 0 && txt.length < 240 && /^Error\s*(ID:|Individual quota reached|from )/i.test(txt)) {
      if (activeNode.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING) {
        return '';
      }
      break;
    }
  }

  return activeText.slice(0, 64);
}

let cachedReduxStore = null;

function findReduxStore() {
  if (cachedReduxStore && typeof cachedReduxStore.getState === 'function') {
    return cachedReduxStore;
  }
  const anchor =
    document.querySelector('[data-testid="conversation-row-sidebar"][data-cascade-id]') ||
    document.querySelector('[data-testid="conversation-list-sidebar"]') ||
    document.getElementById('root');
  if (!anchor) return null;
  const fk = Object.keys(anchor).find((k) => k.startsWith('__reactFiber$'));
  if (!fk) return null;
  let cur = anchor[fk];
  for (let d = 0; d < 32 && cur; d++, cur = cur.return) {
    let dep = cur.dependencies && cur.dependencies.firstContext;
    while (dep) {
      const val = dep.memoizedValue;
      if (val && val.store && typeof val.store.getState === 'function') {
        cachedReduxStore = val.store;
        return cachedReduxStore;
      }
      dep = dep.next;
    }
  }
  return null;
}

function toIdList(val) {
  if (!val) return [];
  if (Array.isArray(val)) return val;
  if (val instanceof Set) return Array.from(val);
  if (val instanceof Map) return Array.from(val.keys());
  if (typeof val === 'object') return Object.keys(val);
  return [];
}

/**
 * Scan Antigravity's live Redux trajectorySummaries store so running/waiting tasks
 * remain tracked even when virtualized sidebar rows scroll out of view or sidebar is collapsed.
 */
function mergeReduxLiveTasks(live, blocked, activeId, activeBlockerReason) {
  const store = findReduxStore();
  if (!store) return;
  let st;
  try { st = store.getState(); } catch (_) { return; }
  const ts = st && st.trajectorySummaries;
  if (!ts) return;

  const summaries = ts.summaries || {};
  const indexes = ts.indexes || {};
  const waitingSet = new Set(toIdList(indexes.hasWaitingSteps));
  const activeSet = new Set(toIdList(indexes.active).concat(toIdList(ts.pendingWorking)));
  const topLevelList = toIdList(indexes.topLevel);
  const topLevelSet = topLevelList.length > 0 ? new Set(topLevelList) : null;

  // Also check waitingSet entries
  const candidateIds = new Set([...waitingSet, ...activeSet]);
  for (const id of candidateIds) {
    if (!id) continue;
    // Skip internal child subagent trajectories (they roll up into their parent conversation's subagent indicator)
    if (topLevelSet && !topLevelSet.has(id) && !live.has(id)) continue;
    if (id === activeId && activeBlockerReason) continue;
    if (blocked.has(id)) continue;

    const sum = summaries[id];
    if (sum && sum.forkParentConversationId && !live.has(id)) continue;
    const title = (sum && (sum.summary || (sum.annotations && sum.annotations.title))) ||
      (live.get(id) && live.get(id).title) ||
      'Conversation';
    const isWaiting = waitingSet.has(id) || Boolean(sum && Array.isArray(sum.waitingSteps) && sum.waitingSteps.length > 0);
    const isRunning = activeSet.has(id) || Boolean(sum && (sum.status === 2 || sum.notFullyIdle || sum.hasRunningSubagents || (sum.backgroundTaskCount > 0)));

    if (!isWaiting && !isRunning) continue;

    const existing = live.get(id);
    if (existing) {
      if (isWaiting) existing.status = 'waiting';
      if (!existing.title || existing.title === 'Conversation') existing.title = title;
    } else {
      let subtext = '';
      if (sum && sum.hasRunningSubagents) subtext = 'Subagent running';
      else if (sum && sum.backgroundTaskCount > 0) subtext = sum.backgroundTaskCount + ' background task(s)';
      live.set(id, {
        id,
        title: String(title).trim() || 'Conversation',
        status: isWaiting ? 'waiting' : 'running',
        subtext,
        el: null
      });
    }
  }
}

function scanLiveTasks() {
  const live = new Map();
  const blocked = new Map();

  const activeId = getActiveConvId();
  const box = document.querySelector('[data-testid="agent-input-box"]');
  const stopBtn = box && box.querySelector(
    'button[aria-label*="Stop" i], button[aria-label*="Cancel" i], button[aria-label*="停止"], [data-testid*="stop-button"], [data-testid*="cancel-button"]'
  );
  const hasActiveStopBtn = Boolean(stopBtn && !stopBtn.disabled && isVisibleEl(stopBtn));
  const convView = document.querySelector('[data-testid="conversation-view"]');
  const paneRoot = (convView && convView.parentElement) || convView || (box && box.parentElement);
  const activeBlockerReason = (!hasActiveStopBtn && activeId) ? detectQuotaBlocker(paneRoot, convView) : '';

  const rows = document.querySelectorAll('[data-testid="conversation-row-sidebar"]');
  rows.forEach((row) => {
    const id = row.getAttribute('data-cascade-id');
    if (!id) return;
    const title = (row.innerText || row.textContent || '').trim().split('\n')[0].trim() || 'Conversation';
    const subtext = (row.getAttribute('data-subtext') || '').trim();

    if (id === activeId && activeBlockerReason) {
      blocked.set(id, { id, title, status: 'blocked', subtext: activeBlockerReason, el: row });
      return;
    }

    const isErrorSubtext = /(error|quota|failed|blocked|rate limit|overage|额度|配额|失败|报错|阻断)/i.test(subtext);
    const hasApprovalBadge = Boolean(
      row.querySelector('[data-testid*="approval"], [data-testid*="waiting"], [data-status="waiting"]')
    );
    const isWaiting = hasApprovalBadge || /(needs approval|waiting for|approval required|等待确认|待确认|需要批准)/i.test(subtext);

    if (isErrorSubtext && !isWaiting) {
      blocked.set(id, { id, title, status: 'blocked', subtext, el: row });
      return;
    }

    const hasSpinner = hasVisibleSpinner(row);
    const isRunning = hasSpinner || /(using browser|running|working|thinking|generating|subagent|运行中|思考中|处理中|浏览器)/i.test(subtext);

    if (isWaiting) {
      live.set(id, { id, title, status: 'waiting', subtext, el: row });
    } else if (isRunning) {
      live.set(id, { id, title, status: 'running', subtext, el: row });
    }
  });

  // Authoritative Redux merge: never lose running/waiting tasks when sidebar virtual-scroll unmounts them
  mergeReduxLiveTasks(live, blocked, activeId, activeBlockerReason);

  if (activeId) {
    if (activeBlockerReason) {
      live.delete(activeId);
      if (!blocked.has(activeId)) {
        blocked.set(activeId, {
          id: activeId,
          title: getActiveConvTitle(),
          status: 'blocked',
          subtext: activeBlockerReason,
          el: null
        });
      }
    } else if (!live.has(activeId)) {
      const shimmerText = getActiveShimmerText(convView);
      if (hasActiveStopBtn || shimmerText) {
        live.set(activeId, {
          id: activeId,
          title: getActiveConvTitle(),
          status: 'running',
          subtext: shimmerText,
          el: null
        });
      }
    }
  }

  return { live, blocked };
}

let instance = null;

function mount(ctx) {
  const cfg = Object.assign({}, DEFAULT_CONFIG, ctx.config || {});
  const t = ctx.createTranslator(MESSAGES);

  let expanded = false;
  let lastStateCls = 'mavity-island-idle';
  let lastLeadingKey = '';
  let lastPillText = '';
  let lastListSig = '';
  let carouselIdx = 0;
  const autoRotate = cfg.autoRotate !== false;
  const tracked = new Map();
  const savedStarts = loadSavedStarts();
  let externalTasks = [];
  let demoTimers = [];
  let bumpTimer = null;

  function renderSemanticGlyph(status, title, subtext) {
    if (status === 'idle') return '<span class="mavity-di-dot"></span>';
    if (status === 'waiting' || status === 'blocked') return ctx.icon('alert-circle', { size: 13 });
    if (status === 'done') return ctx.icon('check', { size: 13 });
    const combined = String(title || '') + ' ' + String(subtext || '');
    if (/(using browser|browser|浏览器)/i.test(combined)) return ctx.icon('globe', { size: 12 });
    if (/^\[IDE\]|\bIDE\b/i.test(combined)) return ctx.icon('terminal', { size: 12 });
    return '<span class="mavity-di-wave"><i></i><i></i><i></i></span>';
  }

  // Defensive idempotency: remove any stray dock before creating a new one
  document.querySelectorAll('#mavity-island-dock').forEach((el) => el.remove());

  // Build persistent Split-Island DOM structure ONCE (Dock -> Main Island + Perfect-Circle Satellite Bubble)
  const dock = document.createElement('div');
  dock.id = 'mavity-island-dock';

  const island = document.createElement('div');
  island.id = 'mavity-island';
  island.className = 'mavity-island-idle';
  island.innerHTML =
    '<div class="mavity-di-bar" data-action="toggle">' +
      '<span class="mavity-di-leading"><span class="mavity-di-dot"></span></span>' +
      '<span class="mavity-di-badge" style="display:none"></span>' +
      '<span class="mavity-di-text"></span>' +
      '<span class="mavity-di-timer"></span>' +
    '</div>' +
    '<div class="mavity-di-collapse"><div class="mavity-di-collapse-inner"><div class="mavity-di-body">' +
      '<div class="mavity-di-list"></div>' +
    '</div></div></div>';

  const satellite = document.createElement('button');
  satellite.id = 'mavity-island-satellite';
  satellite.type = 'button';
  satellite.innerHTML = '<span class="mavity-sat-label">+1</span>';

  dock.appendChild(island);
  dock.appendChild(satellite);

  const leadingEl = island.querySelector('.mavity-di-leading');
  const badgeEl = island.querySelector('.mavity-di-badge');
  const textEl = island.querySelector('.mavity-di-text');
  const timerEl = island.querySelector('.mavity-di-timer');
  const listEl = island.querySelector('.mavity-di-list');
  const satLabelEl = satellite.querySelector('.mavity-sat-label');

  function triggerBump() {
    clearTimeout(bumpTimer);
    island.classList.add('mavity-island-bump');
    bumpTimer = setTimeout(() => {
      island.classList.remove('mavity-island-bump');
    }, 220);
  }

  function jumpToConversation(taskId, taskTitle) {
    const cleanId = String(taskId || '').replace(/^ide:/, '').trim();
    let row = cleanId
      ? document.querySelector('[data-testid="conversation-row-sidebar"][data-cascade-id="' + cleanId + '"]')
      : null;
    if (!row && taskTitle) {
      const targetTitle = String(taskTitle).replace(/^\[[^\]]+\]\s*/, '').trim().toLowerCase();
      const rows = document.querySelectorAll('[data-testid="conversation-row-sidebar"][data-cascade-id]');
      for (const r of rows) {
        const rt = (r.innerText || '').trim().split('\n')[0].trim().toLowerCase();
        if (rt && rt === targetTitle) {
          row = r;
          break;
        }
      }
    }
    if (row) {
      const clickable = row.querySelector('a, button') || row;
      clickable.click();
      expanded = false;
      render();
      return true;
    }
    if (/^[a-f0-9-]{36}$/i.test(cleanId) && getActiveConvId() !== cleanId) {
      window.location.href = window.location.origin + '/c/' + cleanId;
      return true;
    }
    return false;
  }

  function updateAnchorPosition() {
    const mode = cfg.anchorMode || 'auto';
    if (mode === 'window') {
      dock.style.setProperty('--mavity-island-x', '50%');
      return;
    }

    // Use the actual chat column (input box or autoscroll viewport) — NOT outer conversation-view
    // which can include the right-side Overview/Split pane and skew the center to the right.
    const chatAnchorEl =
      document.querySelector('[data-testid="agent-input-box"]') ||
      document.querySelector('[data-testid="autoscroll-viewport"]') ||
      document.querySelector('[data-testid="conversation-view"]');

    if (chatAnchorEl) {
      const r = chatAnchorEl.getBoundingClientRect();
      if (r.width > 220) {
        const chatCenter = r.left + r.width / 2;
        if (mode === 'chat') {
          dock.style.setProperty('--mavity-island-x', Math.round(chatCenter) + 'px');
          return;
        }
        // Smart 'auto' mode:
        // When both sidebars are open (chat is near window center), snap to exact window center (50%);
        // when one side is wide/split so chat shifts noticeably off-center, align to the chat column.
        const winCenter = window.innerWidth / 2;
        if (Math.abs(chatCenter - winCenter) <= 110) {
          dock.style.setProperty('--mavity-island-x', '50%');
        } else {
          dock.style.setProperty('--mavity-island-x', Math.round(chatCenter) + 'px');
        }
        return;
      }
    }
    dock.style.setProperty('--mavity-island-x', '50%');
  }

  async function fetchExternalTasks() {
    if (!cfg.bridgeUrl) return;
    try {
      const res = await fetch(cfg.bridgeUrl + '/api/tasks/live');
      if (!res.ok) return;
      const data = await res.json();
      externalTasks = Array.isArray(data.tasks) ? data.tasks : [];
    } catch (_) {
      externalTasks = [];
    }
  }

  function resolveThemeColors() {
    try {
      const cs = window.getComputedStyle(document.documentElement);
      const isUsable = (val) => {
        const s = String(val || '').trim().toLowerCase();
        return Boolean(s && s !== 'transparent' && s !== 'rgba(0, 0, 0, 0)' && s !== 'none');
      };
      const pick = (...vars) => {
        const fb = vars.pop();
        for (const v of vars) {
          const val = (cs.getPropertyValue(v) || '').trim();
          if (isUsable(val)) return val;
        }
        return fb;
      };
      return {
        bg: pick('--mavity-surface-solid', '--sidebar', '--background', '#f4f6f0'),
        fg: pick('--foreground', '#18241c'),
        primary: pick('--primary', '#3e7a55'),
        muted: pick('--muted-foreground', '#6e7c72')
      };
    } catch (_) {
      return { bg: '#f4f6f0', fg: '#18241c', primary: '#3e7a55', muted: '#6e7c72' };
    }
  }

  let handedOff = false;

  function setHandoffState(isHandedOff) {
    const next = Boolean(isHandedOff) && (cfg.desktopMode || 'background') !== 'off';
    if (next === handedOff) return;
    handedOff = next;
    dock.classList.toggle('mavity-island-handoff', handedOff);
    if (handedOff && expanded) {
      expanded = false;
      render();
    }
  }

  function pushDesktopIslandState() {
    if (!cfg.bridgeUrl) return;
    const tasksPayload = Array.from(tracked.values()).map((x) => ({
      id: x.id,
      title: x.title,
      status: x.status,
      subtext: x.subtext || '',
      startedAt: x.startedAt || Date.now()
    }));
    fetch(cfg.bridgeUrl + '/api/island/state', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        desktopMode: cfg.desktopMode || 'background',
        windowHidden: Boolean(document.hidden),
        locale: ctx.locale || 'zh',
        theme: resolveThemeColors(),
        tasks: tasksPayload
      })
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data) return;
        const mode = cfg.desktopMode || 'background';
        if (mode === 'off') {
          setHandoffState(false);
        } else if (mode === 'always' || document.hidden || data.desktopVisible) {
          setHandoffState(true);
        } else {
          setHandoffState(false);
        }
      })
      .catch(() => {});
  }

  function pollAndUpdate() {
    updateAnchorPosition();
    const now = Date.now();
    const { live, blocked } = scanLiveTasks();

    // Merge external IDE / ConversationService tasks reported to local bridge
    for (const ext of externalTasks) {
      if (!ext || !ext.id) continue;
      const rawId = ext.id.replace(/^ide:/, '');
      if (blocked.has(ext.id) || blocked.has(rawId)) continue;
      const labelPrefix = ext.source ? '[' + ext.source + '] ' : '';
      live.set(ext.id, {
        id: ext.id,
        title: labelPrefix + (ext.title || 'Task'),
        status: ext.status === 'waiting' ? 'waiting' : 'running',
        subtext: ext.subtext || ext.source || '',
        el: null
      });
    }

    fetchExternalTasks();

    let startsDirty = false;

    for (const [id, info] of live.entries()) {
      const prev = tracked.get(id);
      let startedAt = now;
      if (prev && (prev.status === 'running' || prev.status === 'waiting')) {
        startedAt = prev.startedAt;
      } else if (savedStarts[id] && now - savedStarts[id].lastSeenAt <= RESUME_GRACE_MS) {
        startedAt = savedStarts[id].startedAt;
      }
      savedStarts[id] = { startedAt, lastSeenAt: now };
      startsDirty = true;

      tracked.set(id, {
        id,
        title: info.title,
        status: info.status,
        subtext: info.subtext,
        startedAt,
        lastSeenAt: now,
        finishedAt: null,
        isDemo: false
      });
    }

    for (const [id, item] of tracked.entries()) {
      if (item.isDemo) continue;
      if ((item.status === 'running' || item.status === 'waiting') && !live.has(id)) {
        const blockInfo = blocked.get(id) || blocked.get(id.replace(/^ide:/, ''));
        if (blockInfo) {
          item.status = 'blocked';
          item.subtext = blockInfo.subtext || '';
          item.finishedAt = now;
          delete savedStarts[id];
          startsDirty = true;
        } else if (now - (item.lastSeenAt || now) >= MISS_GRACE_MS) {
          item.status = 'done';
          item.finishedAt = now;
        }
      } else if ((item.status === 'done' || item.status === 'blocked') && item.finishedAt && now - item.finishedAt > cfg.completedKeepMs) {
        tracked.delete(id);
        if (savedStarts[id] && now - savedStarts[id].lastSeenAt > RESUME_GRACE_MS) {
          delete savedStarts[id];
          startsDirty = true;
        }
      }
    }

    if (startsDirty) {
      saveStarts(savedStarts);
    }

    render();
    pushDesktopIslandState();
  }

  function render() {
    const now = Date.now();
    const tasks = Array.from(tracked.values());
    const waiting = tasks.filter((x) => x.status === 'waiting');
    const running = tasks.filter((x) => x.status === 'running');
    const blockedList = tasks.filter((x) => x.status === 'blocked');
    const done = tasks.filter((x) => x.status === 'done');

    let stateCls = 'mavity-island-idle';
    let pillText = t('idlePill');
    let timerText = '';
    let badgeText = '';

    const activeQueue = waiting.concat(running);
    let leadStatus = 'idle';
    let leadTitle = '';
    let leadSubtext = '';

    if (activeQueue.length > 0) {
      const idx = carouselIdx % activeQueue.length;
      const cur = activeQueue[idx];
      leadStatus = cur.status;
      leadTitle = cur.title;
      leadSubtext = cur.subtext;
      stateCls = cur.status === 'waiting' ? 'mavity-island-waiting' : 'mavity-island-running';
      pillText = cur.status === 'waiting' ? t('waitingSingle', cur.title) : t('runningSingle', cur.title);
      timerText = formatElapsed(now - cur.startedAt);
      if (activeQueue.length > 1) {
        badgeText = (idx + 1) + '/' + activeQueue.length;
      }
    } else if (blockedList.length > 0) {
      leadStatus = 'blocked';
      leadTitle = blockedList[0].title;
      leadSubtext = blockedList[0].subtext;
      stateCls = 'mavity-island-blocked';
      pillText = t('blockedSingle', blockedList[0].title);
    } else if (done.length > 0) {
      leadStatus = 'done';
      leadTitle = done[0].title;
      stateCls = 'mavity-island-done';
      pillText = t('completedSingle', done[0].title);
    }

    const leadingKey = leadStatus + '|' + (/(using browser|browser|浏览器)/i.test(leadTitle + ' ' + leadSubtext) ? 'b' : /^\[IDE\]|\bIDE\b/i.test(leadTitle + ' ' + leadSubtext) ? 'i' : 'w');
    if (leadingKey !== lastLeadingKey) {
      lastLeadingKey = leadingKey;
      leadingEl.innerHTML = renderSemanticGlyph(leadStatus, leadTitle, leadSubtext);
    }

    if (stateCls !== lastStateCls) {
      lastStateCls = stateCls;
      triggerBump();
    }

    island.classList.remove('mavity-island-idle', 'mavity-island-running', 'mavity-island-waiting', 'mavity-island-blocked', 'mavity-island-done');
    island.classList.add(stateCls);
    island.classList.toggle('mavity-island-expanded', expanded);

    if (pillText !== lastPillText) {
      lastPillText = pillText;
      textEl.textContent = pillText;
      textEl.classList.remove('mavity-di-swap');
      void textEl.offsetWidth;
      textEl.classList.add('mavity-di-swap');
    }
    // Update Perfect-Circle Detached Satellite Bubble (visible when 2+ active tasks & collapsed)
    if (!expanded && activeQueue.length >= 2) {
      const nextIdx = (carouselIdx + 1) % activeQueue.length;
      const nextTask = activeQueue[nextIdx];
      const extraCount = activeQueue.length - 1;
      satLabelEl.innerHTML = extraCount === 1
        ? (nextTask.status === 'waiting'
            ? ctx.icon('alert-circle', { size: 13 })
            : /^\[IDE\]/i.test(nextTask.title)
              ? ctx.icon('terminal', { size: 13 })
              : '+1')
        : '+' + extraCount;
      satellite.title = t('satTooltip', nextTask.title);
      satellite.classList.add('mavity-sat-visible');
      satellite.classList.toggle('mavity-sat-waiting', nextTask.status === 'waiting');
    } else {
      satellite.classList.remove('mavity-sat-visible', 'mavity-sat-waiting');
    }

    badgeEl.textContent = badgeText;
    badgeEl.style.display = badgeText ? '' : 'none';
    timerEl.textContent = timerText;
    timerEl.style.display = timerText ? '' : 'none';

    const ordered = waiting.concat(running, blockedList, done);
    const listSig = ordered.map((x) => x.id + ':' + x.status).join('|');

    if (ordered.length === 0) {
      if (lastListSig !== '__empty__') {
        lastListSig = '__empty__';
        listEl.innerHTML = '<div class="mavity-di-empty">' + escapeHtml(t('empty')) + '</div>';
      }
    } else if (listSig !== lastListSig) {
      lastListSig = listSig;
      listEl.innerHTML = ordered.map((item) => {
        const statusLabel = item.status === 'waiting'
          ? t('statusWaiting')
          : item.status === 'running'
            ? t('statusRunning') + ' · ' + formatElapsed(now - item.startedAt)
            : item.status === 'blocked'
              ? t('statusBlocked')
              : t('statusDone');
        const progressHtml = (item.status === 'running' || item.status === 'waiting')
          ? '<div class="mavity-di-progress ' + item.status + '"></div>'
          : '';
        return (
          '<div class="mavity-di-task" data-jump-id="' + escapeHtml(item.id) + '" title="' + escapeHtml(t('jumpTooltip')) + '">' +
            '<div class="mavity-di-task-main">' +
              '<span class="mavity-di-task-icon ' + item.status + '">' + renderSemanticGlyph(item.status, item.title, item.subtext) + '</span>' +
              '<div class="mavity-di-task-info">' +
                '<div class="mavity-di-task-title">' + escapeHtml(item.title) + '</div>' +
                '<div class="mavity-di-task-meta">' + escapeHtml(statusLabel + (item.subtext ? ' · ' + item.subtext : '')) + '</div>' +
              '</div>' +
              '<span class="mavity-di-task-chevron">' + ctx.icon('chevron-right', { size: 12 }) + '</span>' +
            '</div>' +
            progressHtml +
          '</div>'
        );
      }).join('');
    } else {
      // Update text & timer in-place so the flowing progress bar & waveform animations never reset!
      const cards = listEl.querySelectorAll('.mavity-di-task');
      ordered.forEach((item, idx) => {
        const card = cards[idx];
        if (!card) return;
        const statusLabel = item.status === 'waiting'
          ? t('statusWaiting')
          : item.status === 'running'
            ? t('statusRunning') + ' · ' + formatElapsed(now - item.startedAt)
            : item.status === 'blocked'
              ? t('statusBlocked')
              : t('statusDone');
        const titleNode = card.querySelector('.mavity-di-task-title');
        const metaNode = card.querySelector('.mavity-di-task-meta');
        const nextMeta = statusLabel + (item.subtext ? ' · ' + item.subtext : '');
        if (titleNode && titleNode.textContent !== item.title) titleNode.textContent = item.title;
        if (metaNode && metaNode.textContent !== nextMeta) metaNode.textContent = nextMeta;
      });
    }
  }

  function runDemo() {
    demoTimers.forEach(clearTimeout);
    demoTimers = [];
    expanded = false;
    const d1 = 'demo-task-1';
    const d2 = 'demo-task-2';
    const start = Date.now();
    tracked.set(d1, {
      id: d1,
      title: ctx.locale === 'zh' ? '批量处理与发布任务' : 'Building & Deploying Feature',
      status: 'running',
      subtext: ctx.locale === 'zh' ? '正在执行步骤 2/3' : 'Running step 2/3',
      startedAt: start,
      finishedAt: null,
      isDemo: true
    });
    render();

    // 1.5s later: second IDE task spawns -> Satellite bubble splits off!
    demoTimers.push(setTimeout(() => {
      tracked.set(d2, {
        id: d2,
        title: '[IDE] ' + (ctx.locale === 'zh' ? '单元测试与构建校验' : 'Unit Tests & Build'),
        status: 'running',
        subtext: 'IDE',
        startedAt: Date.now(),
        finishedAt: null,
        isDemo: true
      });
      render();
    }, 1500));

    demoTimers.push(setTimeout(() => {
      const item = tracked.get(d1);
      if (item) {
        item.status = 'waiting';
        item.subtext = ctx.locale === 'zh' ? '需要你确认文件修改' : 'Waiting for approval';
        render();
      }
    }, 4800));

    demoTimers.push(setTimeout(() => {
      tracked.delete(d2);
      const item = tracked.get(d1);
      if (item) {
        item.status = 'done';
        item.subtext = '';
        item.finishedAt = Date.now();
        render();
      }
    }, 8000));

    demoTimers.push(setTimeout(() => {
      tracked.delete(d1);
      render();
    }, 11500));
  }

  satellite.addEventListener('click', (ev) => {
    ev.stopPropagation();
    carouselIdx++;
    triggerBump();
    render();
    pushDesktopIslandState();
  });

  island.addEventListener('click', (ev) => {
    const taskEl = ev.target.closest('[data-jump-id]');
    if (taskEl) {
      ev.stopPropagation();
      jumpToConversation(taskEl.getAttribute('data-jump-id'));
      return;
    }
    const actEl = ev.target.closest('[data-action]');
    if (!actEl) return;
    ev.stopPropagation();
    const action = actEl.getAttribute('data-action');
    if (action === 'toggle') {
      expanded = !expanded;
      render();
    }
  });

  function onDocClick(ev) {
    if (!expanded) return;
    if (dock.contains(ev.target)) return;
    expanded = false;
    render();
    pushDesktopIslandState();
  }
  function onKeyDown(ev) {
    if (ev.key === 'Escape' && expanded) {
      expanded = false;
      render();
    }
  }
  function onVisibilityOrFocus() {
    const mode = cfg.desktopMode || 'background';
    if (mode === 'off') {
      setHandoffState(false);
      return;
    }
    if (mode === 'always' || document.hidden) {
      setHandoffState(true);
    } else {
      // Force layout commit while tucked at -28px/opacity:0, then release on next frame for a clean spring drop-in
      if (handedOff) {
        void dock.offsetWidth;
        requestAnimationFrame(() => setHandoffState(false));
      }
    }
    pushDesktopIslandState();
  }
  document.addEventListener('click', onDocClick);
  document.addEventListener('keydown', onKeyDown);
  document.addEventListener('visibilitychange', onVisibilityOrFocus);
  window.addEventListener('focus', onVisibilityOrFocus);
  window.addEventListener('blur', onVisibilityOrFocus);

  window.addEventListener('resize', updateAnchorPosition, { passive: true });
  let layoutObserver = null;
  if (typeof ResizeObserver === 'function') {
    layoutObserver = new ResizeObserver(() => updateAnchorPosition());
    const sidebar = document.querySelector('[data-testid="conversation-list-sidebar"]');
    const convView = document.querySelector('[data-testid="conversation-view"]');
    if (sidebar) layoutObserver.observe(sidebar);
    if (convView) layoutObserver.observe(convView);
  }
  document.body.appendChild(dock);
  let storeDebounceTimer = null;
  const unsubStore = typeof ctx.subscribeHostStore === 'function'
    ? ctx.subscribeHostStore(() => {
        clearTimeout(storeDebounceTimer);
        storeDebounceTimer = setTimeout(pollAndUpdate, 140);
      })
    : () => {};
  const pollTimer = setInterval(pollAndUpdate, cfg.pollIntervalMs);
  const rotateTimer = setInterval(() => {
    if (autoRotate && !expanded) {
      carouselIdx++;
      render();
    }
  }, 3500);
  pollAndUpdate();

  window.__MAVITY_ISLAND__ = {
    expand: () => { expanded = true; render(); },
    collapse: () => { expanded = false; render(); },
    toggle: () => { expanded = !expanded; render(); },
    jump: (id, title) => jumpToConversation(id, title),
    syncTheme: () => pushDesktopIslandState(),
    demo: runDemo
  };

  instance = {
    cleanup() {
      clearInterval(pollTimer);
      clearInterval(rotateTimer);
      clearTimeout(bumpTimer);
      clearTimeout(storeDebounceTimer);
      try { unsubStore(); } catch (_) {}
      demoTimers.forEach(clearTimeout);
      window.removeEventListener('resize', updateAnchorPosition);
      if (layoutObserver) layoutObserver.disconnect();
      document.removeEventListener('click', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('visibilitychange', onVisibilityOrFocus);
      window.removeEventListener('focus', onVisibilityOrFocus);
      window.removeEventListener('blur', onVisibilityOrFocus);
      dock.remove();
      delete window.__MAVITY_ISLAND__;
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
  name: 'dynamic-island',
  mount,
  unmount
};
