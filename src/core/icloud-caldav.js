/**
 * Mavity — A modular enhancement toolkit for Antigravity
 * Copyright (c) 2026 凯风 / kaifeng (Skye-K). All Rights Reserved.
 * Licensed under Mavity Personal Non-Commercial License. See LICENSE file.
 */

'use strict';

/**
 * Zero-dependency Apple iCloud CalDAV client (RFC 4791).
 *
 * Features:
 * - Automatic 3-step CalDAV discovery (principal -> calendar-home-set -> VEVENT/VTODO collections)
 *   so users only need their Apple ID + App-Specific Password (no manual calendarUrl hunting).
 * - Strictly one-way push (PUT active items, DELETE completed items) with deterministic UIDs.
 */

const https = require('https');
const { buildIcs } = require('../units/calendar-sync/ics');

function davRequest(urlStr, method, { appleId, appPassword, depth, contentType, body, timeoutMs = 15000 }) {
  return new Promise((resolve, reject) => {
    const target = new URL(urlStr);
    const auth = Buffer.from(`${appleId}:${appPassword}`).toString('base64');
    const headers = {
      Authorization: `Basic ${auth}`,
      'User-Agent': 'Mavity/1.0 (Antigravity Calendar Sync)'
    };
    if (depth !== undefined) headers.Depth = String(depth);
    if (contentType) headers['Content-Type'] = contentType;
    if (body !== undefined) headers['Content-Length'] = Buffer.byteLength(body, 'utf8');

    const req = https.request(
      {
        hostname: target.hostname,
        port: target.port || 443,
        path: target.pathname + target.search,
        method,
        headers,
        timeout: timeoutMs
      },
      (res) => {
        let raw = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => { raw += chunk; });
        res.on('end', () => {
          resolve({ status: res.statusCode || 0, headers: res.headers, body: raw });
        });
      }
    );

    req.on('timeout', () => req.destroy(new Error(`CalDAV ${method} timed out after ${timeoutMs}ms`)));
    req.on('error', reject);
    if (body !== undefined) req.write(body);
    req.end();
  });
}

function resolveHref(baseUrl, href) {
  if (!href) return null;
  if (/^https?:\/\//i.test(href)) return href;
  return new URL(href, baseUrl).toString();
}

function extractTagText(xml, localName) {
  const re = new RegExp(`<(?:[a-zA-Z0-9_-]+:)?${localName}[^>]*>([\\s\\S]*?)<\\/(?:[a-zA-Z0-9_-]+:)?${localName}>`, 'i');
  const m = String(xml || '').match(re);
  return m ? m[1].trim() : '';
}

function extractNestedHref(xml, parentLocalName) {
  const block = extractTagText(xml, parentLocalName);
  if (!block) return '';
  return extractTagText(block, 'href');
}

/**
 * Discover available VEVENT (Calendar) and VTODO (Reminders) collections in iCloud.
 */
async function discoverICloudCalendars(appleId, appPassword) {
  if (!appleId || !appPassword) {
    throw new Error('Apple ID and App-Specific Password are required.');
  }

  const rootUrl = 'https://caldav.icloud.com/';

  // Step 1: Discover current-user-principal
  const step1 = await davRequest(rootUrl, 'PROPFIND', {
    appleId,
    appPassword,
    depth: 0,
    contentType: 'application/xml; charset=utf-8',
    body: '<?xml version="1.0" encoding="utf-8"?><d:propfind xmlns:d="DAV:"><d:prop><d:current-user-principal/></d:prop></d:propfind>'
  });
  if (step1.status === 401 || step1.status === 403) {
    throw new Error('iCloud authentication failed. Please use an App-Specific Password from account.apple.com.');
  }
  if (step1.status < 200 || step1.status >= 300) {
    throw new Error(`iCloud principal discovery failed (HTTP ${step1.status})`);
  }

  const principalHref = extractNestedHref(step1.body, 'current-user-principal');
  if (!principalHref) {
    throw new Error('Could not find current-user-principal in iCloud response.');
  }
  const principalUrl = resolveHref(rootUrl, principalHref);

  // Step 2: Discover calendar-home-set
  const step2 = await davRequest(principalUrl, 'PROPFIND', {
    appleId,
    appPassword,
    depth: 0,
    contentType: 'application/xml; charset=utf-8',
    body: '<?xml version="1.0" encoding="utf-8"?><d:propfind xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop><c:calendar-home-set/></d:prop></d:propfind>'
  });
  if (step2.status < 200 || step2.status >= 300) {
    throw new Error(`iCloud calendar-home-set discovery failed (HTTP ${step2.status})`);
  }

  const homeHref = extractNestedHref(step2.body, 'calendar-home-set');
  if (!homeHref) {
    throw new Error('Could not find calendar-home-set in iCloud response.');
  }
  const homeUrl = resolveHref(principalUrl, homeHref);

  // Step 3: List calendar collections
  const step3 = await davRequest(homeUrl, 'PROPFIND', {
    appleId,
    appPassword,
    depth: 1,
    contentType: 'application/xml; charset=utf-8',
    body:
      '<?xml version="1.0" encoding="utf-8"?>' +
      '<d:propfind xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav">' +
        '<d:prop><d:displayname/><d:resourcetype/><c:supported-calendar-component-set/></d:prop>' +
      '</d:propfind>'
  });
  if (step3.status < 200 || step3.status >= 300) {
    throw new Error(`iCloud calendar list failed (HTTP ${step3.status})`);
  }

  const responses = step3.body.match(/<(?:[a-zA-Z0-9_-]+:)?response[\s\S]*?<\/(?:[a-zA-Z0-9_-]+:)?response>/gi) || [];
  const calendars = [];

  for (const resp of responses) {
    if (!/<(?:[a-zA-Z0-9_-]+:)?calendar(?:\s|\/|>)/i.test(resp)) continue;
    const href = extractTagText(resp, 'href');
    if (!href) continue;
    const fullUrl = resolveHref(homeUrl, href);
    if (fullUrl.replace(/\/+$/, '') === homeUrl.replace(/\/+$/, '')) continue;

    const displayName = extractTagText(resp, 'displayname') || 'Calendar';
    const supportsEvent = /name=["']VEVENT["']/i.test(resp);
    const supportsTodo = /name=["']VTODO["']/i.test(resp);
    calendars.push({
      url: fullUrl,
      name: displayName,
      supportsEvent,
      supportsTodo
    });
  }

  return { homeUrl, calendars };
}

async function putOrDeleteCalDav(urlBase, { appleId, appPassword }, item, mode) {
  const base = String(urlBase || '').replace(/\/+$/, '');
  const uid = String(item.id || Date.now()).replace(/[^a-zA-Z0-9_-]/g, '');
  const itemUrl = `${base}/${uid}.ics`;

  if (item.done) {
    const res = await davRequest(itemUrl, 'DELETE', { appleId, appPassword });
    return res.status === 404 || (res.status >= 200 && res.status < 300);
  }

  const icsBody = buildIcs([item], mode, 'Mavity');
  const res = await davRequest(itemUrl, 'PUT', {
    appleId,
    appPassword,
    contentType: 'text/calendar; charset=utf-8',
    body: icsBody
  });
  if (res.status >= 200 && res.status < 300) return true;
  throw new Error(`CalDAV PUT HTTP ${res.status}`);
}

/**
 * Push reminders incrementally one-way to iCloud CalDAV (auto-discovering calendarUrl if omitted).
 * Only PUTs newly added or modified items, and DELETEs newly completed/removed items.
 */
async function syncItemsToICloud(icloudCfg, items, preferredName = '', prevHashes = null) {
  if (!icloudCfg || !icloudCfg.enabled || !icloudCfg.appleId || !icloudCfg.appPassword) {
    return { skipped: true };
  }

  let eventUrl = icloudCfg.calendarUrl || '';
  let todoUrl = icloudCfg.remindersUrl || '';

  if (!eventUrl) {
    const { calendars } = await discoverICloudCalendars(icloudCfg.appleId, icloudCfg.appPassword);
    const eventCals = calendars.filter((c) => c.supportsEvent);
    const todoCals = calendars.filter((c) => c.supportsTodo);

    const pickByName = (list) => {
      if (preferredName) {
        const exact = list.find((c) => c.name.toLowerCase() === preferredName.toLowerCase());
        if (exact) return exact;
      }
      return list[0] || null;
    };

    const chosenEvent = pickByName(eventCals);
    const chosenTodo = pickByName(todoCals);
    if (chosenEvent) eventUrl = chosenEvent.url;
    if (chosenTodo) todoUrl = chosenTodo.url;
  }

  if (!eventUrl && !todoUrl) {
    throw new Error('No writable iCloud Calendar or Reminders collection found.');
  }

  const knownHashes = prevHashes && typeof prevHashes === 'object' ? Object.assign({}, prevHashes) : {};
  const nextHashes = Object.assign({}, knownHashes);
  const currentIds = new Set();

  let okCount = 0;
  let skippedCount = 0;
  let deletedCount = 0;
  let errCount = 0;

  for (const item of items || []) {
    const id = String(item.id || '');
    if (id) currentIds.add(id);
    const curHash = item._syncHash || JSON.stringify([item.title || '', item.dueAt || '', item.notes || '', Boolean(item.done)]);

    // Incremental check: skip unchanged active items and already-removed done items
    if (id && !item.done && knownHashes[id] === curHash) {
      skippedCount++;
      continue;
    }
    if (id && item.done && !knownHashes[id]) {
      skippedCount++;
      continue;
    }

    try {
      if (eventUrl) await putOrDeleteCalDav(eventUrl, icloudCfg, item, 'vevent');
      if (todoUrl && todoUrl !== eventUrl) await putOrDeleteCalDav(todoUrl, icloudCfg, item, 'vtodo');
      if (id) {
        if (item.done) {
          delete nextHashes[id];
          deletedCount++;
        } else {
          nextHashes[id] = curHash;
          okCount++;
        }
      } else {
        okCount++;
      }
    } catch (err) {
      errCount++;
      console.warn(`[Mavity:icloud] Sync failed for "${item.title}": ${err.message}`);
    }
  }

  // Delete items that were previously synced to iCloud but removed from Markdown/manual list
  for (const oldId of Object.keys(knownHashes)) {
    if (currentIds.has(oldId)) continue;
    try {
      const ghost = { id: oldId, done: true };
      if (eventUrl) await putOrDeleteCalDav(eventUrl, icloudCfg, ghost, 'vevent');
      if (todoUrl && todoUrl !== eventUrl) await putOrDeleteCalDav(todoUrl, icloudCfg, ghost, 'vtodo');
      delete nextHashes[oldId];
      deletedCount++;
    } catch (err) {
      errCount++;
      console.warn(`[Mavity:icloud] Delete failed for removed item "${oldId}": ${err.message}`);
    }
  }

  return {
    ok: true,
    okCount,
    skippedCount,
    deletedCount,
    errCount,
    nextHashes,
    discoveredEventUrl: eventUrl,
    discoveredTodoUrl: todoUrl
  };
}

module.exports = {
  discoverICloudCalendars,
  syncItemsToICloud
};
