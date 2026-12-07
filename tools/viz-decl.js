#!/usr/bin/env node
/**
 * 《可视化件声明》标准 HTML 表格生成器（v2.1 · 输出合法 HTML <table> 并锁定 #VARIANT 变体型号）
 *
 * 用法：
 *   node tools/viz-decl.js "VIZ2-KPI-STRIP#E" "VIZ2-AGG-TOPO#N21"
 *   node tools/viz-decl.js --all
 */
'use strict';

const { load, styleLine } = require('./viz-render');
const { resolveItem } = require('./viz-ref');

function esc(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function build(item, variant) {
  const v = variant || (item.variants && item.variants[0]) || { id: item.defaultVariant || 'DEFAULT', name: '标准形态', whenToUse: '' };
  const fullKey = `${item.key}#${v.id}`;
  const lines = [
    `<div class="viz-decl" data-decl-viz="${esc(item.key)}" data-decl-variant="${esc(v.id)}">`,
    '  <table>',
    '    <tbody>',
    `      <tr><td style="width:130px;"><b>件型</b></td><td>${esc(item.name)}</td></tr>`,
    `      <tr><td><b>件型键</b></td><td><code>${esc(item.key)}</code>（v2.1 Catalog）</td></tr>`,
    `      <tr><td><b>选用变体型号</b></td><td><code>${esc(fullKey)}</code> · ${esc(v.name)}${v.whenToUse ? '（适用判据：' + esc(v.whenToUse) + '）' : ''}</td></tr>`,
    `      <tr><td><b>线框与几何</b></td><td><code>visual-styles/01-catalog/${esc(item.spec)}</code> 与 <code>${esc(item.template)}</code></td></tr>`,
    `      <tr><td><b>线框原语</b></td><td><code>data-viz="${esc(item.key)}" data-viz-variant="${esc(v.id)}"</code>（预渲染片段取自 <code>node tools/viz-ref.js "${esc(fullKey)}" --embed</code>）</td></tr>`,
    '      <tr><td><b>图形编码规则</b></td><td>遵循 <code>00-foundation/viz-overlay-tokens.json</code>（8 色和谐数据序列 + 语义三元组；安全 <code>#12A679</code> / 中低危 <code>#FDAA1D</code> / 中危 <code>#FA721B</code> / 高危 <code>#CF171D</code> / 失陷 <code>#82010E</code>）</td></tr>',
    `      <tr><td><b>风格规范</b></td><td>${esc(styleLine(item))}</td></tr>`,
    `      <tr><td><b>交互与退化</b></td><td>含 Hover/点击联动与完整四态（${esc((item.states || []).join(' / '))}），不阻塞主业务区</td></tr>`,
    '      <tr><td><b>可替代性</b></td><td>可参数化重绘（HTML/CSS/SVG 单件自包含，Part3 Demo 按相同变体型号 1:1 承接）</td></tr>',
    '    </tbody>',
    '  </table>',
    '</div>',
  ];
  return lines.join('\n');
}

function main() {
  const args = process.argv.slice(2);
  if (!args.length) {
    console.error('用法: node tools/viz-decl.js <VIZ2-KEY[#VARIANT]...> | --all');
    process.exit(2);
  }
  const { catalog } = load();
  if (args[0] === '--all') {
    const out = catalog.items.map((it) => {
      const defVar = (it.variants || []).find((v) => v.id === it.defaultVariant) || (it.variants && it.variants[0]);
      return build(it, defVar);
    });
    console.log(out.join('\n\n'));
    return;
  }
  const out = args.map((rawKey) => {
    const resolved = resolveItem(catalog, rawKey);
    if (!resolved) {
      console.error('键不在册: ' + rawKey + '（用 node tools/viz-ref.js --list 查看全部在册键与 #VARIANT 型号）');
      process.exit(1);
    }
    if (resolved.error) {
      console.error(resolved.error);
      process.exit(1);
    }
    return build(resolved.item, resolved.variant);
  });
  console.log(out.join('\n\n'));
}

if (require.main === module) main();
module.exports = { build };
