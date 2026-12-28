/**
 * Mavity — A modular enhancement toolkit for Antigravity
 * Copyright (c) 2026 凯风 / kaifeng (Skye-K). All Rights Reserved.
 * Licensed under Mavity Personal Non-Commercial License. See LICENSE file.
 */

'use strict';

const { MESSAGES } = require('./i18n.js');

const DEFAULT_CONFIG = {
  storageKey: 'mavity:auto-guard:state',
  showFloatingButton: true,
  pollIntervalMs: 900
};

const PRESET_ALLOW_RULES = {
  readonly: [
    'git status', 'git diff', 'git log', 'git branch', 'git show', 'git rev-parse',
    'ls', 'dir', 'get-childitem', 'get-content', 'cat', 'head', 'tail',
    'select-string', 'rg', 'grep', 'findstr', 'pwd', 'echo', 'write-output',
    'where', 'which', 'node -v', 'npm -v', 'python --version', 'py --version'
  ],
  build: [
    'node -c', 'npm run build', 'npm run lint', 'npm run typecheck', 'npm run check',
    'pnpm build', 'pnpm lint', 'yarn build', 'tsc --noemit', 'vite build',
    'cargo check', 'go build', 'go vet', 'python -m py_compile'
  ],
  test: [
    'npm test', 'npm run test', 'pnpm test', 'yarn test',
    'pytest', 'vitest', 'jest', 'npx vitest', 'npx jest', 'go test', 'cargo test'
  ]
};

// Hardcoded immutable high-risk patterns (ALWAYS checked first, NEVER bypassable)
const IMMUTABLE_DANGER_RULES = [
  { label: 'rm / delete', re: /(?:^|[\s;&|(])(rm|rmdir|del|erase|remove-item|shred|sdelete)(?:\s|$)/i },
  { label: 'disk / format', re: /\b(format|diskpart|mkfs|dd\s+if=|fdisk)\b/i },
  { label: 'git destructive', re: /\bgit\s+(reset\s+--hard|clean\s+-[a-z]*f|push\s+[^\n]*(--force|-f\b)|branch\s+-D|checkout\s+--\s+\.)/i },
  { label: 'privilege / system', re: /\b(sudo|runas|chmod\s+777|chown|icacls|takeown|reg\s+(add|delete)|schtasks|net\s+user|shutdown|reboot|taskkill|stop-process)\b/i },
  { label: 'remote pipe / eval', re: /(\|\s*(sh|bash|zsh|pwsh|powershell|iex)\b|\b(invoke-expression|iex|eval)\s+|\bbase64\s+-d\b)/i },
  { label: 'network sensitive', re: /\b(curl|wget|iwr|irm|invoke-webrequest|invoke-restmethod|nc|netcat|ssh|scp|sftp|rsync|ftp|telnet)\b/i },
  { label: 'cross-dir / system path', re: /(\.\.[\\/]\.\.[\\/]|[a-z]:\\windows\\|[a-z]:\\program files|\/etc\/|\/usr\/|\/system\/|~[\\/]\.(ssh|aws|kube)|\b\.env(\.|$))/i },
  { label: 'SQL destructive', re: /\b(drop\s+table|drop\s+database|truncate\s+table|delete\s+from)\b/i }
];

const SAFE_CONTROL_SEGMENTS = /^(if\s*\(\$lastexitcode|exit\s+\d+|write-output\b|echo\b|true$)/i;

function createDefaultState() {
  return {
    armed: false, // ALWAYS starts paused by default for safety
    presets: { readonly: true, build: true, test: true },
    customAllow: [],
    customBlock: [],
    stats: { allowed: 0, blocked: 0 },
    logs: []
  };
}

function loadState(storageKey) {
  const def = createDefaultState();
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return def;
    const p = JSON.parse(raw);
    if (!p || typeof p !== 'object') return def;
    return {
      armed: Boolean(p.armed),
      presets: Object.assign({}, def.presets, p.presets || {}),
      customAllow: Array.isArray(p.customAllow) ? p.customAllow.slice(0, 60) : [],
      customBlock: Array.isArray(p.customBlock) ? p.customBlock.slice(0, 60) : [],
      stats: {
        allowed: Number(p.stats && p.stats.allowed) || 0,
        blocked: Number(p.stats && p.stats.blocked) || 0
      },
      logs: Array.isArray(p.logs) ? p.logs.slice(0, 20) : []
    };
  } catch (_) {
    return def;
  }
}

function saveState(storageKey, state) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(state));
  } catch (_) {}
}

function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function normalizeCmd(raw) {
  return String(raw || '').replace(/\r\n/g, '\n').trim();
}

function buildActiveAllowList(state) {
  const list = [];
  if (state.presets.readonly) list.push(...PRESET_ALLOW_RULES.readonly);
  if (state.presets.build) list.push(...PRESET_ALLOW_RULES.build);
  if (state.presets.test) list.push(...PRESET_ALLOW_RULES.test);
  for (const c of state.customAllow || []) {
    const clean = String(c || '').trim().toLowerCase();
    if (clean) list.push(clean);
  }
  return list;
}

/**
 * Evaluate a command string against Deny-First immutable & custom blocklists,
 * then strictly verify ALL command segments against the enabled allowlist.
 */
function evaluateCommand(rawCmd, state) {
  const cmd = normalizeCmd(rawCmd);
  if (!cmd) return { verdict: 'manual', reason: 'empty' };

  // 1. Immutable danger blocklist (highest priority, never bypassable)
  for (const rule of IMMUTABLE_DANGER_RULES) {
    if (rule.re.test(cmd)) {
      return { verdict: 'blocked', reason: rule.label };
    }
  }

  // 2. User custom blocklist
  const lower = cmd.toLowerCase();
  for (const kw of state.customBlock || []) {
    const clean = String(kw || '').trim().toLowerCase();
    if (clean && lower.includes(clean)) {
      return { verdict: 'blocked', reason: 'custom: ' + kw };
    }
  }

  // 3. Whitelist check across every chained segment (no sneaky `git status; badcmd`)
  const allowList = buildActiveAllowList(state);
  if (allowList.length === 0) return { verdict: 'manual', reason: 'empty whitelist' };

  const segments = cmd
    .split(/\s*(?:;|&&|\|\|)\s*/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (segments.length === 0) return { verdict: 'manual', reason: 'empty' };

  let matchedRule = '';
  for (const seg of segments) {
    // Strip leading `& "C:\...\node.exe"` -> `node` for convenience on Windows PowerShell
    const normalizedSeg = seg
      .replace(/^&\s*["'][^"']*\\node(?:\.exe)?["']\s*/i, 'node ')
      .replace(/^&\s*["'][^"']*\\npm(?:\.cmd)?["']\s*/i, 'npm ')
      .replace(/^&\s*["'][^"']*\\python(?:\.exe)?["']\s*/i, 'python ')
      .trim()
      .toLowerCase();

    if (SAFE_CONTROL_SEGMENTS.test(normalizedSeg)) continue;

    const hit = allowList.find((prefix) => (
      normalizedSeg === prefix ||
      normalizedSeg.startsWith(prefix + ' ') ||
      normalizedSeg.startsWith(prefix + '\t')
    ));
    if (!hit) {
      return { verdict: 'manual', reason: 'not in whitelist' };
    }
    if (!matchedRule) matchedRule = hit;
  }

  return matchedRule
    ? { verdict: 'allowed', reason: matchedRule }
    : { verdict: 'manual', reason: 'not in whitelist' };
}

function isVisibleEl(el) {
  if (!el || typeof el.getBoundingClientRect !== 'function') return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
}

const APPROVE_BTN_RE = /^(Accept|Run|Run command|Allow|Allow once|Approve|确认|允许|运行|批准)$/i;
const COMPANION_REJECT_RE = /^(Reject|Deny|Decline|Cancel|Skip|拒绝|取消|跳过)$/i;

/**
 * Find genuine Antigravity tool-approval cards currently waiting for user action.
 */
function findPendingApprovalCards() {
  const results = [];
  const btns = document.querySelectorAll('button');
  for (let i = 0; i < btns.length; i++) {
    const btn = btns[i];
    if (btn.disabled || btn.getAttribute('data-mavity-guard-handled')) continue;
    if (btn.closest('[data-testid="user-message"], [data-testid="planner-response-text"], [data-testid="agent-input-box"], #mavity-guard-panel, #mavity-guard-alert, #mavity-bottom-dock')) continue;
    if (!isVisibleEl(btn)) continue;

    const label = (btn.textContent || '').trim();
    if (!APPROVE_BTN_RE.test(label)) continue;

    // Walk up up to 5 ancestors to confirm this is a real approval card with a companion Reject/Cancel button
    let card = btn.parentElement;
    let confirmedCard = null;
    for (let depth = 0; depth < 5 && card && card !== document.body; depth++) {
      const siblingBtns = card.querySelectorAll('button');
      let hasReject = false;
      for (let j = 0; j < siblingBtns.length; j++) {
        if (siblingBtns[j] === btn) continue;
        const sibTxt = (siblingBtns[j].textContent || '').trim();
        if (COMPANION_REJECT_RE.test(sibTxt)) {
          hasReject = true;
          break;
        }
      }
      if (hasReject) {
        confirmedCard = card;
        break;
      }
      card = card.parentElement;
    }

    if (!confirmedCard) continue;

    // Extract command text preferentially from <pre>/<code> inside the approval card
    const codeEl = confirmedCard.querySelector('pre, code');
    const cmdText = codeEl
      ? (codeEl.innerText || codeEl.textContent || '').trim()
      : (confirmedCard.innerText || confirmedCard.textContent || '').trim().slice(0, 300);

    results.push({ btn, card: confirmedCard, cmdText });
  }
  return results;
}

let instance = null;

function mount(ctx) {
  const cfg = Object.assign({}, DEFAULT_CONFIG, ctx.config || {});
  const t = ctx.createTranslator(MESSAGES);

  let state = loadState(cfg.storageKey);
  let panelOpen = false;
  let activeTab = 'rules'; // 'rules' | 'danger' | 'log'
  let simInput = '';
  let hasActiveAlert = false;
  let lastClickAt = 0;

  // --- Dock Pill ---
  const fab = document.createElement('button');
  fab.id = 'mavity-guard-fab';
  fab.type = 'button';
  fab.title = t('fabTooltip');

  function updateFab() {
    if (!fab.isConnected) return;
    fab.classList.remove('mavity-ag-armed', 'mavity-ag-alert');
    if (hasActiveAlert) {
      fab.classList.add('mavity-ag-alert');
      fab.innerHTML = '<span class="mavity-ag-dot"></span>' + ctx.icon('shield-alert', { size: 12 }) + '<span>' + t('fabAlert') + '</span>';
    } else if (state.armed) {
      fab.classList.add('mavity-ag-armed');
      fab.innerHTML = '<span class="mavity-ag-dot"></span>' + ctx.icon('shield-check', { size: 12 }) + '<span>' + t('fabArmed') + '</span>';
    } else {
      fab.innerHTML = '<span class="mavity-ag-dot"></span>' + ctx.icon('shield', { size: 12 }) + '<span>' + t('fabPaused') + '</span>';
    }
  }

  // --- Red-Light High-Risk Alert Banner ---
  const alertEl = document.createElement('div');
  alertEl.id = 'mavity-guard-alert';

  function showRedAlert(cmdText, reason) {
    hasActiveAlert = true;
    updateFab();
    alertEl.innerHTML =
      '<div class="mavity-ag-alert-head">' +
        ctx.icon('shield-alert', { size: 16 }) +
        '<span>' + escapeHtml(t('alertTitle')) + '</span>' +
      '</div>' +
      '<div>' + escapeHtml(t('alertSub', reason)) + '</div>' +
      '<div class="mavity-ag-alert-cmd">' + escapeHtml(cmdText.slice(0, 260)) + '</div>' +
      '<div class="mavity-ag-alert-foot">' +
        (state.armed ? '<button type="button" class="mavity-ag-btn" data-alert-action="pause">' + ctx.icon('pause', { size: 12 }) + '<span>' + t('alertPauseBtn') + '</span></button>' : '') +
        '<button type="button" class="mavity-ag-btn" data-alert-action="dismiss">' + escapeHtml(t('alertDismiss')) + '</button>' +
      '</div>';
    alertEl.classList.add('mavity-show');
  }

  function pushAuditLog(verdict, cmdText, reason) {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const time = pad(now.getHours()) + ':' + pad(now.getMinutes()) + ':' + pad(now.getSeconds());
    state.logs.unshift({
      time,
      verdict,
      cmd: cmdText.slice(0, 140),
      reason: reason || ''
    });
    if (state.logs.length > 20) state.logs = state.logs.slice(0, 20);
    saveState(cfg.storageKey, state);
  }

  function scanApprovals() {
    const cards = findPendingApprovalCards();
    if (cards.length === 0) return;

    const now = Date.now();
    for (const item of cards) {
      const res = evaluateCommand(item.cmdText, state);

      if (res.verdict === 'blocked') {
        item.btn.setAttribute('data-mavity-guard-handled', 'blocked');
        state.stats.blocked += 1;
        pushAuditLog('blocked', item.cmdText, res.reason);
        showRedAlert(item.cmdText, res.reason);
        if (panelOpen) renderPanel();
        continue;
      }

      if (!state.armed) continue;

      if (res.verdict === 'allowed') {
        if (now - lastClickAt < 1200) continue;
        lastClickAt = now;
        item.btn.setAttribute('data-mavity-guard-handled', 'allowed');
        state.stats.allowed += 1;
        pushAuditLog('allowed', item.cmdText, res.reason);
        try {
          item.btn.click();
        } catch (_) {}
        if (panelOpen) renderPanel();
      } else {
        item.btn.setAttribute('data-mavity-guard-handled', 'manual');
        pushAuditLog('manual', item.cmdText, res.reason);
        if (panelOpen) renderPanel();
      }
    }
  }

  // --- Main Panel ---
  const panel = document.createElement('div');
  panel.id = 'mavity-guard-panel';
  panel.setAttribute('role', 'dialog');

  function renderSimVerdict() {
    if (!simInput.trim()) return '';
    const res = evaluateCommand(simInput, state);
    if (res.verdict === 'allowed') {
      return '<div class="mavity-ag-verdict mavity-allowed">' + escapeHtml(t('verdictAllowed')) + ' (' + escapeHtml(res.reason) + ')</div>';
    }
    if (res.verdict === 'blocked') {
      return '<div class="mavity-ag-verdict mavity-blocked">' + escapeHtml(t('verdictBlocked', res.reason)) + '</div>';
    }
    return '<div class="mavity-ag-verdict mavity-manual">' + escapeHtml(t('verdictManual')) + '</div>';
  }

  function renderPanel() {
    let bodyHtml = '';
    if (activeTab === 'rules') {
      const presets = [
        { key: 'readonly', name: t('presetReadonly'), desc: t('presetReadonlyDesc') },
        { key: 'build', name: t('presetBuild'), desc: t('presetBuildDesc') },
        { key: 'test', name: t('presetTest'), desc: t('presetTestDesc') }
      ];
      bodyHtml =
        '<div class="mavity-ag-sec-label">' + t('presetsTitle') + '</div>' +
        presets.map((p) =>
          '<div class="mavity-ag-preset">' +
            '<div><div class="mavity-ag-preset-name">' + escapeHtml(p.name) + '</div><div class="mavity-ag-preset-desc">' + escapeHtml(p.desc) + '</div></div>' +
            '<button type="button" class="mavity-ag-switch' + (state.presets[p.key] ? ' mavity-on' : '') + '" data-ag-preset="' + p.key + '"></button>' +
          '</div>'
        ).join('') +
        '<div class="mavity-ag-sec-label">' + t('customAllowTitle') + '</div>' +
        '<div class="mavity-ag-add-row">' +
          '<input type="text" class="mavity-ag-input" id="mavity-ag-allow-in" placeholder="' + escapeHtml(t('customAllowPlaceholder')) + '" />' +
          '<button type="button" class="mavity-ag-btn" data-ag-action="add-allow">' + ctx.icon('plus', { size: 12 }) + '<span>' + t('addBtn') + '</span></button>' +
        '</div>' +
        (state.customAllow.length > 0
          ? '<div class="mavity-ag-chips">' + state.customAllow.map((r, i) =>
              '<span class="mavity-ag-chip"><span>' + escapeHtml(r) + '</span><button type="button" class="mavity-ag-chip-del" data-ag-del-allow="' + i + '">' + ctx.icon('close', { size: 11 }) + '</button></span>'
            ).join('') + '</div>'
          : '') +
        '<div class="mavity-ag-sim">' +
          '<div class="mavity-ag-sec-label">' + t('testTitle') + '</div>' +
          '<input type="text" class="mavity-ag-input" id="mavity-ag-sim-in" value="' + escapeHtml(simInput) + '" placeholder="' + escapeHtml(t('testPlaceholder')) + '" />' +
          '<div id="mavity-ag-sim-out">' + renderSimVerdict() + '</div>' +
        '</div>';
    } else if (activeTab === 'danger') {
      bodyHtml =
        '<div class="mavity-ag-immutable">' +
          '<div style="font-weight:600;margin-bottom:4px;color:#dc2626">' + escapeHtml(t('immutableTitle')) + '</div>' +
          '<div>' + escapeHtml(t('immutableDesc')) + '</div>' +
        '</div>' +
        '<div class="mavity-ag-sec-label">' + t('customBlockTitle') + '</div>' +
        '<div class="mavity-ag-add-row">' +
          '<input type="text" class="mavity-ag-input" id="mavity-ag-block-in" placeholder="' + escapeHtml(t('customBlockPlaceholder')) + '" />' +
          '<button type="button" class="mavity-ag-btn" data-ag-action="add-block">' + ctx.icon('plus', { size: 12 }) + '<span>' + t('addBtn') + '</span></button>' +
        '</div>' +
        (state.customBlock.length > 0
          ? '<div class="mavity-ag-chips">' + state.customBlock.map((r, i) =>
              '<span class="mavity-ag-chip mavity-danger"><span>' + escapeHtml(r) + '</span><button type="button" class="mavity-ag-chip-del" data-ag-del-block="' + i + '">' + ctx.icon('close', { size: 11 }) + '</button></span>'
            ).join('') + '</div>'
          : '');
    } else {
      bodyHtml =
        '<div style="display:flex;align-items:center;justify-content:space-between">' +
          '<span class="mavity-ag-sec-label">' + t('tabLog') + ' (' + state.logs.length + ')</span>' +
          (state.logs.length > 0 ? '<button type="button" class="mavity-ag-btn" data-ag-action="clear-logs">' + t('logClear') + '</button>' : '') +
        '</div>' +
        (state.logs.length > 0
          ? '<div class="mavity-ag-log-list">' + state.logs.map((lg) => {
              const badgeText = lg.verdict === 'allowed' ? t('badgeAllowed') : lg.verdict === 'blocked' ? t('badgeBlocked') : t('badgeManual');
              return (
                '<div class="mavity-ag-log-item">' +
                  '<div class="mavity-ag-log-top">' +
                    '<span class="mavity-ag-badge mavity-' + lg.verdict + '">' + escapeHtml(badgeText) + (lg.reason ? ' · ' + escapeHtml(lg.reason) : '') + '</span>' +
                    '<span>' + escapeHtml(lg.time) + '</span>' +
                  '</div>' +
                  '<div class="mavity-ag-log-cmd">' + escapeHtml(lg.cmd) + '</div>' +
                '</div>'
              );
            }).join('') + '</div>'
          : '<div class="mavity-ag-preset-desc" style="padding:12px 0;text-align:center">' + escapeHtml(t('logEmpty')) + '</div>');
    }

    panel.innerHTML =
      '<div class="mavity-ag-header">' +
        '<div class="mavity-ag-title">' + ctx.icon('shield-check', { size: 15 }) + '<span>' + t('title') + '</span></div>' +
        '<button type="button" class="mavity-ag-close" data-ag-action="close" aria-label="Close">' + ctx.icon('close', { size: 14 }) + '</button>' +
      '</div>' +
      '<div class="mavity-ag-hero' + (state.armed ? ' mavity-armed' : '') + '">' +
        '<div>' +
          '<div class="mavity-ag-hero-status">' + (state.armed ? t('modeArmed') : t('modePaused')) + '</div>' +
          '<div class="mavity-ag-hero-sub">' + t('statsSummary', state.stats.allowed, state.stats.blocked) + '</div>' +
        '</div>' +
        '<button type="button" class="mavity-ag-arm-btn' + (state.armed ? ' mavity-is-armed' : '') + '" data-ag-action="toggle-arm">' +
          ctx.icon(state.armed ? 'pause' : 'play', { size: 12 }) +
          '<span>' + (state.armed ? t('btnPause') : t('btnResume')) + '</span>' +
        '</button>' +
      '</div>' +
      '<div class="mavity-ag-tabs">' +
        '<button type="button" class="mavity-ag-tab' + (activeTab === 'rules' ? ' mavity-active' : '') + '" data-ag-tab="rules">' + t('tabRules') + '</button>' +
        '<button type="button" class="mavity-ag-tab' + (activeTab === 'danger' ? ' mavity-active' : '') + '" data-ag-tab="danger">' + t('tabDanger') + '</button>' +
        '<button type="button" class="mavity-ag-tab' + (activeTab === 'log' ? ' mavity-active' : '') + '" data-ag-tab="log">' + t('tabLog') + '</button>' +
      '</div>' +
      bodyHtml;
  }

  function openPanel() {
    if (window.__MAVITY__ && typeof window.__MAVITY__.closeOtherPanels === 'function') {
      window.__MAVITY__.closeOtherPanels('__MAVITY_GUARD__');
    }
    hasActiveAlert = false;
    updateFab();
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

  const onAlertClick = (ev) => {
    ev.stopPropagation();
    const btn = ev.target && ev.target.closest ? ev.target.closest('[data-alert-action]') : null;
    if (!btn) return;
    const act = btn.getAttribute('data-alert-action');
    if (act === 'pause') {
      state.armed = false;
      saveState(cfg.storageKey, state);
    }
    hasActiveAlert = false;
    alertEl.classList.remove('mavity-show');
    updateFab();
    if (panelOpen) renderPanel();
  };

  const onPanelClick = (ev) => {
    ev.stopPropagation();
    const target = ev.target;
    if (!target || !target.closest) return;

    const tabBtn = target.closest('[data-ag-tab]');
    if (tabBtn) {
      activeTab = tabBtn.getAttribute('data-ag-tab');
      renderPanel();
      return;
    }

    const presetBtn = target.closest('[data-ag-preset]');
    if (presetBtn) {
      const k = presetBtn.getAttribute('data-ag-preset');
      state.presets[k] = !state.presets[k];
      saveState(cfg.storageKey, state);
      renderPanel();
      return;
    }

    const delAllow = target.closest('[data-ag-del-allow]');
    if (delAllow) {
      state.customAllow.splice(Number(delAllow.getAttribute('data-ag-del-allow')), 1);
      saveState(cfg.storageKey, state);
      renderPanel();
      return;
    }

    const delBlock = target.closest('[data-ag-del-block]');
    if (delBlock) {
      state.customBlock.splice(Number(delBlock.getAttribute('data-ag-del-block')), 1);
      saveState(cfg.storageKey, state);
      renderPanel();
      return;
    }

    const actBtn = target.closest('[data-ag-action]');
    if (!actBtn) return;
    const act = actBtn.getAttribute('data-ag-action');

    if (act === 'close') {
      closePanel();
    } else if (act === 'toggle-arm') {
      state.armed = !state.armed;
      saveState(cfg.storageKey, state);
      updateFab();
      renderPanel();
    } else if (act === 'add-allow') {
      const inp = panel.querySelector('#mavity-ag-allow-in');
      const val = inp ? inp.value.trim() : '';
      if (val && !state.customAllow.includes(val)) {
        state.customAllow.push(val);
        saveState(cfg.storageKey, state);
        renderPanel();
      }
    } else if (act === 'add-block') {
      const inp = panel.querySelector('#mavity-ag-block-in');
      const val = inp ? inp.value.trim() : '';
      if (val && !state.customBlock.includes(val)) {
        state.customBlock.push(val);
        saveState(cfg.storageKey, state);
        renderPanel();
      }
    } else if (act === 'clear-logs') {
      state.logs = [];
      saveState(cfg.storageKey, state);
      renderPanel();
    }
  };

  const onPanelInput = (ev) => {
    if (ev.target && ev.target.id === 'mavity-ag-sim-in') {
      simInput = ev.target.value;
      const out = panel.querySelector('#mavity-ag-sim-out');
      if (out) out.innerHTML = renderSimVerdict();
    }
  };

  const onDocClick = (ev) => {
    if (!panelOpen) return;
    if (panel.contains(ev.target) || fab.contains(ev.target)) return;
    closePanel();
  };

  fab.addEventListener('click', onFabClick);
  alertEl.addEventListener('click', onAlertClick);
  panel.addEventListener('click', onPanelClick);
  panel.addEventListener('input', onPanelInput);
  document.addEventListener('click', onDocClick);

  document.body.appendChild(panel);
  document.body.appendChild(alertEl);
  if (cfg.showFloatingButton !== false) {
    const dock = typeof ctx.getDock === 'function' ? ctx.getDock() : document.body;
    dock.appendChild(fab);
    updateFab();
  }

  const pollTimer = setInterval(scanApprovals, Math.max(600, cfg.pollIntervalMs || 900));

  window.__MAVITY_GUARD__ = {
    open: openPanel,
    close: closePanel,
    toggle: togglePanel,
    pause: () => { state.armed = false; saveState(cfg.storageKey, state); updateFab(); if (panelOpen) renderPanel(); },
    evaluate: (cmd) => evaluateCommand(cmd, state)
  };

  instance = {
    unmount() {
      clearInterval(pollTimer);
      fab.removeEventListener('click', onFabClick);
      alertEl.removeEventListener('click', onAlertClick);
      panel.removeEventListener('click', onPanelClick);
      panel.removeEventListener('input', onPanelInput);
      document.removeEventListener('click', onDocClick);
      fab.remove();
      panel.remove();
      alertEl.remove();
      delete window.__MAVITY_GUARD__;
    }
  };

  ctx.log('Auto-Accept Guardrails mounted (armed=' + state.armed + ')');
}

function unmount() {
  if (instance) {
    instance.unmount();
    instance = null;
  }
}

module.exports = { mount, unmount, evaluateCommand };
