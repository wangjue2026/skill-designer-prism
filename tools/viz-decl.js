#!/usr/bin/env node
/**
 * 《可视化件声明》块生成器（v2.0 · 支持 VIZ2-* 新键与旧键别名）
 *
 * 用法：
 *   node tools/viz-decl.js VIZ2-KPI-STRIP VIZ2-OBJ-HEADER
 *   node tools/viz-decl.js --all
 */
'use strict';

const { load, styleLine } = require('./viz-render');

function build(item) {
  const lines = [
    '<div class="viz-decl">',
    '| 件型 | ' + item.name + ' |',
    '| 件型键 | `' + item.key + '`（v2.0 Catalog） |',
    '| 线框与几何 | `visual-styles/01-catalog/' + item.spec + '` 与 `' + item.template + '` |',
    '| 线框原语 | `data-viz="' + item.key + '"`（结构与 CSS 取自 `node tools/viz-ref.js ' + item.key + '`） |',
    '| 图形编码规则 | 遵循 `00-foundation/viz-overlay-tokens.json`（8 色和谐数据序列 + 语义三元组；安全 `#12A679` / 中低危 `#FDAA1D` / 中危 `#FA721B` / 高危 `#CF171D` / 失陷 `#82010E`） |',
    '| 风格规范 | ' + styleLine(item) + ' |',
    '| 交互与退化 | 含 Hover/点击联动与完整四态（' + (item.states || []).join(' / ') + '），不阻塞主业务区 |',
    '| 可替代性 | 可参数化重绘（HTML/CSS/SVG 单件自包含） |',
    '</div>',
  ];
  return lines.join('\n');
}

function main() {
  const args = process.argv.slice(2);
  if (!args.length) {
    console.error('用法: node tools/viz-decl.js <VIZ2-KEY...> | --all');
    process.exit(2);
  }
  const { catalog, byKey } = load();
  const keys = args[0] === '--all' ? catalog.items.map((it) => it.key) : args;
  const out = keys.map((key) => {
    const it = byKey[key];
    if (!it) { console.error('键不在册: ' + key); process.exit(1); }
    return build(it);
  });
  console.log(out.join('\n\n'));
}

if (require.main === module) main();
module.exports = { build };
