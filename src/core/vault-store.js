/**
 * Mavity — A modular enhancement toolkit for Antigravity
 * Copyright (c) 2026 凯风 / kaifeng (Skye-K). All Rights Reserved.
 * Licensed under Mavity Personal Non-Commercial License. See LICENSE file.
 */

'use strict';

/**
 * Local OS-encrypted credential vault for Antigravity's embedded browser.
 *
 * - Windows: Windows native DPAPI (DataProtectionScope.CurrentUser) via System.Security.Cryptography.ProtectedData.
 *   Encrypted blobs are bound to the current Windows login user and cannot be decrypted on another machine/account.
 * - macOS / Linux: AES-256-GCM using a 0600-permissioned random key stored in data/.vault.key.
 *
 * Plaintext passwords are NEVER written to disk and NEVER returned by list().
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const ROOT_DIR = path.resolve(__dirname, '..', '..');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const VAULT_FILE = path.join(DATA_DIR, 'browser-vault.enc.json');
const FALLBACK_KEY_FILE = path.join(DATA_DIR, '.vault.key');

let memoryCache = null;

function ensureDataDir() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

function normalizeDomain(raw) {
  let s = String(raw || '').trim().toLowerCase();
  if (!s) return '';
  if (/^https?:\/\//.test(s)) {
    try {
      s = new URL(s).hostname.toLowerCase();
    } catch (_) {}
  } else {
    s = s.split('/')[0].split(':')[0];
  }
  return s.replace(/^\.+|\.+$/g, '');
}

function domainMatches(entryDomain, pageHost) {
  const ed = normalizeDomain(entryDomain);
  const ph = normalizeDomain(pageHost);
  if (!ed || !ph) return false;
  return ph === ed || ph.endsWith('.' + ed);
}

function protectWindowsDpapi(plainText) {
  const b64In = Buffer.from(plainText, 'utf8').toString('base64');
  const script =
    'Add-Type -AssemblyName System.Security; ' +
    '$b = [Convert]::FromBase64String([Console]::In.ReadToEnd().Trim()); ' +
    '$p = [System.Security.Cryptography.ProtectedData]::Protect($b, $null, [System.Security.Cryptography.DataProtectionScope]::CurrentUser); ' +
    '[Console]::Out.Write([Convert]::ToBase64String($p))';
  const out = execFileSync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-Command', script],
    { input: b64In, encoding: 'utf8', windowsHide: true, timeout: 10000 }
  );
  return String(out || '').trim();
}

function unprotectWindowsDpapi(cipherB64) {
  const script =
    'Add-Type -AssemblyName System.Security; ' +
    '$c = [Convert]::FromBase64String([Console]::In.ReadToEnd().Trim()); ' +
    '$p = [System.Security.Cryptography.ProtectedData]::Unprotect($c, $null, [System.Security.Cryptography.DataProtectionScope]::CurrentUser); ' +
    '[Console]::Out.Write([Convert]::ToBase64String($p))';
  const out = execFileSync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-Command', script],
    { input: String(cipherB64 || '').trim(), encoding: 'utf8', windowsHide: true, timeout: 10000 }
  );
  return Buffer.from(String(out || '').trim(), 'base64').toString('utf8');
}

function getOrCreateFallbackKey() {
  ensureDataDir();
  if (fs.existsSync(FALLBACK_KEY_FILE)) {
    const buf = Buffer.from(fs.readFileSync(FALLBACK_KEY_FILE, 'utf8').trim(), 'hex');
    if (buf.length === 32) return buf;
  }
  const key = crypto.randomBytes(32);
  fs.writeFileSync(FALLBACK_KEY_FILE, key.toString('hex'), { mode: 0o600 });
  return key;
}

function encryptPayload(plainJson) {
  if (process.platform === 'win32') {
    return {
      version: 1,
      engine: 'win-dpapi',
      cipher: protectWindowsDpapi(plainJson)
    };
  }
  const key = getOrCreateFallbackKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([cipher.update(plainJson, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    version: 1,
    engine: 'aes-256-gcm',
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    cipher: enc.toString('base64')
  };
}

function decryptPayload(envelope) {
  if (!envelope || typeof envelope !== 'object' || !envelope.cipher) return [];
  let plain = '';
  if (envelope.engine === 'win-dpapi') {
    plain = unprotectWindowsDpapi(envelope.cipher);
  } else if (envelope.engine === 'aes-256-gcm') {
    const key = getOrCreateFallbackKey();
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(envelope.iv, 'base64'));
    decipher.setAuthTag(Buffer.from(envelope.tag, 'base64'));
    plain = Buffer.concat([
      decipher.update(Buffer.from(envelope.cipher, 'base64')),
      decipher.final()
    ]).toString('utf8');
  } else {
    throw new Error('Unsupported vault encryption engine: ' + envelope.engine);
  }
  const parsed = JSON.parse(plain);
  return Array.isArray(parsed) ? parsed : [];
}

function loadEntries() {
  if (Array.isArray(memoryCache)) return memoryCache;
  if (!fs.existsSync(VAULT_FILE)) {
    memoryCache = [];
    return memoryCache;
  }
  const raw = JSON.parse(fs.readFileSync(VAULT_FILE, 'utf8'));
  memoryCache = decryptPayload(raw);
  return memoryCache;
}

function persistEntries(entries) {
  ensureDataDir();
  const envelope = encryptPayload(JSON.stringify(entries));
  const tmpFile = VAULT_FILE + '.tmp';
  fs.writeFileSync(tmpFile, JSON.stringify(envelope, null, 2), 'utf8');
  fs.renameSync(tmpFile, VAULT_FILE);
  memoryCache = entries;
}

function listSanitized(filterHost = '') {
  const entries = loadEntries();
  const host = normalizeDomain(filterHost);
  return entries.map((e) => ({
    id: e.id,
    domain: e.domain,
    label: e.label || '',
    username: e.username || '',
    hasPassword: Boolean(e.password),
    matchesCurrent: host ? domainMatches(e.domain, host) : false,
    updatedAt: e.updatedAt || 0
  }));
}

function upsertEntry({ id, domain, label, username, password }) {
  const cleanDomain = normalizeDomain(domain);
  const cleanUser = String(username || '').trim();
  if (!cleanDomain) throw new Error('Domain is required');
  if (!cleanUser && !password) throw new Error('Username or password is required');

  const entries = loadEntries().slice();
  const now = Date.now();

  let idx = -1;
  if (id) {
    idx = entries.findIndex((e) => e.id === id);
  }
  if (idx === -1) {
    idx = entries.findIndex((e) => e.domain === cleanDomain && e.username === cleanUser);
  }

  if (idx >= 0) {
    const prev = entries[idx];
    entries[idx] = {
      id: prev.id,
      domain: cleanDomain,
      label: label !== undefined ? String(label).trim() : (prev.label || ''),
      username: cleanUser,
      password: (password !== undefined && password !== '') ? String(password) : prev.password,
      updatedAt: now
    };
  } else {
    entries.unshift({
      id: 'v_' + crypto.randomBytes(6).toString('hex'),
      domain: cleanDomain,
      label: String(label || '').trim(),
      username: cleanUser,
      password: String(password || ''),
      updatedAt: now
    });
  }

  persistEntries(entries);
  return entries[idx >= 0 ? idx : 0].id;
}

function deleteEntry(id) {
  const entries = loadEntries();
  const next = entries.filter((e) => e.id !== id);
  if (next.length === entries.length) return false;
  persistEntries(next);
  return true;
}

function getSecretById(id) {
  const entries = loadEntries();
  return entries.find((e) => e.id === id) || null;
}

function getEngineName() {
  return process.platform === 'win32' ? 'Windows DPAPI' : 'AES-256-GCM';
}

module.exports = {
  normalizeDomain,
  domainMatches,
  listSanitized,
  upsertEntry,
  deleteEntry,
  getSecretById,
  getEngineName
};
