/**
 * Mavity — A modular enhancement toolkit for Antigravity
 * Copyright (c) 2026 凯风 / kaifeng (Skye-K). All Rights Reserved.
 * Licensed under Mavity Personal Non-Commercial License. See LICENSE file.
 */

'use strict';

const { MESSAGES } = require('./i18n.js');

const DEFAULT_CONFIG = {
  bridgeUrl: 'http://127.0.0.1:37821',
  showFloatingButton: true,
  contextWindowTokens: 1000000,
  largeInputChars: 1800,
  largeInputLines: 50,
  pollIntervalMs: 2500
};

function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function estimateTokens(text) {
  if (!text) return 0;
  const cjk = (text.match(/[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/g) || []).length;
  const other = Math.max(0, text.length - cjk);
  return Math.round(cjk * 1.5 + other / 3.8);
}

function formatK(n) {
  if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M';
  if (n >= 1000) return (n / 1000).toFixed(1) + 'k';
  return String(n);
}

function getActiveConvIdFromUrl() {
  const m = (location.pathname || '').match(/\/c\/([a-f0-9-]+)/i);
  return m ? m[1] : '';
}

function getActiveConvTitle() {
  const raw = String(document.title || 'Conversation').trim();
  const parts = raw.split(' - ');
  if (parts.length >= 2 && parts[parts.length - 1].toLowerCase() === 'antigravity') {
    return parts.slice(0, -1).join(' - ').trim() || 'Conversation';
  }
  return raw;
}

function getComposerEditable() {
  const box = document.querySelector('[data-testid="agent-input-box"]');
  if (!box) return { box: null, editable: null };
  const editable = box.querySelector('[contenteditable="true"], textarea');
  return { box, editable };
}

function getComposerText(editable) {
  if (!editable) return '';
  if (editable.tagName.toLowerCase() === 'textarea') return editable.value || '';
  return editable.innerText || editable.textContent || '';
}

function setComposerText(text, append) {
  const { editable } = getComposerEditable();
  if (!editable) return false;
  editable.focus();

  if (editable.tagName.toLowerCase() === 'textarea') {
    editable.value = append
      ? (editable.value ? editable.value.replace(/\s+$/, '') + '\n\n' + text : text)
      : text;
    editable.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  }

  const sel = window.getSelection();
  const range = document.createRange();
  range.selectNodeContents(editable);
  if (append) {
    range.collapse(false);
    sel.removeAllRanges();
    sel.addRange(range);
    const existing = getComposerText(editable).trim();
    document.execCommand('insertText', false, (existing ? '\n\n' : '') + text);
  } else {
    sel.removeAllRanges();
    sel.addRange(range);
    document.execCommand('insertText', false, text);
  }
  return true;
}

/**
 * Analyze active conversation DOM for A2 Context Health metrics.
 */
function analyzeConversationHealth(windowTokens) {
  const userNodes = Array.from(document.querySelectorAll('[data-testid="user-message"]'));
  const aiNodes = Array.from(document.querySelectorAll('[data-testid="planner-response-text"]'));
  const turns = userNodes.length + aiNodes.length;

  let totalChars = 0;
  let totalTokens = 0;
  let codeChars = 0;

  const scanNode = (el) => {
    const txt = (el.textContent || '');
    totalChars += txt.length;
    totalTokens += estimateTokens(txt);
    const pres = el.querySelectorAll('pre');
    for (let i = 0; i < pres.length; i++) {
      codeChars += (pres[i].textContent || '').length;
    }
  };

  for (let i = 0; i < userNodes.length; i++) scanNode(userNodes[i]);
  for (let i = 0; i < aiNodes.length; i++) scanNode(aiNodes[i]);

  // Prefer Antigravity's official [data-testid="context-usage-indicator"] percentage when available
  let nativePct = null;
  const nativeEl = document.querySelector('[data-testid="context-usage-indicator"]');
  if (nativeEl) {
    const aria = nativeEl.getAttribute('aria-label') || nativeEl.getAttribute('title') || nativeEl.textContent || '';
    const m = aria.match(/(\d{1,3})\s*%/);
    if (m) nativePct = Math.max(0, Math.min(100, Number(m[1])));
  }

  // Add realistic overhead for system prompt + tool call metadata (~1.35x + 6k baseline when active)
  const fillPct = nativePct !== null
    ? nativePct
    : Math.min(100, Math.round(((turns > 0 ? Math.round(totalTokens * 1.35 + turns * 320 + 6000) : 0) / Math.max(10000, windowTokens)) * 100));
  const effectiveTokens = nativePct !== null
    ? Math.round((Math.max(10000, windowTokens) * nativePct) / 100)
    : (turns > 0 ? Math.round(totalTokens * 1.35 + turns * 320 + 6000) : 0);
  const noisePct = totalChars > 0 ? Math.min(100, Math.round((codeChars / totalChars) * 100)) : 0;

  let status = 'fresh';
  if (fillPct >= 75 || turns >= 44 || (fillPct >= 55 && noisePct >= 60)) {
    status = 'polluted';
  } else if (fillPct >= 45 || turns >= 24 || noisePct >= 55) {
    status = 'warm';
  }

  return {
    turns,
    userTurns: userNodes.length,
    aiTurns: aiNodes.length,
    effectiveTokens,
    fillPct,
    noisePct,
    status
  };
}

/**
 * Extract structured Smart Handoff Prompt (A3) from current conversation DOM.
 */
function buildHandoffPrompt(isZh) {
  const nodes = Array.from(
    document.querySelectorAll('[data-testid="user-message"], [data-testid="planner-response-text"]')
  );
  if (nodes.length === 0) return '';

  const userMsgs = [];
  const aiMsgs = [];
  const fileSet = new Set();
  const constraintLines = [];
  const fileRegex = /\b(?:[a-zA-Z0-9_.-]+\/)+[a-zA-Z0-9_.-]+\.(?:js|ts|tsx|jsx|json|css|scss|html|md|py|ps1|yml|yaml|sh|go|rs|java|sql)\b/g;

  for (let i = 0; i < nodes.length; i++) {
    const el = nodes[i];
    const isUser = el.getAttribute('data-testid') === 'user-message';
    const contentEl = isUser ? (el.querySelector('[data-testid="user-message-content"]') || el) : el;
    const text = (contentEl.innerText || contentEl.textContent || '').trim();
    if (!text) continue;

    if (isUser) {
      userMsgs.push(text);
      // Capture explicit user constraints / do-not-break rules
      const lines = text.split('\n');
      for (const ln of lines) {
        const clean = ln.trim();
        if (clean.length >= 6 && clean.length <= 140 && /(不要|禁止|必须|不能|保留|千万别|never|don't|do not|must|keep|only)/i.test(clean)) {
          constraintLines.push(clean);
        }
      }
    } else {
      aiMsgs.push(text);
    }

    // Collect file paths from text & code/links
    const matches = text.match(fileRegex);
    if (matches) {
      for (const m of matches) {
        if (fileSet.size < 20) fileSet.add(m);
      }
    }
    const links = el.querySelectorAll('a[href^="file://"]');
    for (let j = 0; j < links.length; j++) {
      const label = (links[j].textContent || '').trim();
      if (label && label.length < 80 && fileSet.size < 20) fileSet.add(label);
    }
  }

  const title = getActiveConvTitle();
  const firstGoal = (userMsgs[0] || '').split('\n')[0].slice(0, 180);
  const latestAsk = (userMsgs[userMsgs.length - 1] || '').slice(0, 260);
  const lastAi = (aiMsgs[aiMsgs.length - 1] || '');
  const completedBullets = lastAi
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => /^([-*•]|\d+\.)\s+/.test(l) && l.length > 6)
    .slice(0, 6);

  const files = Array.from(fileSet).slice(0, 12);
  const constraints = Array.from(new Set(constraintLines)).slice(-5);

  if (isZh) {
    const sections = [
      '## 会话交接摘要（由 Mavity 自动生成）',
      '',
      '### 1. 任务背景与核心目标',
      '- 会话主题：' + title,
      '- 初始目标：' + (firstGoal || '继续推进当前项目任务'),
      '',
      '### 2. 涉及的关键文件',
      files.length > 0 ? files.map((f) => '- `' + f + '`').join('\n') : '- （请结合当前工作区查看）',
      '',
      '### 3. 已完成的进展',
      completedBullets.length > 0
        ? completedBullets.join('\n')
        : '- ' + (lastAi.slice(0, 220).replace(/\n+/g, ' ') || '前期分析与修改已完成'),
      '',
      '### 4. 重要约束与不要改动的部分',
      constraints.length > 0
        ? constraints.map((c) => '- ' + c).join('\n')
        : '- 保持现有架构与风格一致，避免破坏已验证通过的功能',
      '',
      '### 5. 接下来的任务（Next Step）',
      '- ' + (latestAsk ? latestAsk.replace(/\n+/g, '\n  ') : '请在此补充下一步具体需求')
    ];
    return sections.join('\n');
  }

  const sections = [
    '## Session Handoff Summary (Generated by Mavity)',
    '',
    '### 1. Goal & Context',
    '- Topic: ' + title,
    '- Initial Goal: ' + (firstGoal || 'Continue active workspace task'),
    '',
    '### 2. Key Files Touched',
    files.length > 0 ? files.map((f) => '- `' + f + '`').join('\n') : '- (Inspect active workspace)',
    '',
    '### 3. Completed Work',
    completedBullets.length > 0
      ? completedBullets.join('\n')
      : '- ' + (lastAi.slice(0, 220).replace(/\n+/g, ' ') || 'Initial analysis and changes completed'),
    '',
    '### 4. Constraints / Do Not Break',
    constraints.length > 0
      ? constraints.map((c) => '- ' + c).join('\n')
      : '- Preserve existing architecture, style, and verified behaviors',
    '',
    '### 5. Next Step',
    '- ' + (latestAsk ? latestAsk.replace(/\n+/g, '\n  ') : 'Describe the next task here')
  ];
  return sections.join('\n');
}

function triggerNewChatAndFill(handoffText) {
  // Find Antigravity's "+ New Conversation" button
  const btns = document.querySelectorAll('button, a');
  let newChatBtn = null;
  for (let i = 0; i < btns.length; i++) {
    const b = btns[i];
    const txt = (b.textContent || '').trim();
    const aria = (b.getAttribute('aria-label') || '').trim();
    if (/^(New Conversation|New Chat|新建对话|新对话)$/i.test(txt) || /^(New Conversation|New Chat|新建对话)$/i.test(aria)) {
      newChatBtn = b;
      break;
    }
  }
  if (!newChatBtn) {
    return Promise.resolve(setComposerText(handoffText, false));
  }

  const oldPath = location.pathname;
  newChatBtn.click();

  return new Promise((resolve) => {
    const deadline = Date.now() + 3000;
    const waitReady = () => {
      const { editable } = getComposerEditable();
      if (editable && (location.pathname !== oldPath || Date.now() > deadline - 1600)) {
        setTimeout(() => {
          resolve(setComposerText(handoffText, false));
        }, 260);
        return;
      }
      if (Date.now() > deadline) {
        resolve(setComposerText(handoffText, false));
        return;
      }
      setTimeout(waitReady, 120);
    };
    setTimeout(waitReady, 220);
  });
}

let instance = null;

function mount(ctx) {
  const cfg = Object.assign({}, DEFAULT_CONFIG, ctx.config || {});
  const t = ctx.createTranslator(MESSAGES);

  let panelOpen = false;
  let activeTab = 'health'; // 'health' | 'handoff' | 'saver'
  let health = analyzeConversationHealth(cfg.contextWindowTokens);
  let handoffDraft = '';
  let dismissedInputLen = -1;
  let inputCheckTimer = null;
  let reduxStore = null;
  let unsubscribeRedux = null;
  let lastConvSig = '';
  let transcriptHealth = null;
  let liveWindowTokens = cfg.contextWindowTokens;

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

  function readActiveConvFromMemory() {
    const store = findReduxStore();
    if (!store) return { cid: getActiveConvIdFromUrl(), stepCount: 0 };
    try {
      const st = store.getState();
      const cs = st && st.conversation && st.conversation.convoState;
      const cid = (cs && cs.cascadeId) || getActiveConvIdFromUrl();
      const sum = cid && st.trajectorySummaries && st.trajectorySummaries.summaries && st.trajectorySummaries.summaries[cid];
      const stepCount = sum && typeof sum.stepCount === 'number' ? sum.stepCount : 0;
      return { cid, stepCount };
    } catch (_) {
      return { cid: getActiveConvIdFromUrl(), stepCount: 0 };
    }
  }

  function computeHealthFromSources() {
    const domH = analyzeConversationHealth(liveWindowTokens);
    const { cid, stepCount } = readActiveConvFromMemory();
    if (transcriptHealth && transcriptHealth.convId === cid && transcriptHealth.source === 'transcript') {
      const win = transcriptHealth.windowTokens || liveWindowTokens;
      liveWindowTokens = win;
      const effectiveTokens = transcriptHealth.contextTokens || domH.effectiveTokens;
      const fillPct = transcriptHealth.contextTokens > 0
        ? Math.min(100, Math.round((effectiveTokens / Math.max(10000, win)) * 100))
        : domH.fillPct;
      const turns = Math.max(transcriptHealth.userTurns || 0, domH.userTurns || 0);
      const noisePct = transcriptHealth.noisePct;
      const steps = Math.max(stepCount, transcriptHealth.totalSteps || 0);

      let status = 'fresh';
      if (fillPct >= 75 || turns >= 44 || steps >= 600 || (fillPct >= 55 && noisePct >= 60)) {
        status = 'polluted';
      } else if (fillPct >= 40 || turns >= 20 || steps >= 250 || noisePct >= 55) {
        status = 'warm';
      }

      return {
        turns,
        steps,
        effectiveTokens,
        windowTokens: win,
        fillPct,
        noisePct,
        status,
        liveSynced: true
      };
    }

    return Object.assign({}, domH, { windowTokens: liveWindowTokens, steps: stepCount, liveSynced: false });
  }

  function syncActiveContext(force) {
    ensureStoreSubscription();
    const { cid, stepCount } = readActiveConvFromMemory();
    const sig = cid + ':' + stepCount;
    if (!force && sig === lastConvSig && transcriptHealth && transcriptHealth.convId === cid) {
      return;
    }
    if (cid !== (transcriptHealth && transcriptHealth.convId)) {
      // Immediately clear stale handoff & health when switching conversations!
      transcriptHealth = null;
      handoffDraft = '';
      health = computeHealthFromSources();
      updateFab();
      if (panelOpen && activeTab === 'health') renderPanel();
    }
    lastConvSig = sig;
    if (!cid) return;

    fetch(cfg.bridgeUrl + '/api/chat/context?convId=' + encodeURIComponent(cid), { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const cur = readActiveConvFromMemory();
        if (cur.cid !== cid) return;
        if (data && data.ok && data.source === 'transcript') {
          transcriptHealth = data;
          health = computeHealthFromSources();
          updateFab();
          if (panelOpen && activeTab === 'health') renderPanel();
        }
      })
      .catch(() => {});
  }

  function ensureStoreSubscription() {
    if (unsubscribeRedux) return;
    const store = findReduxStore();
    if (store && typeof store.subscribe === 'function') {
      unsubscribeRedux = store.subscribe(() => {
        const { cid, stepCount } = readActiveConvFromMemory();
        if ((cid + ':' + stepCount) !== lastConvSig) {
          syncActiveContext(false);
        }
      });
    }
  }

  // --- Bottom Dock Capsule (A2) ---
  const fab = document.createElement('button');
  fab.id = 'mavity-ctx-fab';
  fab.type = 'button';
  fab.title = t('fabTooltip');

  function updateFab() {
    if (!fab.isConnected) return;
    fab.classList.remove('mavity-cg-warm', 'mavity-cg-polluted');
    if (health.status === 'polluted') fab.classList.add('mavity-cg-polluted');
    else if (health.status === 'warm') fab.classList.add('mavity-cg-warm');

    const label = health.status === 'polluted'
      ? 'Polluted'
      : (health.status === 'warm' ? 'Warm' : 'Fresh');
    fab.innerHTML =
      '<span class="mavity-cg-dot"></span>' +
      ctx.icon('shield', { size: 12 }) +
      '<span>' + label + ' · ' + health.fillPct + '%</span>';
  }

  // --- Floating Panel (A2 + A3 + A4) ---
  const panel = document.createElement('div');
  panel.id = 'mavity-context-panel';
  panel.setAttribute('role', 'dialog');

  function renderPanel() {
    const hadBackBtn = Boolean(panel.querySelector('.mavity-back-to-cc'));
    const statusLabel = health.status === 'polluted'
      ? t('statusPolluted')
      : (health.status === 'warm' ? t('statusWarm') : t('statusFresh'));
    const adviceText = health.status === 'polluted'
      ? t('advicePolluted')
      : (health.status === 'warm' ? t('adviceWarm') : t('adviceFresh'));
    const winLimit = health.windowTokens || liveWindowTokens;

    let bodyHtml = '';
    if (activeTab === 'health') {
      bodyHtml =
        '<div class="mavity-cg-badge-row">' +
          '<span class="mavity-cg-status-pill mavity-' + health.status + '">' + statusLabel + '</span>' +
          '<span style="font-size:11px;color:var(--muted-foreground)">' + formatK(health.effectiveTokens) + ' / ' + formatK(winLimit) + '</span>' +
        '</div>' +
        '<div class="mavity-cg-bar"><div class="mavity-cg-bar-fill mavity-' + health.status + '" style="width:' + health.fillPct + '%"></div></div>' +
        '<div class="mavity-cg-grid">' +
          '<div class="mavity-cg-metric"><div class="mavity-cg-metric-label">' + t('metricTokens') + '</div><div class="mavity-cg-metric-val">~' + formatK(health.effectiveTokens) + '</div></div>' +
          '<div class="mavity-cg-metric"><div class="mavity-cg-metric-label">' + t('metricTurns') + '</div><div class="mavity-cg-metric-val">' + health.turns + '</div></div>' +
          '<div class="mavity-cg-metric"><div class="mavity-cg-metric-label">' + t('metricNoise') + '</div><div class="mavity-cg-metric-val">' + health.noisePct + '%</div></div>' +
        '</div>' +
        '<div class="mavity-cg-advice">' + escapeHtml(adviceText) + '</div>' +
        '<div class="mavity-cg-actions">' +
          '<button type="button" class="mavity-cg-btn" data-cg-action="insert-compact">' + ctx.icon('scissors', { size: 13 }) + '<span>' + t('insertCompact') + '</span></button>' +
          '<button type="button" class="mavity-cg-btn mavity-primary" data-cg-action="go-handoff">' + ctx.icon('sparkles', { size: 13 }) + '<span>' + t('openHandoff') + '</span></button>' +
        '</div>';
    } else if (activeTab === 'handoff') {
      if (!handoffDraft) {
        handoffDraft = buildHandoffPrompt(ctx.locale === 'zh');
      }
      bodyHtml =
        '<div class="mavity-cg-desc">' + escapeHtml(t('handoffDesc')) + '</div>' +
        (handoffDraft
          ? '<textarea class="mavity-cg-textarea" id="mavity-cg-handoff-ta">' + escapeHtml(handoffDraft) + '</textarea>' +
            '<div class="mavity-cg-actions">' +
              '<button type="button" class="mavity-cg-btn" data-cg-action="refresh-handoff">' + ctx.icon('refresh', { size: 12 }) + '<span>' + t('handoffRefresh') + '</span></button>' +
              '<button type="button" class="mavity-cg-btn" data-cg-action="copy-handoff">' + ctx.icon('copy', { size: 12 }) + '<span>' + t('handoffCopy') + '</span></button>' +
              '<button type="button" class="mavity-cg-btn mavity-primary" data-cg-action="new-chat-handoff">' + ctx.icon('plus', { size: 12 }) + '<span>' + t('handoffNewChat') + '</span></button>' +
            '</div>'
          : '<div class="mavity-cg-advice">' + escapeHtml(t('handoffEmpty')) + '</div>');
    } else {
      const templates = [
        { id: 'skeleton', name: t('tplSkeletonName'), text: t('tplSkeletonText') },
        { id: 'range', name: t('tplRangeName'), text: t('tplRangeText') },
        { id: 'ignore', name: t('tplIgnoreName'), text: t('tplIgnoreText') },
        { id: 'concise', name: t('tplConciseName'), text: t('tplConciseText') }
      ];
      bodyHtml =
        '<div class="mavity-cg-desc">' + escapeHtml(t('saverDesc')) + '</div>' +
        '<div class="mavity-cg-tpl-list">' +
          templates.map((tpl) =>
            '<button type="button" class="mavity-cg-tpl-item" data-cg-tpl="' + escapeHtml(tpl.text) + '">' +
              '<div class="mavity-cg-tpl-head"><span>' + escapeHtml(tpl.name) + '</span>' + ctx.icon('plus', { size: 12 }) + '</div>' +
              '<div class="mavity-cg-tpl-body">' + escapeHtml(tpl.text) + '</div>' +
            '</button>'
          ).join('') +
        '</div>';
    }

    panel.innerHTML =
      '<div class="mavity-cg-header">' +
        '<div class="mavity-cg-title">' + ctx.icon('shield', { size: 15 }) + '<span>' + t('title') + '</span></div>' +
        '<button type="button" class="mavity-cg-close" data-cg-action="close" aria-label="Close">' + ctx.icon('close', { size: 14 }) + '</button>' +
      '</div>' +
      '<div class="mavity-cg-tabs">' +
        '<button type="button" class="mavity-cg-tab' + (activeTab === 'health' ? ' mavity-active' : '') + '" data-cg-tab="health">' + t('tabHealth') + '</button>' +
        '<button type="button" class="mavity-cg-tab' + (activeTab === 'handoff' ? ' mavity-active' : '') + '" data-cg-tab="handoff">' + t('tabHandoff') + '</button>' +
        '<button type="button" class="mavity-cg-tab' + (activeTab === 'saver' ? ' mavity-active' : '') + '" data-cg-tab="saver">' + t('tabSaver') + '</button>' +
      '</div>' +
      bodyHtml;

    if (hadBackBtn && window.__MAVITY__ && typeof window.__MAVITY__.attachBackToControlCenter === 'function') {
      window.__MAVITY__.attachBackToControlCenter('context');
    }
  }

  // --- A4: Floating Token Saver Warning Bar ---
  const saverBar = document.createElement('div');
  saverBar.id = 'mavity-saver-bar';

  function positionSaverBar(box) {
    if (!box) return;
    const rect = box.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      saverBar.classList.remove('mavity-show');
      return;
    }
    saverBar.style.left = Math.max(12, Math.round(rect.left)) + 'px';
    saverBar.style.width = Math.min(680, Math.round(rect.width)) + 'px';
    saverBar.style.bottom = Math.max(56, Math.round(window.innerHeight - rect.top + 8)) + 'px';
  }

  function inspectComposerVolume() {
    const { box, editable } = getComposerEditable();
    if (!box || !editable) {
      saverBar.classList.remove('mavity-show');
      return;
    }
    const text = getComposerText(editable);
    const chars = text.length;
    if (chars < 200) {
      dismissedInputLen = -1;
      saverBar.classList.remove('mavity-show');
      return;
    }
    if (dismissedInputLen > 0 && Math.abs(chars - dismissedInputLen) < 250) {
      return;
    }

    const lines = text.split('\n');
    const lineCount = lines.length;
    const textMentions = (text.match(/@[^\s@]+/g) || []).length;
    const domMentionChips = box.querySelectorAll('[data-lexical-mention], [data-testid*="mention"], [class*="mention-chip"], [class*="context-chip"]').length;
    const mentions = Math.max(textMentions, domMentionChips);
    const hasLongLine = lines.some((l) => l.length > 500);
    const hasStackNoise = /(at\s+\S+\s+\([^)]+:\d+:\d+\)|Traceback \(most recent call last\)|node_modules[\\/])/i.test(text);

    const isLarge = chars >= cfg.largeInputChars || lineCount >= cfg.largeInputLines || mentions >= 4 || (hasLongLine && chars >= 1000) || (hasStackNoise && chars >= 600);
    if (!isLarge) {
      saverBar.classList.remove('mavity-show');
      return;
    }

    const estTok = formatK(estimateTokens(text));
    const reasons = [];
    if (hasStackNoise) reasons.push(t('barNoiseLog'));
    else if (hasLongLine) reasons.push(t('barNoiseMinified'));
    if (mentions >= 5) reasons.push(t('barNoiseMentions', mentions));

    const summary = t('barWarnPrefix', estTok, lineCount) + (reasons.length ? ' · ' + reasons.join(' · ') : '');

    saverBar.innerHTML =
      '<div class="mavity-sb-info">' +
        ctx.icon('alert-circle', { size: 14 }) +
        '<span>' + escapeHtml(summary) + '</span>' +
      '</div>' +
      '<div class="mavity-sb-actions">' +
        (lineCount > 70
          ? '<button type="button" class="mavity-sb-btn" data-sb-action="trim">' + ctx.icon('scissors', { size: 12 }) + '<span>' + t('barTrimBtn') + '</span></button>'
          : '') +
        '<button type="button" class="mavity-sb-btn" data-sb-action="append-hint">' + ctx.icon('sparkles', { size: 12 }) + '<span>' + t('barAppendBtn') + '</span></button>' +
        '<button type="button" class="mavity-sb-dismiss" data-sb-action="dismiss" aria-label="Dismiss">' + ctx.icon('close', { size: 12 }) + '</button>' +
      '</div>';

    positionSaverBar(box);
    saverBar.classList.add('mavity-show');
  }

  function flashBtn(btn, label) {
    if (!btn) return;
    const orig = btn.innerHTML;
    btn.innerHTML = ctx.icon('check', { size: 12 }) + '<span>' + escapeHtml(label) + '</span>';
    setTimeout(() => {
      if (btn.isConnected) btn.innerHTML = orig;
    }, 1400);
  }

  function openPanel(tab) {
    if (window.__MAVITY__ && typeof window.__MAVITY__.closeOtherPanels === 'function') {
      window.__MAVITY__.closeOtherPanels('__MAVITY_CONTEXT__');
    }
    if (tab) activeTab = tab;
    syncActiveContext(true);
    health = computeHealthFromSources();
    if (activeTab === 'handoff') {
      handoffDraft = buildHandoffPrompt(ctx.locale === 'zh');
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

    const tabBtn = target.closest('[data-cg-tab]');
    if (tabBtn) {
      activeTab = tabBtn.getAttribute('data-cg-tab');
      if (activeTab === 'handoff') handoffDraft = buildHandoffPrompt(ctx.locale === 'zh');
      renderPanel();
      return;
    }

    const tplBtn = target.closest('[data-cg-tpl]');
    if (tplBtn) {
      const text = tplBtn.getAttribute('data-cg-tpl');
      if (text && setComposerText(text, true)) {
        const head = tplBtn.querySelector('.mavity-cg-tpl-head span');
        if (head) {
          const orig = head.textContent;
          head.textContent = orig + ' · ' + t('saverAppended');
          setTimeout(() => { if (head.isConnected) head.textContent = orig; }, 1200);
        }
      }
      return;
    }

    const actBtn = target.closest('[data-cg-action]');
    if (!actBtn) return;
    const action = actBtn.getAttribute('data-cg-action');

    if (action === 'close') {
      closePanel();
    } else if (action === 'insert-compact') {
      if (setComposerText('/compact', false)) {
        flashBtn(actBtn, t('compactInserted'));
      }
    } else if (action === 'go-handoff') {
      activeTab = 'handoff';
      handoffDraft = buildHandoffPrompt(ctx.locale === 'zh');
      renderPanel();
    } else if (action === 'refresh-handoff') {
      handoffDraft = buildHandoffPrompt(ctx.locale === 'zh');
      renderPanel();
    } else if (action === 'copy-handoff') {
      const ta = panel.querySelector('#mavity-cg-handoff-ta');
      const val = ta ? ta.value : handoffDraft;
      if (val && navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(val).then(() => flashBtn(actBtn, t('handoffCopied'))).catch(() => {});
      }
    } else if (action === 'new-chat-handoff') {
      const ta = panel.querySelector('#mavity-cg-handoff-ta');
      const val = ta ? ta.value : handoffDraft;
      if (!val) return;
      triggerNewChatAndFill(val).then((ok) => {
        if (ok) {
          flashBtn(actBtn, t('handoffFilled'));
          setTimeout(closePanel, 900);
        }
      });
    }
  };

  const onPanelInput = (ev) => {
    if (ev.target && ev.target.id === 'mavity-cg-handoff-ta') {
      handoffDraft = ev.target.value;
    }
  };

  const onSaverClick = (ev) => {
    ev.stopPropagation();
    const btn = ev.target && ev.target.closest ? ev.target.closest('[data-sb-action]') : null;
    if (!btn) return;
    const act = btn.getAttribute('data-sb-action');
    const { editable } = getComposerEditable();

    if (act === 'dismiss') {
      dismissedInputLen = editable ? getComposerText(editable).length : 0;
      saverBar.classList.remove('mavity-show');
    } else if (act === 'trim' && editable) {
      const lines = getComposerText(editable).split('\n');
      if (lines.length > 70) {
        const omitted = lines.length - 60;
        const marker = ctx.locale === 'zh'
          ? '\n... [已由 Mavity 省流裁剪中间 ' + omitted + ' 行，保留首尾上下文] ...\n'
          : '\n... [Mavity trimmed ' + omitted + ' middle lines to save tokens] ...\n';
        const trimmed = lines.slice(0, 30).join('\n') + marker + lines.slice(-30).join('\n');
        setComposerText(trimmed, false);
        dismissedInputLen = trimmed.length;
        saverBar.classList.remove('mavity-show');
      }
    } else if (act === 'append-hint') {
      setComposerText(t('tplRangeText'), true);
      dismissedInputLen = editable ? getComposerText(editable).length : 0;
      saverBar.classList.remove('mavity-show');
    }
  };

  const scheduleInputCheck = (ev) => {
    const target = ev.target;
    if (!target || !target.closest || !target.closest('[data-testid="agent-input-box"]')) return;
    clearTimeout(inputCheckTimer);
    inputCheckTimer = setTimeout(inspectComposerVolume, 180);
  };

  const onDocClick = (ev) => {
    if (!panelOpen) return;
    if (panel.contains(ev.target) || fab.contains(ev.target)) return;
    closePanel();
  };

  fab.addEventListener('click', onFabClick);
  panel.addEventListener('click', onPanelClick);
  panel.addEventListener('input', onPanelInput);
  saverBar.addEventListener('click', onSaverClick);
  document.addEventListener('input', scheduleInputCheck, true);
  document.addEventListener('paste', scheduleInputCheck, true);
  document.addEventListener('click', onDocClick);

  document.body.appendChild(panel);
  document.body.appendChild(saverBar);
  if (cfg.showFloatingButton !== false) {
    const dock = typeof ctx.getDock === 'function' ? ctx.getDock() : document.body;
    dock.appendChild(fab);
    updateFab();
  }

  syncActiveContext(true);
  const pollTimer = setInterval(() => {
    syncActiveContext(false);
    health = computeHealthFromSources();
    updateFab();
    inspectComposerVolume();
    if (panelOpen && activeTab === 'health') renderPanel();
  }, Math.max(1500, cfg.pollIntervalMs || 2500));

  window.__MAVITY_CONTEXT__ = {
    open: openPanel,
    close: closePanel,
    toggle: togglePanel,
    getHealth: () => health
  };

  instance = {
    unmount() {
      clearInterval(pollTimer);
      clearTimeout(inputCheckTimer);
      if (typeof unsubscribeRedux === 'function') {
        try { unsubscribeRedux(); } catch (_) {}
        unsubscribeRedux = null;
      }
      fab.removeEventListener('click', onFabClick);
      panel.removeEventListener('click', onPanelClick);
      panel.removeEventListener('input', onPanelInput);
      saverBar.removeEventListener('click', onSaverClick);
      document.removeEventListener('input', scheduleInputCheck, true);
      document.removeEventListener('paste', scheduleInputCheck, true);
      document.removeEventListener('click', onDocClick);
      fab.remove();
      panel.remove();
      saverBar.remove();
      delete window.__MAVITY_CONTEXT__;
    }
  };

  ctx.log('Context Guard mounted');
}

function unmount() {
  if (instance) {
    instance.unmount();
    instance = null;
  }
}

module.exports = { mount, unmount };
