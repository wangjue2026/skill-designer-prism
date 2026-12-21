#!/usr/bin/env node
'use strict';

/**
 * proto-shots.js — 织雨 · 1.4 概念原型多态视觉自审截图工具（复用统一无头 Chrome 基座）
 *
 * 做什么：
 *   使用 tools/lib/headless-chrome.js 的同一个无头浏览器（支持 CHROME_PATH / Frieren $TMPDIR/chromium /
 *   chromium_headless_shell / 系统正规 Chrome，走无端口 FD Pipe CDP，零额外依赖），
 *   一次性为 1.4 概念高保真原型截出 3 张高清晰度视觉自审图并统一落盘 /tmp/（绝不污染 _output/<业务名>/）：
 *     1. 01-default.png     —— 默认首屏总览态（含页头、IA、对比表与默认首屏）
 *     2. 02-plan1-main.png  —— 方案一 · 主战场舞台完整视图（.proto-toolbar + .proto-stage）
 *     3. 03-plan2-main.png  —— 方案二 · 主战场舞台完整视图（点击切换方案二后的 .proto-toolbar + .proto-stage）
 *
 *   若目标 HTML 非原型模式（如 Part2 设计说明书 design-spec-*.html），自动退化为截完整主视图单图。
 *
 * 用法：
 *   node tools/proto-shots.js <草图.html> [--out-dir=/tmp/prism-shots] [--width=1440] [--height=900] [--annot]
 *   CHROME_PATH=/tmp/chromium node tools/proto-shots.js _output/<业务名>/草图-<业务名>.html
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { launchHeadless, connectCdp } = require('./lib/headless-chrome');

function parseArgs(argv) {
  const args = argv.slice(2);
  const opts = {
    file: null,
    outDir: null,
    width: 1440,
    height: 900,
    withAnnot: false,
    help: false,
  };
  for (let i = 0; i < args.length; i += 1) {
    const a = args[i];
    if (a === '-h' || a === '--help') {
      opts.help = true;
    } else if (a === '--annot') {
      opts.withAnnot = true;
    } else if (a.startsWith('--out-dir=')) {
      opts.outDir = a.slice('--out-dir='.length);
    } else if (a === '--out-dir' && args[i + 1]) {
      opts.outDir = args[++i];
    } else if (a.startsWith('--width=')) {
      opts.width = Number(a.slice('--width='.length)) || 1440;
    } else if (a.startsWith('--height=')) {
      opts.height = Number(a.slice('--height='.length)) || 900;
    } else if (!a.startsWith('-') && !opts.file) {
      opts.file = a;
    }
  }
  return opts;
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function evalJson(cdp, expression) {
  const res = await cdp.send('Runtime.evaluate', {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  if (res && res.exceptionDetails) {
    const msg = res.exceptionDetails.text || (res.exceptionDetails.exception && res.exceptionDetails.exception.description) || 'eval error';
    throw new Error(msg);
  }
  return res && res.result ? res.result.value : null;
}

async function captureToFile(cdp, outPath, clip) {
  const params = {
    format: 'png',
    fromSurface: true,
    captureBeyondViewport: true,
  };
  if (clip) {
    params.clip = {
      x: Math.max(0, Math.floor(clip.x)),
      y: Math.max(0, Math.floor(clip.y)),
      width: Math.max(100, Math.ceil(clip.width)),
      height: Math.max(100, Math.ceil(clip.height)),
      scale: 1,
    };
  }
  const { data } = await cdp.send('Page.captureScreenshot', params);
  fs.writeFileSync(outPath, Buffer.from(data, 'base64'));
  return fs.statSync(outPath).size;
}

async function main() {
  const opts = parseArgs(process.argv);
  if (opts.help || !opts.file) {
    console.log('用法: node tools/proto-shots.js <草图.html> [--out-dir=/tmp/prism-shots] [--width=1440] [--height=900] [--annot]');
    process.exit(opts.help ? 0 : 2);
  }

  const absHtml = path.resolve(opts.file);
  if (!fs.existsSync(absHtml)) {
    console.error(`❌ 文件不存在: ${absHtml}`);
    process.exit(2);
  }

  const slug = path.basename(absHtml, path.extname(absHtml)).replace(/[^\w\u4e00-\u9fa5-]+/g, '_');
  let defaultTmpRoot = os.tmpdir();
  try {
    fs.accessSync(defaultTmpRoot, fs.constants.W_OK);
  } catch {
    defaultTmpRoot = path.join(process.cwd(), 'browser-tmp', 'shots');
  }
  const outDir = path.resolve(opts.outDir || path.join(defaultTmpRoot, `prism-shots-${slug}`));
  fs.mkdirSync(outDir, { recursive: true });

  const targetUrl = 'file://' + encodeURI(absHtml);
  let session = null;
  let cdp = null;

  try {
    session = await launchHeadless({ width: opts.width, height: opts.height, timeoutMs: 12000 });
    cdp = await connectCdp(session.target.webSocketDebuggerUrl);

    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: opts.width,
      height: opts.height,
      deviceScaleFactor: 1,
      mobile: false,
    });

    const loadDone = new Promise((resolve) => {
      const timer = setTimeout(resolve, 6000);
      cdp.onEvent((m) => {
        if (m.method === 'Page.loadEventFired') {
          clearTimeout(timer);
          resolve();
        }
      });
    });

    await cdp.send('Page.navigate', { url: targetUrl });
    await loadDone;
    await sleep(450);

    const meta = await evalJson(cdp, `(() => {
      const isProto = document.body && document.body.getAttribute('data-mode') === 'prototype';
      const tabs = Array.from(document.querySelectorAll('.tab[data-tab]')).map((el, i) => ({
        index: i,
        id: el.getAttribute('data-tab') || '',
        label: (el.textContent || '').trim(),
      }));
      const docW = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth, window.innerWidth);
      const docH = Math.max(document.documentElement.scrollHeight, document.body.scrollHeight, window.innerHeight);
      return { isProto, tabs, docW, docH };
    })()`);

    const shots = [];

    // 1. 默认态总览（首屏起最大截取 1800px，兼顾页头/IA/对比表与首屏舞台）
    await evalJson(cdp, `window.scrollTo(0, 0); true;`);
    await sleep(150);
    const defaultH = Math.min(Math.max(opts.height, meta.docH), 1800);
    const defaultFile = path.join(outDir, '01-default.png');
    const defaultSize = await captureToFile(cdp, defaultFile, {
      x: 0,
      y: 0,
      width: opts.width,
      height: defaultH,
    });
    shots.push({ name: 'default', label: '默认首屏态', file: defaultFile, bytes: defaultSize });

    if (meta.isProto && meta.tabs.length > 0) {
      const planTabs = meta.tabs.slice(0, 2);
      for (let idx = 0; idx < planTabs.length; idx += 1) {
        const pt = planTabs[idx];
        const stageClip = await evalJson(cdp, `(() => {
          const tabs = Array.from(document.querySelectorAll('.tab[data-tab]'));
          const t = tabs[${idx}];
          if (t) t.click();
          // 若开启标注开关选项且尚未打开则保留关闭；默认关标注保证视觉自审纯净
          const annotBtn = document.querySelector('[data-annot-toggle]');
          if (annotBtn && document.body.classList.contains('show-annot') !== ${opts.withAnnot ? 'true' : 'false'}) {
            annotBtn.click();
          }
          // 确保激活第一个场景和第一个步骤（主战场默认首步）
          const panel = (t && t.getAttribute('data-tab'))
            ? document.getElementById(t.getAttribute('data-tab'))
            : document.querySelector('.panel.on');
          if (panel) {
            const firstSceneTab = panel.querySelector('.scene-tab[data-scene-tab]');
            if (firstSceneTab && !firstSceneTab.classList.contains('on')) firstSceneTab.click();
            const activeScene = panel.querySelector('.scene.on') || panel;
            const firstPill = activeScene.querySelector('.step-pill[data-step]');
            if (firstPill && !firstPill.classList.contains('on')) firstPill.click();
          }
          // 禁用平滑滚动带来的中途抖动，直接锚定到舞台区
          const toolbar = document.querySelector('.proto-toolbar');
          const stage = (panel && (panel.querySelector('.scene.on .proto-stage') || panel.querySelector('.proto-stage'))) || document.querySelector('.proto-stage');
          if (toolbar) toolbar.scrollIntoView({ behavior: 'instant', block: 'start' });
          else if (stage) stage.scrollIntoView({ behavior: 'instant', block: 'start' });

          const yOff = window.scrollY || window.pageYOffset || 0;
          const xOff = window.scrollX || window.pageXOffset || 0;
          const topEl = toolbar || panel || stage;
          const bottomEl = stage || panel || document.body;
          if (!topEl || !bottomEl) return null;
          const tr = topEl.getBoundingClientRect();
          const br = bottomEl.getBoundingClientRect();
          const topY = Math.max(0, tr.top + yOff - 8);
          const bottomY = Math.max(topY + 600, br.bottom + yOff + 16);
          return {
            x: Math.max(0, xOff),
            y: topY,
            width: ${opts.width},
            height: Math.min(bottomY - topY, 2800),
            planLabel: (t && t.textContent || '').trim() || '方案${idx + 1}',
          };
        })()`);

        await sleep(350);
        const planFile = path.join(outDir, `0${idx + 2}-plan${idx + 1}-main.png`);
        const planSize = await captureToFile(cdp, planFile, stageClip || {
          x: 0,
          y: 0,
          width: opts.width,
          height: Math.min(meta.docH, 2200),
        });
        shots.push({
          name: `plan${idx + 1}`,
          label: `${(stageClip && stageClip.planLabel) || `方案${idx + 1}`} · 主战场`,
          file: planFile,
          bytes: planSize,
        });
      }
    } else {
      // Part2 设计说明书（design-spec-*.html）：按每个 Page-0x（.wf-container）逐页 1:1 切片截图，并遍历页内子 Tab
      const specPages = await evalJson(cdp, `(() => {
        const list = [];
        const containers = Array.from(document.querySelectorAll('.wf-container'));
        containers.forEach((box, idx) => {
          let pid = '';
          let prev = box.previousElementSibling;
          let steps = 0;
          while (prev && steps < 8) {
            if (prev.id && /^page-/i.test(prev.id)) { pid = prev.id; break; }
            const m = (prev.textContent || '').match(/Page-\\d+/i);
            if (m) { pid = m[0].toLowerCase(); break; }
            prev = prev.previousElementSibling;
            steps++;
          }
          const lbl = box.querySelector('.wf-label');
          const label = (lbl && lbl.textContent || '').trim() || pid || ('page-' + String(idx + 1).padStart(2, '0'));
          const tabs = Array.from(box.querySelectorAll('.wf-tabs [data-wf-tab], .wf-tabs button'));
          list.push({
            index: idx,
            pid: pid || ('page-' + String(idx + 1).padStart(2, '0')),
            label,
            tabCount: tabs.length,
          });
        });
        return list;
      })()`);

      if (Array.isArray(specPages) && specPages.length > 0) {
        let seq = 2;
        for (const sp of specPages) {
          const tabTotal = Math.max(1, Math.min(sp.tabCount || 1, 4));
          for (let ti = 0; ti < tabTotal; ti += 1) {
            const pageClip = await evalJson(cdp, `(() => {
              const box = document.querySelectorAll('.wf-container')[${sp.index}];
              if (!box) return null;
              const tabs = Array.from(box.querySelectorAll('.wf-tabs [data-wf-tab], .wf-tabs button'));
              let tabLabel = '';
              if (tabs.length > 0 && tabs[${ti}]) {
                tabs[${ti}].click();
                tabLabel = (tabs[${ti}].textContent || '').trim();
              }
              box.scrollIntoView({ behavior: 'instant', block: 'start' });
              const r = box.getBoundingClientRect();
              const yOff = window.scrollY || window.pageYOffset || 0;
              const xOff = window.scrollX || window.pageXOffset || 0;
              return {
                x: Math.max(0, r.left + xOff - 8),
                y: Math.max(0, r.top + yOff - 8),
                width: Math.min(${opts.width}, Math.max(400, Math.ceil(r.width) + 16)),
                height: Math.min(Math.max(240, Math.ceil(r.height) + 16), 3200),
                tabLabel,
              };
            })()`);
            if (!pageClip) continue;
            await sleep(220);
            const tabSuffix = tabTotal > 1 ? `-tab${ti + 1}` : '';
            const safePid = sp.pid.replace(/[^\w-]+/g, '_');
            const fname = `${String(seq).padStart(2, '0')}-${safePid}${tabSuffix}.png`;
            seq += 1;
            const pFile = path.join(outDir, fname);
            const pSize = await captureToFile(cdp, pFile, pageClip);
            shots.push({
              name: `${safePid}${tabSuffix}`,
              label: pageClip.tabLabel ? `${sp.label} · ${pageClip.tabLabel}` : sp.label,
              file: pFile,
              bytes: pSize,
            });
          }
        }
      }
    }

    console.log(JSON.stringify({
      status: 'ok',
      engine: session.bin,
      transport: session.transport,
      html: absHtml,
      outDir,
      shots,
    }, null, 2));
  } finally {
    if (cdp) {
      try { cdp.close(); } catch (_) {}
    }
    if (session) {
      try { await session.close(); } catch (_) {}
    }
  }
}

main().catch((err) => {
  console.error(`❌ 视觉自审截图失败: ${(err && err.message) || err}`);
  process.exit(1);
});
