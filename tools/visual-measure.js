#!/usr/bin/env node
"use strict";

/**
 * visual-measure.js —— V 组真浏览器几何量测引擎（Batch C 升级：视觉墨水包络 + 原型全切面遍历 + 版式倒装检测）
 *
 * 前置：Chrome 以 --remote-debugging-port=9222 启动（可用环境变量 CDP_PORT 覆盖），
 *       未开端口时自动拉起安全无头 Chrome（headless_shell / --use-mock-keychain）。
 *
 * ★ 核心能力（Batch C 升级）：
 *   1. 选择器升级：纳管 .card-flat / [data-viz] / [data-hero] / .hero / .viz-card / .wf-kpi-item，
 *      排除 prototype-shell 的顶层方案切换外壳 .panel[data-plan]（消除“1 块假实测”）；
 *   2. 视觉墨水包络（Visual Ink BBox）：穿透 100% 块级标题/空壳 wrapper 与 100% 空画布 SVG，
 *      采集真实文本 Range 矩形、非透明背景/边框视觉原子与 SVG 非背景图元包络，精准揪出居中窄图与单值空洞 KPI 大白卡；
 *   3. 交互原型多态全遍历：检测到 body[data-mode="prototype"] 时，自动切换激活方案一/二（.panel）、
 *      场景（.scene）、步骤页（.step-pill / .page）与页内子视图（.tabx / .pane），杜绝“只修首屏应付门禁”；
 *   4. 版式倒装几何采样：记录同面板内全宽拆解图表与全局 KPI 条的上下顺序，支撑拦截“通栏大图压在 KPI 上方”。
 *
 * 用法：measure | --close
 */

const fs = require("fs");
const path = require("path");
const { SANDBOX_GUIDANCE, isPortAlive, launchHeadless, connectCdp } = require("./lib/headless-chrome");

const PORT = process.env.CDP_PORT || "9222";
const BASE = `http://127.0.0.1:${PORT}`;
const MARK = "prism-visual-audit-session";
const SESSION_PAGE = path.join(__dirname, "fixtures", "visual", ".audit-session.html");

let autoSession = null;

// 覆盖真实内容块与 KPI 卡片（纳管 .wf-panel 等改名变体防绕过）；在 MEASURE_JS 内部显式排除顶层切换壳 .panel[data-plan] 与纯包裹层
const BLOCK_SEL = ".blk, .sec, .panel:not([data-plan]), .card, .wf-card, .wf-panel, .panel-card, .card-flat, [data-hero], [data-viz], .hero, .viz-card, .wf-kpi-item, [data-measure-block]";
const CARD_SEL = ".card, .wf-card, .wf-panel, .panel-card, .kpi-card";

const MEASURE_JS = (blockSel, cardSel) => `(() => {
  const rect = (el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; };
  const visible = (el) => {
    if (!el || el.nodeType !== 1) return false;
    const s = getComputedStyle(el);
    if (s.display === 'none' || s.visibility === 'hidden' || parseFloat(s.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const inHandoff = (el) => !!(el.closest && el.closest('.handoff, details.handoff, details.sketch-fold, [data-purpose="archive"], details.sec-fold'));
  const isState = (el) => !!(el.closest && el.closest('.empty, .state, .blank, .nodata, [data-empty]'))
    || (el.hasAttribute && ['empty', 'loading', 'partial', 'denied', 'expired', 'unknown'].includes((el.getAttribute('data-state') || '').toLowerCase()));
  const inCatalogVizEl = (el) => !!(el.closest && el.closest('.viz-embed, [data-viz^="VIZ2-"], [data-viz^="VIZ-"], [data-viz^="CHART-"]'));
  const isProtoDoc = document.body && document.body.getAttribute('data-mode') === 'prototype';
  const isSpecDoc = !!(document.querySelector('.doc') && document.querySelector('.wf-shell, .wf-drawer-overlay, .wf-modal-overlay'));
  const inSpecCanvas = (el) => !isSpecDoc || !!(el.closest && el.closest('.wf-shell, .wf-drawer-overlay, .wf-modal-overlay'));
  // 概念原型模式下，画布度量只关注 .proto-stage 内的真实业务界面（排除顶部说明文档壳：模块定位 .card-flat、方案对比表等）
  const inProtoStage = (el) => !isProtoDoc || !!(el.closest && el.closest('.proto-stage'));

  const out = {
    blocks: [], cards: [], vizs: [], tables: [], filterBar: [], layoutInversions: [], rowHeightMismatches: [],
    horizontalOverflows: [], stretchedVizCards: [],
    protoSlices: 0,
    svgAudit: { emptyVizs: [], svgOverlaps: [], svgLowContrast: [], svgScaleIssues: [] },
    viewport: { w: innerWidth, h: innerHeight }
  };

  const contentEl = isSpecDoc
    ? (Array.from(document.querySelectorAll('.wf-shell .wf-body, .wf-shell')).find(visible) || document.body)
    : (isProtoDoc
      ? (Array.from(document.querySelectorAll('.proto-stage .frame, .proto-stage')).find(visible) || document.body)
      : (document.querySelector('main, [data-content], .content') || document.body));
  out.content = { w: Math.max(1, contentEl.clientWidth || document.body.clientWidth || innerWidth), tag: contentEl.tagName.toLowerCase() };

  const vpW = window.innerWidth;
  const M = vpW >= 1720 ? 48 : 24;
  out.page = { viewport: vpW, M, isSpecDoc, roots: [], sections: [], shells: [] };
  if (isSpecDoc) {
    Array.from(document.querySelectorAll('.wf-shell')).filter((el) => !inHandoff(el) && visible(el)).forEach((sh, idx) => {
      const body = sh.querySelector('.wf-body') || sh;
      if (!visible(body)) return;
      const br = rect(body);
      const bs = getComputedStyle(body);
      const baseLeft = br.x + (parseFloat(bs.paddingLeft) || 0);
      const secSel = '[data-page-section], .wf-toolbar, .filter-bar, .filters, [data-hero], [data-viz], .wf-table-wrap, table.wf-table, .wf-pagination, .pagination';
      const secs = Array.from(body.querySelectorAll(secSel)).filter((s) => visible(s) && !inCatalogVizEl(s));
      const outer = secs.filter((s) => !secs.some((o) => o !== s && o.contains(s)));
      out.page.shells.push({
        label: 'Page-' + String(idx + 1).padStart(2, '0') + '(.wf-shell)',
        left: baseLeft,
        sections: outer.map((s) => {
          const sr = rect(s);
          return {
            label: String(s.getAttribute('data-page-section') || s.className || s.tagName.toLowerCase()).slice(0, 40),
            left: sr.x, w: sr.w
          };
        })
      });
    });
  } else {
    const rootSel = '[data-page-root], main, [data-content], .content';
    const rootEls = Array.from(document.querySelectorAll(rootSel)).filter((el) => {
      if (inHandoff(el) || !visible(el)) return false;
      if (el.closest && el.closest('aside, [data-sider], [data-banner]')) return false;
      return getComputedStyle(el).position !== 'fixed';
    });
    const outerRoots = rootEls.filter((el) => !rootEls.some((o) => o !== el && o.contains(el)));
    outerRoots.forEach((el) => {
      const r = rect(el);
      const s = getComputedStyle(el);
      out.page.roots.push({
        label: String(el.getAttribute('data-page-root') || el.tagName.toLowerCase()).slice(0, 40),
        x: r.x, w: r.w,
        left: r.x + (parseFloat(s.paddingLeft) || 0),
        maxWidth: s.maxWidth === 'none' ? '' : s.maxWidth
      });
    });
    const sectionSel = '[data-page-section], .page-head, .filter-bar, .filters, [data-hero], [data-viz], table, .pagination, .pager';
    const secEls = Array.from(document.querySelectorAll(sectionSel)).filter(visible);
    const outerSecs = secEls.filter((el) => !secEls.some((o) => o !== el && o.contains(el)));
    outerSecs.forEach((el) => {
      const r = rect(el);
      out.page.sections.push({
        label: String(el.getAttribute('data-page-section') || el.className || el.tagName.toLowerCase()).slice(0, 40),
        left: r.x, w: r.w
      });
    });
  }

  out.grid = { viewport: vpW, M, rows: [] };
  document.querySelectorAll('[data-grid-row]').forEach((row) => {
    if (!visible(row)) return;
    const items = Array.from(row.children).filter(visible);
    if (items.length < 2) return;
    const rs = getComputedStyle(row);
    const gaps = items.slice(1).map((it, i) =>
      Math.round((it.getBoundingClientRect().x - items[i].getBoundingClientRect().right) * 10) / 10);
    out.grid.rows.push({
      label: String(row.getAttribute('data-grid-row') || row.className || 'Row').slice(0, 40),
      gap: parseFloat(rs.columnGap || rs.gap) || 0,
      gaps,
      items: items.map((it) => {
        const r = rect(it);
        return {
          label: String(it.textContent || '').trim().slice(0, 16),
          left: r.x, right: r.x + r.w,
          span: parseInt(it.getAttribute('data-span') || '', 10) || null,
          custom: it.hasAttribute('data-custom-span')
        };
      })
    });
  });

  // ── 视觉墨水包络算子（Visual Ink BBox）──────────────────────────────────────
  // 穿透 width:100% 的块级空壳（如 h2/h4/div 标题行或外包居中容器）及 100% 空白 SVG 画布，
  // 采集真实绘制墨水（文本 Range 边界、有边框/非透明背景的原子组件盒、SVG 非全画布背景图元）。
  const hasVisiblePaint = (node, hostBg) => {
    const cs = getComputedStyle(node);
    const bg = cs.backgroundColor || '';
    const bgImg = cs.backgroundImage || 'none';
    const hasBg = (bgImg && bgImg !== 'none') || (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent' && bg !== hostBg);
    const bw = Math.max(
      parseFloat(cs.borderTopWidth) || 0,
      parseFloat(cs.borderRightWidth) || 0,
      parseFloat(cs.borderBottomWidth) || 0,
      parseFloat(cs.borderLeftWidth) || 0
    );
    return hasBg || bw > 0;
  };

  const computeVisualInkBBox = (rootEl) => {
    const hostRect = rect(rootEl);
    const hostBg = getComputedStyle(rootEl).backgroundColor || '';
    const inkBoxes = [];
    const pushBox = (b) => {
      if (!b || b.width <= 0.5 || b.height <= 0.5) return;
      // 裁剪到容器可视边界内（防溢出装饰物虚撑宽度）
      const x1 = Math.max(hostRect.x, b.left !== undefined ? b.left : b.x);
      const y1 = Math.max(hostRect.y, b.top !== undefined ? b.top : b.y);
      const x2 = Math.min(hostRect.x + hostRect.w, (b.left !== undefined ? b.left : b.x) + (b.width !== undefined ? b.width : b.w));
      const y2 = Math.min(hostRect.y + hostRect.h, (b.top !== undefined ? b.top : b.y) + (b.height !== undefined ? b.height : b.h));
      if (x2 - x1 > 0.5 && y2 - y1 > 0.5) inkBoxes.push({ x: x1, y: y1, w: x2 - x1, h: y2 - y1 });
    };

    const range = document.createRange();
    const walkInk = (node) => {
      if (!node) return;
      if (node.nodeType === 3) {
        if ((node.nodeValue || '').trim().length > 0) {
          range.selectNodeContents(node);
          const rects = range.getClientRects();
          for (let i = 0; i < rects.length; i++) pushBox(rects[i]);
        }
        return;
      }
      if (node.nodeType !== 1) return;
      const s = getComputedStyle(node);
      if (s.display === 'none' || s.visibility === 'hidden' || parseFloat(s.opacity) === 0) return;
      if (node !== rootEl && (s.position === 'fixed' || s.position === 'absolute')) return;
      const tag = node.tagName.toLowerCase();

      if (tag === 'svg') {
        const sr = node.getBoundingClientRect();
        if (sr.width <= 0 || sr.height <= 0) return;
        const prims = Array.from(node.querySelectorAll('rect, circle, ellipse, path, line, polyline, polygon, text, image, use'));
        let primAdded = 0;
        prims.forEach((p) => {
          if (p.closest && p.closest('defs, clipPath, mask, pattern, marker')) return;
          const ps = getComputedStyle(p);
          if (ps.display === 'none' || ps.visibility === 'hidden' || parseFloat(ps.opacity) === 0) return;
          const pr = p.getBoundingClientRect();
          if (pr.width <= 0 && pr.height <= 0) return;
          // 排除铺满整个 SVG >=95% 宽高且为白色/浅灰背景底板的垫底 <rect>
          if (p.tagName.toLowerCase() === 'rect' && pr.width >= sr.width * 0.95 && pr.height >= sr.height * 0.95) {
            const fill = (ps.fill || '').toLowerCase();
            if (!fill || fill === 'none' || fill === 'transparent' || /255,\s*255,\s*255|247,\s*249,\s*252|245,\s*247,\s*250/.test(fill)) {
              return;
            }
          }
          // 1px 纯水平或纯垂直轴线 width=0/height=0 时给 1px 厚度纳入包络
          pushBox({
            x: pr.x, y: pr.y,
            w: Math.max(1, pr.width), h: Math.max(1, pr.height)
          });
          primAdded++;
        });
        if (!primAdded) pushBox(sr);
        return;
      }

      if (['input', 'select', 'textarea', 'button', 'img', 'canvas', 'table'].includes(tag)) {
        pushBox(node.getBoundingClientRect());
        return;
      }

      // 有明确背景色/边框的视觉原子块（如色条 .bar-fill、标签 .tag、徽标、子卡片），但排除透明大外框
      if (node !== rootEl && hasVisiblePaint(node, hostBg)) {
        const nr = node.getBoundingClientRect();
        // 若该有色块自身已是贴满父容器 >92% 宽的内部包裹面板，且含有子元素，则继续向内穿透核验真实内容，同时保留其自身边框信号（仅当它是条段/徽标/输入类叶子或高度紧凑 <=44px 时直接计为墨水）
        const innerHostW = Math.max(1, hostRect.w - (parseFloat(getComputedStyle(rootEl).paddingLeft) || 0) - (parseFloat(getComputedStyle(rootEl).paddingRight) || 0));
        if (nr.width < innerHostW * 0.92 || nr.height <= 44 || node.children.length === 0) {
          pushBox(nr);
          if (node.children.length === 0) return;
        }
      }

      const children = node.childNodes;
      for (let i = 0; i < children.length; i++) walkInk(children[i]);
    };

    walkInk(rootEl);
    if (!inkBoxes.length) return null;
    const minX = Math.min.apply(null, inkBoxes.map((b) => b.x));
    const maxX = Math.max.apply(null, inkBoxes.map((b) => b.x + b.w));
    const minY = Math.min.apply(null, inkBoxes.map((b) => b.y));
    const maxY = Math.max.apply(null, inkBoxes.map((b) => b.y + b.h));
    return { minX, maxX, minY, maxY, cw: maxX - minX, ch: maxY - minY, count: inkBoxes.length };
  };

  const parseRgb = (str) => {
    const m = String(str || '').match(/rgba?\\(\\s*(\\d+)\\s*,\\s*(\\d+)\\s*,\\s*(\\d+)(?:\\s*,\\s*([\\d.]+))?\\s*\\)/i);
    if (!m) return null;
    if (m[4] !== undefined && parseFloat(m[4]) === 0) return null;
    return [parseInt(m[1], 10), parseInt(m[2], 10), parseInt(m[3], 10)];
  };
  const lum = (rgb) => {
    const a = rgb.map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); });
    return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2];
  };
  const cr = (c1, c2) => { const l1 = lum(c1), l2 = lum(c2); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); };

  const seenBlockKeys = new Set();
  const seenCardKeys = new Set();
  const seenVizKeys = new Set();
  const seenTableKeys = new Set();
  const seenFbKeys = new Set();
  const seenInvKeys = new Set();
  const seenRowEqKeys = new Set();
  const seenOvKeys = new Set();
  const seenStretchKeys = new Set();

  // 判断元素自身是否带可见视觉表面（背景色/背景图/可见边框/投影），用于穿透透明列包裹层（如 .wf-col）量测真实卡片外包络
  const isPaintedSurface = (el, refBg) => {
    if (!el || el.nodeType !== 1) return false;
    const cs = getComputedStyle(el);
    const bg = cs.backgroundColor || '';
    const bgImg = cs.backgroundImage || 'none';
    const hasBg = (bgImg && bgImg !== 'none') || (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent' && bg !== refBg);
    const bw = Math.max(
      parseFloat(cs.borderTopWidth) || 0,
      parseFloat(cs.borderRightWidth) || 0,
      parseFloat(cs.borderBottomWidth) || 0,
      parseFloat(cs.borderLeftWidth) || 0
    );
    const hasShadow = cs.boxShadow && cs.boxShadow !== 'none';
    return hasBg || bw > 0 || hasShadow;
  };

  // 计算一列中真实可见绘制卡片/可视化块的整体视觉外包络（支持“左1卡‖右1卡”与“左1大卡‖右2叠卡”）
  const columnVisualEnvelope = (colEl, rowBg) => {
    const cr = rect(colEl);
    if (cr.w < 140 || cr.h < 48) return null;
    if (isPaintedSurface(colEl, rowBg)) {
      return { top: cr.y, bottom: cr.y + cr.h, h: cr.h, w: cr.w, label: String(colEl.getAttribute('data-viz') || colEl.className || colEl.tagName).trim().slice(0, 28) };
    }
    const painted = [];
    const scanCol = (node, depth) => {
      if (!node || depth > 4) return;
      const kids = Array.from(node.children || []).filter(visible);
      for (const k of kids) {
        const kr = rect(k);
        if (kr.w < 120 || kr.h < 40) continue;
        if (isPaintedSurface(k, rowBg) || k.hasAttribute('data-viz')) {
          // 若 k 是 .viz-embed 且自身透明，向内找其顶层绘制卡片
          if (k.classList.contains('viz-embed') && !isPaintedSurface(k, rowBg)) {
            scanCol(k, depth + 1);
          } else {
            painted.push({ top: kr.y, bottom: kr.y + kr.h, h: kr.h, w: kr.w, label: String(k.getAttribute('data-viz') || k.className || k.tagName).trim().slice(0, 28) });
          }
        } else {
          scanCol(k, depth + 1);
        }
      }
    };
    scanCol(colEl, 0);
    if (!painted.length) return null;
    const top = Math.min.apply(null, painted.map((p) => p.top));
    const bottom = Math.max.apply(null, painted.map((p) => p.bottom));
    return { top, bottom, h: bottom - top, w: cr.w, label: painted[0].label };
  };

  // 采集当前激活切面（scopeRoot 下可见元素）的全部量测指标
  const collectActiveScope = (scopeRoot, sliceLabel) => {
    out.protoSlices++;
    const scopeTag = sliceLabel ? ('[' + sliceLabel + '] ') : '';

    // 1. V-04 可视化块（含显式 [data-viz] 与未打标但含大 SVG / 多条段的宽图表容器）
    const vizCandSet = new Set();
    scopeRoot.querySelectorAll('[data-viz], [data-hero], .hero, .viz-card, .chart-card').forEach((el) => vizCandSet.add(el));
    scopeRoot.querySelectorAll('svg').forEach((svg) => {
      if (!visible(svg)) return;
      const sr = svg.getBoundingClientRect();
      if (sr.width >= 240 && sr.height >= 70 && !(svg.closest && svg.closest('.mermaid'))) {
        const host = (svg.closest && svg.closest('[data-viz], [data-hero], .hero, .viz-card, .chart-card, .card, .card-flat, .wf-card, section')) || svg;
        vizCandSet.add(host);
      }
    });
    // 排除被外层已收录 viz 包含的内层节点，避免重复计数
    const vizCands = Array.from(vizCandSet).filter((el) => {
      if (inHandoff(el) || !inSpecCanvas(el) || !inProtoStage(el) || !visible(el)) return false;
      return !Array.from(vizCandSet).some((o) => o !== el && o.contains && o.contains(el) && o.hasAttribute && o.hasAttribute('data-viz'));
    });

    vizCands.forEach((el) => {
      const r = rect(el);
      const localCanvas = isSpecDoc && el.closest
        ? (el.closest('.wf-body, .wf-shell') || contentEl)
        : (isProtoDoc && el.closest ? (el.closest('.frame, .proto-stage') || contentEl) : contentEl);
      const localStyle = localCanvas ? getComputedStyle(localCanvas) : null;
      const localNetW = localCanvas
        ? Math.max(1, localCanvas.clientWidth - (localStyle ? ((parseFloat(localStyle.paddingLeft) || 0) + (parseFloat(localStyle.paddingRight) || 0)) : 0))
        : out.content.w;
      const declaredPoints = parseInt(el.getAttribute('data-points') || '', 10);
      const units = el.querySelectorAll('[data-point], .point, .tick, .bar, .bar-fill, .cell, .node, circle').length;
      const polyPts = Array.from(el.querySelectorAll('polyline')).reduce((mx, pl) => {
        const pts = (pl.getAttribute('points') || '').trim().split(/\\s+/).filter(Boolean).length;
        return Math.max(mx, pts);
      }, 0);
      const isExplicitViz = el.hasAttribute && el.hasAttribute('data-viz');
      const vKey = (sliceLabel || 'doc') + '|' + (el.getAttribute('data-viz') || el.className || el.tagName) + '|' + Math.round(r.x) + ',' + Math.round(r.y) + ',' + Math.round(r.w);
      if (seenVizKeys.has(vKey)) return;
      seenVizKeys.add(vKey);
      out.vizs.push({
        explicit: isExplicitViz,
        slice: sliceLabel || '',
        label: scopeTag + String(el.getAttribute('data-viz') || el.className || el.tagName.toLowerCase()).trim().slice(0, 40),
        dv: String(el.getAttribute('data-viz') || '').trim().toUpperCase(),
        variant: String(el.getAttribute('data-viz-variant') || '').trim().toUpperCase(),
        isSegGrid: !!(el.querySelector && el.querySelector('.seg-bars-list.is-grid, [data-seg-layout="grid"]')),
        kind: el.getAttribute('data-viz-kind') || '',
        declared: el.getAttribute('data-viz-w') || '',
        w: r.w, h: r.h, x: r.x, y: r.y,
        ratio: r.w / localNetW,
        points: Number.isFinite(declaredPoints) ? declaredPoints : Math.max(units, polyPts),
        carrier: !!(el.tagName.toLowerCase() === 'svg' || el.querySelector('svg, canvas, [data-carrier], .bar, .bar-fill, .line, .area, .pie, .chart, .axis, .grid, .stack, .scatter, .topo, .sankey, .rank, .tl, .mx')),
        kpi: !!(el.hasAttribute('data-kpi-strip') || /wf-kpi--strip|VIZ2-KPI-STRIP/i.test((el.className || '') + ' ' + (el.getAttribute('data-viz') || '')) || (el.closest && el.closest('[data-kpi-strip], .wf-kpi--strip')))
      });
    });

    // 2. D-12 版式倒装几何采样：同一页面/面板容器内，全宽拆解图表（ratio >= 0.80 且非 KPI 条/非 AI 巡检条）置于全局 KPI 条上方
    const panelContainers = isSpecDoc
      ? Array.from(scopeRoot.querySelectorAll('.wf-body, .wf-drawer-bd'))
      : (isProtoDoc ? Array.from(scopeRoot.querySelectorAll('.page.active .frame, .page.active')) : [scopeRoot]);
    panelContainers.filter(visible).forEach((pc) => {
      const kpiBars = Array.from(pc.querySelectorAll('.wf-kpi--strip, [data-kpi-strip], [data-viz="VIZ2-KPI-STRIP"], .kpis')).filter((k) => visible(k) && !inHandoff(k));
      if (!kpiBars.length) return;
      const firstKpi = kpiBars[0];
      const kr = rect(firstKpi);
      const pcStyle = getComputedStyle(pc);
      const pcNetW = Math.max(1, pc.clientWidth - (parseFloat(pcStyle.paddingLeft) || 0) - (parseFloat(pcStyle.paddingRight) || 0));
      if (kr.w < pcNetW * 0.65) return; // 仅判横向全局 KPI 条/卡组

      const chartCandidates = Array.from(pc.querySelectorAll('[data-hero], [data-viz], .hero, .viz-card, .chart-card')).filter((c) => {
        if (!visible(c) || inHandoff(c) || c === firstKpi || c.contains(firstKpi) || firstKpi.contains(c)) return false;
        const dv = (c.getAttribute('data-viz') || '').toUpperCase();
        if (/^VIZ2-(?:KPI-STRIP|OBJ-HEADER|AI-INSIGHT)$/.test(dv)) return false;
        if (/wf-kpi|kpi-strip|ai-banner|obj-header/i.test(c.className || '')) return false;
        const cr2 = rect(c);
        // 必须是具有一定高度（>=72px）且占通栏（>=80% 容器宽）的图表块，且其底边在 KPI 顶边之上
        return cr2.w >= pcNetW * 0.80 && cr2.h >= 72 && (cr2.y + cr2.h) <= (kr.y + 6);
      });
      if (chartCandidates.length > 0) {
        const topChart = chartCandidates[0];
        const invKey = (sliceLabel || 'doc') + '|' + Math.round(rect(topChart).y) + '|' + Math.round(kr.y);
        if (!seenInvKeys.has(invKey)) {
          seenInvKeys.add(invKey);
          out.layoutInversions.push({
            slice: sliceLabel || '',
            chart: String(topChart.getAttribute('data-viz') || topChart.className || '图表块').trim().slice(0, 32),
            chartH: Math.round(rect(topChart).h),
            kpi: String(firstKpi.getAttribute('data-viz') || firstKpi.className || 'KPI 概览条').trim().slice(0, 32)
          });
        }
      }
    });

    // 2.5 同行多栏严格等高几何采样（Batch E2 · 不依赖类名、穿透 .wf-col 量真实绘制卡片视觉外包络，容差 ≤ 2px）
    const rowScanRoot = isSpecDoc
      ? Array.from(scopeRoot.querySelectorAll('.wf-body, .wf-drawer-bd'))
      : (isProtoDoc ? Array.from(scopeRoot.querySelectorAll('.page.active .frame, .page.active')) : [scopeRoot]);
    rowScanRoot.filter(visible).forEach((pc) => {
      const rowCands = Array.from(pc.querySelectorAll('*')).filter((el) => {
        if (!visible(el) || inHandoff(el) || !inSpecCanvas(el) || !inProtoStage(el)) return false;
        // 不扫描 Catalog 单件内部细微子行（如 .card-hd / .kpi-comp-legend），但保留承载多件的外层 .wf-row / grid
        if (inCatalogVizEl(el) && !el.classList.contains('wf-row') && !el.hasAttribute('data-grid-row')) return false;
        const cls = String(el.className || '');
        if (/\b(wf-toolbar|wf-toolbar-left|wf-toolbar-right|filter-bar|wf-tabs|tabbar|step-bar|proto-toolbar|plan-bar|wf-pagination|pagination|wf-header|wf-form-row|wf-drawer-ft|wf-modal-ft|op|btn-group)\b/.test(cls)) return false;
        const cs = getComputedStyle(el);
        const isFlexRow = (cs.display === 'flex' || cs.display === 'inline-flex') && cs.flexDirection === 'row';
        const isMultiGrid = (cs.display === 'grid' || cs.display === 'inline-grid') && cs.gridTemplateColumns && cs.gridTemplateColumns.trim().split(/\\s+/).length >= 2;
        if (!isFlexRow && !isMultiGrid) return false;
        return Array.from(el.children).filter(visible).length >= 2;
      });
      rowCands.forEach((rowEl) => {
        const rowBg = getComputedStyle(rowEl).backgroundColor || '';
        const refBg = (rowBg && rowBg !== 'rgba(0, 0, 0, 0)' && rowBg !== 'transparent') ? rowBg : (getComputedStyle(pc).backgroundColor || '');
        const visKids = Array.from(rowEl.children).filter(visible);
        // 按顶边相近（|topA - topB| ≤ 6px）且横向不重叠分组为同一水平排（兼容多行 Grid 逐行比对）
        const bands = [];
        visKids.forEach((k) => {
          const r = rect(k);
          if (r.w < 140 || r.h < 48) return;
          let band = bands.find((b) => Math.abs(b.top - r.y) <= 6);
          if (!band) { band = { top: r.y, items: [] }; bands.push(band); }
          band.items.push(k);
        });
        bands.forEach((band) => {
          if (band.items.length < 2) return;
          const envs = band.items.map((k) => columnVisualEnvelope(k, refBg)).filter(Boolean);
          if (envs.length < 2) return;
          // 确认两列确实位于左右不同水平槽位
          const tops = envs.map((e) => e.top);
          const bots = envs.map((e) => e.bottom);
          const hs = envs.map((e) => e.h);
          const maxH = Math.max.apply(null, hs);
          const minH = Math.min.apply(null, hs);
          const diffH = Math.round((maxH - minH) * 10) / 10;
          const topDiff = Math.round((Math.max.apply(null, tops) - Math.min.apply(null, tops)) * 10) / 10;
          const botDiff = Math.round((Math.max.apply(null, bots) - Math.min.apply(null, bots)) * 10) / 10;
          if (diffH > 2 || topDiff > 2 || botDiff > 2) {
            const rKey = (sliceLabel || 'doc') + '|' + Math.round(band.top) + '|' + Math.round(maxH) + '|' + Math.round(minH);
            if (seenRowEqKeys.has(rKey)) return;
            seenRowEqKeys.add(rKey);
            out.rowHeightMismatches.push({
              slice: sliceLabel || '',
              rowCls: String(rowEl.className || rowEl.tagName.toLowerCase()).trim().slice(0, 32),
              count: envs.length,
              minH: Math.round(minH),
              maxH: Math.round(maxH),
              diffH,
              topDiff,
              botDiff,
              cols: envs.map((e) => (e.label || '列') + '(' + Math.round(e.h) + 'px)').slice(0, 4)
            });
          }
        });
      });
    });

    // 3. 表格量测
    scopeRoot.querySelectorAll('table').forEach((tb) => {
      if (inHandoff(tb) || !inSpecCanvas(tb) || !inProtoStage(tb) || inCatalogVizEl(tb) || !visible(tb)) return;
      const tr0 = rect(tb);
      const tKey = (sliceLabel || 'doc') + '|' + Math.round(tr0.x) + ',' + Math.round(tr0.y) + ',' + Math.round(tr0.w);
      if (seenTableKeys.has(tKey)) return;
      seenTableKeys.add(tKey);
      const wrap = tb.parentElement;
      const sw = wrap ? wrap.scrollWidth : tb.scrollWidth;
      const cw = wrap ? wrap.clientWidth : tb.clientWidth;
      const ths = Array.from(tb.querySelectorAll('thead th'));
      const rows = Array.from(tb.querySelectorAll('tbody tr')).filter(visible);
      const bg = (e) => e ? getComputedStyle(e).backgroundColor : '';
      const fw = (e) => e ? getComputedStyle(e).fontWeight : '';
      const firstTd = tb.querySelector('tbody td');
      const types = rows.map((r) => Array.from(r.children).map((td) => {
        const t = (td.textContent || '').trim();
        return /^\\d{4}-\\d/.test(t) ? 'd' : /^[¥$]?\\d/.test(t) ? 'n' : 't';
      }));
      const lastTh = ths[ths.length - 1];
      const lastThText = lastTh ? (lastTh.textContent || '').trim() : '';
      const lastColTds = rows.map((r) => r.children[r.children.length - 1]).filter(Boolean);
      const lastColHasAction = /操作|动作|处置|管理/.test(lastThText)
        || lastColTds.some((td) => td.querySelector('button, a, .wf-btn, .wf-btn-primary, [data-act], [data-go]'));
      const lastSticky = (!!lastTh && getComputedStyle(lastTh).position === 'sticky')
        || lastColTds.some((td) => getComputedStyle(td).position === 'sticky');
      const stickyTransparent = lastSticky && lastColTds.some((td) => {
        const bgc = getComputedStyle(td).backgroundColor;
        return !bgc || bgc === 'transparent' || bgc === 'rgba(0, 0, 0, 0)';
      });
      out.tables.push({
        label: scopeTag + String(tb.className || '').slice(0, 40),
        headerDistinct: !!(bg(ths[0]) !== bg(firstTd) || fw(ths[0]) !== fw(firstTd)),
        heights: rows.map((r) => Math.round(r.getBoundingClientRect().height * 10) / 10),
        types,
        zebra: rows.length > 1 && bg(rows[1]) !== bg(rows[0]) && bg(rows[1]) !== 'rgba(0, 0, 0, 0)',
        lines: Array.from(tb.querySelectorAll('tbody td')).some((td) => parseFloat(getComputedStyle(td).borderBottomWidth) > 0),
        sticky: lastSticky,
        overflow: sw > cw + 2,
        overflowPx: Math.max(0, Math.round(sw - cw)),
        colCount: ths.length || (rows[0] ? rows[0].children.length : 0),
        containerW: Math.round(cw || 0),
        lastThText,
        isActionLastCol: lastColHasAction,
        stickyTransparent
      });
    });

    // 4. V-06 工具栏 Δy 量测
    scopeRoot.querySelectorAll('[data-region="filter-bar"], .filter-bar, .wf-filter-bar, .wf-toolbar').forEach((box) => {
      if (inHandoff(box) || !inSpecCanvas(box) || !inProtoStage(box) || !visible(box)) return;
      const br = rect(box);
      const fKey = (sliceLabel || 'doc') + '|' + Math.round(br.x) + ',' + Math.round(br.y);
      if (seenFbKeys.has(fKey)) return;
      seenFbKeys.add(fKey);
      const ctrls = Array.from(box.querySelectorAll('input, select, button, textarea, [data-act], .ui-select, .ui-filter-toggle, .ui-FilterToggle, .ui-ctrl, .ui-input, .wf-select, .wf-datefilter, .wf-prosearch, .wf-basic-search'))
        .filter((el) => visible(el) && !(el.closest && el.closest('.search-wrap, [data-search], .comp-basic-search, .comp-pro-search, .wf-prosearch, .wf-datefilter') && el !== el.closest('.wf-prosearch, .wf-datefilter')));
      // 过滤嵌套子控件，只取外层原子控件盒
      const outerCtrls = ctrls.filter((el) => !ctrls.some((o) => o !== el && o.contains(el)));
      out.filterBar.push({
        label: scopeTag + String(box.className || 'filter-bar').slice(0, 40),
        ctrls: outerCtrls.map((el) => {
          const r = rect(el);
          return {
            tag: el.tagName.toLowerCase(),
            type: String(el.getAttribute('type') || ''),
            text: String(el.textContent || '').trim().slice(0, 12),
            act: String(el.getAttribute('data-act') || ''),
            x: r.x, y: r.y, w: r.w, h: r.h
          };
        })
      });
      // F1 横向溢出/裁切硬检测：工具栏子控件右边界超出工具栏或 .wf-shell 容器（被 overflow:hidden 静默切掉）或产生横滚条
      const hostShell = box.closest && box.closest('.wf-shell, .wf-body, .frame');
      const limitRight = hostShell ? Math.min(br.x + br.w, rect(hostShell).x + rect(hostShell).w) : (br.x + br.w);
      const clipped = outerCtrls.filter((el) => {
        const r = rect(el);
        return (r.x + r.w) > limitRight + 4;
      });
      if (box.scrollWidth > box.clientWidth + 4 || clipped.length > 0) {
        const oKey = (sliceLabel || 'doc') + '|tb|' + Math.round(br.x) + ',' + Math.round(br.y);
        if (!seenOvKeys.has(oKey)) {
          seenOvKeys.add(oKey);
          const extra = Math.max(box.scrollWidth - box.clientWidth, clipped.length ? Math.max(...clipped.map((el) => (rect(el).x + rect(el).w) - limitRight)) : 0);
          out.horizontalOverflows.push({
            slice: sliceLabel || '',
            kind: 'toolbar',
            label: String(box.className || 'toolbar').trim().slice(0, 32),
            overflowPx: Math.round(extra),
            sample: clipped[0] ? String(clipped[0].textContent || clipped[0].getAttribute('placeholder') || clipped[0].className || '').trim().slice(0, 20) : ''
          });
        }
      }
    });

    // 4.5 F1 可视化容器横向滚动条/溢出硬检测 + F4 反“拉壳充等高”空心白卡检测
    scopeRoot.querySelectorAll('[data-viz], .viz-embed, .viz-svg-wrap, .topo-stage, .chart-box').forEach((el) => {
      if (inHandoff(el) || !inSpecCanvas(el) || !inProtoStage(el) || !visible(el)) return;
      const er = rect(el);
      const sw = el.scrollWidth || 0;
      const cw = el.clientWidth || 0;
      if (cw >= 160 && sw > cw + 6) {
        const oKey = (sliceLabel || 'doc') + '|viz|' + Math.round(er.x) + ',' + Math.round(er.y);
        if (!seenOvKeys.has(oKey)) {
          seenOvKeys.add(oKey);
          out.horizontalOverflows.push({
            slice: sliceLabel || '',
            kind: 'viz',
            label: String(el.getAttribute('data-viz') || el.className || 'viz').trim().slice(0, 36),
            overflowPx: Math.round(sw - cw),
            sample: ''
          });
        }
      }
      // 反“拉壳充等高”：若图表型可视化卡片外框高 > 320px，检查内部实际 <svg> / 有效墨水高度占比，防把 220px 矮图白壳拉成 460px 空洞白框
      if (el.hasAttribute('data-viz') && !/KPI-STRIP|OBJ-HEADER/i.test(el.getAttribute('data-viz') || '')) {
        const cardEl = el.querySelector(':scope > .card') || el;
        const cr2 = rect(cardEl);
        if (cr2.h > 320 && cr2.w >= 240) {
          const svg = cardEl.querySelector('svg');
          if (svg && visible(svg)) {
            const hd = cardEl.querySelector('.card-hd');
            const hdH = (hd && visible(hd)) ? rect(hd).h + 12 : 0;
            const svgInk = computeVisualInkBBox(svg);
            const actualContentH = hdH + (svgInk ? svgInk.ch : rect(svg).h);
            const cs = getComputedStyle(cardEl);
            const padV = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
            const innerH = Math.max(1, cr2.h - padV);
            const ratio = actualContentH / innerH;
            const deadSpace = innerH - actualContentH;
            if (ratio < 0.55 && deadSpace > 90) {
              const sKey = (sliceLabel || 'doc') + '|stretch|' + Math.round(cr2.x) + ',' + Math.round(cr2.y);
              if (!seenStretchKeys.has(sKey)) {
                seenStretchKeys.add(sKey);
                out.stretchedVizCards.push({
                  slice: sliceLabel || '',
                  label: String(el.getAttribute('data-viz') || el.className || 'viz').trim().slice(0, 36),
                  cardH: Math.round(cr2.h),
                  contentH: Math.round(actualContentH),
                  fillPct: Math.round(ratio * 100),
                  deadPx: Math.round(deadSpace)
                });
              }
            }
          }
        }
      }
    });

    // 5. V-05 内容块与视觉墨水包络量测
    scopeRoot.querySelectorAll(${JSON.stringify(blockSel)}).forEach((el) => {
      if (inHandoff(el) || !inSpecCanvas(el) || !inProtoStage(el) || inCatalogVizEl(el) || isState(el) || !visible(el)) return;
      // 排除顶层切换面板/整页舞台包裹壳（避免测大壳代替测真内容块）
      if (el.hasAttribute('data-plan') || el.classList.contains('proto-stage') || el.classList.contains('scene') || el.classList.contains('page') || el.classList.contains('pane') || el.classList.contains('wf-shell') || el.classList.contains('wf-body')) return;
      // 若外层块内部已经包含多个独立子卡片/表格/子内容块（属于页面级布局外包框），则只测里面的原子内容块，避免重复误伤外框
      const innerSubBlocks = Array.from(el.querySelectorAll('.card, .card-flat, [data-viz], [data-hero], .hero, .viz-card, .wf-kpi--strip, table')).filter((x) => x !== el && visible(x));
      if (innerSubBlocks.length >= 2 && !el.hasAttribute('data-hero') && !el.hasAttribute('data-viz') && !el.classList.contains('wf-kpi-item')) return;

      const s = getComputedStyle(el);
      const r = rect(el);
      const bKey = (sliceLabel || 'doc') + '|' + (el.className || el.tagName) + '|' + Math.round(r.x) + ',' + Math.round(r.y) + ',' + Math.round(r.w) + ',' + Math.round(r.h);
      if (seenBlockKeys.has(bKey)) return;
      seenBlockKeys.add(bKey);

      const ink = computeVisualInkBBox(el);
      if (!ink) return;
      const padL = parseFloat(s.paddingLeft) || 0, padR = parseFloat(s.paddingRight) || 0;
      const padT = parseFloat(s.paddingTop) || 0, padB = parseFloat(s.paddingBottom) || 0;
      const isKpiItem = el.classList.contains('wf-kpi-item') || !!(el.closest && el.closest('.wf-kpi--strip, [data-kpi-strip]'));
      const isVizBlock = el.hasAttribute('data-hero') || el.hasAttribute('data-viz') || el.classList.contains('hero') || el.classList.contains('viz-card');
      const layoutAttr = String(el.getAttribute('data-layout') || '').toLowerCase();
      const isFlowBlock = /^(timeline|kv|flow|prose|callout|expand)$/.test(layoutAttr)
        || el.classList.contains('wf-timeline')
        || el.classList.contains('wf-kv')
        || el.classList.contains('wf-callout')
        || el.classList.contains('wf-expand-panel')
        || el.classList.contains('wf-sub-surface')
        || el.classList.contains('wf-code-strip')
        || el.classList.contains('wf-ix-cases')
        || el.classList.contains('wf-ix-page')
        || el.classList.contains('wf-ix-obj')
        || el.classList.contains('wf-case-slice')
        || !!(el.querySelector && el.querySelector(':scope > .wf-timeline, :scope > .wf-kv, :scope > .wf-callout, :scope > .wf-sub-surface, :scope > .wf-expand-panel, :scope > .wf-ix-cases, :scope > [data-layout="timeline"], :scope > [data-layout="kv"], :scope > [data-layout="flow"]'));

      out.blocks.push({
        slice: sliceLabel || '',
        cls: scopeTag + String(el.className || el.tagName.toLowerCase()).trim().slice(0, 60),
        w: r.w, h: r.h,
        padL, padR, padT, padB,
        cw: ink.cw, ch: ink.ch,
        gapL: Math.max(0, ink.minX - (r.x + padL)),
        gapR: Math.max(0, (r.x + r.w - padR) - ink.maxX),
        nKids: Math.max(el.children.length, ink.count >= 2 ? 2 : 1),
        isKpiItem,
        isVizBlock,
        isFlowBlock,
        text: (el.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 24)
      });
    });

    // 6. V-24 卡片主操作位置量测（记录 parentKey 与类名签名，按同父容器同构兄弟卡分组比对，防跨区误杀与改名逃逸）
    scopeRoot.querySelectorAll(${JSON.stringify(cardSel)}).forEach((el) => {
      if (inHandoff(el) || !inSpecCanvas(el) || !inProtoStage(el) || inCatalogVizEl(el) || !visible(el)) return;
      if (el.hasAttribute('data-viz') || el.hasAttribute('data-dx') || el.querySelector('table')) return;
      const r = rect(el);
      const cKey = (sliceLabel || 'doc') + '|' + Math.round(r.x) + ',' + Math.round(r.y) + ',' + Math.round(r.w);
      if (seenCardKeys.has(cKey)) return;
      seenCardKeys.add(cKey);
      const pEl = el.parentElement;
      const pr = pEl ? rect(pEl) : { x: 0, y: 0, w: 0 };
      const parentKey = (sliceLabel || 'doc') + '|' + (pEl ? (pEl.tagName + '.' + String(pEl.className || '').trim() + '@' + Math.round(pr.x) + ',' + Math.round(pr.y)) : 'root');
      const clsSig = String(el.className || '').trim().split(/\\s+/).filter(Boolean).sort().join('.');
      const ops = Array.from(el.querySelectorAll('button, .btn, .wf-btn, .wf-btn-primary, [data-act]')).filter(visible).map((b) => {
        const br = rect(b);
        const s = getComputedStyle(b);
        return {
          x: br.x, right: br.x + br.w, w: br.w, y: br.y,
          relX: Math.round((br.x - r.x) * 10) / 10,
          relRight: Math.round(((r.x + r.w) - (br.x + br.w)) * 10) / 10,
          primary: /primary|\\bp\\b/.test(b.className || '') || /主/.test(b.textContent || '') || (s.backgroundColor !== 'rgba(0, 0, 0, 0)' && /1c6eff|0d6efd|1864ff|1458cc|cf171d/i.test(s.backgroundColor))
        };
      });
      out.cards.push({ parentKey, clsSig, cls: scopeTag + String(el.className || '').slice(0, 60), x: r.x, w: r.w, h: r.h, ops, label: (el.textContent || '').trim().slice(0, 24) });
    });

    // 7. SVG 真渲染体检
    scopeRoot.querySelectorAll('[data-viz], [data-hero]').forEach((el) => {
      if (inHandoff(el) || !inSpecCanvas(el) || !inProtoStage(el)) return;
      let host = el;
      while (host && host !== document.body) {
        if (getComputedStyle(host).display === 'none') return;
        host = host.parentElement;
      }
      const s = getComputedStyle(el);
      if (s.display === 'none' || s.visibility === 'hidden') return;
      const r = el.getBoundingClientRect();
      const label = scopeTag + (el.getAttribute('data-viz') || el.className || el.tagName.toLowerCase());
      if (r.width < 10 || r.height < 10) {
        out.svgAudit.emptyVizs.push({ label: String(label).slice(0, 48), w: Math.round(r.width), h: Math.round(r.height) });
        return;
      }
      Array.from(el.querySelectorAll('svg')).forEach((svg) => {
        const ss = getComputedStyle(svg);
        if (ss.display === 'none' || ss.visibility === 'hidden') return;
        const sr = svg.getBoundingClientRect();
        if (sr.width < 10 || sr.height < 10) {
          out.svgAudit.emptyVizs.push({ label: String(label).slice(0, 48) + ' > svg', w: Math.round(sr.width), h: Math.round(sr.height) });
        }
      });
    });

    scopeRoot.querySelectorAll('svg').forEach((svg) => {
      if (inHandoff(svg) || !inSpecCanvas(svg) || !inProtoStage(svg) || !visible(svg)) return;
      const sr = svg.getBoundingClientRect();
      if (sr.width < 60 && sr.height < 60) return;
      if (svg.closest && svg.closest('.mermaid')) return;
      const texts = Array.from(svg.querySelectorAll('text')).filter((t) => visible(t) && (t.textContent || '').trim().length >= 1);

      const vbAttr = svg.getAttribute('viewBox');
      const parAttr = (svg.getAttribute('preserveAspectRatio') || '').trim().toLowerCase();
      if (vbAttr && parAttr !== 'none' && sr.width >= 160 && !inCatalogVizEl(svg)) {
        const vbParts = vbAttr.trim().split(/[\\s,]+/).map(parseFloat);
        if (vbParts.length === 4 && vbParts[2] > 0 && vbParts[3] > 0) {
          const vbW = vbParts[2], vbH = vbParts[3];
          const scale = Math.min(sr.width / vbW, sr.height / vbH);
          const hasNonScalingStroke = !!svg.querySelector('[vector-effect="non-scaling-stroke"]');
          if ((scale > 1.25 && (texts.length > 0 || !hasNonScalingStroke)) || (scale < 0.70 && texts.length > 0)) {
            const hostViz = svg.closest && svg.closest('[data-viz], [data-hero], .wf-card, .card');
            const label = scopeTag + ((hostViz && (hostViz.getAttribute('data-viz') || hostViz.className)) || svg.getAttribute('class') || 'svg');
            out.svgAudit.svgScaleIssues.push({
              label: String(label).trim().slice(0, 48),
              w: Math.round(sr.width),
              vbW: Math.round(vbW),
              scale: Math.round(scale * 100) / 100
            });
          }
        }
      }

      const shapes = Array.from(svg.querySelectorAll('rect, circle, ellipse, polygon')).filter(visible).map((sh) => {
        const br = sh.getBoundingClientRect();
        const fill = parseRgb(getComputedStyle(sh).fill);
        return { r: br, fill, rawFill: getComputedStyle(sh).fill };
      }).filter((x) => x.fill);

      const tBoxes = texts.map((t) => {
        const br = t.getBoundingClientRect();
        const cs = getComputedStyle(t);
        const fg = parseRgb(cs.fill);
        const txt = (t.textContent || '').trim().slice(0, 20);
        const fs = parseFloat(cs.fontSize) || 12;
        if (fg) {
          const cx = br.x + br.width / 2, cy = br.y + br.height / 2;
          let bg = [255, 255, 255], bgRaw = 'rgb(255, 255, 255)';
          for (let k = shapes.length - 1; k >= 0; k--) {
            const sr2 = shapes[k].r;
            if (cx >= sr2.x && cx <= sr2.x + sr2.width && cy >= sr2.y && cy <= sr2.y + sr2.height) {
              bg = shapes[k].fill;
              bgRaw = shapes[k].rawFill;
              break;
            }
          }
          const ratio = cr(fg, bg);
          const need = fs >= 24 ? 3.0 : 4.5;
          if (ratio < need) {
            out.svgAudit.svgLowContrast.push({ text: scopeTag + txt, fg: cs.fill, bg: bgRaw, ratio: Math.round(ratio * 100) / 100, need });
          }
        }
        return { txt, x: br.x, y: br.y, w: br.width, h: br.height };
      });

      for (let i = 0; i < tBoxes.length; i++) {
        for (let j = i + 1; j < tBoxes.length; j++) {
          const a = tBoxes[i], b = tBoxes[j];
          const ix = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
          const iy = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
          const inter = ix * iy;
          if (inter <= 0) continue;
          const minArea = Math.min(a.w * a.h, b.w * b.h);
          if (minArea > 0 && inter / minArea >= 0.35) {
            out.svgAudit.svgOverlaps.push({ a: scopeTag + a.txt, b: b.txt, pct: Math.round((inter / minArea) * 100) });
          }
        }
      }
    });
  };

  // ── 执行采样：交互原型多态全切面遍历 vs 普通静态文档单次采样 ─────────────
  if (isProtoDoc) {
    const planTabs = Array.from(document.querySelectorAll('.tab[data-tab]'));
    const panels = Array.from(document.querySelectorAll('.panel[id]'));
    if (planTabs.length > 0 && panels.length > 0) {
      // 记录初始激活状态以便采样后无痕还原
      const origPlanIdx = Math.max(0, planTabs.findIndex((t) => t.classList.contains('on')));
      planTabs.forEach((pt) => {
        const pid = pt.getAttribute('data-tab');
        const planCode = pt.getAttribute('data-plan') || pt.textContent.trim();
        const panel = document.getElementById(pid);
        if (!panel) return;
        planTabs.forEach((x) => x.classList.toggle('on', x === pt));
        panels.forEach((p) => p.classList.toggle('on', p === panel));

        const sTabs = Array.from(panel.querySelectorAll('.scene-tab[data-scene-tab]'));
        const scenes = Array.from(panel.querySelectorAll('.scene[data-scene]'));
        const runScene = (sc) => {
          const sid = sc.getAttribute('data-scene') || 'S1';
          const pills = Array.from(sc.querySelectorAll('.step-pill[data-step]'));
          const pages = Array.from(sc.querySelectorAll('.page'));
          const visitActivePages = (stepLabel) => {
            pages.filter((pg) => pg.classList.contains('active') || visible(pg)).forEach((pg) => {
              const pCode = pg.getAttribute('data-page') || '';
              const baseLbl = [planCode, stepLabel || sid, pCode].filter(Boolean).join('·');
              const tabBars = Array.from(pg.querySelectorAll('.tabbar'));
              if (!tabBars.length) {
                collectActiveScope(pg, baseLbl);
              } else {
                const bar = tabBars[0];
                const tBtns = Array.from(bar.querySelectorAll('.tabx'));
                if (!tBtns.length) {
                  collectActiveScope(pg, baseLbl);
                } else {
                  tBtns.forEach((tb) => {
                    try { tb.click(); } catch (_) {}
                    collectActiveScope(pg, baseLbl + '·' + tb.textContent.trim().slice(0, 8));
                  });
                  try { tBtns[0].click(); } catch (_) {}
                }
              }
            });
          };
          if (pills.length > 0) {
            pills.forEach((pill) => {
              try { pill.click(); } catch (_) {
                const stId = pill.getAttribute('data-step');
                pills.forEach((x) => x.classList.toggle('on', x === pill));
                pages.forEach((pg) => pg.classList.toggle('active', pg.getAttribute('data-step') === stId));
              }
              visitActivePages(pill.getAttribute('data-step') || sid);
            });
            try { pills[0].click(); } catch (_) {}
          } else {
            visitActivePages(sid);
          }
        };

        if (sTabs.length > 0 && scenes.length > 0) {
          sTabs.forEach((st) => {
            const targetSid = st.getAttribute('data-scene-tab');
            sTabs.forEach((x) => x.classList.toggle('on', x === st));
            scenes.forEach((sc) => sc.classList.toggle('on', sc.getAttribute('data-scene') === targetSid));
            const activeSc = scenes.find((sc) => sc.getAttribute('data-scene') === targetSid);
            if (activeSc) runScene(activeSc);
          });
          sTabs[0].click && sTabs[0].click();
        } else if (scenes.length > 0) {
          scenes.forEach((sc) => {
            scenes.forEach((x) => x.classList.toggle('on', x === sc));
            runScene(sc);
          });
          scenes.forEach((x, idx) => x.classList.toggle('on', idx === 0));
        } else {
          collectActiveScope(panel, planCode);
        }
      });
      // 还原默认方案
      if (planTabs[origPlanIdx]) {
        try { planTabs[origPlanIdx].click(); } catch (_) {}
      }
    } else {
      collectActiveScope(document, 'proto');
    }
  } else if (isSpecDoc) {
    // 说明书第 7 节支持多子视图 Tab（[data-wf-tab] / [data-wf-pane]）：先采默认切面，再遍历隐藏子 Tab 面板
    collectActiveScope(document, '');
    document.querySelectorAll('.wf-shell, .wf-drawer-overlay').forEach((sh, sIdx) => {
      const wfTabs = Array.from(sh.querySelectorAll('[data-wf-tab]'));
      if (wfTabs.length > 1) {
        wfTabs.slice(1).forEach((btn) => {
          try { btn.click(); } catch (_) {}
          collectActiveScope(sh, 'SpecP' + (sIdx + 1) + '·' + (btn.textContent || '').trim().slice(0, 8));
        });
        try { wfTabs[0].click(); } catch (_) {}
      }
    });
  } else {
    collectActiveScope(document, '');
  }

  return JSON.stringify(out);
})()`;

async function portAlive() {
  return await isPortAlive(PORT);
}

async function listTargets() {
  const res = await fetch(`${BASE}/json/list`);
  if (!res.ok) throw new Error(`CDP /json/list HTTP ${res.status}`);
  return await res.json();
}

function tagged(t) {
  const u = t.url || '';
  return t.type === 'page' && (u.includes('#' + MARK) || u.includes(encodeURIComponent(MARK)) || (t.title || '').includes(MARK));
}

async function findSession() {
  if (!(await portAlive())) return null;
  const all = await listTargets();
  const hit = all.filter(tagged).filter(t => t.webSocketDebuggerUrl);
  return hit.length ? hit[0] : null;
}

function connect(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    ws.addEventListener("open", () => resolve(ws));
    ws.addEventListener("error", () => reject(new Error("CDP WebSocket 连接失败")));
  });
}

function client(ws) {
  let seq = 0;
  const pending = new Map();
  ws.addEventListener("message", (ev) => {
    let msg;
    try { msg = JSON.parse(ev.data); } catch { return; }
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(JSON.stringify(msg.error)));
      else resolve(msg.result);
    }
  });
  return (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fileUrl = (p) => "file://" + path.resolve(p) + "#" + MARK;

async function openSession() {
  for (const method of ["PUT", "GET"]) {
    try {
      const res = await fetch(`${BASE}/json/new?${encodeURIComponent(fileUrl(SESSION_PAGE))}`, { method });
      if (res.ok) {
        const t = await res.json();
        const ws = await connect(t.webSocketDebuggerUrl);
        const send = client(ws);
        await send("Page.enable");
        await send("Page.navigate", { url: fileUrl(SESSION_PAGE) });
        ws.close();
        return t;
      }
    } catch { /* 换下一种 */ }
  }
  throw new Error("无法新建调试页（/json/new）");
}

/** 关闭全部量测会话标签页，以及由本进程自动拉起的临时无头 Chrome */
async function closeSession() {
  let closed = 0;
  if (autoSession) {
    try { await autoSession.close(); } catch { /* 忽略 */ }
    autoSession = null;
    closed++;
  }
  if (await portAlive()) {
    const all = await listTargets();
    const hit = all.filter(tagged);
    for (const t of hit) {
      try { await fetch(`${BASE}/json/close/${t.id}`); closed++; } catch { /* 忽略 */ }
    }
  }
  return closed;
}

/**
 * 量测一份产物（支持本地 HTML 或 http(s):// URL）。
 * 若外部 9222 未开，自动拉起安全无头 Chrome（headless_shell / --use-mock-keychain）并复用至进程结束；
 * 启动失败直接抛错（Fail-Closed，绝不静默返回 null 拿假绿灯）。
 */
async function measure(file, opts = {}) {
  const isUrl = /^https?:\/\//i.test(String(file || ''));
  let targetUrl = file;
  let width = 1440;
  if (!isUrl) {
    const abs = path.resolve(file);
    if (!fs.existsSync(abs)) throw new Error(`文件不存在：${abs}`);
    const html = fs.readFileSync(abs, 'utf8');
    const vp = /data-viewport-width=["'](\d+)["']/i.exec(html);
    width = vp ? Math.max(320, Math.min(2560, parseInt(vp[1], 10))) : 1440;
    targetUrl = fileUrl(abs);
  }

  let wsUrl = null;
  if (await isPortAlive(PORT)) {
    try {
      const target = (await findSession()) || (await openSession());
      wsUrl = target && target.webSocketDebuggerUrl;
    } catch (_) {
      wsUrl = null; // 外部 9222 会话异常或非兼容服务时自动回退自拉起安全无头实例
    }
  }
  if (!wsUrl) {
    if (opts.autoLaunch === false) return null;
    if (!autoSession) {
      const preferPort = process.env.CDP_TRANSPORT === 'port';
      autoSession = await launchHeadless({
        width,
        height: 900,
        timeoutMs: opts.timeout || 8000,
        transport: preferPort ? 'port' : 'pipe',
        port: preferPort && process.env.CDP_PORT ? Number(process.env.CDP_PORT) : 0,
      });
    }
    wsUrl = autoSession.target.webSocketDebuggerUrl;
  }

  const cdp = await connectCdp(wsUrl);
  try {
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false });
    await cdp.send("Page.navigate", { url: targetUrl });
    const deadline = Date.now() + (opts.timeout || 5000);
    for (;;) {
      const { result } = await cdp.send("Runtime.evaluate", { expression: "document.readyState", returnByValue: true });
      if (result && result.value === "complete") break;
      if (Date.now() > deadline) break;
      await sleep(60);
    }
    await sleep(100);
    const { result } = await cdp.send("Runtime.evaluate", {
      expression: MEASURE_JS(BLOCK_SEL, CARD_SEL), returnByValue: true, awaitPromise: false,
    });
    if (!result || typeof result.value !== "string") return null;
    return JSON.parse(result.value);
  } finally {
    cdp.close();
  }
}

module.exports = { measure, portAlive, findSession, closeSession, BLOCK_SEL, CARD_SEL };

if (require.main === module) {
  const a = process.argv[2];
  if (a === "--close") {
    closeSession().then((n) => console.log(`已关闭 ${n} 个量测会话标签页`))
      .catch((e) => { console.error("关闭失败：" + e.message); process.exit(1); });
  } else if (a) {
    measure(a).then((m) => {
      if (!m) { console.error("⚠️ 9222 未开，量测不可用"); process.exit(3); }
      console.log(JSON.stringify(m, null, 2));
    }).catch((e) => { console.error("量测失败：" + e.message); process.exit(1); });
  } else {
    console.error("用法：node tools/visual-measure.js <产物.html> | --close");
    process.exit(2);
  }
}
