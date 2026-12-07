#!/usr/bin/env node
/**
 * 可视化件 v2.0 Catalog 索引生成器（D-11 生成视图）
 *
 * 用法：
 *   node tools/viz-index.js            # 打印生成块（stdout）
 *   node tools/viz-index.js --write    # 写入 D-11 的 BEGIN/END 标记之间
 *   node tools/viz-index.js --check    # 与 D-11 现有块比对，不一致退出 1
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const CATALOG_INDEX = path.join(ROOT, '03-design-assets', 'visual-styles', '01-catalog', 'catalog-index.json');
const D11 = path.join(ROOT, '01-system-solution-design', '②设计思考与决策', '通用设计决策', 'D-11-可视化件选型与还原.md');

const BEGIN = '<!-- VIZ-INDEX:BEGIN 由 tools/viz-index.js 生成，勿手改；改值请改 01-catalog/catalog-index.json 后执行 node tools/viz-index.js --write -->';
const LEGACY_BEGIN_RE = /<!-- VIZ-INDEX:BEGIN[\s\S]*?-->/;
const END = '<!-- VIZ-INDEX:END -->';

function build() {
  const cat = JSON.parse(fs.readFileSync(CATALOG_INDEX, 'utf-8'));
  const lines = [
    '| 件型键（v2） | 名称 | 子变体型号与选型速查 | 适用场景 | 兼容旧键 | 单件真源（规格卡 / 样板） | 无损嵌入命令 |',
    '| :--- | :--- | :--- | :--- | :--- | :--- | :--- |',
  ];
  for (const it of cat.items || []) {
    const scenarios = (it.scenarios || []).join(' / ');
    const aliases = (it.legacyAliases || []).length ? '`' + it.legacyAliases.join('`, `') + '`' : '—';
    const src = `\`${it.spec}\` / \`${it.template}\`` + (it.engine ? `<br>引擎 \`${it.engine}\`` : '');
    const vars = (it.variants || []);
    const varSummary = vars.length
      ? vars.map((v) => `\`#${v.id}\` ${v.name}`).join('<br>')
      : '`#DEFAULT`';
    const defVar = it.defaultVariant || (vars[0] && vars[0].id) || 'DEFAULT';
    const cmdKey = vars.length > 1 ? `${it.key}#${defVar}` : it.key;
    lines.push(`| \`${it.key}\` | ${it.name} | ${varSummary} | ${scenarios} | ${aliases} | ${src} | \`node tools/viz-ref.js "${cmdKey}" --embed\` |`);
  }
  lines.push('');
  lines.push(`> **创新保护**：${cat.refPolicy}`);
  return BEGIN + '\n\n' + lines.join('\n') + '\n\n' + END;
}

function readD11() {
  return fs.readFileSync(D11, 'utf-8');
}

function extractBlock(md) {
  const m = md.match(LEGACY_BEGIN_RE);
  if (!m) return null;
  const i = m.index;
  const e = md.indexOf(END, i);
  if (e < 0) return null;
  return md.slice(i, e + END.length);
}

function main() {
  const args = process.argv.slice(2);
  const block = build();

  if (args.includes('--check')) {
    const cur = extractBlock(readD11());
    if (!cur) { console.error('FAIL|D-11 缺少 VIZ-INDEX 标记块'); process.exit(1); }
    if (cur.trim() !== block.trim()) {
      console.error('FAIL|D-11 Catalog 索引与 01-catalog/catalog-index.json 不一致（重跑 node tools/viz-index.js --write）');
      process.exit(1);
    }
    console.log('PASS|D-11 Catalog 索引与 catalog-index.json 一致');
    return;
  }

  if (args.includes('--write')) {
    let md = readD11();
    const cur = extractBlock(md);
    if (!cur) { console.error('缺少 VIZ-INDEX 标记块，请先插入标记'); process.exit(1); }
    md = md.replace(cur, block);
    fs.writeFileSync(D11, md);
    console.log('written: ' + D11);
    return;
  }

  console.log(block);
}

if (require.main === module) main();
module.exports = { build, extractBlock, BEGIN, END };
