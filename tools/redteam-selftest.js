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
];

let passed = 0;
console.log('============================================================');
console.log(' 织雨 · 门禁本体红队反作弊回归测试（17 类 P0 作弊用例必红）');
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
