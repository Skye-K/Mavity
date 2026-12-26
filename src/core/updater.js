/**
 * Mavity — A modular enhancement toolkit for Antigravity
 * Copyright (c) 2026 凯风 / kaifeng (Skye-K). All Rights Reserved.
 * Licensed under Mavity Personal Non-Commercial License. See LICENSE file.
 */

'use strict';

/**
 * Self-update checker & 1-click upgrader for official Mavity releases.
 *
 * - Checks GitHub Releases API (with jsDelivr package.json fallback for CN networks).
 * - Supports both `git clone` installs (`git pull --ff-only origin main`) and
 *   GitHub ZIP archive installs (downloads & overlays source files while strictly
 *   preserving user's `config.local.json`, `data/`, `logs/`, and `node_modules/`).
 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const https = require('https');
const { execFile } = require('child_process');
const { logger } = require('./logger');

const ROOT_DIR = path.resolve(__dirname, '..', '..');
const REPO_OWNER = 'Skye-K';
const REPO_NAME = 'Mavity';
const RELEASE_API_URL = `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/releases/latest`;
const FALLBACK_PKG_URL = `https://cdn.jsdelivr.net/gh/${REPO_OWNER}/${REPO_NAME}@main/package.json`;
const ARCHIVE_ZIP_URL = `https://github.com/${REPO_OWNER}/${REPO_NAME}/archive/refs/heads/main.zip`;

const PROTECTED_ROOT_ENTRIES = new Set([
  'config.local.json',
  'data',
  'logs',
  'node_modules',
  '.git'
]);

function getLocalVersion() {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'));
    return String(pkg.version || '0.0.0').replace(/^v/i, '').trim();
  } catch (_) {
    return '0.0.0';
  }
}

function compareSemver(a, b) {
  const pa = String(a || '0.0.0').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b || '0.0.0').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const da = pa[i] || 0;
    const db = pb[i] || 0;
    if (da > db) return 1;
    if (da < db) return -1;
  }
  return 0;
}

function execAsync(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, Object.assign({ cwd: ROOT_DIR, windowsHide: true, timeout: 60000 }, opts), (err, stdout, stderr) => {
      if (err) {
        const msg = (stderr || stdout || err.message || '').trim();
        return reject(new Error(msg));
      }
      resolve({ stdout: String(stdout || ''), stderr: String(stderr || '') });
    });
  });
}

function fetchJson(url, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      {
        headers: {
          'User-Agent': 'Mavity-Updater',
          'Accept': 'application/vnd.github+json'
        },
        timeout: timeoutMs
      },
      (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          return fetchJson(res.headers.location, timeoutMs).then(resolve, reject);
        }
        if (res.statusCode < 200 || res.statusCode >= 300) {
          res.resume();
          return reject(new Error(`HTTP ${res.statusCode}`));
        }
        let body = '';
        res.on('data', (c) => { body += c; });
        res.on('end', () => {
          try { resolve(JSON.parse(body)); } catch (e) { reject(e); }
        });
      }
    );
    req.on('timeout', () => { req.destroy(); reject(new Error('Request timed out')); });
    req.on('error', reject);
  });
}

function downloadFile(url, destPath, timeoutMs = 45000) {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      { headers: { 'User-Agent': 'Mavity-Updater' }, timeout: timeoutMs },
      (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          return downloadFile(res.headers.location, destPath, timeoutMs).then(resolve, reject);
        }
        if (res.statusCode < 200 || res.statusCode >= 300) {
          res.resume();
          return reject(new Error(`Download failed (HTTP ${res.statusCode})`));
        }
        const file = fs.createWriteStream(destPath);
        res.pipe(file);
        file.on('finish', () => file.close(() => resolve(destPath)));
        file.on('error', (err) => {
          try { fs.unlinkSync(destPath); } catch (_) {}
          reject(err);
        });
      }
    );
    req.on('timeout', () => { req.destroy(); reject(new Error('Download timed out')); });
    req.on('error', reject);
  });
}

function copyDirOverlay(srcDir, dstDir) {
  fs.mkdirSync(dstDir, { recursive: true });
  const entries = fs.readdirSync(srcDir, { withFileTypes: true });
  for (const ent of entries) {
    if (srcDir === dstDir) continue;
    const srcPath = path.join(srcDir, ent.name);
    const dstPath = path.join(dstDir, ent.name);
    if (ent.isDirectory()) {
      copyDirOverlay(srcPath, dstPath);
    } else if (ent.isFile()) {
      fs.copyFileSync(srcPath, dstPath);
    }
  }
}

function isGitRepo() {
  return fs.existsSync(path.join(ROOT_DIR, '.git'));
}

let cachedCheck = null;

async function checkForUpdates(force = false) {
  const currentVersion = getLocalVersion();
  if (!force && cachedCheck && Date.now() - cachedCheck.checkedAt < 10 * 60 * 1000) {
    return Object.assign({}, cachedCheck, { currentVersion });
  }

  let latestVersion = currentVersion;
  let releaseUrl = `https://github.com/${REPO_OWNER}/${REPO_NAME}/releases`;
  let releaseNotes = '';
  let source = 'github';

  try {
    const rel = await fetchJson(RELEASE_API_URL, 8000);
    if (rel && rel.tag_name) {
      latestVersion = String(rel.tag_name).replace(/^v/i, '').trim();
      releaseUrl = rel.html_url || releaseUrl;
      releaseNotes = String(rel.body || '').slice(0, 1200);
    }
  } catch (_) {
    try {
      const pkg = await fetchJson(FALLBACK_PKG_URL + '?_t=' + Math.floor(Date.now() / 60000), 8000);
      if (pkg && pkg.version) {
        latestVersion = String(pkg.version).replace(/^v/i, '').trim();
        source = 'jsdelivr';
      }
    } catch (err2) {
      return {
        ok: false,
        error: err2.message || 'Network unavailable',
        currentVersion,
        latestVersion: currentVersion,
        hasUpdate: false,
        releaseUrl,
        installMethod: isGitRepo() ? 'git' : 'zip',
        checkedAt: Date.now()
      };
    }
  }

  const result = {
    ok: true,
    currentVersion,
    latestVersion,
    hasUpdate: compareSemver(latestVersion, currentVersion) > 0,
    releaseUrl,
    releaseNotes,
    source,
    installMethod: isGitRepo() ? 'git' : 'zip',
    checkedAt: Date.now()
  };
  cachedCheck = result;
  return result;
}

async function applyUpdate() {
  const beforeVersion = getLocalVersion();
  const prevPkgRaw = fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8');

  if (isGitRepo()) {
    const st = await execAsync('git', ['status', '--porcelain']);
    if (st.stdout.trim()) {
      return {
        ok: false,
        error: 'Local uncommitted changes detected. Please commit or stash before updating.'
      };
    }
    logger.info('updater', 'Pulling latest release via git...');
    await execAsync('git', ['fetch', 'origin', 'main', '--tags']);
    await execAsync('git', ['pull', '--ff-only', 'origin', 'main']);
  } else {
    logger.info('updater', 'Downloading latest Mavity release archive...');
    const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'mavity-update-'));
    const zipPath = path.join(tmpBase, 'mavity.zip');
    const extractDir = path.join(tmpBase, 'extracted');
    try {
      await downloadFile(ARCHIVE_ZIP_URL, zipPath);
      fs.mkdirSync(extractDir, { recursive: true });
      if (process.platform === 'win32') {
        await execAsync('powershell.exe', [
          '-NoProfile', '-NonInteractive', '-Command',
          `Expand-Archive -Path '${zipPath.replace(/'/g, "''")}' -DestinationPath '${extractDir.replace(/'/g, "''")}' -Force`
        ]);
      } else {
        await execAsync('unzip', ['-qo', zipPath, '-d', extractDir]);
      }

      const topEntries = fs.readdirSync(extractDir, { withFileTypes: true }).filter((d) => d.isDirectory());
      const sourceRoot = topEntries.length > 0 ? path.join(extractDir, topEntries[0].name) : extractDir;
      const rootItems = fs.readdirSync(sourceRoot, { withFileTypes: true });

      for (const item of rootItems) {
        if (PROTECTED_ROOT_ENTRIES.has(item.name)) continue;
        const s = path.join(sourceRoot, item.name);
        const d = path.join(ROOT_DIR, item.name);
        if (item.isDirectory()) {
          copyDirOverlay(s, d);
        } else if (item.isFile()) {
          fs.copyFileSync(s, d);
        }
      }
    } finally {
      try { fs.rmSync(tmpBase, { recursive: true, force: true }); } catch (_) {}
    }
  }

  const afterVersion = getLocalVersion();
  try {
    const prevDeps = JSON.stringify(JSON.parse(prevPkgRaw).dependencies || {});
    const nextDeps = JSON.stringify(JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8')).dependencies || {});
    if (prevDeps !== nextDeps) {
      logger.info('updater', 'Dependencies changed, running npm install --omit=dev...');
      const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
      await execAsync(npmCmd, ['install', '--omit=dev'], { timeout: 120000 });
    }
  } catch (err) {
    logger.warn('updater', 'Dependency sync warning: ' + err.message);
  }

  cachedCheck = null;
  logger.info('updater', `Updated Mavity from v${beforeVersion} to v${afterVersion}`);
  return {
    ok: true,
    beforeVersion,
    afterVersion,
    updated: compareSemver(afterVersion, beforeVersion) > 0
  };
}

module.exports = {
  getLocalVersion,
  compareSemver,
  checkForUpdates,
  applyUpdate
};
