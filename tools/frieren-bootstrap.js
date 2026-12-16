#!/usr/bin/env node
'use strict';

/**
 * frieren-bootstrap.js — 织雨 · Frieren Design 沙箱平台浏览器自举与清理脚本（零外部依赖）
 *
 * 适用范围：
 *   仅在 Frieren Design（企业内部设计 Agent 平台，无内置浏览器子进程）下调用。
 *   非 Frieren 平台环境严禁调用本脚本（本地直接走系统 Chrome / Playwright 缓存）。
 *
 * 职责：
 *   1. prepare：在 workspace 内创建隔离临时目录 browser-tmp/（不修改根 package.json，不做全局安装），
 *      优先复用 workspace 内网镜像源（默认兜底 http://npm.uedc.sangfor.com.cn/）安装 @sparticuz/chromium，
 *      调用 chromium.executablePath() 解压浏览器二进制；
 *      若命中沙箱常见的 chown EINVAL 错误，自动补齐 $TMPDIR/fonts、$TMPDIR/libGLESv2.so、
 *      FONTCONFIG_PATH=/etc/fonts 并清理 0 字节 $TMPDIR/chromium 后重试；
 *      输出包含 executablePath 与容器环境变量的 JSON，可直接用于 CHROME_PATH 跑门禁与截图。
 *   2. status：只读探测 browser-tmp/ 与 $TMPDIR/chromium 就绪状态。
 *   3. cleanup：视觉自审完成后安全删除 workspace 内的 browser-tmp/ 临时目录。
 *
 * 用法：
 *   node tools/frieren-bootstrap.js prepare [--workspace <dir>] [--registry <url>] [--force-install] [--quiet]
 *   node tools/frieren-bootstrap.js status  [--workspace <dir>]
 *   node tools/frieren-bootstrap.js cleanup [--workspace <dir>]
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { createRequire } = require('module');

const DEFAULT_NPM_REGISTRY = 'http://npm.uedc.sangfor.com.cn/';
const TARGET_PACKAGE = '@sparticuz/chromium';
const BROWSER_TMP_NAME = 'browser-tmp';

const FRIEREN_CONTAINER_ARGS = [
  '--no-sandbox',
  '--disable-setuid-sandbox',
  '--disable-dev-shm-usage',
  '--disable-gpu',
  '--font-render-hinting=none',
];

function getTmpDir() {
  return process.env.TMPDIR || os.tmpdir();
}

function isExecutableFile(p) {
  if (!p) return false;
  try {
    const st = fs.statSync(p);
    if (!st.isFile() || st.size === 0) return false;
    fs.accessSync(p, fs.constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function isZeroByteFile(p) {
  try {
    return fs.existsSync(p) && fs.statSync(p).size === 0;
  } catch {
    return false;
  }
}

function isChownEinvalError(err) {
  if (!err) return false;
  const text = `${err.code || ''} ${err.syscall || ''} ${err.message || ''}`;
  return /EINVAL/i.test(text) || /chown/i.test(text);
}

/**
 * 从 workspace/.npmrc 或环境变量推断内网镜像源；都未配置时兜底 DEFAULT_NPM_REGISTRY。
 */
function resolveNpmRegistry(workspaceDir, explicitRegistry) {
  if (explicitRegistry && String(explicitRegistry).trim()) {
    return { registry: String(explicitRegistry).trim(), source: 'cli' };
  }
  if (process.env.PRISM_FRIEREN_NPM_REGISTRY && process.env.PRISM_FRIEREN_NPM_REGISTRY.trim()) {
    return { registry: process.env.PRISM_FRIEREN_NPM_REGISTRY.trim(), source: 'env:PRISM_FRIEREN_NPM_REGISTRY' };
  }
  if (process.env.npm_config_registry && process.env.npm_config_registry.trim()) {
    return { registry: process.env.npm_config_registry.trim(), source: 'env:npm_config_registry' };
  }
  const npmrcPaths = [
    path.join(workspaceDir, '.npmrc'),
    path.join(os.homedir(), '.npmrc'),
  ];
  for (const rcPath of npmrcPaths) {
    if (!fs.existsSync(rcPath)) continue;
    try {
      const content = fs.readFileSync(rcPath, 'utf8');
      const m = content.match(/^\s*registry\s*=\s*(\S+)/m);
      if (m && m[1]) {
        return { registry: m[1].replace(/^['"]|['"]$/g, ''), source: rcPath };
      }
    } catch (_) {}
  }
  return { registry: DEFAULT_NPM_REGISTRY, source: 'default-fallback' };
}

function isChromiumInstalled(browserTmpDir) {
  const pkgJson = path.join(browserTmpDir, 'node_modules', '@sparticuz', 'chromium', 'package.json');
  return fs.existsSync(pkgJson);
}

function ensureBrowserTmpDir(workspaceDir) {
  const browserTmpDir = path.join(workspaceDir, BROWSER_TMP_NAME);
  fs.mkdirSync(browserTmpDir, { recursive: true });
  const pkgFile = path.join(browserTmpDir, 'package.json');
  if (!fs.existsSync(pkgFile)) {
    fs.writeFileSync(
      pkgFile,
      `${JSON.stringify({ name: BROWSER_TMP_NAME, private: true }, null, 2)}\n`,
      'utf8'
    );
  }
  return browserTmpDir;
}

function installSparticuzChromium(browserTmpDir, registry) {
  const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const args = ['install', '--no-audit', '--no-fund'];
  if (registry) {
    args.push('--registry', registry);
  }
  args.push(TARGET_PACKAGE);
  execFileSync(npmCmd, args, {
    cwd: browserTmpDir,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: process.env,
    maxBuffer: 10 * 1024 * 1024,
  });
}

function applyChownEinvalWorkaround() {
  const tmpDir = getTmpDir();
  fs.mkdirSync(tmpDir, { recursive: true });

  const fontsDir = path.join(tmpDir, 'fonts');
  fs.mkdirSync(fontsDir, { recursive: true });

  const libGles = path.join(tmpDir, 'libGLESv2.so');
  if (!fs.existsSync(libGles)) {
    fs.writeFileSync(libGles, '');
  }

  if (fs.existsSync('/etc/fonts')) {
    process.env.FONTCONFIG_PATH = '/etc/fonts';
  }

  const chromiumBin = path.join(tmpDir, 'chromium');
  if (isZeroByteFile(chromiumBin)) {
    try { fs.unlinkSync(chromiumBin); } catch (_) {}
  }
}

async function resolveExecutablePath(browserTmpDir) {
  const req = createRequire(path.join(browserTmpDir, 'package.json'));
  const mod = req(TARGET_PACKAGE);
  const chromium = (mod && mod.default) || mod;

  if (!chromium || typeof chromium.executablePath !== 'function') {
    throw new Error('已安装的 @sparticuz/chromium 缺少 executablePath() 方法');
  }

  let chownWorkaroundApplied = false;
  let execPath = null;

  try {
    execPath = await chromium.executablePath();
    if (!execPath || isZeroByteFile(execPath)) {
      throw new Error('EINVAL: extracted chromium binary is missing or 0 bytes');
    }
  } catch (firstErr) {
    if (!isChownEinvalError(firstErr)) {
      throw firstErr;
    }
    chownWorkaroundApplied = true;
    applyChownEinvalWorkaround();
    execPath = await chromium.executablePath();
  }

  if (!execPath || !fs.existsSync(execPath) || isZeroByteFile(execPath)) {
    throw new Error(`解压后的 Chromium 可执行文件无效或为 0 字节: ${execPath}`);
  }

  // 确保具备可执行权限
  try {
    fs.accessSync(execPath, fs.constants.X_OK);
  } catch {
    try { fs.chmodSync(execPath, 0o755); } catch (_) {}
  }

  return { executablePath: execPath, chownWorkaroundApplied };
}

/**
 * 快速查找已解压就绪的 Frieren / @sparticuz/chromium 二进制（零网络、零副作用）。
 * 仅在 Linux 环境下扫描 $TMPDIR/chromium，绝不误伤 macOS/Windows。
 */
function findExistingFrierenBrowser() {
  if (process.platform !== 'linux') return null;
  const candidates = [
    path.join(getTmpDir(), 'chromium'),
    '/tmp/chromium',
  ];
  const seen = new Set();
  for (const c of candidates) {
    const resolved = path.resolve(c);
    if (seen.has(resolved)) continue;
    seen.add(resolved);
    if (isExecutableFile(resolved)) {
      return resolved;
    }
  }
  return null;
}

/**
 * 判断当前是否处于 Frieren 沙箱平台：
 *   1. 显式环境变量 PRISM_PLATFORM=frieren / PRISM_FRIEREN_AUTO=1 / FRIEREN_SANDBOX=1；
 *   2. 或 Linux 环境下 workspace 存在硬指纹 .frieren-design/workflows.json（或 .frieren-design/ 目录）。
 */
function isFrierenEnv(workspaceDir) {
  const plat = String(process.env.PRISM_PLATFORM || '').toLowerCase();
  if (plat === 'frieren' || plat === 'frieren-design') return true;
  if (process.env.PRISM_FRIEREN_AUTO === '1' || process.env.FRIEREN_SANDBOX === '1') return true;
  if (process.platform === 'linux') {
    const ws = path.resolve(workspaceDir || process.cwd());
    if (
      fs.existsSync(path.join(ws, '.frieren-design', 'workflows.json')) ||
      fs.existsSync(path.join(ws, '.frieren-design'))
    ) {
      return true;
    }
  }
  return false;
}

async function prepareFrierenBrowser(opts = {}) {
  const workspace = path.resolve(opts.workspace || process.cwd());
  const { registry, source: registrySource } = resolveNpmRegistry(workspace, opts.registry);
  const browserTmpDir = ensureBrowserTmpDir(workspace);
  let installedFresh = false;

  if (opts.forceInstall || !isChromiumInstalled(browserTmpDir)) {
    installSparticuzChromium(browserTmpDir, registry);
    installedFresh = true;
  }

  const { executablePath, chownWorkaroundApplied } = await resolveExecutablePath(browserTmpDir);

  if (fs.existsSync('/etc/fonts') && !process.env.FONTCONFIG_PATH) {
    process.env.FONTCONFIG_PATH = '/etc/fonts';
  }

  return {
    status: 'ok',
    platform: 'frieren-design',
    workspace,
    browser_tmp_dir: browserTmpDir,
    registry,
    registry_source: registrySource,
    installed_fresh: installedFresh,
    chown_workaround_applied: chownWorkaroundApplied,
    executablePath,
    env: {
      CHROME_PATH: executablePath,
      FONTCONFIG_PATH: process.env.FONTCONFIG_PATH || '/etc/fonts',
      TMPDIR: getTmpDir(),
    },
    launchArgs: FRIEREN_CONTAINER_ARGS,
    next_steps: [
      `CHROME_PATH="${executablePath}" bash tools/gate-ex.sh 1.4 _output/<业务名>/草图-<业务名>.html _output/<业务名>/01-主场景-<业务名>.md`,
      `CHROME_PATH="${executablePath}" node tools/proto-shots.js _output/<业务名>/草图-<业务名>.html`,
      `node tools/frieren-bootstrap.js cleanup --workspace "${workspace}"`,
    ],
  };
}

function statusFrierenBrowser(opts = {}) {
  const workspace = path.resolve(opts.workspace || process.cwd());
  const browserTmpDir = path.join(workspace, BROWSER_TMP_NAME);
  const tmpChromium = path.join(getTmpDir(), 'chromium');
  const tmpExists = fs.existsSync(tmpChromium);
  const tmpSize = tmpExists ? fs.statSync(tmpChromium).size : 0;
  const { registry, source: registrySource } = resolveNpmRegistry(workspace, opts.registry);

  return {
    status: 'ok',
    platform: 'frieren-design',
    workspace,
    browser_tmp_dir: browserTmpDir,
    browser_tmp_exists: fs.existsSync(browserTmpDir),
    sparticuz_installed: isChromiumInstalled(browserTmpDir),
    tmp_chromium_path: tmpChromium,
    tmp_chromium_ready: tmpExists && tmpSize > 0 && isExecutableFile(tmpChromium),
    tmp_chromium_size: tmpSize,
    registry,
    registry_source: registrySource,
  };
}

function cleanupFrierenBrowser(opts = {}) {
  const workspace = path.resolve(opts.workspace || process.cwd());
  const browserTmpDir = path.resolve(path.join(workspace, BROWSER_TMP_NAME));
  // 安全护栏：仅允许删除 workspace 根目录下名为 browser-tmp 的目录
  if (path.basename(browserTmpDir) !== BROWSER_TMP_NAME || path.dirname(browserTmpDir) !== workspace) {
    throw new Error(`拒绝删除非预期目录: ${browserTmpDir}`);
  }
  let removed = false;
  if (fs.existsSync(browserTmpDir)) {
    fs.rmSync(browserTmpDir, { recursive: true, force: true });
    removed = true;
  }
  return {
    status: 'ok',
    action: 'cleanup',
    browser_tmp_dir: browserTmpDir,
    removed,
  };
}

function parseArgs(argv) {
  const args = argv.slice(2);
  const cmd = args[0] && !args[0].startsWith('-') ? args.shift() : 'help';
  const opts = {
    cmd,
    workspace: process.cwd(),
    registry: null,
    forceInstall: false,
    quiet: false,
  };
  for (let i = 0; i < args.length; i += 1) {
    const token = args[i];
    if (token === '--workspace' && args[i + 1]) {
      opts.workspace = path.resolve(args[++i]);
    } else if (token.startsWith('--workspace=')) {
      opts.workspace = path.resolve(token.slice('--workspace='.length));
    } else if (token === '--registry' && args[i + 1]) {
      opts.registry = args[++i];
    } else if (token.startsWith('--registry=')) {
      opts.registry = token.slice('--registry='.length);
    } else if (token === '--force-install') {
      opts.forceInstall = true;
    } else if (token === '--quiet') {
      opts.quiet = true;
    } else if (token === '-h' || token === '--help') {
      opts.cmd = 'help';
    }
  }
  return opts;
}

function printHelp() {
  process.stdout.write([
    '织雨 · Frieren Design 沙箱平台浏览器自举工具',
    '',
    '用法:',
    '  node tools/frieren-bootstrap.js prepare [--workspace <dir>] [--registry <url>] [--force-install] [--quiet]',
    '  node tools/frieren-bootstrap.js status  [--workspace <dir>]',
    '  node tools/frieren-bootstrap.js cleanup [--workspace <dir>]',
    '',
    '环境变量:',
    `  PRISM_FRIEREN_NPM_REGISTRY  覆盖内网镜像源（默认优先读取 workspace .npmrc，兜底 ${DEFAULT_NPM_REGISTRY}）`,
    '  PRISM_PLATFORM=frieren      标记当前处于 Frieren 沙箱平台（允许 headless-chrome.js 无感自举）',
    '',
  ].join('\n'));
}

if (require.main === module) {
  const opts = parseArgs(process.argv);
  (async () => {
    if (opts.cmd === 'prepare') {
      const res = await prepareFrierenBrowser(opts);
      if (opts.quiet) {
        process.stdout.write(`${res.executablePath}\n`);
      } else {
        process.stdout.write(`${JSON.stringify(res, null, 2)}\n`);
      }
    } else if (opts.cmd === 'status') {
      process.stdout.write(`${JSON.stringify(statusFrierenBrowser(opts), null, 2)}\n`);
    } else if (opts.cmd === 'cleanup') {
      process.stdout.write(`${JSON.stringify(cleanupFrierenBrowser(opts), null, 2)}\n`);
    } else {
      printHelp();
    }
  })().catch((err) => {
    const payload = {
      status: 'error',
      error_code: 'FRIEREN_BOOTSTRAP_FAILED',
      message: (err && err.message) || String(err),
      stderr: err && err.stderr ? String(err.stderr).slice(-1500) : undefined,
    };
    process.stderr.write(`${JSON.stringify(payload, null, 2)}\n`);
    process.exit(1);
  });
}

module.exports = {
  DEFAULT_NPM_REGISTRY,
  FRIEREN_CONTAINER_ARGS,
  resolveNpmRegistry,
  findExistingFrierenBrowser,
  isFrierenEnv,
  prepareFrierenBrowser,
  statusFrierenBrowser,
  cleanupFrierenBrowser,
};
