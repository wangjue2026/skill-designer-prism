#!/usr/bin/env node
/**
 * 织雨 · Part3 高保真 Demo 运行时冒烟自检（EX-6.0-12 · Fail-Closed 真断言版）
 *
 * 用法:
 *   node tools/demo-smoke.js <demo.html | http://localhost:PORT/...> [--screenshot=<png>] [--ix-shots=<dir>]
 *
 * 做什么:
 *   1. 通过 tools/lib/headless-chrome.js 拉起安全无头 Chrome（chromium_headless_shell 或带 --use-mock-keychain 的系统浏览器）；
 *   2. 监听 Runtime.exceptionThrown / console.error，断言 0 JS 报错；
 *   3. 真断言交互与渲染：
 *      - 1440px 视口无横向溢出；
 *      - 抽屉/弹窗触发器存在时，点击后必须真实打开（不再算完不判）；
 *      - 遍历全部 data-demo-tab，断言对应 data-demo-pane 真正变为可见（display!==none 且 height>0）且非空壳；
 *      - 遍历 data-demo-state 演示态按钮，断言点击后真实触发 DOM 变化；
 *      - 遍历可见 [data-ix] 交互契约元素（hover/click），断言真实触发无报错，支持 --ix-shots=<dir> 截取交互态视觉图；
 *      - 校验全部可见 data-viz 可视化容器与内部 SVG/Canvas 渲染尺寸 > 0（拦截 0×0 空图）；
 *   4. Fail-Closed：无可用浏览器、端口受限或运行异常一律 exit 1 阻断准出，绝不假绿灯。
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { launchHeadless, connectCdp } = require('./lib/headless-chrome');

async function main() {
  const args = process.argv.slice(2);
  const targetArg = args.find((a) => !a.startsWith('--'));
  const shotArg = args.find((a) => a.startsWith('--screenshot='));
  const shotPath = shotArg ? shotArg.slice('--screenshot='.length) : null;
  const ixShotsArg = args.find((a) => a.startsWith('--ix-shots='));
  const ixShotsDir = ixShotsArg ? ixShotsArg.slice('--ix-shots='.length) : null;

  if (!targetArg) {
    console.error('用法: node tools/demo-smoke.js <demo.html | http://localhost:PORT> [--screenshot=<png>] [--ix-shots=<dir>]');
    process.exit(2);
  }

  const isUrl = /^https?:\/\//i.test(targetArg);
  if (!isUrl && !fs.existsSync(targetArg)) {
    console.error('文件不存在: ' + targetArg);
    process.exit(2);
  }

  const targetUrl = isUrl ? targetArg : ('file://' + encodeURI(path.resolve(targetArg)));
  const displayName = isUrl ? targetArg : path.basename(path.resolve(targetArg));
  console.log('\n🔎 EX-6.0-12 浏览器运行时冒烟自检（Fail-Closed）· ' + displayName);

  let session = null;
  let cdp = null;
  try {
    session = await launchHeadless({ width: 1440, height: 900, timeoutMs: 8000 });
    cdp = await connectCdp(session.target.webSocketDebuggerUrl);

    const errors = [];
    cdp.onEvent((msg) => {
      if (msg.method === 'Runtime.exceptionThrown') {
        const d = msg.params.exceptionDetails || {};
        errors.push(`Uncaught: ${d.text || ''} ${(d.exception && d.exception.description) || ''}`.trim());
      }
      if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
        const txt = (msg.params.args || []).map((a) => a.value || a.description || '').join(' ');
        errors.push(`console.error: ${txt}`);
      }
    });

    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1440, height: 900, deviceScaleFactor: 1, mobile: false,
    });

    const loadDone = new Promise((resolve) => {
      const timer = setTimeout(resolve, 5000);
      cdp.onEvent((m) => {
        if (m.method === 'Page.loadEventFired') { clearTimeout(timer); resolve(); }
      });
    });

    await cdp.send('Page.navigate', { url: targetUrl });
    await loadDone;
    await new Promise((r) => setTimeout(r, 450));

    const evalRes = await cdp.send('Runtime.evaluate', {
      returnByValue: true,
      expression: `(function () {
        var isVisible = function (el) {
          if (!el) return false;
          var s = getComputedStyle(el);
          if (s.display === 'none' || s.visibility === 'hidden' || parseFloat(s.opacity) === 0) return false;
          var r = el.getBoundingClientRect();
          return r.width > 0 && r.height > 0;
        };
        var report = {
          overflowX: document.documentElement.scrollWidth - window.innerWidth,
          pages: document.querySelectorAll('[data-demo-page]').length,
          tabsTested: 0,
          emptyTabs: [],
          deadTabs: [],
          hasDrawerTrigger: false,
          drawerOpened: false,
          hasModalTrigger: false,
          modalOpened: false,
          statesTested: 0,
          stateChanged: false,
          emptyVizs: [],
          ixTested: 0,
          ixResponded: 0,
          ixSilent: []
        };

        // 0. 校验可见可视化载体尺寸（拦截 0x0 空图）
        Array.prototype.slice.call(document.querySelectorAll('[data-viz]')).forEach(function (v) {
          var s = getComputedStyle(v);
          if (s.display === 'none' || s.visibility === 'hidden') return;
          var r = v.getBoundingClientRect();
          if (r.width < 10 || r.height < 10) {
            report.emptyVizs.push((v.getAttribute('data-viz') || 'viz') + '(' + Math.round(r.width) + 'x' + Math.round(r.height) + ')');
          }
          Array.prototype.slice.call(v.querySelectorAll('svg, canvas')).forEach(function (g) {
            var gs = getComputedStyle(g);
            if (gs.display === 'none') return;
            var gr = g.getBoundingClientRect();
            if (gr.width < 10 || gr.height < 10) {
              report.emptyVizs.push((v.getAttribute('data-viz') || 'viz') + '>' + g.tagName.toLowerCase() + '(' + Math.round(gr.width) + 'x' + Math.round(gr.height) + ')');
            }
          });
        });

        // 1. 抽屉触发真断言
        var dTrig = document.querySelector('[data-demo-open-drawer]');
        if (dTrig) {
          report.hasDrawerTrigger = true;
          dTrig.click();
          var dEl = document.querySelector('[data-demo-page="Page-02"], .demo-drawer-mask, .demo-drawer, [role="dialog"]');
          report.drawerOpened = !!(dEl && (dEl.classList.contains('open') || isVisible(dEl)));
        }

        // 2. 子 Tab 切换真断言：不仅非空，且点击后必须真正变为可见（display!==none && height>0）
        var tabs = Array.prototype.slice.call(document.querySelectorAll('[data-demo-tab]'));
        tabs.forEach(function (btn) {
          btn.click();
          report.tabsTested++;
          var id = btn.getAttribute('data-demo-tab');
          var pane = document.querySelector('[data-demo-pane="' + id + '"]');
          if (!pane) {
            report.emptyTabs.push(id + '(缺面板)');
            return;
          }
          if (!isVisible(pane)) {
            report.deadTabs.push(id + '(点击后仍不可见)');
            return;
          }
          var hasContent = (pane.textContent || '').trim().length >= 8 || !!pane.querySelector('svg, canvas, table');
          if (!hasContent) report.emptyTabs.push(id + '(内容为空)');
        });
        if (tabs.length) tabs[0].click();

        // 3. 弹窗触发真断言
        var mTrig = document.querySelector('[data-demo-open-modal]');
        if (mTrig && !mTrig.disabled) {
          report.hasModalTrigger = true;
          mTrig.click();
          var mEl = document.querySelector('.demo-modal-mask, .demo-modal, [role="dialog"]');
          report.modalOpened = !!(mEl && (mEl.classList.contains('open') || isVisible(mEl)));
          var mClose = mEl ? mEl.querySelector('[data-demo-close-modal]') : null;
          if (mClose) mClose.click();
        }

        // 4. 演示态切换真断言：点击不同态后 DOM 签名应发生变化
        var states = Array.prototype.slice.call(document.querySelectorAll('[data-demo-state]'));
        var sigs = new Set();
        var domSig = function () {
          return document.body.className + '|' + (document.body.getAttribute('data-state') || '') + '|' + (document.body.innerText || '').trim().slice(0, 120) + '|' + (document.body.innerText || '').length;
        };
        sigs.add(domSig());
        states.forEach(function (sBtn) {
          sBtn.click();
          report.statesTested++;
          sigs.add(domSig());
        });
        report.stateChanged = states.length <= 1 || sigs.size > 1;
        var normalBtn = document.querySelector('[data-demo-state="normal"]');
        if (normalBtn) normalBtn.click();

        var dClose = document.querySelector('[data-demo-close-drawer]');
        if (dClose) dClose.click();

        // 5. [data-ix] 交互契约元素实时触发验证（hover / click）
        var ixEls = Array.prototype.slice.call(document.querySelectorAll('[data-ix]')).filter(isVisible).slice(0, 12);
        var stateSnap = function () {
          var clsCount = document.querySelectorAll('.is-hovered, .is-selected, .is-dimmed, .is-severed, .open, .active, .on').length;
          return clsCount + '|' + (document.body.innerText || '').length + '|' + Array.prototype.slice.call(document.querySelectorAll('[data-ix]')).map(function (n) { return n.className + ':' + (n.getAttribute('aria-pressed') || ''); }).join(',');
        };
        ixEls.forEach(function (el) {
          var ixId = el.getAttribute('data-ix') || 'IX';
          var evType = (el.getAttribute('data-ix-event') || 'click').toLowerCase();
          var before = stateSnap();
          report.ixTested++;
          if (evType.indexOf('hover') >= 0 || evType.indexOf('mouse') >= 0) {
            el.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
            el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
          } else {
            el.click();
          }
          var after = stateSnap();
          if (after !== before) report.ixResponded++;
          else report.ixSilent.push(ixId + '(' + evType + ')');
          if (evType.indexOf('hover') >= 0 || evType.indexOf('mouse') >= 0) {
            el.dispatchEvent(new MouseEvent('mouseleave', { bubbles: true }));
            el.dispatchEvent(new MouseEvent('mouseout', { bubbles: true }));
          }
        });
        return report;
      })()`,
    });

    const info = (evalRes && evalRes.result && evalRes.result.value) || {};

    if (shotPath) {
      await new Promise((r) => setTimeout(r, 300));
      const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(shotPath, Buffer.from(shot.data, 'base64'));
      console.log('  📸 已保存首屏截图：' + shotPath);
    }

    if (ixShotsDir) {
      fs.mkdirSync(ixShotsDir, { recursive: true });
      const ixListRes = await cdp.send('Runtime.evaluate', {
        returnByValue: true,
        expression: `(function () {
          return Array.prototype.slice.call(document.querySelectorAll('[data-ix]')).slice(0, 6).map(function (el) {
            var r = el.getBoundingClientRect();
            return {
              id: el.getAttribute('data-ix') || 'IX',
              ev: (el.getAttribute('data-ix-event') || 'click').toLowerCase(),
              x: r.left + r.width / 2,
              y: r.top + r.height / 2,
              ok: r.width > 0 && r.height > 0
            };
          }).filter(function (x) { return x.ok; });
        })()`,
      });
      const ixTargets = (ixListRes && ixListRes.result && ixListRes.result.value) || [];
      for (const t of ixTargets) {
        if (t.ev.includes('hover') || t.ev.includes('mouse')) {
          await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: t.x, y: t.y });
        } else {
          await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: t.x, y: t.y, button: 'left', clickCount: 1 });
          await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: t.x, y: t.y, button: 'left', clickCount: 1 });
        }
        await new Promise((r) => setTimeout(r, 220));
        const s = await cdp.send('Page.captureScreenshot', { format: 'png' });
        const outImg = path.join(ixShotsDir, `${t.id}-${t.ev.replace(/[^a-z0-9]+/gi, '_')}.png`);
        fs.writeFileSync(outImg, Buffer.from(s.data, 'base64'));
        console.log('  📸 已保存交互态截图：' + outImg);
      }
    }

    let failed = false;
    if (errors.length) {
      console.log('  ❌ EX-6.0-12  运行时 JS 报错（' + errors.length + ' 条）：' + errors.slice(0, 3).join(' | '));
      failed = true;
    } else {
      console.log('  ✅ EX-6.0-12  运行时 0 JS 报错 / 0 console.error');
    }

    if (info.overflowX > 4) {
      console.log(`  ❌ EX-6.0-12  1440px 视口存在横向溢出（+${info.overflowX}px）`);
      failed = true;
    } else {
      console.log(`  ✅ EX-6.0-12  1440px 视口无横向溢出（Δ=${info.overflowX || 0}px）`);
    }

    if (info.emptyVizs && info.emptyVizs.length) {
      console.log('  ❌ EX-6.0-12  可视化载体渲染为空（0×0）：' + info.emptyVizs.join('、'));
      failed = true;
    }

    if (info.deadTabs && info.deadTabs.length) {
      console.log('  ❌ EX-6.0-12  子 Tab 切换失效（死按钮）：' + info.deadTabs.join('、'));
      failed = true;
    }
    if (info.emptyTabs && info.emptyTabs.length) {
      console.log('  ❌ EX-6.0-12  点击后存在空壳子 Tab：' + info.emptyTabs.join('、'));
      failed = true;
    }
    if (info.hasDrawerTrigger && !info.drawerOpened) {
      console.log('  ❌ EX-6.0-12  存在抽屉触发器但点击后未能打开抽屉');
      failed = true;
    }
    if (info.hasModalTrigger && !info.modalOpened) {
      console.log('  ❌ EX-6.0-12  存在弹窗触发器但点击后未能打开弹窗');
      failed = true;
    }
    if (info.statesTested >= 2 && !info.stateChanged) {
      console.log('  ❌ EX-6.0-12  演示态切换器点击后页面无任何 DOM 变化（疑似空壳切换器）');
      failed = true;
    }

    if (!failed) {
      const ixSummary = info.ixTested ? `、${info.ixTested} 个 data-ix 交互点（DOM/态响应 ${info.ixResponded}/${info.ixTested}）` : '';
      console.log(`  ✅ EX-6.0-12  交互冒烟真断言通过：${info.pages || 0} 页、${info.tabsTested || 0} 子 Tab、${info.statesTested || 0} 演示态${ixSummary}（抽屉=${info.drawerOpened} / 弹窗=${info.modalOpened}）`);
      if (info.ixSilent && info.ixSilent.length) {
        console.log('  ⚠️ [P2·WARN] EX-6.0-12  以下 data-ix 触发后未检测到类/文本变化（若为纯 CSS :hover 请人工核验）：' + info.ixSilent.join('、'));
      }
    }

    process.exitCode = failed ? 1 : 0;
  } catch (err) {
    console.log('  ❌ EX-6.0-12  无头浏览器冒烟失败（' + err.message + '），按 Fail-Closed 铁律阻断准出');
    process.exitCode = 1;
  } finally {
    if (cdp) cdp.close();
    if (session) await session.close();
  }
}

main();
