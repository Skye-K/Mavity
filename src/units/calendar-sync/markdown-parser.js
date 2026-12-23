'use strict';

const crypto = require('crypto');
const path = require('path');
const { parseDueHint } = require('./ics');

function makeStableId(filePath, title) {
  const hash = crypto
    .createHash('sha1')
    .update(String(filePath || '') + '::' + String(title || ''))
    .digest('hex')
    .slice(0, 12);
  return 'md-' + hash;
}

/**
 * Parse a Markdown reminder/todo document into normalized reminder objects.
 *
 * Supports two formats seamlessly:
 * 1. Structured heading sections (`## 1. Title` with `- **状态**：...`, `- **下次提醒**：2026-12-26`, `- [ ] ...`)
 * 2. Plain Markdown task lists (`- [ ] Buy milk 2026-12-25 10:00`)
 */
function parseMarkdownReminders(markdownText, filePath = '') {
  const text = String(markdownText || '').replace(/\r\n/g, '\n');
  const sourceName = filePath ? path.basename(filePath) : 'Markdown';
  const items = [];

  // Split by level-2 or level-3 headings
  const headingRe = /^#{2,3}\s+(.+)$/gm;
  const matches = [];
  let m;
  while ((m = headingRe.exec(text)) !== null) {
    matches.push({ index: m.index, rawHeading: m[1].trim(), endOfHeading: m.index + m[0].length });
  }

  let foundStructured = false;

  for (let i = 0; i < matches.length; i++) {
    const cur = matches[i];
    const nextStart = i + 1 < matches.length ? matches[i + 1].index : text.length;
    const body = text.slice(cur.endOfHeading, nextStart);

    // Strip leading numbering like "1. " or "2、"
    const title = cur.rawHeading.replace(/^\d+[.、)\s]+/, '').trim();
    if (!title) continue;

    // Extract metadata fields (`- **字段**：值` or `- **Field**: Value`)
    const statusMatch = body.match(/\*\*(?:状态|Status)\*\*[：:]\s*([^\n]+)/i);
    const dueMatch = body.match(/\*\*(?:下次提醒|提醒时间|截止日期|Due|Next Reminder|Remind At)\*\*[：:]\s*([^\n]+)/i);
    const priorityMatch = body.match(/\*\*(?:优先级|Priority)\*\*[：:]\s*([^\n]+)/i);
    const rhythmMatch = body.match(/\*\*(?:提醒节奏|Repeat|Schedule)\*\*[：:]\s*([^\n]+)/i);

    if (!statusMatch && !dueMatch && !priorityMatch) {
      continue;
    }

    foundStructured = true;
    const statusText = statusMatch ? statusMatch[1].trim() : '';
    const dueText = dueMatch ? dueMatch[1].trim() : '';
    const priorityText = priorityMatch ? priorityMatch[1].trim() : '';
    const rhythmText = rhythmMatch ? rhythmMatch[1].trim() : '';

    const isDone =
      /^(?:已完成|已取消|已关闭|done|completed|cancelled|closed)/i.test(statusText) ||
      /已停止提醒/.test(rhythmText);

    // Parse due date (default to 09:00 local time if only YYYY-MM-DD is given)
    let dueAt = null;
    if (dueText && !/^(?:无|none|n\/a|-)$/i.test(dueText)) {
      dueAt = parseDueHint(dueText);
    }

    // Collect uncompleted checklist steps for iOS notification / event description
    const openSteps = [];
    const stepRe = /^\s*-\s*\[\s\]\s*(.+)$/gm;
    let sm;
    while ((sm = stepRe.exec(body)) !== null) {
      openSteps.push('• ' + sm[1].trim());
    }

    const noteLines = [];
    if (statusText) noteLines.push('状态: ' + statusText);
    if (priorityText) noteLines.push('优先级: ' + priorityText);
    if (rhythmText) noteLines.push('节奏: ' + rhythmText);
    if (openSteps.length > 0) {
      noteLines.push('待跟进:\n' + openSteps.join('\n'));
    }

    items.push({
      id: makeStableId(filePath, title),
      title,
      dueAt: dueAt || new Date(Date.now() + 3600 * 1000).toISOString(),
      hasExplicitDue: Boolean(dueAt),
      done: isDone,
      notes: noteLines.join('\n'),
      source: 'markdown',
      sourceFile: sourceName
    });
  }

  // Fallback for simple checklist-only Markdown files
  if (!foundStructured) {
    const taskRe = /^\s*-\s*\[([ xX])\]\s*(.+)$/gm;
    let tm;
    while ((tm = taskRe.exec(text)) !== null) {
      const done = tm[1].toLowerCase() === 'x';
      const title = tm[2].trim();
      if (!title) continue;
      items.push({
        id: makeStableId(filePath, title),
        title,
        dueAt: parseDueHint(title) || new Date(Date.now() + 3600 * 1000).toISOString(),
        done,
        notes: 'From ' + sourceName,
        source: 'markdown',
        sourceFile: sourceName
      });
    }
  }

  return items;
}

module.exports = {
  parseMarkdownReminders
};
