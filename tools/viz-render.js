#!/usr/bin/env node
/**
 * 可视化件还原包渲染器（v2.1 · 支持 VIZ2-KEY#VARIANT 变体寻址与旧键映射）
 *
 * 用法：
 *   node tools/viz-render.js "VIZ2-KPI-STRIP#E"   # 打印指定变体还原包
 *   node tools/viz-render.js VIZ2-KPI-STRIP       # 打印默认变体及全家族列表
 *   node tools/viz-render.js VIZ-01-A             # 旧键自动映射至新版单件与对应变体
 *   node tools/viz-render.js VIZ2-KPI-STRIP --json
 *   node tools/viz-render.js --list
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { resolveItem } = require('./viz-ref');

const VS_DIR = path.join(__dirname, '..', '03-design-assets', 'visual-styles');
const CATALOG_DIR = path.join(VS_DIR, '01-catalog');
const INDEX_FILE = path.join(CATALOG_DIR, 'catalog-index.json');
const FOUNDATION_FILE = path.join(VS_DIR, '00-foundation', 'viz-overlay-tokens.json');

function load() {
  const catalog = JSON.parse(fs.readFileSync(INDEX_FILE, 'utf-8'));
  const foundation = JSON.parse(fs.readFileSync(FOUNDATION_FILE, 'utf-8'));
  const byKey = {};
  for (const it of catalog.items || []) {
    byKey[it.key] = it;
    for (const al of it.legacyAliases || []) {
      if (!byKey[al]) byKey[al] = it;
    }
  }
  return { catalog, foundation, byKey };
}

function styleLine(item) {
  return [
    '现代精密 B 端风（v2.1 · 复用 global-styles + 00-foundation）',
    '画布 #F2F5F9 ／ 主卡 #FFFFFF（无硬边框，轻投影 0 2px 10px rgba(15,23,42,0.035)）／ 内嵌浅灰 #F7F9FC',
    '主色 #1C6EFF ／ 语义色 安全 #12A679 · 中低危 #FDAA1D · 中危 #FA721B · 高危 #CF171D · 失陷 #82010E ／ 动效 150ms/220ms',
    '单件代码真源：03-design-assets/visual-styles/01-catalog/' + item.template,
  ].join(' ｜ ');
}

function domTree(item, variant) {
  const vid = (variant && variant.id) || item.defaultVariant || 'DEFAULT';
  return `<div class="viz-embed" data-viz="${item.key}" data-viz-variant="${vid}">\n  <!-- 预渲染单变体 DOM 与隔离 CSS 取自：node tools/viz-ref.js "${item.key}#${vid}" --embed -->\n</div>`;
}

function geoLine(item) {
  return `规格卡 01-catalog/${item.spec} ｜ 样板 01-catalog/${item.template}` + (item.engine ? ` ｜ 引擎 ${item.engine}` : '');
}

function render(item, variant, queryKey) {
  const vid = (variant && variant.id) || item.defaultVariant || 'DEFAULT';
  const fullKey = `${item.key}#${vid}`;
  const specPath = path.join(CATALOG_DIR, item.spec);
  const specText = fs.existsSync(specPath) ? fs.readFileSync(specPath, 'utf-8').trim() : '';
  const out = [];
  out.push(`[${fullKey}] ${item.name} · 变体 ${vid}（${variant ? variant.name : ''}）` + (queryKey && !queryKey.startsWith(item.key) ? `（由旧键 ${queryKey} 映射）` : ''));
  out.push(`适用场景：${(item.scenarios || []).join(' / ')} ｜ 当前变体适用判据：${variant ? variant.whenToUse : '默认标准形态'} ｜ 四态：${(item.states || []).join(' / ')}`);
  if ((item.variants || []).length > 1) {
    out.push('可选变体清单：' + item.variants.map((v) => `${item.key}#${v.id}(${v.name})`).join(' ／ '));
  }
  out.push('');
  out.push('① 结构与无损嵌入入口（单变体预渲染真源）');
  out.push(domTree(item, variant));
  out.push(`取码嵌入命令：node tools/viz-ref.js "${fullKey}" --embed`);
  out.push(`生成声明命令：node tools/viz-decl.js "${fullKey}"`);
  out.push('');
  out.push('② 风格规范（可直接粘入《可视化件声明·风格规范》）');
  out.push(styleLine(item));
  out.push('');
  out.push('③ 规格卡要点（01-catalog/' + item.spec + '）');
  out.push(specText);
  out.push('');
  out.push('④ 溯源');
  out.push(geoLine(item));
  return out.join('\n');
}

function main() {
  const args = process.argv.slice(2);
  const { catalog } = load();

  if (args[0] === '--list') {
    for (const it of catalog.items || []) {
      const aliases = (it.legacyAliases || []).join(', ') || '—';
      console.log(`${it.key}\t${it.category}\t${it.name}\t[默认: #${it.defaultVariant || 'DEFAULT'} | 旧键: ${aliases}]`);
      for (const v of it.variants || []) {
        console.log(`    ├─ ${it.key}#${v.id}\t${v.name} —— ${v.whenToUse}`);
      }
    }
    return;
  }

  const rawKey = args.find((a) => !a.startsWith('--'));
  if (!rawKey) {
    console.error('用法: node tools/viz-render.js <VIZ2-KEY[#VARIANT] | VIZ-xx> [--json] | --list');
    process.exit(2);
  }
  const resolved = resolveItem(catalog, rawKey);
  if (!resolved) {
    console.error(`键不在 v2 Catalog：${rawKey}（用 --list 查看在册键及 #VARIANT；库外自创可视化请走 data-viz="REF" 一等公民通道）`);
    process.exit(1);
  }
  if (resolved.error) {
    console.error(resolved.error);
    process.exit(1);
  }
  if (args.includes('--json')) {
    console.log(JSON.stringify({ item: resolved.item, variant: resolved.variant }, null, 2));
    return;
  }
  console.log(render(resolved.item, resolved.variant, rawKey));
}

if (require.main === module) main();
module.exports = { load, render, styleLine, domTree, geoLine };
