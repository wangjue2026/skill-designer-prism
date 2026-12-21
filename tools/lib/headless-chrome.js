'use strict';

/**
 * 织雨 · 统一安全无头 Chrome 基座 (tools/lib/headless-chrome.js)
 *
 * 供 visual-measure.js / demo-smoke.js / viz-ref.js 共用：
 *   1. 按零钥匙串弹窗优先级探测浏览器：chromium_headless_shell → 系统正规 Chrome/Edge/Chromium（禁裸启 Chrome for Testing）；
 *   2. 默认采用 --remote-debugging-pipe（FD 3/4 管道通信，零本地 TCP 端口监听、零 Node 22 WebSocket 依赖、100% 穿透 Claude Code / Codex / Antigravity 严格沙箱，杜绝 9222 端口冲突）；
 *   3. 兼容复用外部已开的 9222（或 CDP_PORT）WebSocket 通道，用完自动清理 /tmp；
 *   4. 统一携带 --use-mock-keychain --password-store=basic，杜绝 macOS 钥匙串弹窗卡死；
 *   5. Fail-Closed：无可用浏览器或启动超时时明确抛出错误，由调用方阻断准出（绝不静默 exit 0）。
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const net = require('net');
const { spawn } = require('child_process');
const frierenBootstrap = (() => {
  try { return require('../frieren-bootstrap'); } catch { return null; }
})();

const SANDBOX_GUIDANCE = [
  '【跨 Agent 沙箱提权指引】宿主 Agent 安全沙箱可能拦截了本地无头浏览器进程派生或端口/IPC 绑定。',
  '  1) 严禁添加 --no-measure 或 --no-visual 跳过量测（Fail-Closed 铁律会直接阻断准出）；',
  '  2) 请对当前门禁命令申请脱离沙箱提权执行（Claude Code / CodeBuddy 设 dangerouslyDisableSandbox: true，Codex 设 sandbox_permissions: "require_escalated"），或请用户在宿主设置中放行本地 Chrome 执行后重跑。',
].join('\n');

function pickFreePort(preferredPort = 0) {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', (err) => {
      if (preferredPort !== 0) {
        // 首选端口被占用（EADDRINUSE），自动回退由 OS 分配动态空闲端口
        pickFreePort(0).then(resolve, reject);
      } else {
        reject(err);
      }
    });
    srv.listen(preferredPort, '127.0.0.1', () => {
      const addr = srv.address();
      const port = addr && typeof addr === 'object' ? addr.port : preferredPort;
      srv.close(() => resolve(port));
    });
  });
}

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
  if (process.env.CHROME_PATH) {
    if (/Chrome for Testing/i.test(process.env.CHROME_PATH)) {
      throw new Error(`禁止使用未签名钥匙串敏感的 Google Chrome for Testing: ${process.env.CHROME_PATH}`);
    }
    if (!isExecutable(process.env.CHROME_PATH)) {
      throw new Error(`指定的 CHROME_PATH 不可执行或被宿主沙箱阻断访问（${process.env.CHROME_PATH}）\n${SANDBOX_GUIDANCE}`);
    }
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

  // 优先级 3：Linux 容器中已由 frieren-bootstrap.js 解压就绪的 @sparticuz/chromium（$TMPDIR/chromium）
  if (frierenBootstrap && typeof frierenBootstrap.findExistingFrierenBrowser === 'function') {
    const frierenBin = frierenBootstrap.findExistingFrierenBrowser();
    if (frierenBin) {
      return { kind: 'frieren_chromium', bin: frierenBin };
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
    const info = await httpGetJson(`http://127.0.0.1:${port}/json/version`, 800);
    // 严格核验确为 CDP 浏览器端点（含 Browser 或 webSocketDebuggerUrl），防止 9222 被其他本地 HTTP 服务占用时误连报错
    return !!(info && typeof info === 'object' && (info.Browser || info.webSocketDebuggerUrl));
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
  throw new Error(`CDP 启动超时（端口 ${port}，可能被宿主沙箱禁止本地 TCP 监听；建议改用默认 pipe 通道或脱离沙箱执行）`);
}

function createWaitEvent(addListenerFn, removeListenerFn) {
  return function waitEvent(method, timeoutMs = 5000) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        removeListenerFn(handler);
        reject(new Error(`等待事件 ${method} 超时`));
      }, timeoutMs);
      function handler(msg) {
        if (msg && msg.method === method) {
          clearTimeout(timer);
          removeListenerFn(handler);
          resolve(msg.params || {});
        }
      }
      addListenerFn(handler);
    });
  };
}

function connectCdp(wsUrlOrPipe) {
  // 若传入的是 pipe 会话句柄，包装一层独立监听器生命周期（close 仅解绑本轮监听器，不杀底层进程）
  if (wsUrlOrPipe && typeof wsUrlOrPipe === 'object' && typeof wsUrlOrPipe.send === 'function') {
    const scopedListeners = new Set();
    const masterHandler = (msg) => {
      scopedListeners.forEach((fn) => { try { fn(msg); } catch (_) {} });
    };
    wsUrlOrPipe._addRawListener(masterHandler);
    const onEvent = (fn) => { scopedListeners.add(fn); };
    const offEvent = (fn) => { scopedListeners.delete(fn); };
    return Promise.resolve({
      send: (method, params) => wsUrlOrPipe.send(method, params),
      onEvent,
      waitEvent: createWaitEvent(onEvent, offEvent),
      close() {
        scopedListeners.clear();
        wsUrlOrPipe._removeRawListener(masterHandler);
      },
    });
  }

  return new Promise((resolve, reject) => {
    if (typeof WebSocket === 'undefined') {
      return reject(new Error('当前 Node 版本无全局 WebSocket（外部端口连接需 Node 22+，或改用默认无端口 pipe 模式）'));
    }
    const ws = new WebSocket(wsUrlOrPipe);
    let seq = 0;
    const pending = new Map();
    const listeners = new Set();
    const onEvent = (fn) => { listeners.add(fn); };
    const offEvent = (fn) => { listeners.delete(fn); };
    ws.addEventListener('open', () => {
      resolve({
        send(method, params) {
          return new Promise((res, rej) => {
            const id = ++seq;
            pending.set(id, { res, rej });
            ws.send(JSON.stringify({ id, method, params: params || {} }));
          });
        },
        onEvent,
        waitEvent: createWaitEvent(onEvent, offEvent),
        close() { listeners.clear(); try { ws.close(); } catch (_) {} },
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

function createPipeCdp(proc) {
  const writer = proc.stdio[3];
  const reader = proc.stdio[4];
  let seq = 0;
  let buf = '';
  const pending = new Map();
  const rawListeners = new Set();

  reader.on('data', (chunk) => {
    buf += chunk.toString('utf8');
    const parts = buf.split('\0');
    buf = parts.pop();
    for (const raw of parts) {
      if (!raw) continue;
      let msg;
      try { msg = JSON.parse(raw); } catch { continue; }
      if (msg.id && pending.has(msg.id)) {
        const { res, rej } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) rej(new Error(msg.error.message || JSON.stringify(msg.error)));
        else res(msg.result);
      } else if (msg.method) {
        rawListeners.forEach((fn) => { try { fn(msg); } catch (_) {} });
      }
    }
  });

  const rejectAll = (err) => {
    for (const [, p] of pending) p.rej(err);
    pending.clear();
  };
  reader.on('error', (e) => rejectAll(e));
  proc.on('exit', () => rejectAll(new Error('无头浏览器进程已退出')));

  const rawSend = (method, params, sessionId) => new Promise((res, rej) => {
    const id = ++seq;
    pending.set(id, { res, rej });
    const payload = { id, method, params: params || {} };
    if (sessionId) payload.sessionId = sessionId;
    try {
      writer.write(JSON.stringify(payload) + '\0');
    } catch (e) {
      pending.delete(id);
      rej(e);
    }
  });

  return {
    rawSend,
    bindSession(sessionId) {
      const sessionListeners = new Set();
      rawListeners.add((msg) => {
        if (!msg.sessionId || msg.sessionId === sessionId) {
          sessionListeners.forEach((fn) => fn(msg));
        }
      });
      return {
        isPipe: true,
        sessionId,
        send: (method, params) => rawSend(method, params, sessionId),
        _addRawListener: (fn) => sessionListeners.add(fn),
        _removeRawListener: (fn) => sessionListeners.delete(fn),
      };
    },
  };
}

async function launchHeadless(opts = {}) {
  const o = typeof opts === 'number' ? { port: opts } : (opts || {});
  let found = findSafeBrowser();
  // 若显式标记处于 Frieren 沙箱平台且本机无可用浏览器（且用户未显式传入坏的 CHROME_PATH），自动自举 @sparticuz/chromium
  if (!found && !process.env.CHROME_PATH && frierenBootstrap && frierenBootstrap.isFrierenEnv()) {
    const prep = await frierenBootstrap.prepareFrierenBrowser({ workspace: process.cwd() });
    if (prep && prep.executablePath && isExecutable(prep.executablePath)) {
      found = { kind: 'frieren_chromium', bin: prep.executablePath };
    }
  }
  if (!found) {
    throw new Error('未检测到安全无头浏览器（chromium_headless_shell 或系统正规 Chrome/Edge）');
  }

  const width = o.width || 1440;
  const height = o.height || 900;
  const timeoutMs = o.timeoutMs || 8000;
  let tmpBase = os.tmpdir();
  try {
    fs.accessSync(tmpBase, fs.constants.W_OK);
  } catch {
    tmpBase = path.join(process.cwd(), 'browser-tmp', 'runtime');
    fs.mkdirSync(tmpBase, { recursive: true });
  }
  const tmpDir = path.join(tmpBase, `prism-headless-${process.pid}-${Date.now()}-${Math.floor(Math.random() * 1000)}`);
  const usePort = o.transport === 'port';
  const isLinux = process.platform === 'linux';

  const baseArgs = [
    ...(found.kind === 'headless_shell' ? ['--headless'] : ['--headless=new']),
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    '--use-mock-keychain',
    '--password-store=basic',
    '--disable-sync',
    '--disable-extensions',
    '--no-sandbox',
    ...(isLinux ? ['--disable-setuid-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none'] : []),
    `--user-data-dir=${tmpDir}`,
    `--window-size=${width},${height}`,
  ];

  const spawnEnv = isLinux && !process.env.FONTCONFIG_PATH && fs.existsSync('/etc/fonts')
    ? Object.assign({}, process.env, { FONTCONFIG_PATH: '/etc/fonts' })
    : process.env;

  const tryLaunchPipe = async () => {
    const pipeDir = `${tmpDir}-pipe`;
    const args = [...baseArgs.filter((a) => !a.startsWith('--user-data-dir=')), `--user-data-dir=${pipeDir}`, '--remote-debugging-pipe', 'about:blank'];
    let stderrBuf = '';
    const proc = spawn(found.bin, args, { stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'], env: spawnEnv });
    if (proc.stderr) {
      proc.stderr.on('data', (c) => { if (stderrBuf.length < 1200) stderrBuf += c.toString('utf8'); });
    }
    let closed = false;
    const close = async () => {
      if (closed) return;
      closed = true;
      try { proc.kill('SIGKILL'); } catch (_) {}
      await new Promise((r) => setTimeout(r, 80));
      try { fs.rmSync(pipeDir, { recursive: true, force: true }); } catch (_) {}
    };

    try {
      const pipe = createPipeCdp(proc);
      const start = Date.now();
      let pageTarget = null;
      while (Date.now() - start < timeoutMs) {
        const { targetInfos } = await pipe.rawSend('Target.getTargets');
        pageTarget = Array.isArray(targetInfos) && targetInfos.find((t) => t.type === 'page');
        if (pageTarget) break;
        await new Promise((r) => setTimeout(r, 80));
      }
      if (!pageTarget) {
        const created = await pipe.rawSend('Target.createTarget', { url: 'about:blank' });
        pageTarget = { targetId: created.targetId, type: 'page', url: 'about:blank' };
      }
      const { sessionId } = await pipe.rawSend('Target.attachToTarget', {
        targetId: pageTarget.targetId,
        flatten: true,
      });
      const pipeHandle = pipe.bindSession(sessionId);
      return {
        kind: found.kind,
        bin: found.bin,
        reused: false,
        transport: 'pipe',
        wsUrl: pipeHandle,
        target: { id: pageTarget.targetId, type: 'page', webSocketDebuggerUrl: pipeHandle },
        close,
        cleanup: close,
      };
    } catch (err) {
      await close();
      const detail = stderrBuf.trim() ? `（stderr: ${stderrBuf.trim().slice(0, 200)}）` : '';
      const wrapped = new Error(`${err.message}${detail}`);
      wrapped.stderr = stderrBuf;
      throw wrapped;
    }
  };

  const tryLaunchPort = async (preferredPort = 0) => {
    let port;
    try {
      port = await pickFreePort(preferredPort);
    } catch (bindErr) {
      throw new Error(`本地回环端口分配被阻断（${bindErr.code || bindErr.message}）\n${SANDBOX_GUIDANCE}`);
    }
    const portDir = `${tmpDir}-p${port}`;
    const args = [...baseArgs.filter((a) => !a.startsWith('--user-data-dir=')), `--user-data-dir=${portDir}`, `--remote-debugging-port=${port}`, 'about:blank'];
    let stderrBuf = '';
    const proc = spawn(found.bin, args, { stdio: ['ignore', 'ignore', 'pipe'], env: spawnEnv });
    if (proc.stderr) {
      proc.stderr.on('data', (c) => { if (stderrBuf.length < 1200) stderrBuf += c.toString('utf8'); });
    }
    let closed = false;
    const close = async () => {
      if (closed) return;
      closed = true;
      try { proc.kill('SIGKILL'); } catch (_) {}
      await new Promise((r) => setTimeout(r, 80));
      try { fs.rmSync(portDir, { recursive: true, force: true }); } catch (_) {}
    };

    try {
      const target = await waitForPageTarget(port, timeoutMs);
      return {
        port,
        baseUrl: `http://127.0.0.1:${port}`,
        kind: found.kind,
        bin: found.bin,
        reused: false,
        transport: 'port',
        wsUrl: target.webSocketDebuggerUrl,
        target,
        close,
        cleanup: close,
      };
    } catch (err) {
      await close();
      const detail = stderrBuf.trim() ? `（stderr: ${stderrBuf.trim().slice(0, 200)}）` : '';
      throw new Error(`${err.message}${detail}\n${SANDBOX_GUIDANCE}`);
    }
  };

  if (!usePort) {
    try {
      return await tryLaunchPipe();
    } catch (pipeErr) {
      // 若宿主环境不支持 FD 3/4 管道（如部分包装 shell 剥离了高号 fd），自动回退到动态空闲 TCP 端口重试一次
      try {
        return await tryLaunchPort(0);
      } catch (portErr) {
        throw new Error(`无头浏览器双通道（FD Pipe + 动态空闲端口）均启动失败：${pipeErr.message}\n${SANDBOX_GUIDANCE}`);
      }
    }
  }

  // 显式请求 TCP 端口模式：若指定端口（如 9222）已被其他服务占用，pickFreePort 自动切空闲端口；若端口监听被沙箱拦截则尝试回退无端口 pipe
  try {
    return await tryLaunchPort(o.port ? Number(o.port) : 0);
  } catch (portErr) {
    if (o.allowPipeFallback !== false) {
      try {
        return await tryLaunchPipe();
      } catch (_) {}
    }
    throw portErr;
  }
}

async function acquireCdpSession(opts = {}) {
  const reusePort = opts.reusePort || process.env.CDP_PORT || '9222';
  if (reusePort && (await isPortAlive(reusePort))) {
    const list = await httpGetJson(`http://127.0.0.1:${reusePort}/json/list`, 1500);
    const target = Array.isArray(list) ? list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl) : null;
    if (target) {
      return {
        port: reusePort,
        baseUrl: `http://127.0.0.1:${reusePort}`,
        reused: true,
        transport: 'port',
        wsUrl: target.webSocketDebuggerUrl,
        target,
        close: async () => {},
        cleanup: async () => {},
      };
    }
  }
  return await launchHeadless(opts);
}

module.exports = {
  SANDBOX_GUIDANCE,
  pickFreePort,
  findSafeBrowser,
  httpGetJson,
  isPortAlive,
  waitForPageTarget,
  connectCdp,
  launchHeadless,
  acquireCdpSession,
};
