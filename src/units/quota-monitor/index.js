/**
 * Mavity — A modular enhancement toolkit for Antigravity
 * Copyright (c) 2026 凯风 / kaifeng (Skye-K). All Rights Reserved.
 * Licensed under Mavity Personal Non-Commercial License. See LICENSE file.
 */

'use strict';

const { MESSAGES } = require('./i18n.js');

const DEFAULT_CONFIG = {
  storageKey: 'mavity:quota-monitor:state',
  bridgeUrl: 'http://127.0.0.1:37821',
  showFloatingButton: true,
  defaultTier: 'pro', // 'free' | 'pro' | 'ultra'
  pollIntervalMs: 3000
};

const FIVE_HOURS_MS = 5 * 60 * 60 * 1000;
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

// Calibrated weighted-unit budgets per plan tier (approx. turns * complexity weight)
const TIER_BUDGETS = {
  free: { gemini: 45, claude: 20, weekly: 220 },
  pro: { gemini: 180, claude: 90, weekly: 1100 },
  ultra: { gemini: 600, claude: 320, weekly: 4000 }
};

function createFreshState(tier) {
  const now = Date.now();
  return {
    tier: TIER_BUDGETS[tier] ? tier : 'pro',
    updatedAt: now,
    pools: {
      gemini: { used: 0, resetAt: now + FIVE_HOURS_MS, turns: 0, blocked: false, events: [] },
      claude: { used: 0, resetAt: now + FIVE_HOURS_MS, turns: 0, blocked: false, events: [] },
      weekly: { used: 0, resetAt: now + SEVEN_DAYS_MS, turns: 0, blocked: false, events: [] }
    },
    seenConvTurns: {}
  };
}

function normalizeState(raw, defaultTier) {
  const fresh = createFreshState(defaultTier);
  if (!raw || typeof raw !== 'object') return fresh;
  const tier = TIER_BUDGETS[raw.tier] ? raw.tier : fresh.tier;
  const out = {
    tier,
    updatedAt: Number(raw.updatedAt) || Date.now(),
    pools: {},
    seenConvTurns: (raw.seenConvTurns && typeof raw.seenConvTurns === 'object') ? raw.seenConvTurns : {}
  };
  for (const key of ['gemini', 'claude', 'weekly']) {
    const src = (raw.pools && raw.pools[key]) || {};
    const def = fresh.pools[key];
    out.pools[key] = {
      used: Math.max(0, Number(src.used) || 0),
      resetAt: Number(src.resetAt) > 0 ? Number(src.resetAt) : def.resetAt,
      turns: Math.max(0, Number(src.turns) || 0),
      blocked: Boolean(src.blocked),
      events: Array.isArray(src.events) ? src.events.slice(-60) : []
    };
  }
  return out;
}

function formatCountdown(ms, compact) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (d > 0) return d + 'd ' + h + 'h';
  if (compact) {
    if (h > 0) return h + 'h' + String(m).padStart(2, '0') + 'm';
    return m + 'm';
  }
  if (h > 0) return h + 'h ' + String(m).padStart(2, '0') + 'm ' + String(sec).padStart(2, '0') + 's';
  return m + 'm ' + String(sec).padStart(2, '0') + 's';
}

function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getActiveConvId() {
  const m = (location.pathname || '').match(/\/c\/([a-f0-9-]+)/i);
  return m ? m[1] : null;
}

function detectActiveModelName() {
  const inputBox = document.querySelector('[data-testid="agent-input-box"]');
  const scope = inputBox || document;
  const btns = scope.querySelectorAll('button, [role="button"]');
  for (let i = 0; i < btns.length; i++) {
    const txt = (btns[i].textContent || '').trim();
    if (txt.length > 1 && txt.length < 48 && /(Gemini|Claude|Sonnet|Opus|Haiku|GPT|o1|o3|o4|Neon|Carbon|Helium|Hydrogen|Orchestrator)/i.test(txt)) {
      return txt.replace(/\s+/g, ' ');
    }
  }
  return '';
}

function classifyModelPool(modelName) {
  const lower = String(modelName || '').toLowerCase();
  if (/(claude|sonnet|opus|haiku|gpt|openai|o1|o3|o4|anthropic)/i.test(lower)) {
    return 'claude';
  }
  return 'gemini';
}

function parseNativeQuotaBanner() {
  const candidates = document.querySelectorAll('[role="alert"], [class*="banner"], [class*="quota"], div, p, span');
  for (let i = candidates.length - 1; i >= 0; i--) {
    const el = candidates[i];
    if (el.children.length > 3) continue;
    if (el.closest('[data-testid="user-message"], [data-testid="planner-response-text"], #mavity-quota-panel, #mavity-bottom-dock')) continue;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) continue;
    const txt = (el.textContent || '').trim();
    if (txt.length < 10 || txt.length > 240) continue;
    if (/(Baseline model quota reached|Your plan's baseline quota will refresh|Individual quota reached|quota will reset|resets in)/i.test(txt)) {
      let resetMs = 0;
      const hm = txt.match(/(\d+)\s*h(?:ours?)?\s*(?:(\d+)\s*m)?/i);
      const mo = !hm && txt.match(/(\d+)\s*m(?:in(?:utes?)?)?/i);
      if (hm) {
        resetMs = (Number(hm[1]) * 3600 + (Number(hm[2]) || 0) * 60) * 1000;
      } else if (mo) {
        resetMs = Number(mo[1]) * 60 * 1000;
      }
      return { blocked: true, resetMs, raw: txt };
    }
  }
  return null;
}

let instance = null;

function mount(ctx) {
  const cfg = Object.assign({}, DEFAULT_CONFIG, ctx.config || {});
  const t = ctx.createTranslator(MESSAGES);

  let state = createFreshState(cfg.defaultTier);
  try {
    const raw = localStorage.getItem(cfg.storageKey);
    if (raw) state = normalizeState(JSON.parse(raw), cfg.defaultTier);
  } catch (_) {}

  let panelOpen = false;
  let activeModel = detectActiveModelName();
  let bannerCalibrated = false;
  let saveTimer = null;

  function persistState() {
    state.updatedAt = Date.now();
    try {
      localStorage.setItem(cfg.storageKey, JSON.stringify(state));
    } catch (_) {}
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      fetch(cfg.bridgeUrl + '/api/quota/state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(state)
      }).catch(() => {});
    }, 600);
  }

  // Hydrate from bridge (survives Antigravity random localhost port changes)
  fetch(cfg.bridgeUrl + '/api/quota/state', { cache: 'no-cache' })
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => {
      if (data && data.ok && data.state) {
        const remote = normalizeState(data.state, cfg.defaultTier);
        if ((remote.updatedAt || 0) > (state.updatedAt || 0) || (state.pools.weekly.turns === 0 && remote.pools.weekly.turns > 0)) {
          state = remote;
          try { localStorage.setItem(cfg.storageKey, JSON.stringify(state)); } catch (_) {}
          updateFab();
          if (panelOpen) renderPanel();
        }
      }
    })
    .catch(() => {});

  function rolloverExpiredWindows() {
    const now = Date.now();
    let changed = false;
    for (const key of ['gemini', 'claude', 'weekly']) {
      const pool = state.pools[key];
      const dur = key === 'weekly' ? SEVEN_DAYS_MS : FIVE_HOURS_MS;
      if (now >= pool.resetAt) {
        pool.used = 0;
        pool.turns = 0;
        pool.blocked = false;
        pool.events = [];
        pool.resetAt = now + dur;
        changed = true;
      }
    }
    if (changed) persistState();
  }

  function getPoolStats(key) {
    const budget = (TIER_BUDGETS[state.tier] || TIER_BUDGETS.pro)[key] || 100;
    const pool = state.pools[key];
    const remainPct = pool.blocked
      ? 0
      : Math.max(0, Math.min(100, Math.round(((budget - pool.used) / budget) * 100)));
    const remainMs = Math.max(0, pool.resetAt - Date.now());

    // Burn rate over last 60 minutes
    const cutoff = Date.now() - 60 * 60 * 1000;
    const recent = (pool.events || []).filter((e) => e.t >= cutoff);
    let burnUnitsPerHr = 0;
    if (recent.length > 0) {
      const spanHrs = Math.max(0.25, (Date.now() - recent[0].t) / 3600000);
      const sum = recent.reduce((acc, e) => acc + (Number(e.w) || 1), 0);
      burnUnitsPerHr = sum / spanHrs;
    }
    const burnPctPerHr = Math.min(100, Math.round((burnUnitsPerHr / budget) * 100));
    const unitsLeft = Math.max(0, budget - pool.used);
    const estDepleteMs = burnUnitsPerHr > 0.2 ? (unitsLeft / burnUnitsPerHr) * 3600000 : 0;

    return {
      key,
      budget,
      used: pool.used,
      turns: pool.turns,
      blocked: pool.blocked,
      remainPct,
      remainMs,
      burnPctPerHr,
      estDepleteMs
    };
  }

  function sampleLiveUsage() {
    rolloverExpiredWindows();

    const detected = detectActiveModelName();
    if (detected) activeModel = detected;
    const activePoolKey = classifyModelPool(activeModel);

    // 1. Check native Antigravity quota banner for exact auto-calibration
    const banner = parseNativeQuotaBanner();
    if (banner && banner.blocked) {
      const pool = state.pools[activePoolKey];
      const budget = (TIER_BUDGETS[state.tier] || TIER_BUDGETS.pro)[activePoolKey];
      let changed = false;
      if (!pool.blocked || pool.used < budget) {
        pool.blocked = true;
        pool.used = budget;
        changed = true;
      }
      if (banner.resetMs > 60000) {
        const targetReset = Date.now() + banner.resetMs;
        if (Math.abs(targetReset - pool.resetAt) > 120000) {
          pool.resetAt = targetReset;
          changed = true;
        }
      }
      bannerCalibrated = true;
      if (changed) persistState();
    } else {
      bannerCalibrated = false;
    }

    // 2. Track newly completed assistant responses in active conversation
    const cid = getActiveConvId();
    if (cid) {
      const replies = document.querySelectorAll('[data-testid="planner-response-text"]');
      const count = replies.length;
      const prev = Number(state.seenConvTurns[cid]);
      if (isNaN(prev)) {
        // First time observing this conversation: record baseline without charging historical turns
        state.seenConvTurns[cid] = count;
        persistState();
      } else if (count > prev) {
        const delta = Math.min(count - prev, 8);
        // Estimate weight based on last reply length + tool blocks
        const lastEl = replies[count - 1];
        const len = lastEl ? (lastEl.textContent || '').length : 400;
        const complexity = len > 4000 ? 1.8 : len > 1500 ? 1.3 : 1.0;
        const weight = Number((delta * complexity).toFixed(2));
        const now = Date.now();

        const targetPool = state.pools[activePoolKey];
        targetPool.used = Number((targetPool.used + weight).toFixed(2));
        targetPool.turns += delta;
        targetPool.events.push({ t: now, w: weight });
        if (targetPool.events.length > 60) targetPool.events = targetPool.events.slice(-60);

        const weeklyPool = state.pools.weekly;
        weeklyPool.used = Number((weeklyPool.used + weight).toFixed(2));
        weeklyPool.turns += delta;
        weeklyPool.events.push({ t: now, w: weight });
        if (weeklyPool.events.length > 60) weeklyPool.events = weeklyPool.events.slice(-60);

        state.seenConvTurns[cid] = count;
        // Trim map to last 120 conversations
        const keys = Object.keys(state.seenConvTurns);
        if (keys.length > 120) {
          for (let i = 0; i < keys.length - 120; i++) delete state.seenConvTurns[keys[i]];
        }
        persistState();
      }
    }

    updateFab();
    if (panelOpen) renderPanel();
  }

  // --- Floating Dock Capsule ---
  const fab = document.createElement('button');
  fab.id = 'mavity-quota-fab';
  fab.type = 'button';
  fab.title = t('fabTooltip');

  function updateFab() {
    if (!fab.isConnected) return;
    const activeKey = classifyModelPool(activeModel);
    const info = getPoolStats(activeKey);
    fab.classList.remove('mavity-qm-warn', 'mavity-qm-crit');
    if (info.blocked || info.remainPct <= 15) {
      fab.classList.add('mavity-qm-crit');
    } else if (info.remainPct <= 40) {
      fab.classList.add('mavity-qm-warn');
    }
    const cd = formatCountdown(info.remainMs, true);
    fab.innerHTML =
      '<span class="mavity-qm-dot"></span>' +
      ctx.icon('gauge', { size: 12 }) +
      '<span>' + info.remainPct + '% · ' + cd + '</span>';
  }

  // --- Floating Panel ---
  const panel = document.createElement('div');
  panel.id = 'mavity-quota-panel';
  panel.setAttribute('role', 'dialog');

  function renderPoolCard(info, label, isActive) {
    const level = (info.blocked || info.remainPct <= 15)
      ? 'mavity-crit'
      : (info.remainPct <= 40 ? 'mavity-warn' : 'mavity-ok');
    const burnText = info.burnPctPerHr > 0
      ? t('burnPerHr', info.burnPctPerHr) + (info.estDepleteMs > 0 && info.estDepleteMs < info.remainMs ? ' · ' + t('estLeft', formatCountdown(info.estDepleteMs, true)) : '')
      : t('burnIdle');
    return (
      '<div class="mavity-qm-pool' + (isActive ? ' mavity-qm-active-pool' : '') + '">' +
        '<div class="mavity-qm-pool-top">' +
          '<span class="mavity-qm-pool-name">' + escapeHtml(label) + '</span>' +
          '<span class="mavity-qm-pool-pct ' + level + '">' + info.remainPct + '% ' + t('remaining') + '</span>' +
        '</div>' +
        '<div class="mavity-qm-bar"><div class="mavity-qm-bar-fill ' + level + '" style="width:' + info.remainPct + '%"></div></div>' +
        '<div class="mavity-qm-pool-sub">' +
          '<span>' + t('resetsIn') + ' ' + formatCountdown(info.remainMs, false) + '</span>' +
          '<span>' + escapeHtml(burnText) + '</span>' +
        '</div>' +
      '</div>'
    );
  }

  function renderPanel() {
    rolloverExpiredWindows();
    const activeKey = classifyModelPool(activeModel);
    const gInfo = getPoolStats('gemini');
    const cInfo = getPoolStats('claude');
    const wInfo = getPoolStats('weekly');
    const activeInfo = activeKey === 'claude' ? cInfo : gInfo;

    const tiersHtml = ['free', 'pro', 'ultra'].map((tier) => {
      const label = tier === 'free' ? t('tierFree') : tier === 'pro' ? t('tierPro') : t('tierUltra');
      return '<button type="button" class="mavity-qm-tier-btn' + (state.tier === tier ? ' mavity-active' : '') + '" data-qm-tier="' + tier + '">' + label + '</button>';
    }).join('');

    panel.innerHTML =
      '<div class="mavity-qm-header">' +
        '<div class="mavity-qm-title">' + ctx.icon('gauge', { size: 15 }) + '<span>' + t('title') + '</span></div>' +
        '<button type="button" class="mavity-qm-close" data-qm-action="close" aria-label="Close">' + ctx.icon('close', { size: 14 }) + '</button>' +
      '</div>' +
      '<div class="mavity-qm-meta-row">' +
        '<div>' +
          '<div class="mavity-qm-model-label">' + t('activeModel') + '</div>' +
          '<div class="mavity-qm-model-val" title="' + escapeHtml(activeModel || t('unknownModel')) + '">' + escapeHtml(activeModel || t('unknownModel')) + '</div>' +
        '</div>' +
        '<div class="mavity-qm-tiers">' + tiersHtml + '</div>' +
      '</div>' +
      (bannerCalibrated
        ? '<div class="mavity-qm-notice">' + ctx.icon('alert-circle', { size: 13 }) + '<span>' + t('syncBannerHit') + '</span></div>'
        : '') +
      '<div class="mavity-qm-pools">' +
        renderPoolCard(gInfo, t('poolGemini'), activeKey === 'gemini') +
        renderPoolCard(cInfo, t('poolClaude'), activeKey === 'claude') +
        renderPoolCard(wInfo, t('poolWeekly'), false) +
      '</div>' +
      '<div class="mavity-qm-calibrate">' +
        '<div class="mavity-qm-cal-head">' +
          '<span class="mavity-qm-cal-title">' + t('calibrateTitle') + ' (' + activeInfo.remainPct + '%)</span>' +
          '<button type="button" class="mavity-qm-btn" data-qm-action="reset-5h">' + ctx.icon('reset', { size: 12 }) + '<span>' + t('resetWindow') + '</span></button>' +
        '</div>' +
        '<div class="mavity-qm-cal-hint">' + t('calibrateHint') + ' · ' + t('turnsRecorded', activeInfo.turns) + '</div>' +
        '<div class="mavity-qm-cal-row">' +
          '<input type="range" min="0" max="100" step="5" value="' + activeInfo.remainPct + '" class="mavity-qm-slider" data-qm-calibrate="' + activeKey + '" />' +
        '</div>' +
      '</div>';
  }

  function openPanel() {
    if (window.__MAVITY__ && typeof window.__MAVITY__.closeOtherPanels === 'function') {
      window.__MAVITY__.closeOtherPanels('__MAVITY_QUOTA__');
    }
    panelOpen = true;
    renderPanel();
    panel.classList.add('mavity-open');
  }

  function closePanel() {
    panelOpen = false;
    panel.classList.remove('mavity-open');
  }

  function togglePanel() {
    if (panelOpen) closePanel();
    else openPanel();
  }

  const onFabClick = (ev) => {
    ev.stopPropagation();
    togglePanel();
  };

  const onPanelClick = (ev) => {
    ev.stopPropagation();
    const target = ev.target;
    if (!target || !target.closest) return;

    const closeBtn = target.closest('[data-qm-action="close"]');
    if (closeBtn) {
      closePanel();
      return;
    }

    const tierBtn = target.closest('[data-qm-tier]');
    if (tierBtn) {
      const nextTier = tierBtn.getAttribute('data-qm-tier');
      if (TIER_BUDGETS[nextTier]) {
        state.tier = nextTier;
        persistState();
        updateFab();
        renderPanel();
      }
      return;
    }

    const resetBtn = target.closest('[data-qm-action="reset-5h"]');
    if (resetBtn) {
      const now = Date.now();
      for (const k of ['gemini', 'claude']) {
        state.pools[k].used = 0;
        state.pools[k].turns = 0;
        state.pools[k].blocked = false;
        state.pools[k].events = [];
        state.pools[k].resetAt = now + FIVE_HOURS_MS;
      }
      bannerCalibrated = false;
      persistState();
      updateFab();
      renderPanel();
      return;
    }
  };

  const onPanelInput = (ev) => {
    const slider = ev.target && ev.target.closest ? ev.target.closest('[data-qm-calibrate]') : null;
    if (!slider) return;
    const poolKey = slider.getAttribute('data-qm-calibrate');
    const pct = Math.max(0, Math.min(100, Number(slider.value)));
    const budget = (TIER_BUDGETS[state.tier] || TIER_BUDGETS.pro)[poolKey] || 100;
    state.pools[poolKey].used = Number((((100 - pct) / 100) * budget).toFixed(2));
    state.pools[poolKey].blocked = pct === 0;
    persistState();
    updateFab();
    const titleEl = panel.querySelector('.mavity-qm-cal-title');
    if (titleEl) titleEl.textContent = t('calibrateTitle') + ' (' + pct + '%)';
  };

  const onPanelChange = (ev) => {
    if (ev.target && ev.target.matches && ev.target.matches('[data-qm-calibrate]')) {
      renderPanel();
    }
  };

  const onDocClick = (ev) => {
    if (!panelOpen) return;
    if (panel.contains(ev.target) || fab.contains(ev.target)) return;
    closePanel();
  };

  fab.addEventListener('click', onFabClick);
  panel.addEventListener('click', onPanelClick);
  panel.addEventListener('input', onPanelInput);
  panel.addEventListener('change', onPanelChange);
  document.addEventListener('click', onDocClick);

  document.body.appendChild(panel);
  if (cfg.showFloatingButton !== false) {
    const dock = typeof ctx.getDock === 'function' ? ctx.getDock() : document.body;
    dock.appendChild(fab);
    updateFab();
  }

  // Tick every 1s when panel open (for smooth countdown), poll DOM every pollIntervalMs
  const pollTimer = setInterval(sampleLiveUsage, Math.max(1500, cfg.pollIntervalMs || 3000));
  const tickTimer = setInterval(() => {
    if (panelOpen) renderPanel();
  }, 1000);
  sampleLiveUsage();

  window.__MAVITY_QUOTA__ = {
    open: openPanel,
    close: closePanel,
    toggle: togglePanel,
    getSnapshot: () => ({
      tier: state.tier,
      activeModel,
      gemini: getPoolStats('gemini'),
      claude: getPoolStats('claude'),
      weekly: getPoolStats('weekly')
    })
  };

  instance = {
    unmount() {
      clearInterval(pollTimer);
      clearInterval(tickTimer);
      clearTimeout(saveTimer);
      fab.removeEventListener('click', onFabClick);
      panel.removeEventListener('click', onPanelClick);
      panel.removeEventListener('input', onPanelInput);
      panel.removeEventListener('change', onPanelChange);
      document.removeEventListener('click', onDocClick);
      fab.remove();
      panel.remove();
      delete window.__MAVITY_QUOTA__;
    }
  };

  ctx.log('Quota Monitor mounted');
}

function unmount() {
  if (instance) {
    instance.unmount();
    instance = null;
  }
}

module.exports = { mount, unmount };
