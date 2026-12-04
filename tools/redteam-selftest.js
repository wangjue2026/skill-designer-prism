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
];

let passed = 0;
console.log('============================================================');
console.log(' 织雨 · 门禁本体红队反作弊回归测试（10 类 P0 作弊用例必红）');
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
