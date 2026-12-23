/**
 * Mavity — A modular enhancement toolkit for Antigravity
 * Copyright (c) 2026 凯风 / kaifeng (Skye-K). All Rights Reserved.
 * Licensed under Mavity Personal Non-Commercial License. See LICENSE file.
 */

'use strict';

/**
 * Official Antigravity ConversationService -> Mavity Dynamic Island Reporter
 *
 * Run inside an Antigravity IDE shell/automation where `ANTIGRAVITY_LS_ADDRESS`
 * and `ANTIGRAVITY_CSRF_TOKEN` are provided by Antigravity.
 * Polls `ConversationService/ListConversations` and pushes running IDE tasks
 * to Mavity's local bridge (`http://127.0.0.1:37821/api/tasks/report`).
 */

const http = require('http');
const { loadConfig } = require('../src/core/config-loader');

const config = loadConfig();
const BRIDGE_PORT = (config.calendarSync && config.calendarSync.port) || 37821;
const LS_ADDRESS = process.env.ANTIGRAVITY_LS_ADDRESS || '';
const CSRF_TOKEN = process.env.ANTIGRAVITY_CSRF_TOKEN || '';
const SOURCE_LABEL = process.env.MAVITY_TASK_SOURCE || 'IDE';
const POLL_MS = Number(process.env.MAVITY_POLL_MS || 2000);

function postJson(urlStr, bodyObj, extraHeaders = {}, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const target = new URL(urlStr);
    const payload = JSON.stringify(bodyObj);
    const req = http.request(
      {
        hostname: target.hostname,
        port: target.port || 80,
        path: target.pathname + target.search,
        method: 'POST',
        headers: Object.assign(
          {
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(payload, 'utf8')
          },
          extraHeaders
        ),
        timeout: timeoutMs
      },
      (res) => {
        let raw = '';
        res.setEncoding('utf8');
        res.on('data', (c) => { raw += c; });
        res.on('end', () => {
          if (res.statusCode >= 200 && res.statusCode < 300) {
            try { resolve(JSON.parse(raw || '{}')); } catch (_) { resolve({}); }
          } else {
            reject(new Error(`HTTP ${res.statusCode}: ${raw.slice(0, 120)}`));
          }
        });
      }
    );
    req.on('timeout', () => req.destroy(new Error('Request timeout')));
    req.on('error', reject);
    req.write(payload);
    req.end();
  });
}

async function pollOnce() {
  const listRes = await postJson(
    `http://${LS_ADDRESS}/product.v1.ConversationService/ListConversations`,
    { pageSize: 30, includeArchived: false },
    {
      'Connect-Protocol-Version': '1',
      'x-antigravity-csrf-token': CSRF_TOKEN
    }
  );

  const convs = Array.isArray(listRes.conversations) ? listRes.conversations : [];
  const runningTasks = convs
    .filter((c) => c && c.state && (c.state.runState === 'RUN_STATE_RUNNING' || c.state.runState === 'RUN_STATE_CANCELLING'))
    .map((c) => ({
      id: 'ide:' + c.id,
      title: (c.annotations && c.annotations.title) || (c.state && c.state.summary) || c.id.slice(0, 8),
      status: 'running',
      subtext: c.state.runState === 'RUN_STATE_CANCELLING' ? 'Cancelling' : SOURCE_LABEL
    }));

  await postJson(`http://127.0.0.1:${BRIDGE_PORT}/api/tasks/report`, {
    source: SOURCE_LABEL,
    tasks: runningTasks
  });

  return runningTasks.length;
}

async function main() {
  if (!LS_ADDRESS || !CSRF_TOKEN) {
    console.error('[Mavity:ide-tasks] Missing ANTIGRAVITY_LS_ADDRESS or ANTIGRAVITY_CSRF_TOKEN.');
    console.error('[Mavity:ide-tasks] Run this script from an Antigravity IDE agent/automation shell.');
    process.exit(1);
  }

  console.log(`[Mavity:ide-tasks] Connected to ConversationService (${LS_ADDRESS}) -> Mavity bridge :${BRIDGE_PORT}`);

  if (process.argv.includes('--once')) {
    const n = await pollOnce();
    console.log(`[Mavity:ide-tasks] Reported ${n} active IDE task(s).`);
    return;
  }

  const loop = async () => {
    try {
      await pollOnce();
    } catch (err) {
      console.warn(`[Mavity:ide-tasks] Poll warning: ${err.message}`);
    }
  };

  await loop();
  setInterval(loop, POLL_MS);
}

main().catch((err) => {
  console.error('[Mavity:ide-tasks] Fatal:', err.message);
  process.exit(1);
});
