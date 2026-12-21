#!/usr/bin/env node
/**
 * 织雨 · 1.4 概念高保真原型外壳生成器 (Concept High-Fidelity Prototype Shell)
 *
 * 设计目标（Batch 1 · B1-2）：
 *   1. 去框线化现代 B 端视觉基底（#F7F9FC 画布 + #FFFFFF 浮层/卡片，消灭 6 层边框套娃）；
 *   2. 顶部吸顶工具栏：方案一/方案二切换 + 右上角「显示设计标注」Toggle（默认关闭，画面零噪音）；
 *   3. 步骤驱动的可交互剧本条（Step 1 → Step N）：点击步骤自动切换画布状态/视图/浮层，支持 ←/→ 键盘导航；
 *   4. 标注层解耦：默认隐藏 .dx 虚线框、.pt 标号、.notes 与 .tkn，打开 Toggle 即叠加呈现；
 *   5. 兼容 gate-ex.sh 1.4（data-mode="prototype" 标记）与文末 <details class="handoff"> 交接区。
 *
 * 用法（CLI 生成空壳模板或作为模块引入）:
 *   node tools/prototype-shell.js --scaffold <out.html> [业务名]
 *   const { buildPrototypeHtml, PROTOTYPE_CSS, PROTOTYPE_JS } = require('./tools/prototype-shell.js');
 */
'use strict';
const fs = require('fs');
const path = require('path');

const PROTOTYPE_CSS = `
  :root {
    --bg-canvas: #F5F7FA;
    --bg-surface: #FFFFFF;
    --bg-subtle: #F7F9FC;
    --bg-muted: #EDF1F7;
    --text-primary: #1F232B;
    --text-secondary: #4E5969;
    --text-muted: #5C6573;
    --border-hairline: #E5E8EF;
    --border-soft: #EEF1F6;
    --brand: #1C6EFF;
    --brand-soft: #E8F4FF;
    --brand-deep: #00258C;
    --crit: #CF171D;
    --crit-soft: #FFF1F0;
    --high: #FA721B;
    --high-soft: #FFF7E8;
    --ok: #12A679;
    --ok-soft: #E8F9F2;
    --shadow-card: 0 1px 3px rgba(15, 23, 42, 0.04), 0 1px 2px rgba(15, 23, 42, 0.02);
    --shadow-float: 0 12px 32px rgba(15, 23, 42, 0.10), 0 2px 6px rgba(15, 23, 42, 0.05);
    --radius-sm: 4px;
    --radius-md: 8px;
    --radius-lg: 12px;
  }
  * { box-sizing: border-box; }
  body {
    font: 14px/1.6 -apple-system, BlinkMacSystemFont, "PingFang SC", "Helvetica Neue", "Microsoft YaHei", sans-serif;
    color: var(--text-primary);
    background: var(--bg-canvas);
    margin: 0;
    -webkit-font-smoothing: antialiased;
  }
  .wrap { max-width: 1440px; margin: 0 auto; padding: 24px 24px 72px; }

  /* 页头与概览区（轻量去框线） */
  .doc-head { display: flex; align-items: baseline; justify-content: space-between; gap: 16px; margin-bottom: 12px; }
  .doc-head h1 { font-size: 20px; font-weight: 600; margin: 0; color: var(--text-primary); }
  .doc-sub { color: var(--text-secondary); font-size: 12px; margin: 4px 0 14px; }
  .meta-bar {
    background: var(--bg-surface); border-radius: var(--radius-md); padding: 10px 16px;
    margin: 0 0 16px; font-size: 12px; color: var(--text-secondary); box-shadow: var(--shadow-card);
  }
  .sec-title { font-size: 16px; font-weight: 600; margin: 24px 0 12px; color: var(--text-primary); }
  .card-flat {
    background: var(--bg-surface); border-radius: var(--radius-md); padding: 16px 20px;
    margin: 10px 0 16px; box-shadow: var(--shadow-card);
  }

  /* 信息架构树：右对齐级别列 */
  .ia-tree .row { display: flex; align-items: center; padding: 6px 4px; border-bottom: 1px dashed var(--border-soft); font-size: 14px; }
  .ia-tree .row:last-child { border-bottom: none; }
  .ia-tree .lv { margin-left: auto; color: var(--text-muted); font-size: 12px; background: var(--bg-subtle); padding: 2px 8px; border-radius: var(--radius-sm); }

  /* 通用表格（无竖线、轻横线） */
  table.clean { width: 100%; border-collapse: collapse; background: var(--bg-surface); border-radius: var(--radius-md); overflow: hidden; box-shadow: var(--shadow-card); margin: 8px 0 16px; }
  table.clean th { background: var(--bg-subtle); color: var(--text-secondary); font-weight: 600; font-size: 12px; text-align: left; padding: 10px 14px; border-bottom: 1px solid var(--border-hairline); }
  table.clean td { font-size: 12px; color: var(--text-primary); padding: 10px 14px; border-bottom: 1px solid var(--border-soft); vertical-align: top; }
  table.clean tr:last-child td { border-bottom: none; }
  table.clean td.num, table.clean th.num { text-align: right; font-variant-numeric: tabular-nums; }

  /* 吸顶控制栏：方案切换 + 标注层 Toggle */
  .proto-toolbar {
    position: sticky; top: 0; z-index: 40;
    background: rgba(245, 247, 250, 0.92); backdrop-filter: blur(8px);
    padding: 12px 0; margin: 12px 0 8px;
    display: flex; align-items: center; justify-content: space-between; gap: 16px;
  }
  .plan-bar { display: inline-flex; background: #E4E8F0; padding: 3px; border-radius: 6px; gap: 4px; }
  .tab {
    border: none; background: transparent; color: var(--text-secondary);
    padding: 7px 18px; border-radius: 4px; font-size: 14px; font-weight: 400; cursor: pointer;
    transition: background .15s, color .15s;
  }
  .tab.on { background: #1C6EFF; color: #FFFFFF; font-weight: 600; box-shadow: 0 1px 3px rgba(28, 110, 255, 0.25); }

  /* 标注层与可点热区 Toggle 开关组 */
  .toolbar-toggles { display: inline-flex; align-items: center; gap: 10px; flex-wrap: wrap; }
  .annot-toggle, .hotspot-toggle {
    display: inline-flex; align-items: center; gap: 8px;
    background: var(--bg-surface); border: 1px solid var(--border-hairline);
    border-radius: 20px; padding: 5px 12px; font-size: 12px; color: var(--text-secondary);
    cursor: pointer; user-select: none; box-shadow: var(--shadow-card);
  }
  .annot-toggle .switch, .hotspot-toggle .switch {
    width: 28px; height: 16px; border-radius: 10px; background: #D3D7DE; position: relative; transition: background .15s;
  }
  .annot-toggle .switch::after, .hotspot-toggle .switch::after {
    content: ""; position: absolute; top: 2px; left: 2px; width: 12px; height: 12px;
    border-radius: 50%; background: #FFFFFF; transition: transform .15s;
  }
  body.show-annot .annot-toggle, body.show-hotspots .hotspot-toggle { border-color: var(--brand); color: var(--brand-deep); background: var(--brand-soft); }
  body.show-annot .annot-toggle .switch, body.show-hotspots .hotspot-toggle .switch { background: var(--brand); }
  body.show-annot .annot-toggle .switch::after, body.show-hotspots .hotspot-toggle .switch::after { transform: translateX(12px); }

  /* 可点热区脉冲提示（开启「显示可点热区」或点击画布空白处瞬时闪烁 850ms） */
  @keyframes hotspotPulse {
    0% { box-shadow: 0 0 0 0 rgba(28, 110, 255, 0.45); }
    70% { box-shadow: 0 0 0 7px rgba(28, 110, 255, 0); }
    100% { box-shadow: 0 0 0 0 rgba(28, 110, 255, 0); }
  }
  body.show-hotspots [data-go], body.show-hotspots [data-go-step],
  body.flash-hotspots [data-go], body.flash-hotspots [data-go-step] {
    outline: 2px solid var(--brand); outline-offset: 2px;
    animation: hotspotPulse 1.1s ease-out infinite;
  }
  body.show-hotspots svg [data-go], body.show-hotspots svg [data-go-step],
  body.flash-hotspots svg [data-go], body.flash-hotspots svg [data-go-step] {
    outline: none;
    filter: drop-shadow(0 0 6px rgba(28, 110, 255, 0.72));
  }
  body.show-annot [data-ix], body.show-hotspots [data-ix] {
    outline: 1.5px dashed rgba(28, 110, 255, 0.65); outline-offset: 2px;
  }
  body.show-annot svg [data-ix], body.show-hotspots svg [data-ix] {
    outline: none;
    filter: drop-shadow(0 0 4px rgba(28, 110, 255, 0.45));
  }
  .proto-ix-tooltip {
    position: fixed; z-index: 90; pointer-events: none; max-width: 300px;
    background: #FBFDFF; color: #2F3540; border: 1px solid #D3D7DE; border-radius: 5px;
    padding: 6px 10px; font-size: 12px; line-height: 1.5;
    box-shadow: 0 6px 20px rgba(15, 23, 42, 0.12); display: none;
  }
  .proto-ix-tooltip b { color: var(--brand-deep); font-weight: 600; margin-right: 4px; }

  /* 方案面板与场景互斥 */
  .panel { display: none; }
  .panel.on { display: block; }
  .scene-tabs { display: flex; gap: 8px; margin: 4px 0 12px; }
  .scene-tab {
    border: 1px solid var(--border-hairline); background: var(--bg-surface); color: var(--text-secondary);
    padding: 5px 14px; border-radius: 6px; font-size: 12px; cursor: pointer;
  }
  .scene-tab.on { background: var(--brand-soft); color: var(--brand-deep); border-color: var(--brand); font-weight: 600; }
  .scene { display: none; }
  .scene.on { display: block; }

  /* 步骤驱动剧本条 */
  .step-bar {
    display: flex; align-items: stretch; gap: 8px; margin: 0 0 14px;
    background: var(--bg-surface); padding: 10px 12px; border-radius: var(--radius-md); box-shadow: var(--shadow-card);
    overflow-x: auto;
  }
  .step-pill {
    flex: 1 1 0; min-width: 140px; border: 1px solid transparent; background: var(--bg-subtle);
    border-radius: 6px; padding: 8px 12px; text-align: left; cursor: pointer; transition: all .15s;
  }
  .step-pill:hover { background: #EEF4FF; }
  .step-pill.on { background: var(--brand-soft); border-color: var(--brand); }
  .step-pill .step-name { display: block; font-size: 14px; font-weight: 600; color: var(--text-primary); }
  .step-pill.on .step-name { color: var(--brand-deep); }
  .step-pill .step-intent { display: block; font-size: 12px; color: var(--text-muted); margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .step-pill .step-pages { display: none; }

  /* 当前步骤操作引导条（精简一行，不抢画面） */
  .step-strip {
    display: flex; align-items: center; justify-content: space-between; gap: 12px;
    padding: 8px 14px; margin: 0 0 12px; border-radius: 6px;
    background: #FFFFFF; border-left: 3px solid var(--brand); box-shadow: var(--shadow-card);
    font-size: 12px; color: var(--text-secondary);
  }
  .step-strip .step-nav-btns { display: inline-flex; gap: 6px; flex: 0 0 auto; }
  .step-strip button {
    border: 1px solid var(--border-hairline); background: var(--bg-surface); color: var(--text-secondary);
    border-radius: 4px; padding: 3px 10px; font-size: 12px; cursor: pointer;
  }
  .step-strip button:hover { border-color: var(--brand); color: var(--brand); }
  .scene-close {
    margin-top: 12px; padding: 10px 14px; border-radius: 6px;
    background: var(--ok-soft); color: #015945; font-size: 12px; border-left: 3px solid var(--ok);
  }

  /* 产品画布（去框线高保真舞台） */
  .proto-stage {
    background: var(--bg-surface); border-radius: var(--radius-lg);
    box-shadow: var(--shadow-float); overflow: hidden; min-height: 520px; position: relative;
  }
  .page { display: none; }
  .page.active { display: block; }
  .page-hd {
    display: flex; align-items: center; gap: 8px; padding: 12px 20px;
    background: var(--bg-subtle); border-bottom: 1px solid var(--border-soft); flex-wrap: wrap;
  }
  .pid { background: #454C59; color: #FFFFFF; border-radius: 4px; padding: 2px 7px; font-size: 12px; font-weight: 600; }
  .page-hd h3 { margin: 0; font-size: 14px; font-weight: 600; }
  .page-hd .form { color: var(--text-muted); font-size: 12px; }
  .page-hd .from {
    display: inline-flex; align-items: center; gap: 4px;
    font-size: 12px; font-weight: 600; color: #1F232B;
    background: #E8EEF5; padding: 2px 10px; border-radius: 4px; margin-left: 4px;
  }
  .frame { padding: 20px; background: var(--bg-canvas); }

  /* 标注层默认完全隐形，开启 body.show-annot 时优雅浮现 */
  .dx { position: relative; border: 1px solid transparent; border-radius: var(--radius-md); transition: border-color .15s; }
  .pt, .notes, .tkn, .pane-tag, .view-decl { display: none; }
  body.show-annot .dx { border: 1.5px dashed var(--brand); padding: 8px; background: rgba(28, 110, 255, 0.02); }
  body.show-annot .pt {
    display: inline-flex; align-items: center; justify-content: center;
    position: absolute; top: -10px; right: -10px; width: 22px; height: 22px;
    background: var(--brand); color: #FFFFFF; border-radius: 50%; font-size: 12px; font-style: normal; font-weight: 600;
    box-shadow: 0 2px 6px rgba(28, 110, 255, 0.35); z-index: 5;
  }
  body.show-annot .notes {
    display: block; list-style: none; margin: 12px 20px 8px; padding: 12px 16px;
    background: #F8FAFF; border-left: 3px solid var(--brand); border-radius: 4px; font-size: 12px; color: var(--text-secondary);
  }
  body.show-annot .notes li { margin: 4px 0; line-height: 1.6; }
  body.show-annot .tkn {
    display: block; margin: 0 20px 14px; padding: 6px 12px; font-size: 12px; color: var(--text-muted);
    background: var(--bg-subtle); border-radius: 4px;
  }
  body.show-annot .view-decl {
    display: inline-block; margin-left: auto; font-size: 12px; color: var(--text-muted);
    background: var(--bg-muted); padding: 2px 8px; border-radius: 4px;
  }

  /* 按钮与标准工具栏控件原语（Batch C：明确区分业务动作 .btn、带下拉指示选择器 .ui-select、过滤开关 .ui-FilterToggle） */
  .btn { display: inline-flex; align-items: center; gap: 4px; padding: 6px 14px; border: 1px solid var(--border-hairline); border-radius: var(--radius-sm); font-size: 12px; color: var(--text-primary); background: var(--bg-surface); cursor: pointer; }
  .btn.p { background: #1C6EFF; color: #FFFFFF; border-color: #1C6EFF; font-weight: 600; }
  .btn.dis { background: var(--bg-subtle); color: var(--text-muted); border-color: var(--border-soft); cursor: not-allowed; }
  .filter-bar { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin: 0 0 12px; flex-wrap: nowrap; }
  .filter-bar .act-group { display: inline-flex; align-items: center; gap: 8px; flex: 0 0 auto; }
  .filter-bar .query-group { display: inline-flex; align-items: center; gap: 8px; margin-left: auto; flex-wrap: nowrap; }
  /* 概念高保真原型中 .cap 承载真实轻量 UI 控件组（不再用灰底斜体文字块破坏画面），.ph 用于数据缺口/不做声明 */
  .cap { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; font-style: normal; font-size: 12px; color: var(--text-secondary); }
  .ui-ctrl { display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 10px; background: var(--bg-surface); border: 1px solid var(--border-hairline); border-radius: 4px; font-size: 12px; color: var(--text-secondary); }
  .ui-ctrl.on { background: var(--brand-soft); border-color: var(--brand); color: var(--brand-deep); font-weight: 600; }
  .ui-select { display: inline-flex; align-items: center; justify-content: space-between; gap: 8px; min-width: 112px; height: 28px; padding: 0 10px; background: var(--bg-surface); border: 1px solid var(--border-hairline); border-radius: 4px; font-size: 12px; color: var(--text-primary); cursor: pointer; }
  .ui-select::after { content: "▾"; font-size: 12px; color: var(--text-muted); flex: 0 0 auto; line-height: 1; }
  .ui-FilterToggle, .ui-filter-toggle { display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 10px; background: var(--bg-subtle); border: 1px solid var(--border-hairline); border-radius: 14px; font-size: 12px; color: var(--text-secondary); cursor: pointer; user-select: none; }
  .ui-FilterToggle::before, .ui-filter-toggle::before { content: ""; width: 8px; height: 8px; border-radius: 50%; background: #C9CDD4; flex: 0 0 auto; }
  .ui-FilterToggle.on, .ui-filter-toggle.on { background: var(--brand-soft); border-color: var(--brand); color: var(--brand-deep); font-weight: 600; }
  .ui-FilterToggle.on::before, .ui-filter-toggle.on::before { background: var(--brand); }
  .ui-input { display: inline-flex; align-items: center; justify-content: space-between; min-width: 150px; height: 28px; padding: 0 10px; background: var(--bg-surface); border: 1px solid var(--border-hairline); border-radius: 4px; font-size: 12px; color: var(--text-muted); }
  .ph { display: inline-flex; align-items: center; gap: 4px; background: #F2F4F7; color: #6F7785; font-size: 12px; padding: 4px 10px; border-radius: 4px; }

  /* 抽屉与弹窗（现代浮层阴影，无厚重边框） */
  .wf-drawer-ft { padding: 14px 20px; border-top: 1px solid var(--border-soft); display: flex; justify-content: flex-start; gap: 8px; background: var(--bg-surface); }
  .wf-modal-ft { padding: 14px 20px; border-top: 1px solid var(--border-soft); display: flex; justify-content: flex-end; gap: 8px; background: var(--bg-surface); }

  /* 页内 Tab 互斥切换 */
  .tabbar { display: flex; gap: 20px; border-bottom: 1px solid var(--border-hairline); margin: 12px 0; }
  .tabx { border: none; background: transparent; padding: 8px 2px; font-size: 14px; color: var(--text-secondary); cursor: pointer; border-bottom: 2px solid transparent; }
  .tabx.on { color: #1458CC; border-bottom-color: var(--brand); font-weight: 600; }
  .pane { display: none; }
  .pane.on { display: block; }
  .viz-row-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; align-items: stretch; margin: 0 0 14px; }

  /* ===== 工艺层基础原语（对齐 00-foundation/viz-overlay-tokens.json interactionStates；不绑定具体组件/模板） ===== */
  .wf-kpi--strip { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 12px; margin: 0 0 16px; }
  .wf-kpi-item { background: var(--bg-surface); border-radius: var(--radius-md); padding: 14px 16px; box-shadow: var(--shadow-card); }
  .viz-svg { width: 100%; height: auto; display: block; font-family: inherit; }
  .viz-svg .svg-node, .viz-svg .viz-node, .viz-node { cursor: pointer; transition: all 150ms cubic-bezier(0.4, 0, 0.2, 1); }
  .viz-svg .svg-node:hover, .viz-svg .viz-node:hover, .viz-svg .viz-node.is-hovered { filter: drop-shadow(0 3px 8px rgba(28, 110, 255, 0.18)); }
  .viz-node:hover, .viz-node.is-hovered { border-color: var(--brand); background-color: #F5F9FF; box-shadow: 0 4px 12px rgba(28, 110, 255, 0.12); }
  .viz-node.is-selected { border: 2px solid var(--brand); background-color: #F5F9FF; box-shadow: 0 0 0 4px rgba(28, 110, 255, 0.16); }
  .viz-svg .viz-node.is-selected { filter: drop-shadow(0 0 5px rgba(28, 110, 255, 0.45)); }
  .viz-svg .viz-edge { cursor: pointer; transition: stroke-width 150ms cubic-bezier(0.4, 0, 0.2, 1), stroke-opacity 150ms cubic-bezier(0.4, 0, 0.2, 1), opacity 150ms cubic-bezier(0.4, 0, 0.2, 1), filter 150ms cubic-bezier(0.4, 0, 0.2, 1); }
  .viz-svg .viz-edge:hover, .viz-svg .viz-edge.is-hovered { stroke-opacity: 1; filter: drop-shadow(0 0 4px rgba(28, 110, 255, 0.30)); }
  .viz-svg .viz-edge.is-selected { stroke-opacity: 1; filter: drop-shadow(0 0 5px rgba(28, 110, 255, 0.48)); }
  .viz-svg .is-dimmed, .is-dimmed { opacity: 0.18 !important; }
  .viz-svg .is-severed { stroke: #CBD5E1 !important; stroke-dasharray: 4 4 !important; opacity: 0.38 !important; }
  .viz-node.is-severed { opacity: 0.42 !important; filter: grayscale(0.65); }

  /* 轻量交互视觉态预览切面（用于低成本演示复杂交互态，如默认/悬浮链路/选中节点/选中链路） */
  .state-preview-bar {
    display: inline-flex; align-items: center; gap: 4px;
    background: var(--bg-subtle); border: 1px solid var(--border-hairline);
    border-radius: 6px; padding: 2px; font-size: 12px;
  }
  .state-preview-btn {
    border: none; background: transparent; color: var(--text-secondary);
    padding: 3px 10px; border-radius: 4px; font-size: 12px; cursor: pointer;
    transition: all 150ms cubic-bezier(0.4, 0, 0.2, 1);
  }
  .state-preview-btn:hover { color: var(--brand); }
  .state-preview-btn.on { background: var(--bg-surface); color: var(--brand-deep); font-weight: 600; box-shadow: var(--shadow-card); }

  /* 文末折叠交接区 */
  details.handoff { margin-top: 32px; background: var(--bg-surface); border-radius: var(--radius-md); padding: 12px 18px; box-shadow: var(--shadow-card); }
  details.handoff summary { cursor: pointer; font-weight: 600; color: var(--text-secondary); font-size: 12px; }
`;

const PROTOTYPE_JS = `
(function () {
  // 1. 设计标注层 Toggle 与可点热区 Toggle（均默认关闭，点击画布空白处瞬时闪烁热区 850ms）
  var annotBtn = document.querySelector('[data-annot-toggle]');
  if (annotBtn) {
    annotBtn.addEventListener('click', function () {
      document.body.classList.toggle('show-annot');
      annotBtn.setAttribute('aria-pressed', document.body.classList.contains('show-annot') ? 'true' : 'false');
    });
  }
  var hotspotBtn = document.querySelector('[data-hotspot-toggle]');
  if (hotspotBtn) {
    hotspotBtn.addEventListener('click', function () {
      document.body.classList.toggle('show-hotspots');
      hotspotBtn.setAttribute('aria-pressed', document.body.classList.contains('show-hotspots') ? 'true' : 'false');
    });
  }
  var flashTimer = null;
  document.querySelectorAll('.proto-stage').forEach(function (stage) {
    stage.addEventListener('click', function (ev) {
      if (ev.target.closest('button, a, input, select, textarea, [data-go], [data-go-step], [data-ix], [data-preview-state], .tabx, .viz-node, .viz-edge, .svg-node')) return;
      document.body.classList.add('flash-hotspots');
      clearTimeout(flashTimer);
      flashTimer = setTimeout(function () { document.body.classList.remove('flash-hotspots'); }, 850);
    });
  });

  // 1.5 标注/热区悬浮提示气泡（兼容 HTML 与 SVG 元素的 data-go-hint / data-ix-tip）
  var ixTipEl = document.createElement('div');
  ixTipEl.className = 'proto-ix-tooltip';
  document.body.appendChild(ixTipEl);
  document.addEventListener('mouseover', function (ev) {
    if (!document.body.classList.contains('show-annot') && !document.body.classList.contains('show-hotspots')) return;
    var hit = ev.target && ev.target.closest ? ev.target.closest('[data-go-hint], [data-ix-tip], [data-go], [data-go-step], [data-ix]') : null;
    if (!hit) { ixTipEl.style.display = 'none'; return; }
    var ixId = hit.getAttribute('data-ix') || '';
    var tip = hit.getAttribute('data-ix-tip') || hit.getAttribute('data-go-hint') || '';
    var goStep = hit.getAttribute('data-go-step') || '';
    var goPage = hit.getAttribute('data-go') || '';
    if (!tip && (goStep || goPage)) tip = '点击进入 ' + (goStep || goPage);
    if (!tip && !ixId) { ixTipEl.style.display = 'none'; return; }
    ixTipEl.innerHTML = (ixId ? '<b>' + ixId + '</b>' : '') + tip;
    ixTipEl.style.display = 'block';
  });
  document.addEventListener('mousemove', function (ev) {
    if (ixTipEl.style.display !== 'block') return;
    ixTipEl.style.left = Math.min(ev.clientX + 14, window.innerWidth - 316) + 'px';
    ixTipEl.style.top = Math.min(ev.clientY + 14, window.innerHeight - 64) + 'px';
  });
  document.addEventListener('mouseout', function (ev) {
    if (ev.target && ev.target.closest && ev.target.closest('[data-go-hint], [data-ix-tip], [data-go], [data-go-step], [data-ix]')) {
      ixTipEl.style.display = 'none';
    }
  });

  // 2. 跨方案切换（切方案自动滚回原型起点并激活 S1 + Step 1）
  var planTabs = document.querySelectorAll('.tab[data-tab]');
  var anchor = document.querySelector('.proto-toolbar');
  planTabs.forEach(function (t) {
    t.addEventListener('click', function () {
      var id = t.getAttribute('data-tab');
      planTabs.forEach(function (x) { x.classList.toggle('on', x === t); });
      document.querySelectorAll('.panel').forEach(function (p) { p.classList.toggle('on', p.id === id); });
      if (anchor) anchor.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });

  // 3. 场景切换（互斥）
  document.querySelectorAll('.panel').forEach(function (panel) {
    var sTabs = panel.querySelectorAll('.scene-tab[data-scene-tab]');
    sTabs.forEach(function (st) {
      st.addEventListener('click', function () {
        var sid = st.getAttribute('data-scene-tab');
        sTabs.forEach(function (x) { x.classList.toggle('on', x === st); });
        panel.querySelectorAll('.scene').forEach(function (sc) {
          sc.classList.toggle('on', sc.getAttribute('data-scene') === sid);
        });
      });
    });

    // 4. 步骤剧本驱动（切换当前激活步骤对应的页面与状态）
    panel.querySelectorAll('.scene').forEach(function (scene) {
      var pills = Array.prototype.slice.call(scene.querySelectorAll('.step-pill[data-step]'));
      var pages = Array.prototype.slice.call(scene.querySelectorAll('.page[data-step]'));
      var actOut = scene.querySelector('.step-act-live');
      function activateStep(idx) {
        if (idx < 0 || idx >= pills.length) return;
        var pill = pills[idx];
        var sid = pill.getAttribute('data-step');
        pills.forEach(function (x, i) { x.classList.toggle('on', i === idx); });
        var targetPage = pill.getAttribute('data-target-page') || '';
        pages.forEach(function (pg) {
          var match = pg.getAttribute('data-step') === sid || (targetPage && pg.getAttribute('data-page') === targetPage && pg.getAttribute('data-step') === sid);
          pg.classList.toggle('active', match);
        });
        if (actOut) actOut.textContent = pill.getAttribute('data-act-text') || '';
        scene.setAttribute('data-active-step', String(idx));
      }
      pills.forEach(function (pill, i) {
        pill.addEventListener('click', function () { activateStep(i); });
      });
      var prevBtn = scene.querySelector('[data-step-prev]');
      var nextBtn = scene.querySelector('[data-step-next]');
      if (prevBtn) prevBtn.addEventListener('click', function () { activateStep(Number(scene.getAttribute('data-active-step') || 0) - 1); });
      if (nextBtn) nextBtn.addEventListener('click', function () { activateStep(Number(scene.getAttribute('data-active-step') || 0) + 1); });
      if (pills.length) activateStep(0);
    });
  });

  // 5. 页内 Tab 互斥切换（不改变页面滚动位置）
  document.querySelectorAll('.tabbar').forEach(function (bar) {
    var btns = Array.prototype.slice.call(bar.querySelectorAll('.tabx'));
    var scope = bar.parentElement;
    var panes = Array.prototype.slice.call(scope.querySelectorAll(':scope > .pane, :scope > .dx > .pane'));
    btns.forEach(function (btn, idx) {
      btn.addEventListener('click', function () {
        var name = btn.textContent.trim();
        btns.forEach(function (b) { b.classList.toggle('on', b === btn); });
        panes.forEach(function (p, pi) {
          var dp = (p.getAttribute('data-pane') || '').trim();
          p.classList.toggle('on', dp ? dp === name : pi === idx);
        });
      });
    });
  });

  // 6. 画布内推进锚点：支持 data-go-step（精确步号/同页多步）与 data-go（目标页号）
  document.querySelectorAll('[data-go-step]').forEach(function (el) {
    el.addEventListener('click', function (ev) {
      ev.stopPropagation();
      var stepId = (el.getAttribute('data-go-step') || '').trim();
      var scene = el.closest('.scene');
      if (!scene || !stepId) return;
      var targetPill = scene.querySelector('.step-pill[data-step="' + stepId + '"]');
      if (targetPill) targetPill.click();
    });
  });
  document.querySelectorAll('[data-go]').forEach(function (el) {
    el.addEventListener('click', function (ev) {
      if (el.hasAttribute('data-go-step')) return;
      ev.stopPropagation();
      var target = (el.getAttribute('data-go') || '').trim();
      var scene = el.closest('.scene');
      if (!scene || !target) return;
      var pills = Array.prototype.slice.call(scene.querySelectorAll('.step-pill'));
      var curIdx = Number(scene.getAttribute('data-active-step') || 0);
      var match = null;
      for (var i = curIdx + 1; i < pills.length; i++) {
        var pgs = (pills[i].getAttribute('data-pages') || '').split(/\s+/);
        var tp = (pills[i].getAttribute('data-target-page') || '').trim();
        if (pgs.indexOf(target) >= 0 || tp === target) { match = pills[i]; break; }
      }
      if (!match) {
        for (var j = 0; j < pills.length; j++) {
          var pgs2 = (pills[j].getAttribute('data-pages') || '').split(/\s+/);
          var tp2 = (pills[j].getAttribute('data-target-page') || '').trim();
          if (pgs2.indexOf(target) >= 0 || tp2 === target) { match = pills[j]; break; }
        }
      }
      if (match) match.click();
    });
  });

  // 7. 交互视觉态预览切面切换（.state-preview-bar 内 [data-preview-state] 驱动目标容器 data-viz-state）
  document.querySelectorAll('.state-preview-bar').forEach(function (bar) {
    var btns = Array.prototype.slice.call(bar.querySelectorAll('[data-preview-state]'));
    btns.forEach(function (btn) {
      btn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        var st = btn.getAttribute('data-preview-state') || 'default';
        btns.forEach(function (b) { b.classList.toggle('on', b === btn); });
        var targetSel = bar.getAttribute('data-preview-target');
        var scope = targetSel ? document.querySelector(targetSel) : (bar.closest('[data-viz-scope]') || bar.closest('.dx') || bar.parentElement);
        if (scope) scope.setAttribute('data-viz-state', st);
      });
    });
  });
})();
`;

function buildPrototypeHtml(opts) {
  const title = (opts && opts.title) || '概念高保真原型稿';
  const meta = (opts && opts.meta) || '示例环境 · 快照时间 · 规模声明。仿真数据，不构成客户事实。';
  const iaHtml = (opts && opts.iaHtml) || '<!-- IA 树与页面清单 -->';
  const compareHtml = (opts && opts.compareHtml) || '<!-- 两套方案对比表 -->';
  const plansHtml = (opts && opts.plansHtml) || '<!-- 方案一 / 方案二交互面板 -->';
  const handoffHtml = (opts && opts.handoffHtml) || '<!-- block-ledger / ix-ledger / ph-ledger / dx-ledger / view-ledger / flow-ledger -->';
  const extraCss = (opts && opts.extraCss) || '';
  const extraJs = (opts && opts.extraJs) || '';
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<title>概念高保真原型 · ${title}</title>
<style>${PROTOTYPE_CSS}\n${extraCss}</style>
</head>
<body data-mode="prototype">
<div class="wrap">
  <div class="doc-head">
    <h1>概念高保真原型 · ${title}</h1>
  </div>
  <p class="doc-sub">概念方案原型（核心主战场页整屏准高保真，直接点击画布内控件或步骤条体验真实旅程；点击画布空白处或右上角「显示可点热区」可高亮所有可交互入口；「显示设计标注」可查看设计思考与交互意图）。</p>
  <div class="meta-bar">${meta}</div>

  ${iaHtml}
  ${compareHtml}

  <h2 class="sec-title">概念原型交互体验</h2>
  <div class="proto-toolbar">
    <div class="plan-bar">
      <div class="tab on" data-tab="pa" data-plan="A" role="button" tabindex="0">方案一</div>
      <div class="tab" data-tab="pb" data-plan="B" role="button" tabindex="0">方案二</div>
    </div>
    <div class="toolbar-toggles">
      <button type="button" class="hotspot-toggle" data-hotspot-toggle data-act="toggle-hotspots" aria-pressed="false">
        <span class="switch"></span><span>显示可点热区</span>
      </button>
      <button type="button" class="annot-toggle" data-annot-toggle data-act="toggle-annot" aria-pressed="false">
        <span class="switch"></span><span>显示设计标注</span>
      </button>
    </div>
  </div>

  ${plansHtml}

  <hr style="display:none">
  <details class="handoff">
    <summary>📦 交接件（给下游 Part2 4.0 / 5.0 必读，不参与方案阅读）</summary>
    ${handoffHtml}
  </details>
</div>
<script>${PROTOTYPE_JS}\n${extraJs}</script>
</body>
</html>`;
}

if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.includes('--selftest')) {
    const html = buildPrototypeHtml({ title: '自测原型' });
    const checks = [
      ['prototype mode', /<body data-mode="prototype">/.test(html)],
      ['annot toggle', /data-annot-toggle/.test(html)],
      ['hotspot toggle', /data-hotspot-toggle/.test(html)],
      ['flash hotspots', /flash-hotspots/.test(html)],
      ['data-go-step handler', /data-go-step/.test(html)],
      ['viz interaction states', /\.viz-edge\.is-selected/.test(html) && /\.viz-node\.is-selected/.test(html)],
      ['state preview bar', /\.state-preview-bar/.test(html)],
      ['ix-ledger placeholder', /ix-ledger/.test(html)],
    ];
    const failed = checks.filter(([, ok]) => !ok);
    if (failed.length) {
      console.error('❌ prototype-shell selftest failed:', failed.map((x) => x[0]).join(', '));
      process.exit(1);
    }
    console.log('✅ prototype-shell selftest passed (hotspot toggle + blank-click flash + data-go-step + viz states + state-preview-bar)');
    process.exit(0);
  }
  if (args[0] === '--scaffold' && args[1]) {
    const outPath = path.resolve(args[1]);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, buildPrototypeHtml({ title: args[2] || '示例业务' }), 'utf8');
    console.log('✅ 已生成概念高保真原型空壳: ' + outPath);
  } else {
    console.log('用法:\n  node tools/prototype-shell.js --scaffold <out.html> [业务名]\n  node tools/prototype-shell.js --selftest');
  }
}

module.exports = { buildPrototypeHtml, PROTOTYPE_CSS, PROTOTYPE_JS };
