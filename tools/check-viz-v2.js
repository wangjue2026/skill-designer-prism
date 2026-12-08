#!/usr/bin/env node
/**
 * 可视化资产库 v2.0 一致性与完整性校验器
 *
 * 校验项：
 *   1. 00-foundation/viz-overlay-tokens.json 结构完整；
 *   2. 01-catalog/catalog-index.json 与所有 .md / .html 文件 1:1 对齐（零缺失、零孤儿；跳过 legacy-demos/）；
 *   3. 每份单件规格卡 .md ≤ 80 行（防止文档膨胀）；
 *   4. 每份单件样板 .html 含 data-viz="<key>"、完整四态钩子，且内联 JS 语法零错误。
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '03-design-assets', 'visual-styles');
const FOUNDATION = path.join(ROOT, '00-foundation', 'viz-overlay-tokens.json');
const CATALOG_DIR = path.join(ROOT, '01-catalog');
const INDEX_FILE = path.join(CATALOG_DIR, 'catalog-index.json');

let failures = 0;
function fail(msg) {
  console.error('❌ ' + msg);
  failures += 1;
}
function ok(msg) {
  console.log('✅ ' + msg);
}

// 1. 校验 foundation JSON
try {
  const f = JSON.parse(fs.readFileSync(FOUNDATION, 'utf-8'));
  const req = ['surfaces', 'dataSequence', 'chartCraft', 'tooltip', 'darkTechTheme', 'states'];
  const miss = req.filter((k) => !f[k]);
  if (miss.length) fail(`foundation 缺字段: ${miss.join(', ')}`);
  else ok(`00-foundation/viz-overlay-tokens.json 校验通过（${f.dataSequence.length} 色数据序列）`);
} catch (e) {
  fail(`foundation 解析失败: ${e.message}`);
}

// 2. 校验 catalog-index.json 与单件文件
let index;
try {
  index = JSON.parse(fs.readFileSync(INDEX_FILE, 'utf-8'));
} catch (e) {
  fail(`catalog-index.json 解析失败: ${e.message}`);
  process.exit(1);
}

const registered = new Set(['CATALOG-VARIANT-INDEX.md']);
for (const item of index.items || []) {
  const specPath = path.join(CATALOG_DIR, item.spec);
  const htmlPath = path.join(CATALOG_DIR, item.template);
  registered.add(item.spec);
  registered.add(item.template);

  if (!fs.existsSync(specPath)) {
    fail(`${item.key} 缺失规格卡: ${item.spec}`);
  } else {
    const lineCount = fs.readFileSync(specPath, 'utf-8').split('\n').length;
    if (lineCount > 80) fail(`${item.key} 规格卡超 80 行 (${lineCount} 行): ${item.spec}`);
  }

  if (!fs.existsSync(htmlPath)) {
    fail(`${item.key} 缺失样板文件: ${item.template}`);
  } else {
    const html = fs.readFileSync(htmlPath, 'utf-8');
    if (!html.includes(`data-viz="${item.key}"`)) {
      fail(`${item.key} 样板缺少 data-viz="${item.key}" 根标记`);
    }
    for (const cls of ['state-normal', 'state-loading', 'state-empty', 'state-error']) {
      if (!html.includes(cls)) fail(`${item.key} 样板缺少状态类 .${cls}`);
    }
    const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
    if (scriptMatch) {
      try {
        // 仅做 JS 语法解析检查，不执行
        new Function(scriptMatch[1]);
      } catch (err) {
        fail(`${item.key} 样板内联 JS 语法错误: ${err.message}`);
      }
    }
  }
}

// 3. 孤儿文件检测（跳过 legacy-demos/，暂存待 Phase 3 吸收的旧图表 demo）
function walk(dir, relBase) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.isDirectory() && ent.name === 'legacy-demos') continue;
    const full = path.join(dir, ent.name);
    const rel = relBase ? `${relBase}/${ent.name}` : ent.name;
    if (ent.isDirectory()) {
      walk(full, rel);
    } else if ((ent.name.endsWith('.md') || ent.name.endsWith('.html')) && !registered.has(rel)) {
      fail(`发现未登记的孤儿文件: 01-catalog/${rel}`);
    }
  }
}
walk(CATALOG_DIR, '');

if (failures === 0) {
  ok(`01-catalog 全量 ${index.items.length} 组单件（规格卡 + 样板 HTML + JS 语法 + 零孤儿）全部通过！`);
  process.exit(0);
} else {
  console.error(`\n共发现 ${failures} 项失败`);
  process.exit(1);
}
