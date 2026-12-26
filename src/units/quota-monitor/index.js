/**
 * Mavity — A modular enhancement toolkit for Antigravity
 * Copyright (c) 2026 凯风 / kaifeng (Skye-K). All Rights Reserved.
 * Licensed under Mavity Personal Non-Commercial License. See LICENSE file.
 */

'use strict';

const { MESSAGES } = require('./i18n.js');

const DEFAULT_CONFIG = {
  storageKey: 'mavity:quota-monitor:state:v3',
  bridgeUrl: 'http://127.0.0.1:37821',
  showFloatingButton: true,
  defaultTier: 'pro', // 'free' | 'pro' | 'ultra'
  pollIntervalMs: 2500
};

function detectAccountId() {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k) continue;
      const m = k.match(/^ag_quota_(?:known_tier_v1|token_cal_v2)_(acct_[a-zA-Z0-9]+)$/);
      if (m) return m[1];
    }
  } catch (_) {}
  return 'default';
}

const FIVE_HOURS_MS = 5 * 60 * 60 * 1000;
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

const TIER_BUDGETS = {
  free: { gemini: 45, geminiWeekly: 220, claude: 20, claudeWeekly: 100 },
  pro: { gemini: 180, geminiWeekly: 1100, claude: 90, claudeWeekly: 450 },
  ultra: { gemini: 600, geminiWeekly: 4000, claude: 320, claudeWeekly: 1800 }
};

const POOL_KEYS = ['gemini', 'geminiWeekly', 'claude', 'claudeWeekly'];

function createFreshState(tier) {
  const now = Date.now();
  return {
    version: 2,
    tier: TIER_BUDGETS[tier] ? tier : 'pro',
    updatedAt: now,
    syncedFromNativeAt: 0,
    pools: {
      gemini: { used: 0, resetAt: now + FIVE_HOURS_MS, turns: 0, blocked: false, events: [] },
      geminiWeekly: { used: 0, resetAt: now + SEVEN_DAYS_MS, turns: 0, blocked: false, events: [] },
      claude: { used: 0, resetAt: now + FIVE_HOURS_MS, turns: 0, blocked: false, events: [] },
      claudeWeekly: { used: 0, resetAt: now + SEVEN_DAYS_MS, turns: 0, blocked: false, events: [] }
    },
    seenConvTurns: {}
  };
}

function normalizeState(raw, defaultTier) {
  const fresh = createFreshState(defaultTier);
  if (!raw || typeof raw !== 'object' || raw.version !== 2) return fresh;
  const tier = TIER_BUDGETS[raw.tier] ? raw.tier : fresh.tier;
  const out = {
    version: 2,
    tier,
    updatedAt: Number(raw.updatedAt) || Date.now(),
    syncedFromNativeAt: Number(raw.syncedFromNativeAt) || 0,
    pools: {},
    seenConvTurns: (raw.seenConvTurns && typeof raw.seenConvTurns === 'object') ? raw.seenConvTurns : {}
  };
  for (const key of POOL_KEYS) {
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

function parseDurationMs(str) {
  if (!str) return 0;
  let totalSec = 0;
  const d = str.match(/(\d+)\s*d(?:ays?)?/i);
  const h = str.match(/(\d+)\s*h(?:ours?|r)?/i);
  const m = str.match(/(\d+)\s*m(?:in(?:utes?)?)?/i);
  if (d) totalSec += Number(d[1]) * 86400;
  if (h) totalSec += Number(h[1]) * 3600;
  if (m) totalSec += Number(m[1]) * 60;
  return totalSec * 1000;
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

/**
 * Parse Antigravity's native Usage popover ("用量" / "Usage") when open in DOM,
 * extracting exact official percentages & reset timers for Gemini & Claude/GPT 5h & Weekly pools.
 */
function parseNativeUsagePopover() {
  const containers = document.querySelectorAll('[role="dialog"], [role="menu"], [data-radix-popper-content-wrapper], div');
  for (let i = containers.length - 1; i >= 0; i--) {
    const el = containers[i];
    if (el.id === 'mavity-quota-panel' || el.closest('#mavity-quota-panel, #mavity-bottom-dock')) continue;
    const txt = (el.innerText || el.textContent || '').trim();
    if (txt.length < 40 || txt.length > 900) continue;
    if (!/Gemini Models/i.test(txt) || !/5h limit/i.test(txt)) continue;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) continue;

    const result = { tier: null, pools: {} };
    if (/Google AI Ultra/i.test(txt)) result.tier = 'ultra';
    else if (/Google AI Pro/i.test(txt)) result.tier = 'pro';
    else if (/Free/i.test(txt)) result.tier = 'free';

    const parseSection = (sectionText, prefix) => {
      if (!sectionText) return;
      const weeklyMatch = sectionText.match(/Weekly limit[\s\S]{0,120}?(\d{1,3})%(?:[\s\S]{0,80}?Resets in\s*([^\n]+))?/i);
      if (weeklyMatch) {
        result.pools[prefix + 'Weekly'] = {
          remainPct: Math.max(0, Math.min(100, Number(weeklyMatch[1]))),
          resetMs: parseDurationMs(weeklyMatch[2] || '')
        };
      } else {
        const wAlt = sectionText.match(/Weekly limit[\s\S]{0,60}?Resets in\s*([^\n]+)[\s\S]{0,60}?(\d{1,3})%/i);
        if (wAlt) {
          result.pools[prefix + 'Weekly'] = {
            remainPct: Math.max(0, Math.min(100, Number(wAlt[2]))),
            resetMs: parseDurationMs(wAlt[1] || '')
          };
        }
      }

      const fiveMatch = sectionText.match(/5h limit[\s\S]{0,120}?(\d{1,3})%(?:[\s\S]{0,80}?Resets in\s*([^\n]+))?/i);
      if (fiveMatch) {
        result.pools[prefix] = {
          remainPct: Math.max(0, Math.min(100, Number(fiveMatch[1]))),
          resetMs: parseDurationMs(fiveMatch[2] || '')
        };
      } else {
        const fAlt = sectionText.match(/5h limit[\s\S]{0,60}?Resets in\s*([^\n]+)[\s\S]{0,60}?(\d{1,3})%/i);
        if (fAlt) {
          result.pools[prefix] = {
            remainPct: Math.max(0, Math.min(100, Number(fAlt[2]))),
            resetMs: parseDurationMs(fAlt[1] || '')
          };
        }
      }
    };

    const gIdx = txt.search(/Gemini Models/i);
    const cIdx = txt.search(/Claude and GPT models/i);
    if (gIdx !== -1) {
      const gSec = cIdx > gIdx ? txt.slice(gIdx, cIdx) : txt.slice(gIdx);
      parseSection(gSec, 'gemini');
    }
    if (cIdx !== -1) {
      parseSection(txt.slice(cIdx), 'claude');
    }

    if (Object.keys(result.pools).length > 0) return result;
  }
  return null;
}

/**
 * Also read any visible live 5H / 7D pool quota badge in the page (e.g. "5H 94%  7D 59%").
 */
function parseVisiblePoolBadge() {
  const btn = document.querySelector('button[aria-label*="Current pool quota"], [role="button"][aria-label*="Current pool quota"]');
  if (!btn) return null;
  const txt = (btn.textContent || '').trim();
  const m5 = txt.match(/5H\s*(\d{1,3})%/i);
  const m7 = txt.match(/7D\s*(\d{1,3})%/i);
  if (!m5 && !m7) return null;
  return {
    pct5h: m5 ? Math.max(0, Math.min(100, Number(m5[1]))) : null,
    pct7d: m7 ? Math.max(0, Math.min(100, Number(m7[1]))) : null
  };
}

/**
 * Detect genuine quota-exhausted blocker banners (never matching Usage popover or historical chat turns).
 */
function parseNativeQuotaBlocker() {
  const userMsgs = document.querySelectorAll('[data-testid="user-message"]');
  const lastUserMsg = userMsgs.length > 0 ? userMsgs[userMsgs.length - 1] : null;
  const candidates = document.querySelectorAll('[role="alert"], [class*="banner"], div, p, span');
  for (let i = candidates.length - 1; i >= 0; i--) {
    const el = candidates[i];
    if (el.children.length > 3) continue;
    if (el.closest('[data-testid="user-message"], [data-testid="planner-response-text"], #mavity-quota-panel, #mavity-bottom-dock')) continue;
    if (lastUserMsg && !(lastUserMsg.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)) continue;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) continue;
    const txt = (el.textContent || '').trim();
    if (txt.length < 14 || txt.length > 220) continue;
    if (/Weekly limit|5h limit|Gemini Models|Claude and GPT/i.test(txt)) continue;
    if (/(Baseline model quota reached|Your plan's baseline quota will refresh|Individual quota reached)/i.test(txt)) {
      return { blocked: true, resetMs: parseDurationMs(txt) };
    }
  }
  return null;
}

let instance = null;

function mount(ctx) {
  const cfg = Object.assign({}, DEFAULT_CONFIG, ctx.config || {});
  const t = ctx.createTranslator(MESSAGES);

  let accountId = detectAccountId();
  const getAcctStorageKey = () => cfg.storageKey + ':' + accountId;

  function loadLocalForAccount() {
    try {
      const raw = localStorage.getItem(getAcctStorageKey());
      if (raw) return normalizeState(JSON.parse(raw), cfg.defaultTier);
    } catch (_) {}
    return createFreshState(cfg.defaultTier);
  }

  let state = loadLocalForAccount();

  let panelOpen = false;
  let activeModel = detectActiveModelName();
  let blockerActive = false;
  let saveTimer = null;

  function persistState() {
    state.updatedAt = Date.now();
    try {
      localStorage.setItem(getAcctStorageKey(), JSON.stringify(state));
    } catch (_) {}
    const targetAcct = accountId;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      fetch(cfg.bridgeUrl + '/api/quota/state?account=' + encodeURIComponent(targetAcct), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(state)
      }).catch(() => {});
    }, 500);
  }

  function hydrateFromBridge() {
    const targetAcct = accountId;
    fetch(cfg.bridgeUrl + '/api/quota/state?account=' + encodeURIComponent(targetAcct), { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (targetAcct !== accountId) return;
        if (data && data.ok && data.state && data.state.version === 2) {
          const remote = normalizeState(data.state, cfg.defaultTier);
          if ((remote.updatedAt || 0) > (state.updatedAt || 0)) {
            state = remote;
            try { localStorage.setItem(getAcctStorageKey(), JSON.stringify(state)); } catch (_) {}
            updateFab();
            if (panelOpen) renderPanel();
          }
        }
      })
      .catch(() => {});
  }

  hydrateFromBridge();

  function setPoolRemainPct(poolKey, remainPct, resetMs) {
    const budget = (TIER_BUDGETS[state.tier] || TIER_BUDGETS.pro)[poolKey] || 100;
    const pool = state.pools[poolKey];
    const targetUsed = Number((((100 - remainPct) / 100) * budget).toFixed(2));
    let changed = false;
    if (Math.abs(pool.used - targetUsed) > 0.5 || pool.blocked !== (remainPct === 0)) {
      pool.used = targetUsed;
      pool.blocked = remainPct === 0;
      changed = true;
    }
    if (resetMs > 60000) {
      const targetReset = Date.now() + resetMs;
      if (Math.abs(targetReset - pool.resetAt) > 120000) {
        pool.resetAt = targetReset;
        changed = true;
      }
    }
    return changed;
  }

  function rolloverExpiredWindows() {
    const now = Date.now();
    let changed = false;
    for (const key of POOL_KEYS) {
      const pool = state.pools[key];
      const dur = key.endsWith('Weekly') ? SEVEN_DAYS_MS : FIVE_HOURS_MS;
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
    // Detect account switch at runtime and swap to that account's isolated quota state
    const detectedAcct = detectAccountId();
    if (detectedAcct !== accountId) {
      accountId = detectedAcct;
      blockerActive = false;
      state = loadLocalForAccount();
      hydrateFromBridge();
    }

    rolloverExpiredWindows();

    const detected = detectActiveModelName();
    if (detected) activeModel = detected;
    const activePoolKey = classifyModelPool(activeModel);
    let stateChanged = false;

    // 1. Sync exact official values if Antigravity's native Usage popover is open
    const usageData = parseNativeUsagePopover();
    if (usageData) {
      if (usageData.tier && TIER_BUDGETS[usageData.tier] && state.tier !== usageData.tier) {
        state.tier = usageData.tier;
        stateChanged = true;
      }
      for (const [k, info] of Object.entries(usageData.pools)) {
        if (state.pools[k] && setPoolRemainPct(k, info.remainPct, info.resetMs)) {
          stateChanged = true;
        }
      }
      state.syncedFromNativeAt = Date.now();
    }

    // 2. Sync live 5H & 7D percentages from visible pool badge (e.g. "5H 94%  7D 59%")
    const liveBadge = parseVisiblePoolBadge();
    const live5hPct = liveBadge ? liveBadge.pct5h : null;
    if (liveBadge) {
      if (liveBadge.pct5h !== null && setPoolRemainPct(activePoolKey, liveBadge.pct5h, 0)) {
        stateChanged = true;
      }
      if (liveBadge.pct7d !== null && setPoolRemainPct(activePoolKey + 'Weekly', liveBadge.pct7d, 0)) {
        stateChanged = true;
      }
      state.syncedFromNativeAt = Date.now();
    }

    // 3. Detect genuine quota exhaustion banner (never override a live >0% badge reading!)
    if (live5hPct !== null && live5hPct > 0) {
      blockerActive = false;
    } else {
      const blocker = parseNativeQuotaBlocker();
      if (blocker && blocker.blocked) {
        blockerActive = true;
        if (setPoolRemainPct(activePoolKey, 0, blocker.resetMs)) {
          stateChanged = true;
        }
      } else {
        blockerActive = false;
      }
    }

    // 4. Track newly completed assistant turns for burn-rate calculation
    const cid = getActiveConvId();
    if (cid) {
      const replies = document.querySelectorAll('[data-testid="planner-response-text"]');
      const count = replies.length;
      const prev = Number(state.seenConvTurns[cid]);
      if (isNaN(prev)) {
        state.seenConvTurns[cid] = count;
        stateChanged = true;
      } else if (count > prev) {
        const delta = Math.min(count - prev, 8);
        const lastEl = replies[count - 1];
        const len = lastEl ? (lastEl.textContent || '').length : 400;
        const complexity = len > 4000 ? 1.8 : len > 1500 ? 1.3 : 1.0;
        const weight = Number((delta * complexity).toFixed(2));
        const now = Date.now();

        const targetPool = state.pools[activePoolKey];
        if (live5hPct === null) {
          targetPool.used = Number((targetPool.used + weight).toFixed(2));
        }
        targetPool.turns += delta;
        targetPool.events.push({ t: now, w: weight });
        if (targetPool.events.length > 60) targetPool.events = targetPool.events.slice(-60);

        const weeklyKey = activePoolKey + 'Weekly';
        const weeklyPool = state.pools[weeklyKey];
        if (!usageData) {
          weeklyPool.used = Number((weeklyPool.used + weight).toFixed(2));
        }
        weeklyPool.turns += delta;
        weeklyPool.events.push({ t: now, w: weight });
        if (weeklyPool.events.length > 60) weeklyPool.events = weeklyPool.events.slice(-60);

        state.seenConvTurns[cid] = count;
        const keys = Object.keys(state.seenConvTurns);
        if (keys.length > 120) {
          for (let i = 0; i < keys.length - 120; i++) delete state.seenConvTurns[keys[i]];
        }
        stateChanged = true;
      }
    }

    if (stateChanged) persistState();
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
    const g5 = getPoolStats('gemini');
    const gw = getPoolStats('geminiWeekly');
    const c5 = getPoolStats('claude');
    const cw = getPoolStats('claudeWeekly');
    const activeInfo = activeKey === 'claude' ? c5 : g5;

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
      (blockerActive
        ? '<div class="mavity-qm-notice">' + ctx.icon('alert-circle', { size: 13 }) + '<span>' + t('syncBannerHit') + '</span></div>'
        : '') +
      '<div class="mavity-qm-pools">' +
        renderPoolCard(g5, t('poolGemini'), activeKey === 'gemini') +
        renderPoolCard(gw, t('poolGeminiWeekly'), false) +
        renderPoolCard(c5, t('poolClaude'), activeKey === 'claude') +
        renderPoolCard(cw, t('poolClaudeWeekly'), false) +
      '</div>' +
      '<div class="mavity-qm-calibrate">' +
        '<div class="mavity-qm-cal-head">' +
          '<span class="mavity-qm-cal-title">' + t('calibrateTitle') + ' (' + activeInfo.remainPct + '%)</span>' +
          '<button type="button" class="mavity-qm-btn" data-qm-action="reset-5h">' + ctx.icon('reset', { size: 12 }) + '<span>' + t('resetWindow') + '</span></button>' +
        '</div>' +
        '<div class="mavity-qm-cal-hint">' + (state.syncedFromNativeAt > 0 ? t('syncedNative') + ' · ' : '') + t('calibrateHint') + '</div>' +
        '<div class="mavity-qm-cal-row">' +
          '<input type="range" min="0" max="100" step="1" value="' + activeInfo.remainPct + '" class="mavity-qm-slider" data-qm-calibrate="' + activeKey + '" />' +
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
      blockerActive = false;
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
    setPoolRemainPct(poolKey, pct, 0);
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

  const pollTimer = setInterval(sampleLiveUsage, Math.max(1200, cfg.pollIntervalMs || 2500));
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
      geminiWeekly: getPoolStats('geminiWeekly'),
      claude: getPoolStats('claude'),
      claudeWeekly: getPoolStats('claudeWeekly')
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
