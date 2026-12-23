'use strict';

const http = require('http');
const { EventEmitter } = require('events');

let WSImpl;
try {
  WSImpl = require('ws');
} catch (_) {
  WSImpl = globalThis.WebSocket;
}

/**
 * Fetch JSON from a local HTTP endpoint.
 */
function httpGetJson(url, timeoutMs = 3000) {
  return new Promise((resolve, reject) => {
    const req = http.get(url, { timeout: timeoutMs }, (res) => {
      if (res.statusCode !== 200) {
        res.resume();
        return reject(new Error(`HTTP ${res.statusCode} from ${url}`));
      }
      let raw = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { raw += chunk; });
      res.on('end', () => {
        try {
          resolve(JSON.parse(raw));
        } catch (err) {
          reject(new Error(`Invalid JSON from ${url}: ${err.message}`));
        }
      });
    });

    req.on('timeout', () => {
      req.destroy(new Error(`Timeout after ${timeoutMs}ms requesting ${url}`));
    });
    req.on('error', reject);
  });
}

/**
 * Select the Antigravity main window target from CDP /json/list.
 * Excludes iframes, plugin views, devtools, and data: splash/blank pages.
 */
function selectMainTarget(targets, titleMatch = 'Antigravity') {
  if (!Array.isArray(targets)) return null;

  const candidates = targets.filter((t) => {
    if (!t || t.type !== 'page' || !t.webSocketDebuggerUrl) return false;
    const url = String(t.url || '');
    if (
      url.startsWith('data:') ||
      url.startsWith('devtools://') ||
      url.startsWith('chrome-extension://') ||
      url.startsWith('plugin://') ||
      url === 'about:blank'
    ) {
      return false;
    }
    return true;
  });

  if (candidates.length === 0) return null;

  const lowerMatch = String(titleMatch || 'Antigravity').toLowerCase();

  // Priority 1: localhost/127.0.0.1 page whose title contains targetTitleMatch
  const exactLocal = candidates.find((t) => {
    const url = String(t.url || '');
    const title = String(t.title || '').toLowerCase();
    const isLocal = url.startsWith('http://127.0.0.1:') || url.startsWith('http://localhost:');
    return isLocal && title.includes(lowerMatch);
  });
  if (exactLocal) return exactLocal;

  // Priority 2: any page whose title contains targetTitleMatch
  const byTitle = candidates.find((t) =>
    String(t.title || '').toLowerCase().includes(lowerMatch)
  );
  if (byTitle) return byTitle;

  // Priority 3: localhost/127.0.0.1 page only (never attach to unrelated Electron apps like app://obsidian.md)
  const anyLocal = candidates.find((t) => {
    const url = String(t.url || '');
    return url.startsWith('http://127.0.0.1:') || url.startsWith('http://localhost:');
  });
  return anyLocal || null;
}

class CDPClient extends EventEmitter {
  constructor(cdpConfig = {}) {
    super();
    this.host = cdpConfig.host || '127.0.0.1';
    this.port = cdpConfig.port || 9222;
    this.autoProbePorts = Array.isArray(cdpConfig.autoProbePorts)
      ? cdpConfig.autoProbePorts
      : [this.port];
    this.targetTitleMatch = cdpConfig.targetTitleMatch || 'Antigravity';

    this.ws = null;
    this.target = null;
    this.activePort = null;
    this.nextId = 1;
    this.pending = new Map();
    this.connected = false;
  }

  /**
   * Discover an active Antigravity CDP target across configured ports.
   */
  async discoverTarget() {
    const ports = Array.from(new Set([this.port, ...this.autoProbePorts]));
    let lastError = null;

    for (const port of ports) {
      const url = `http://${this.host}:${port}/json/list`;
      try {
        const targets = await httpGetJson(url, 2500);
        const target = selectMainTarget(targets, this.targetTitleMatch);
        if (target) {
          return { target, port, allTargets: targets };
        }
        lastError = new Error(
          `CDP responded on port ${port}, but no Antigravity main page target was found (${targets.length} targets inspected).`
        );
      } catch (err) {
        lastError = err;
      }
    }

    throw lastError || new Error(`Unable to reach CDP on ports: ${ports.join(', ')}`);
  }

  /**
   * Connect to the discovered Antigravity page via WebSocket.
   */
  async connect() {
    if (!WSImpl) {
      throw new Error(
        'No WebSocket implementation found. Please run `npm install` to install `ws` or use Node.js >= 22.'
      );
    }

    const { target, port } = await this.discoverTarget();
    this.target = target;
    this.activePort = port;

    return new Promise((resolve, reject) => {
      const ws = new WSImpl(target.webSocketDebuggerUrl);
      this.ws = ws;
      let settled = false;

      const onOpen = () => {
        settled = true;
        this.connected = true;
        this.emit('open', { target, port });
        resolve({ target, port });
      };

      const onMessage = (rawData) => {
        const text = typeof rawData === 'string'
          ? rawData
          : rawData && rawData.data !== undefined
            ? String(rawData.data)
            : rawData.toString('utf8');

        let msg;
        try {
          msg = JSON.parse(text);
        } catch (_) {
          return;
        }

        if (msg.id !== undefined && this.pending.has(msg.id)) {
          const { resolve: res, reject: rej, timer } = this.pending.get(msg.id);
          clearTimeout(timer);
          this.pending.delete(msg.id);
          if (msg.error) {
            rej(new Error(`CDP Error (${msg.error.code}): ${msg.error.message}`));
          } else {
            res(msg.result);
          }
        } else if (msg.method) {
          this.emit('cdp-event', msg);
        }
      };

      const onError = (err) => {
        const error = err instanceof Error ? err : new Error(err?.message || 'WebSocket error');
        if (!settled) {
          settled = true;
          reject(error);
        } else {
          this.emit('error', error);
        }
      };

      const onClose = (code, reason) => {
        const wasConnected = this.connected;
        this.connected = false;
        this._rejectAllPending(new Error('CDP WebSocket closed'));
        if (!settled) {
          settled = true;
          reject(new Error(`CDP WebSocket closed before opening (code=${code})`));
        } else if (wasConnected) {
          this.emit('close', { code, reason: reason ? String(reason) : '' });
        }
      };

      if (typeof ws.on === 'function') {
        ws.on('open', onOpen);
        ws.on('message', onMessage);
        ws.on('error', onError);
        ws.on('close', onClose);
      } else {
        ws.addEventListener('open', onOpen);
        ws.addEventListener('message', onMessage);
        ws.addEventListener('error', onError);
        ws.addEventListener('close', (ev) => onClose(ev.code, ev.reason));
      }
    });
  }

  /**
   * Send a raw CDP command.
   */
  send(method, params = {}, timeoutMs = 15000) {
    if (!this.connected || !this.ws) {
      return Promise.reject(new Error('CDPClient is not connected'));
    }

    const id = this.nextId++;
    const payload = JSON.stringify({ id, method, params });

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP command "${method}" timed out after ${timeoutMs}ms`));
      }, timeoutMs);

      this.pending.set(id, { resolve, reject, timer });
      try {
        this.ws.send(payload);
      } catch (err) {
        clearTimeout(timer);
        this.pending.delete(id);
        reject(err);
      }
    });
  }

  /**
   * Execute JS in the target page via Runtime.evaluate.
   */
  async evaluate(expression, options = {}) {
    const result = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: options.awaitPromise !== false,
      returnByValue: options.returnByValue !== false,
      userGesture: Boolean(options.userGesture)
    }, options.timeoutMs || 15000);

    if (result && result.exceptionDetails) {
      const details = result.exceptionDetails;
      const desc =
        (details.exception && details.exception.description) ||
        details.text ||
        'Unknown runtime exception';
      throw new Error(`Page evaluation error: ${desc}`);
    }

    return result && result.result ? result.result.value : undefined;
  }

  _rejectAllPending(err) {
    for (const { reject, timer } of this.pending.values()) {
      clearTimeout(timer);
      reject(err);
    }
    this.pending.clear();
  }

  close() {
    this.connected = false;
    this._rejectAllPending(new Error('CDPClient closed'));
    if (this.ws) {
      try {
        this.ws.close();
      } catch (_) {}
      this.ws = null;
    }
  }
}

module.exports = {
  CDPClient,
  selectMainTarget,
  httpGetJson
};
