'use strict';

/**
 * RFC 5545 iCalendar (.ics) generator compatible with Apple Calendar (VEVENT)
 * and Apple Reminders (VTODO), plus natural date/time extractor for chat text.
 */

function pad2(n) {
  return String(n).padStart(2, '0');
}

function formatIcsDateUtc(date) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return formatIcsDateUtc(new Date());
  return (
    d.getUTCFullYear() +
    pad2(d.getUTCMonth() + 1) +
    pad2(d.getUTCDate()) +
    'T' +
    pad2(d.getUTCHours()) +
    pad2(d.getUTCMinutes()) +
    pad2(d.getUTCSeconds()) +
    'Z'
  );
}

function escapeIcsText(str) {
  return String(str || '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

/**
 * Generate an RFC 5545 .ics string.
 * mode: 'vevent' (Apple Calendar) | 'vtodo' (Apple Reminders) | 'both'
 */
function buildIcs(items, mode = 'vevent', calName = 'Mavity Reminders') {
  const nowStamp = formatIcsDateUtc(new Date());
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Mavity//Antigravity Calendar Sync//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:' + escapeIcsText(calName),
    'REFRESH-INTERVAL;VALUE=DURATION:PT15M',
    'X-PUBLISHED-TTL:PT15M'
  ];

  for (const item of items || []) {
    const start = item.dueAt ? new Date(item.dueAt) : new Date(Date.now() + 3600 * 1000);
    const end = new Date(start.getTime() + 30 * 60 * 1000);
    const uidBase = (item.id || String(Date.now())) + '@mavity.local';
    const summary = escapeIcsText(item.title || 'Reminder');
    const desc = escapeIcsText(item.notes || (item.sourceTitle ? 'From Antigravity: ' + item.sourceTitle : 'Created by Mavity'));
    const stamp = item.updatedAt ? formatIcsDateUtc(item.updatedAt) : nowStamp;
    const seq = Number.isInteger(item.sequence) && item.sequence >= 0 ? item.sequence : 0;

    if (mode === 'vevent' || mode === 'both') {
      lines.push(
        'BEGIN:VEVENT',
        'UID:ev-' + uidBase,
        'SEQUENCE:' + seq,
        'DTSTAMP:' + stamp,
        'LAST-MODIFIED:' + stamp,
        'DTSTART:' + formatIcsDateUtc(start),
        'DTEND:' + formatIcsDateUtc(end),
        'SUMMARY:' + summary,
        'DESCRIPTION:' + desc,
        'STATUS:' + (item.done ? 'CANCELLED' : 'CONFIRMED'),
        'BEGIN:VALARM',
        'TRIGGER:-PT10M',
        'ACTION:DISPLAY',
        'DESCRIPTION:' + summary,
        'END:VALARM',
        'END:VEVENT'
      );
    }

    if (mode === 'vtodo' || mode === 'both') {
      lines.push(
        'BEGIN:VTODO',
        'UID:td-' + uidBase,
        'SEQUENCE:' + seq,
        'DTSTAMP:' + stamp,
        'LAST-MODIFIED:' + stamp,
        'DUE:' + formatIcsDateUtc(start),
        'SUMMARY:' + summary,
        'DESCRIPTION:' + desc,
        'STATUS:' + (item.done ? 'COMPLETED' : 'NEEDS-ACTION'),
        'BEGIN:VALARM',
        'TRIGGER:-PT10M',
        'ACTION:DISPLAY',
        'DESCRIPTION:' + summary,
        'END:VALARM',
        'END:VTODO'
      );
    }
  }

  lines.push('END:VCALENDAR', '');
  return lines.join('\r\n');
}

/**
 * Best-effort parser for date/time hints inside a Chinese or English reminder line.
 * Returns an ISO string or null.
 */
function parseDueHint(text) {
  if (!text) return null;
  const now = new Date();

  // Explicit YYYY-MM-DD (HH:mm)? or YYYY/MM/DD (HH:mm)?
  const isoMatch = text.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?/);
  if (isoMatch) {
    const d = new Date(
      Number(isoMatch[1]),
      Number(isoMatch[2]) - 1,
      Number(isoMatch[3]),
      isoMatch[4] ? Number(isoMatch[4]) : 9,
      isoMatch[5] ? Number(isoMatch[5]) : 0
    );
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }

  // Chinese "12月25日 14:30" or "12月25号"
  const cnDate = text.match(/(\d{1,2})月(\d{1,2})[日号](?:\s*(\d{1,2})[:：](\d{2}))?/);
  if (cnDate) {
    const d = new Date(
      now.getFullYear(),
      Number(cnDate[1]) - 1,
      Number(cnDate[2]),
      cnDate[3] ? Number(cnDate[3]) : 9,
      cnDate[4] ? Number(cnDate[4]) : 0
    );
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }

  // Relative keywords: 今天 / 明天 / 后天 / today / tomorrow
  let dayOffset = null;
  if (/今天|today/i.test(text)) dayOffset = 0;
  else if (/明天|tomorrow/i.test(text)) dayOffset = 1;
  else if (/后天/.test(text)) dayOffset = 2;

  if (dayOffset !== null) {
    const timeMatch = text.match(/(\d{1,2})[:：](\d{2})/);
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + dayOffset, 9, 0, 0);
    if (timeMatch) {
      d.setHours(Number(timeMatch[1]), Number(timeMatch[2]), 0, 0);
    }
    return d.toISOString();
  }

  return null;
}

module.exports = {
  buildIcs,
  parseDueHint,
  formatIcsDateUtc
};
