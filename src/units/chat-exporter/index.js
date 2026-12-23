/**
 * Mavity — A modular enhancement toolkit for Antigravity
 * Copyright (c) 2026 凯风 / kaifeng (Skye-K). All Rights Reserved.
 * Licensed under Mavity Personal Non-Commercial License. See LICENSE file.
 */

'use strict';

const { MESSAGES } = require('./i18n.js');

function getConversationTitle() {
  const raw = (document.title || 'Antigravity Conversation').trim();
  const parts = raw.split(' - ');
  if (parts.length >= 2 && parts[parts.length - 1].toLowerCase() === 'antigravity') {
    return parts.slice(0, -1).join(' - ').trim() || 'Conversation';
  }
  return raw;
}

function sanitizeFilename(name) {
  return String(name || 'conversation')
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80) || 'conversation';
}

/**
 * Convert a DOM node from Antigravity's rendered markdown into clean Markdown text.
 */
function domToMarkdown(node) {
  if (!node) return '';
  if (node.nodeType === 3) {
    return node.nodeValue || '';
  }
  if (node.nodeType !== 1) return '';

  const tag = node.tagName.toLowerCase();
  if (tag === 'script' || tag === 'style' || tag === 'button') return '';

  const childrenMd = () => Array.from(node.childNodes).map(domToMarkdown).join('');

  if (/^h[1-6]$/.test(tag)) {
    const level = Number(tag[1]);
    return '\n' + '#'.repeat(level) + ' ' + childrenMd().trim() + '\n\n';
  }
  if (tag === 'p') {
    const txt = childrenMd().trim();
    return txt ? txt + '\n\n' : '';
  }
  if (tag === 'br') return '\n';
  if (tag === 'hr') return '\n---\n\n';
  if (tag === 'strong' || tag === 'b') {
    const txt = childrenMd().trim();
    return txt ? '**' + txt + '**' : '';
  }
  if (tag === 'em' || tag === 'i') {
    const txt = childrenMd().trim();
    return txt ? '*' + txt + '*' : '';
  }
  if (tag === 'code') {
    if (node.parentElement && node.parentElement.tagName.toLowerCase() === 'pre') {
      return node.textContent || '';
    }
    return '`' + (node.textContent || '') + '`';
  }
  if (tag === 'pre') {
    const codeEl = node.querySelector('code');
    const langMatch = codeEl && String(codeEl.className || '').match(/language-([a-z0-9_-]+)/i);
    const lang = langMatch ? langMatch[1] : '';
    const codeText = (codeEl ? codeEl.textContent : node.textContent) || '';
    return '\n```' + lang + '\n' + codeText.replace(/\n+$/, '') + '\n```\n\n';
  }
  if (tag === 'a') {
    const href = node.getAttribute('href') || '';
    const txt = childrenMd().trim() || href;
    return href ? '[' + txt + '](' + href + ')' : txt;
  }
  if (tag === 'blockquote') {
    const lines = childrenMd().trim().split('\n').map((l) => '> ' + l).join('\n');
    return '\n' + lines + '\n\n';
  }
  if (tag === 'ul') {
    const items = Array.from(node.children)
      .filter((c) => c.tagName.toLowerCase() === 'li')
      .map((li) => '- ' + domToMarkdown(li).trim().replace(/\n+/g, '\n  '));
    return '\n' + items.join('\n') + '\n\n';
  }
  if (tag === 'ol') {
    const items = Array.from(node.children)
      .filter((c) => c.tagName.toLowerCase() === 'li')
      .map((li, i) => (i + 1) + '. ' + domToMarkdown(li).trim().replace(/\n+/g, '\n   '));
    return '\n' + items.join('\n') + '\n\n';
  }
  if (tag === 'li') {
    return childrenMd();
  }

  return childrenMd();
}

/**
 * Collect user & assistant messages in chronological DOM order,
 * excluding tool-call / thinking collapsible internals.
 */
function collectMessages() {
  const nodes = Array.from(
    document.querySelectorAll('[data-testid="user-message"], [data-testid="planner-response-text"]')
  );

  const messages = [];
  for (const el of nodes) {
    const testId = el.getAttribute('data-testid');
    if (testId === 'user-message') {
      const contentEl = el.querySelector('[data-testid="user-message-content"]') || el;
      const text = (contentEl.innerText || contentEl.textContent || '').trim();
      if (text) {
        messages.push({ role: 'user', markdown: text, plainText: text });
      }
    } else if (testId === 'planner-response-text') {
      const mdRoot = el.querySelector('[data-markdown-root]') || el;
      const md = domToMarkdown(mdRoot).replace(/\n{3,}/g, '\n\n').trim();
      const plain = (mdRoot.innerText || mdRoot.textContent || '').trim();
      if (md || plain) {
        messages.push({ role: 'assistant', markdown: md || plain, plainText: plain || md });
      }
    }
  }
  return messages;
}

function buildMarkdownDocument(title, messages, t) {
  const lines = [
    '# ' + title,
    '',
    '> ' + t('footerBrand') + ' · ' + new Date().toLocaleString(),
    ''
  ];

  for (const msg of messages) {
    const heading = msg.role === 'user' ? '## ' + t('userLabel') : '## ' + t('assistantLabel');
    lines.push(heading, '', msg.markdown, '', '---', '');
  }
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

function triggerDownload(filename, blobOrUrl) {
  const a = document.createElement('a');
  a.download = filename;
  let revokeUrl = null;
  if (typeof blobOrUrl === 'string') {
    a.href = blobOrUrl;
  } else {
    revokeUrl = URL.createObjectURL(blobOrUrl);
    a.href = revokeUrl;
  }
  document.body.appendChild(a);
  a.click();
  a.remove();
  if (revokeUrl) {
    setTimeout(() => URL.revokeObjectURL(revokeUrl), 2000);
  }
}

/**
 * Wrap text into lines fitting maxWidth on a 2D canvas context (handles CJK & Latin).
 */
function wrapCanvasText(ctx2d, text, maxWidth) {
  const lines = [];
  const paragraphs = String(text || '').split('\n');
  for (const para of paragraphs) {
    if (!para.trim()) {
      lines.push('');
      continue;
    }
    let line = '';
    for (const ch of para) {
      const test = line + ch;
      if (ctx2d.measureText(test).width > maxWidth && line) {
        lines.push(line);
        line = ch;
      } else {
        line = test;
      }
    }
    if (line) lines.push(line);
  }
  return lines;
}

function drawRoundedRect(ctx2d, x, y, w, h, r) {
  ctx2d.beginPath();
  ctx2d.moveTo(x + r, y);
  ctx2d.arcTo(x + w, y, x + w, y + h, r);
  ctx2d.arcTo(x + w, y + h, x, y + h, r);
  ctx2d.arcTo(x, y + h, x, y, r);
  ctx2d.arcTo(x, y, x + w, y, r);
  ctx2d.closePath();
}

/**
 * Render a styled high-DPI PNG share card of the conversation.
 */
function renderShareCardPng(title, messages, t) {
  const width = 820;
  const padX = 40;
  const cardPad = 24;
  const contentWidth = width - padX * 2 - cardPad * 2;
  const lineHeight = 23;
  const fontBody = '14px system-ui, -apple-system, "Segoe UI", "Microsoft YaHei", sans-serif';
  const fontTitle = 'bold 20px system-ui, -apple-system, "Segoe UI", "Microsoft YaHei", sans-serif';
  const fontLabel = '600 12px system-ui, -apple-system, "Segoe UI", "Microsoft YaHei", sans-serif';

  // Measure pass
  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d');
  mctx.font = fontBody;

  const blocks = messages.map((msg) => {
    const trimmed = msg.plainText.length > 2400
      ? msg.plainText.slice(0, 2400) + '\n...'
      : msg.plainText;
    const lines = wrapCanvasText(mctx, trimmed, contentWidth - 28);
    const height = 34 + lines.length * lineHeight + 16;
    return { role: msg.role, lines, height };
  });

  const headerH = 84;
  const footerH = 48;
  const totalBlocksH = blocks.reduce((sum, b) => sum + b.height + 14, 0);
  const cardHeight = headerH + totalBlocksH + footerH + 16;
  const totalHeight = Math.min(12000, cardHeight + 64);

  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = totalHeight * scale;
  const ctx2d = canvas.getContext('2d');
  ctx2d.scale(scale, scale);

  // Outer gradient backdrop
  const bgGrad = ctx2d.createLinearGradient(0, 0, width, totalHeight);
  bgGrad.addColorStop(0, '#141628');
  bgGrad.addColorStop(0.5, '#1d1b38');
  bgGrad.addColorStop(1, '#122238');
  ctx2d.fillStyle = bgGrad;
  ctx2d.fillRect(0, 0, width, totalHeight);

  // Main card container
  const cardX = padX;
  const cardY = 32;
  const cardW = width - padX * 2;
  drawRoundedRect(ctx2d, cardX, cardY, cardW, totalHeight - 64, 18);
  ctx2d.fillStyle = 'rgba(20, 22, 34, 0.92)';
  ctx2d.fill();
  ctx2d.strokeStyle = 'rgba(255, 255, 255, 0.1)';
  ctx2d.lineWidth = 1;
  ctx2d.stroke();

  // Title header
  ctx2d.fillStyle = '#f4f6fb';
  ctx2d.font = fontTitle;
  const titleLines = wrapCanvasText(ctx2d, title, contentWidth).slice(0, 2);
  titleLines.forEach((l, i) => {
    ctx2d.fillText(l, cardX + cardPad, cardY + 38 + i * 26);
  });

  ctx2d.fillStyle = 'rgba(255, 255, 255, 0.45)';
  ctx2d.font = '12px system-ui, -apple-system, sans-serif';
  ctx2d.fillText(new Date().toLocaleString(), cardX + cardPad, cardY + headerH - 12);

  // Divider
  ctx2d.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx2d.beginPath();
  ctx2d.moveTo(cardX + cardPad, cardY + headerH);
  ctx2d.lineTo(cardX + cardW - cardPad, cardY + headerH);
  ctx2d.stroke();

  // Message blocks
  let y = cardY + headerH + 16;
  for (const b of blocks) {
    if (y + b.height > totalHeight - 76) break;
    const isUser = b.role === 'user';
    drawRoundedRect(ctx2d, cardX + cardPad, y, contentWidth, b.height, 12);
    ctx2d.fillStyle = isUser ? 'rgba(139, 124, 255, 0.14)' : 'rgba(255, 255, 255, 0.04)';
    ctx2d.fill();
    ctx2d.strokeStyle = isUser ? 'rgba(139, 124, 255, 0.3)' : 'rgba(255, 255, 255, 0.07)';
    ctx2d.stroke();

    ctx2d.fillStyle = isUser ? '#b3a7ff' : '#7dd3fc';
    ctx2d.font = fontLabel;
    ctx2d.fillText(isUser ? t('userLabel') : t('assistantLabel'), cardX + cardPad + 14, y + 22);

    ctx2d.fillStyle = '#e8ecf5';
    ctx2d.font = fontBody;
    let ly = y + 44;
    for (const line of b.lines) {
      ctx2d.fillText(line, cardX + cardPad + 14, ly);
      ly += lineHeight;
    }

    y += b.height + 14;
  }

  // Footer
  ctx2d.fillStyle = 'rgba(255, 255, 255, 0.42)';
  ctx2d.font = '12px system-ui, -apple-system, sans-serif';
  ctx2d.fillText(t('footerBrand'), cardX + cardPad, totalHeight - 48);

  return canvas.toDataURL('image/png');
}

let instance = null;

function mount(ctx) {
  const t = ctx.createTranslator(MESSAGES);
  let modalOpen = false;

  const modal = document.createElement('div');
  modal.id = 'mavity-exporter-modal';

  function setStatus(msg) {
    const el = modal.querySelector('.mavity-ex-status');
    if (el) el.textContent = msg || '';
  }

  function renderModal() {
    const title = getConversationTitle();
    const msgs = collectMessages();
    const userCount = msgs.filter((m) => m.role === 'user').length;
    const asstCount = msgs.filter((m) => m.role === 'assistant').length;

    modal.innerHTML =
      '<div class="mavity-ex-header">' +
        '<div class="mavity-ex-title">' + ctx.icon('download', { size: 14 }) + '<span>' + t('panelTitle') + '</span></div>' +
        '<button type="button" class="mavity-ex-close" data-action="close" title="' + t('close') + '">' + ctx.icon('close', { size: 13 }) + '</button>' +
      '</div>' +
      '<div class="mavity-ex-meta" title="' + title.replace(/"/g, '&quot;') + '">' +
        (msgs.length > 0 ? t('stats', userCount, asstCount) : t('noMessages')) +
      '</div>' +
      '<div class="mavity-ex-actions">' +
        '<button type="button" class="mavity-ex-btn" data-action="download-md">' + ctx.icon('file-text', { size: 14 }) + '<span>' + t('downloadMd') + '</span></button>' +
        '<button type="button" class="mavity-ex-btn" data-action="copy-md">' + ctx.icon('copy', { size: 14 }) + '<span>' + t('copyMd') + '</span></button>' +
        '<button type="button" class="mavity-ex-btn" data-action="download-png">' + ctx.icon('image', { size: 14 }) + '<span>' + t('downloadPng') + '</span></button>' +
      '</div>' +
      '<div class="mavity-ex-status"></div>';
  }

  function setOpen(open) {
    modalOpen = Boolean(open);
    modal.classList.toggle('mavity-panel-open', modalOpen);
    if (modalOpen) renderModal();
  }

  function exportMarkdown() {
    const msgs = collectMessages();
    if (msgs.length === 0) return false;
    const title = getConversationTitle();
    const md = buildMarkdownDocument(title, msgs, t);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    triggerDownload(sanitizeFilename(title) + '.md', blob);
    return true;
  }

  async function copyMarkdown() {
    const msgs = collectMessages();
    if (msgs.length === 0) return false;
    const title = getConversationTitle();
    const md = buildMarkdownDocument(title, msgs, t);
    await navigator.clipboard.writeText(md);
    return true;
  }

  function exportPng() {
    const msgs = collectMessages();
    if (msgs.length === 0) return false;
    const title = getConversationTitle();
    const dataUrl = renderShareCardPng(title, msgs, t);
    triggerDownload(sanitizeFilename(title) + '.png', dataUrl);
    return true;
  }

  modal.addEventListener('click', async (ev) => {
    const btn = ev.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.getAttribute('data-action');
    if (action === 'close') {
      setOpen(false);
    } else if (action === 'download-md') {
      setStatus(exportMarkdown() ? t('exported') : t('noMessages'));
    } else if (action === 'copy-md') {
      try {
        setStatus((await copyMarkdown()) ? t('copied') : t('noMessages'));
      } catch (err) {
        setStatus(String(err.message || err));
      }
    } else if (action === 'download-png') {
      setStatus(t('exporting'));
      setTimeout(() => {
        setStatus(exportPng() ? t('exported') : t('noMessages'));
      }, 30);
    }
  });

  function onDocumentClick(ev) {
    if (!modalOpen) return;
    if (modal.contains(ev.target)) return;
    if (ev.target.closest('#mavity-control-center, #mavity-status-badge')) return;
    setOpen(false);
  }
  document.addEventListener('click', onDocumentClick);

  document.body.appendChild(modal);

  window.__MAVITY_EXPORTER__ = {
    open: () => setOpen(true),
    close: () => setOpen(false),
    toggle: () => setOpen(!modalOpen),
    exportMarkdown,
    copyMarkdown,
    exportPng,
    getMarkdown: () => buildMarkdownDocument(getConversationTitle(), collectMessages(), t)
  };

  instance = {
    cleanup() {
      document.removeEventListener('click', onDocumentClick);
      modal.remove();
      delete window.__MAVITY_EXPORTER__;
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
  name: 'chat-exporter',
  mount,
  unmount
};
