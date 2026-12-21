#!/usr/bin/env node
/**
 * 织雨 · Part2 设计说明书唯一 1440px 规范级骨架生成器 (Design Spec Canonical Shell)
 *
 * 设计目标（Batch F · F1）：
 *   1. 彻底替代已删除的旧 1040px/11px 样板 HTML，杜绝外部 Agent 手抄旧壳或自写 300 行 CSS；
 *   2. 锁定 1440px 全屏画布基准（收紧外围留白，让 .wf-shell 净宽达 ~1352px），内置 5.0 最新 12px/14px 规范级高保真原语；
 *   3. 内置等高 .wf-row/.wf-col、Part1/Part2 双 Tab（默认选中 Part2）、sec-fold 默认收起附录、
 *      sketch-fold 轻量化外链存档、💡/🧭/🛡️ 固定三行批注、六节自包含编码契约与 #spec-contract 槽位；
 *   4. 与 5.0-设计说明书标准模板.md 保持单一 CSS 真源。
 *
 * 用法：
 *   node tools/spec-shell.js --scaffold <out.html> [方案名称]
 *   node tools/spec-shell.js --css
 *   node tools/spec-shell.js --selftest
 */
'use strict';

const fs = require('fs');
const path = require('path');

const SPEC_CSS = `    :root {
      --bg: #F7F9FC; --card: #FFFFFF; --border: #E1E5EB;
      --text: #2F3540; --text-sub: #454C59; --text-mute: #6F7785;
      --blue: #1C6EFF; --blue-d: #1458CC; --blue-l: #E8F4FF; --blue-border: #BAE6FD;
      --warn-t: #A35F40; --warn-b: #FFFAE8; --warn-bd: #FFE396;
      --green-t: #12A679; --green-b: #F5FFFA; --green-bd: #9BF2CC;
      --danger-t: #CF171D; --danger-b: #FFF7F5; --danger-bd: #FFACA3;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0; background: var(--bg); color: var(--text);
      font-family: "Inter", "PingFang SC", "Helvetica Neue", Arial, sans-serif;
      font-size: 13px; line-height: 1.7;
    }
    .wrap { max-width: 1440px; margin: 0 auto; padding: 16px 12px; }
    .doc { background: var(--card); border: 1px solid var(--border); border-radius: 6px; padding: 20px 24px; box-shadow: 0 1px 3px rgba(15,23,42,0.04); }
    .doc > h1, .tab-pane > h1 { font-size: 22px; line-height: 30px; font-weight: 700; margin: 0 0 16px; color: #1E293B; }
    .doc > h2, .tab-pane > h2 { font-size: 16px; line-height: 24px; font-weight: 600; margin: 36px 0 14px; padding-bottom: 8px; border-bottom: 1px solid var(--border); color: #1E293B; }
    .doc > h3, .tab-pane > h3 { font-size: 14px; font-weight: 600; margin: 24px 0 10px; color: #2F3540; }
    .doc > h4, .tab-pane > h4 { font-size: 13px; font-weight: 600; margin: 16px 0 6px; color: var(--text-sub); }
    h4.domain { font-size: 14px; font-weight: 700; margin: 26px 0 4px; padding-left: 9px; border-left: 3px solid #1C6EFF; color: #2F3540; }
    .tab-pane > h5 { font-size: 13px; font-weight: 600; margin: 14px 0 8px; padding-left: 8px; border-left: 2px solid #D3D7DE; color: #2F3540; }

    .meta { color: var(--text-sub); font-size: 12px; margin-bottom: 20px; line-height: 2; background: #F8FAFC; padding: 12px 16px; border-radius: 4px; border: 1px solid var(--border); }
    .meta b { color: var(--text); }
    .status { display: inline-block; padding: 2px 8px; border-radius: 2px; background: var(--warn-b); color: var(--warn-t); border: 1px solid var(--warn-bd); font-size: 11px; font-weight: 500; }

    /* 说明书文章区表格样式（严格隔离排除 .wf-shell/.viz-embed 画布，杜绝全局裸 td 38px 穿透污染 UI 组件与 Catalog 标准件） */
    table:not(.wf-table):not(.wf-shell table):not(.wf-drawer-overlay table):not(.wf-modal-overlay table):not(.viz-embed table) { width: 100%; border-collapse: collapse; margin: 12px 0; font-size: 12px; }
    table:not(.wf-table):not(.wf-shell table):not(.wf-drawer-overlay table):not(.wf-modal-overlay table):not(.viz-embed table) th { background: #EDF1F7; color: #454C59; font-weight: 500; text-align: left; height: 32px; padding: 0 12px; border-bottom: 1px solid var(--border); white-space: nowrap; }
    table:not(.wf-table):not(.wf-shell table):not(.wf-drawer-overlay table):not(.wf-modal-overlay table):not(.viz-embed table) td { height: 38px; padding: 6px 12px; border-bottom: 1px solid var(--border); vertical-align: top; }
    .num { text-align: right; font-variant-numeric: tabular-nums; }

    /* 标签双轨制：标杆复用实线绿 vs 业务独立推导虚线灰 */
    .tag { display: inline-block; padding: 1px 8px; border-radius: 2px; font-size: 11px; background: var(--blue-l); color: var(--blue); border: 1px solid var(--blue-border); }
    .tag-exp { display: inline-block; padding: 1px 8px; border-radius: 2px; font-size: 11px; background: var(--green-b); color: var(--green-t); border: 1px solid var(--green-bd); font-weight: 600; }
    .deriv { display: inline-block; padding: 1px 8px; border-radius: 2px; font-size: 11px; background: #F1F5F9; color: #454C59; border: 1px dashed #94A3B8; }
    .flag { display: inline-block; padding: 1px 6px; border-radius: 2px; font-size: 11px; background: var(--danger-b); color: var(--danger-t); border: 1px solid var(--danger-bd); }

    .mermaid { background: #F8FAFC; border: 1px solid var(--border); border-radius: 4px; padding: 16px; margin: 14px 0; text-align: center; overflow-x: auto; }
    .doc > ul, .tab-pane > ul { margin: 8px 0; padding-left: 20px; }
    .doc > ul > li, .tab-pane > ul > li { margin: 4px 0; }
    .note { background: #F8FAFC; border-left: 3px solid var(--blue); padding: 8px 14px; margin: 10px 0; font-size: 12px; color: #454C59; }

    /* ========== 规范级高保真 UI 原语 (Spec-Grade High-Fi UI Primitives · 对齐 03-design-assets/) ========== */
    .wf-container { background: #F7F9FC; border: 1px solid #E1E5EB; border-radius: 4px; padding: 12px; margin: 14px 0; }
    .wf-label { display: inline-block; font-size: 12px; font-weight: 600; color: #454C59; margin-bottom: 8px; }
    .wf-shell { background: #FFFFFF; border: 1px solid #E1E5EB; border-radius: 2px; box-shadow: 0 1px 4px rgba(31,35,43,.16); overflow: hidden; font-size: 12px; line-height: 20px; color: #2F3540; }
    .wf-header { background: #FFFFFF; border-bottom: 1px solid #E1E5EB; padding: 12px 16px; display: flex; justify-content: space-between; align-items: center; font-size: 14px; line-height: 22px; font-weight: 600; color: #2F3540; }
    .wf-body { padding: 16px; background: #F7F9FC; }
    .wf-row { display: flex; gap: 12px; margin-bottom: 12px; align-items: stretch; }
    .wf-col { flex: 1; min-width: 0; display: flex; flex-direction: column; }
    .wf-col > .wf-card, .wf-col > .wf-panel { flex: 1; height: 100%; }
    .wf-col > .viz-embed, .wf-col > [data-viz], .wf-col > .viz-embed > .card, .wf-col > .viz-embed > .card > .state-normal { flex: 1; height: 100%; display: flex; flex-direction: column; }
    .wf-card { background: #FFFFFF; border: 1px solid #E1E5EB; border-radius: 2px; padding: 12px 16px; font-size: 12px; line-height: 20px; }

    /* 两段式工具栏（V-06：桌面视口下锁死单行 nowrap 不掉行，右侧自适应弹性收缩） */
    .wf-toolbar { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 12px; flex-wrap: nowrap; }
    .wf-toolbar-left { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
    .wf-toolbar-right { display: flex; align-items: center; justify-content: flex-end; gap: 8px; flex-wrap: nowrap; flex: 1; min-width: 0; }
    @media (max-width: 960px) { .wf-toolbar, .wf-toolbar-right { flex-wrap: wrap; } }

    /* 标准控件（comp-button / comp-select / comp-date-picker / comp-pro-search / comp-basic-search） */
    .wf-btn { display: inline-flex; align-items: center; justify-content: center; height: 32px; padding: 0 16px; border-radius: 2px; font-size: 12px; line-height: 20px; font-weight: 400; background: #FFFFFF; color: #2F3540; border: 1px solid #D3D7DE; white-space: nowrap; flex-shrink: 0; }
    .wf-btn-primary { display: inline-flex; align-items: center; justify-content: center; height: 32px; padding: 0 16px; border-radius: 2px; font-size: 12px; line-height: 20px; font-weight: 400; background: var(--blue); color: #FFFFFF; border: 1px solid var(--blue); white-space: nowrap; flex-shrink: 0; }
    .wf-btn-disabled { display: inline-flex; align-items: center; justify-content: center; height: 32px; padding: 0 16px; border-radius: 2px; font-size: 12px; line-height: 20px; font-weight: 400; background: #EDF1F7; color: #BEC3CC; border: 1px solid #E1E5EB; white-space: nowrap; flex-shrink: 0; }
    .wf-btn-icon { display: inline-flex; align-items: center; justify-content: center; width: 32px; height: 32px; padding: 0; border-radius: 2px; font-size: 14px; line-height: 22px; background: #FFFFFF; color: #454C59; border: 1px solid #D3D7DE; flex-shrink: 0; }
    .wf-select { display: inline-flex; align-items: center; justify-content: space-between; gap: 8px; height: 32px; padding: 0 12px; border-radius: 2px; font-size: 12px; line-height: 20px; background: #FFFFFF; color: #2F3540; border: 1px solid #D3D7DE; min-width: 108px; white-space: nowrap; flex-shrink: 0; }
    .wf-select .ph-txt { color: #A1A7B3; }
    .wf-datefilter { display: inline-flex; align-items: stretch; height: 32px; width: 428px; max-width: 100%; flex: 0 1 428px; min-width: 280px; border: 1px solid #D3D7DE; border-radius: 2px; background: #FFFFFF; font-size: 12px; line-height: 20px; overflow: hidden; }
    .wf-datefilter-quick { width: 88px; flex-shrink: 0; background: #F7F9FC; border-right: 1px solid #E1E5EB; display: flex; align-items: center; justify-content: space-between; padding: 0 8px; color: #2F3540; white-space: nowrap; }
    .wf-datefilter-range { flex: 1; min-width: 0; display: flex; align-items: center; justify-content: space-between; padding: 0 8px 0 12px; color: #2F3540; font-variant-numeric: tabular-nums; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .wf-prosearch { display: inline-flex; align-items: center; height: 32px; min-width: 220px; max-width: 560px; flex: 1 1 280px; border: 1px solid #D3D7DE; border-radius: 2px; background: #FFFFFF; font-size: 12px; line-height: 20px; overflow: hidden; }
    .wf-prosearch-body { flex: 1; min-width: 0; display: flex; align-items: center; gap: 4px; padding: 0 8px; overflow: hidden; }
    .wf-prosearch-tag { display: inline-flex; align-items: center; gap: 4px; height: 22px; padding: 0 8px; background: #EDF1F7; color: #2F3540; border-radius: 2px; font-size: 12px; line-height: 20px; white-space: nowrap; }
    .wf-prosearch-btn { width: 32px; height: 32px; flex-shrink: 0; background: var(--blue); color: #FFFFFF; display: inline-flex; align-items: center; justify-content: center; font-size: 12px; line-height: 20px; }
    .wf-basic-search { display: inline-flex; align-items: center; height: 32px; width: 200px; flex: 0 1 200px; min-width: 140px; border: 1px solid #D3D7DE; border-radius: 2px; background: #FFFFFF; font-size: 12px; line-height: 20px; padding-left: 12px; color: #454C59; justify-content: space-between; white-space: nowrap; }
    .wf-basic-search-ic { width: 32px; height: 30px; flex-shrink: 0; display: inline-flex; align-items: center; justify-content: center; color: #454C59; }
    /* 抽屉内嵌工具栏自动收紧控件基准宽，确保 592px 抽屉内容净宽内不折行 */
    .wf-drawer-bd .wf-datefilter { flex-basis: 320px; min-width: 220px; }
    .wf-drawer-bd .wf-prosearch { min-width: 180px; }
    .wf-drawer-bd .wf-basic-search { flex-basis: 160px; min-width: 120px; }

    /* 标准表格与分页（comp-table：表头 32px / 行高 40px / 字号 12px · 含防折护栏） */
    .wf-table-wrap { width: 100%; overflow-x: auto; }
    .wf-table { width: 100%; border-collapse: collapse; font-size: 12px; background: #FFFFFF; border-radius: 0; }
    .wf-table th { background: #EDF1F7; color: #454C59; font-weight: 500; height: 32px; padding: 0 12px; border-bottom: 1px solid #E1E5EB; text-align: left; white-space: nowrap; }
    .wf-table td { height: 40px; padding: 0 12px; border-bottom: 1px solid #E1E5EB; color: #2F3540; vertical-align: middle; white-space: nowrap; }
    .wf-table td.wrap { white-space: normal; }
    .wf-ellipsis { max-width: 260px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .wf-table td.num, .wf-table th.num { text-align: right; font-variant-numeric: tabular-nums; }
    .wf-pagination { display: flex; justify-content: flex-end; align-items: center; gap: 8px; padding: 12px 0 0; font-size: 12px; line-height: 20px; color: #454C59; font-variant-numeric: tabular-nums; }
    .wf-pg-num { display: inline-flex; align-items: center; justify-content: center; min-width: 24px; height: 24px; padding: 0 8px; border: 1px solid #D3D7DE; border-radius: 2px; background: #FFFFFF; color: #2F3540; }
    .wf-pg-num.on { border-color: var(--blue); color: #1458CC; font-weight: 600; background: #E8F4FF; }

    /* 状态标签三元组（comp-tag：12px / 4px 8px / r2 · 禁折行） & 提示条（comp-alert：无边框） */
    .wf-tag-ok { display: inline-block; padding: 4px 8px; border-radius: 2px; font-size: 12px; line-height: 20px; background: #F5FFFA; color: #088060; border: 1px solid #9BF2CC; white-space: nowrap; }
    .wf-tag-warn { display: inline-block; padding: 4px 8px; border-radius: 2px; font-size: 12px; line-height: 20px; background: #FFFAE8; color: #A35F40; border: 1px solid #FFE396; white-space: nowrap; }
    .wf-tag-danger { display: inline-block; padding: 4px 8px; border-radius: 2px; font-size: 12px; line-height: 20px; background: #FFF7F5; color: #CF171D; border: 1px solid #FFACA3; white-space: nowrap; }
    .wf-tag-info { display: inline-block; padding: 4px 8px; border-radius: 2px; font-size: 12px; line-height: 20px; background: #E8F4FF; color: #1458CC; border: 1px solid #BAE6FD; white-space: nowrap; }
    .wf-tag-muted { display: inline-block; padding: 4px 8px; border-radius: 2px; font-size: 12px; line-height: 20px; background: #F1F5F9; color: #454C59; border: 1px solid #E1E5EB; white-space: nowrap; }
    .wf-alert-info { display: flex; align-items: flex-start; gap: 8px; background: #F7F7F8; color: #454C59; border-radius: 2px; padding: 8px 12px; font-size: 12px; line-height: 20px; margin-bottom: 12px; }
    .wf-alert-warn { display: flex; align-items: flex-start; gap: 8px; background: #FFFAF2; color: #A35F40; border-radius: 2px; padding: 8px 12px; font-size: 12px; line-height: 20px; margin-bottom: 12px; }

    /* 可交互页内 Tab（浏览器内支持点击切换，打印自动全展开） */
    .wf-tabs { display: flex; align-items: center; gap: 24px; border-bottom: 1px solid #E1E5EB; margin-bottom: 12px; padding: 0 4px; }
    .wf-tabs button, .wf-tabs span { appearance: none; border: 0; border-bottom: 2px solid transparent; margin-bottom: -1px; background: transparent; padding: 8px 0; font-family: inherit; font-size: 14px; line-height: 22px; font-weight: 400; color: #6F7785; cursor: pointer; }
    .wf-tabs .on { color: var(--blue); border-bottom-color: var(--blue); font-weight: 600; }
    .wf-pane { display: none; }
    .wf-pane.on { display: block; }
    .wf-pane-label { font-size: 12px; line-height: 20px; font-weight: 600; color: #6F7785; margin: 8px 0 8px; }
    @media print { .wf-pane { display: block !important; margin-bottom: 16px; } }

    /* 标准抽屉与模态弹窗（comp-drawer / comp-modal：48px 无底线头 + 56px 按钮栏） */
    .wf-drawer-overlay { display: flex; background: rgba(31, 35, 43, 0.2); border-radius: 2px; min-height: 320px; position: relative; font-size: 12px; line-height: 20px; color: #2F3540; }
    .wf-drawer-body { width: 720px; max-width: 100%; background: #FFFFFF; margin-left: auto; box-shadow: -4px 0 16px rgba(15,23,42,0.12); display: flex; flex-direction: column; }
    .wf-drawer-hd { height: 48px; padding: 0 24px; display: flex; align-items: center; justify-content: space-between; font-size: 16px; line-height: 24px; font-weight: 600; color: #2F3540; }
    .wf-drawer-bd { flex: 1; padding: 0 24px 16px; font-size: 12px; line-height: 20px; color: #2F3540; }
    .wf-drawer-ft { height: 56px; padding: 0 24px; border-top: 1px solid #E1E5EB; display: flex; align-items: center; justify-content: flex-start; gap: 8px; }
    .wf-drawer-ft .wf-btn, .wf-drawer-ft .wf-btn-primary { font-size: 14px; line-height: 22px; }
    .wf-modal-overlay { display: flex; justify-content: center; align-items: center; background: rgba(31, 35, 43, 0.25); border-radius: 2px; min-height: 240px; padding: 24px; font-size: 12px; line-height: 20px; color: #2F3540; }
    .wf-modal-body { width: 480px; max-width: 100%; background: #FFFFFF; border-radius: 4px; box-shadow: 0 4px 16px rgba(15,23,42,0.14); overflow: hidden; }
    .wf-modal-hd { height: 48px; padding: 0 16px; display: flex; align-items: center; justify-content: space-between; font-size: 16px; line-height: 24px; font-weight: 600; color: #2F3540; }
    .wf-modal-bd { padding: 0 32px; font-size: 12px; line-height: 20px; color: #2F3540; }
    .wf-modal-ft { height: 56px; padding: 0 32px; display: flex; align-items: center; justify-content: flex-end; gap: 8px; }
    .wf-modal-ft .wf-btn, .wf-modal-ft .wf-btn-primary { font-size: 14px; line-height: 22px; }
    .wf-annotation { font-size: 12px; color: #2F3540; background: #E8F4FF; padding: 12px 16px; border-radius: 2px; border-left: 3px solid var(--blue); margin-top: 12px; line-height: 20px; }

    /* 交互视觉态标本条（State Specimen Strip：并排直观定标默认 / 悬浮链路 / 选中链路 / 选中节点 / 降噪态，消灭文字歧义） */
    .wf-state-specimen { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 10px; margin: 10px 0 14px; }
    .wf-specimen-card { background: #FFFFFF; border: 1px solid #E1E5EB; border-radius: 4px; padding: 10px 12px; display: flex; flex-direction: column; gap: 6px; }
    .wf-specimen-hd { display: flex; align-items: center; justify-content: space-between; gap: 6px; font-size: 12px; font-weight: 600; color: #2F3540; }
    .wf-specimen-code { font-size: 11px; color: #1458CC; background: #E8F4FF; padding: 1px 6px; border-radius: 2px; font-weight: 500; }
    .wf-specimen-stage { background: #F7F9FC; border-radius: 3px; padding: 8px; min-height: 52px; display: flex; align-items: center; justify-content: center; }
    .wf-specimen-diff { font-size: 11px; line-height: 1.5; color: #6F7785; }

    /* 标准表单原语（design-form §5.4 蓝竖条标题 + 左右结构 + 32px 输入框） */
    .wf-form-title { height: 32px; display: flex; align-items: center; gap: 4px; font-size: 14px; line-height: 22px; font-weight: 600; color: #2F3540; margin: 16px 0 8px; }
    .wf-form-title::before { content: ""; display: inline-block; width: 2px; height: 12px; background: var(--blue); flex-shrink: 0; }
    .wf-form-item { display: flex; align-items: flex-start; margin-bottom: 12px; gap: 16px; }
    .wf-form-label { width: 110px; flex-shrink: 0; color: #454C59; font-size: 12px; line-height: 20px; padding-top: 4px; text-align: left; }
    .wf-form-label .req { color: #D9363E; margin-right: 4px; }
    .wf-form-control { flex: 1; min-width: 0; }
    .wf-input { display: inline-flex; align-items: center; justify-content: space-between; gap: 8px; width: 100%; max-width: 360px; height: 32px; border: 1px solid #D3D7DE; border-radius: 2px; padding: 0 12px; font-size: 12px; line-height: 20px; color: #2F3540; background: #FFFFFF; white-space: nowrap; flex-shrink: 0; }

    /* ========== Part1 / Part2 双 Tab（默认选 Part2） ========== */
    .doc-tabs { position: sticky; top: 0; z-index: 20; display: flex; gap: 2px;
      background: rgba(255,255,255,.97); backdrop-filter: blur(6px);
      border-bottom: 1px solid var(--border); margin: 4px 0 18px; }
    .doc-tabs button { appearance: none; border: 0; border-bottom: 2px solid transparent; margin-bottom: -1px;
      background: transparent; padding: 11px 16px 10px; font-family: inherit;
      font-size: 13px; font-weight: 600; color: var(--text-sub); cursor: pointer;
      display: flex; align-items: center; gap: 8px; }
    .doc-tabs button:hover { color: var(--blue); }
    .doc-tabs button.on { color: var(--blue); border-bottom-color: var(--blue); }
    .doc-tabs .idx { font-size: 11px; font-weight: 700; line-height: 17px; padding: 0 5px; border-radius: 2px;
      background: #EDF1F7; color: #64748B; }
    .doc-tabs button.on .idx { background: var(--blue); color: #FFFFFF; }
    .doc-tabs .hint { font-size: 10.5px; font-weight: 500; color: var(--text-mute); }
    .tab-pane { display: none; }
    .tab-pane.on { display: block; }

    /* ========== Part 标题：由 Tab 承担展示，h2.part 仅作结构与打印锚点 ========== */
    h2.part { display: none; }
    @media print {
      .doc-tabs { display: none; }
      .tab-pane { display: block !important; }
      h2.part { display: block; font-size: 19px; font-weight: 800; letter-spacing: -.3px; color: #2F3540;
        margin: 34px 0 14px; padding: 10px 0 8px; border-top: 2px solid #1C6EFF; border-bottom: 1px solid #E1E5EB; }
    }

    /* ========== 折叠区（草图 / 附录折叠：默认收起，打印展开） ========== */
    details.sketch-fold { border: 1px solid #E1E5EB; border-radius: 6px; background: #FFFFFF; margin: 12px 0; }
    details.sketch-fold > summary { cursor: pointer; padding: 9px 14px; font-size: 12px; font-weight: 600;
      color: #1C6EFF; background: #F7F9FC; border-radius: 6px; list-style: none; }
    details.sketch-fold > summary::-webkit-details-marker { display: none; }
    details.sketch-fold > summary::before { content: "▸ "; }
    details.sketch-fold[open] > summary::before { content: "▾ "; }
    details.sketch-fold[open] > summary { border-bottom: 1px solid #E1E5EB; border-radius: 6px 6px 0 0; }
    details.sketch-fold .sketch-body { padding: 12px 14px; }

    details.sec-fold { border: 1px solid #E1E5EB; border-radius: 6px; background: #FFFFFF; margin: 10px 0 14px; }
    details.sec-fold > summary { cursor: pointer; padding: 8px 14px; font-size: 12px; font-weight: 600;
      color: #1C6EFF; background: #F7F9FC; border-radius: 6px; list-style: none; }
    details.sec-fold > summary::-webkit-details-marker { display: none; }
    details.sec-fold > summary::before { content: "▸ "; }
    details.sec-fold[open] > summary::before { content: "▾ "; }
    details.sec-fold[open] > summary { border-bottom: 1px solid #E1E5EB; border-radius: 6px 6px 0 0; }
    details.sec-fold > .sec-fold-body { padding: 10px 14px 4px; }
    details.sec-fold table { margin: 0 0 6px; }
    details.sec-fold .viz-decl { margin: 0; }
    @media print {
      details.sec-fold:not([open]) > .sec-fold-body { display: block !important; }
      details.sec-fold:not([open]) > summary::before { content: "▾ "; }
    }

    /* ========== 角色卡片 (Role Cards) ========== */
    .role-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 14px; margin: 14px 0 6px; }
    .role-card { background: #FFFFFF; border: 1px solid #E1E5EB; border-radius: 6px; padding: 0; overflow: hidden; display: flex; flex-direction: column; }
    .role-card.primary { border-color: #BAE6FD; box-shadow: 0 1px 4px rgba(28,110,255,0.06); }
    .role-hd { display: flex; gap: 10px; align-items: center; padding: 13px 14px; background: #F7F9FC; border-bottom: 1px solid #EDF1F7; }
    .role-card.primary .role-hd { background: #F0F3FF; }
    .role-avatar { width: 34px; height: 34px; flex-shrink: 0; border-radius: 50%; background: #EDF1F7;
      display: flex; align-items: center; justify-content: center; font-size: 15px; color: #6F7785; }
    .role-card.primary .role-avatar { background: #E8F4FF; color: #1C6EFF; }
    .role-name { font-size: 13px; font-weight: 700; color: #2F3540; line-height: 1.35; }
    .role-post { font-size: 11px; color: #8A92A1; margin-top: 1px; }
    .role-bd { padding: 12px 14px 14px; display: flex; flex-direction: column; gap: 10px; flex: 1; }
    .role-row { font-size: 12px; line-height: 1.65; }
    .role-row .k { display: block; font-size: 10.5px; color: #A1A7B3; letter-spacing: .3px; margin-bottom: 2px; }
    .role-row .v { color: #454C59; }
    .role-jtbd { background: #F8FAFC; border-left: 3px solid #1C6EFF; border-radius: 0 3px 3px 0;
      padding: 8px 11px; font-size: 12px; color: #2F3540; line-height: 1.7; }
    .role-jtbd .q { color: #1C6EFF; font-weight: 700; margin-right: 3px; }
    .role-tags { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 2px; }
    .role-tag { font-size: 10.5px; padding: 1px 8px; border-radius: 9px; background: #F1F5F9; color: #64748B; border: 1px solid #E2E8F0; }

    /* ========== 映射清单折叠：默认只显示前 3 行，其余点击展开 ========== */
    tr.rows-extra { display: none; }
    tr.rows-toggle-row > td { padding: 4px 12px; }
    .rows-toggle { background: none; border: 0; padding: 0; color: #1C6EFF; font-size: 12px; font-family: inherit; cursor: pointer; }
    .rows-toggle:hover { text-decoration: underline; }`;

const SPEC_JS = `  // Part1 / Part2 双 Tab：默认选 Part2；支持 #part1 / #part2 直达
  (function () {
    var tabs = Array.prototype.slice.call(document.querySelectorAll('.doc-tabs button[data-pane]'));
    var panes = Array.prototype.slice.call(document.querySelectorAll('.tab-pane'));
    function activate(id) {
      tabs.forEach(function (t) {
        var on = t.getAttribute('data-pane') === id;
        t.classList.toggle('on', on);
        t.setAttribute('aria-selected', String(on));
      });
      panes.forEach(function (p) { p.classList.toggle('on', p.id === id); });
    }
    tabs.forEach(function (t) {
      t.addEventListener('click', function () {
        var id = t.getAttribute('data-pane');
        activate(id);
        history.replaceState(null, '', '#' + id.replace('pane-', ''));
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });
    var hash = (location.hash || '').replace('#', '');
    activate(hash === 'part1' ? 'pane-part1' : 'pane-part2');
  })();

  // 线框内可交互页内 Tab 切换
  document.querySelectorAll('.wf-tabs').forEach(function (bar) {
    var btns = Array.prototype.slice.call(bar.querySelectorAll('[data-wf-tab]'));
    if (!btns.length) return;
    var scope = bar.parentElement;
    btns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var target = btn.getAttribute('data-wf-tab');
        btns.forEach(function (b) { b.classList.toggle('on', b === btn); });
        scope.querySelectorAll('[data-wf-pane]').forEach(function (p) {
          p.classList.toggle('on', p.getAttribute('data-wf-pane') === target);
        });
      });
    });
  });

  // 映射清单折叠/展开
  document.querySelectorAll('button.rows-toggle').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var tb = btn.closest('tbody');
      var rows = tb.querySelectorAll('tr.rows-extra');
      var expanded = btn.getAttribute('aria-expanded') === 'true';
      rows.forEach(function (r) { r.style.display = expanded ? 'none' : 'table-row'; });
      btn.setAttribute('aria-expanded', String(!expanded));
      btn.textContent = expanded ? ('展开其余 ' + rows.length + ' 行') : ('收起，只看前 3 行');
    });
  });

  // 打印自动展开折叠附录
  (function () {
    var opened = [];
    window.addEventListener('beforeprint', function () {
      opened = [];
      document.querySelectorAll('details.sec-fold, details.sketch-fold').forEach(function (d) {
        if (!d.open) { opened.push(d); d.open = true; }
      });
    });
    window.addEventListener('afterprint', function () {
      opened.forEach(function (d) { d.open = false; });
      opened = [];
    });
  })();`;

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function buildSpecScaffoldHtml(opts) {
  const o = opts || {};
  const title = o.title || '业务方案名称';
  const productLine = o.productLine || 'XDR';
  const sketchHref = o.sketchHref || `./草图-${title}.html`;
  const reqFile = o.reqFile || '需求文档.md';
  const vizStyles = o.vizStyles || '';
  const part1Body = o.part1Body || `    <h3>1. 目标用户与核心任务 (JTBD)</h3>
    <div class="role-grid">
      <div class="role-card primary">
        <div class="role-hd">
          <div class="role-avatar">👤</div>
          <div><div class="role-name">[主角色名称]</div><div class="role-post">[岗位细分]</div></div>
        </div>
        <div class="role-bd">
          <div class="role-row"><span class="k">使用情境</span><span class="v">[使用情境描述]</span></div>
          <div class="role-jtbd"><span class="q">“</span>[JTBD 一句话陈述]”</div>
        </div>
      </div>
    </div>

    <h3>2. 主场景清单与现状痛点</h3>
    <table>
      <thead><tr><th style="width:18%;">场景（编号. 名称）</th><th style="width:14%;">主要角色</th><th style="width:34%;">主场景要办成的事</th><th style="width:34%;">现状卡点</th></tr></thead>
      <tbody><tr><td><b>S1. [场景名称]</b></td><td>[主角色]</td><td>[维护/交付的工作内容]</td><td><ul><li>[痛点 1]</li></ul></td></tr></tbody>
    </table>

    <h3>3. 体验目标</h3>
    <ul><li><b>[S1 目标]</b>：[一句可验收体验目标]</li></ul>

    <h3>4. 体验突破点思考</h3>
    <table>
      <thead><tr><th style="width:10%;">编号</th><th style="width:28%;">现状卡点</th><th style="width:34%;">突破方向</th><th style="width:28%;">设计原则</th></tr></thead>
      <tbody><tr><td><b>B1</b></td><td>[卡点]</td><td>[突破解法]</td><td>[原则]</td></tr></tbody>
    </table>

    <h3>5. 草图发散与页面清单</h3>
    <h4>5.1 页面清单（继承 1.4 选定方案 IA 树）</h4>
    <table>
      <thead><tr><th style="width:8%;">编号</th><th style="width:18%;">所属菜单</th><th style="width:22%;">页面名称</th><th style="width:16%;">承载形态</th><th style="width:36%;">核心职责与承接突破点</th></tr></thead>
      <tbody><tr><td>P1</td><td>[菜单名]</td><td>[页面名]</td><td>独立页面</td><td>[核心职责（B1）]</td></tr></tbody>
    </table>

    <h4>5.2 概念原型草图存档</h4>
    <details class="sketch-fold" data-purpose="archive">
      <summary>📦 存档：1.4 概念原型交互草图（实现以第 7 节线框为准）</summary>
      <div class="sketch-body">
        <p class="note">本区为草图存档，含占位灰块与宽松尺寸，<b>不得复制其样式、不得作为实现依据</b>；实现只读第 7 节线框与编码契约。完整交互草图外链：<a href="${esc(sketchHref)}">${esc(path.basename(sketchHref))}</a></p>
      </div>
    </details>`;

  const part2Body = o.part2Body || `    <h3>6. 设计经验匹配与承接方案</h3>
    <h4>6.1 需求类型分析</h4>
    <p class="note">🛑 方案来源：用户选定 方案一 · [路线名]</p>

    <h4>6.2 业务场景 → 经验匹配与承接突破点</h4>
    <table>
      <thead><tr><th>场景</th><th>承接突破点</th><th>必查决策域</th><th>复用标杆经验</th><th>自行设计补充</th><th>落点页面</th></tr></thead>
      <tbody><tr><td>S1</td><td>B1</td><td>D-09 / D-11 / D-12</td><td><span class="tag-exp">D11-EP07</span></td><td><span class="deriv">业务独立推导</span></td><td>Page-01</td></tr></tbody>
    </table>

    <h3>7. 最终解决方案与分页面详细设计</h3>
    <p class="note">示例数据声明：以下页面均使用跨页自洽的仿真示例数据（快照时间 2026-12-08 09:40），仅用于呈现真实排布与容量边界，不构成客户事实。</p>

    <h4 class="domain">7.1 [菜单名]</h4>
    <h5 id="page-01">Page-01：[页面名]（独立页面 · [管辖对象]）</h5>
    <ul>
      <li><b>页面定位与核心任务</b>：[一句话定位]。</li>
      <li><b>选用页面模板</b>：<code>page-table-overview</code></li>
      <li><b>本页可视化件</b>：<code>VIZ2-KPI-STRIP#E</code></li>
    </ul>

    <div class="wf-container">
      <div class="wf-label">📐 Page-01 规范级高保真 UI 详细设计</div>
      <div class="wf-shell">
        <div class="wf-header"><span>[页面标题]</span><span style="font-size:12px;font-weight:400;color:#6F7785;">快照 2026-12-08 09:40</span></div>
        <div class="wf-body">
          <!-- 在此处通过 node tools/viz-ref.js "<KEY#VARIANT>" --embed --data spec.json 装配在册可视化件与标准 .wf-* 控件 -->
        </div>
      </div>
      <div class="wf-annotation">
        💡 <b>为什么这样布局</b>：[大白话解释版式与层级]。<br/>
        🧭 <b>这页能做什么</b>：进入：一级导航「[菜单名]」 ｜ 去向：点击行末「查看详情」 → Page-02。<br/>
        🛡️ <b>哪些做不了、拦下后怎么提示</b>：[异常态、空态与防错提示]。
      </div>
    </div>

    <details class="sec-fold" data-purpose="appendix">
      <summary>🧾 Page-01 设计经验与组件选型映射清单（点开查看：组件 / 规范引用 / Token 硬指标 / 决策域经验）</summary>
      <div class="sec-fold-body">
        <table>
          <thead><tr><th>界面区域 / 业务能力项</th><th>组件 (idux / 蒸馏名)</th><th>规范引用</th><th>关键尺寸与 Token 硬指标</th><th>设计经验</th><th>来源</th></tr></thead>
          <tbody><tr><td>顶部概览区</td><td><code>VIZ2-KPI-STRIP#E</code></td><td>01-catalog/01-metrics/kpi-strip.md</td><td>6px 圆角轻投影卡片、24px 等宽数字</td><td><span class="tag-exp">D11-EP07</span></td><td>资产复用</td></tr></tbody>
        </table>
      </div>
    </details>

    <details class="sec-fold" data-purpose="appendix">
      <summary>🧩 Page-01 可视化件声明（点开查看：件型键 / 变体型号 / 风格规范 / 退化规则）</summary>
      <div class="sec-fold-body">
        <!-- 使用 node tools/viz-decl.js "<KEY#VARIANT>" 生成标准声明表格 -->
      </div>
    </details>

    <h4 class="domain">7.2 页面体验与异常保护规则</h4>
    <ul>
      <li>🛑 <b>加载态与空状态</b>：列表加载使用 <code>IxSkeleton</code>，空数据保留工具栏并展示 <code>IxEmpty</code>。</li>
      <li>🎨 <b>按钮用色铁律</b>：仅品牌蓝主按钮（<code>#1C6EFF</code>）与描边普通按钮，严禁红色实心按钮。</li>
    </ul>

    <h5>7.2.1 ① 交互逻辑与状态机（逐页逐控件交互行为表 · 承接 Part1 ix-ledger）</h5>
    <table class="interaction-contract">
      <thead><tr><th>编号</th><th>页面 / 子 Tab</th><th>触发元素</th><th>交互动作</th><th>视觉态规格（标准预设 / CSS 差分）</th><th>系统响应与联动目标</th><th>状态 / 数据变化</th><th>异常与边界态反馈</th></tr></thead>
      <tbody><tr><td><code>IX-01</code></td><td><code>Page-01</code></td><td>筛选与搜索</td><td>点击搜索</td><td><code>preset: ui-standard</code>（按钮 hover/loading 150ms）</td><td>刷新数据列表与分页总数</td><td><code>filterState</code> 更新</td><td>0 条结果展示 <code>IxEmpty</code> 与重置按钮</td></tr></tbody>
    </table>

    <h5>7.2.2 ② 数据口径与演示数据集</h5>
    <ul><li><b>数字真源与加和校验</b>：[写清总计与各分项加和关系及跨页一致实体]。</li></ul>

    <h5>7.2.3 ③ 组件、Token 与全局样式（含动效微契约）</h5>
    <ul>
      <li><b>规范真源</b>：色彩/字阶/间距/圆角对齐 <code>03-design-assets/tokens-cheatsheet.md</code>；严禁红色实心按钮。</li>
      <li><b>动效微契约（对齐 <code>design-motion.md</code>）</b>：抽屉滑入 <code>280ms --motion-ease-out</code>；弹窗缩放淡入 <code>220ms</code>；Tab 面板切换 <code>220ms</code>；Toast 顶部滑入 <code>220ms</code>；Hover/联动高亮 <code>150ms</code>；内置 <code>prefers-reduced-motion</code> 降级。</li>
    </ul>

    <h5>7.2.4 ④ 固定文案与状态词表</h5>
    <ul><li><b>空态 / 降级 / 置灰提示</b>：[逐字写清业务边界文案与禁用 Tooltip]。</li></ul>

    <h5>7.2.5 ⑤ 验收清单</h5>
    <ul><li>[列出 4~6 条端到端可点击自测步骤]。</li></ul>

    <h5>7.2.6 ⑥ 实现边界</h5>
    <ul><li>[列出本期不做清单、只读约束与禁令]。</li></ul>`;

  const contractJson = o.contractJson || JSON.stringify({
    tableHeaders: ['对象名称', '状态', '影响数', '操作'],
    fixedCopy: ['暂无匹配记录'],
    vizKeys: ['VIZ2-KPI-STRIP#E'],
    seedStates: ['正常'],
    interactions: [
      {
        id: 'IX-01',
        page: 'Page-01',
        trigger: '筛选与搜索按钮',
        event: 'click',
        preset: 'ui-standard',
        visualDiff: 'btn hover/active 150ms; 表格刷新态反馈',
        mustVerifyInDemo: true
      }
    ]
  }, null, 2);

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>织雨体验设计方案说明书：${esc(title)}</title>
  <style data-spec-shell="5.0-canonical">
${SPEC_CSS}
  </style>
${vizStyles}
</head>
<body>
<div class="wrap">
  <div class="doc">
    <h1>🎨 织雨体验设计方案说明书：${esc(title)}</h1>
    <div class="meta">
      <b>方案制定者</b>：设计师织雨 (Virtual Designer Zhiyu)<br/>
      <b>产线</b>：${esc(productLine)}<br/>
      <b>需求定性</b>：[主角工作类型]（主）｜[具体需求类别]<br/>
      <b>需求输入</b>：<a href="${esc(reqFile)}">${esc(path.basename(reqFile))}</a>
    </div>

    <div class="doc-tabs" role="tablist">
      <button type="button" role="tab" aria-controls="pane-part1" data-pane="pane-part1">
        <span class="idx">Part1</span>需求分析与思考<span class="hint">草图阶段已确认</span>
      </button>
      <button type="button" role="tab" aria-controls="pane-part2" data-pane="pane-part2" class="on" aria-selected="true">
        <span class="idx">Part2</span>需求解决方案全景
      </button>
    </div>

    <section class="tab-pane" id="pane-part1" role="tabpanel">
    <h2 class="part">Part1　需求分析与思考</h2>
${part1Body}
    </section>

    <section class="tab-pane on" id="pane-part2" role="tabpanel">
    <h2 class="part">Part2　需求解决方案全景</h2>
${part2Body}
    </section>

    <script type="application/json" id="spec-contract">
${contractJson}
    </script>
  </div>
</div>
<script>
${SPEC_JS}
</script>
</body>
</html>
`;
}

if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.includes('--selftest')) {
    const html = buildSpecScaffoldHtml({ title: '自测方案', productLine: 'XDR' });
    const checks = [
      ['1440px wrap', /\.wrap\s*\{\s*max-width:\s*1440px/.test(html)],
      ['canonical attr', /data-spec-shell="5\.0-canonical"/.test(html)],
      ['default part2', /id="pane-part2"[^>]*class="tab-pane on"|class="tab-pane on"[^>]*id="pane-part2"/.test(html)],
      ['sec-fold', /<details class="sec-fold"/.test(html)],
      ['3-line annotation', html.includes('💡') && html.includes('🧭') && html.includes('🛡️')],
      ['no 1040px', !/max-width:\s*1040px/.test(html)],
      ['equal height col', /\.wf-col\s*\{[^}]*display:\s*flex;\s*flex-direction:\s*column/.test(html)],
      ['state specimen css', /\.wf-state-specimen/.test(html)],
      ['contract interactions', /"interactions"\s*:\s*\[/.test(html)],
    ];
    const bad = checks.filter(([, ok]) => !ok);
    if (bad.length) {
      console.error('❌ spec-shell selftest failed:', bad.map((x) => x[0]).join(', '));
      process.exit(1);
    }
    console.log('✅ spec-shell selftest passed (1440px canonical shell + 5.0 primitives + sec-fold + 3-line annotation)');
    process.exit(0);
  }
  if (args.includes('--css')) {
    process.stdout.write(SPEC_CSS + '\n');
    process.exit(0);
  }
  const scIdx = args.indexOf('--scaffold');
  if (scIdx >= 0) {
    const outPath = args[scIdx + 1];
    if (!outPath) {
      console.error('用法: node tools/spec-shell.js --scaffold <out.html> [方案名称] [--product-line=XDR]');
      process.exit(2);
    }
    const titleArg = args.slice(scIdx + 2).find((a) => !a.startsWith('--')) || path.basename(outPath, '.html').replace(/^design-spec-/, '');
    const plArg = (args.find((a) => a.startsWith('--product-line=')) || '').split('=')[1] || 'XDR';
    fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
    fs.writeFileSync(outPath, buildSpecScaffoldHtml({ title: titleArg, productLine: plArg }), 'utf8');
    console.log(`✅ 已生成 5.0 唯一标准 1440px 设计说明书骨架: ${outPath}`);
    process.exit(0);
  }
  console.log('用法:\n  node tools/spec-shell.js --scaffold <out.html> [方案名称]\n  node tools/spec-shell.js --css\n  node tools/spec-shell.js --selftest');
}

module.exports = { SPEC_CSS, SPEC_JS, buildSpecScaffoldHtml };
