/**
 * Mavity — A modular enhancement toolkit for Antigravity
 * Copyright (c) 2026 凯风 / kaifeng (Skye-K). All Rights Reserved.
 * Licensed under Mavity Personal Non-Commercial License. See LICENSE file.
 */

'use strict';

const { MESSAGES } = require('./i18n.js');

const DEFAULT_CONFIG = {
  bridgeUrl: 'http://127.0.0.1:37821',
  defaultMode: 'chat', // 'chat' (AI normalize first) | 'direct' (append directly to MD)
  targetStorageKey: 'mavity:quick-capture:target',
  pendingStorageKey: 'mavity:quick-capture:pending',
  targetConversationId: '',
  targetConversationTitle: ''
};

function loadSavedTarget(storageKey, cfg) {
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.id === 'string') return parsed;
    }
  } catch (_) {}
  if (cfg.targetConversationId) {
    return { id: cfg.targetConversationId, title: cfg.targetConversationTitle || cfg.targetConversationId.slice(0, 8) };
  }
  return { id: '__current__', title: '' };
}

function saveTarget(storageKey, target) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(target));
  } catch (_) {}
}

function getActiveConvInfo() {
  const m = (location.pathname || '').match(/\/c\/([a-f0-9-]+)/i);
  const id = m ? m[1] : '';
  const title = String(document.title || '').split(' - ')[0].trim();
  return { id, title };
}

function listSidebarConversations() {
  const rows = document.querySelectorAll('[data-testid="conversation-row-sidebar"][data-cascade-id]');
  const seen = new Set();
  const list = [];
  rows.forEach((row) => {
    const id = row.getAttribute('data-cascade-id');
    if (!id || seen.has(id)) return;
    seen.add(id);
    const title = (row.innerText || row.textContent || '').trim().split('\n')[0].trim() || id.slice(0, 8);
    list.push({ id, title });
  });
  return list;
}

function ensureChatViewVisible() {
  if (document.querySelector('[data-testid="agent-input-box"] [contenteditable="true"], [data-testid="agent-input-box"] textarea')) {
    return true;
  }
  const btns = document.querySelectorAll('button, a');
  for (const b of btns) {
    const txt = (b.innerText || b.textContent || '').trim();
    if (/^(Back to Chat|返回对话|回到对话)$/i.test(txt)) {
      b.click();
      return true;
    }
  }
  return false;
}

function clickSidebarConversation(targetId, targetTitle) {
  let row = document.querySelector('[data-testid="conversation-row-sidebar"][data-cascade-id="' + targetId + '"]');
  if (!row && targetTitle) {
    const rows = document.querySelectorAll('[data-testid="conversation-row-sidebar"][data-cascade-id]');
    for (const r of rows) {
      const t = (r.innerText || '').trim().split('\n')[0].trim();
      if (t.toLowerCase() === targetTitle.toLowerCase()) {
        row = r;
        break;
      }
    }
  }
  if (row) {
    const clickable = row.querySelector('a[href*="/c/"]') || row.querySelector('a') || row;
    clickable.click();
    return true;
  }
  return false;
}

function navigateToConversation(targetId, targetTitle) {
  const cur = getActiveConvInfo();
  if (cur.id && cur.id === targetId) {
    ensureChatViewVisible();
    return new Promise((resolve) => {
      const deadline = Date.now() + 2000;
      const check = () => {
        ensureChatViewVisible();
        const box = document.querySelector('[data-testid="agent-input-box"] [contenteditable="true"], [data-testid="agent-input-box"] textarea');
        if (box) return setTimeout(() => resolve(true), 180);
        if (Date.now() > deadline) return resolve(false);
        setTimeout(check, 100);
      };
      check();
    });
  }

  // Never use window.location.href hard reload in Antigravity Electron SPA (can cause blank white screen)
  const clicked = clickSidebarConversation(targetId, targetTitle);
  if (!clicked) return Promise.resolve(false);

  return new Promise((resolve) => {
    const deadline = Date.now() + 3600;
    const check = () => {
      const nowConv = getActiveConvInfo();
      if (nowConv.id === targetId) {
        ensureChatViewVisible();
      }
      const box = document.querySelector('[data-testid="agent-input-box"] [contenteditable="true"], [data-testid="agent-input-box"] textarea');
      if (nowConv.id === targetId && box) {
        // Wait 320ms so Lexical/React finishes hydrating the newly mounted composer before inserting text
        setTimeout(() => resolve(true), 320);
        return;
      }
      if (Date.now() > deadline) {
        // Strictly verify we reached targetId — NEVER fall back to current wrong conversation!
        resolve(nowConv.id === targetId && Boolean(box));
        return;
      }
      setTimeout(check, 120);
    };
    setTimeout(check, 140);
  });
}

function tomorrowDateStr() {
  const d = new Date(Date.now() + 24 * 3600 * 1000);
  const pad = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}

/**
 * Insert text into Antigravity's active chat composer (`[data-testid="agent-input-box"]`).
 * Returns a Promise<boolean> that resolves only after Antigravity's composer has flushed & settled.
 */
function insertIntoChatComposer(text, autoSend) {
  const box = document.querySelector('[data-testid="agent-input-box"]');
  const editable = box && box.querySelector('[contenteditable="true"], textarea');
  if (!editable) return Promise.resolve(false);

  editable.focus();

  if (editable.tagName.toLowerCase() === 'textarea') {
    editable.value = text;
    editable.dispatchEvent(new Event('input', { bubbles: true }));
  } else {
    // Select end and insertText so Lexical/ProseMirror picks up the change natively
    const sel = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(editable);
    range.collapse(false);
    sel.removeAllRanges();
    sel.addRange(range);
    document.execCommand('insertText', false, text);
  }

  if (!autoSend) return Promise.resolve(true);

  const waitComposerSettled = () => new Promise((resolve) => {
    const deadline = Date.now() + 2200;
    const poll = () => {
      const curBox = document.querySelector('[data-testid="agent-input-box"]');
      const curEd = curBox && curBox.querySelector('[contenteditable="true"], textarea');
      const curLen = curEd
        ? ((curEd.tagName.toLowerCase() === 'textarea' ? curEd.value : curEd.textContent) || '').trim().length
        : 0;
      if (curLen === 0 || Date.now() > deadline) {
        // Give React + Lexical a 650ms settle window before switching conversations
        setTimeout(() => resolve(true), 650);
        return;
      }
      setTimeout(poll, 100);
    };
    setTimeout(poll, 160);
  });

  return new Promise((resolve) => {
    const deadline = Date.now() + 1400;
    const trySend = () => {
      const sendBtn =
        box.querySelector('[data-testid="send-button"]:not([disabled])') ||
        box.querySelector('button.agy-send-button:not([disabled])') ||
        box.querySelector('button[type="submit"]:not([disabled])');
      if (sendBtn) {
        sendBtn.click();
        waitComposerSettled().then(resolve);
        return;
      }
      if (Date.now() > deadline) {
        editable.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true })
        );
        waitComposerSettled().then(resolve);
        return;
      }
      setTimeout(trySend, 70);
    };
    setTimeout(trySend, 140);
  });
}

let instance = null;

function mount(ctx) {
  const cfg = Object.assign({}, DEFAULT_CONFIG, ctx.config || {});
  const t = ctx.createTranslator(MESSAGES);
  let isOpen = false;
  let inFlight = false;
  let toastTimer = null;
  let mode = cfg.defaultMode === 'direct' ? 'direct' : 'chat';
  let autoSend = true;
  let silentReturn = true;
  let targetConv = loadSavedTarget(cfg.targetStorageKey, cfg);

  const toastEl = document.createElement('div');
  toastEl.id = 'mavity-qc-toast';

  function showToast(msg, isOk, durationMs) {
    clearTimeout(toastTimer);
    toastEl.textContent = msg;
    toastEl.classList.toggle('mavity-ok', Boolean(isOk));
    toastEl.classList.add('mavity-show');
    if (durationMs > 0) {
      toastTimer = setTimeout(() => {
        toastEl.classList.remove('mavity-show');
      }, durationMs);
    }
  }

  const backdrop = document.createElement('div');
  backdrop.id = 'mavity-capture-backdrop';
  backdrop.innerHTML =
    '<div id="mavity-capture-box" role="dialog" aria-modal="true">' +
      '<div class="mavity-qc-head">' +
        '<div class="mavity-qc-title">' + ctx.icon('zap', { size: 14 }) + '<span>' + t('title') + '</span></div>' +
        '<span class="mavity-qc-status">' + t('hint') + '</span>' +
      '</div>' +
      '<div class="mavity-qc-modes">' +
        '<button type="button" class="mavity-qc-mode-btn" data-mode="chat">' + t('modeChat') + '</button>' +
        '<button type="button" class="mavity-qc-mode-btn" data-mode="direct">' + t('modeDirect') + '</button>' +
      '</div>' +
      '<div class="mavity-qc-meta" id="mavity-qc-target-row" style="align-items:center">' +
        '<span class="mavity-qc-field" style="flex-shrink:0">' + t('targetLabel') + '</span>' +
        '<div class="mavity-qc-dd" id="mavity-qc-dd">' +
          '<button type="button" class="mavity-qc-dd-trigger" id="mavity-qc-dd-trigger">' +
            '<span class="mavity-qc-dd-label" id="mavity-qc-dd-label"></span>' +
            '<span class="mavity-qc-dd-arrow">' + ctx.icon('chevron-down', { size: 12 }) + '</span>' +
          '</button>' +
          '<div class="mavity-qc-dd-menu" id="mavity-qc-dd-menu"></div>' +
        '</div>' +
        '<button type="button" class="mavity-qc-bind-btn" id="mavity-qc-bind-cur">' + t('bindCurrentBtn') + '</button>' +
      '</div>' +
      '<input type="text" class="mavity-qc-input" id="mavity-qc-title" placeholder="' + t('placeholder') + '" autocomplete="off" />' +
      '<div class="mavity-qc-meta" id="mavity-qc-meta">' +
        '<label class="mavity-qc-field"><span>' + t('dueLabel') + '</span><input type="date" class="mavity-qc-ctrl" id="mavity-qc-due" /></label>' +
        '<label class="mavity-qc-field"><span>' + t('priorityLabel') + '</span>' +
          '<select class="mavity-qc-ctrl" id="mavity-qc-pri">' +
            '<option value="' + t('priHigh') + '">' + t('priHigh') + '</option>' +
            '<option value="' + t('priMed') + '" selected>' + t('priMed') + '</option>' +
            '<option value="' + t('priLow') + '">' + t('priLow') + '</option>' +
          '</select>' +
        '</label>' +
      '</div>' +
      '<div class="mavity-qc-foot">' +
        '<div id="mavity-qc-autosend-wrap" style="display:inline-flex;align-items:center;gap:12px;flex-wrap:wrap">' +
          '<label class="mavity-qc-field" style="cursor:pointer">' +
            '<input type="checkbox" id="mavity-qc-autosend" checked style="accent-color:var(--primary,#2f75c3)" />' +
            '<span>' + t('autoSendLabel') + '</span>' +
          '</label>' +
          '<label class="mavity-qc-field" style="cursor:pointer">' +
            '<input type="checkbox" id="mavity-qc-silent" checked style="accent-color:var(--primary,#2f75c3)" />' +
            '<span>' + t('silentLabel') + '</span>' +
          '</label>' +
        '</div>' +
        '<span class="mavity-qc-status" id="mavity-qc-status"></span>' +
        '<button type="button" class="mavity-qc-btn" id="mavity-qc-save"></button>' +
      '</div>' +
    '</div>';

  const titleEl = backdrop.querySelector('#mavity-qc-title');
  const targetRow = backdrop.querySelector('#mavity-qc-target-row');
  const ddWrap = backdrop.querySelector('#mavity-qc-dd');
  const ddTrigger = backdrop.querySelector('#mavity-qc-dd-trigger');
  const ddLabel = backdrop.querySelector('#mavity-qc-dd-label');
  const ddMenu = backdrop.querySelector('#mavity-qc-dd-menu');
  const bindCurBtn = backdrop.querySelector('#mavity-qc-bind-cur');
  const metaRow = backdrop.querySelector('#mavity-qc-meta');
  const dueEl = backdrop.querySelector('#mavity-qc-due');
  const priEl = backdrop.querySelector('#mavity-qc-pri');
  const statusEl = backdrop.querySelector('#mavity-qc-status');
  const saveBtn = backdrop.querySelector('#mavity-qc-save');
  const autoSendWrap = backdrop.querySelector('#mavity-qc-autosend-wrap');
  const autoSendCb = backdrop.querySelector('#mavity-qc-autosend');
  const silentCb = backdrop.querySelector('#mavity-qc-silent');

  function populateTargetOptions() {
    const convs = listSidebarConversations();
    const opts = [{ id: '__current__', title: t('targetCurrent') }];
    if (targetConv.id && targetConv.id !== '__current__' && !convs.some((c) => c.id === targetConv.id)) {
      opts.push({ id: targetConv.id, title: targetConv.title || targetConv.id.slice(0, 8) });
    }
    for (const c of convs) opts.push(c);

    const activeOpt = opts.find((o) => o.id === targetConv.id) || opts[0];
    ddLabel.textContent = activeOpt.title;
    ddLabel.title = activeOpt.title;

    ddMenu.innerHTML = '';
    for (const item of opts) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mavity-qc-dd-item' + (item.id === targetConv.id ? ' mavity-selected' : '');
      btn.setAttribute('data-dd-id', item.id);
      btn.setAttribute('data-dd-title', item.title);
      btn.innerHTML =
        '<span class="mavity-qc-dd-item-text">' +
          String(item.title || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') +
        '</span>' +
        (item.id === targetConv.id ? ctx.icon('check', { size: 12 }) : '');
      ddMenu.appendChild(btn);
    }
  }

  function syncModeUi() {
    backdrop.querySelectorAll('.mavity-qc-mode-btn').forEach((btn) => {
      btn.classList.toggle('mavity-active', btn.getAttribute('data-mode') === mode);
    });
    saveBtn.textContent = mode === 'chat' ? t('saveChatBtn') : t('saveDirectBtn');
    autoSendWrap.style.display = mode === 'chat' ? 'inline-flex' : 'none';
    targetRow.style.display = mode === 'chat' ? 'flex' : 'none';
    metaRow.style.display = mode === 'direct' ? 'flex' : 'none';
  }

  function open() {
    isOpen = true;
    titleEl.value = '';
    dueEl.value = tomorrowDateStr();
    statusEl.textContent = '';
    statusEl.classList.remove('mavity-ok');
    populateTargetOptions();
    syncModeUi();
    backdrop.classList.add('mavity-open');
    setTimeout(() => titleEl.focus(), 10);
  }

  function close() {
    isOpen = false;
    ddWrap.classList.remove('mavity-dd-open');
    backdrop.classList.remove('mavity-open');
  }

  async function submit() {
    if (inFlight) return;
    const title = titleEl.value.trim();
    if (!title) return;

    if (mode === 'chat') {
      inFlight = true;
      saveBtn.disabled = true;
      try {
        const prompt = t('buildPrompt', title);
        const originConv = getActiveConvInfo();
        const isCrossChat = Boolean(targetConv.id && targetConv.id !== '__current__' && originConv.id !== targetConv.id);
        const shouldSilentReturn = isCrossChat && autoSend && silentReturn && Boolean(originConv.id);

        // Close modal BEFORE focusing Lexical so focus/selection never conflicts with the dialog
        close();
        if (isCrossChat) {
          showToast(t('switchingStatus'), false, 0);
        }

        if (targetConv.id && targetConv.id !== '__current__') {
          const reached = await navigateToConversation(targetConv.id, targetConv.title);
          // Hard safety guard: NEVER inject into a non-target conversation!
          if (!reached || getActiveConvInfo().id !== targetConv.id) {
            showToast(t('switchFailedErr'), false, 2800);
            return;
          }
        } else {
          ensureChatViewVisible();
        }

        const ok = await insertIntoChatComposer(prompt, autoSend);
        if (!ok) {
          showToast(t('noComposerErr'), false, 2600);
          return;
        }

        if (shouldSilentReturn) {
          clickSidebarConversation(originConv.id, originConv.title);
          showToast(t('sentSilentOk', targetConv.title || targetConv.id.slice(0, 8)), true, 2400);
        } else {
          toastEl.classList.remove('mavity-show');
        }
      } finally {
        inFlight = false;
        saveBtn.disabled = false;
      }
      return;
    }

    try {
      const res = await fetch(cfg.bridgeUrl + '/api/capture/append', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          dueDate: dueEl.value || '',
          priority: priEl.value || '中'
        })
      });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || 'Failed');
      statusEl.textContent = t('savedOk', data.file || 'Markdown');
      statusEl.classList.add('mavity-ok');
      setTimeout(close, 650);
    } catch (_) {
      statusEl.textContent = t('bridgeErr');
      statusEl.classList.remove('mavity-ok');
    }
  }

  backdrop.addEventListener('click', (ev) => {
    if (ev.target === backdrop) {
      close();
      return;
    }
    const ddItem = ev.target.closest('[data-dd-id]');
    if (ddItem) {
      targetConv = {
        id: ddItem.getAttribute('data-dd-id') || '__current__',
        title: ddItem.getAttribute('data-dd-title') || ''
      };
      saveTarget(cfg.targetStorageKey, targetConv);
      populateTargetOptions();
      ddWrap.classList.remove('mavity-dd-open');
      return;
    }
    if (ev.target.closest('#mavity-qc-dd-trigger')) {
      ddWrap.classList.toggle('mavity-dd-open');
      return;
    }
    if (!ev.target.closest('#mavity-qc-dd')) {
      ddWrap.classList.remove('mavity-dd-open');
    }
    const mBtn = ev.target.closest('[data-mode]');
    if (mBtn) {
      mode = mBtn.getAttribute('data-mode');
      syncModeUi();
    }
  });

  bindCurBtn.addEventListener('click', () => {
    const cur = getActiveConvInfo();
    if (!cur.id) return;
    targetConv = { id: cur.id, title: cur.title || cur.id.slice(0, 8) };
    saveTarget(cfg.targetStorageKey, targetConv);
    populateTargetOptions();
    ddWrap.classList.remove('mavity-dd-open');
  });

  autoSendCb.addEventListener('change', () => {
    autoSend = Boolean(autoSendCb.checked);
  });
  silentCb.addEventListener('change', () => {
    silentReturn = Boolean(silentCb.checked);
  });

  saveBtn.addEventListener('click', submit);
  titleEl.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter' && !ev.isComposing) {
      ev.preventDefault();
      submit();
    }
  });

  function onKeyDown(ev) {
    if (ev.altKey && !ev.ctrlKey && !ev.metaKey && String(ev.key || '').toLowerCase() === 'n') {
      ev.preventDefault();
      ev.stopPropagation();
      if (isOpen) close();
      else open();
      return;
    }
    if (isOpen && ev.key === 'Escape') {
      ev.preventDefault();
      ev.stopPropagation();
      close();
    }
  }

  window.addEventListener('keydown', onKeyDown, true);
  document.body.appendChild(backdrop);
  document.body.appendChild(toastEl);

  // Resume pending delivery if target-chat navigation triggered a full page reload
  try {
    const rawPending = sessionStorage.getItem(cfg.pendingStorageKey);
    if (rawPending) {
      const pending = JSON.parse(rawPending);
      if (pending && pending.targetId && Date.now() - (pending.ts || 0) < 15000) {
        if (getActiveConvInfo().id === pending.targetId) {
          sessionStorage.removeItem(cfg.pendingStorageKey);
          setTimeout(async () => {
            if (getActiveConvInfo().id === pending.targetId) {
              ensureChatViewVisible();
              await insertIntoChatComposer(pending.prompt, Boolean(pending.autoSend));
              if (pending.returnToId) {
                clickSidebarConversation(pending.returnToId, pending.returnToTitle || '');
              }
            }
          }, 450);
        }
      } else {
        sessionStorage.removeItem(cfg.pendingStorageKey);
      }
    }
  } catch (_) {}

  window.__MAVITY_CAPTURE__ = {
    open,
    close,
    toggle: () => (isOpen ? close() : open())
  };

  instance = {
    cleanup() {
      clearTimeout(toastTimer);
      window.removeEventListener('keydown', onKeyDown, true);
      backdrop.remove();
      toastEl.remove();
      delete window.__MAVITY_CAPTURE__;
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
  name: 'quick-capture',
  mount,
  unmount
};
