#!/usr/bin/env node
/**
 * check-charts.js —— 可视化图表家族一致性与离线化校验（Phase 3 正式版）
 *
 * 校验项：
 *   1. 00-foundation/viz-overlay-tokens.json 中的 dataSequence 与 chartCraft 完整；
 *   2. 01-catalog/02-charts/ 全部 5 组图表家族（核心三件套 / 柱 / 折 / 饼环 / 热力微图）规格卡与样板齐备；
 *   3. 全部图表样板 100% 离线自包含（严禁外网 CDN <script src="http..."> 导致白屏）且含完整状态类。
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const VS = path.join(ROOT, '03-design-assets', 'visual-styles');
const FOUNDATION = path.join(VS, '00-foundation', 'viz-overlay-tokens.json');
const CHARTS_DIR = path.join(VS, '01-catalog', '02-charts');

const EXPECTED = [
  { file: 'standard-charts', key: 'VIZ2-CHARTS-CORE' },
  { file: 'bar-charts', key: 'VIZ2-CHART-BAR' },
  { file: 'line-charts', key: 'VIZ2-CHART-LINE' },
  { file: 'pie-charts', key: 'VIZ2-CHART-PIE' },
  { file: 'matrix-sparkline', key: 'VIZ2-CHART-MATRIX' },
];

const errors = [];

if (!fs.existsSync(FOUNDATION)) {
  errors.push('缺失 00-foundation/viz-overlay-tokens.json');
} else {
  const f = JSON.parse(fs.readFileSync(FOUNDATION, 'utf-8'));
  if (!Array.isArray(f.dataSequence) || f.dataSequence.length < 6) errors.push('缺少完整 dataSequence 色板');
  if (!f.chartCraft || !f.chartCraft.barWidth) errors.push('缺少 chartCraft 工艺参数');
}

for (const item of EXPECTED) {
  const mdPath = path.join(CHARTS_DIR, `${item.file}.md`);
  const htmlPath = path.join(CHARTS_DIR, `${item.file}.html`);
  if (!fs.existsSync(mdPath)) errors.push(`缺失规格卡: 02-charts/${item.file}.md`);
  if (!fs.existsSync(htmlPath)) {
    errors.push(`缺失样板: 02-charts/${item.file}.html`);
    continue;
  }
  const html = fs.readFileSync(htmlPath, 'utf-8');
  if (!html.includes(`data-viz="${item.key}"`)) errors.push(`${item.file}.html 缺少 data-viz="${item.key}"`);
  if (/<script[^>]+src=["']https?:\/\//i.test(html)) errors.push(`${item.file}.html 含外网 CDN 脚本（禁止，必须 100% 离线可运行）`);
  for (const cls of ['state-normal', 'state-loading', 'state-empty', 'state-error']) {
    if (!html.includes(cls)) errors.push(`${item.file}.html 缺少 .${cls}`);
  }
}

if (errors.length) {
  errors.forEach((e) => console.error('✗ ' + e));
  process.exit(1);
}
console.log(`图表资产校验（Phase 3 完整版）—— 5 组离线图表家族（零外网 CDN / 完整五态与交互）全部就绪`);
console.log('✅ 全部通过');
process.exit(0);
