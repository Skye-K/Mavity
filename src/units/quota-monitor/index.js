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
  defaultTier: 'pro',
  pollIntervalMs: 2500
};

const FIVE_HOURS_MS = 5 * 60 * 60 * 1000;
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

const TIER_BUDGETS = {
  free: { gemini: 45, geminiWeekly: 220, claude: 20, claudeWeekly: 100 },
  pro: { gemini: 180, geminiWeekly: 1100, claude: 90, claudeWeekly: 450 },
  ultra: { gemini: 600, geminiWeekly: 4000, claude: 320, claudeWeekly: 1800 }
};

const POOL_KEYS = ['gemini', 'geminiWeekly', 'claude', 'claudeWeekly'];

const BUCKET_ID_MAP = {
  'gemini-5h': 'gemini',
  'gemini-weekly': 'geminiWeekly',
  '3p-5h': 'claude',
  '3p-weekly': 'claudeWeekly'
};

function createFreshState(tier) {
  const now = Date.now();
  return {
    version: 3,
    tier: TIER_BUDGETS[tier] ? tier : 'pro',
    updatedAt: now,
    syncedFromMemoryAt: 0,
    pools: {
      gemini: { remainPct: 100, resetAt: now + FIVE_HOURS_MS, disabled: false, events: [] },
      geminiWeekly: { remainPct: 100, resetAt: now + SEVEN_DAYS_MS, disabled: false, events: [] },
      claude: { remainPct: 100, resetAt: now + FIVE_HOURS_MS, disabled: false, events: [] },
      claudeWeekly: { remainPct: 100, resetAt: now + SEVEN_DAYS_MS, disabled: false, events: [] }
    }
  };
}

function normalizeState(raw, defaultTier) {
  const fresh = createFreshState(defaultTier);
  if (!raw || typeof raw !== 'object' || raw.version !== 3) return fresh;
  const tier = TIER_BUDGETS[raw.tier] ? raw.tier : fresh.tier;
  const out = {
    version: 3,
    tier,
    updatedAt: Number(raw.updatedAt) || Date.now(),
    syncedFromMemoryAt: Number(raw.syncedFromMemoryAt) || 0,
    pools: {}
  };
  for (const key of POOL_KEYS) {
    const src = (raw.pools && raw.pools[key]) || {};
    const def = fresh.pools[key];
    out.pools[key] = {
      remainPct: Math.max(0, Math.min(100, Number.isFinite(Number(src.remainPct)) ? Number(src.remainPct) : 100)),
      resetAt: Number(src.resetAt) > 0 ? Number(src.resetAt) : def.resetAt,
      disabled: Boolean(src.disabled),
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

function toResetMs(resetTime) {
  if (!resetTime || typeof resetTime !== 'object') return 0;
  const sec = Number(resetTime.seconds);
  if (!Number.isFinite(sec) || sec <= 0) return 0;
  return sec * 1000;
}

let instance = null;

function mount(ctx) {
  const cfg = Object.assign({}, DEFAULT_CONFIG, ctx.config || {});
  const t = ctx.createTranslator(MESSAGES);

  let reduxStore = null;
  let unsubscribeRedux = null;

  function findReduxStore() {
    if (reduxStore && typeof reduxStore.getState === 'function') return reduxStore;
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
          reduxStore = val.store;
          return reduxStore;
        }
        dep = dep.next;
      }
    }
    return null;
  }

  /**
   * Read authoritative real-time quota buckets & account metadata directly from Antigravity's Redux store.
   */
  function readMemoryQuota() {
    const store = findReduxStore();
    if (!store) return null;
    let st;
    try { st = store.getState(); } catch (_) { return null; }
    if (!st) return null;

    const email = (st.userStatus && st.userStatus.email) || '';
    const planName = (st.userStatus && st.userStatus.planStatus && st.userStatus.planStatus.planInfo && st.userStatus.planStatus.planInfo.planName) || '';
    let tier = null;
    if (/ultra/i.test(planName)) tier = 'ultra';
    else if (/pro/i.test(planName)) tier = 'pro';
    else if (/free/i.test(planName)) tier = 'free';

    const queries = st.modelQuotaApi && st.modelQuotaApi.queries;
    let groups = null;
    if (queries && typeof queries === 'object') {
      const entry = queries.all || Object.values(queries).find((q) => q && q.data && Array.isArray(q.data.groups));
      if (entry && entry.data && Array.isArray(entry.data.groups)) {
        groups = entry.data.groups;
      }
    }

    const pools = {};
    if (Array.isArray(groups)) {
      for (const g of groups) {
        if (!g || !Array.isArray(g.buckets)) continue;
        for (const b of g.buckets) {
          if (!b) continue;
          let key = BUCKET_ID_MAP[b.bucketId];
          if (!key) {
            const is3p = /claude|gpt|3p/i.test((g.displayName || '') + ' ' + (b.bucketId || ''));
            const isWeekly = b.window === 'weekly' || /weekly/i.test(b.bucketId || '');
            key = (is3p ? 'claude' : 'gemini') + (isWeekly ? 'Weekly' : '');
          }
          const frac = b.remaining && typeof b.remaining.value === 'number' ? b.remaining.value : null;
          if (frac === null) continue;
          const pct = Math.max(0, Math.min(100, Math.round(frac * 100)));
          pools[key] = {
            remainPct: pct,
            resetAt: toResetMs(b.resetTime),
            disabled: Boolean(b.disabled)
          };
        }
      }
    }

    return { email, tier, pools, hasPools: Object.keys(pools).length > 0 };
  }

  function detectAccountKey() {
    const mem = readMemoryQuota();
    if (mem && mem.email) return mem.email.toLowerCase();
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

  let accountId = detectAccountKey();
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
        if (data && data.ok && data.state && data.state.version === 3) {
          const remote = normalizeState(data.state, cfg.defaultTier);
          if ((remote.updatedAt || 0) > (state.updatedAt || 0) && state.syncedFromMemoryAt === 0) {
            state = remote;
            try { localStorage.setItem(getAcctStorageKey(), JSON.stringify(state)); } catch (_) {}
            updateFab();
            if (panelOpen) renderPanel();
          }
        }
      })
      .catch(() => {});
  }

  function ensureStoreSubscription() {
    if (unsubscribeRedux) return;
    const store = findReduxStore();
    if (store && typeof store.subscribe === 'function') {
      unsubscribeRedux = store.subscribe(() => {
        syncFromMemory(false);
      });
    }
  }

  function getPoolStats(key) {
    const pool = state.pools[key];
    const remainPct = Math.max(0, Math.min(100, Math.round(pool.remainPct)));
    const remainMs = Math.max(0, pool.resetAt - Date.now());

    // Burn rate computed from real percentage drop events in the last 60 minutes
    const cutoff = Date.now() - 60 * 60 * 1000;
    const recent = (pool.events || []).filter((e) => e.t >= cutoff);
    let burnPctPerHr = 0;
    if (recent.length > 0) {
      const spanHrs = Math.max(0.25, (Date.now() - recent[0].t) / 3600000);
      const droppedPct = recent.reduce((acc, e) => acc + (Number(e.d) || 0), 0);
      burnPctPerHr = Math.min(100, Math.round(droppedPct / spanHrs));
    }
    const estDepleteMs = burnPctPerHr > 0.5 ? (remainPct / burnPctPerHr) * 3600000 : 0;

    return {
      key,
      remainPct,
      remainMs,
      disabled: Boolean(pool.disabled),
      blocked: remainPct === 0,
      burnPctPerHr,
      estDepleteMs
    };
  }

  function syncFromMemory(forceRender) {
    ensureStoreSubscription();
    const detected = detectActiveModelName();
    if (detected) activeModel = detected;

    const mem = readMemoryQuota();
    let changed = false;

    if (mem) {
      const nextAcct = mem.email ? mem.email.toLowerCase() : detectAccountKey();
      if (nextAcct !== accountId) {
        accountId = nextAcct;
        state = loadLocalForAccount();
        hydrateFromBridge();
        changed = true;
      }

      if (mem.tier && state.tier !== mem.tier) {
        state.tier = mem.tier;
        changed = true;
      }

      if (mem.hasPools) {
        const now = Date.now();
        for (const key of POOL_KEYS) {
          const live = mem.pools[key];
          if (!live) continue;
          const pool = state.pools[key];
          if (live.remainPct < pool.remainPct && state.syncedFromMemoryAt > 0) {
            const drop = pool.remainPct - live.remainPct;
            if (drop > 0 && drop < 50) {
              pool.events.push({ t: now, d: drop });
              if (pool.events.length > 60) pool.events = pool.events.slice(-60);
            }
          }
          if (pool.remainPct !== live.remainPct) {
            pool.remainPct = live.remainPct;
            changed = true;
          }
          if (live.resetAt > 0 && Math.abs(pool.resetAt - live.resetAt) > 1500) {
            pool.resetAt = live.resetAt;
            changed = true;
          }
          if (pool.disabled !== live.disabled) {
            pool.disabled = live.disabled;
            changed = true;
          }
        }
        state.syncedFromMemoryAt = now;
      }
    }

    if (changed) persistState();
    if (changed || forceRender) {
      updateFab();
      if (panelOpen) renderPanel();
    }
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
    const resetStr = info.disabled
      ? (ctx.locale === 'zh' ? '周限额耗尽（暂停计费）' : 'Paused (weekly limit hit)')
      : (t('resetsIn') + ' ' + formatCountdown(info.remainMs, false));
    return (
      '<div class="mavity-qm-pool' + (isActive ? ' mavity-qm-active-pool' : '') + '">' +
        '<div class="mavity-qm-pool-top">' +
          '<span class="mavity-qm-pool-name">' + escapeHtml(label) + '</span>' +
          '<span class="mavity-qm-pool-pct ' + level + '">' + info.remainPct + '% ' + t('remaining') + '</span>' +
        '</div>' +
        '<div class="mavity-qm-bar"><div class="mavity-qm-bar-fill ' + level + '" style="width:' + info.remainPct + '%"></div></div>' +
        '<div class="mavity-qm-pool-sub">' +
          '<span>' + escapeHtml(resetStr) + '</span>' +
          '<span>' + escapeHtml(burnText) + '</span>' +
        '</div>' +
      '</div>'
    );
  }

  function renderPanel() {
    const hadBackBtn = Boolean(panel.querySelector('.mavity-back-to-cc'));
    const activeKey = classifyModelPool(activeModel);
    const g5 = getPoolStats('gemini');
    const gw = getPoolStats('geminiWeekly');
    const c5 = getPoolStats('claude');
    const cw = getPoolStats('claudeWeekly');
    const activeInfo = activeKey === 'claude' ? c5 : g5;
    const isBlocker = activeInfo.blocked;

    const tiersHtml = ['free', 'pro', 'ultra'].map((tier) => {
      const label = tier === 'free' ? t('tierFree') : tier === 'pro' ? t('tierPro') : t('tierUltra');
      return '<button type="button" class="mavity-qm-tier-btn' + (state.tier === tier ? ' mavity-active' : '') + '" data-qm-tier="' + tier + '">' + label + '</button>';
    }).join('');

    const acctLine = accountId && accountId !== 'default'
      ? '<div class="mavity-qm-cal-hint" style="display:flex;align-items:center;justify-content:space-between">' +
          '<span>' + escapeHtml(accountId) + '</span>' +
          '<span style="color:#10b981;font-weight:500">' + (ctx.locale === 'zh' ? '● 内存实时同步' : '● Live Memory Sync') + '</span>' +
        '</div>'
      : '';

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
      (isBlocker
        ? '<div class="mavity-qm-notice">' + ctx.icon('alert-circle', { size: 13 }) + '<span>' + t('syncBannerHit') + '</span></div>'
        : '') +
      '<div class="mavity-qm-pools">' +
        renderPoolCard(g5, t('poolGemini'), activeKey === 'gemini') +
        renderPoolCard(gw, t('poolGeminiWeekly'), false) +
        renderPoolCard(c5, t('poolClaude'), activeKey === 'claude') +
        renderPoolCard(cw, t('poolClaudeWeekly'), false) +
      '</div>' +
      acctLine;

    if (hadBackBtn && window.__MAVITY__ && typeof window.__MAVITY__.attachBackToControlCenter === 'function') {
      window.__MAVITY__.attachBackToControlCenter('quota');
    }
  }

  function openPanel() {
    if (window.__MAVITY__ && typeof window.__MAVITY__.closeOtherPanels === 'function') {
      window.__MAVITY__.closeOtherPanels('__MAVITY_QUOTA__');
    }
    syncFromMemory(true);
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

    if (target.closest('[data-qm-action="close"]')) {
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
    }
  };

  const onDocClick = (ev) => {
    if (!panelOpen) return;
    if (panel.contains(ev.target) || fab.contains(ev.target)) return;
    closePanel();
  };

  fab.addEventListener('click', onFabClick);
  panel.addEventListener('click', onPanelClick);
  document.addEventListener('click', onDocClick);

  document.body.appendChild(panel);
  if (cfg.showFloatingButton !== false) {
    const dock = typeof ctx.getDock === 'function' ? ctx.getDock() : document.body;
    dock.appendChild(fab);
    updateFab();
  }

  hydrateFromBridge();
  syncFromMemory(true);

  const pollTimer = setInterval(() => syncFromMemory(false), Math.max(1500, cfg.pollIntervalMs || 2500));
  const tickTimer = setInterval(() => {
    updateFab();
    if (panelOpen) renderPanel();
  }, 1000);

  window.__MAVITY_QUOTA__ = {
    open: openPanel,
    close: closePanel,
    toggle: togglePanel,
    getSnapshot: () => ({
      account: accountId,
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
      if (typeof unsubscribeRedux === 'function') {
        try { unsubscribeRedux(); } catch (_) {}
        unsubscribeRedux = null;
      }
      fab.removeEventListener('click', onFabClick);
      panel.removeEventListener('click', onPanelClick);
      document.removeEventListener('click', onDocClick);
      fab.remove();
      panel.remove();
      delete window.__MAVITY_QUOTA__;
    }
  };

  ctx.log('Quota Monitor mounted (Live Redux Memory Sync)');
}

function unmount() {
  if (instance) {
    instance.unmount();
    instance = null;
  }
}

module.exports = { mount, unmount };
