/**
 * Mavity — A modular enhancement toolkit for Antigravity
 * Copyright (c) 2026 凯风 / kaifeng (Skye-K). All Rights Reserved.
 * Licensed under Mavity Personal Non-Commercial License. See LICENSE file.
 */

'use strict';

/**
 * CLI bridge for applying a wallpaper (local image path, URL, preset, or latest chat image)
 * directly to a running Antigravity instance with Mavity injected.
 *
 * Usage:
 *   node scripts/set-wallpaper.js <filePath | url | presetId> [--theme <id>] [--opacity 0.82] [--blur 0] [--scrim 0.16]
 *   node scripts/set-wallpaper.js --latest
 *   node scripts/set-wallpaper.js --clear
 */

const fs = require('fs');
const path = require('path');
const { CDPClient } = require('../src/core/cdp-client');
const { loadConfig } = require('../src/core/config-loader');

const MIME_MAP = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.bmp': 'image/bmp',
  '.avif': 'image/avif'
};

function parseArgs(argv) {
  const opts = {
    target: null,
    latest: false,
    clear: false,
    theme: null,
    opacity: null,
    blur: null,
    scrim: null,
    port: null
  };

  for (let i = 2; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--latest') opts.latest = true;
    else if (arg === '--clear' || arg === '--none') opts.clear = true;
    else if (arg === '--theme' && argv[i + 1]) opts.theme = argv[++i];
    else if (arg === '--opacity' && argv[i + 1]) opts.opacity = Number(argv[++i]);
    else if (arg === '--blur' && argv[i + 1]) opts.blur = Number(argv[++i]);
    else if (arg === '--scrim' && argv[i + 1]) opts.scrim = Number(argv[++i]);
    else if (arg === '--port' && argv[i + 1]) opts.port = Number(argv[++i]);
    else if (!arg.startsWith('-') && !opts.target) opts.target = arg;
  }
  return opts;
}

function resolveWallpaperPayload(target) {
  if (!target) return null;
  if (/^https?:\/\//i.test(target) || /^data:image\//i.test(target)) {
    return { kind: 'url', value: target };
  }

  const resolvedPath = path.resolve(target);
  if (fs.existsSync(resolvedPath) && fs.statSync(resolvedPath).isFile()) {
    const ext = path.extname(resolvedPath).toLowerCase();
    const mime = MIME_MAP[ext] || 'image/png';
    const b64 = fs.readFileSync(resolvedPath).toString('base64');
    return {
      kind: 'file',
      filePath: resolvedPath,
      value: `data:${mime};base64,${b64}`
    };
  }

  // Otherwise treat as a built-in wallpaper preset id (e.g. "aurora", "ink-wash")
  return { kind: 'preset', value: target };
}

async function main() {
  const opts = parseArgs(process.argv);
  if (!opts.latest && !opts.clear && !opts.target && !opts.theme) {
    console.error('Usage: node scripts/set-wallpaper.js <image-path|url|preset|--latest|--clear> [--theme <id>] [--opacity 0.82] [--blur 0]');
    process.exit(1);
  }

  const config = loadConfig();
  if (opts.port) config.cdp.port = opts.port;

  const client = new CDPClient(config.cdp);
  await client.connect();

  const payload = opts.clear
    ? { kind: 'clear', value: 'none' }
    : opts.latest
      ? { kind: 'latest' }
      : resolveWallpaperPayload(opts.target);

  const result = await client.evaluate(`
    (function applyFromCli() {
      const api = window.__MAVITY_THEME__;
      if (!api) {
        return { ok: false, error: 'Mavity theme-studio is not mounted. Run "node scripts/launch.js" first.' };
      }

      const opts = ${JSON.stringify({
        theme: opts.theme,
        opacity: opts.opacity,
        blur: opts.blur,
        scrim: opts.scrim
      })};
      const payload = ${JSON.stringify(payload)};

      if (opts.theme) {
        api.setTheme(opts.theme);
      }

      if (opts.opacity !== null || opts.blur !== null || opts.scrim !== null) {
        api.setOptions({
          glassOpacity: opts.opacity !== null ? opts.opacity : undefined,
          blurPx: opts.blur !== null ? opts.blur : undefined,
          scrimOpacity: opts.scrim !== null ? opts.scrim : undefined
        });
      }

      if (payload) {
        if (payload.kind === 'latest') {
          const applied = api.applyLatestChatImage();
          if (!applied) {
            return { ok: false, error: 'No eligible image found in the current Antigravity chat.' };
          }
        } else {
          api.setWallpaper(payload.value);
        }
      }

      return { ok: true, kind: payload ? payload.kind : 'theme-only' };
    })();
  `);

  client.close();

  if (!result || !result.ok) {
    console.error('[Mavity] Failed:', (result && result.error) || 'Unknown error');
    process.exit(1);
  }

  console.log('[Mavity] Wallpaper updated successfully:', result.kind);
}

main().catch((err) => {
  console.error('[Mavity] Error:', err.message);
  process.exit(1);
});
