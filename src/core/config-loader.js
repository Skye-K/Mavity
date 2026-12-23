/**
 * Mavity — A modular enhancement toolkit for Antigravity
 * Copyright (c) 2026 凯风 / kaifeng (Skye-K). All Rights Reserved.
 * Licensed under Mavity Personal Non-Commercial License. See LICENSE file.
 */

'use strict';

const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '..', '..');
const BASE_CONFIG_PATH = path.join(ROOT_DIR, 'config.json');
const LOCAL_CONFIG_PATH = path.join(ROOT_DIR, 'config.local.json');

function isPlainObject(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function deepMerge(target, source) {
  const out = Object.assign({}, target);
  if (!isPlainObject(source)) return out;
  for (const [key, val] of Object.entries(source)) {
    if (isPlainObject(val) && isPlainObject(out[key])) {
      out[key] = deepMerge(out[key], val);
    } else {
      out[key] = val;
    }
  }
  return out;
}

/**
 * Load config.json, merge optional git-ignored config.local.json,
 * and apply optional MAVITY_ICLOUD_* environment variable overrides.
 */
function loadConfig() {
  if (!fs.existsSync(BASE_CONFIG_PATH)) {
    throw new Error(`Missing config.json at ${BASE_CONFIG_PATH}`);
  }
  let cfg = JSON.parse(fs.readFileSync(BASE_CONFIG_PATH, 'utf8'));

  if (fs.existsSync(LOCAL_CONFIG_PATH)) {
    try {
      const localCfg = JSON.parse(fs.readFileSync(LOCAL_CONFIG_PATH, 'utf8'));
      cfg = deepMerge(cfg, localCfg);
    } catch (err) {
      console.warn(`[Mavity] Failed to parse config.local.json: ${err.message}`);
    }
  }

  // Optional environment variable overrides for credentials
  if (process.env.MAVITY_ICLOUD_APPLE_ID || process.env.MAVITY_ICLOUD_APP_PASSWORD) {
    cfg.calendarSync = cfg.calendarSync || {};
    cfg.calendarSync.icloud = cfg.calendarSync.icloud || {};
    if (process.env.MAVITY_ICLOUD_APPLE_ID) {
      cfg.calendarSync.icloud.appleId = process.env.MAVITY_ICLOUD_APPLE_ID;
    }
    if (process.env.MAVITY_ICLOUD_APP_PASSWORD) {
      cfg.calendarSync.icloud.appPassword = process.env.MAVITY_ICLOUD_APP_PASSWORD;
    }
  }

  return cfg;
}

module.exports = {
  loadConfig,
  BASE_CONFIG_PATH,
  LOCAL_CONFIG_PATH
};
