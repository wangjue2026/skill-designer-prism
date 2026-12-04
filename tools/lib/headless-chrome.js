'use strict';

/**
 * 织雨 · 统一安全无头 Chrome 基座 (tools/lib/headless-chrome.js)
 *
 * 供 visual-measure.js / demo-smoke.js 共用：
 *   1. 按零钥匙串弹窗优先级探测浏览器：chromium_headless_shell → 系统正规 Chrome/Edge/Chromium（禁裸启 Chrome for Testing）；
 *   2. 支持复用外部已开的 9222（或 CDP_PORT），未开时自动拉起临时无头 Chrome，用完自动清理 /tmp；
 *   3. 统一携带 --use-mock-keychain --password-store=basic，杜绝 macOS 钥匙串弹窗卡死；
 *   4. Fail-Closed：无可用浏览器或启动超时时明确抛出错误，由调用方阻断准出（绝不静默 exit 0）。
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');

function findInDir(dir, maxDepth, predicate, depth = 0) {
  if (depth > maxDepth || !fs.existsSync(dir)) return [];
  let hits = [];
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return []; }
  for (const ent of entries) {
    const full = path.join(dir, ent.name);
    if (ent.isFile() && predicate(ent.name, full)) hits.push(full);
    else if (ent.isDirectory() && depth < maxDepth) {
      hits = hits.concat(findInDir(full, maxDepth, predicate, depth + 1));
    }
  }
  return hits;
}

function isExecutable(p) {
  try { fs.accessSync(p, fs.constants.X_OK); return true; } catch { return false; }
}

function findSafeBrowser() {
  if (process.env.CHROME_PATH && isExecutable(process.env.CHROME_PATH) && !/Chrome for Testing/i.test(process.env.CHROME_PATH)) {
    const isShell = /headless[_-]shell/i.test(path.basename(process.env.CHROME_PATH));
    return { kind: isShell ? 'headless_shell' : 'system_browser', bin: process.env.CHROME_PATH };
  }

  // 优先级 1：Playwright 缓存中的 chromium_headless_shell（不碰 macOS Keychain）
  const home = os.homedir();
  const cacheDirs = [
    path.join(home, 'Library', 'Caches', 'ms-playwright'),
    path.join(home, '.cache', 'ms-playwright'),
  ];
  for (const d of cacheDirs) {
    const shells = findInDir(d, 4, (name, full) =>
      (name === 'chrome-headless-shell' || name === 'headless_shell') && isExecutable(full)
    ).sort().reverse();
    if (shells.length) return { kind: 'headless_shell', bin: shells[0] };
  }

  // 优先级 2：系统正规签名浏览器
  const sysBins = [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ];
  for (const b of sysBins) {
    if (isExecutable(b) && !/Chrome for Testing/i.test(b)) {
      return { kind: 'system_browser', bin: b };
    }
  }
  return null;
}

function httpGetJson(url, timeoutMs = 2000) {
  return new Promise((resolve, reject) => {
    const req = http.get(url, (res) => {
      if (res.statusCode && res.statusCode >= 400) {
        res.resume();
        return reject(new Error(`HTTP ${res.statusCode}`));
      }
      let data = '';
      res.on('data', (c) => { data += c; });
      res.on('end', () => {
        try { resolve(JSON.parse(data)); } catch (e) { reject(e); }
      });
    });
    req.on('error', reject);
    req.setTimeout(timeoutMs, () => { req.destroy(new Error('timeout')); });
  });
}

async function isPortAlive(port) {
  try {
    await httpGetJson(`http://127.0.0.1:${port}/json/version`, 800);
    return true;
  } catch {
    return false;
  }
}

async function waitForPageTarget(port, timeoutMs = 8000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const list = await httpGetJson(`http://127.0.0.1:${port}/json/list`, 1000);
      const page = Array.isArray(list) && list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
      if (page) return page;
    } catch (_) {}
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`CDP 启动超时（端口 ${port}，可能被沙箱禁止本地监听或浏览器启动异常）`);
}

function connectCdp(wsUrl) {
  return new Promise((resolve, reject) => {
    if (typeof WebSocket === 'undefined') {
      return reject(new Error('当前 Node 版本无全局 WebSocket（需 Node 22+）'));
    }
    const ws = new WebSocket(wsUrl);
    let seq = 0;
    const pending = new Map();
    const listeners = [];
    ws.addEventListener('open', () => {
      resolve({
        send(method, params) {
          return new Promise((res, rej) => {
            const id = ++seq;
            pending.set(id, { res, rej });
            ws.send(JSON.stringify({ id, method, params: params || {} }));
          });
        },
        onEvent(fn) { listeners.push(fn); },
        close() { try { ws.close(); } catch (_) {} },
      });
    });
    ws.addEventListener('message', (ev) => {
      let msg;
      try { msg = JSON.parse(String(ev.data)); } catch { return; }
      if (msg.id && pending.has(msg.id)) {
        const { res, rej } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) rej(new Error(msg.error.message || JSON.stringify(msg.error)));
        else res(msg.result);
      } else if (msg.method) {
        listeners.forEach((fn) => fn(msg));
      }
    });
    ws.addEventListener('error', (e) => reject(new Error(e.message || 'CDP WebSocket 连接失败')));
  });
}

async function launchHeadless(opts = {}) {
  const found = findSafeBrowser();
  if (!found) {
    throw new Error('未检测到安全无头浏览器（chromium_headless_shell 或系统正规 Chrome/Edge）');
  }
  const port = opts.port || (19222 + Math.floor(Math.random() * 2000));
  const tmpDir = path.join(os.tmpdir(), `prism-headless-${process.pid}-${Date.now()}`);
  const args = [
    ...(found.kind === 'system_browser' ? ['--headless=new'] : []),
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    '--use-mock-keychain',
    '--password-store=basic',
    '--disable-sync',
    '--disable-extensions',
    '--no-sandbox',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${tmpDir}`,
    `--window-size=${opts.width || 1440},${opts.height || 900}`,
    'about:blank',
  ];

  const proc = spawn(found.bin, args, { stdio: 'ignore' });
  let closed = false;
  const close = async () => {
    if (closed) return;
    closed = true;
    try { proc.kill('SIGKILL'); } catch (_) {}
    await new Promise((r) => setTimeout(r, 100));
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (_) {}
  };

  try {
    const target = await waitForPageTarget(port, opts.timeoutMs || 8000);
    return {
      port,
      baseUrl: `http://127.0.0.1:${port}`,
      kind: found.kind,
      bin: found.bin,
      reused: false,
      target,
      close,
    };
  } catch (err) {
    await close();
    throw err;
  }
}

async function acquireCdpSession(opts = {}) {
  const reusePort = opts.reusePort || process.env.CDP_PORT || '9222';
  if (reusePort && (await isPortAlive(reusePort))) {
    const list = await httpGetJson(`http://127.0.0.1:${reusePort}/json/list`, 1500);
    const target = Array.isArray(list) ? list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl) : null;
    return {
      port: reusePort,
      baseUrl: `http://127.0.0.1:${reusePort}`,
      reused: true,
      target,
      close: async () => {},
    };
  }
  return await launchHeadless(opts);
}

module.exports = {
  findSafeBrowser,
  httpGetJson,
  isPortAlive,
  waitForPageTarget,
  connectCdp,
  launchHeadless,
  acquireCdpSession,
};
