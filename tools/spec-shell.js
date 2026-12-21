#!/usr/bin/env node
/**
 * 织雨 · Part2 设计说明书唯一 1440px 规范级骨架生成器 (Design Spec Canonical Shell)
 *
 * 设计目标（Batch F · F1 + 2026-12-21 Part2 精简标准化升级）：
 *   1. 彻底替代已删除的旧 1040px/11px 样板 HTML，杜绝外部 Agent 手抄旧壳或自写 300 行 CSS；
 *   2. 锁定 1440px 全屏画布基准（收紧外围留白，让 .wf-shell 净宽达 ~1352px），内置 5.0 最新 12px/14px 规范级高保真原语；
 *   3. 精简单视图交付：去掉 Part1 Tab 冗余内容（Part1 产物独立归档并在 .meta 外链溯源），第 6 节「设计经验匹配与承接方案」整块默认折叠（details.sec-fold），首屏直达第 7 节高保真设计方案；
 *   4. 视觉层级克制清晰：折叠栏标题采用中性灰（#6F7785，去抢眼蓝），页面名称（h5#page-*）放大至 16px 加粗突出主体；内置等高 .wf-row/.wf-col、💡/🧭/🛡️ 固定三行批注、六节自包含编码契约与 #spec-contract 槽位；
 *   5. 与 5.0-设计说明书标准模板.md 保持单一 CSS 真源。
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
    .doc > h1 { font-size: 22px; line-height: 30px; font-weight: 700; margin: 0 0 16px; color: #1E293B; }
    .doc > h2 { font-size: 16px; line-height: 24px; font-weight: 600; margin: 32px 0 14px; padding-bottom: 8px; border-bottom: 1px solid var(--border); color: #1E293B; }
    .doc > h3 { font-size: 17px; line-height: 25px; font-weight: 700; margin: 24px 0 12px; color: #1E293B; }
    .doc > h4 { font-size: 13px; font-weight: 600; margin: 16px 0 6px; color: var(--text-sub); }
    h4.domain { font-size: 14px; line-height: 22px; font-weight: 700; margin: 28px 0 8px; padding-left: 9px; border-left: 3px solid #1C6EFF; color: #454C59; }
    .doc > h5 { font-size: 14px; line-height: 22px; font-weight: 600; margin: 16px 0 8px; padding-left: 8px; border-left: 2px solid #D3D7DE; color: #2F3540; }
    .doc > h5[id^="page-"] { font-size: 16px; line-height: 24px; font-weight: 700; margin: 18px 0 10px; padding-left: 10px; border-left: 3px solid #64748B; color: #1E293B; }

    .meta { color: var(--text-sub); font-size: 12px; margin-bottom: 20px; line-height: 2; background: #F8FAFC; padding: 12px 16px; border-radius: 4px; border: 1px solid var(--border); }
    .meta b { color: var(--text); }
    .status { display: inline-block; padding: 2px 8px; border-radius: 2px; background: var(--warn-b); color: var(--warn-t); border: 1px solid var(--warn-bd); font-size: 11px; font-weight: 500; }

    /* 说明书文章区表格样式（严格隔离排除 .wf-shell/.viz-embed 画布，杜绝全局裸 td 38px 穿透污染 UI 组件与 Catalog 标准件） */
    table:not(.wf-table):not(.wf-shell table):not(.wf-drawer-overlay table):not(.wf-modal-overlay table):not(.viz-embed table) { width: 100%; border-collapse: collapse; margin: 12px 0; font-size: 12px; }
    table:not(.wf-table):not(.wf-shell table):not(.wf-drawer-overlay table):not(.wf-modal-overlay table):not(.viz-embed table) th { background: #EDF1F7; color: #454C59; font-weight: 500; text-align: left; height: 32px; padding: 0 12px; border-bottom: 1px solid var(--border); white-space: nowrap; }
    table:not(.wf-table):not(.wf-shell table):not(.wf-drawer-overlay table):not(.wf-modal-overlay table):not(.viz-embed table) td { height: 38px; padding: 6px 12px; border-bottom: 1px solid var(--border); vertical-align: top; }
    .num { font-variant-numeric: tabular-nums; }
    table:not(.wf-table):not(.wf-shell table):not(.wf-drawer-overlay table):not(.wf-modal-overlay table):not(.viz-embed table) td.num,
    table:not(.wf-table):not(.wf-shell table):not(.wf-drawer-overlay table):not(.wf-modal-overlay table):not(.viz-embed table) th.num { text-align: right; font-variant-numeric: tabular-nums; }

    /* 标签双轨制：标杆复用实线绿 vs 业务独立推导虚线灰 */
    .tag { display: inline-block; padding: 1px 8px; border-radius: 2px; font-size: 11px; background: var(--blue-l); color: var(--blue); border: 1px solid var(--blue-border); }
    .tag-exp { display: inline-block; padding: 1px 8px; border-radius: 2px; font-size: 11px; background: var(--green-b); color: var(--green-t); border: 1px solid var(--green-bd); font-weight: 600; }
    .deriv { display: inline-block; padding: 1px 8px; border-radius: 2px; font-size: 11px; background: #F1F5F9; color: #454C59; border: 1px dashed #94A3B8; }
    .flag { display: inline-block; padding: 1px 6px; border-radius: 2px; font-size: 11px; background: var(--danger-b); color: var(--danger-t); border: 1px solid var(--danger-bd); }

    .mermaid { background: #F8FAFC; border: 1px solid var(--border); border-radius: 4px; padding: 16px; margin: 14px 0; text-align: center; overflow-x: auto; }
    .doc > ul { margin: 8px 0; padding-left: 20px; }
    .doc > ul > li { margin: 4px 0; }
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
    .wf-table td.wrap { white-space: normal; line-height: 1.5; padding-top: 8px; padding-bottom: 8px; }
    /* 辅助/说明/窄栏小表变体：默认允许说明列自然换行，杜绝窄栏静默溢出与横向滚动条 */
    .wf-table--wrap th { white-space: nowrap; }
    .wf-table--wrap td { height: auto; min-height: 40px; padding: 8px 12px; white-space: normal; line-height: 1.5; word-break: break-word; }
    .wf-table--wrap td.nowrap { white-space: nowrap; }
    .wf-ellipsis { max-width: 260px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .wf-table td.num, .wf-table th.num { text-align: right; font-variant-numeric: tabular-nums; }

    /* ========== Part1/Part2 同源高保真富信息原语（V-03/V-05 合法放行，杜绝“删样式撞车”与“万物皆表格”） ========== */
    /* 1. 行内展开多栏承载槽（自带 grid 间距与换行护栏，杜绝两列长文本撞车串行） */
    .wf-expand-panel { background: #F7F9FC; border-radius: 4px; padding: 14px 16px; display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 20px; align-items: start; white-space: normal; }
    .wf-expand-col { min-width: 0; display: flex; flex-direction: column; gap: 6px; white-space: normal; word-break: break-word; line-height: 1.6; color: #2F3540; }
    .wf-expand-title { font-size: 12px; font-weight: 600; color: #2F3540; display: flex; align-items: center; justify-content: space-between; gap: 8px; padding-bottom: 4px; border-bottom: 1px solid #E1E5EB; }
    /* 2. 卡内无框微底色功能槽 & 脱敏代码条（无硬边框，不触发 V-03 套娃；色值 100% 落在企业资产白名单） */
    .wf-sub-surface { background: #F7F9FC; border-radius: 6px; padding: 12px 16px; display: flex; flex-direction: column; gap: 8px; }
    .wf-code-strip { background: #F1F5F9; border-radius: 4px; padding: 8px 12px; display: flex; align-items: center; justify-content: space-between; gap: 12px; font-family: ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace; font-size: 12px; color: #454C59; flex-wrap: wrap; }
    /* 3. 结构化时间轴 / 会话流（天然左对齐，V-05 语义放行，严禁降级成普通表格） */
    .wf-timeline { display: flex; flex-direction: column; gap: 8px; padding: 4px 0; }
    .wf-timeline-item { display: flex; align-items: baseline; gap: 12px; line-height: 1.6; font-size: 12px; color: #2F3540; }
    .wf-timeline-time { flex-shrink: 0; width: 64px; color: #6F7785; font-variant-numeric: tabular-nums; font-family: ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace; }
    .wf-timeline-label { flex-shrink: 0; font-weight: 600; color: #2F3540; }
    .wf-timeline-body { flex: 1; min-width: 0; color: #454C59; word-break: break-word; }
    /* 4. 键值信息行 / 风险权限说明条（V-05 语义放行） */
    .wf-kv { display: flex; flex-wrap: wrap; gap: 8px 28px; align-items: baseline; padding: 6px 0; font-size: 12px; line-height: 1.6; }
    .wf-kv-item { display: inline-flex; align-items: baseline; gap: 8px; min-width: 0; }
    .wf-kv-label { color: #6F7785; flex-shrink: 0; }
    .wf-kv-val { color: #2F3540; font-weight: 500; }
    .wf-callout { background: #F7F9FC; border-radius: 6px; padding: 12px 16px; display: flex; flex-direction: column; gap: 10px; font-size: 12px; line-height: 1.6; color: #454C59; }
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

    /* 面向 AI 还原的逐页交互 Case 详述清单 + 局部细节效果图微切片（主图零标记，交接清单全穷举） */
    .wf-ix-cases { display: flex; flex-direction: column; gap: 14px; margin: 14px 0 18px; }
    .wf-ix-page { background: #FFFFFF; border: 1px solid #E1E5EB; border-radius: 6px; padding: 14px 18px; }
    .wf-ix-page-hd { font-size: 14px; font-weight: 600; color: #1E293B; padding-bottom: 8px; margin-bottom: 12px; border-bottom: 1px solid #EEF1F6; }
    .wf-ix-obj { margin-bottom: 14px; padding-bottom: 14px; border-bottom: 1px dashed #E5E8EF; }
    .wf-ix-obj:last-child { margin-bottom: 0; padding-bottom: 0; border-bottom: none; }
    .wf-ix-obj-hd { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 13px; color: #2F3540; margin-bottom: 8px; }
    .wf-ix-num { display: inline-flex; align-items: center; justify-content: center; width: 20px; height: 20px; border-radius: 50%; background: var(--blue); color: #FFFFFF; font-size: 11px; font-weight: 600; flex-shrink: 0; }
    .wf-ix-meta { font-size: 12px; color: #6F7785; }
    .wf-ix-case-list { margin: 0 0 8px; padding-left: 28px; display: flex; flex-direction: column; gap: 6px; font-size: 12px; line-height: 1.65; color: #2F3540; }
    .wf-ix-spec { display: block; margin-top: 3px; font-size: 11.5px; line-height: 1.55; color: #454C59; background: #F7F9FC; border-radius: 4px; padding: 4px 8px; }
    .wf-ix-tbd { display: inline-block; margin-top: 3px; font-size: 11.5px; color: #A35F40; background: #FFFAE8; border: 1px solid #FFE396; border-radius: 3px; padding: 2px 8px; }
    .wf-case-slice { margin: 8px 0 0 28px; background: #F7F9FC; border: 1px solid #E5E8EF; border-radius: 6px; overflow: hidden; }
    .wf-case-slice-hd { padding: 6px 12px; font-size: 11.5px; font-weight: 600; color: #454C59; background: #EEF2F7; border-bottom: 1px solid #E5E8EF; }
    .wf-case-slice-body { padding: 12px 14px; display: flex; flex-wrap: wrap; gap: 12px; align-items: flex-start; font-size: 12px; line-height: 1.5; color: #2F3540; }

    /* 标准表单原语（design-form §5.4 蓝竖条标题 + 左右结构 + 32px 输入框） */
    .wf-form-title { height: 32px; display: flex; align-items: center; gap: 4px; font-size: 14px; line-height: 22px; font-weight: 600; color: #2F3540; margin: 16px 0 8px; }
    .wf-form-title::before { content: ""; display: inline-block; width: 2px; height: 12px; background: var(--blue); flex-shrink: 0; }
    .wf-form-item { display: flex; align-items: flex-start; margin-bottom: 12px; gap: 16px; }
    .wf-form-label { width: 110px; flex-shrink: 0; color: #454C59; font-size: 12px; line-height: 20px; padding-top: 4px; text-align: left; }
    .wf-form-label .req { color: #D9363E; margin-right: 4px; }
    .wf-form-control { flex: 1; min-width: 0; }
    .wf-input { display: inline-flex; align-items: center; justify-content: space-between; gap: 8px; width: 100%; max-width: 360px; height: 32px; border: 1px solid #D3D7DE; border-radius: 2px; padding: 0 12px; font-size: 12px; line-height: 20px; color: #2F3540; background: #FFFFFF; white-space: nowrap; flex-shrink: 0; }

    /* ========== 折叠区（第 6 节经验匹配 / 每页映射与可视化附录：默认收起，中性灰标题，打印展开） ========== */
    details.sec-fold { border: 1px solid #E1E5EB; border-radius: 6px; background: #FFFFFF; margin: 10px 0 14px; }
    details.sec-fold.sec-fold-top { margin: 0 0 18px; }
    details.sec-fold > summary { cursor: pointer; padding: 8px 14px; font-size: 12px; font-weight: 500;
      color: #6F7785; background: #F7F9FC; border-radius: 6px; list-style: none; transition: color 150ms ease; }
    details.sec-fold > summary:hover { color: #2F3540; }
    details.sec-fold > summary::-webkit-details-marker { display: none; }
    details.sec-fold > summary::before { content: "▸ "; color: #94A3B8; }
    details.sec-fold[open] > summary::before { content: "▾ "; color: #6F7785; }
    details.sec-fold[open] > summary { border-bottom: 1px solid #E1E5EB; border-radius: 6px 6px 0 0; color: #454C59; }
    details.sec-fold > .sec-fold-body { padding: 10px 14px 6px; }
    details.sec-fold > .sec-fold-body > h4 { font-size: 13px; font-weight: 600; margin: 12px 0 6px; color: #2F3540; }
    details.sec-fold > .sec-fold-body > h4:first-child { margin-top: 2px; }
    details.sec-fold table { margin: 0 0 8px; }
    details.sec-fold .viz-decl { margin: 0; }
    @media print {
      details.sec-fold:not([open]) > .sec-fold-body { display: block !important; }
      details.sec-fold:not([open]) > summary::before { content: "▾ "; }
    }

    /* ========== 映射清单折叠：默认只显示前 3 行，其余点击展开 ========== */
    tr.rows-extra { display: none; }
    tr.rows-toggle-row > td { padding: 4px 12px; }
    .rows-toggle { background: none; border: 0; padding: 0; color: #1C6EFF; font-size: 12px; font-family: inherit; cursor: pointer; }
    .rows-toggle:hover { text-decoration: underline; }`;

const SPEC_JS = `  // 线框内可交互页内 Tab 切换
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

  // 打印自动展开折叠区
  (function () {
    var opened = [];
    window.addEventListener('beforeprint', function () {
      opened = [];
      document.querySelectorAll('details.sec-fold').forEach(function (d) {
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
  const productLine = o.productLine || '通用现代最佳实践（无产线覆盖）';
  const sketchHref = o.sketchHref || `./草图-${title}.html`;
  const ledgerHref = o.ledgerHref || `./04-装配台账-${title}.md`;
  const reqFile = o.reqFile || '需求文档.md';
  const vizStyles = o.vizStyles || '';

  const part2Body = o.part2Body || `    <details class="sec-fold sec-fold-top" data-purpose="experience-match">
      <summary>📋 6. 设计经验匹配与承接方案（点开查看：方案来源 / 目标产线 Profile / 业务场景经验匹配与资产承接）</summary>
      <div class="sec-fold-body">
        <h4>6.1 需求类型分析与方案来源</h4>
        <p class="note">🛑 方案来源：用户选定 方案一 · [路线名]</p>
        <p class="note">🧭 <b>目标产线 Profile</b>：${esc(productLine)}。</p>

        <h4>6.2 业务场景 → 经验匹配与承接突破点</h4>
        <table>
          <thead><tr><th>场景</th><th>承接突破点</th><th>必查决策域</th><th>复用精准经验与资产 ID</th><th>动态契约与补充</th><th>落点页面</th></tr></thead>
          <tbody><tr><td>场景 1（S1）：[场景名]</td><td>B1</td><td>D-09 / D-11 / D-12</td><td><span class="tag-exp">D11-EP07</span></td><td><span class="deriv">业务独立推导</span></td><td>Page-01</td></tr></tbody>
        </table>
      </div>
    </details>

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
      <b>产线归属</b>：${esc(productLine)}<br/>
      <b>需求定性</b>：[主角工作类型]（主）｜[具体需求类别]<br/>
      <b>需求输入</b>：<a href="${esc(reqFile)}">${esc(path.basename(reqFile))}</a> ｜ <b>概念草图</b>：<a href="${esc(sketchHref)}">${esc(path.basename(sketchHref))}</a> ｜ <b>装配台账</b>：<a href="${esc(ledgerHref)}">${esc(path.basename(ledgerHref))}</a>
    </div>

${part2Body}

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
      ['no part1 tab', !/class="doc-tabs"/.test(html) && !/id="pane-part1"/.test(html)],
      ['sec6 folded', /<details class="sec-fold sec-fold-top" data-purpose="experience-match">/.test(html) && !/<details[^>]*data-purpose="experience-match"[^>]*\bopen\b/.test(html)],
      ['gray fold summary', /details\.sec-fold\s*>\s*summary\s*\{[^}]*color:\s*#6F7785/i.test(html)],
      ['prominent page h5', /\.doc\s*>\s*h5\[id\^="page-"\]\s*\{[^}]*font-size:\s*16px/i.test(html)],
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
    console.log('✅ spec-shell selftest passed (1440px streamlined Part2 shell + folded sec6 + gray sec-fold + 16px page h5)');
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
