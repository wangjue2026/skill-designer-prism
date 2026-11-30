#!/usr/bin/env node
/**
 * 可视化件参考实现抽取器（v2.0 · 支持 VIZ2-* 新键与 legacyAliases 旧键双轨查询）
 *
 * 用法：
 *   node tools/viz-ref.js VIZ2-KPI-STRIP       # 抽取新版单件规格 + 样式 + DOM
 *   node tools/viz-ref.js VIZ-01-A2            # 自动映射旧键到对应新版单件
 *   node tools/viz-ref.js VIZ2-OBJ-HEADER --html
 *   node tools/viz-ref.js VIZ2-OBJ-HEADER --css
 *   node tools/viz-ref.js --list               # 列出全部 v2 单件及兼容旧键
 *   node tools/viz-ref.js --check              # 校验索引与单件 HTML 完整性
 */
'use strict';

const fs = require('fs');
const path = require('path');

const CATALOG_DIR = path.join(__dirname, '..', '03-design-assets', 'visual-styles', '01-catalog');
const INDEX_FILE = path.join(CATALOG_DIR, 'catalog-index.json');
const ARCHIVE_REF_DIR = path.join(__dirname, '..', '03-design-assets', '_archive', 'visual-styles-v1', '内容件', '参考实现');

function loadCatalog() {
  return JSON.parse(fs.readFileSync(INDEX_FILE, 'utf-8'));
}

function resolveItem(catalog, queryKey) {
  const items = catalog.items || [];
  let hit = items.find((it) => it.key === queryKey);
  if (hit) return { item: hit, viaAlias: false };
  hit = items.find((it) => Array.isArray(it.legacyAliases) && it.legacyAliases.includes(queryKey));
  if (hit) return { item: hit, viaAlias: true };
  return null;
}

function styleOf(html) {
  const out = [];
  const re = /<style[^>]*>([\s\S]*?)<\/style>/gi;
  let m;
  while ((m = re.exec(html)) !== null) out.push(m[1].trim());
  return out.join('\n');
}

function elementOf(html, key) {
  const re = new RegExp('<div[^>]*\\bdata-viz="' + key + '"', 'g');
  const m = re.exec(html);
  if (!m) return null;
  const start = m.index;
  const tagRe = /<div\b|<\/div>/g;
  tagRe.lastIndex = start;
  let depth = 0;
  let mm;
  while ((mm = tagRe.exec(html)) !== null) {
    if (mm[0] === '</div>') {
      depth -= 1;
      if (depth === 0) return html.slice(start, mm.index + 6);
    } else {
      depth += 1;
    }
  }
  return null;
}

function check() {
  const catalog = loadCatalog();
  const errs = [];
  for (const it of catalog.items || []) {
    const htmlPath = path.join(CATALOG_DIR, it.template);
    const specPath = path.join(CATALOG_DIR, it.spec);
    if (!fs.existsSync(specPath)) errs.push(`${it.key} 缺规格卡：${it.spec}`);
    if (!fs.existsSync(htmlPath)) { errs.push(`${it.key} 缺样板：${it.template}`); continue; }
    const html = fs.readFileSync(htmlPath, 'utf-8');
    if (!elementOf(html, it.key)) errs.push(`${it.key} 样板缺少 data-viz="${it.key}" 根元素`);
  }
  if (errs.length) {
    console.log('FAIL|' + errs.join('；'));
    process.exit(1);
  }
  console.log(`PASS|v2 参考实现索引对账通过：${catalog.items.length} 组单件，规格卡与样板根元素均在位`);
}

function main() {
  const args = process.argv.slice(2);
  const catalog = loadCatalog();

  if (args[0] === '--check') return check();
  if (args[0] === '--list') {
    for (const it of catalog.items || []) {
      const aliases = (it.legacyAliases || []).join(', ') || '—';
      console.log(`${it.key}\t${it.template}\t${it.name}\t[旧键: ${aliases}]`);
    }
    return;
  }

  const key = args[0];
  if (!key) {
    console.error('用法: node tools/viz-ref.js <VIZ2-KEY | VIZ-xx> [--html | --css] | --list | --check');
    process.exit(2);
  }

  const resolved = resolveItem(catalog, key);
  if (!resolved) {
    // 兼容提示：若在归档库存在，给出归档路径
    const archIdx = path.join(ARCHIVE_REF_DIR, '参考实现索引.json');
    if (fs.existsSync(archIdx)) {
      const aj = JSON.parse(fs.readFileSync(archIdx, 'utf-8'));
      const hit = (aj.keys || []).find((k) => k.key === key);
      if (hit) {
        console.error(`提示：${key} 属于已淘汰的 v1 历史件型（已归档于 03-design-assets/_archive/visual-styles-v1/内容件/参考实现/${hit.file}）；新需求请优先走 data-viz="REF" 自由创作或选用 v2 Catalog（--list 查看）。`);
        process.exit(1);
      }
    }
    console.error('键不在索引：' + key + '（用 --list 查看 v2 在册键；库外创新件请直接用 data-viz="REF"）');
    process.exit(1);
  }

  const { item, viaAlias } = resolved;
  const html = fs.readFileSync(path.join(CATALOG_DIR, item.template), 'utf-8');
  const spec = fs.readFileSync(path.join(CATALOG_DIR, item.spec), 'utf-8');
  const el = elementOf(html, item.key) || '';
  const css = styleOf(html);

  if (args.includes('--html')) { console.log(el); return; }
  if (args.includes('--css')) { console.log(css); return; }

  const out = [];
  out.push(`[${item.key}] ${item.name} · 01-catalog/${item.template}` + (viaAlias ? `（由旧键 ${key} 自动映射）` : ''));
  out.push(`适用场景：${(item.scenarios || []).join(' / ')}` + (item.engine ? ` ｜ 绘图引擎：${item.engine}` : ''));
  out.push('');
  out.push('① 规格摘要（只换业务内容，保留 00-foundation 配色与四态）');
  out.push(spec.trim());
  out.push('');
  out.push('② 样式（含企业全局 Token 与可视化增量层）');
  out.push('<style>');
  out.push(css);
  out.push('</style>');
  out.push('');
  out.push(`③ 结构（保留 data-viz="${item.key}"，替换业务文案与数值）`);
  out.push(el);
  console.log(out.join('\n'));
}

if (require.main === module) main();
module.exports = { elementOf, styleOf, loadCatalog, resolveItem, check };
