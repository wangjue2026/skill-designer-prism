#!/usr/bin/env node
/**
 * 可视化件件型与变体型号真身对账（SP-W-12 · v2.2 变体寻址 + 真身指纹防假冒版）
 *
 * 原则（防限制创新 + 防 REF 偷懒后门 + 保 Catalog 真还原）：
 *   1. 支持新版 VIZ2-* 键（含 #VARIANT 型号或 data-viz-variant 属性）、旧版 legacyAliases / 归档 VIZ-* 键；
 *   2. 多变体 VIZ2-* 件型（variants.length > 1）必须在线框与《可视化件声明》中明确指定变体型号（如 VIZ2-KPI-STRIP#E），严禁含糊只写大类键；
 *   3. 真身指纹防假冒：声明了 VIZ2-* 在册件型，容器内部必须包含 catalog-index.json 登记的对应变体真源类名指纹（严禁挂羊头用 .wf-card 手糊冒充）；
 *   4. 若存在 #spec-contract，同步核验 vizKeys 与正文实际使用的 VIZ2-* 变体型号一致；
 *   5. data-viz="REF" 允许库外创新，但命中高频 Catalog 语义（攻击路径/拓扑、桑基、≥3 KPI 指标）时须显式写出排除理由。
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
  const known = new Map(); // baseKey -> { source, name, item }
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

function parseKeyAndVariant(rawKey, attrVariant) {
  const s = String(rawKey || '').trim();
  if (/^REF\b/i.test(s)) return { key: 'REF', variant: '' };
  const idx = s.indexOf('#');
  const key = idx >= 0 ? s.slice(0, idx).trim() : s;
  const v = (attrVariant || (idx >= 0 ? s.slice(idx + 1).trim() : '')).toUpperCase();
  return { key, variant: v };
}

function firstVizKeyAndVariant(text, openTagAttrs) {
  const s = String(text || '');
  const attrKeyM = String(openTagAttrs || '').match(/data-decl-viz=["']([^"']+)["']/i);
  const attrVarM = String(openTagAttrs || '').match(/data-decl-variant=["']([^"']+)["']/i);
  if (attrKeyM) {
    return parseKeyAndVariant(attrKeyM[1], attrVarM ? attrVarM[1] : '');
  }
  const m2Var = s.match(/(VIZ2-[A-Z0-9-]+)#([A-Z0-9_-]+)/i);
  if (m2Var) return { key: m2Var[1].toUpperCase(), variant: m2Var[2].toUpperCase() };
  const m2 = s.match(/VIZ2-[A-Z0-9-]+/);
  if (m2) {
    const explicitVar = s.match(/选用变体(?:型号)?\s*[｜|:：]?\s*(?:VIZ2-[A-Z0-9-]+#)?([A-Z0-9_-]+)/i);
    return { key: m2[0], variant: explicitVar ? explicitVar[1].toUpperCase() : '' };
  }
  const m1 = s.match(/VIZ-\d{2}-[A-Z0-9]+|VIZ-\d{2}/);
  if (m1) return { key: m1[0], variant: '' };
  const mc = s.match(/CHART-[^\s|<>"'）)】]+/);
  if (mc) return { key: mc[0], variant: '' };
  return { key: null, variant: '' };
}

function isKnown(known, key) {
  if (!key) return false;
  if (key === 'REF') return true;
  return known.has(key);
}

function extractBalancedInner(html, tagName, openTagEndIdx) {
  const openRe = new RegExp(`<${tagName}\\b[^>]*>`, 'gi');
  const closeRe = new RegExp(`</${tagName}\\s*>`, 'gi');
  let depth = 1;
  let pos = openTagEndIdx;
  const maxPos = Math.min(html.length, openTagEndIdx + 80000);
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

function extractSpecContract(rawHtml) {
  const m = String(rawHtml || '').match(/<script[^>]*id=["']spec-contract["'][^>]*>([\s\S]*?)<\/script>/i);
  if (!m) return null;
  try { return JSON.parse(m[1]); } catch { return null; }
}

function audit(html) {
  const known = loadKnownKeys();
  const errors = [];
  const warnings = [];
  const pages = [];

  if (known.size === 0) {
    return { errors: ['读不到 03-design-assets/visual-styles/01-catalog/catalog-index.json，无法做件型对账'], warnings, pages };
  }

  const specContract = extractSpecContract(html);
  const clean = String(html || '')
    .replace(/<details[^>]*class="[^"]*sketch-fold[^"]*"[\s\S]*?<\/details>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '');

  const segs = clean.split(/<h5[^>]*id="page-/).slice(1);
  const hasAnyVizSignal = /data-viz=|class="viz-decl"|viz-decl/.test(clean);

  if (!hasAnyVizSignal) {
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
      return { errors, warnings, pages, usedVariantKeys: [], skipped: false };
    }
    return { errors, warnings, pages, usedVariantKeys: [], skipped: true };
  }

  if (!segs.length) {
    if (/data-viz=/.test(clean)) errors.push('可视化件不在任何 <h5 id="page-xx"> 页面小节内：说明书的件必须挂在具体页面下，否则无法对账');
    return { errors, warnings, pages };
  }

  const allUsedVariantKeys = new Set();

  segs.forEach((seg) => {
    const body = seg.split(/<h5[^>]*id="page-/)[0];
    const idM = body.match(/(Page-\d+)/);
    const pid = idM ? idM[1] : '某页';

    const i = body.indexOf('<div class="wf-container"');
    const dstart = body.indexOf('<div class="viz-decl"', i);
    const wfRaw = i >= 0 ? body.slice(i, dstart > i ? dstart : undefined) : '';
    const wf = wfRaw.replace(/<div class="wf-annotation"[\s\S]*?<\/div>/g, '');

    let mappingScope = '';
    const mStart = body.search(/映射清单/);
    if (mStart >= 0) {
      const mTbl = body.slice(mStart).match(/<table[\s\S]*?<\/table>/i);
      if (mTbl) mappingScope = mTbl[0];
    }

    const decls = [];
    const declRe = /<div class="viz-decl"([^>]*)>/g;
    let dm;
    while ((dm = declRe.exec(body)) !== null) {
      const openAttrs = dm[1] || '';
      const raw = extractBalancedInner(body, 'div', dm.index + dm[0].length);
      const plain = stripTags(raw);
      let key = null;
      let variant = '';
      const cell = raw.match(/<b>\s*件型键\s*<\/b>[\s\S]{0,120}?<\/td>\s*<td[^>]*>([\s\S]*?)<\/td>/);
      const cellText = cell ? stripTags(cell[1]).trim() : '';
      if (cellText.indexOf('REF') === 0 || cellText.indexOf('REF / 资产未覆盖') >= 0 || /\|\s*件型键\s*\|\s*`?REF\b/.test(raw)) {
        key = 'REF';
      } else {
        const parsed = firstVizKeyAndVariant(plain, openAttrs);
        if (cellText) {
          const fromCell = firstVizKeyAndVariant(cellText + ' ' + plain, openAttrs);
          key = fromCell.key || parsed.key;
          variant = fromCell.variant || parsed.variant;
        } else {
          key = parsed.key;
          variant = parsed.variant;
        }
      }
      decls.push({ key, variant, text: plain, raw });
    }

    const vizes = [];
    const dvRe = /<([a-zA-Z][\w-]*)([^>]*?)\sdata-viz="([^"]+)"([^>]*)>/g;
    let vm;
    while ((vm = dvRe.exec(wf)) !== null) {
      const tag = vm[1];
      const allAttrs = (vm[2] || '') + ' ' + (vm[4] || '');
      const varAttrM = allAttrs.match(/data-viz-variant=["']([^"']+)["']/i);
      const { key, variant } = parseKeyAndVariant(vm[3], varAttrM ? varAttrM[1] : '');
      const inner = extractBalancedInner(wf, tag, vm.index + vm[0].length);
      vizes.push({ key, variant, inner, plain: stripTags(inner) });
    }

    const pageHasKpi = hasKpiStripPattern(wf);
    const pageHasSvg = hasNonIconSvg(wf);
    const wfPlain = stripTags(wf);

    if (!decls.length && !vizes.length) {
      if (pageHasKpi || pageHasSvg) {
        errors.push(`${pid} 线框区含 ${pageHasKpi ? 'KPI 指标条' : 'SVG 可视化'}，但缺少 data-viz 标注与《可视化件声明》（禁止跳过 Catalog 命中检查）`);
      }
      return;
    }

    pages.push({
      page: pid,
      keys: vizes.map((v) => (v.variant ? `${v.key}#${v.variant}` : v.key)),
      decls: decls.map((d) => (d.variant ? `${d.key}#${d.variant}` : d.key)),
    });

    // 1. 键在册 + 非空壳 + 变体型号 + 真身指纹校验
    vizes.forEach((v) => {
      if (!isKnown(known, v.key)) {
        errors.push(`${pid} 线框里的件型键 \`${v.key}\` 不在册（请使用 Catalog 真实键，禁止杜撰 CHART-*，库外创新件用 data-viz="REF"）`);
        return;
      }
      const hasGraphic = /<(svg|canvas|table)\b/i.test(v.inner);
      if (!hasGraphic && v.plain.length < 8) {
        errors.push(`${pid} 可视化件 \`${v.key}\` 为空壳容器（无 SVG/Canvas 图形且正文 <8 字），禁止空标签骗过对账`);
        return;
      }

      const info = known.get(v.key);
      if (info && info.source === 'v2' && info.item) {
        const item = info.item;
        const variants = item.variants || [];
        let targetVar = null;
        if (variants.length > 1) {
          if (!v.variant) {
            errors.push(`${pid} 使用多变体件型 \`${v.key}\` 时未标注 data-viz-variant 型号（可选：${variants.map((x) => `${v.key}#${x.id}`).join(' / ')}）`);
          } else {
            targetVar = variants.find((x) => x.id.toUpperCase() === v.variant);
            if (!targetVar) {
              errors.push(`${pid} 标注的变体型号 \`${v.key}#${v.variant}\` 不存在（合法变体：${variants.map((x) => x.id).join('/')}）`);
            }
          }
        } else if (variants.length === 1) {
          targetVar = variants[0];
          if (v.variant && v.variant !== targetVar.id.toUpperCase()) {
            errors.push(`${pid} 标注的变体型号 \`${v.key}#${v.variant}\` 不存在（单形态件仅支持 #${targetVar.id}）`);
          }
        }

        const resolvedVar = targetVar || variants.find((x) => x.id === item.defaultVariant) || variants[0];
        const fullId = resolvedVar ? `${v.key}#${resolvedVar.id}` : v.key;
        allUsedVariantKeys.add(fullId);

        // 真身结构特征类名指纹防假冒校验
        if (resolvedVar && Array.isArray(resolvedVar.fingerprints) && resolvedVar.fingerprints.length) {
          const hitFp = resolvedVar.fingerprints.some((fp) => v.inner.indexOf(fp) >= 0);
          if (!hitFp) {
            errors.push(`${pid} 假冒 Catalog 资产：声明了 \`${fullId}\`，但容器内未检出真源特征结构类（需含 ${resolvedVar.fingerprints.join(' / ')} 之一），严禁用手绘 .wf-* 简陋盒冒充！请运行 \`node tools/viz-ref.js "${fullId}" --embed\` 取码还原`);
          }
        }

        // 本页映射清单同步校验（多变体资产须在映射清单写出 KEY#VARIANT，确保四处一致）
        if (mappingScope && variants.length > 1 && resolvedVar) {
          const mapUpper = mappingScope.toUpperCase();
          if (mapUpper.indexOf(fullId.toUpperCase()) < 0) {
            errors.push(`${pid} 映射清单未同步写明多变体可视化型号 \`${fullId}\`（须在线框 data-viz-variant、映射清单、《可视化件声明》与 #spec-contract 四处一致）`);
          }
        }
      }
    });

    decls.forEach((d) => {
      if (!d.key) {
        errors.push(`${pid} 有一份《可视化件声明》未写件型键（须 VIZ2-* / VIZ-* 或 REF）`);
        return;
      }
      if (!isKnown(known, d.key)) {
        errors.push(`${pid} 声明的件型键 \`${d.key}\` 不在册（请使用 Catalog 真实键或 REF）`);
        return;
      }
      if (/^\s*\|\s*件型\s*\|/m.test(d.raw) && !/<table\b/i.test(d.raw)) {
        errors.push(`${pid}《可视化件声明》直接裸写了 Markdown 竖线语法而非 HTML <table>（请用 \`node tools/viz-decl.js "${d.key}#<变体>"\` 生成标准表格）`);
      }
      if (d.key === 'REF' && d.text.indexOf('语义') < 0) {
        errors.push(`${pid} REF 声明缺「语义」说明`);
      }
      const info = known.get(d.key);
      if (info && info.source === 'v2' && info.item && (info.item.variants || []).length > 1 && !d.variant) {
        errors.push(`${pid}《可视化件声明》引用多变体件型 \`${d.key}\` 时未写明具体变体型号（如 \`${d.key}#${info.item.defaultVariant}\`，请用 viz-decl.js 生成）`);
      }
    });

    // 2. 件数对账
    if (vizes.length !== decls.length) {
      errors.push(`${pid} 件数对不上：线框里 ${vizes.length} 个可视化件 / 声明 ${decls.length} 份（一件一声明）`);
    }

    // 3. 双向对应（含变体型号一致性）
    vizes.forEach((v) => {
      if (v.key !== 'REF' && isKnown(known, v.key)) {
        const matched = decls.find((d) => d.key === v.key && (!v.variant || !d.variant || d.variant === v.variant));
        if (!matched) {
          const label = v.variant ? `${v.key}#${v.variant}` : v.key;
          errors.push(`${pid} 线框画了 \`${label}\` 但缺少同键同变体《可视化件声明》`);
        }
      }
    });
    decls.forEach((d) => {
      if (d.key && d.key !== 'REF' && isKnown(known, d.key)) {
        const matched = vizes.find((v) => v.key === d.key && (!d.variant || !v.variant || v.variant === d.variant));
        if (!matched) {
          const label = d.variant ? `${d.key}#${d.variant}` : d.key;
          errors.push(`${pid} 声明了 \`${label}\` 但线框中缺少对应 data-viz / data-viz-variant 根元素`);
        }
      }
    });

    // 4. 高频 Catalog 语义反查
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

  // 5. 若存在机读契约 #spec-contract，校验 vizKeys 与正文使用的 VIZ2-* 变体键同步
  if (specContract && Array.isArray(specContract.vizKeys) && allUsedVariantKeys.size > 0) {
    const contractSet = new Set(specContract.vizKeys.map((k) => String(k || '').trim().toUpperCase()));
    for (const fullKey of allUsedVariantKeys) {
      const baseKey = fullKey.split('#')[0];
      const info = known.get(baseKey);
      const isMulti = info && info.item && (info.item.variants || []).length > 1;
      if (isMulti) {
        if (!contractSet.has(fullKey.toUpperCase())) {
          errors.push(`机读契约 #spec-contract.vizKeys 未同步登记具体变体型号 \`${fullKey}\`（多变体资产必须精确到 #VARIANT 传给 Part3 Demo）`);
        }
      } else if (!contractSet.has(fullKey.toUpperCase()) && !contractSet.has(baseKey.toUpperCase())) {
        errors.push(`机读契约 #spec-contract.vizKeys 漏记正文已使用的可视化资产 \`${fullKey}\``);
      }
    }
  }

  return { errors, warnings, pages, usedVariantKeys: [...allUsedVariantKeys], skipped: false };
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
  console.log(`PASS|件型与变体真身对账通过（v2.2）：${res.pages.length} 页 / ${n} 个可视化件，键与 #VARIANT 在册、真源特征指纹命中`);
  process.exit(0);
}

module.exports = { audit };
