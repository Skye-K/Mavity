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

function navigateToConversation(targetId, targetTitle) {
  const cur = getActiveConvInfo();
  if (cur.id && cur.id === targetId) return Promise.resolve(true);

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
    const clickable = row.querySelector('a, button') || row;
    clickable.click();
  } else if (targetId && targetId !== '__current__') {
    window.location.href = window.location.origin + '/c/' + targetId;
  }

  return new Promise((resolve) => {
    const deadline = Date.now() + 2800;
    const check = () => {
      const nowConv = getActiveConvInfo();
      const box = document.querySelector('[data-testid="agent-input-box"] [contenteditable="true"], [data-testid="agent-input-box"] textarea');
      if (nowConv.id === targetId && box) {
        setTimeout(() => resolve(true), 120);
        return;
      }
      if (Date.now() > deadline) {
        // Strictly verify we reached targetId — NEVER fall back to current wrong conversation!
        resolve(nowConv.id === targetId && Boolean(box));
        return;
      }
      setTimeout(check, 120);
    };
    setTimeout(check, 120);
  });
}

function tomorrowDateStr() {
  const d = new Date(Date.now() + 24 * 3600 * 1000);
  const pad = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}

/**
 * Insert text into Antigravity's active chat composer (`[data-testid="agent-input-box"]`).
 */
function insertIntoChatComposer(text, autoSend) {
  const box = document.querySelector('[data-testid="agent-input-box"]');
  const editable = box && box.querySelector('[contenteditable="true"], textarea');
  if (!editable) return false;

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

  if (autoSend) {
    setTimeout(() => {
      const sendBtn =
        box.querySelector('button[type="submit"]:not([disabled])') ||
        box.querySelector('button[aria-label*="Send" i]:not([disabled])') ||
        box.querySelector('button[aria-label*="发送"]:not([disabled])');
      if (sendBtn) {
        sendBtn.click();
      } else {
        editable.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true })
        );
      }
    }, 80);
  }

  return true;
}

let instance = null;

function mount(ctx) {
  const cfg = Object.assign({}, DEFAULT_CONFIG, ctx.config || {});
  const t = ctx.createTranslator(MESSAGES);
  let isOpen = false;
  let mode = cfg.defaultMode === 'direct' ? 'direct' : 'chat';
  let autoSend = true;
  let targetConv = loadSavedTarget(cfg.targetStorageKey, cfg);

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
        '<label class="mavity-qc-field" style="flex:1;min-width:0">' +
          '<span style="flex-shrink:0">' + t('targetLabel') + '</span>' +
          '<select class="mavity-qc-ctrl" id="mavity-qc-target" style="flex:1;min-width:0;max-width:260px"></select>' +
        '</label>' +
        '<button type="button" class="mavity-qc-ctrl" id="mavity-qc-bind-cur" style="cursor:pointer;white-space:nowrap">' + t('bindCurrentBtn') + '</button>' +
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
        '<label class="mavity-qc-field" id="mavity-qc-autosend-wrap" style="cursor:pointer">' +
          '<input type="checkbox" id="mavity-qc-autosend" checked style="accent-color:var(--primary,#2f75c3)" />' +
          '<span>' + t('autoSendLabel') + '</span>' +
        '</label>' +
        '<span class="mavity-qc-status" id="mavity-qc-status"></span>' +
        '<button type="button" class="mavity-qc-btn" id="mavity-qc-save"></button>' +
      '</div>' +
    '</div>';

  const titleEl = backdrop.querySelector('#mavity-qc-title');
  const targetRow = backdrop.querySelector('#mavity-qc-target-row');
  const targetSelect = backdrop.querySelector('#mavity-qc-target');
  const bindCurBtn = backdrop.querySelector('#mavity-qc-bind-cur');
  const metaRow = backdrop.querySelector('#mavity-qc-meta');
  const dueEl = backdrop.querySelector('#mavity-qc-due');
  const priEl = backdrop.querySelector('#mavity-qc-pri');
  const statusEl = backdrop.querySelector('#mavity-qc-status');
  const saveBtn = backdrop.querySelector('#mavity-qc-save');
  const autoSendWrap = backdrop.querySelector('#mavity-qc-autosend-wrap');
  const autoSendCb = backdrop.querySelector('#mavity-qc-autosend');

  function populateTargetOptions() {
    const convs = listSidebarConversations();
    const opts = [{ id: '__current__', title: t('targetCurrent') }];
    if (targetConv.id && targetConv.id !== '__current__' && !convs.some((c) => c.id === targetConv.id)) {
      opts.push({ id: targetConv.id, title: targetConv.title || targetConv.id.slice(0, 8) });
    }
    for (const c of convs) opts.push(c);
    targetSelect.innerHTML = '';
    for (const item of opts) {
      const o = document.createElement('option');
      o.value = item.id;
      o.textContent = item.title;
      if (item.id === targetConv.id) o.selected = true;
      targetSelect.appendChild(o);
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
    backdrop.classList.remove('mavity-open');
  }

  async function submit() {
    const title = titleEl.value.trim();
    if (!title) return;

    if (mode === 'chat') {
      const prompt = t('buildPrompt', title);
      if (targetConv.id && targetConv.id !== '__current__') {
        const cur = getActiveConvInfo();
        if (cur.id !== targetConv.id) {
          // Persist pending payload in sessionStorage in case fallback navigation reloads the page
          try {
            sessionStorage.setItem(cfg.pendingStorageKey, JSON.stringify({
              targetId: targetConv.id,
              prompt,
              autoSend,
              ts: Date.now()
            }));
          } catch (_) {}
          statusEl.textContent = t('switchingStatus');
          const reached = await navigateToConversation(targetConv.id, targetConv.title);
          try { sessionStorage.removeItem(cfg.pendingStorageKey); } catch (_) {}
          // Hard safety guard: NEVER inject into a non-target conversation!
          if (!reached || getActiveConvInfo().id !== targetConv.id) {
            statusEl.textContent = t('switchFailedErr');
            return;
          }
        }
      }
      close();
      const ok = insertIntoChatComposer(prompt, autoSend);
      if (!ok) {
        open();
        statusEl.textContent = t('noComposerErr');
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
    const mBtn = ev.target.closest('[data-mode]');
    if (mBtn) {
      mode = mBtn.getAttribute('data-mode');
      syncModeUi();
    }
  });

  targetSelect.addEventListener('change', () => {
    const id = targetSelect.value || '__current__';
    const selectedOpt = targetSelect.options[targetSelect.selectedIndex];
    targetConv = { id, title: selectedOpt ? selectedOpt.textContent : '' };
    saveTarget(cfg.targetStorageKey, targetConv);
  });

  bindCurBtn.addEventListener('click', () => {
    const cur = getActiveConvInfo();
    if (!cur.id) return;
    targetConv = { id: cur.id, title: cur.title || cur.id.slice(0, 8) };
    saveTarget(cfg.targetStorageKey, targetConv);
    populateTargetOptions();
  });

  autoSendCb.addEventListener('change', () => {
    autoSend = Boolean(autoSendCb.checked);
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

  // Resume pending delivery if target-chat navigation triggered a full page reload
  try {
    const rawPending = sessionStorage.getItem(cfg.pendingStorageKey);
    if (rawPending) {
      const pending = JSON.parse(rawPending);
      if (pending && pending.targetId && Date.now() - (pending.ts || 0) < 15000) {
        if (getActiveConvInfo().id === pending.targetId) {
          sessionStorage.removeItem(cfg.pendingStorageKey);
          setTimeout(() => {
            if (getActiveConvInfo().id === pending.targetId) {
              insertIntoChatComposer(pending.prompt, Boolean(pending.autoSend));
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
      window.removeEventListener('keydown', onKeyDown, true);
      backdrop.remove();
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
