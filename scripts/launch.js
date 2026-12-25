/**
 * Mavity — A modular enhancement toolkit for Antigravity
 * Copyright (c) 2026 凯风 / kaifeng (Skye-K). All Rights Reserved.
 * Licensed under Mavity Personal Non-Commercial License. See LICENSE file.
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { CDPClient } = require('../src/core/cdp-client');
const { UnitLoader } = require('../src/core/unit-loader');
const { Injector } = require('../src/core/injector');
const { startLocalBridge } = require('../src/core/local-bridge');
const { loadConfig, BASE_CONFIG_PATH, LOCAL_CONFIG_PATH } = require('../src/core/config-loader');
const { logger } = require('../src/core/logger');

const ROOT_DIR = path.resolve(__dirname, '..');
const UNITS_DIR = path.join(ROOT_DIR, 'src', 'units');

function parseArgs(argv) {
  const args = {
    watch: false,
    once: false,
    port: null,
    debug: false
  };
  for (let i = 2; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--watch' || arg === '-w') args.watch = true;
    else if (arg === '--once') args.once = true;
    else if (arg === '--debug' || arg === '-d') args.debug = true;
    else if (arg === '--port' && argv[i + 1]) {
      args.port = Number(argv[++i]);
    }
  }
  return args;
}

async function run() {
  logger.installGlobalHandlers();
  const args = parseArgs(process.argv);
  let config = loadConfig();

  if (args.port) {
    config.cdp = { ...(config.cdp || {}), port: args.port };
  }
  if (args.debug) {
    config.runtime = { ...(config.runtime || {}), debug: true };
    logger.minLevel = 10;
  }

  const watchMode = args.watch || Boolean(config.runtime?.watchFiles);
  const reconnectIntervalMs = config.cdp?.reconnectIntervalMs || 3000;

  let client = null;
  let injector = null;
  let bridge = null;
  let shuttingDown = false;
  let reconnectTimer = null;
  let healthTimer = null;
  let watchers = [];
  let lastConnectErrorKey = '';
  let suppressedErrorCount = 0;

  if (!args.once) {
    bridge = startLocalBridge(config);
  }

  async function mountAll() {
    config = loadConfig();
    if (args.port) config.cdp.port = args.port;
    if (args.debug) config.runtime.debug = true;

    const loader = new UnitLoader(UNITS_DIR, config);
    const units = loader.loadAllUnits();

    injector = new Injector(client, config);
    const result = await injector.injectAll(units);

    const activeNames = result.units.filter((u) => u.active).map((u) => u.name);
    logger.info(
      'launch',
      `Injected runtime v${result.runtime.version} | Active units (${activeNames.length}/${result.units.length}): ${activeNames.join(', ') || 'none'}`
    );
  }

  async function connectAndInject() {
    if (shuttingDown) return;

    client = new CDPClient(config.cdp);
    try {
      const { target, port } = await client.connect();
      if (suppressedErrorCount > 0) {
        logger.info('cdp', `Reconnected to Antigravity after ${suppressedErrorCount} waiting cycle(s).`);
      }
      lastConnectErrorKey = '';
      suppressedErrorCount = 0;
      logger.info('cdp', `Connected to Antigravity on port ${port}`);
      logger.info('cdp', `Target: "${target.title}" (${target.url})`);

      await mountAll();

      if (args.once) {
        client.close();
        process.exit(0);
      }

      // Health check: if Antigravity reloads the page in-place (e.g. account switch) without closing WS, re-inject!
      clearInterval(healthTimer);
      healthTimer = setInterval(async () => {
        if (shuttingDown || !client || !client.connected) return;
        try {
          const alive = await client.evaluate(
            'Boolean(window.__MAVITY__ && document.getElementById("mavity-status-badge"))',
            { timeoutMs: 4000 }
          );
          if (!alive) {
            console.log('[Mavity] Page reloaded (runtime missing), re-injecting...');
            await mountAll();
          }
        } catch (err) {
          console.warn(`[Mavity] Health check failed (${err.message}), reconnecting...`);
          clearInterval(healthTimer);
          healthTimer = null;
          try { client.close(); } catch (_) {}
          scheduleReconnect();
        }
      }, 5000);

      client.on('close', ({ code }) => {
        if (shuttingDown) return;
        clearInterval(healthTimer);
        healthTimer = null;
        logger.warn('cdp', `Connection closed (code=${code}). Reconnecting in ${reconnectIntervalMs}ms...`);
        scheduleReconnect();
      });

      client.on('error', (err) => {
        if (shuttingDown) return;
        logger.warn('cdp', `CDP error: ${err.message}`);
      });
    } catch (err) {
      const msg = String(err && err.message ? err.message : err);
      const isIdleWait = /ECONNREFUSED|No Antigravity|fetch failed/i.test(msg);
      const isTransientTimeout = /timed out|WebSocket closed/i.test(msg);
      const errKey = isIdleWait ? 'idle-wait' : (isTransientTimeout ? 'transient-timeout' : msg);

      if (errKey !== lastConnectErrorKey) {
        lastConnectErrorKey = errKey;
        suppressedErrorCount = 0;
        if (isIdleWait) {
          logger.info('cdp', `Waiting for Antigravity to start (${msg})...`);
        } else if (isTransientTimeout) {
          logger.warn('cdp', `Antigravity temporarily unresponsive (${msg}), retrying...`);
        } else {
          logger.error('cdp', `Connection failed: ${msg}`);
        }
      } else {
        suppressedErrorCount++;
      }

      if (args.once) {
        console.error(
          '[Mavity] Tip: Launch Antigravity with --remote-debugging-port=9222 --remote-allow-origins=*'
        );
        process.exit(1);
      }
      scheduleReconnect();
    }
  }

  function scheduleReconnect() {
    if (shuttingDown || reconnectTimer) return;
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      connectAndInject();
    }, reconnectIntervalMs);
  }

  function setupWatchers() {
    if (!watchMode) return;
    let debounce = null;
    const triggerReload = (filename) => {
      clearTimeout(debounce);
      debounce = setTimeout(async () => {
        if (!client || !client.connected) return;
        console.log(`[Mavity] File changed (${filename}), hot-reloading...`);
        try {
          await mountAll();
        } catch (err) {
          console.error(`[Mavity] Hot-reload failed: ${err.message}`);
        }
      }, 250);
    };

    try {
      const wUnits = fs.watch(UNITS_DIR, { recursive: true }, (_ev, filename) => {
        if (filename) triggerReload(filename);
      });
      const wConfig = fs.watch(BASE_CONFIG_PATH, () => triggerReload('config.json'));
      watchers.push(wUnits, wConfig);
      if (fs.existsSync(LOCAL_CONFIG_PATH)) {
        watchers.push(fs.watch(LOCAL_CONFIG_PATH, () => triggerReload('config.local.json')));
      }
      console.log('[Mavity] Watch mode enabled (auto hot-reload on unit/config changes).');
    } catch (err) {
      console.warn(`[Mavity] File watcher unavailable: ${err.message}`);
    }
  }

  function shutdown() {
    if (shuttingDown) return;
    shuttingDown = true;
    clearTimeout(reconnectTimer);
    clearInterval(healthTimer);
    watchers.forEach((w) => { try { w.close(); } catch (_) {} });
    if (bridge) bridge.close();
    if (client) client.close();
    console.log('\n[Mavity] Disconnected.');
    process.exit(0);
  }

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  setupWatchers();
  await connectAndInject();
}

run().catch((err) => {
  console.error('[Mavity] Fatal error:', err);
  process.exit(1);
});
