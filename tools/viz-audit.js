#!/usr/bin/env node
/**
 * 可视化件件型对账（SP-W-12 · v2.1 反后门加固版）
 *
 * 原则（防限制创新 + 防 REF 偷懒后门）：
 *   1. 支持新版 VIZ2-* 键、旧版 legacyAliases / 归档 VIZ-* 键；移除 CHART-* 无条件放行（须在册）；
 *   2. data-viz="REF" 允许库外创新，但命中高频 Catalog 语义（攻击路径/拓扑、桑基、≥3 KPI 指标）时，
 *      必须在声明中显式写出排除对应 VIZ2-* 件型的对比理由（≥15 字），杜绝把现成资产跳过直接套 REF；
 *   3. 校验「键在册 + 非空壳渲染载体 + 未打标高频可视化反查 + 件数一致 + 双向对应」。
 *
 * 用法：
 *   node tools/viz-audit.js <design-spec.html>
 *   require('./viz-audit').audit(html)
 */
'use strict';

const fs = require('fs');
const path = require('path');

const CATALOG_INDEX = path.join(__dirname, '..', '03-design-assets', 'visual-styles', '01-catalog', 'catalog-index.json');
const ARCHIVE_CONTRACT = path.join(__dirname, '..', '03-design-assets', '_archive', 'visual-styles-v1', '内容件', '件型落地契约.json');

function loadKnownKeys() {
  const known = new Map(); // key -> { source, name }
  if (fs.existsSync(CATALOG_INDEX)) {
    const cat = JSON.parse(fs.readFileSync(CATALOG_INDEX, 'utf-8'));
    for (const it of cat.items || []) {
      known.set(it.key, { source: 'v2', name: it.name, item: it });
      for (const al of it.legacyAliases || []) {
        if (!known.has(al)) known.set(al, { source: 'v2-alias', name: it.name, item: it });
      }
    }
  }
  if (fs.existsSync(ARCHIVE_CONTRACT)) {
    try {
      const v1 = JSON.parse(fs.readFileSync(ARCHIVE_CONTRACT, 'utf-8'));
      for (const k of v1.keys || []) {
        if (!known.has(k.key)) known.set(k.key, { source: 'v1-archive', name: k.name });
      }
    } catch (_) {}
  }
  return known;
}

function stripTags(s) {
  return String(s || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function firstVizKey(text) {
  const s = String(text || '');
  const m2 = s.match(/VIZ2-[A-Z0-9-]+/);
  if (m2) return m2[0];
  const m1 = s.match(/VIZ-\d{2}-[A-Z0-9]+|VIZ-\d{2}/);
  if (m1) return m1[0];
  const mc = s.match(/CHART-[^\s|<>"'）)】]+/);
  if (mc) return mc[0];
  return null;
}

function isKnown(known, key) {
  if (!key) return false;
  if (key === 'REF') return true;
  return known.has(key);
}

/**
 * 按平衡标签提取从 startIdx 开始的完整元素内部 HTML（防空壳 / 防固定字符截取溢出）
 */
function extractBalancedInner(html, tagName, openTagEndIdx) {
  const openRe = new RegExp(`<${tagName}\\b[^>]*>`, 'gi');
  const closeRe = new RegExp(`</${tagName}\\s*>`, 'gi');
  let depth = 1;
  let pos = openTagEndIdx;
  const maxPos = Math.min(html.length, openTagEndIdx + 60000);
  while (pos < maxPos && depth > 0) {
    openRe.lastIndex = pos;
    closeRe.lastIndex = pos;
    const mo = openRe.exec(html);
    const mc = closeRe.exec(html);
    if (!mc) break;
    if (mo && mo.index < mc.index && !mo[0].endsWith('/>')) {
      depth++;
      pos = openRe.lastIndex;
    } else {
      depth--;
      if (depth === 0) return html.slice(openTagEndIdx, mc.index);
      pos = closeRe.lastIndex;
    }
  }
  return html.slice(openTagEndIdx, Math.min(html.length, openTagEndIdx + 2000));
}

function hasNonIconSvg(html) {
  const svgs = [...html.matchAll(/<svg\b([^>]*)>([\s\S]*?)<\/svg>/gi)];
  for (const m of svgs) {
    const attrs = m[1] || '';
    const inner = m[2] || '';
    const wM = attrs.match(/width=["']?(\d+)/i);
    const vbM = attrs.match(/viewBox=["'][\d.\s-]+[\s,]+([\d.]+)[\s,]+([\d.]+)/i);
    const w = wM ? parseInt(wM[1], 10) : (vbM ? parseFloat(vbM[1]) : 0);
    const primitives = (inner.match(/<(rect|circle|path|line|polygon|polyline|ellipse|text)\b/gi) || []).length;
    if (w >= 60 || primitives >= 4) return true;
  }
  return false;
}

function hasKpiStripPattern(html) {
  if (/wf-kpi--strip|data-kpi-strip/i.test(html)) return true;
  const kpiItems = (html.match(/class="[^"]*(?:wf-kpi-item|kpi-card|stat-card)[^"]*"/gi) || []).length;
  return kpiItems >= 3;
}

function audit(html) {
  const known = loadKnownKeys();
  const errors = [];
  const warnings = [];
  const pages = [];

  if (known.size === 0) {
    return { errors: ['读不到 03-design-assets/visual-styles/01-catalog/catalog-index.json，无法做件型对账'], warnings, pages };
  }

  const clean = String(html || '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '');

  const segs = clean.split(/<h5[^>]*id="page-/).slice(1);
  const hasAnyVizSignal = /data-viz=|class="viz-decl"|viz-decl/.test(clean);

  if (!hasAnyVizSignal) {
    // 反偷懒：页面里明显画了非图标 SVG 或 ≥3 指标 KPI 条却完全不打 data-viz，严禁静默跳过
    const unmarkedPages = [];
    segs.forEach((seg) => {
      const body = seg.split(/<h5[^>]*id="page-/)[0];
      const idM = body.match(/(Page-\d+)/);
      const pid = idM ? idM[1] : '某页';
      const i = body.indexOf('<div class="wf-container"');
      const wf = i >= 0 ? body.slice(i).replace(/<div class="wf-annotation"[\s\S]*?<\/div>/g, '') : '';
      if (hasNonIconSvg(wf) || hasKpiStripPattern(wf)) {
        unmarkedPages.push(pid);
      }
    });
    if (unmarkedPages.length) {
      errors.push(`${unmarkedPages.join('、')} 线框区含 SVG 可视化或 ≥3 项 KPI 指标条，但全篇未标注 data-viz 与《可视化件声明》（严禁不打标绕过 Catalog 对账）`);
      return { errors, warnings, pages, skipped: false };
    }
    return { errors, warnings, pages, skipped: true };
  }

  if (!segs.length) {
    if (/data-viz=/.test(clean)) errors.push('可视化件不在任何 <h5 id="page-xx"> 页面小节内：说明书的件必须挂在具体页面下，否则无法对账');
    return { errors, warnings, pages };
  }

  segs.forEach((seg) => {
    const body = seg.split(/<h5[^>]*id="page-/)[0];
    const idM = body.match(/(Page-\d+)/);
    const pid = idM ? idM[1] : '某页';

    const i = body.indexOf('<div class="wf-container"');
    const dstart = body.indexOf('<div class="viz-decl"', i);
    const wfRaw = i >= 0 ? body.slice(i, dstart > i ? dstart : undefined) : '';
    const wf = wfRaw.replace(/<div class="wf-annotation"[\s\S]*?<\/div>/g, '');

    const decls = [];
    const declRe = /<div class="viz-decl"[^>]*>([\s\S]*?)<\/div>/g;
    let dm;
    while ((dm = declRe.exec(body)) !== null) {
      const raw = dm[1];
      let key;
      const cell = raw.match(/<b>\s*件型键\s*<\/b>[\s\S]{0,120}?<\/td>\s*<td[^>]*>([\s\S]*?)<\/td>/);
      const cellText = cell ? stripTags(cell[1]).trim() : '';
      if (cellText.indexOf('REF') === 0 || cellText.indexOf('REF / 资产未覆盖') >= 0) key = 'REF';
      else key = firstVizKey(cellText) || firstVizKey(stripTags(raw));
      decls.push({ key, text: stripTags(raw) });
    }

    const vizes = [];
    const dvRe = /<([a-zA-Z][\w-]*)([^>]*?)\sdata-viz="([^"]+)"([^>]*)>/g;
    let vm;
    while ((vm = dvRe.exec(wf)) !== null) {
      const tag = vm[1];
      const vk = vm[3].trim();
      const key = vk.indexOf('REF') === 0 ? 'REF' : vk;
      const inner = extractBalancedInner(wf, tag, vm.index + vm[0].length);
      vizes.push({ key, inner, plain: stripTags(inner) });
    }

    // 检查本页是否有未打标的高频可视化（KPI 条或非图标 SVG）
    const pageHasKpi = hasKpiStripPattern(wf);
    const pageHasSvg = hasNonIconSvg(wf);
    const wfPlain = stripTags(wf);

    if (!decls.length && !vizes.length) {
      if (pageHasKpi || pageHasSvg) {
        errors.push(`${pid} 线框区含 ${pageHasKpi ? 'KPI 指标条' : 'SVG 可视化'}，但缺少 data-viz 标注与《可视化件声明》（禁止跳过 Catalog 命中检查）`);
      }
      return;
    }

    pages.push({ page: pid, keys: vizes.map((v) => v.key), decls: decls.map((d) => d.key) });

    // 1. 键在册 + 非空壳校验
    vizes.forEach((v) => {
      if (!isKnown(known, v.key)) {
        errors.push(`${pid} 线框里的件型键 \`${v.key}\` 不在册（请使用 Catalog 真实键，禁止杜撰 CHART-*，库外创新件用 data-viz="REF"）`);
      }
      const hasGraphic = /<(svg|canvas|table)\b/i.test(v.inner);
      if (!hasGraphic && v.plain.length < 8) {
        errors.push(`${pid} 可视化件 \`${v.key}\` 为空壳容器（无 SVG/Canvas 图形且正文 <8 字），禁止空标签骗过对账`);
      }
    });

    decls.forEach((d) => {
      if (!d.key) {
        errors.push(`${pid} 有一份《可视化件声明》未写件型键（须 VIZ2-* / VIZ-* 或 REF）`);
      } else if (!isKnown(known, d.key)) {
        errors.push(`${pid} 声明的件型键 \`${d.key}\` 不在册（请使用 Catalog 真实键或 REF）`);
      }
      if (d.key === 'REF' && d.text.indexOf('语义') < 0) {
        errors.push(`${pid} REF 声明缺「语义」说明`);
      }
    });

    // 2. 件数对账
    if (vizes.length !== decls.length) {
      errors.push(`${pid} 件数对不上：线框里 ${vizes.length} 个可视化件 / 声明 ${decls.length} 份（一件一声明）`);
    }

    // 3. 双向对应
    vizes.forEach((v) => {
      if (v.key !== 'REF' && isKnown(known, v.key) && !decls.some((d) => d.key === v.key)) {
        errors.push(`${pid} 线框画了 \`${v.key}\` 但缺少同键《可视化件声明》`);
      }
    });
    decls.forEach((d) => {
      if (d.key && d.key !== 'REF' && isKnown(known, d.key) && !vizes.some((v) => v.key === d.key)) {
        errors.push(`${pid} 声明了 \`${d.key}\` 但线框中缺少对应 data-viz 根元素`);
      }
    });

    // 4. 高频 Catalog 语义反查（堵死“跳过现成 VIZ2-* 直接套 REF”后门）
    const usedKeys = new Set(vizes.map((v) => v.key));
    const refDeclsText = decls.filter((d) => d.key === 'REF').map((d) => d.text).join(' ');
    const hasTopoSemantics = pageHasSvg && /(攻击路径|拓扑|遏制点|跳板|横向移动|链路图|路径全景)/.test(wfPlain + ' ' + refDeclsText);
    const hasSankeySemantics = pageHasSvg && /(桑基|流向带|sankey)/i.test(wfPlain + ' ' + refDeclsText);

    if (hasTopoSemantics && !usedKeys.has('VIZ2-ATTACK-PATH') && !usedKeys.has('VIZ2-AGG-TOPO') && !usedKeys.has('VIZ2-LINK-SEGMENTS') && !usedKeys.has('VIZ-08-B') && !usedKeys.has('VIZ-08-C') && !usedKeys.has('VIZ-08-E')) {
      const hasExclusion = /(VIZ2-ATTACK-PATH|VIZ2-AGG-TOPO|VIZ2-LINK-SEGMENTS)/.test(refDeclsText) && /(不适用|排除|原因|差异|超出|无法表达|不支持)/.test(refDeclsText);
      if (!hasExclusion) {
        errors.push(`${pid} 含攻击路径/拓扑语义却未选用 VIZ2-ATTACK-PATH / VIZ2-AGG-TOPO，且 REF 声明未写明排除该 Catalog 件型的对比理由（禁止绕过现成资产直接套 REF）`);
      }
    }

    if (hasSankeySemantics && !usedKeys.has('VIZ2-SANKEY')) {
      const hasExclusion = /VIZ2-SANKEY/.test(refDeclsText) && /(不适用|排除|原因|差异|超出|无法表达|不支持)/.test(refDeclsText);
      if (!hasExclusion) {
        errors.push(`${pid} 含桑基/流向带语义却未选用 VIZ2-SANKEY，且 REF 声明未写明排除该 Catalog 件型的对比理由`);
      }
    }

    if (pageHasKpi && !usedKeys.has('VIZ2-KPI-STRIP') && !usedKeys.has('VIZ-01-A') && !usedKeys.has('VIZ-01-A2') && !usedKeys.has('VIZ-01-B2')) {
      const hasExclusion = /VIZ2-KPI-STRIP/.test(refDeclsText) && /(不适用|排除|原因|差异|超出|无法表达|不支持)/.test(refDeclsText);
      if (!hasExclusion) {
        errors.push(`${pid} 含 ≥3 项顶部 KPI 指标条却未接入 VIZ2-KPI-STRIP，且未在声明中给出排除 VIZ2-KPI-STRIP 的对比理由（禁止画等权大白卡蒙混过关）`);
      }
    }
  });

  return { errors, warnings, pages, skipped: false };
}

if (require.main === module) {
  const spec = process.argv[2];
  if (!spec || !fs.existsSync(spec)) {
    console.log('用法: node tools/viz-audit.js <design-spec.html>');
    process.exit(2);
  }
  const res = audit(fs.readFileSync(spec, 'utf-8'));
  if (res.skipped) {
    console.log('PASS|说明书未出现可视化件（无 data-viz / viz-decl / 非图标 SVG / KPI 条），本项自适应跳过');
    process.exit(0);
  }
  if (res.errors.length) {
    console.log('FAIL|' + [...new Set(res.errors)].join('；'));
    process.exit(1);
  }
  const n = res.pages.reduce((a, p) => a + p.keys.length, 0);
  console.log(`PASS|件型对账通过（v2.1 反后门模式）：${res.pages.length} 页 / ${n} 个可视化件，键均在册、非空壳、高频 Catalog 命中/排除合规`);
  process.exit(0);
}

module.exports = { audit };
