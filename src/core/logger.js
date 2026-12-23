/**
 * Mavity — A modular enhancement toolkit for Antigravity
 * Copyright (c) 2026 凯风 / kaifeng (Skye-K). All Rights Reserved.
 * Licensed under Mavity Personal Non-Commercial License. See LICENSE file.
 */

'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');

const ROOT_DIR = path.resolve(__dirname, '..', '..');
const LOGS_DIR = path.join(ROOT_DIR, 'logs');
const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB per file
const KEEP_DAYS = 7;

const LEVEL_WEIGHT = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40
};

function pad2(n) { return String(n).padStart(2, '0'); }
function pad3(n) { return String(n).padStart(3, '0'); }

function localDateStr(d = new Date()) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function localTimestamp(d = new Date()) {
  return `${localDateStr(d)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}.${pad3(d.getMilliseconds())}`;
}

/**
 * Redact sensitive credentials/tokens so users can safely attach logs to GitHub Issues.
 */
function sanitizeText(input) {
  let s = String(input == null ? '' : input);
  s = s.replace(/(appPassword|password|token|authorization|csrf)["']?\s*[:=]\s*["']?[^\s"',;}]+/gi, '$1=[REDACTED]');
  s = s.replace(/Basic\s+[A-Za-z0-9+/=]{8,}/g, 'Basic [REDACTED]');
  s = s.replace(/Bearer\s+[A-Za-z0-9._-]{8,}/g, 'Bearer [REDACTED]');
  return s;
}

class MavityLogger {
  constructor(opts = {}) {
    this.logsDir = opts.logsDir || LOGS_DIR;
    this.minLevel = LEVEL_WEIGHT[String(opts.level || 'info').toLowerCase()] || LEVEL_WEIGHT.info;
    this.echoConsole = opts.echoConsole !== false;
    this.ringBuffer = [];
    this.maxRing = 300;
    this._prunedToday = '';
    this._ensureDir();
  }

  _ensureDir() {
    try {
      fs.mkdirSync(this.logsDir, { recursive: true });
    } catch (_) {}
  }

  getCurrentLogFile() {
    return path.join(this.logsDir, `mavity-${localDateStr()}.log`);
  }

  _pruneOldLogs() {
    const today = localDateStr();
    if (this._prunedToday === today) return;
    this._prunedToday = today;
    try {
      const cutoff = Date.now() - KEEP_DAYS * 24 * 3600 * 1000;
      for (const name of fs.readdirSync(this.logsDir)) {
        if (!/^mavity-.*\.log$/i.test(name)) continue;
        const full = path.join(this.logsDir, name);
        const st = fs.statSync(full);
        if (st.isFile() && st.mtimeMs < cutoff) {
          fs.unlinkSync(full);
        }
      }
    } catch (_) {}
  }

  _rotateIfNeeded(filePath) {
    try {
      if (!fs.existsSync(filePath)) return;
      const st = fs.statSync(filePath);
      if (st.size >= MAX_FILE_BYTES) {
        const backup = filePath.replace(/\.log$/i, '.prev.log');
        try { if (fs.existsSync(backup)) fs.unlinkSync(backup); } catch (_) {}
        fs.renameSync(filePath, backup);
      }
    } catch (_) {}
  }

  write(level, scope, message, meta) {
    const lvl = String(level || 'info').toLowerCase();
    const weight = LEVEL_WEIGHT[lvl] || LEVEL_WEIGHT.info;
    if (weight < this.minLevel) return;

    const cleanMsg = sanitizeText(message);
    let metaStr = '';
    if (meta !== undefined && meta !== null && meta !== '') {
      try {
        metaStr = ' | ' + sanitizeText(typeof meta === 'string' ? meta : JSON.stringify(meta));
      } catch (_) {}
    }

    const line = `[${localTimestamp()}] [${lvl.toUpperCase()}] [${scope || 'core'}] ${cleanMsg}${metaStr}`;
    this.ringBuffer.push(line);
    if (this.ringBuffer.length > this.maxRing) {
      this.ringBuffer.shift();
    }

    if (this.echoConsole) {
      if (lvl === 'error') console.error(line);
      else if (lvl === 'warn') console.warn(line);
      else console.log(line);
    }

    try {
      this._ensureDir();
      this._pruneOldLogs();
      const filePath = this.getCurrentLogFile();
      this._rotateIfNeeded(filePath);
      fs.appendFileSync(filePath, line + '\n', 'utf8');
    } catch (_) {}
  }

  debug(scope, msg, meta) { this.write('debug', scope, msg, meta); }
  info(scope, msg, meta) { this.write('info', scope, msg, meta); }
  warn(scope, msg, meta) { this.write('warn', scope, msg, meta); }
  error(scope, msg, meta) { this.write('error', scope, msg, meta); }

  readRecentLines(maxLines = 200) {
    const filePath = this.getCurrentLogFile();
    try {
      if (fs.existsSync(filePath)) {
        const raw = fs.readFileSync(filePath, 'utf8');
        const lines = raw.split(/\r?\n/).filter(Boolean);
        return lines.slice(-maxLines);
      }
    } catch (_) {}
    return this.ringBuffer.slice(-maxLines);
  }

  buildDiagnosticHeader(extra = {}) {
    let pkgVersion = 'unknown';
    try { pkgVersion = require('../../package.json').version || 'unknown'; } catch (_) {}
    return [
      '================================================================',
      `Mavity Diagnostic Report`,
      `Generated : ${localTimestamp()}`,
      `Version   : v${pkgVersion}`,
      `Node.js   : ${process.version}`,
      `Platform  : ${os.platform()} ${os.release()} (${os.arch()})`,
      `Log File  : ${this.getCurrentLogFile()}`,
      ...(extra.cdpPort ? [`CDP Port  : ${extra.cdpPort}`] : []),
      ...(extra.bridgePort ? [`Bridge    : http://127.0.0.1:${extra.bridgePort}`] : []),
      '================================================================'
    ].join('\n');
  }

  installGlobalHandlers() {
    if (this._handlersInstalled) return;
    this._handlersInstalled = true;
    process.on('uncaughtException', (err) => {
      this.error('process', 'Uncaught exception', err && err.stack ? err.stack : String(err));
    });
    process.on('unhandledRejection', (reason) => {
      this.error('process', 'Unhandled rejection', reason && reason.stack ? reason.stack : String(reason));
    });
  }
}

const defaultLogger = new MavityLogger();

module.exports = {
  MavityLogger,
  logger: defaultLogger,
  LOGS_DIR,
  sanitizeText
};
