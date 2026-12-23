/**
 * Mavity — A modular enhancement toolkit for Antigravity
 * Copyright (c) 2026 凯风 / kaifeng (Skye-K). All Rights Reserved.
 * Licensed under Mavity Personal Non-Commercial License. See LICENSE file.
 */

'use strict';

const { MESSAGES } = require('./i18n.js');

const DEFAULT_CONFIG = {
  bridgeUrl: 'http://127.0.0.1:37821',
  defaultMode: 'chat' // 'chat' (AI normalize first) | 'direct' (append directly to MD)
};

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
  const metaRow = backdrop.querySelector('#mavity-qc-meta');
  const dueEl = backdrop.querySelector('#mavity-qc-due');
  const priEl = backdrop.querySelector('#mavity-qc-pri');
  const statusEl = backdrop.querySelector('#mavity-qc-status');
  const saveBtn = backdrop.querySelector('#mavity-qc-save');
  const autoSendWrap = backdrop.querySelector('#mavity-qc-autosend-wrap');
  const autoSendCb = backdrop.querySelector('#mavity-qc-autosend');

  function syncModeUi() {
    backdrop.querySelectorAll('.mavity-qc-mode-btn').forEach((btn) => {
      btn.classList.toggle('mavity-active', btn.getAttribute('data-mode') === mode);
    });
    saveBtn.textContent = mode === 'chat' ? t('saveChatBtn') : t('saveDirectBtn');
    autoSendWrap.style.display = mode === 'chat' ? 'inline-flex' : 'none';
    metaRow.style.display = mode === 'direct' ? 'flex' : 'none';
  }

  function open() {
    isOpen = true;
    titleEl.value = '';
    dueEl.value = tomorrowDateStr();
    statusEl.textContent = '';
    statusEl.classList.remove('mavity-ok');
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
