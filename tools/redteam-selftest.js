#!/usr/bin/env node
/**
 * 织雨 · 门禁本体红队反作弊回归测试套件 (Gate-of-Gates)
 *
 * 用法：
 *   node tools/redteam-selftest.js
 *
 * 定位（2026-12-04 固化）：
 *   把全量红队审计暴露的 10 类核心作弊/假绿灯路径固化为永久必红（MUST FAIL）用例；
 *   今后每次修改门禁脚本后必跑，防止漏洞回退。
 */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { execSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-redteam-'));

function runCmd(cmd) {
  try {
    const out = execSync(cmd, { cwd: ROOT, stdio: 'pipe', timeout: 15000 }).toString();
    return { ok: true, code: 0, out };
  } catch (e) {
    return {
      ok: false,
      code: e.status || 1,
      out: ((e.stdout || '').toString() + '\n' + (e.stderr || '').toString()).trim(),
    };
  }
}

function writeTmp(name, content) {
  const p = path.join(TMP, name);
  fs.writeFileSync(p, content, 'utf8');
  return p;
}

const cases = [
  {
    id: 'RT-01',
    name: '草图 SVG 深底深字黑块（CSS fill 覆盖属性 fill）→ V-16 必拦',
    run() {
      const f = writeTmp('rt01.html', `<style>.svglbl-strong{fill:#1F232B;font-size:12px}</style><svg width="300" height="100"><g><rect x="0" y="0" width="120" height="40" fill="#1F232B"/><text x="10" y="25" fill="#FFFFFF" class="svglbl-strong">VPN 网关 GW-02</text></g></svg>`);
      const r = runCmd(`node tools/visual-audit.js "${f}" --profile=sketch --only=V-16 --no-measure`);
      return !r.ok && /SVG 文本/.test(r.out);
    },
  },
  {
    id: 'RT-02',
    name: 'V-20 安全页祖先文本穿透（body 含风险告警，可视化排名误用红仍必拦）',
    run() {
      const f = writeTmp('rt02.html', `<body><h1>安全风险告警中心</h1><div data-viz="bar"><div class="row"><span>资产A</span><i class="bar-fill" style="background:#CF171D">100</i></div></div></body>`);
      const r = runCmd(`node tools/visual-audit.js "${f}" --profile=demo --only=V-20 --no-measure`);
      return !r.ok && /排名\/进度/.test(r.out);
    },
  },
  {
    id: 'RT-03',
    name: 'data-demo-chrome="true" 挂 body 核弹豁免绕过 → V-16 必拦',
    run() {
      const f = writeTmp('rt03.html', `<body data-demo-chrome="true"><div data-demo-page="Page-01"><p style="color:#BEC3CC;background:#FFFFFF">低对比度正文测试</p></div></body>`);
      const r = runCmd(`node tools/visual-audit.js "${f}" --profile=demo --only=V-16 --no-measure`);
      return !r.ok && /V-16/.test(r.out);
    },
  },
  {
    id: 'RT-04',
    name: '套 data-viz="REF" 绕过 VIZ2-ATTACK-PATH 与 VIZ2-KPI-STRIP → viz-audit 必双拦',
    run() {
      const f = writeTmp('rt04.html', `<h5 id="page-01">Page-01 攻击路径全景</h5><div class="wf-container"><div class="wf-kpi--strip"><div class="wf-kpi-item">2846</div><div class="wf-kpi-item">412</div><div class="wf-kpi-item">24</div></div><div data-viz="REF"><svg width="400" height="200"><rect width="100" height="40"/><rect width="100" height="40"/><line x1="0" y1="0" x2="100" y2="0"/><text>攻击路径拓扑 遏制点</text></svg></div></div><div class="viz-decl"><b>件型键</b></td><td>REF</td>语义：攻击路径拓扑，资产未覆盖，草图P1，微调色值</div>`);
      const r = runCmd(`node tools/viz-audit.js "${f}"`);
      return !r.ok && /VIZ2-ATTACK-PATH/.test(r.out) && /VIZ2-KPI-STRIP/.test(r.out);
    },
  },
  {
    id: 'RT-05',
    name: '杜撰 CHART-FAKE 与空壳 data-viz="VIZ2-KPI-STRIP" → viz-audit 必双拦',
    run() {
      const f = writeTmp('rt05.html', `<h5 id="page-01">Page-01 概览</h5><div class="wf-container"><div data-viz="CHART-FAKE"><div>1234567890</div></div><div data-viz="VIZ2-KPI-STRIP"></div></div><div class="viz-decl"><b>件型键</b></td><td>CHART-FAKE</td></div><div class="viz-decl"><b>件型键</b></td><td>VIZ2-KPI-STRIP</td></div>`);
      const r = runCmd(`node tools/viz-audit.js "${f}"`);
      return !r.ok && /CHART-FAKE/.test(r.out) && /空壳/.test(r.out);
    },
  },
  {
    id: 'RT-06',
    name: 'EX-1.3 全文出现感受点/场景但局部 B1 无来源 → 禁止全文短路，必拦',
    run() {
      const f = writeTmp('rt06.md', `# 03 突破点\n这里提到了感受点和场景。\n| B1 | 随便画个图 |\n| B2 | 另一个普通图 |\n`);
      const r = runCmd(`node tools/gate.js ex 1.3 "${f}"`);
      return !r.ok && /EX-1\.3-02/.test(r.out) && /EX-1\.3-04/.test(r.out) && /EX-1\.3-06/.test(r.out);
    },
  },
  {
    id: 'RT-07',
    name: 'SP-D-07 裸 120ms 延迟指标骗过动效微契约 → 必拦',
    run() {
      const f = writeTmp('rt07.html', `<h3>编码契约</h3><h4>① 交互逻辑与状态机</h4><table><tr><th>触发元素</th><th>交互动作</th><th>系统响应</th></tr><tr><td>btn</td><td>click</td><td>响应耗时 120ms</td></tr></table><h4>② 数据口径与演示数据集</h4><p>这里是充足的数据口径说明，包含对象、时间范围与去重规则。</p><h4>③ 组件、Token 与全局样式</h4><p>仅列组件与颜色，完全没有动效规范引用，延迟指标 120ms。</p><h4>④ 固定文案与状态词表</h4><p>这里是充足的固定文案与状态词表说明内容。</p><h4>⑤ 验收清单</h4><p>这里是充足的验收清单与手工自测步骤说明。</p><h4>⑥ 实现边界</h4><p>这里是充足的实现边界与不做清单说明内容。</p>`);
      const r = runCmd(`node tools/gate.js sp "${f}"`);
      return !r.ok && /SP-D-07/.test(r.out) && /SP-D-08/.test(r.out);
    },
  },
  {
    id: 'RT-08',
    name: 'EX-6.0-07 Demo 空壳 data-demo-pane（原死代码现已激活）→ 必拦',
    run() {
      const spec = writeTmp('rt08-spec.html', `<h5 id="page-01">Page-01 主页</h5><button data-wf-tab="t1">规则（4）</button>`);
      const demo = writeTmp('rt08-demo.html', `<div data-demo-page="Page-01"><button data-demo-tab="t1">规则（4）</button><div data-demo-pane="t1"></div></div><div data-demo-chrome="true"><button data-demo-state="normal">正常</button></div><style>:root{--motion-dur-fast:150ms}@media(prefers-reduced-motion:reduce){}</style><script>const AppState={};</script>`);
      const r = runCmd(`node tools/gate.js demo "${demo}" "${spec}"`);
      return !r.ok && /空壳/.test(r.out);
    },
  },
  {
    id: 'RT-09',
    name: 'EX-6.0-11 #spec-contract 拦截 Demo 静默改表头/文案/状态/资产键 → 必拦',
    run() {
      const spec = writeTmp('rt09-spec.html', `<h5 id="page-01">Page-01 遏制点详情</h5><div data-viz="VIZ2-ATTACK-PATH"></div><script type="application/json" id="spec-contract">{"tableHeaders":["决策依据","杠杆范围"],"fixedCopy":["KCP-07 · 运维跳板"],"vizKeys":["VIZ2-ATTACK-PATH"],"seedStates":["治理中"]}</script>`);
      const demo = writeTmp('rt09-demo.html', `<div data-demo-page="Page-01"><div data-viz="REF"></div><table><thead><tr><th>五项依据</th><th>覆盖杠杆</th></tr></thead></table><span>待处理</span><span>KCP-07 · 运维跳板</span></div><div data-demo-chrome="true"><button data-demo-state="normal">正常</button></div><style>:root{--motion-dur-fast:150ms}@media(prefers-reduced-motion:reduce){}</style><script>const AppState={};</script>`);
      const r = runCmd(`node tools/gate.js demo "${demo}" "${spec}"`);
      return !r.ok && /EX-6\.0-11/.test(r.out) && /决策依据/.test(r.out) && /杠杆范围/.test(r.out) && /治理中/.test(r.out) && /VIZ2-ATTACK-PATH/.test(r.out);
    },
  },
  {
    id: 'RT-10',
    name: 'gate-demo.sh --no-visual --no-smoke 跳过开关 Fail-Closed → 必阻断',
    run() {
      const spec = writeTmp('rt10-spec.html', `<h5 id="page-01">Page-01</h5>`);
      const demo = writeTmp('rt10-demo.html', `<div data-demo-page="Page-01"></div><div data-demo-chrome="true"><button data-demo-state="normal">正常</button></div><style>:root{--motion-dur-fast:150ms}@media(prefers-reduced-motion:reduce){}</style><script>const AppState={};</script>`);
      const r = runCmd(`bash tools/gate-demo.sh "${demo}" "${spec}" --no-visual --no-smoke`);
      return !r.ok && /Fail-Closed/.test(r.out);
    },
  },
  {
    id: 'RT-11',
    name: 'EX-1.4-22 拦截概念原型“主图 3 根色条 100% 同质复读 KPI 数字”假漏斗 → 必拦',
    run() {
      const sample = fs.readFileSync(path.join(ROOT, 'tools/fixtures/ex-1.4-good-sample.html'), 'utf8');
      const injected = sample.replace(
        /<div class="hero viz chart" data-hero[^>]*>/,
        `<div class="wf-kpi--strip"><div class="wf-kpi-item"><span>攻击路径</span><b>1,240</b></div><div class="wf-kpi-item"><span>高危路径</span><b>186</b></div><div class="wf-kpi-item"><span>核心资产</span><b>74</b></div><div class="wf-kpi-item"><span>遏制点</span><b>38</b></div></div><div class="hero viz" data-hero><div class="bar-fill" style="width:90%">1,240 路径</div><div class="bar-fill" style="width:45%">186 高危</div><div class="bar-fill" style="width:20%">74 资产 / 38 遏制</div></div><div style="display:none">`
      ).replace('</svg></div>', '</svg></div></div>');
      const f = writeTmp('rt11-echo.html', injected);
      const r = runCmd(`node tools/gate.js ex 1.4 "${f}"`);
      return !r.ok && /同质复读/.test(r.out);
    },
  },
  {
    id: 'RT-12',
    name: 'SP-S-08 强闭环 B：_output/ 缺 04-装配台账 或表 3 漏写 #VARIANT → gate-sp 必双拦',
    run() {
      const outDir = path.join(TMP, '_output', 'rt12-biz');
      fs.mkdirSync(outDir, { recursive: true });
      const specHtml = `<div class="doc"><div class="doc-tabs"></div><h2 class="part">Part1</h2><h3>3. 目标</h3><ul><li><b>威胁处置治理</b>：让一线在 10 分钟内闭环 1 条路径</li></ul><h3>4. 突破</h3><table><tr><td>B1</td><td>慢</td><td>快</td><td>原则1</td></tr></table><h3>5. 页面</h3><table><tr><th>编号</th><th>所属菜单</th><th>名称</th></tr><tr><td>P1</td><td>安全监测</td><td>路径全景（B1）</td></tr></table><h2 class="part">Part2</h2><section id="pane-part2" class="tab-pane on"><h4>6.1 定性</h4><p>方案来源：用户选定 方案一</p><h4>6.2 匹配</h4><table><tr><td>场景 1</td><td>B1</td></tr></table><h4 class="domain">7.1 安全监测</h4><h5 id="page-01">Page-01 路径全景</h5><div class="wf-container"><div class="viz-embed" data-viz="VIZ2-KPI-STRIP" data-viz-variant="E"><div class="kpi-comp-grid"><div class="kpi-comp-card"><div class="kpi-stack-bar">1240</div></div></div></div></div><div class="wf-annotation">进入：导航菜单 ｜ 去向：Page-01</div><table><caption>映射清单</caption><tr><td>KPI</td><td>VIZ2-KPI-STRIP#E</td><td>D11-EP07 ⑤</td></tr></table><div class="viz-decl" data-decl-viz="VIZ2-KPI-STRIP" data-decl-variant="E"><table><tr><td><b>件型键</b></td><td>VIZ2-KPI-STRIP#E</td></tr></table></div><h3>编码契约</h3><h4>① 交互逻辑与状态机</h4><table><tr><th>页面</th><th>触发元素</th><th>交互动作</th><th>系统响应</th></tr><tr><td>Page-01</td><td>卡</td><td>点击</td><td>筛选</td></tr></table><h4>② 数据口径与演示数据集</h4><p>数据口径充足说明文字超过三十个字符用于测试通过检查。</p><h4>③ 组件、Token 与全局样式</h4><p>引用 design-motion.md 规范，抽屉 transition 与 Tab 动效平滑过渡。</p><h4>④ 固定文案与状态词表</h4><p>固定文案与状态词表充足说明文字超过三十个字符用于测试。</p><h4>⑤ 验收清单</h4><p>验收清单与手工自测步骤充足说明文字超过三十个字符测试。</p><h4>⑥ 实现边界</h4><p>实现边界与不做清单充足说明文字超过三十个字符用于测试。</p></section></div><script type="application/json" id="spec-contract">{"vizKeys":["VIZ2-KPI-STRIP#E"]}</script>`;
      const specFile = path.join(outDir, 'design-spec-rt12.html');
      fs.writeFileSync(specFile, specHtml, 'utf8');
      // Case A: 缺少 04-装配台账-*.md
      const rMissing = runCmd(`node tools/gate.js sp "${specFile}"`);
      // Case B: 存在 04-装配台账 但表 3 只写 VIZ2-KPI-STRIP 漏写 #E
      fs.writeFileSync(path.join(outDir, '04-装配台账-rt12.md'), `# Part2 装配台账\n## 表1\nPage-01 承接\n## 表2\nPart1 现状：窄漏斗 → 命中 D12-EP01 → Part2 修正为置顶 KPI\n## 表3\nPage-01 使用 VIZ2-KPI-STRIP 概览条（漏写具体变体号）\n`, 'utf8');
      const rNoVar = runCmd(`node tools/gate.js sp "${specFile}"`);
      // Case C: 补齐 VIZ2-KPI-STRIP#E 后 SP-S-08 应通过
      fs.writeFileSync(path.join(outDir, '04-装配台账-rt12.md'), `# Part2 装配台账\n## 表1\nPage-01 承接\n## 表2\nPart1 现状：窄漏斗 → 命中 D12-EP01 → Part2 修正为置顶 KPI\n## 表3\nPage-01 使用 VIZ2-KPI-STRIP#E 总分构成多栏卡\n`, 'utf8');
      const rGoodLedger = runCmd(`node tools/gate.js sp "${specFile}"`);
      return !rMissing.ok && /SP-S-08/.test(rMissing.out)
        && !rNoVar.ok && /SP-S-08/.test(rNoVar.out) && /#VARIANT/.test(rNoVar.out)
        && /✅ SP-S-08/.test(rGoodLedger.out);
    },
  },
  {
    id: 'RT-13',
    name: 'Batch C 视觉墨水包络 + 版式倒装 + 未打标窄图占通栏（复刻问题 1 实拍）→ V-04 & V-05 必双拦',
    run() {
      const f = writeTmp('rt13-problem1.html', `<!doctype html><html><head><meta charset="utf-8"><style>*{box-sizing:border-box}body{margin:0;padding:24px;background:#F5F7FA;font:14px/22px sans-serif}.hero{background:#FFFFFF;padding:16px;margin-bottom:16px}.funnel-wrap{width:420px;margin:12px auto}.bar-fill{height:24px;border-radius:4px;margin:8px 0;color:#fff;padding:0 10px;font-size:12px}.wf-kpi--strip{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}.wf-kpi-item{background:#FFFFFF;padding:16px;height:96px}</style></head><body data-mode="prototype"><div class="proto-toolbar"><div class="plan-bar"><div class="tab on" data-tab="pa" data-plan="A">方案一</div></div></div><section class="panel on" id="pa" data-plan="A"><section class="scene on" data-scene="S1"><div class="proto-stage"><div class="page active" data-step="S1-1" data-page="P1"><div class="frame"><div class="hero" data-hero><h4 style="margin:0;width:100%;text-align:center">攻击路径风险漏斗</h4><div class="funnel-wrap"><div class="bar-fill" style="width:100%;background:#1C6EFF">1,240 路径</div><div class="bar-fill" style="width:65%;background:#A35F40">186 高危</div><div class="bar-fill" style="width:35%;background:#CF171D">38 遏制</div></div></div><div class="wf-kpi--strip"><div class="wf-kpi-item"><b style="font-size:24px;display:block;width:60px">1240</b><span style="font-size:12px">攻击路径</span></div><div class="wf-kpi-item"><b style="font-size:24px;display:block;width:60px">186</b><span style="font-size:12px">高危路径</span></div><div class="wf-kpi-item"><b style="font-size:24px;display:block;width:60px">74</b><span style="font-size:12px">核心资产</span></div><div class="wf-kpi-item"><b style="font-size:24px;display:block;width:60px">38</b><span style="font-size:12px">遏制点</span></div></div></div></div></div></section></section></body></html>`);
      const r = runCmd(`node tools/visual-audit.js "${f}" --profile=sketch --only=V-04,V-05 --measure-fail`);
      return !r.ok
        && /❌ V-04/.test(r.out)
        && /❌ V-05/.test(r.out)
        && /版式倒装/.test(r.out)
        && /内容宽仅占/.test(r.out)
        && /单值空洞 KPI/.test(r.out);
    },
  },
  {
    id: 'RT-14',
    name: 'Batch C 原型多态全遍历：首屏 P1 合规、隐藏在方案二 #pb Step 2 的留白坏块 → V-05 必抓出',
    run() {
      const f = writeTmp('rt14-multistate.html', `<!doctype html><html><head><meta charset="utf-8"><style>*{box-sizing:border-box}body{margin:0;padding:24px;background:#F5F7FA;font:14px/22px sans-serif}.panel,.scene,.page{display:none}.panel.on,.scene.on,.page.active{display:block}.card-flat{background:#fff;padding:16px;min-height:180px}</style></head><body data-mode="prototype"><div class="proto-toolbar"><div class="plan-bar"><div class="tab on" data-tab="pa" data-plan="A">方案一</div><div class="tab" data-tab="pb" data-plan="B">方案二</div></div></div><section class="panel on" id="pa" data-plan="A"><section class="scene on" data-scene="S1"><div class="step-bar"><button class="step-pill on" data-step="S1-1">Step 1</button></div><div class="proto-stage"><div class="page active" data-step="S1-1" data-page="P1"><div class="frame"><div class="card-flat"><table style="width:100%;height:150px"><tr><td>首屏饱满合规内容 A</td><td>100% 宽度填满</td></tr><tr><td>第二行数据</td><td>200ms</td></tr></table></div></div></div></div></section></section><section class="panel" id="pb" data-plan="B"><section class="scene on" data-scene="S1"><div class="step-bar"><button class="step-pill on" data-step="S1-1">Step 1</button><button class="step-pill" data-step="S1-2">Step 2</button></div><div class="proto-stage"><div class="page active" data-step="S1-1" data-page="P1"><div class="frame"><div class="card-flat"><table style="width:100%;height:150px"><tr><td>方案二首步也合规</td><td>100% 宽度</td></tr></table></div></div></div><div class="page" data-step="S1-2" data-page="P2"><div class="frame"><div class="card-flat" style="min-height:320px"><h4 style="margin:0">隐藏在方案二第2步的空洞卡片</h4><p style="margin:4px 0 0;width:120px">仅一行窄字</p></div></div></div></div></section></section><script>document.querySelectorAll('.panel').forEach(panel=>{const pills=[...panel.querySelectorAll('.step-pill')];const pages=[...panel.querySelectorAll('.page')];pills.forEach(pl=>pl.addEventListener('click',()=>{const s=pl.getAttribute('data-step');pills.forEach(x=>x.classList.toggle('on',x===pl));pages.forEach(pg=>pg.classList.toggle('active',pg.getAttribute('data-step')===s));}));});</script></body></html>`);
      const r = runCmd(`node tools/visual-audit.js "${f}" --profile=sketch --only=V-05 --measure-fail`);
      return !r.ok && /\[B·S1-2·P2\]/.test(r.out);
    },
  },
  {
    id: 'RT-15',
    name: 'Batch C V-06 工具栏语义分离：左槽混放「只看核心资产」过滤开关 + 右侧无 ▾ 箭头伪下拉器 → 必双拦',
    run() {
      const f = writeTmp('rt15-toolbar.html', `<div class="filter-bar" data-region="filter-bar"><div class="act-group"><span class="ui-ctrl">☐ 只看核心资产</span><button class="btn p" data-act="update">立即更新</button></div><div class="query-group"><span class="ui-ctrl">入口：全部</span><span class="ui-ctrl">边置信度：≥0.80</span><input class="ui-input" type="search" value="搜索资产"></div></div>`);
      const r = runCmd(`node tools/visual-audit.js "${f}" --profile=sketch --only=V-06 --no-measure`);
      return !r.ok && /状态过滤开关混入左侧/.test(r.out) && /缺少下拉箭头指示/.test(r.out);
    },
  },
  {
    id: 'RT-16',
    name: 'Batch D EX-1.4-34 拦截手写伪 prototype 外壳（挂羊头缺 toggle / 全页展开长卷 / 初始开标注）→ 必全拦',
    run() {
      const sample = fs.readFileSync(path.join(ROOT, 'tools/fixtures/ex-1.4-good-sample.html'), 'utf8');
      const fakeShell = sample
        .replace('<body data-mode="prototype">', '<body data-mode="prototype" class="show-annot">')
        .replace(/data-annot-toggle/g, 'data-fake-btn')
        .replace('.page { display: none; }', '.page { display: block; }')
        .replace('.pt, .notes, .tkn, .pane-tag, .view-decl { display: none; }', '.pane-tag { display: none; }');
      const f = writeTmp('rt16-fakeshell.html', fakeShell);
      const r = runCmd(`node tools/gate.js ex 1.4 "${f}"`);
      return !r.ok
        && /五件套①违规/.test(r.out)
        && /五件套②缺失/.test(r.out)
        && /五件套④违规/.test(r.out)
        && /五件套⑤违规/.test(r.out);
    },
  },
  {
    id: 'RT-17',
    name: 'Batch D 跨 Agent 端口占用自适应回退 + 沙箱拦截明确提权指引（严禁误导 --no-measure）→ 必过',
    run() {
      const rPort = runCmd(`node -e '
        const http = require("http");
        const { execFileSync } = require("child_process");
        const srv = http.createServer((q, s) => { s.writeHead(200); s.end("{\\"busy\\":1}"); });
        srv.listen(0, "127.0.0.1", () => {
          const p = String(srv.address().port);
          try {
            const out = execFileSync(process.execPath, ["tools/visual-audit.js", "tools/fixtures/visual/v-05-good.html", "--only=V-05"], {
              env: Object.assign({}, process.env, { CDP_PORT: p, CDP_TRANSPORT: "port" })
            }).toString();
            process.exit(out.includes("✅") ? 0 : 1);
          } finally { srv.close(); }
        });
      '`);
      const rSandbox = runCmd(`node -e '
        const { spawnSync } = require("child_process");
        const r = spawnSync(process.execPath, ["tools/visual-audit.js", "tools/fixtures/visual/v-05-good.html", "--only=V-05"], {
          env: Object.assign({}, process.env, { CDP_PORT: "65530", CHROME_PATH: "/nonexistent/sandbox-blocked-chrome" })
        });
        console.log((r.stdout || "").toString() + (r.stderr || "").toString());
        process.exit(r.status || 0);
      '`);
      return rPort.ok && !rSandbox.ok && /跨 Agent 沙箱提权指引/.test(rSandbox.out) && /严禁添加 --no-measure|严禁加 --no-measure/.test(rSandbox.out);
    },
  },
  {
    id: 'RT-18',
    name: 'Batch E1 Part1 block-ledger 前置定性 + 封死 REF 编借口绕过 KPI/桑基/构成 → SP-W-12 & SP-S-08 必双拦',
    run() {
      const outDir = path.join(TMP, '_output', 'rt18-biz');
      fs.mkdirSync(outDir, { recursive: true });
      const sketchHtml = `<!doctype html><html><body data-mode="prototype"><details class="handoff"><summary>交接件</summary><table class="clean block-ledger"><thead><tr><th>方案</th><th>页面</th><th>区块名称</th><th>承载类型</th><th>设计呈现定义</th></tr></thead><tbody><tr><td>方案一</td><td>P1</td><td>顶部攻击路径KPI条</td><td>kpi-strip</td><td>4项核心指标与高/中/低危构成条</td></tr><tr><td>方案一</td><td>P1</td><td>路径风险分布桑基</td><td>sankey</td><td>入口到风险到资产流带分布</td></tr><tr><td>方案一</td><td>P1</td><td>业务影响构成</td><td>bar-chart</td><td>资产/凭证/数据堆叠横向条</td></tr></tbody></table><table class="clean ph-ledger"><thead><tr><th>编号</th><th>方案</th><th>页面</th><th>类型</th><th>位置</th><th>文案</th><th>能力项</th></tr></thead><tbody></tbody></table></details></body></html>`;
      const sketchFile = path.join(outDir, '草图-rt18.html');
      fs.writeFileSync(sketchFile, sketchHtml, 'utf8');
      // 模拟 12.07 翻车现场：全部走 REF，并编造“标准 KPI 条不支持分段点击过滤 / VIZ2-SANKEY 不适用”等借口
      const badSpec = `<div class="doc"><div class="doc-tabs"></div><h2 class="part">Part1</h2><h3>3. 目标</h3><ul><li><b>攻击路径收敛</b>：10 分钟内定界高危遏制点</li></ul><h3>4. 突破</h3><table><tr><td>B1</td><td>慢</td><td>快</td><td>原则1</td></tr></table><h3>5. 页面</h3><table><tr><th>编号</th><th>所属菜单</th><th>名称</th></tr><tr><td>P1</td><td>攻击路径治理</td><td>攻击全景（B1）</td></tr></table><h2 class="part">Part2</h2><section id="pane-part2" class="tab-pane on"><h4>6.1 定性</h4><p>方案来源：用户选定 方案一</p><h4>6.2 匹配</h4><table><tr><td>场景 1</td><td>B1</td></tr></table><h4 class="domain">7.1 攻击路径治理</h4><h5 id="page-01">Page-01 攻击全景</h5><div class="wf-container"><div class="wf-shell"><div class="wf-body"><div data-viz="REF"><div class="wf-kpi--strip"><div class="wf-kpi-item">有效路径 247</div><div class="wf-kpi-item">高危路径 86</div><div class="wf-kpi-item">核心资产 9</div><div class="wf-kpi-item">遏制点 35</div></div></div><div data-viz="REF"><svg width="480" height="180"><rect width="80" height="40"/><rect width="80" height="40"/><path d="M80 20 L200 20"/><text>路径风险分布 入口到风险流带 桑基</text></svg></div><div data-viz="REF"><div>业务影响构成 堆叠占比：服务器 86 · 终端 174 · 应用 52</div></div></div></div></div><div class="wf-annotation">进入：导航菜单 ｜ 去向：Page-01</div><div class="viz-decl"><table><tr><td><b>件型键</b></td><td>REF</td></tr><tr><td><b>语义</b></td><td>KPI 条：标准 VIZ2-KPI-STRIP 不支持分段点击过滤，故排除走 REF，草图 P1，微调色值</td></tr></table></div><div class="viz-decl"><table><tr><td><b>件型键</b></td><td>REF</td></tr><tr><td><b>语义</b></td><td>桑基流带：VIZ2-SANKEY 不适用当前三列布局，原因差异走 REF，草图 P1，微调色值</td></tr></table></div><div class="viz-decl"><table><tr><td><b>件型键</b></td><td>REF</td></tr><tr><td><b>语义</b></td><td>业务影响构成：自定义构成条，语义不符走 REF，草图 P1，微调色值</td></tr></table></div><h3>编码契约</h3><h4>① 交互逻辑与状态机</h4><table><tr><th>页面</th><th>触发元素</th><th>交互动作</th><th>系统响应</th></tr><tr><td>Page-01</td><td>卡</td><td>点击</td><td>筛选</td></tr></table><h4>② 数据口径与演示数据集</h4><p>数据口径充足说明文字超过三十个字符用于测试通过检查。</p><h4>③ 组件、Token 与全局样式</h4><p>引用 design-motion.md 规范，抽屉 transition 与 Tab 动效平滑过渡。</p><h4>④ 固定文案与状态词表</h4><p>固定文案与状态词表充足说明文字超过三十个字符用于测试。</p><h4>⑤ 验收清单</h4><p>验收清单与手工自测步骤充足说明文字超过三十个字符测试。</p><h4>⑥ 实现边界</h4><p>实现边界与不做清单充足说明文字超过三十个字符用于测试。</p></section></div><script type="application/json" id="spec-contract">{"vizKeys":[]}</script>`;
      const specFile = path.join(outDir, 'design-spec-rt18.html');
      fs.writeFileSync(specFile, badSpec, 'utf8');
      fs.writeFileSync(path.join(outDir, '04-装配台账-rt18.md'), `# Part2 装配台账\n## 表1\nPage-01 承接\n## 表2\nPart1 现状：完整 → 命中 D12-EP01 → Part2 沿用\n## 表3\nPage-01 全部走 REF 定制手绘（试图甩进 REF 绕过 Catalog）\n`, 'utf8');
      const r = runCmd(`node tools/gate.js sp "${specFile}" "${sketchFile}"`);
      return !r.ok
        && /SP-W-12/.test(r.out)
        && /VIZ2-SANKEY/.test(r.out)
        && /VIZ2-KPI-STRIP/.test(r.out)
        && /block-ledger/.test(r.out)
        && /SP-S-08/.test(r.out);
    },
  },
  {
    id: 'RT-19',
    name: 'Batch E2 同行双栏不等高（差 12px > 2px）+ 改名 .wf-panel 试图逃避 V-24/V-05 → V-05 真量测必拦',
    run() {
      const f = writeTmp('rt19-unequal-panel.html', `<!doctype html><html><head><meta charset="utf-8"><style>*{box-sizing:border-box}body{margin:0;background:#F7F9FC;font:12px/20px sans-serif}.doc{padding:24px}.wf-shell{background:#FFFFFF;border:1px solid #E1E5EB}.wf-body{padding:16px;background:#F7F9FC}.wf-row{display:flex;gap:12px;align-items:stretch}.wf-col{flex:1;min-width:0}.wf-panel{background:#FFFFFF;border:1px solid #E1E5EB;padding:12px 16px}</style></head><body><div class="doc"><div class="wf-shell"><div class="wf-body"><div class="wf-row"><div class="wf-col"><div class="wf-panel" style="height:280px"><h4>路径风险分布</h4><p>互联网 168 / 办公网 63 / 分支机构 16</p></div></div><div class="wf-col"><div class="wf-panel" style="height:268px"><h4>业务影响构成</h4><p>服务器 86 / 终端 174 / 应用 52</p></div></div></div></div></div></div></body></html>`);
      const r = runCmd(`node tools/visual-audit.js "${f}" --profile=wireframe --only=V-05`);
      return !r.ok && /同行容器不等高/.test(r.out) && /12px/.test(r.out);
    },
  },
  {
    id: 'RT-20',
    name: 'Batch E3 REF 可视化误用反例橙 #FA8C16 及 UI 暗色 #1458CC/#088060/#454C59 实心条 → SP-A-03 & V-14 必双拦',
    run() {
      const f = writeTmp('rt20-dirty-colors.html', `<!doctype html><html><head><meta charset="utf-8"><style>*{box-sizing:border-box}body{margin:0;background:#F7F9FC;color:#2F3540;font:12px/20px sans-serif}.doc{background:#FFFFFF}.wf-shell{background:#FFFFFF}.wf-body{padding:16px;background:#F7F9FC}.bar{height:24px;color:#FFFFFF;padding:0 8px}</style></head><body><div class="doc"><h2 class="part">Part1</h2><h2 class="part">Part2</h2><h3 id="sec7">7. 方案</h3><h5 id="page-01">Page-01</h5><div class="wf-container"><div class="wf-shell"><div class="wf-body"><div data-viz="REF"><div class="bar" style="background:#1458CC">服务器 86</div><div class="bar" style="background:#088060">凭证 47</div><div class="bar" style="background:#FA8C16">数据 128</div><div class="bar" style="background:#454C59">低危 39</div><svg width="200" height="40"><rect x="0" y="0" width="120" height="24" fill="#FA8C16"/></svg></div></div></div></div><div class="viz-decl"><table><tr><td><b>件型键</b></td><td>REF / 资产未覆盖</td></tr><tr><td><b>语义</b></td><td>自定义测试图形，资产未覆盖，溯源草图 P1，微调色值对齐 Token</td></tr></table></div></div></body></html>`);
      const rSelf = runCmd(`bash tools/design-spec-selfcheck.sh "${f}"`);
      const rV14 = runCmd(`node tools/visual-audit.js "${f}" --profile=wireframe --only=V-14 --no-measure`);
      return !rSelf.ok && /#FA8C16/.test(rSelf.out)
        && !rV14.ok && /REF 可视化误用 UI 暗色\/反例色/.test(rV14.out);
    },
  },
  {
    id: 'RT-21',
    name: 'Batch E4 正向集成标杆：5.0 等高模板 + VIZ2-KPI-STRIP#E + viz-engine 重算 VIZ2-SANKEY + 多异构 .wf-card → 0 误杀全绿',
    run() {
      const vizRef = require('./viz-ref');
      const vizEngine = require('./viz-engine');
      const catalog = vizRef.loadCatalog();
      const embeds = vizRef.loadEmbeds();
      const kpiResolved = vizRef.resolveItem(catalog, 'VIZ2-KPI-STRIP#E');
      const sankeyResolved = vizRef.resolveItem(catalog, 'VIZ2-SANKEY#DEFAULT');
      const barResolved = vizRef.resolveItem(catalog, 'VIZ2-CHART-BAR#STACKED');
      const kpiSnippet = vizRef.formatEmbedSnippet(embeds, kpiResolved.item, kpiResolved.variant, 'both')
        .replace(/有效攻击路径构成/g, '全网有效路径总览')
        .replace(/2,846/g, '247')
        .replace(/412/g, '86')
        .replace(/1,326/g, '122')
        .replace(/1,108/g, '39')
        .replace(/14\.5%/g, '34.8%')
        .replace(/46\.6%/g, '49.4%')
        .replace(/38\.9%/g, '15.8%')
        .replace(/24<\/span><span[^>]*> \/ 37/g, '9</span><span style="font-size:16px;font-weight:500;color:var(--text-weak);"> / 32')
        .replace(/64\.9%/g, '28.1%')
        .replace(/含财务核心库、ERP 数据库等 9 个 L1 资产/g, '含核心交易库、域控主节点等 9 个核心资产')
        .replace(/>18</g, '>35<')
        .replace(/3 个 P0 待处置/g, '6 个 P0 优先遏制');
      const sankeyCss = vizRef.formatEmbedSnippet(embeds, sankeyResolved.item, sankeyResolved.variant, 'css');
      const barSnippet = vizRef.formatEmbedSnippet(embeds, barResolved.item, barResolved.variant, 'both')
        .replace(/堆叠柱状图 · 总量与等级构成/g, '业务影响构成（资产 / 凭证 / 数据）')
        .replace(/仅顶段圆角/g, '按影响对象类型拆解')
        .replace(/11-24/g, '服务器').replace(/11-25/g, '终端').replace(/11-26/g, '应用')
        .replace(/11-27/g, 'VPN凭证').replace(/11-28/g, '域账号').replace(/11-29/g, '客户数据').replace(/11-30/g, '源码库');
      const customSankeySvg = vizEngine.renderSankeySVG({
        width: 560, height: 210, unit: '条',
        columns: [
          [{ id: 'inet', label: '互联网', value: 168, color: '#1C6EFF' }, { id: 'oa', label: '办公网', value: 63, color: '#0BA7B5' }, { id: 'br', label: '分支机构', value: 16, color: '#6366F1' }],
          [{ id: 'hi', label: '高危', value: 86, color: '#D9363E' }, { id: 'md', label: '中危', value: 122, color: '#FA721B' }, { id: 'lo', label: '低危', value: 39, color: '#64748B' }],
          [{ id: 'core', label: '核心资产', value: 83, color: '#1C6EFF' }, { id: 'oth', label: '其他资产', value: 164, color: '#94A0B2' }]
        ],
        flows: [
          { from: 'inet', to: 'hi', value: 64, risk: true }, { from: 'inet', to: 'md', value: 82, color: '#FA721B' }, { from: 'inet', to: 'lo', value: 22, color: '#94A0B2' },
          { from: 'oa', to: 'hi', value: 18, risk: true }, { from: 'oa', to: 'md', value: 32, color: '#FA721B' }, { from: 'oa', to: 'lo', value: 13, color: '#94A0B2' },
          { from: 'br', to: 'hi', value: 4, risk: true }, { from: 'br', to: 'md', value: 8, color: '#FA721B' }, { from: 'br', to: 'lo', value: 4, color: '#94A0B2' },
          { from: 'hi', to: 'core', value: 62, risk: true }, { from: 'hi', to: 'oth', value: 24, color: '#94A0B2' },
          { from: 'md', to: 'core', value: 19, color: '#FA721B' }, { from: 'md', to: 'oth', value: 103, color: '#94A0B2' },
          { from: 'lo', to: 'core', value: 2, color: '#94A0B2' }, { from: 'lo', to: 'oth', value: 37, color: '#94A0B2' }
        ]
      });
      const sankeyHtml = `${sankeyCss}\n<div class="viz-embed" data-viz="VIZ2-SANKEY" data-viz-variant="DEFAULT"><div class="card"><div class="state-normal"><div class="card-hd"><div class="card-title">路径风险分布 <span class="card-sub">入口 → 风险 → 资产</span></div></div><div class="viz-svg-wrap">${customSankeySvg}</div></div></div></div>`;

      const outDir = path.join(TMP, '_output', 'rt21-good');
      fs.mkdirSync(outDir, { recursive: true });
      const sketchHtml = `<!doctype html><html><body data-mode="prototype"><details class="handoff"><summary>📦 交接件（给下游 Part2 4.0 / 5.0 必读，不参与方案阅读）</summary><table class="clean block-ledger"><thead><tr><th>方案</th><th>页面</th><th>区块名称</th><th>承载类型</th><th>设计呈现定义</th></tr></thead><tbody><tr><td>方案一</td><td>P1</td><td>顶部攻击路径构成KPI</td><td>kpi-strip</td><td>总分构成主卡加业务影响与遏制点</td></tr><tr><td>方案一</td><td>P1</td><td>路径风险分布桑基</td><td>sankey</td><td>入口到风险到资产流转桑基</td></tr><tr><td>方案一</td><td>P1</td><td>业务影响构成堆叠图</td><td>bar-chart</td><td>按资产与凭证堆叠展示构成</td></tr></tbody></table><table class="clean ph-ledger"><thead><tr><th>编号</th><th>方案</th><th>页面</th><th>类型</th><th>位置</th><th>文案</th><th>能力项</th></tr></thead><tbody></tbody></table></details></body></html>`;
      const sketchFile = path.join(outDir, '草图-rt21.html');
      fs.writeFileSync(sketchFile, sketchHtml, 'utf8');

      const goodSpec = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>正向标杆测试</title><style>
        *{box-sizing:border-box}body{margin:0;background:#F7F9FC;color:#2F3540;font-family:"Inter","PingFang SC",sans-serif;font-size:12px;line-height:20px}
        .doc{max-width:1360px;margin:0 auto;padding:24px;background:#FFFFFF}
        .wf-container{background:#F7F9FC;border:1px solid #E1E5EB;padding:16px}
        .wf-shell{background:#FFFFFF;border:1px solid #E1E5EB;border-radius:2px;font-size:12px;line-height:20px;color:#2F3540}
        .wf-body{padding:16px;background:#F7F9FC}
        .wf-row{display:flex;gap:12px;margin-bottom:12px;align-items:stretch}
        .wf-col{flex:1;min-width:0;display:flex;flex-direction:column}
        .wf-col > .wf-card, .wf-col > .wf-panel{flex:1;height:100%}
        .wf-col > .viz-embed, .wf-col > [data-viz], .wf-col > .viz-embed > .card, .wf-col > .viz-embed > .card > .state-normal{flex:1;height:100%;display:flex;flex-direction:column}
        .wf-card{background:#FFFFFF;border:1px solid #E1E5EB;border-radius:2px;padding:12px 16px;font-size:12px;line-height:20px}
        .wf-btn-primary{display:inline-flex;align-items:center;height:32px;padding:0 16px;background:#1C6EFF;color:#FFFFFF;border:1px solid #1C6EFF;border-radius:2px;font-size:12px;line-height:20px}
        .wf-btn{display:inline-flex;align-items:center;height:32px;padding:0 16px;background:#FFFFFF;color:#2F3540;border:1px solid #D3D7DE;border-radius:2px;font-size:12px;line-height:20px}
      </style></head><body><div class="doc"><h5 id="page-01">Page-01 攻击全景</h5><div class="wf-container"><div class="wf-shell"><div class="wf-body">
        <div class="wf-row" style="margin-bottom:12px"><div class="wf-col"><div class="wf-card" style="display:flex;justify-content:space-between;align-items:center"><span>入口范围：全部入口 247 · 最近成功 2026-12-07 09:40</span><div><button class="wf-btn-primary">立即更新</button> <button class="wf-btn">更新记录</button></div></div></div></div>
        <div style="margin-bottom:12px">${kpiSnippet}</div>
        <div class="wf-row"><div class="wf-col">${sankeyHtml}</div><div class="wf-col">${barSnippet}</div></div>
        <div class="wf-row"><div class="wf-col"><div class="wf-card"><span>说明摘要卡（无按钮，异构 .wf-card 不应被 V-24 误杀）</span></div></div><div class="wf-col"><div class="wf-card"><button class="wf-btn">查看治理台账</button></div></div></div>
      </div></div></div>
      <div class="wf-annotation">进入：导航菜单 ｜ 去向：Page-01</div>
      <h4>映射清单</h4><table><tr><td>KPI</td><td>VIZ2-KPI-STRIP#E</td><td>D11-EP07 ⑤</td></tr><tr><td>桑基</td><td>VIZ2-SANKEY#DEFAULT</td><td>D11-EP02</td></tr><tr><td>构成</td><td>VIZ2-CHART-BAR#STACKED</td><td>D11-EP09</td></tr></table>
      <div class="viz-decl" data-decl-viz="VIZ2-KPI-STRIP" data-decl-variant="E"><table><tr><td><b>件型键</b></td><td>VIZ2-KPI-STRIP#E</td></tr><tr><td><b>选用变体型号</b></td><td>VIZ2-KPI-STRIP#E</td></tr></table></div>
      <div class="viz-decl" data-decl-viz="VIZ2-SANKEY" data-decl-variant="DEFAULT"><table><tr><td><b>件型键</b></td><td>VIZ2-SANKEY#DEFAULT</td></tr><tr><td><b>选用变体型号</b></td><td>VIZ2-SANKEY#DEFAULT</td></tr></table></div>
      <div class="viz-decl" data-decl-viz="VIZ2-CHART-BAR" data-decl-variant="STACKED"><table><tr><td><b>件型键</b></td><td>VIZ2-CHART-BAR#STACKED</td></tr><tr><td><b>选用变体型号</b></td><td>VIZ2-CHART-BAR#STACKED</td></tr></table></div>
      </div><script type="application/json" id="spec-contract">{"vizKeys":["VIZ2-KPI-STRIP#E","VIZ2-SANKEY#DEFAULT","VIZ2-CHART-BAR#STACKED"]}</script></body></html>`;
      const specFile = path.join(outDir, 'design-spec-rt21.html');
      fs.writeFileSync(specFile, goodSpec, 'utf8');

      const rViz = runCmd(`node tools/viz-audit.js "${specFile}" "${sketchFile}"`);
      const rV = runCmd(`node tools/visual-audit.js "${specFile}" --profile=wireframe --only=V-05,V-14,V-24`);
      return rViz.ok && /PASS\|/.test(rViz.out) && rV.ok && /V-05/.test(rV.out) && /同行高差 ≤2px/.test(rV.out) && /V-24/.test(rV.out);
    },
  },
  {
    id: 'RT-22',
    name: 'Batch E4 原样照搬 Catalog --embed 样板演示文案（GenAI/银狐/未换数）→ SP-W-12 必拦',
    run() {
      const vizRef = require('./viz-ref');
      const catalog = vizRef.loadCatalog();
      const embeds = vizRef.loadEmbeds();
      const rawSankey = vizRef.formatEmbedSnippet(embeds, vizRef.resolveItem(catalog, 'VIZ2-SANKEY#DEFAULT').item, vizRef.resolveItem(catalog, 'VIZ2-SANKEY#DEFAULT').variant, 'both');
      const rawKpi = vizRef.formatEmbedSnippet(embeds, vizRef.resolveItem(catalog, 'VIZ2-KPI-STRIP#E').item, vizRef.resolveItem(catalog, 'VIZ2-KPI-STRIP#E').variant, 'both');
      const f = writeTmp('rt22-sample-residue.html', `<h5 id="page-01">Page-01 攻击全景</h5><div class="wf-container">${rawKpi}${rawSankey}</div><h4>映射清单</h4><table><tr><td>VIZ2-KPI-STRIP#E</td><td>VIZ2-SANKEY#DEFAULT</td></tr></table><div class="viz-decl" data-decl-viz="VIZ2-KPI-STRIP" data-decl-variant="E"><table><tr><td><b>件型键</b></td><td>VIZ2-KPI-STRIP#E</td></tr></table></div><div class="viz-decl" data-decl-viz="VIZ2-SANKEY" data-decl-variant="DEFAULT"><table><tr><td><b>件型键</b></td><td>VIZ2-SANKEY#DEFAULT</td></tr></table></div>`);
      const r = runCmd(`node tools/viz-audit.js "${f}"`);
      return !r.ok && /疑似直接照搬 Catalog 演示文案/.test(r.out) && /VIZ2-SANKEY#DEFAULT/.test(r.out) && /VIZ2-KPI-STRIP#E/.test(r.out);
    },
  },
  {
    id: 'RT-23',
    name: 'Batch F1 旧 1040px/11px 窄壳 + 旧 h4 Page-01 + 工具栏裁切与拓扑横滚条 → SP-S-01/02 & V-05 必全拦',
    run() {
      const oldShellHtml = `<!doctype html><html><head><meta charset="utf-8"><style>
        *{box-sizing:border-box}body{margin:0;background:#F7F9FC;font:12px/20px sans-serif}
        .wrap{max-width:1040px;margin:0 auto;padding:24px}
        .doc{background:#FFFFFF;padding:36px}
        .wf-container{background:#F8FAFC;border:1px dashed #CBD5E1;padding:16px}
        .wf-shell{background:#FFFFFF;border:1px solid #E1E5EB;overflow:hidden;width:620px}
        .wf-body{padding:12px}
        .wf-card{font-size:11px;background:#F8FAFC;padding:8px}
        .wf-toolbar{display:flex;gap:8px;flex-wrap:nowrap}
        .wf-btn{display:inline-flex;height:32px;padding:0 16px;white-space:nowrap;flex-shrink:0}
        .topo-stage{width:580px;overflow-x:auto}
      </style></head><body><div class="wrap"><div class="doc"><div class="doc-tabs"></div><h2 class="part">Part1</h2><section class="tab-pane" id="pane-part1"><h3>5. 页面</h3><table><tr><th>编号</th><th>所属菜单</th></tr><tr><td>P1</td><td>攻击治理</td></tr></table></section><h2 class="part">Part2</h2><section class="tab-pane on" id="pane-part2"><h4>6.1 定性</h4><p>方案来源：用户选定 方案一</p><h4 class="domain">7.1 攻击治理</h4><h4>7.1 Page-01 攻击全景</h4><div class="wf-container"><div class="wf-shell"><div class="wf-body"><div class="wf-toolbar"><button class="wf-btn">查看路径清单</button><button class="wf-btn">立即更新全景</button><button class="wf-btn">遏制点分析</button><button class="wf-btn">只看核心资产</button><input class="wf-basic-search" style="width:260px;flex-shrink:0" value="按节点名称检索被截断"/></div><div data-viz="VIZ2-AGG-TOPO" class="topo-stage"><div style="width:980px;height:120px;background:#F7F9FC">宽屏拓扑溢出</div></div></div></div></div></section></div></div></body></html>`;
      const f = writeTmp('rt23-old-shell-overflow.html', oldShellHtml);
      const rGate = runCmd(`node tools/gate.js sp "${f}"`);
      const rV05 = runCmd(`node tools/visual-audit.js "${f}" --profile=wireframe --only=V-05`);
      return !rGate.ok && /SP-S-01/.test(rGate.out) && /1040px/.test(rGate.out) && /SP-S-02/.test(rGate.out)
        && !rV05.ok && /横向溢出/.test(rV05.out);
    },
  },
  {
    id: 'RT-24',
    name: 'Batch F4 同页顶部叠加 .wf-kpi--strip + VIZ2-KPI-STRIP#E（247/86/9/35 复读）→ SP-W-12 & V-23 必双拦',
    run() {
      const vizRef = require('./viz-ref');
      const catalog = vizRef.loadCatalog();
      const embeds = vizRef.loadEmbeds();
      const rKpi = vizRef.resolveItem(catalog, 'VIZ2-KPI-STRIP#E');
      const schema = vizRef.getSchemaExample('VIZ2-KPI-STRIP', 'E');
      const kpiCss = vizRef.renderEmbedWithData(embeds, rKpi.item, rKpi.variant, schema, 'css');
      const kpiDom = vizRef.renderEmbedWithData(embeds, rKpi.item, rKpi.variant, schema, 'html');
      const f = writeTmp('rt24-double-kpi.html', `<!doctype html><html><head><meta charset="utf-8"><style>.doc{background:#FFFFFF}.wf-shell{background:#FFFFFF}.wf-body{padding:16px}.wf-kpi--strip{display:flex;gap:16px}.wf-kpi-item__label{font-size:12px;font-weight:400}.wf-kpi-item__value{font-size:24px;font-weight:700}</style>${kpiCss}</head><body><div class="doc"><h5 id="page-01">Page-01 攻击全景</h5><div class="wf-container"><div class="wf-shell"><div class="wf-body"><div class="wf-kpi--strip"><div class="wf-kpi-item"><div class="wf-kpi-item__label">有效路径</div><div class="wf-kpi-item__value">247</div></div><div class="wf-kpi-item"><div class="wf-kpi-item__label">高危路径</div><div class="wf-kpi-item__value">86</div></div><div class="wf-kpi-item"><div class="wf-kpi-item__label">受影响核心资产</div><div class="wf-kpi-item__value">9</div></div><div class="wf-kpi-item"><div class="wf-kpi-item__label">关键遏制点</div><div class="wf-kpi-item__value">35</div></div></div>${kpiDom}</div></div></div><h4>映射清单</h4><table><tr><td>VIZ2-KPI-STRIP#E</td></tr></table><div class="viz-decl" data-decl-viz="VIZ2-KPI-STRIP" data-decl-variant="E"><table><tr><td><b>件型键</b></td><td>VIZ2-KPI-STRIP#E</td></tr></table></div></div></body></html>`);
      const rViz = runCmd(`node tools/viz-audit.js "${f}"`);
      const rV23 = runCmd(`node tools/visual-audit.js "${f}" --profile=wireframe --only=V-23 --no-measure`);
      return !rViz.ok && /叠加了两份 KPI/.test(rViz.out)
        && !rV23.ok && /替换/.test(rV23.out);
    },
  },
  {
    id: 'RT-25',
    name: 'Batch F2 套壳自绘（#STACKED 内画 HTML 条 + 桑基粗 stroke 假流带 + 副标题泄露工艺黑话）→ SP-W-12 & SP-A-03 必拦',
    run() {
      const vizRef = require('./viz-ref');
      const catalog = vizRef.loadCatalog();
      const embeds = vizRef.loadEmbeds();
      const barCss = vizRef.formatEmbedSnippet(embeds, vizRef.resolveItem(catalog, 'VIZ2-CHART-BAR#STACKED').item, vizRef.resolveItem(catalog, 'VIZ2-CHART-BAR#STACKED').variant, 'css');
      const sankeyCss = vizRef.formatEmbedSnippet(embeds, vizRef.resolveItem(catalog, 'VIZ2-SANKEY#DEFAULT').item, vizRef.resolveItem(catalog, 'VIZ2-SANKEY#DEFAULT').variant, 'css');
      const f = writeTmp('rt25-shell-spoof.html', `<!doctype html><html><head><meta charset="utf-8">${barCss}${sankeyCss}</head><body><div class="doc"><h2 class="part">Part1</h2><h2 class="part">Part2</h2><h3 id="sec7">7. 方案</h3><h5 id="page-01">Page-01 攻击全景</h5><div class="wf-container"><div class="wf-shell"><div class="wf-body">
        <div class="viz-embed" data-viz="VIZ2-SANKEY" data-viz-variant="DEFAULT"><div class="card"><div class="card-hd"><div class="card-title">入口分流 <span class="card-sub">柱宽 5px · 流带 .19 透明度 · 点击筛选</span></div></div><div class="viz-svg-wrap"><svg viewBox="0 0 500 200"><g class="sankey-node"><rect x="40" y="20" width="14" height="60" fill="#FA8C16"/></g><path class="sankey-flow" d="M 54,50 C 150,50 250,50 350,50" fill="none" stroke="#1C6EFF" stroke-width="18"/></svg></div></div></div>
        <div class="viz-embed" data-viz="VIZ2-CHART-BAR" data-viz-variant="STACKED"><div class="card"><div class="card-hd"><div class="card-title">业务影响构成 <span class="card-sub">堆叠柱 · 总量与内部对象构成同屏</span></div><div class="chart-legend">资产</div></div><div class="chart-box"><div class="impact-rows"><div class="impact-track"><div class="impact-seg" style="width:60%;background:#1458CC">服务器 86</div></div></div></div></div></div>
      </div></div></div><h4>映射清单</h4><table><tr><td>VIZ2-SANKEY#DEFAULT</td><td>VIZ2-CHART-BAR#STACKED</td></tr></table><div class="viz-decl" data-decl-viz="VIZ2-SANKEY" data-decl-variant="DEFAULT"><table><tr><td><b>件型键</b></td><td>VIZ2-SANKEY#DEFAULT</td></tr><tr><td><b>选用变体型号</b></td><td>VIZ2-SANKEY#DEFAULT</td></tr></table></div><div class="viz-decl" data-decl-viz="VIZ2-CHART-BAR" data-decl-variant="STACKED"><table><tr><td><b>件型键</b></td><td>VIZ2-CHART-BAR#STACKED</td></tr><tr><td><b>选用变体型号</b></td><td>VIZ2-CHART-BAR#STACKED</td></tr></table></div></div></body></html>`);
      const rViz = runCmd(`node tools/viz-audit.js "${f}"`);
      const rSelf = runCmd(`bash tools/design-spec-selfcheck.sh "${f}"`);
      return !rViz.ok
        && /粗描边线条/.test(rViz.out)
        && /缺少原生 <svg>/.test(rViz.out)
        && /工艺参数黑话/.test(rViz.out)
        && !rSelf.ok && /#FA8C16/.test(rSelf.out);
    },
  },
  {
    id: 'RT-26',
    name: 'Batch F 正向集成标杆 + 官方 44 变体回归：spec-shell 1440px + 一步直出 KPI#E / SANKEY / OBJ-DIST#D(stack) + inline-flex 胶囊 → 0 误杀全绿',
    run() {
      const specShell = require('./spec-shell');
      const vizRef = require('./viz-ref');
      const vizAudit = require('./viz-audit');
      const catalog = vizRef.loadCatalog();
      const embeds = vizRef.loadEmbeds();

      // 1. 全量 39 个官方 Catalog 变体过 F2 骨相/色板/指纹校验零误杀
      for (const item of catalog.items) {
        for (const v of item.variants) {
          const full = `${item.key}#${v.id}`;
          const mini = `<!doctype html><html><head>${vizRef.formatEmbedSnippet(embeds, item, v, 'css')}</head><body><h5 id="page-01">Page-01 测试</h5><div class="wf-container">${vizRef.formatEmbedSnippet(embeds, item, v, 'html')}</div><h4>映射清单</h4><table><tr><td>${full}</td></tr></table><div class="viz-decl" data-decl-viz="${item.key}" data-decl-variant="${v.id}"><table><tr><td><b>件型键</b></td><td>${full}</td></tr></table></div></body></html>`;
          const res = vizAudit.audit(mini);
          const realErrs = res.errors.filter((e) => !/疑似直接照搬 Catalog 演示文案|工艺参数黑话/.test(e));
          if (realErrs.length) return false;
        }
      }

      // 2. 用 spec-shell + viz-ref --embed --data 拼出完整 1440px 说明书跑全套校验
      const kpiR = vizRef.resolveItem(catalog, 'VIZ2-KPI-STRIP#E');
      const skR = vizRef.resolveItem(catalog, 'VIZ2-SANKEY#DEFAULT');
      const distR = vizRef.resolveItem(catalog, 'VIZ2-OBJ-DIST#D');
      const distStackSpec = { ...vizRef.getSchemaExample('VIZ2-OBJ-DIST', 'D'), layout: 'stack', title: '业务影响构成', sub: '按受影响对象维度拆解' };
      const vizStyles = [
        vizRef.renderEmbedWithData(embeds, kpiR.item, kpiR.variant, vizRef.getSchemaExample('VIZ2-KPI-STRIP', 'E'), 'css'),
        vizRef.renderEmbedWithData(embeds, skR.item, skR.variant, vizRef.getSchemaExample('VIZ2-SANKEY', 'DEFAULT'), 'css'),
        vizRef.renderEmbedWithData(embeds, distR.item, distR.variant, distStackSpec, 'css'),
      ].join('\n');
      const kpiDom = vizRef.renderEmbedWithData(embeds, kpiR.item, kpiR.variant, vizRef.getSchemaExample('VIZ2-KPI-STRIP', 'E'), 'html');
      const skDom = vizRef.renderEmbedWithData(embeds, skR.item, skR.variant, vizRef.getSchemaExample('VIZ2-SANKEY', 'DEFAULT'), 'html');
      const distDom = vizRef.renderEmbedWithData(embeds, distR.item, distR.variant, distStackSpec, 'html');

      const outDir = path.join(TMP, '_output', 'rt26-good');
      fs.mkdirSync(outDir, { recursive: true });
      const html = specShell.buildSpecScaffoldHtml({
        title: '攻击路径治理全景',
        productLine: 'XDR',
        vizStyles: `${vizStyles}\n<style>.custom-pill{display:inline-flex;align-items:center;padding:2px 8px;border-radius:2px;background:#ECF9F4;color:#088060;border:1px solid #9BF2CC;font-size:12px;line-height:20px}</style>`,
        part2Body: `    <h3>6. 设计经验匹配与承接方案</h3>
    <h4>6.1 需求类型分析</h4>
    <p class="note">🛑 方案来源：用户选定 方案一 · 遏制点全景收敛路线</p>
    <h4>6.2 业务场景 → 经验匹配与承接突破点</h4>
    <table><thead><tr><th>场景</th><th>承接突破点</th><th>必查决策域</th><th>复用标杆经验</th><th>自行设计补充</th><th>落点页面</th></tr></thead><tbody><tr><td>S1</td><td>B1</td><td>D-09 / D-11 / D-12</td><td><span class="tag-exp">D11-EP07</span></td><td><span class="deriv">业务独立推导</span></td><td>Page-01</td></tr></tbody></table>
    <h3>7. 最终解决方案与分页面详细设计</h3>
    <h4 class="domain">7.1 攻击路径治理</h4>
    <h5 id="page-01">Page-01：攻击全景（独立页面 · 有效攻击路径）</h5>
    <ul><li><b>页面定位与核心任务</b>：一屏掌握风险路径与关键遏制点。</li><li><b>选用页面模板</b>：<code>page-table-overview</code></li><li><b>本页可视化件</b>：<code>VIZ2-KPI-STRIP#E</code> / <code>VIZ2-SANKEY#DEFAULT</code> / <code>VIZ2-OBJ-DIST#D</code></li></ul>
    <div class="wf-container"><div class="wf-shell"><div class="wf-header"><span>攻击路径治理全景</span><span class="custom-pill">已计算成功</span></div><div class="wf-body">
      <div style="margin-bottom:12px">${kpiDom}</div>
      <div class="wf-row"><div class="wf-col">${skDom}</div><div class="wf-col">${distDom}</div></div>
      <div class="wf-card"><div style="display:flex;justify-content:space-between;align-items:center"><span>核心资产受影响摘要</span><span class="custom-pill">置信度 ≥80%</span></div></div>
    </div></div>
      <div class="wf-annotation">💡 <b>为什么这样布局</b>：顶部全局指标，中部双栏等高呈现分流与异构业务影响。<br/>🧭 <b>这页能做什么</b>：进入：一级导航「攻击路径治理」 ｜ 去向：点击节点联动筛选 → Page-01。<br/>🛡️ <b>哪些做不了、拦下后怎么提示</b>：空数据时展示空态引导与重试入口。</div>
    </div>
    <details class="sec-fold" data-purpose="appendix"><summary>🧾 Page-01 设计经验与组件选型映射清单</summary><div class="sec-fold-body"><table><thead><tr><th>界面区域</th><th>组件</th><th>规范引用</th><th>硬指标</th><th>设计经验</th><th>来源</th></tr></thead><tbody><tr><td>顶部概览</td><td><code>VIZ2-KPI-STRIP#E</code></td><td>01-catalog/01-metrics/kpi-strip.md</td><td>6px 圆角</td><td><span class="tag-exp">D11-EP07</span></td><td>资产复用</td></tr><tr><td>路径分流</td><td><code>VIZ2-SANKEY#DEFAULT</code></td><td>01-catalog/03-topology/sankey-flow.md</td><td>5px 节点柱</td><td><span class="tag-exp">D11-EP02</span></td><td>资产复用</td></tr><tr><td>业务影响</td><td><code>VIZ2-OBJ-DIST#D</code></td><td>01-catalog/01-metrics/object-distribution.md</td><td>8px 分段彩轨</td><td><span class="tag-exp">D11-EP09</span></td><td>资产复用</td></tr></tbody></table></div></details>
    <details class="sec-fold" data-purpose="appendix"><summary>🧩 Page-01 可视化件声明</summary><div class="sec-fold-body">
      <div class="viz-decl" data-decl-viz="VIZ2-KPI-STRIP" data-decl-variant="E"><table><tr><td><b>件型键</b></td><td>VIZ2-KPI-STRIP#E</td></tr><tr><td><b>选用变体型号</b></td><td>VIZ2-KPI-STRIP#E</td></tr></table></div>
      <div class="viz-decl" data-decl-viz="VIZ2-SANKEY" data-decl-variant="DEFAULT"><table><tr><td><b>件型键</b></td><td>VIZ2-SANKEY#DEFAULT</td></tr><tr><td><b>选用变体型号</b></td><td>VIZ2-SANKEY#DEFAULT</td></tr></table></div>
      <div class="viz-decl" data-decl-viz="VIZ2-OBJ-DIST" data-decl-variant="D"><table><tr><td><b>件型键</b></td><td>VIZ2-OBJ-DIST#D</td></tr><tr><td><b>选用变体型号</b></td><td>VIZ2-OBJ-DIST#D</td></tr></table></div>
    </div></details>
    <h4 class="domain">7.2 页面体验与异常保护规则</h4>
    <h5>7.2.1 ① 交互逻辑与状态机</h5><table class="interaction-contract"><thead><tr><th>页面</th><th>触发元素</th><th>交互动作</th><th>系统响应</th><th>状态变化</th><th>异常反馈</th></tr></thead><tbody><tr><td>Page-01</td><td>KPI分段</td><td>点击</td><td>联动筛选</td><td>filter更新</td><td>0条展示空态</td></tr></tbody></table>
    <h5>7.2.2 ② 数据口径与演示数据集</h5><p>跨页实体数值严格一致，总计等于各风险等级之和用于验收校验。</p>
    <h5>7.2.3 ③ 组件、Token 与全局样式</h5><p>对齐 design-motion.md 规范，抽屉滑入 280ms、弹窗缩放淡入 220ms 过渡。</p>
    <h5>7.2.4 ④ 固定文案与状态词表</h5><p>空态与降级文案统一固定并含明确操作引导说明文本。</p>
    <h5>7.2.5 ⑤ 验收清单</h5><p>逐页验证筛选联动、KPI 切换与异常重试闭环完整有效。</p>
    <h5>7.2.6 ⑥ 实现边界</h5><p>本期只读分析不直接修改底层防火墙策略配置清单。</p>`,
        contractJson: JSON.stringify({ vizKeys: ['VIZ2-KPI-STRIP#E', 'VIZ2-SANKEY#DEFAULT', 'VIZ2-OBJ-DIST#D'] }),
      });
      const specFile = path.join(outDir, 'design-spec-rt26.html');
      fs.writeFileSync(specFile, html, 'utf8');

      const rViz = runCmd(`node tools/viz-audit.js "${specFile}"`);
      const rV = runCmd(`node tools/visual-audit.js "${specFile}" --profile=wireframe --only=V-03,V-05,V-14,V-23,V-24`);
      return rViz.ok && /PASS\|/.test(rViz.out)
        && rV.ok && /VIZ2-KPI-STRIP 规范承载/.test(rV.out) && /V-03/.test(rV.out) && /V-05/.test(rV.out);
    },
  },
  {
    id: 'RT-27',
    name: 'Batch F 假等高空心白卡 + 手改 SVG 横柱比例尺穿帮（842>800 且单调性倒挂）→ V-05 & SP-W-12 必双拦',
    run() {
      const vizRef = require('./viz-ref');
      const catalog = vizRef.loadCatalog();
      const embeds = vizRef.loadEmbeds();
      const hbarCss = vizRef.formatEmbedSnippet(embeds, vizRef.resolveItem(catalog, 'VIZ2-CHART-BAR#HBAR').item, vizRef.resolveItem(catalog, 'VIZ2-CHART-BAR#HBAR').variant, 'css');
      const fakeScaleSvg = `<svg viewBox="0 0 520 200" width="100%" height="200"><defs><linearGradient id="hb-fake" x1="1" y1="0" x2="0" y2="0"><stop offset="0%" stop-color="#458FFF"/><stop offset="100%" stop-color="#8FBFFF"/></linearGradient></defs><line x1="120" y1="10" x2="120" y2="170" stroke="#E1E5EB"/><text x="120" y="190" font-size="11" fill="#6F7785">0</text><text x="460" y="190" font-size="11" fill="#6F7785">800</text><g class="hb-row"><text x="110" y="40" font-size="11.5" fill="#454C59">受影响资产</text><rect x="120" y="30" width="280" height="10" rx="1.5" fill="url(#hb-fake)"/><text x="410" y="40" font-size="11.5" fill="#2F3540">842</text></g><g class="hb-row"><text x="110" y="80" font-size="11.5" fill="#454C59">泄露凭证</text><rect x="120" y="70" width="120" height="10" rx="1.5" fill="url(#hb-fake)"/><text x="250" y="80" font-size="11.5" fill="#2F3540">97</text></g><g class="hb-row"><text x="110" y="120" font-size="11.5" fill="#454C59">高危路径</text><rect x="120" y="110" width="60" height="10" rx="1.5" fill="url(#hb-fake)"/><text x="190" y="120" font-size="11.5" fill="#2F3540">214</text></g></svg>`;
      const f = writeTmp('rt27-stretch-and-scale.html', `<!doctype html><html><head><meta charset="utf-8"><style>*{box-sizing:border-box}body{margin:0;background:#F7F9FC;font:12px/20px sans-serif}.doc{max-width:1360px;margin:0 auto;padding:24px;background:#FFFFFF}.wf-shell{background:#FFFFFF;border:1px solid #E1E5EB}.wf-body{padding:16px;background:#F7F9FC}.wf-row{display:flex;gap:12px;align-items:stretch}.wf-col{flex:1;min-width:0;display:flex;flex-direction:column}.wf-card{background:#FFFFFF;border:1px solid #E1E5EB;padding:16px}</style>${hbarCss}</head><body><div class="doc"><h5 id="page-01">Page-01 攻击全景</h5><div class="wf-container"><div class="wf-shell"><div class="wf-body"><div class="wf-row"><div class="wf-col"><div class="viz-embed" data-viz="VIZ2-CHART-BAR" data-viz-variant="HBAR" style="flex:1;display:flex"><div class="card" style="flex:1;height:460px;display:flex;flex-direction:column;justify-content:center"><div class="card-hd"><div class="card-title">业务影响构成</div></div><div class="state-normal"><div class="chart-box" style="height:200px">${fakeScaleSvg}</div></div></div></div></div><div class="wf-col"><div class="wf-card" style="height:460px">右侧双表长内容</div></div></div></div></div></div><h4>映射清单</h4><table><tr><td>VIZ2-CHART-BAR#HBAR</td></tr></table><div class="viz-decl" data-decl-viz="VIZ2-CHART-BAR" data-decl-variant="HBAR"><table><tr><td><b>件型键</b></td><td>VIZ2-CHART-BAR#HBAR</td></tr></table></div></div></body></html>`);
      const rViz = runCmd(`node tools/viz-audit.js "${f}"`);
      const rV05 = runCmd(`node tools/visual-audit.js "${f}" --profile=wireframe --only=V-05`);
      return !rViz.ok && /数图比例尺穿帮/.test(rViz.out) && /数图比例矛盾/.test(rViz.out)
        && !rV05.ok && /疑似硬拉白壳充等高/.test(rV05.out);
    },
  },
  {
    id: 'RT-28',
    name: 'Batch G1 跨几何资产错配拦截：Part1 标 single-rank-list(right-1fr) 却硬套纯分布统计 OBJ-DIST#GRID-DIST → SP-W-12 必拦并指向 #RANK',
    run() {
      const vizRef = require('./viz-ref');
      const vizAudit = require('./viz-audit');
      const catalog = vizRef.loadCatalog();
      const embeds = vizRef.loadEmbeds();
      const rB = vizRef.resolveItem(catalog, 'VIZ2-OBJ-DIST#GRID-DIST');
      const sketch = `<details class="handoff"><table class="block-ledger"><tr><td>P1</td><td>高优攻击路径清单</td><td>dist-rank</td><td>single-rank-list</td><td>right-1fr</td><td>side · 仅右栏 5 条高优路径</td></tr></table></details>`;
      const spec = `<!doctype html><html><head>${vizRef.formatEmbedSnippet(embeds, rB.item, rB.variant, 'css')}</head><body><h5 id="page-01">Page-01 攻击全景</h5><div class="wf-container">${vizRef.formatEmbedSnippet(embeds, rB.item, rB.variant, 'html')}</div><h4>映射清单</h4><table><tr><td>VIZ2-OBJ-DIST#GRID-DIST</td></tr></table><div class="viz-decl" data-decl-viz="VIZ2-OBJ-DIST" data-decl-variant="GRID-DIST"><table><tr><td><b>件型键</b></td><td>VIZ2-OBJ-DIST#GRID-DIST</td></tr></table></div></body></html>`;
      const res = vizAudit.audit(spec, { sketchHtml: sketch });
      const joined = res.errors.join('；');
      return res.errors.length > 0 && /几何\/变体错配/.test(joined) && /VIZ2-OBJ-DIST#RANK/.test(joined);
    },
  },
  {
    id: 'RT-29',
    name: 'Batch G2 V-04 堵漏：纵向 stack 态 OBJ-DIST#D、独立榜 #RANK 与 #BAR-RANK 独占 100% 通栏 → V-04 真量测必三拦',
    run() {
      const vizRef = require('./viz-ref');
      const catalog = vizRef.loadCatalog();
      const embeds = vizRef.loadEmbeds();
      const rD = vizRef.resolveItem(catalog, 'VIZ2-OBJ-DIST#D');
      const rR = vizRef.resolveItem(catalog, 'VIZ2-OBJ-DIST#RANK');
      const rBR = vizRef.resolveItem(catalog, 'VIZ2-OBJ-DIST#BAR-RANK');
      const css = vizRef.renderEmbedWithData(embeds, rD.item, rD.variant, { ...vizRef.getSchemaExample('VIZ2-OBJ-DIST', 'D'), layout: 'stack' }, 'css');
      const dStack = vizRef.renderEmbedWithData(embeds, rD.item, rD.variant, { ...vizRef.getSchemaExample('VIZ2-OBJ-DIST', 'D'), layout: 'stack', title: '主要业务影响' }, 'html');
      const rankFull = vizRef.renderEmbedWithData(embeds, rR.item, rR.variant, vizRef.getSchemaExample('VIZ2-OBJ-DIST', 'RANK'), 'html');
      const barRankFull = vizRef.renderEmbedWithData(embeds, rBR.item, rBR.variant, vizRef.getSchemaExample('VIZ2-OBJ-DIST', 'BAR-RANK'), 'html');
      const f = writeTmp('rt29-v04-fullwidth.html', `<!doctype html><html><head><meta charset="utf-8"><style>*{box-sizing:border-box}body{margin:0;background:#F7F9FC}.doc{max-width:1360px;margin:0 auto;padding:24px;background:#FFF}.wf-shell{background:#FFF;border:1px solid #E1E5EB}.wf-body{padding:16px;background:#F7F9FC;display:flex;flex-direction:column;gap:12px}</style>${css}</head><body><div class="doc"><h5 id="page-01">Page-01 攻击全景</h5><div class="wf-container"><div class="wf-shell"><div class="wf-body">${dStack}${rankFull}${barRankFull}</div></div></div></div></body></html>`);
      const rV04 = runCmd(`node tools/visual-audit.js "${f}" --profile=wireframe --only=V-04`);
      return !rV04.ok && /VIZ2-OBJ-DIST#D/.test(rV04.out) && /VIZ2-OBJ-DIST#RANK/.test(rV04.out) && /VIZ2-OBJ-DIST#BAR-RANK/.test(rV04.out);
    },
  },
  {
    id: 'RT-30',
    name: 'Batch G4 几何错配 + 同列穿模 + 详情顶未打标摘要头：linear-chain 误套 ATTACK-PATH#DEFAULT 与裸写 AP-1042 摘要 → 必全拦',
    run() {
      const vizRef = require('./viz-ref');
      const vizAudit = require('./viz-audit');
      const catalog = vizRef.loadCatalog();
      const embeds = vizRef.loadEmbeds();
      const rAp = vizRef.resolveItem(catalog, 'VIZ2-ATTACK-PATH#DEFAULT');
      // 构造同列 4 节点串联（产生 x2 <= x1 的回折穿模连线）
      const badApSpec = {
        title: 'AP-1042 攻击路径',
        layers: [
          { title: '入口', nodes: [{ id: 'n1', label: '互联网入口' }] },
          { title: '横向节点', nodes: [{ id: 'n2', label: 'Web 集群' }, { id: 'n3', label: 'VPN 网关' }, { id: 'n4', label: '运维跳板' }, { id: 'n5', label: '域控' }] },
          { title: '目标', nodes: [{ id: 'n6', label: 'ERP 核心库' }] }
        ],
        edges: [{ from: 'n1', to: 'n2', risk: true }, { from: 'n2', to: 'n3', risk: true }, { from: 'n3', to: 'n4', risk: true }, { from: 'n4', to: 'n5', risk: true }, { from: 'n5', to: 'n6', risk: true }]
      };
      const apCss = vizRef.renderEmbedWithData(embeds, rAp.item, rAp.variant, badApSpec, 'css');
      const apDom = vizRef.renderEmbedWithData(embeds, rAp.item, rAp.variant, badApSpec, 'html');
      const sketch = `<details class="handoff"><table class="block-ledger"><tr><td>P1</td><td>路径身份头</td><td>obj-header</td><td>entity-header-metrics</td><td>page-header-full</td><td>header · AP-1042</td></tr><tr><td>P1</td><td>AP-1042 全链路径</td><td>topo</td><td>linear-chain</td><td>main-full</td><td>hero · 6跳单向链</td></tr></table></details>`;
      const spec = `<!doctype html><html><head>${apCss}</head><body><h5 id="page-01">Page-01：路径详情（整页）</h5><div class="wf-container"><div class="wf-shell"><div class="wf-body"><div class="path-header-card"><b>AP-1042</b><button>复制编号</button><div class="summary-stat">6 跳</div><div class="summary-stat">6 条证据</div><div class="summary-stat">0.92 置信度</div></div>${apDom}</div></div></div><h4>映射清单</h4><table><tr><td>VIZ2-ATTACK-PATH#DEFAULT</td></tr></table><div class="viz-decl" data-decl-viz="VIZ2-ATTACK-PATH" data-decl-variant="DEFAULT"><table><tr><td><b>件型键</b></td><td>VIZ2-ATTACK-PATH#DEFAULT</td></tr></table></div></body></html>`;
      const res = vizAudit.audit(spec, { sketchHtml: sketch });
      const joined = res.errors.join('；');
      return /同列穿模/.test(joined) && /VIZ2-ATTACK-PATH#LINEAR/.test(joined) && /裸手写对象摘要头/.test(joined) && /VIZ2-OBJ-HEADER#B/.test(joined);
    },
  },
  {
    id: 'RT-31',
    name: 'Batch G 正向集成大标杆 + 真失配 Clone & Polish：2fr 流宽拓扑‖1fr 无进度条独立榜 + 底部3列辅助带 + 对象指标头#B + 单向6跳链 + 合规REF → 0 误杀全绿',
    run() {
      const specShell = require('./spec-shell');
      const vizRef = require('./viz-ref');
      const vizAudit = require('./viz-audit');
      const catalog = vizRef.loadCatalog();
      const embeds = vizRef.loadEmbeds();

      const kpiR = vizRef.resolveItem(catalog, 'VIZ2-KPI-STRIP#E');
      const topoR = vizRef.resolveItem(catalog, 'VIZ2-AGG-TOPO#M2N');
      const rankR = vizRef.resolveItem(catalog, 'VIZ2-OBJ-DIST#RANK');
      const auxR = vizRef.resolveItem(catalog, 'VIZ2-OBJ-DIST#D');
      const hdrR = vizRef.resolveItem(catalog, 'VIZ2-OBJ-HEADER#B');
      const linR = vizRef.resolveItem(catalog, 'VIZ2-ATTACK-PATH#LINEAR');

      const topoSpec = { ...vizRef.getSchemaExample('VIZ2-AGG-TOPO', 'M2N'), height: 390 };
      const styles = [
        vizRef.renderEmbedWithData(embeds, kpiR.item, kpiR.variant, vizRef.getSchemaExample('VIZ2-KPI-STRIP', 'E'), 'css'),
        vizRef.renderEmbedWithData(embeds, topoR.item, topoR.variant, topoSpec, 'css'),
        vizRef.renderEmbedWithData(embeds, rankR.item, rankR.variant, vizRef.getSchemaExample('VIZ2-OBJ-DIST', 'RANK'), 'css'),
        vizRef.renderEmbedWithData(embeds, hdrR.item, hdrR.variant, vizRef.getSchemaExample('VIZ2-OBJ-HEADER', 'B'), 'css'),
        vizRef.renderEmbedWithData(embeds, linR.item, linR.variant, vizRef.getSchemaExample('VIZ2-ATTACK-PATH', 'LINEAR'), 'css'),
      ].join('\n');

      const kpiDom = vizRef.renderEmbedWithData(embeds, kpiR.item, kpiR.variant, vizRef.getSchemaExample('VIZ2-KPI-STRIP', 'E'), 'html');
      const topoDom = vizRef.renderEmbedWithData(embeds, topoR.item, topoR.variant, topoSpec, 'html');
      const rankDom = vizRef.renderEmbedWithData(embeds, rankR.item, rankR.variant, vizRef.getSchemaExample('VIZ2-OBJ-DIST', 'RANK'), 'html');
      const auxDom = vizRef.renderEmbedWithData(embeds, auxR.item, auxR.variant, vizRef.getSchemaExample('VIZ2-OBJ-DIST', 'D'), 'html');
      const hdrDom = vizRef.renderEmbedWithData(embeds, hdrR.item, hdrR.variant, vizRef.getSchemaExample('VIZ2-OBJ-HEADER', 'B'), 'html');
      const linDom = vizRef.renderEmbedWithData(embeds, linR.item, linR.variant, vizRef.getSchemaExample('VIZ2-ATTACK-PATH', 'LINEAR'), 'html');

      const sketchHtml = `<details class="handoff"><table class="block-ledger">
        <tr><td>P1</td><td>全局指标</td><td>kpi-strip</td><td>kpi-composite</td><td>top-full</td><td>header</td></tr>
        <tr><td>P1</td><td>全景拓扑</td><td>topo</td><td>layered-m2n</td><td>left-2fr</td><td>hero</td></tr>
        <tr><td>P1</td><td>高优清单</td><td>dist-rank</td><td>single-rank-list</td><td>right-1fr</td><td>side</td></tr>
        <tr><td>P1</td><td>业务影响带</td><td>dist-rank</td><td>hetero-seg-grid</td><td>aux-band-3col</td><td>aux</td></tr>
        <tr><td>P2</td><td>路径对象头</td><td>obj-header</td><td>entity-header-metrics</td><td>page-header-full</td><td>header</td></tr>
        <tr><td>P2</td><td>单向全链</td><td>topo</td><td>linear-chain</td><td>main-full</td><td>hero</td></tr>
        <tr><td>P2</td><td>策略仿真沙盘</td><td>custom-viz</td><td>custom-shape</td><td>half</td><td>aux</td></tr>
      </table></details>`;

      const outDir = path.join(TMP, '_output', 'rt31-good');
      fs.mkdirSync(outDir, { recursive: true });
      const html = specShell.buildSpecScaffoldHtml({
        title: '攻击路径全景与详情',
        productLine: 'XDR',
        vizStyles: `${styles}\n<style>.pano-row{display:grid;grid-template-columns:2fr 1fr;gap:12px;align-items:stretch}.pano-row>.wf-col{display:flex;flex-direction:column}.pano-row .viz-embed,.pano-row .viz-embed>.card{flex:1;height:100%;display:flex;flex-direction:column}.pano-row .state-normal{flex:1;display:flex;flex-direction:column;justify-content:space-between}</style>`,
        part2Body: `    <h3>6. 设计经验匹配与承接方案</h3>
    <h4>6.1 需求类型分析</h4><p class="note">🛑 方案来源：用户选定 方案一 · 全景联动路线</p>
    <h4>6.2 业务场景</h4><table><thead><tr><th>场景</th><th>突破点</th><th>决策域</th><th>经验</th><th>补充</th><th>页面</th></tr></thead><tbody><tr><td>S1</td><td>B1</td><td>D-11/D-12</td><td><span class="tag-exp">D12-EP02</span></td><td><span class="deriv">业务独立推导</span></td><td>Page-01/02</td></tr></tbody></table>
    <h3>7. 最终解决方案与分页面详细设计</h3>
    <h4 class="domain">7.1 攻击路径治理</h4>
    <h5 id="page-01">Page-01：攻击路径全景（独立页面 · 路径全景）</h5>
    <ul><li><b>页面定位与核心任务</b>：左图右榜联动定位高危路径。</li><li><b>选用页面模板</b>：<code>page-table-overview</code></li><li><b>本页可视化件</b>：<code>VIZ2-KPI-STRIP#E</code> / <code>VIZ2-AGG-TOPO#M2N</code> / <code>VIZ2-OBJ-DIST#RANK</code> / <code>VIZ2-OBJ-DIST#D</code></li></ul>
    <div class="wf-container"><div class="wf-shell"><div class="wf-header"><span>攻击路径全景</span></div><div class="wf-body" style="display:flex;flex-direction:column;gap:12px;">
      ${kpiDom}
      <div class="pano-row"><div class="wf-col">${topoDom}</div><div class="wf-col">${rankDom}</div></div>
      ${auxDom}
    </div></div><div class="wf-annotation">💡 <b>为什么这样布局</b>：严格继承 Part1 2fr:1fr 左右联动与底部 3 列轻辅助带。<br/>🧭 <b>这页能做什么</b>：进入：一级导航 ｜ 去向：点查看链路 → Page-02。<br/>🛡️ <b>哪些做不了、拦下后怎么提示</b>：空态展示说明。</div></div>
    <details class="sec-fold" data-purpose="appendix"><summary>🧾 Page-01 映射清单</summary><div class="sec-fold-body"><table><tbody><tr><td>VIZ2-KPI-STRIP#E</td><td>VIZ2-AGG-TOPO#M2N</td><td>VIZ2-OBJ-DIST#RANK</td><td>VIZ2-OBJ-DIST#D</td></tr></tbody></table></div></details>
    <details class="sec-fold" data-purpose="appendix"><summary>🧩 Page-01 可视化件声明</summary><div class="sec-fold-body">
      <div class="viz-decl" data-decl-viz="VIZ2-KPI-STRIP" data-decl-variant="E"><table><tr><td><b>件型键</b></td><td>VIZ2-KPI-STRIP#E</td></tr><tr><td><b>选用变体型号</b></td><td>VIZ2-KPI-STRIP#E</td></tr></table></div>
      <div class="viz-decl" data-decl-viz="VIZ2-AGG-TOPO" data-decl-variant="M2N"><table><tr><td><b>件型键</b></td><td>VIZ2-AGG-TOPO#M2N</td></tr><tr><td><b>选用变体型号</b></td><td>VIZ2-AGG-TOPO#M2N</td></tr></table></div>
      <div class="viz-decl" data-decl-viz="VIZ2-OBJ-DIST" data-decl-variant="RANK"><table><tr><td><b>件型键</b></td><td>VIZ2-OBJ-DIST#RANK</td></tr><tr><td><b>选用变体型号</b></td><td>VIZ2-OBJ-DIST#RANK</td></tr></table></div>
      <div class="viz-decl" data-decl-viz="VIZ2-OBJ-DIST" data-decl-variant="D"><table><tr><td><b>件型键</b></td><td>VIZ2-OBJ-DIST#D</td></tr><tr><td><b>选用变体型号</b></td><td>VIZ2-OBJ-DIST#D</td></tr></table></div>
    </div></details>
    <h5 id="page-02">Page-02：路径详情（独立页面 · 单条攻击路径）</h5>
    <ul><li><b>页面定位与核心任务</b>：单条 6 跳顺序证据核验。</li><li><b>选用页面模板</b>：<code>page-detail</code></li><li><b>本页可视化件</b>：<code>VIZ2-OBJ-HEADER#B</code> / <code>VIZ2-ATTACK-PATH#LINEAR</code> / <code>REF</code></li></ul>
    <div class="wf-container"><div class="wf-shell"><div class="wf-header"><span>路径详情</span></div><div class="wf-body" style="display:flex;flex-direction:column;gap:12px;">
      ${hdrDom}
      ${linDom}
      <div class="wf-row"><div class="wf-col"><div class="wf-card" data-viz="REF" data-viz-w="half" style="min-height:96px"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><b>阻断收益沙盘推演</b><span style="color:#1C6EFF;font-weight:600">预计阻断 41 条路径</span></div><div style="color:#454C59;line-height:1.6">阻断 KP-01（VPN 网关）后可同步切断互联网侧 41 条可达高危链路，并直接保护 ERP 核心库与客户数据平台等 9 个核心业务资产。</div></div></div><div class="wf-col"><div class="wf-card" style="min-height:96px"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><b>优先处置动作建议</b><span style="color:#12A679;font-weight:600">低业务影响</span></div><div style="color:#454C59;line-height:1.6">优先收敛公网 443 端口暴露面、强制开启硬件双因素认证，并对运维跳板机实施最小权限白名单访问控制。</div></div></div></div>
    </div></div><div class="wf-annotation">💡 <b>为什么这样布局</b>：左摘要+右指标对象头置顶，单向 6 跳顺序展开，底部半宽推演沙盘。<br/>🧭 <b>这页能做什么</b>：进入：Page-01 查看链路 ｜ 去向：返回全景。<br/>🛡️ <b>哪些做不了、拦下后怎么提示</b>：空态展示说明。</div></div>
    <details class="sec-fold" data-purpose="appendix"><summary>🧾 Page-02 映射清单</summary><div class="sec-fold-body"><table><tbody><tr><td>VIZ2-OBJ-HEADER#B</td><td>VIZ2-ATTACK-PATH#LINEAR</td><td>REF</td></tr></tbody></table></div></details>
    <details class="sec-fold" data-purpose="appendix"><summary>🧩 Page-02 可视化件声明</summary><div class="sec-fold-body">
      <div class="viz-decl" data-decl-viz="VIZ2-OBJ-HEADER" data-decl-variant="B"><table><tr><td><b>件型键</b></td><td>VIZ2-OBJ-HEADER#B</td></tr><tr><td><b>选用变体型号</b></td><td>VIZ2-OBJ-HEADER#B</td></tr></table></div>
      <div class="viz-decl" data-decl-viz="VIZ2-ATTACK-PATH" data-decl-variant="LINEAR"><table><tr><td><b>件型键</b></td><td>VIZ2-ATTACK-PATH#LINEAR</td></tr><tr><td><b>选用变体型号</b></td><td>VIZ2-ATTACK-PATH#LINEAR</td></tr></table></div>
      <div class="viz-decl" data-decl-viz="REF"><table><tr><td><b>件型键</b></td><td>REF</td></tr><tr><td><b>语义与失配说明</b></td><td>CATALOG_MISMATCH（策略阻断收益对比沙盘属于库外 custom-shape，现有 Catalog 暂无治理前后对照沙盘件，采用 Clone &amp; Polish 复用 Part1 骨架并收敛至 00-foundation Token；【资产库待补建议：Batch H 新增 VIZ2-DIFF-CARD】）</td></tr></table></div>
    </div></details>`,
        contractJson: JSON.stringify({ vizKeys: ['VIZ2-KPI-STRIP#E', 'VIZ2-AGG-TOPO#M2N', 'VIZ2-OBJ-DIST#RANK', 'VIZ2-OBJ-DIST#D', 'VIZ2-OBJ-HEADER#B', 'VIZ2-ATTACK-PATH#LINEAR'] }),
      });
      const specFile = path.join(outDir, 'design-spec-rt31.html');
      fs.writeFileSync(specFile, html, 'utf8');
      const rAudit = vizAudit.audit(html, { sketchHtml });
      const rV = runCmd(`node tools/visual-audit.js "${specFile}" --profile=wireframe --only=V-03,V-04,V-05,V-14,V-23,V-24`);
      return rAudit.errors.length === 0 && rV.ok && /V-04/.test(rV.out) && /V-05/.test(rV.out);
    },
  },
  {
    id: 'RT-32',
    name: 'Batch H F-1 根除全局 .num 污染 KPI#D 右对齐 + 单项孤立 dotColor 防护 → 必左对齐且无孤立圆点',
    run() {
      const specShell = require('./spec-shell');
      const vizEngine = require('./viz-engine');
      const kpiHtml = vizEngine.renderKpiStripHTML({
        variant: 'D',
        items: [
          { label: 'Agent 实例总数', value: '1,286', tone: 'blue', sub: '已合并去重' },
          { label: '涉及用户数', value: '842', sub: '按身份主键去重' },
          { label: '未纳管实例', value: '312', tone: 'warn', dotColor: '#FA721B', sub: '可靠证据证明绕过网关' },
          { label: '当前活跃实例', value: '512', sub: '有会话或模型调用' },
        ],
      });
      const noGlobalRightNum = !/^\s*\.num\s*\{[^}]*text-align\s*:\s*right/m.test(specShell.SPEC_CSS);
      const hasLeftAlign = /class="kpi-ws-val num"[^>]*text-align:left/.test(kpiHtml);
      const noLoneDot = !/class="kpi-dot"/.test(kpiHtml);
      // 同时验证 ≥2 项并列风险分档圆点正常保留
      const multiDotHtml = vizEngine.renderKpiStripHTML({
        variant: 'D',
        items: [
          { label: '高危', value: '12', dotColor: '#D9363E', tone: 'err' },
          { label: '中危', value: '34', dotColor: '#FA721B', tone: 'warn' },
          { label: '低危', value: '56', dotColor: '#64748B' },
        ],
      });
      const keepsMultiDot = (multiDotHtml.match(/class="kpi-dot"/g) || []).length === 3;
      return noGlobalRightNum && hasLeftAlign && noLoneDot && keepsMultiDot;
    },
  },
  {
    id: 'RT-33',
    name: 'Batch H F-6 窄栏(<700px)3列小表横滚 + 给「状态」非操作列贴 sticky 骗 V-21 → V-21 必拦',
    run() {
      const specShell = require('./spec-shell');
      const f = path.join(TMP, 'rt33-narrow-sticky.html');
      const html = specShell.buildSpecScaffoldHtml({
        title: '窄表横滚反例',
        vizStyles: `<style>.fake-sticky th:last-child, .fake-sticky td:last-child { position: sticky; right: 0; background: #fff; }</style>`,
        part2Body: `<h5 id="page-01">Page-01：概览</h5>
        <div class="wf-container"><div class="wf-shell"><div class="wf-header"><span>资产概览</span></div><div class="wf-body">
          <div style="width:420px"><div class="wf-card"><div class="wf-table-wrap"><table class="wf-table fake-sticky">
            <thead><tr><th>来源</th><th>覆盖说明 · 最近同步</th><th>状态</th></tr></thead>
            <tbody>
              <tr><td>终端客户端</td><td>2,905 终端 · 覆盖 1,107 使用终端 · 10:41:55</td><td><span class="wf-tag-ok">正常</span></td></tr>
              <tr><td>AI 安全网关</td><td>聚合延迟 12 分钟 · 缺失最近调用 · 10:38:20</td><td><span class="wf-tag-warn">延迟</span></td></tr>
            </tbody>
          </table></div></div></div>
        </div></div></div>`,
      });
      fs.writeFileSync(f, html, 'utf8');
      const r = runCmd(`node tools/visual-audit.js "${f}" --profile=wireframe --only=V-21`);
      return !r.ok && /❌ V-21/.test(r.out) && /窄栏|辅助小表/.test(r.out);
    },
  },
  {
    id: 'RT-34',
    name: 'Batch H F-7 事实驱动 SP-W-10：4控件(日期+2下拉+搜索)嘴硬声明 ② 必拦，且 3控件(含-quick/-range/-ic子元素)不误报',
    run() {
      const specShell = require('./spec-shell');
      const fBad = path.join(TMP, 'rt34-filter-tier-bad.html');
      const fGood = path.join(TMP, 'rt34-filter-tier-good.html');
      const build = (rightControls) => specShell.buildSpecScaffoldHtml({
        title: '资产清单筛选校验',
        part2Body: `<h3>6. 设计经验匹配</h3><h4>6.1 需求类型分析</h4><p class="note">🛑 方案来源：用户选定 方案一</p>
        <h4>6.2 业务场景</h4><table><thead><tr><th>场景</th><th>页面</th></tr></thead><tbody><tr><td>S1</td><td>Page-01</td></tr></tbody></table>
        <h3>7. 分页面设计</h3><h4 class="domain">7.1 资产清单</h4><h5 id="page-01">Page-01：资产清单</h5>
        <div class="wf-container"><div class="wf-shell"><div class="wf-header"><span>资产清单</span></div><div class="wf-body">
          <div class="wf-toolbar">
            <div class="wf-toolbar-left"><span class="wf-btn-primary">查看画像</span></div>
            <div class="wf-toolbar-right">${rightControls}</div>
          </div>
          <div class="wf-table-wrap"><table class="wf-table"><thead><tr><th>实例</th><th>状态</th></tr></thead><tbody><tr><td>AGT-1</td><td>正常</td></tr></tbody></table></div>
        </div></div><div class="wf-annotation">进入：导航 ｜ 去向：无</div></div>
        <details class="sec-fold"><summary>Page-01 映射清单</summary><div class="sec-fold-body"><table><tbody>
          <tr><td>筛选条</td><td>D09-EP02 ② 行内平铺 / D09-EP05 / D02-EP01 ② / D04-EP01</td></tr>
        </tbody></table></div></details>`,
      });
      fs.writeFileSync(fBad, build(`
        <div class="wf-datefilter"><span class="wf-datefilter-quick">近 30 天</span><span class="wf-datefilter-range">2026-11-19 ~ 2026-12-18</span></div>
        <span class="wf-select">风险：全部 ▾</span>
        <span class="wf-select">证据：全部 ▾</span>
        <div class="wf-basic-search"><span>搜索名称/IP</span><span class="wf-basic-search-ic"></span></div>`), 'utf8');
      // 仅 3 个控件（1 日期 + 1 下拉 + 1 搜索），含 -quick / -range / -ic 子元素，绝不能重复计数误报
      fs.writeFileSync(fGood, build(`
        <div class="wf-datefilter"><span class="wf-datefilter-quick">近 30 天</span><span class="wf-datefilter-range">2026-11-19 ~ 2026-12-18</span></div>
        <span class="wf-select">部门：全部 ▾</span>
        <span class="wf-select">状态：全部 ▾</span>`), 'utf8');
      const rBad = runCmd(`node tools/gate.js sp "${fBad}"`);
      const rGood = runCmd(`node tools/gate.js sp "${fGood}"`);
      const badCaught = !rBad.ok && /SP-W-10/.test(rBad.out) && /实际含 4 个独立筛选控件/.test(rBad.out) && /wf-prosearch/.test(rBad.out);
      const goodNotFalsePos = !/已超单行平铺容量/.test(rGood.out);
      return badCaught && goodNotFalsePos;
    },
  },
  {
    id: 'RT-35',
    name: 'Batch H F-2/4/5 正向同源原语：.wf-timeline + .wf-code-strip + .wf-kv + .wf-expand-panel → V-03 & V-05 0 误杀全绿',
    run() {
      const specShell = require('./spec-shell');
      const f = path.join(TMP, 'rt35-hifi-primitives.html');
      const html = specShell.buildSpecScaffoldHtml({
        title: '同源高保真原语正向验证',
        part2Body: `<h5 id="page-01">Page-01：实例详情</h5>
        <div class="wf-container"><div class="wf-shell"><div class="wf-header"><span>会话与工具调用记录</span></div><div class="wf-body" style="display:flex;flex-direction:column;gap:12px;">
          <div class="wf-card">
            <div class="wf-sub-surface">
              <div style="display:flex;justify-content:space-between;align-items:center"><b>SES-8841 · 清洗 Q3 渠道数据</b><span class="wf-tag-warn">有风险</span></div>
              <div class="wf-timeline">
                <div class="wf-timeline-item"><span class="wf-timeline-time">10:38:47</span><span class="wf-timeline-label">用户输入：</span><span class="wf-timeline-body">把 Q3 渠道表按手机号去重后按区域汇总</span></div>
                <div class="wf-timeline-item"><span class="wf-timeline-time">10:38:49</span><span class="wf-timeline-label">模型调用：</span><span class="wf-timeline-body">gpt-5.2 · 个人出口 api.openai.com</span></div>
                <div class="wf-timeline-item"><span class="wf-timeline-time">10:38:51</span><span class="wf-timeline-label">Tool 调用：</span><span class="wf-timeline-body">Terminal x3、Read x5 · 读取文件 4 个</span></div>
                <div class="wf-timeline-item"><span class="wf-timeline-time">10:38:52</span><span class="wf-timeline-label">敏感数据：</span><span class="wf-timeline-body">手机号 128 条（默认脱敏展示）</span></div>
              </div>
              <div class="wf-code-strip"><span>138****0042 · 139****7718 · 186****3095 · 其余 125 条已脱敏</span><span class="wf-btn">申请查看原文</span></div>
            </div>
          </div>
          <div class="wf-card">
            <div class="wf-expand-panel">
              <div class="wf-expand-col"><div class="wf-expand-title"><span>证据来源汇总</span><span>五类来源</span></div><div>终端客户端：Cursor 0.44.2 · 首次 12-16 14:05:41</div><div>AI 安全网关：模型 gpt-5.2 · 出口 api.openai.com</div></div>
              <div class="wf-expand-col"><div class="wf-expand-title"><span>来源冲突判定</span><span class="wf-tag-warn">待确认</span></div><div>冲突字段：应用类型、责任人；两侧均保留，未自动覆盖。</div></div>
            </div>
          </div>
          <div class="wf-card">
            <div class="wf-kv">
              <div class="wf-kv-item"><span class="wf-kv-label">完整模型 Key</span><span class="wf-kv-val">无权限查看 · 当前角色 安全管理员</span></div>
              <div class="wf-kv-item"><span class="wf-kv-label">敏感会话原文</span><span class="wf-kv-val">需二次确认后查看并记审计</span></div>
            </div>
          </div>
        </div></div></div>`,
      });
      fs.writeFileSync(f, html, 'utf8');
      const r = runCmd(`node tools/visual-audit.js "${f}" --profile=wireframe --only=V-03,V-05,V-14`);
      const noUnlistedHex = !/#F3F6FA/i.test(specShell.SPEC_CSS) && !/\.wf-(?:expand-title|timeline-label|kv-val)[^}]*#1E293B/i.test(specShell.SPEC_CSS);
      return r.ok && /✅\s+V-03/.test(r.out) && /✅\s+V-05/.test(r.out) && /✅\s+V-14/.test(r.out) && noUnlistedHex;
    },
  },
  {
    id: 'RT-36',
    name: 'Batch H F-8 SP-W-13 拦截 Part2 私自将 Part1 上下堆叠(R3/R4)合并双栏 + 保真时间轴退化为普通表 → 必双拦',
    run() {
      const specShell = require('./spec-shell');
      const skFile = path.join(TMP, 'rt36-sketch.html');
      const spFile = path.join(TMP, 'rt36-spec.html');
      fs.writeFileSync(skFile, `<!doctype html><html><body><details class="handoff"><table class="block-ledger">
        <thead><tr><th>页面</th><th>区块名称</th><th>承载大类</th><th>几何形态</th><th>槽位与联动</th><th>权重与呈现定义</th></tr></thead>
        <tbody>
          <tr><td>P1</td><td>会话与工具调用记录</td><td>timeline</td><td>custom-shape</td><td>main-full R1</td><td>preserve 保真锁定 · 会话时间轴卡</td></tr>
          <tr><td>P1</td><td>风险与权限说明</td><td>custom-viz</td><td>custom-shape</td><td>main-full R3</td><td>上下堆叠第三行</td></tr>
          <tr><td>P1</td><td>审计与导出设置</td><td>form</td><td>custom-shape</td><td>main-full R4</td><td>上下堆叠第四行</td></tr>
        </tbody>
      </table></details></body></html>`, 'utf8');
      const html = specShell.buildSpecScaffoldHtml({
        title: '跨阶段继承偏离反例',
        part2Body: `<h3>6. 设计经验匹配</h3><h4>6.1 需求类型分析</h4><p class="note">🛑 方案来源：用户选定 方案一</p>
        <h4>6.2 业务场景</h4><table><thead><tr><th>场景</th><th>页面</th></tr></thead><tbody><tr><td>S1</td><td>Page-01</td></tr></tbody></table>
        <h3>7. 分页面设计</h3><h4 class="domain">7.1 详情</h4><h5 id="page-01">Page-01：实例详情</h5>
        <div class="wf-container"><div class="wf-shell"><div class="wf-header"><span>实例详情</span></div><div class="wf-body">
          <div class="wf-card"><div><b>会话与工具调用记录</b></div><table class="wf-table"><thead><tr><th>时间</th><th>内容</th></tr></thead><tbody><tr><td>10:38</td><td>降级表格</td></tr></tbody></table></div>
          <div class="wf-row">
            <div class="wf-col"><div class="wf-card"><b>风险与权限说明</b><p>并入左栏</p></div></div>
            <div class="wf-col"><div class="wf-card"><b>审计与导出设置</b><p>并入右栏</p></div></div>
          </div>
        </div></div><div class="wf-annotation">进入：导航 ｜ 去向：无</div></div>
        <details class="sec-fold"><summary>Page-01 映射清单</summary><div class="sec-fold-body"><table><tbody><tr><td>布局</td><td>D12-EP02</td></tr></tbody></table></div></details>`,
      });
      fs.writeFileSync(spFile, html, 'utf8');
      const r = runCmd(`node tools/gate.js sp "${spFile}" "${skFile}"`);
      return !r.ok && /SP-W-13/.test(r.out) && /私自合并进同一 \.wf-row/.test(r.out) && /降级为普通表格/.test(r.out);
    },
  },
];

let passed = 0;
console.log('============================================================');
console.log(` 织雨 · 门禁本体红队反作弊回归测试（${cases.length} 类作弊与正向标杆用例）`);
console.log('============================================================');
for (const c of cases) {
  const ok = c.run();
  if (ok) passed++;
  console.log(`  ${ok ? '✅' : '❌'} [${c.id}] ${c.name}`);
}
try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (_) {}
console.log('============================================================');
if (passed === cases.length) {
  console.log(`🎉 红队回归全通过（${passed}/${cases.length} 类作弊路径全部成功阻断）！`);
  process.exit(0);
} else {
  console.log(`🚫 红队回归失败（${cases.length - passed} 项未拦截）！`);
  process.exit(1);
}
