#!/usr/bin/env node
/**
 * 可视化件件型对账（SP-W-12 · v2.0 轻量兼容版）
 *
 * 原则（防限制创新三道护栏）：
 *   1. 支持新版 VIZ2-* 键、旧版 legacyAliases / 归档 VIZ-* 键、CHART-* 键；
 *   2. data-viz="REF"（库外自创可视化）为一等公民，零惩罚、零强制映射，仅校验是否写明「语义」；
 *   3. 核心校验「键在册 + 件数一致（一件一声明）+ 双向对应」，取消旧版过重的三向线框节号核对。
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
  // 兼容历史 _output/ 说明书里已使用的归档 v1 键，防止旧项目回归断裂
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
  return String(s || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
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
  if (key.startsWith('CHART-')) return true;
  return known.has(key);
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

  const hasAnyVizSignal = /data-viz=|class="viz-decl"|viz-decl/.test(clean);
  if (!hasAnyVizSignal) {
    return { errors, warnings, pages, skipped: true };
  }

  const segs = clean.split(/<h5[^>]*id="page-/).slice(1);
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
      const vk = vm[3].trim();
      vizes.push({ key: vk.indexOf('REF') === 0 ? 'REF' : vk });
    }

    if (!decls.length && !vizes.length) return;

    pages.push({ page: pid, keys: vizes.map((v) => v.key), decls: decls.map((d) => d.key) });

    // 1. 键在册（REF 一等公民零惩罚）
    vizes.forEach((v) => {
      if (!isKnown(known, v.key)) {
        errors.push(`${pid} 线框里的件型键 \`${v.key}\` 不在册（请使用 v2 Catalog 键，或库外创新件改用 data-viz="REF"）`);
      }
    });
    decls.forEach((d) => {
      if (!d.key) {
        errors.push(`${pid} 有一份《可视化件声明》未写件型键（须 VIZ2-* / VIZ-* / CHART-* 或 REF）`);
      } else if (!isKnown(known, d.key)) {
        errors.push(`${pid} 声明的件型键 \`${d.key}\` 不在册（请使用 v2 Catalog 键或 REF）`);
      }
      if (d.key === 'REF' && d.text.indexOf('语义') < 0) {
        errors.push(`${pid} REF 声明缺「语义」说明（写清业务视觉语义即可，零强制套模）`);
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
    console.log('PASS|说明书未出现可视化件（无 data-viz / viz-decl），本项自适应跳过');
    process.exit(0);
  }
  if (res.errors.length) {
    console.log('FAIL|' + [...new Set(res.errors)].join('；'));
    process.exit(1);
  }
  const n = res.pages.reduce((a, p) => a + p.keys.length, 0);
  console.log(`PASS|件型对账通过（v2 轻量兼容模式）：${res.pages.length} 页 / ${n} 个可视化件，键均在册、件数一致、REF 创新轨放行`);
  process.exit(0);
}

module.exports = { audit };
