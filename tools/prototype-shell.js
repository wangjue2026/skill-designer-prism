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

  /* 标注层与剧本操作指引 Toggle 开关组 */
  .toolbar-toggles { display: inline-flex; align-items: center; gap: 10px; flex-wrap: wrap; }
  .annot-toggle, .tour-toggle {
    display: inline-flex; align-items: center; gap: 8px;
    background: var(--bg-surface); border: 1px solid var(--border-hairline);
    border-radius: 20px; padding: 5px 12px; font-size: 12px; color: var(--text-secondary);
    cursor: pointer; user-select: none; box-shadow: var(--shadow-card);
  }
  .annot-toggle .switch, .tour-toggle .switch {
    width: 28px; height: 16px; border-radius: 10px; background: #D3D7DE; position: relative; transition: background .15s;
  }
  .annot-toggle .switch::after, .tour-toggle .switch::after {
    content: ""; position: absolute; top: 2px; left: 2px; width: 12px; height: 12px;
    border-radius: 50%; background: #FFFFFF; transition: transform .15s;
  }
  body.show-annot .annot-toggle, body.show-tour .tour-toggle { border-color: var(--brand); color: var(--brand-deep); background: var(--brand-soft); }
  body.show-annot .annot-toggle .switch, body.show-tour .tour-toggle .switch { background: var(--brand); }
  body.show-annot .annot-toggle .switch::after, body.show-tour .tour-toggle .switch::after { transform: translateX(12px); }

  /* 仅开启设计标注时显示 IX-xx 虚线提示；剧本指引态不给页面加满屏发光框 */
  body.show-annot [data-ix] {
    outline: 1.5px dashed rgba(28, 110, 255, 0.65); outline-offset: 2px;
  }
  body.show-annot svg [data-ix] {
    outline: none;
    filter: drop-shadow(0 0 4px rgba(28, 110, 255, 0.45));
  }
  .proto-ix-tooltip {
    position: fixed; z-index: 90; pointer-events: none; max-width: 320px;
    background: #FBFDFF; color: #2F3540; border: 1px solid #D3D7DE; border-radius: 5px;
    padding: 6px 10px; font-size: 12px; line-height: 1.5;
    box-shadow: 0 6px 20px rgba(15, 23, 42, 0.12); display: none;
  }
  .proto-ix-tooltip b { color: var(--brand-deep); font-weight: 600; margin-right: 4px; }

  /* 冰蓝毛玻璃悬浮指向性操作指引（Guided Tour Popovers：默认开启，离地悬浮区分于原始产品 UI） */
  .tour-layer { position: absolute; inset: 0; pointer-events: none; z-index: 30; display: none; }
  body.show-tour .tour-layer { display: block; }
  @keyframes tourPopIn {
    from { opacity: 0; transform: translateY(6px) scale(0.97); }
    to { opacity: 1; transform: translateY(0) scale(1); }
  }
  @keyframes tourFloat {
    0%, 100% { transform: translateY(0); }
    50% { transform: translateY(-2.5px); }
  }
  .tour-pop {
    position: absolute; max-width: 248px; min-width: 176px;
    background: linear-gradient(135deg, rgba(236, 245, 255, 0.92) 0%, rgba(247, 251, 255, 0.88) 100%);
    color: #16243D;
    border: 1px solid rgba(28, 110, 255, 0.42);
    border-radius: 10px; padding: 8px 11px;
    box-shadow:
      0 12px 28px -4px rgba(28, 110, 255, 0.18),
      0 4px 10px -2px rgba(15, 23, 42, 0.08),
      inset 0 1px 0 rgba(255, 255, 255, 0.9);
    backdrop-filter: blur(12px) saturate(170%);
    -webkit-backdrop-filter: blur(12px) saturate(170%);
    pointer-events: none;
    animation: tourPopIn 220ms cubic-bezier(0.22, 1, 0.36, 1) both, tourFloat 3.4s ease-in-out 260ms infinite;
  }
  .tour-pop-hd { display: flex; align-items: center; gap: 6px; margin-bottom: 4px; font-size: 11px; line-height: 1.4; }
  .tour-step-badge {
    display: inline-flex; align-items: center; justify-content: center;
    background: #1C6EFF; color: #FFFFFF; font-weight: 600;
    padding: 0 6px; border-radius: 9px; font-variant-numeric: tabular-nums;
    box-shadow: 0 2px 5px rgba(28, 110, 255, 0.28);
  }
  .tour-way-badge {
    display: inline-flex; align-items: center;
    background: rgba(255, 255, 255, 0.85); color: #1458CC;
    border: 1px solid rgba(28, 110, 255, 0.24);
    padding: 0 6px; border-radius: 4px; font-weight: 600;
  }
  .tour-pop-txt { font-size: 12px; line-height: 1.5; color: #1E293B; margin: 0; }
  .tour-pop-arrow {
    position: absolute; width: 9px; height: 9px;
    background: #EDF5FF; transform: rotate(45deg);
  }
  .tour-pop[data-pos="bottom"] .tour-pop-arrow { top: -5px; border-left: 1px solid rgba(28, 110, 255, 0.42); border-top: 1px solid rgba(28, 110, 255, 0.42); }
  .tour-pop[data-pos="top"] .tour-pop-arrow { bottom: -5px; border-right: 1px solid rgba(28, 110, 255, 0.42); border-bottom: 1px solid rgba(28, 110, 255, 0.42); }
  .tour-pop[data-pos="right"] .tour-pop-arrow { left: -5px; border-left: 1px solid rgba(28, 110, 255, 0.42); border-bottom: 1px solid rgba(28, 110, 255, 0.42); }
  .tour-pop[data-pos="left"] .tour-pop-arrow { right: -5px; border-right: 1px solid rgba(28, 110, 255, 0.42); border-top: 1px solid rgba(28, 110, 255, 0.42); }

  /* 方案对比表默认折叠卡 */
  details.compare-fold {
    background: var(--bg-surface); border-radius: var(--radius-md);
    border: 1px solid var(--border-soft); box-shadow: var(--shadow-card);
    margin: 14px 0 18px; overflow: hidden;
  }
  details.compare-fold > summary {
    cursor: pointer; list-style: none; padding: 11px 16px;
    display: flex; align-items: center; justify-content: space-between; gap: 12px;
    font-size: 14px; font-weight: 600; color: var(--text-primary);
    background: var(--bg-subtle); user-select: none;
  }
  details.compare-fold > summary::-webkit-details-marker { display: none; }
  details.compare-fold > summary .cf-hint { font-size: 12px; font-weight: 400; color: var(--text-muted); margin-left: 8px; }
  details.compare-fold > summary .cf-arrow { font-size: 12px; color: var(--brand); font-weight: 500; flex: 0 0 auto; }
  details.compare-fold[open] > summary { border-bottom: 1px solid var(--border-soft); }
  details.compare-fold[open] > summary .cf-arrow::before { content: "收起 ▴"; }
  details.compare-fold:not([open]) > summary .cf-arrow::before { content: "展开对比 ▾"; }
  details.compare-fold .cf-body { padding: 12px 16px; }
  details.compare-fold table.clean { margin: 0; box-shadow: none; }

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

  /* 真实任务剧本简介卡（单卡整合步骤列表与上下步导航，自然换行展示完整旅程，点击任意行可跳转） */
  .script-card {
    background: var(--bg-surface); border-radius: var(--radius-md);
    padding: 12px 16px 10px; margin: 0 0 14px;
    box-shadow: var(--shadow-card); border: 1px solid var(--border-soft);
  }
  .script-hd {
    display: flex; align-items: center; justify-content: space-between; gap: 12px;
    padding-bottom: 8px; margin-bottom: 6px; border-bottom: 1px solid var(--border-soft);
  }
  .script-title { font-size: 13px; font-weight: 600; color: var(--text-primary); }
  .script-meta { display: inline-flex; align-items: center; gap: 8px; flex: 0 0 auto; }
  .script-progress {
    font-size: 12px; font-weight: 600; color: var(--brand-deep);
    background: var(--brand-soft); padding: 2px 9px; border-radius: 12px;
    font-variant-numeric: tabular-nums;
  }
  .script-nav-btns { display: inline-flex; gap: 6px; }
  .script-nav-btns button {
    border: 1px solid var(--border-hairline); background: var(--bg-surface); color: var(--text-secondary);
    border-radius: 4px; padding: 2px 9px; font-size: 12px; cursor: pointer; transition: all .15s;
  }
  .script-nav-btns button:hover { border-color: var(--brand); color: var(--brand); }
  .step-bar {
    display: flex; flex-direction: column; gap: 3px; margin: 0; padding: 0;
    background: transparent; box-shadow: none;
  }
  .step-pill {
    display: flex; align-items: flex-start; gap: 10px; width: 100%;
    border: 1px solid transparent; border-left: 3px solid transparent;
    background: transparent; border-radius: 6px; padding: 6px 10px;
    text-align: left; cursor: pointer; transition: background .15s, border-color .15s;
  }
  .step-pill:hover { background: #F5F8FF; }
  .step-pill.on { background: #F0F6FF; border-left-color: var(--brand); }
  .step-pill .step-num {
    flex: 0 0 auto; width: 18px; height: 18px; margin-top: 2px; border-radius: 50%;
    display: inline-flex; align-items: center; justify-content: center;
    font-size: 11px; font-weight: 600; background: #EDF1F7; color: #5C6573;
    font-variant-numeric: tabular-nums;
  }
  .step-pill.on .step-num { background: var(--brand); color: #FFFFFF; }
  .step-pill.done .step-num { background: var(--ok-soft); color: #088060; }
  .step-pill .step-body { flex: 1; min-width: 0; font-size: 12.5px; line-height: 1.6; color: var(--text-secondary); }
  .step-pill.on .step-body { color: var(--text-primary); }
  .step-pill .step-name { display: inline; font-size: 12.5px; font-weight: 600; color: var(--text-primary); margin-right: 4px; }
  .step-pill.on .step-name { color: var(--brand-deep); }
  .step-pill .step-intent { display: inline; font-size: 12.5px; color: inherit; }
  .step-pill .step-pages { display: none; }
  .scene-close {
    margin-top: 12px; padding: 10px 14px; border-radius: 6px;
    background: var(--ok-soft); color: #015945; font-size: 12px; border-left: 3px solid var(--ok);
  }

  /* 产品画布（去框线高保真舞台，overflow: visible 保证悬浮指引不被裁切） */
  .proto-stage {
    background: var(--bg-surface); border-radius: var(--radius-lg);
    box-shadow: var(--shadow-float); overflow: visible; min-height: 520px; position: relative;
  }
  @keyframes stagePageFade {
    from { opacity: 0; transform: translateY(4px); }
    to { opacity: 1; transform: translateY(0); }
  }
  .page { display: none; }
  .page.active { display: block; animation: stagePageFade 180ms cubic-bezier(0.22, 1, 0.36, 1); }
  .page-hd {
    display: flex; align-items: center; gap: 8px; padding: 12px 20px;
    background: var(--bg-subtle); border-bottom: 1px solid var(--border-soft); flex-wrap: wrap;
    border-radius: var(--radius-lg) var(--radius-lg) 0 0;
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

  /* Part1/Part2 同源高保真富信息原语（与 spec-shell.js 保持同名同构，消除跨阶段推倒重译） */
  .wf-table--wrap th { white-space: nowrap; }
  .wf-table--wrap td { height: auto; min-height: 40px; padding: 8px 12px; white-space: normal; line-height: 1.5; word-break: break-word; }
  .wf-expand-panel { background: var(--bg-subtle); border-radius: 6px; padding: 14px 16px; display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 20px; align-items: start; white-space: normal; }
  .wf-expand-col { min-width: 0; display: flex; flex-direction: column; gap: 6px; white-space: normal; word-break: break-word; line-height: 1.6; color: var(--text-primary); }
  .wf-expand-title { font-size: 12px; font-weight: 600; color: var(--text-primary); display: flex; align-items: center; justify-content: space-between; gap: 8px; padding-bottom: 4px; border-bottom: 1px solid var(--border-hairline); }
  .wf-sub-surface { background: var(--bg-subtle); border-radius: 6px; padding: 12px 16px; display: flex; flex-direction: column; gap: 8px; }
  .wf-code-strip { background: #F3F6FA; border-radius: 4px; padding: 8px 12px; display: flex; align-items: center; justify-content: space-between; gap: 12px; font-family: ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace; font-size: 12px; color: var(--text-secondary); flex-wrap: wrap; }
  .wf-timeline { display: flex; flex-direction: column; gap: 8px; padding: 4px 0; }
  .wf-timeline-item { display: flex; align-items: baseline; gap: 12px; line-height: 1.6; font-size: 12px; color: var(--text-primary); }
  .wf-timeline-time { flex-shrink: 0; width: 64px; color: var(--text-muted); font-variant-numeric: tabular-nums; font-family: ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace; }
  .wf-timeline-label { flex-shrink: 0; font-weight: 600; color: var(--text-primary); }
  .wf-timeline-body { flex: 1; min-width: 0; color: var(--text-secondary); word-break: break-word; }
  .wf-kv { display: flex; flex-wrap: wrap; gap: 8px 28px; align-items: baseline; padding: 6px 0; font-size: 12px; line-height: 1.6; }
  .wf-kv-item { display: inline-flex; align-items: baseline; gap: 8px; min-width: 0; }
  .wf-kv-label { color: var(--text-muted); flex-shrink: 0; }
  .wf-kv-val { color: var(--text-primary); font-weight: 500; }
  .wf-callout { background: var(--bg-subtle); border-radius: 6px; padding: 12px 16px; display: flex; flex-direction: column; gap: 10px; font-size: 12px; line-height: 1.6; color: var(--text-secondary); }

  /* 文末折叠交接区 */
  details.handoff { margin-top: 32px; background: var(--bg-surface); border-radius: var(--radius-md); padding: 12px 18px; box-shadow: var(--shadow-card); }
  details.handoff summary { cursor: pointer; font-weight: 600; color: var(--text-secondary); font-size: 12px; }
`;

const PROTOTYPE_JS = `
(function () {
  // 1. 设计标注层 Toggle（默认关闭）与剧本操作指引 Toggle（默认开启）
  var annotBtn = document.querySelector('[data-annot-toggle]');
  if (annotBtn) {
    annotBtn.addEventListener('click', function () {
      document.body.classList.toggle('show-annot');
      annotBtn.setAttribute('aria-pressed', document.body.classList.contains('show-annot') ? 'true' : 'false');
    });
  }
  var tourBtn = document.querySelector('[data-tour-toggle]');
  if (tourBtn) {
    tourBtn.addEventListener('click', function () {
      document.body.classList.toggle('show-tour');
      var on = document.body.classList.contains('show-tour');
      tourBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
      if (on) renderActiveTour();
    });
  }

  // 1.5 标注态悬浮说明气泡（仅开启「显示设计标注」时显示 IX-xx 交互意图）
  var ixTipEl = document.createElement('div');
  ixTipEl.className = 'proto-ix-tooltip';
  document.body.appendChild(ixTipEl);
  document.addEventListener('mouseover', function (ev) {
    if (!document.body.classList.contains('show-annot')) { ixTipEl.style.display = 'none'; return; }
    var hit = ev.target && ev.target.closest ? ev.target.closest('[data-ix-tip], [data-ix]') : null;
    if (!hit) { ixTipEl.style.display = 'none'; return; }
    var ixId = hit.getAttribute('data-ix') || '';
    var tip = hit.getAttribute('data-ix-tip') || '';
    if (!tip && !ixId) { ixTipEl.style.display = 'none'; return; }
    ixTipEl.innerHTML = (ixId ? '<b>' + ixId + '</b>' : '') + tip;
    ixTipEl.style.display = 'block';
  });
  document.addEventListener('mousemove', function (ev) {
    if (ixTipEl.style.display !== 'block') return;
    ixTipEl.style.left = Math.min(ev.clientX + 14, window.innerWidth - 336) + 'px';
    ixTipEl.style.top = Math.min(ev.clientY + 14, window.innerHeight - 64) + 'px';
  });
  document.addEventListener('mouseout', function (ev) {
    if (ev.target && ev.target.closest && ev.target.closest('[data-ix-tip], [data-ix]')) {
      ixTipEl.style.display = 'none';
    }
  });

  // 1.8 冰蓝毛玻璃悬浮指向性操作指引渲染引擎（支持多途径 方式1/方式2、精准箭头落点与碰撞避让）
  function renderTourForScene(scene) {
    if (!scene) return;
    var stage = scene.querySelector('.proto-stage');
    if (!stage) return;
    var layer = stage.querySelector('.tour-layer');
    if (!layer) {
      layer = document.createElement('div');
      layer.className = 'tour-layer';
      layer.setAttribute('aria-hidden', 'true');
      stage.insertBefore(layer, stage.firstChild);
    }
    layer.innerHTML = '';
    if (!document.body.classList.contains('show-tour')) return;
    var activePage = stage.querySelector('.page.active');
    if (!activePage) return;
    var pills = scene.querySelectorAll('.step-pill[data-step]');
    var stepIdx = Number(scene.getAttribute('data-active-step') || 0);
    var stepLabel = (stepIdx + 1) + ' / ' + Math.max(1, pills.length);
    var targets = Array.prototype.slice.call(activePage.querySelectorAll('[data-tour-text]'));
    if (!targets.length) return;

    var stageRect = stage.getBoundingClientRect();
    var placedRects = [];
    var gap = 12;

    targets.forEach(function (el, idx) {
      var r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) return;
      var way = el.getAttribute('data-tour-way') || '';
      var txt = el.getAttribute('data-tour-text') || '';
      var pref = (el.getAttribute('data-tour-pos') || 'bottom').toLowerCase();

      var pop = document.createElement('div');
      pop.className = 'tour-pop';
      pop.style.animationDelay = (idx * 70) + 'ms';
      pop.setAttribute('data-pos', pref);
      pop.innerHTML =
        '<div class="tour-pop-hd">' +
          '<span class="tour-step-badge">' + stepLabel + '</span>' +
          (way ? '<span class="tour-way-badge">' + way + '</span>' : '') +
        '</div>' +
        '<p class="tour-pop-txt">' + txt + '</p>' +
        '<span class="tour-pop-arrow"></span>';
      layer.appendChild(pop);

      var pw = pop.offsetWidth;
      var ph = pop.offsetHeight;
      var arrow = pop.querySelector('.tour-pop-arrow');
      var tx = r.left - stageRect.left;
      var ty = r.top - stageRect.top;
      var tw = r.width;
      var th = r.height;
      var cx = tx + tw / 2;
      var cy = ty + th / 2;
      var pos = pref;

      if (pos === 'top' && ty - ph - gap < 6) pos = 'bottom';
      if (pos === 'left' && tx - pw - gap < 10) pos = 'bottom';
      if (pos === 'right' && tx + tw + pw + gap > stageRect.width - 10) pos = 'bottom';
      pop.setAttribute('data-pos', pos);

      var left = 12, top = 12;
      if (pos === 'bottom') {
        left = Math.max(12, Math.min(cx - pw / 2, stageRect.width - pw - 12));
        top = ty + th + gap;
      } else if (pos === 'top') {
        left = Math.max(12, Math.min(cx - pw / 2, stageRect.width - pw - 12));
        top = ty - ph - gap;
      } else if (pos === 'right') {
        left = tx + tw + gap;
        top = Math.max(12, cy - ph / 2);
      } else if (pos === 'left') {
        left = Math.max(12, tx - pw - gap);
        top = Math.max(12, cy - ph / 2);
      }

      for (var k = 0; k < placedRects.length; k++) {
        var pr = placedRects[k];
        var overlapX = left < pr.right + 8 && left + pw > pr.left - 8;
        var overlapY = top < pr.bottom + 8 && top + ph > pr.top - 8;
        if (overlapX && overlapY) top = pr.bottom + 12;
      }

      pop.style.left = Math.round(left) + 'px';
      pop.style.top = Math.round(top) + 'px';

      if (pos === 'bottom' || pos === 'top') {
        var ax = Math.max(16, Math.min(cx - left - 5, pw - 22));
        arrow.style.left = Math.round(ax) + 'px';
      } else {
        var ay = Math.max(14, Math.min(cy - top - 5, ph - 20));
        arrow.style.top = Math.round(ay) + 'px';
      }
      placedRects.push({ left: left, top: top, right: left + pw, bottom: top + ph });
    });
  }

  function renderActiveTour() {
    requestAnimationFrame(function () {
      var activePanel = document.querySelector('.panel.on');
      var activeScene = activePanel ? activePanel.querySelector('.scene.on') : null;
      if (activeScene) renderTourForScene(activeScene);
    });
  }
  window.addEventListener('resize', renderActiveTour);

  // 2. 跨方案切换（切方案自动滚回原型起点并刷新悬浮指引）
  var planTabs = document.querySelectorAll('.tab[data-tab]');
  var anchor = document.querySelector('.proto-toolbar');
  planTabs.forEach(function (t) {
    t.addEventListener('click', function () {
      var id = t.getAttribute('data-tab');
      planTabs.forEach(function (x) { x.classList.toggle('on', x === t); });
      document.querySelectorAll('.panel').forEach(function (p) { p.classList.toggle('on', p.id === id); });
      if (anchor) anchor.scrollIntoView({ behavior: 'smooth', block: 'start' });
      renderActiveTour();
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
        renderActiveTour();
      });
    });

    // 4. 步骤剧本驱动（更新剧本卡序号态 + 平滑切页 + 刷新悬浮操作指引）
    panel.querySelectorAll('.scene').forEach(function (scene) {
      var pills = Array.prototype.slice.call(scene.querySelectorAll('.step-pill[data-step]'));
      var pages = Array.prototype.slice.call(scene.querySelectorAll('.page[data-step]'));
      var progOut = scene.querySelector('[data-script-progress]');
      var actOut = scene.querySelector('.step-act-live');
      function activateStep(idx) {
        if (idx < 0 || idx >= pills.length) return;
        var pill = pills[idx];
        var sid = pill.getAttribute('data-step');
        pills.forEach(function (x, i) {
          x.classList.toggle('on', i === idx);
          x.classList.toggle('done', i < idx);
          var numEl = x.querySelector('.step-num');
          if (numEl) numEl.textContent = i < idx ? '✓' : String(i + 1);
        });
        var targetPage = pill.getAttribute('data-target-page') || '';
        pages.forEach(function (pg) {
          var match = pg.getAttribute('data-step') === sid || (targetPage && pg.getAttribute('data-page') === targetPage && pg.getAttribute('data-step') === sid);
          pg.classList.toggle('active', match);
        });
        if (progOut) progOut.textContent = (idx + 1) + ' / ' + pills.length;
        if (actOut) actOut.textContent = pill.getAttribute('data-act-text') || '';
        scene.setAttribute('data-active-step', String(idx));
        requestAnimationFrame(function () { renderTourForScene(scene); });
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
  window.addEventListener('load', renderActiveTour);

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
  const compareRaw = (opts && opts.compareHtml) || '<!-- 两套方案对比表 -->';
  const compareHtml = /<details\b[^>]*class="[^"]*compare-fold/i.test(compareRaw)
    ? compareRaw
    : `<details class="compare-fold">
    <summary><span>方案一和方案二的设计对比<span class="cf-hint">整体说明 / who·what·how·wow / 代价与设计思考点</span></span><span class="cf-arrow"></span></summary>
    <div class="cf-body">${compareRaw}</div>
  </details>`;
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
<body data-mode="prototype" class="show-tour">
<div class="wrap">
  <div class="doc-head">
    <h1>概念高保真原型 · ${title}</h1>
  </div>
  <p class="doc-sub">概念方案原型（核心主战场页整屏准高保真，按页面悬浮指向指引或直接点击画布控件体验真实旅程；右上角可随时关闭「显示剧本操作指引」查看纯净界面，或开启「显示设计标注」查看设计思考与交互意图）。</p>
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
      <button type="button" class="tour-toggle" data-tour-toggle data-act="toggle-tour" aria-pressed="true">
        <span class="switch"></span><span>显示剧本操作指引</span>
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
      ['prototype mode', /<body data-mode="prototype" class="show-tour">/.test(html)],
      ['annot toggle', /data-annot-toggle/.test(html)],
      ['tour toggle default on', /data-tour-toggle/.test(html) && /显示剧本操作指引/.test(html)],
      ['compare fold default collapsed', /<details class="compare-fold">/.test(html)],
      ['script card css', /\.script-card/.test(html)],
      ['floating glass tour pop', /\.tour-pop/.test(html) && /tourFloat/.test(html)],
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
    console.log('✅ prototype-shell selftest passed (compare-fold + script-card + floating glass tour + data-go-step + viz states + state-preview-bar)');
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
