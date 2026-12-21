#!/usr/bin/env node
/**
 * 可视化件件型与变体型号真身对账（SP-W-12 · v2.3 前定后锁双保险版）
 *
 * 原则（防限制创新 + 封死 REF 借口后门 + Part1 block-ledger 前置定性强承接 + 保 Catalog 真还原）：
 *   1. 前置契约（主防线）：若传入 Part1 草图且文末 <details class="handoff"> 含 block-ledger，
 *      凡 Part1 定性为标准可视化承载（kpi-strip / sankey / topo / bar-chart / line-chart / pie-chart /
 *      matrix-chart / dist-rank / ai-insight / obj-header / timeline）的区块，Part2 必须 1:1 装配对应 VIZ2-*，严禁降级为 REF；
 *   2. 后置兜底（副防线）：即使无 block-ledger，对精确命中的高频件（桑基流转、≥3 项 KPI 条、攻击路径/聚合拓扑、
 *      堆叠/占比构成条）执行硬锁，取消“写一句不支持/不适用借口即可走 REF”的后门；同页 VIZ2-* 为 0 且 REF ≥ 2 且含高频信号直接阻断；
 *   3. 多变体 VIZ2-* 件型（variants.length > 1）必须在线框与《可视化件声明》中明确指定变体型号（如 VIZ2-KPI-STRIP#E）；
 *   4. 真身指纹防假冒：声明了 VIZ2-* 在册件型，容器内部必须包含 catalog-index.json 登记的对应变体真源类名指纹；
 *   5. 若存在 #spec-contract，同步核验 vizKeys 与正文实际使用的 VIZ2-* 变体型号一致；
 *   6. 仅真正库外创新可视化（custom-viz：瀑布 Trace / 机理沙盘 / 定制原理图 / 详情自由编排等）走 data-viz="REF"。
 *
 * 用法：
 *   node tools/viz-audit.js <design-spec.html> [草图.html]
 *   require('./viz-audit').audit(html, { sketchHtml, selectedPlan })
 */
'use strict';

const fs = require('fs');
const path = require('path');

const CATALOG_INDEX = path.join(__dirname, '..', '03-design-assets', 'visual-styles', '01-catalog', 'catalog-index.json');
const CATALOG_EMBEDS = path.join(__dirname, '..', '03-design-assets', 'visual-styles', '01-catalog', 'catalog-embeds.json');
const VIZ_OVERLAY_TOKENS = path.join(__dirname, '..', '03-design-assets', 'visual-styles', '00-foundation', 'viz-overlay-tokens.json');
const ARCHIVE_CONTRACT = path.join(__dirname, '..', '03-design-assets', '_archive', 'visual-styles-v1', '内容件', '件型落地契约.json');

// F2：UI 工艺黑话通用正则（补齐 SAMPLE_META_PHRASES 死字符串盲区，落实 5.0 铁律 26）
const UI_CRAFT_JARGON_RE = /(柱宽\s*\d+(?:\.\d+)?\s*px|流带.{0,10}(?:透明|opacity)|(?:堆叠柱|桑基图)\s*[·•\-—]|fill-opacity|仅顶段圆角|总量与内部对象构成同屏|\b\d+px\s*[·•]\s*流带)/i;

let _vizPaletteCache = null;
function loadVizAllowedPalette() {
  if (_vizPaletteCache) return _vizPaletteCache;
  const allowed = new Set(['#FFFFFF', '#000000', '#1E232B', '#2F3540', '#454C59', '#6F7785', '#8A92A1', '#94A0B2', '#CBD5E1', '#E1E5EB', '#E5E9F0', '#EEF1F6', '#F2F5F9', '#F7F9FC', '#F8FAFC']);
  const forbiddenFills = new Set(['#1458CC', '#088060', '#454C59', '#FA8C16']);
  const addHexes = (obj) => {
    if (!obj) return;
    if (typeof obj === 'string') {
      (obj.match(/#[0-9A-Fa-f]{6}\b/g) || []).forEach((c) => allowed.add(c.toUpperCase()));
      return;
    }
    if (Array.isArray(obj)) { obj.forEach(addHexes); return; }
    if (typeof obj === 'object') {
      for (const [k, v] of Object.entries(obj)) {
        if (k === 'forbiddenAsChartFill') {
          if (Array.isArray(v)) v.forEach((c) => forbiddenFills.add(String(c).toUpperCase()));
          continue;
        }
        addHexes(v);
      }
    }
  };
  if (fs.existsSync(VIZ_OVERLAY_TOKENS)) {
    try { addHexes(JSON.parse(fs.readFileSync(VIZ_OVERLAY_TOKENS, 'utf8'))); } catch (_) {}
  }
  if (fs.existsSync(CATALOG_EMBEDS)) {
    try {
      const embeds = JSON.parse(fs.readFileSync(CATALOG_EMBEDS, 'utf8'));
      for (const item of Object.values(embeds.items || {})) {
        addHexes(item.css || '');
        for (const v of Object.values(item.variants || {})) addHexes(v.html || '');
      }
    } catch (_) {}
  }
  forbiddenFills.forEach((c) => {
    if (c === '#FA8C16') allowed.delete(c);
  });
  _vizPaletteCache = { allowed, forbiddenFills };
  return _vizPaletteCache;
}

/**
 * F2 骨相与样式 Token 硬校验（按 Catalog 真源实现对齐，防套壳自绘、篡改 Token 与数图比例尺失真）
 */
function verifyCatalogCraftAndData(pid, key, variantId, innerHtml) {
  const errs = [];
  const fullId = variantId ? `${key}#${variantId}` : key;
  const { allowed, forbiddenFills } = loadVizAllowedPalette();

  // 1. 禁止在 VIZ2-* 内私造常见假冒横条结构类
  if (/\bclass="[^"]*\b(?:impact-rows|impact-track|impact-seg|fake-bar|custom-bar-row)\b/i.test(innerHtml)) {
    errs.push(`${pid} 检测到在 \`${fullId}\` 内部私造非官方结构类（严禁套壳自绘），请通过 \`node tools/viz-ref.js "${fullId}" --embed --data <spec.json>\` 复用全部官方样式 Token`);
  }

  // 2. 色彩 Token 硬核验（撤销 VIZ2-* 无条件色值免检）
  const badColors = new Set();
  const badFills = new Set();
  // 检查 SVG 图元 fill / stroke / stop-color 与内联 style 颜色
  const shapeTagRe = /<(rect|path|circle|ellipse|polygon|line|polyline|stop|div|span)\b([^>]*)>/gi;
  let sm;
  while ((sm = shapeTagRe.exec(innerHtml)) !== null) {
    const tag = sm[1].toLowerCase();
    const attrs = sm[2] || '';
    const isGraphicShape = ['rect', 'path', 'circle', 'ellipse', 'polygon', 'stop'].includes(tag);
    const isBarDiv = tag === 'div' && /width\s*:\s*[\d.]+%/.test(attrs);
    const fillAttrM = attrs.match(/\bfill=["']([^"']+)["']/i);
    const strokeAttrM = attrs.match(/\bstroke=["']([^"']+)["']/i);
    const stopAttrM = attrs.match(/\bstop-color=["']([^"']+)["']/i);
    const styleAttrM = attrs.match(/\bstyle=["']([^"']+)["']/i);
    const checkHex = (raw, isFillSlot) => {
      if (!raw || /none|transparent|url\(|var\(/i.test(raw)) return;
      (raw.match(/#[0-9A-Fa-f]{6}\b/g) || []).forEach((c) => {
        const u = c.toUpperCase();
        if (isFillSlot && forbiddenFills.has(u)) badFills.add(u);
        if (!allowed.has(u)) badColors.add(u);
      });
    };
    if (fillAttrM) checkHex(fillAttrM[1], isGraphicShape);
    if (strokeAttrM) checkHex(strokeAttrM[1], false);
    if (stopAttrM) checkHex(stopAttrM[1], true);
    if (styleAttrM) {
      const st = styleAttrM[1];
      const bgM = st.match(/background(?:-color)?\s*:\s*([^;]+)/i);
      if (bgM) checkHex(bgM[1], isBarDiv || /seg-bar-seg|kpi-stack-seg|bar-fill/.test(attrs));
      const colM = st.match(/(?:^|;)\s*color\s*:\s*([^;]+)/i);
      if (colM) checkHex(colM[1], false);
    }
  }
  if (badFills.size) {
    errs.push(`${pid} \`${fullId}\` 图形填充误用禁用 UI 暗色/反例色（${[...badFills].join(' ')}），严禁篡改资产色板 Token`);
  }
  if (badColors.size) {
    errs.push(`${pid} \`${fullId}\` 内部检出表外非资产色值（${[...badColors].slice(0, 6).join(' ')}），必须 100% 复用官方样式 Token`);
  }

  // 3. 按件型家族校验核心几何骨相（完全对齐 Catalog 真源 HTML）
  if (key === 'VIZ2-SANKEY') {
    const svgM = innerHtml.match(/<svg\b[\s\S]*?<\/svg>/i);
    if (!svgM) {
      errs.push(`${pid} \`${fullId}\` 缺少原生 <svg> 桑基图形`);
    } else {
      const svg = svgM[0];
      if (!/<rect\b[^>]*\bwidth=["']5(?:\.0)?["']/i.test(svg)) {
        errs.push(`${pid} \`${fullId}\` 节点柱宽偏离真源（必须为 5px 纤细节点柱，严禁手绘宽方块），请用 \`node tools/viz-ref.js "VIZ2-SANKEY#DEFAULT" --embed --data <spec.json>\` 生成`);
      }
      const flowPaths = [...svg.matchAll(/<path\b([^>]*\bsankey-flow[^>]*)>/gi)].map((m) => m[1]);
      if (!flowPaths.length) {
        errs.push(`${pid} \`${fullId}\` 缺少闭合贝塞尔流带路径`);
      } else {
        const fakeStrokeFlow = flowPaths.some((a) => {
          const fillNone = /\bfill=["']none["']/i.test(a);
          const swM = a.match(/\bstroke-width=["']?([\d.]+)/i);
          const thickStroke = swM && parseFloat(swM[1]) >= 4;
          const dM = a.match(/\bd=["']([^"']+)["']/i);
          const notClosedArea = dM && !(/[Cc]/.test(dM[1]) && /[Zz]/.test(dM[1]));
          return fillNone || thickStroke || notClosedArea;
        });
        if (fakeStrokeFlow) {
          errs.push(`${pid} \`${fullId}\` 检测到粗描边线条/非闭合路径冒充桑基流带（真源必须为闭合三次贝塞尔面积流带 fill-opacity="0.19"），请用 \`node tools/viz-ref.js "VIZ2-SANKEY#DEFAULT" --embed --data <spec.json>\` 生成`);
        }
      }
    }
  } else if (key === 'VIZ2-CHART-BAR' || key === 'VIZ2-CHARTS-CORE') {
    const chartBoxIdx = innerHtml.search(/class="[^"]*\bchart-box\b/i);
    const chartScope = chartBoxIdx >= 0 ? innerHtml.slice(chartBoxIdx) : innerHtml;
    const svgM = chartScope.match(/<svg\b[\s\S]*?<\/svg>/i);
    if (!svgM) {
      errs.push(`${pid} \`${fullId}\` 图形区缺少原生 <svg>（严禁在 .chart-box 内塞入 HTML div 横条冒充图表！异构多行请改用 VIZ2-OBJ-DIST#D）`);
    } else {
      const svg = svgM[0];
      if (key === 'VIZ2-CHART-BAR' && variantId === 'HBAR') {
        if (!/<rect\b[^>]*\bheight=["']10(?:\.0)?["']/i.test(svg)) {
          errs.push(`${pid} \`${fullId}\` 横向柱高偏离真源（必须为 10px 细柱），请用 \`node tools/viz-ref.js "VIZ2-CHART-BAR#HBAR" --embed --data <spec.json>\` 生成`);
        }
        // F2 #4 数图一致性校验：检查横柱标注数值与柱长单调性及坐标轴上限
        const tickNums = [...svg.replace(/<g\b[^>]*class="[^"]*hb-row[^"]*"[\s\S]*?<\/g>/gi, '').matchAll(/<text\b[^>]*>([\d,.\s]+)<\/text>/gi)]
          .map((m) => parseFloat(m[1].replace(/,/g, '').trim()))
          .filter((n) => Number.isFinite(n));
        const axisMax = tickNums.length ? Math.max(...tickNums) : 0;
        const rowPairs = [];
        const rowRe = /<g\b[^>]*class="[^"]*hb-row[^"]*"[^>]*>([\s\S]*?)<\/g>/gi;
        let rm;
        while ((rm = rowRe.exec(svg)) !== null) {
          const rb = rm[1];
          const barRectM = rb.match(/<rect\b(?![^>]*fill=["']transparent["'])[^>]*\bwidth=["']([\d.]+)["'][^>]*>/i);
          const texts = [...rb.matchAll(/<text\b[^>]*>([^<]+)<\/text>/gi)].map((t) => t[1].trim());
          const numText = texts.slice().reverse().find((t) => /^[\d,]+(?:\.\d+)?$/.test(t));
          if (barRectM && numText) {
            rowPairs.push({ w: parseFloat(barRectM[1]), val: parseFloat(numText.replace(/,/g, '')) });
          }
        }
        if (axisMax > 0) {
          const over = rowPairs.find((p) => p.val > axisMax * 1.02);
          if (over) {
            errs.push(`${pid} \`${fullId}\` 数图比例尺穿帮：标注数值 ${over.val} 超出坐标轴最大刻度 ${axisMax}（严禁手改静态 SVG 文字！请用 \`node tools/viz-ref.js "VIZ2-CHART-BAR#HBAR" --embed --data <spec.json>\` 按业务数据重算）`);
          }
        }
        for (let i = 0; i < rowPairs.length; i++) {
          for (let j = i + 1; j < rowPairs.length; j++) {
            const a = rowPairs[i], b = rowPairs[j];
            if ((a.val > b.val * 1.15 && a.w < b.w - 1) || (b.val > a.val * 1.15 && b.w < a.w - 1)) {
              errs.push(`${pid} \`${fullId}\` 数图比例矛盾（数值 ${a.val} 柱宽 ${a.w} vs 数值 ${b.val} 柱宽 ${b.w}），严禁手改静态 SVG 文字未按数据重算`);
              i = rowPairs.length;
              break;
            }
          }
        }
      } else if (key === 'VIZ2-CHART-BAR' && variantId === 'STACKED') {
        // 兼容官方 2 系列（1 <rect width="10"> + 1 顶段圆角 <path>）与 3+ 系列
        const hasColWidth10 = /<rect\b[^>]*\bwidth=["']10(?:\.0)?["']/i.test(svg);
        const coloredShapes = (svg.match(/<(?:rect|path)\b[^>]*\bfill=["'](?:#[0-9A-Fa-f]{6}|url\()/gi) || []).length;
        if (!hasColWidth10 || coloredShapes < 2) {
          errs.push(`${pid} \`${fullId}\` 纵向堆叠柱骨相偏离真源（须为 10px 宽原生 SVG 堆叠段；若每行子项异构请改选 VIZ2-OBJ-DIST#D）`);
        }
      } else if (key === 'VIZ2-CHART-BAR' && variantId === 'GROUPED') {
        if (!/<rect\b[^>]*\bwidth=["']8(?:\.0)?["']/i.test(svg)) {
          errs.push(`${pid} \`${fullId}\` 分组柱宽偏离真源（必须为 8px 细柱），请用 \`node tools/viz-ref.js "VIZ2-CHART-BAR#GROUPED" --embed --data <spec.json>\` 生成`);
        }
      }
    }
  } else if (key === 'VIZ2-ATTACK-PATH' && variantId === 'DEFAULT') {
    // Batch G4：拦截把单向多跳顺序路径硬塞进 #DEFAULT 3 列泳道导致的同列节点垂直叠放 + 连线回折穿模
    const svgM = innerHtml.match(/<svg\b[\s\S]*?<\/svg>/i);
    if (svgM) {
      const svg = svgM[0];
      const backEdges = [...svg.matchAll(/<path\b[^>]*\bd=["']M\s*([\d.]+)[,\s]+[\d.]+\s+C[^"']*?\s([\d.]+)[,\s]+[\d.]+["'][^>]*>/gi)]
        .filter((m) => parseFloat(m[2]) <= parseFloat(m[1]) + 4);
      if (backEdges.length >= 2) {
        errs.push(`${pid} \`VIZ2-ATTACK-PATH#DEFAULT\` 检测到 ${backEdges.length} 条连线起终点横向回折/同列穿模（疑似把单向多跳顺序路径硬塞进了同一泳道列），单条线性顺序链请改选 \`VIZ2-ATTACK-PATH#LINEAR\``);
      }
    }
  }
  return errs;
}

// Catalog 样板专属展示元文案与高频固定示例实体（直接粘入真实业务说明书即判“未替换样板演示文案”）
const SAMPLE_META_PHRASES = [
  '纤细节点柱 · 轻量字阶',
  '支持 N:1 汇聚 / 1:N 扇出 / M:N 网状',
  '横向柱状图 · 长分类名',
  '270deg 右→左渐变',
  '分组对比柱 · 双系列对照',
  '堆叠柱状图 · 总量与等级构成',
  '仅顶段圆角',
  '阈值参考线柱 · 超基线红标',
  '多系列平滑折线',
  '≤4 线 · 两端渐隐',
  '带数值与百分比环形图',
  '竖线对齐 · 双向联动',
  '独立件 · 三色分段分布',
  '纵轴隐藏原始分值映射为三档状态',
];

const SAMPLE_ENTITY_PAIRS = [
  ['GenAI 内容外发分流全景', '网页版 AI 助手'],
  ['银狐攻击因果链路还原', 'vmtoolsd.exe'],
  ['DESKTOP-DNP4M4V', '65.exe'],
  ['PC-DEV-001', 'GW-SZ-01'],
  ['pan.baidu.com/share', '10.20.8.31/smb-pub'],
  ['王思琪', '李子峰'],
  ['马尼拉办事处', '香港 POP 网关'],
  ['华东代理集群', '华南代理集群'],
  ['AgentSpace', '本地桌面 664'],
  ['中国 · 上海', '1,734人'],
];

let _embedsPlainCache = null;
function loadEmbedsPlain() {
  if (_embedsPlainCache) return _embedsPlainCache;
  const map = new Map();
  if (fs.existsSync(CATALOG_EMBEDS)) {
    try {
      const data = JSON.parse(fs.readFileSync(CATALOG_EMBEDS, 'utf8'));
      for (const [k, item] of Object.entries(data.items || {})) {
        for (const [vid, v] of Object.entries(item.variants || {})) {
          map.set(`${k.toUpperCase()}#${vid.toUpperCase()}`, stripTags(v.html || ''));
        }
      }
    } catch (_) {}
  }
  _embedsPlainCache = map;
  return map;
}

function textShingleSimilarity(a, b) {
  const norm = (s) => String(s || '').replace(/\s+/g, '');
  const sa = norm(a), sb = norm(b);
  if (sa.length < 24 || sb.length < 24) return 0;
  if (sa === sb) return 1;
  const grams = (s) => {
    const set = new Set();
    for (let i = 0; i <= s.length - 4; i++) set.add(s.slice(i, i + 4));
    return set;
  };
  const ga = grams(sa), gb = grams(sb);
  let inter = 0;
  for (const g of ga) if (gb.has(g)) inter++;
  return inter / Math.max(1, Math.min(ga.size, gb.size));
}

// Part1 block-ledger 承载枚举 → Part2 必落 VIZ2-* 在册资产映射表（前定后锁唯一真源）
const CARRIER_TO_VIZ2 = {
  'kpi-strip':    ['VIZ2-KPI-STRIP'],
  'sankey':       ['VIZ2-SANKEY'],
  'topo':         ['VIZ2-ATTACK-PATH', 'VIZ2-AGG-TOPO', 'VIZ2-LINK-SEGMENTS'],
  'bar-chart':    ['VIZ2-CHART-BAR', 'VIZ2-CHARTS-CORE'],
  'line-chart':   ['VIZ2-CHART-LINE', 'VIZ2-CHARTS-CORE'],
  'pie-chart':    ['VIZ2-CHART-PIE', 'VIZ2-CHARTS-CORE'],
  'matrix-chart': ['VIZ2-CHART-MATRIX'],
  'dist-rank':    ['VIZ2-OBJ-DIST', 'VIZ2-CHART-BAR'],
  'ai-insight':   ['VIZ2-AI-INSIGHT'],
  'obj-header':   ['VIZ2-OBJ-HEADER'],
  'timeline':     ['VIZ2-TIME-SLICE', 'VIZ2-STATUS-TIMELINE'],
};

const VALID_BLOCK_CARRIERS = new Set([
  ...Object.keys(CARRIER_TO_VIZ2),
  'filter-toolbar', 'table', 'form', 'custom-viz',
]);

const VALID_SHAPE_RE = /\b(kpi-flat|kpi-composite|kpi-triage|kpi-queue|kpi-spark|single-entity-header|entity-header-metrics|entity-header-score|entity-header-compact|linear-chain|link-segments|vpn-tunnel-direct|vpn-tunnel-accel|vpn-tunnel-ga|vpn-tunnel|dual-layer-link|ga-tunnel-link|dag-causal|agg-n21|agg-12n|layered-m2n|sankey-flow|tri-seg-dist|feature-cluster|bar-rank-list|single-rank-list|grid-dist|top10-rank|compact-micro-cards|hetero-seg-grid|hetero-seg-stack|bar-v|bar-h|bar-grouped|bar-stacked|bar-markline|line-area|line-multi|line-dual|pie-donut|pie-ring|pie-rose|matrix-heatmap|matrix-sparkline|time-slice|status-band-healthy|status-band|ai-detail|ai-banner|ai-summary|custom-shape)\b/i;

const VALID_SLOT_RE = /\b(left-2fr|right-1fr|left-1fr|aux-band-3col|aux-band|page-header-full|top-full|main-full|half|side|full|table-cell)\b/i;

function parseBlockLedger(sketchHtml, selectedPlan) {
  if (!sketchHtml) return { found: false, rows: [] };
  const handoffM = String(sketchHtml).match(/<details[^>]*class="[^"]*handoff[^"]*"[^>]*>([\s\S]*?)<\/details>/i);
  if (!handoffM) return { found: false, rows: [] };
  const tblM = handoffM[1].match(/<table[^>]*class="[^"]*block-ledger[^"]*"[^>]*>([\s\S]*?)<\/table>/i);
  if (!tblM) return { found: false, rows: [] };

  const planNorm = selectedPlan ? String(selectedPlan).trim() : '';
  const rows = [];
  const trRe = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
  let tm;
  while ((tm = trRe.exec(tblM[1])) !== null) {
    const tds = [...tm[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map((m) => stripTags(m[1]));
    if (tds.length < 3) continue;
    // 支持 4 列（页面 | 区块名称 | 承载类型 | 设计呈现定义）、5 列（含方案列或 shape/slot）与 6 列四维画像（页面 | 区块名称 | 承载类型 | 几何形态 shape | 槽位与联动 slot | 权重与呈现定义）
    let plan = '', page = '', blockName = '', carrierRaw = '', shapeRaw = '', slotRaw = '', desc = '';
    if (tds.length >= 6 && !/方案|共用|A|B|全/i.test(tds[0])) {
      [page, blockName, carrierRaw, shapeRaw, slotRaw, desc] = tds;
    } else if (tds.length >= 7 && /方案|共用|A|B|全/i.test(tds[0])) {
      [plan, page, blockName, carrierRaw, shapeRaw, slotRaw, desc] = tds;
    } else if (tds.length >= 5 && /方案|共用|A|B|全/i.test(tds[0])) {
      [plan, page, blockName, carrierRaw, desc] = tds;
    } else {
      [page, blockName, carrierRaw, desc] = tds;
    }
    if (planNorm && plan && !/共用|全部|两套|通用/.test(plan)) {
      const wantA = /方案一|\bA\b/i.test(planNorm);
      const wantB = /方案二|\bB\b/i.test(planNorm);
      const rowIsA = /方案一|\bA\b/i.test(plan);
      const rowIsB = /方案二|\bB\b/i.test(plan);
      if (wantA && rowIsB && !rowIsA) continue;
      if (wantB && rowIsA && !rowIsB) continue;
    }
    const carrierM = String(carrierRaw || '').toLowerCase().match(/\b(kpi-strip|sankey|topo|bar-chart|line-chart|pie-chart|matrix-chart|dist-rank|ai-insight|obj-header|timeline|filter-toolbar|table|form|custom-viz)\b/);
    const carrier = carrierM ? carrierM[1] : String(carrierRaw || '').trim().toLowerCase();
    const joinedRest = [shapeRaw, slotRaw, desc].filter(Boolean).join(' ');
    const shapeM = (shapeRaw || joinedRest).match(VALID_SHAPE_RE);
    const slotM = (slotRaw || joinedRest).match(VALID_SLOT_RE);
    const rowOrderM = [slotRaw, desc].filter(Boolean).join(' ').match(/(?:row\s*[:=]\s*)?\b(R(\d+)[a-z]?)\b/i);
    const fidelityPreserve = /\b(?:preserve|fidelity\s*[:=]\s*preserve)\b|保真锁定/i.test(joinedRest);
    rows.push({
      plan,
      page,
      blockName,
      carrier,
      shape: shapeM ? shapeM[1].toLowerCase() : '',
      slot: slotM ? slotM[1].toLowerCase() : '',
      rowOrder: rowOrderM ? rowOrderM[1].toUpperCase() : '',
      rowNum: rowOrderM ? Number(rowOrderM[2]) : 0,
      fidelity: fidelityPreserve ? 'preserve' : 'standard',
      desc: desc || '',
    });
  }
  return { found: true, rows };
}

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

function stripBalancedVizBlocks(html, keyPrefixRe) {
  let out = String(html || '');
  let guard = 0;
  const openRe = new RegExp(`<([a-zA-Z][\\w-]*)[^>]*\\bdata-viz="${keyPrefixRe}"[^>]*>`, 'gi');
  while (guard++ < 60) {
    openRe.lastIndex = 0;
    const m = openRe.exec(out);
    if (!m) break;
    const tag = m[1];
    const openEnd = m.index + m[0].length;
    const inner = extractBalancedInner(out, tag, openEnd);
    const closeEnd = openEnd + inner.length + tag.length + 3;
    out = out.slice(0, m.index) + out.slice(Math.min(out.length, closeEnd));
  }
  return out;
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
  if (/wf-kpi--strip|data-kpi-strip|kpi-comp-grid|kpi-white-strip|kpi-wash-bar|kpi-status-grid/i.test(html)) return true;
  const kpiItems = (html.match(/class="[^"]*(?:wf-kpi-item|kpi-card|stat-card|wf-kpi-card)[^"]*"/gi) || []).length;
  if (kpiItems >= 3) return true;
  // 防改名逃逸：检出 3~6 个并列带独立大数值的顶部指标卡（即便改名 .wf-panel / .metric-box）
  const metricBoxes = (html.match(/<(?:div|article)[^>]*class="[^"]*(?:metric|kpi|summary-card|stat-box|overview-card)[^"]*"[^>]*>/gi) || []).length;
  return metricBoxes >= 3;
}

// Batch G4：检测详情页顶部未挂 data-viz 的裸手写对象摘要头（如 P3 路径详情顶手写 AP-1042 + 4 指标 + 复制编号）
function hasUnmarkedObjHeaderPattern(pageBodyHtml, wfOutsideViz) {
  const isDetailPage = /详情|Detail/i.test(pageBodyHtml.slice(0, 600));
  if (!isDetailPage) return false;
  const headSlice = wfOutsideViz.slice(0, 2600);
  const plainHead = stripTags(headSlice);
  const hasCopyOrObjId = /(?:复制编号|复制标识|复制信息|[A-Z]{2,5}-\d{3,6})/.test(plainHead);
  const hasDetailMetrics = /(?:跳|证据|核心资产|置信度|最近更新|所属组织|操作系统|风险等级)/.test(plainHead);
  const hasMultiFieldDivs = (headSlice.match(/<(?:div|span)[^>]*class="[^"]*(?:summary|meta|metric|stat|field|kv|header-card|path-head|obj-head)[^"]*"/gi) || []).length >= 3;
  return hasCopyOrObjId && hasDetailMetrics && hasMultiFieldDivs;
}

function extractSpecContract(rawHtml) {
  const m = String(rawHtml || '').match(/<script[^>]*id=["']spec-contract["'][^>]*>([\s\S]*?)<\/script>/i);
  if (!m) return null;
  try { return JSON.parse(m[1]); } catch { return null; }
}

function audit(html, opts) {
  const known = loadKnownKeys();
  const errors = [];
  const warnings = [];
  const pages = [];
  const sketchHtml = (opts && opts.sketchHtml) || '';
  const selectedPlan = (opts && opts.selectedPlan) || '';
  const blockLedger = parseBlockLedger(sketchHtml, selectedPlan);
  const requiredByLedger = [];

  if (known.size === 0) {
    return { errors: ['读不到 03-design-assets/visual-styles/01-catalog/catalog-index.json，无法做件型对账'], warnings, pages, requiredByLedger };
  }

  const specContract = extractSpecContract(html);
  // F2：在剥离 <style> 之前从原始 HTML 提取 <style data-viz-style="KEY"> 隔离样式块，核验资产隔离样式完整性
  const vizStylesMap = new Map();
  const rawStyleRe = /<style\b[^>]*\bdata-viz-style=["']([^"']+)["'][^>]*>([\s\S]*?)<\/style>/gi;
  let stM;
  while ((stM = rawStyleRe.exec(String(html || ''))) !== null) {
    const k = stM[1].trim().toUpperCase();
    vizStylesMap.set(k, (vizStylesMap.get(k) || '') + '\n' + stM[2]);
  }
  const clean = String(html || '')
    .replace(/<details[^>]*class="[^"]*sketch-fold[^"]*"[\s\S]*?<\/details>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '');

  const segs = clean.split(/<h5[^>]*id="page-/).slice(1);
  const hasAnyVizSignal = /data-viz=|class="viz-decl"|viz-decl/.test(clean);
  const ledgerVizRows = blockLedger.found ? blockLedger.rows.filter((r) => CARRIER_TO_VIZ2[r.carrier]) : [];

  if (!hasAnyVizSignal) {
    if (ledgerVizRows.length) {
      const missDesc = ledgerVizRows.map((r) => `${r.page}·${r.blockName}(${r.carrier}→${CARRIER_TO_VIZ2[r.carrier].join('/')})`).join('、');
      errors.push(`Part1 block-ledger 已定性以下可视化承载，但 Part2 全篇未装配任何 data-viz 资产：${missDesc}`);
      return { errors, warnings, pages, usedVariantKeys: [], requiredByLedger: ledgerVizRows, skipped: false };
    }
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
      return { errors, warnings, pages, usedVariantKeys: [], requiredByLedger: [], skipped: false };
    }
    return { errors, warnings, pages, usedVariantKeys: [], requiredByLedger: [], skipped: true };
  }

  if (!segs.length) {
    if (/data-viz=/.test(clean)) errors.push('可视化件不在任何 <h5 id="page-xx"> 页面小节内：说明书的件必须挂在具体页面下，否则无法对账');
    return { errors, warnings, pages, usedVariantKeys: [], requiredByLedger: ledgerVizRows };
  }

  const allUsedVariantKeys = new Set();
  const allUsedBaseKeys = new Set();
  const pageBaseKeysMap = new Map();
  const pageFullKeysMap = new Map();
  const pageHasValidMismatchRefMap = new Map();
  const catalogRaw = JSON.parse(fs.readFileSync(CATALOG_INDEX, 'utf-8'));
  const { matchCatalogVariant } = require('./viz-ref');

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

    const wfOutsideV2 = stripBalancedVizBlocks(wf, 'VIZ2-[^"]*');
    const wfOutsideAllViz = stripBalancedVizBlocks(wfOutsideV2, 'REF');
    const pageHasKpi = hasKpiStripPattern(wfOutsideV2);
    const pageHasUnmarkedObjHeader = hasUnmarkedObjHeaderPattern(body, wfOutsideAllViz);
    const pageHasSvg = hasNonIconSvg(wf);
    const pageHasOutsideV2Svg = hasNonIconSvg(wfOutsideV2);
    const wfPlain = stripTags(wf);

    if (!decls.length && !vizes.length) {
      if (pageHasKpi || pageHasSvg || pageHasUnmarkedObjHeader) {
        errors.push(`${pid} 线框区含 ${pageHasKpi ? 'KPI 指标条' : (pageHasUnmarkedObjHeader ? '未打标的详情页顶部对象摘要头（请装配 VIZ2-OBJ-HEADER#A~D）' : 'SVG 可视化')}，但缺少 data-viz 标注与《可视化件声明》（禁止跳过 Catalog 命中检查）`);
      }
      return;
    }

    if (pageHasUnmarkedObjHeader && !vizes.some((v) => v.key === 'VIZ2-OBJ-HEADER')) {
      errors.push(`${pid} 详情页顶部存在未挂 data-viz 的裸手写对象摘要头（严禁因误以为字段写死而弃用资产裸写！VIZ2-OBJ-HEADER#A~D 支持属性网格/指标带/评分环/抽屉紧凑 4 种排版与自由字段，请运行 \`node tools/viz-ref.js "VIZ2-OBJ-HEADER#B" --embed --data spec.json\`）`);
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

        // F2：隔离样式完整性锁（必须原样携带 <style data-viz-style="KEY">）
        const styleCss = vizStylesMap.get(v.key.toUpperCase()) || '';
        if (!styleCss || styleCss.indexOf(`.viz-embed[data-viz="${v.key}"]`) < 0) {
          errors.push(`${pid} 装配了 \`${fullId}\` 但缺失对应的隔离样式块 \`<style data-viz-style="${v.key}">\`（严禁删改资产隔离 CSS），请通过 \`node tools/viz-ref.js "${fullId}" --embed --data <spec.json>\` 一步输出`);
        }

        // F2：真身结构特征类名指纹由 some() 升级为 every() 必全中，且报错不暗示刷分类名
        if (resolvedVar && Array.isArray(resolvedVar.fingerprints) && resolvedVar.fingerprints.length) {
          const allHit = resolvedVar.fingerprints.every((fp) => v.inner.indexOf(fp) >= 0);
          if (!allHit) {
            errors.push(`${pid} 检测到篡改 \`${fullId}\` 资产内部结构或样式 Token（严禁套壳自绘），请通过 \`node tools/viz-ref.js "${fullId}" --embed --data <spec.json>\` 复用全部官方样式 Token，仅替换业务文案与数值`);
          }
        }

        // F2：样式 Token + 核心几何骨相 + 柱图数图自洽硬核验
        const craftErrs = verifyCatalogCraftAndData(pid, v.key, resolvedVar ? resolvedVar.id : v.variant, v.inner);
        craftErrs.forEach((ce) => errors.push(ce));

        // Catalog 样板演示文案残留拦截（只复刻样式 Token 与骨架，严禁原样照搬样板演示数据与元副标题）
        const hitMeta = SAMPLE_META_PHRASES.filter((p) => v.plain.indexOf(p) >= 0);
        const hitPairs = SAMPLE_ENTITY_PAIRS.filter(([a, b]) => v.plain.indexOf(a) >= 0 && v.plain.indexOf(b) >= 0).map(([a, b]) => `${a}/${b}`);
        const embedsPlain = loadEmbedsPlain();
        const rawDemoPlain = embedsPlain.get(fullId.toUpperCase()) || '';
        const sim = rawDemoPlain ? textShingleSimilarity(v.plain, rawDemoPlain) : 0;
        if (hitMeta.length || hitPairs.length || sim >= 0.72) {
          const reasons = [];
          if (hitMeta.length) reasons.push(`残留样板元副标题「${hitMeta[0]}」`);
          if (hitPairs.length) reasons.push(`残留样板示例实体「${hitPairs[0]}」`);
          if (sim >= 0.72) reasons.push(`与 Catalog 原始样板文案重合度 ${Math.round(sim * 100)}% ≥ 72%`);
          errors.push(`${pid} \`${fullId}\` 疑似直接照搬 Catalog 演示文案（${reasons.join('；')}）：只复刻样式 Token 与骨架类名，标题/节点/数值必须全部替换为本需求真实业务仿真数据（桑基/拓扑用 \`node tools/viz-engine.js\` 重算）`);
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

    // 4. 高频 Catalog 语义硬锁（v2.4：支持真失配 CATALOG_MISMATCH + Clone & Polish 合法走 REF，已覆盖几何继续硬锁）
    const usedKeys = new Set(vizes.map((v) => v.key));
    const usedFullKeys = new Set(vizes.map((v) => (v.variant ? `${v.key}#${v.variant}` : v.key).toUpperCase()));
    usedKeys.forEach((k) => { if (k && k !== 'REF') allUsedBaseKeys.add(k); });
    pageBaseKeysMap.set(pid, usedKeys);
    pageFullKeysMap.set(pid, usedFullKeys);
    const refBlocks = vizes.filter((v) => v.key === 'REF');
    const v2Count = vizes.filter((v) => /^VIZ2-/.test(v.key)).length;
    const refDeclsText = decls.filter((d) => d.key === 'REF').map((d) => d.text).join(' ');
    const hasMismatchRefDecl = refBlocks.length > 0 && /(?:CATALOG_MISMATCH|几何冲突|槽位冲突|库外新几何|失配|Clone\s*&\s*Polish|资产库待补)/i.test(refDeclsText) && refDeclsText.length >= 40;
    pageHasValidMismatchRefMap.set(pid, hasMismatchRefDecl);
    const pageLedgerCustom = blockLedger.found && blockLedger.rows.some((r) => {
      const pNumM = String(r.page || '').match(/(\d+)/);
      const targetPid = pNumM ? `Page-${pNumM[1].padStart(2, '0')}` : '';
      return (!targetPid || targetPid === pid) && (r.carrier === 'custom-viz' || r.shape === 'custom-shape' || (r.shape && !matchCatalogVariant(catalogRaw, r.shape, r.slot).matched));
    });
    const refInnerPlain = refBlocks.map((v) => v.plain + ' ' + v.inner).join(' ');
    const hasSankeySemantics = /(桑基|流向带|流带宽度|sankey)/i.test(wfPlain + ' ' + refDeclsText + ' ' + refInnerPlain)
      && (pageHasOutsideV2Svg || /sankey|流带|流向/i.test(refInnerPlain));
    const hasTopoSemantics = pageHasOutsideV2Svg && /(攻击路径|拓扑|遏制点|跳板|横向移动|链路图|路径全景)/.test(wfPlain + ' ' + refDeclsText)
      && !hasSankeySemantics && !(hasMismatchRefDecl && pageLedgerCustom);
    const hasStackedDistSemantics = refBlocks.some((rb) =>
      /(业务影响构成|堆叠|构成条|占比分布|对象分布|Top\s*\d+|排行)/i.test(rb.plain + ' ' + rb.inner)
      && !/(瀑布|trace|沙盘|对话轨|原理图|联动预览|指引卡)/i.test(rb.plain + ' ' + refDeclsText)
    ) && !(hasMismatchRefDecl && pageLedgerCustom);

    if (hasSankeySemantics && !usedKeys.has('VIZ2-SANKEY')) {
      errors.push(`${pid} 含桑基/流带语义却未装配 VIZ2-SANKEY#DEFAULT（严禁借 REF 手绘粗糙方块桑基！请用 \`node tools/viz-ref.js "VIZ2-SANKEY#DEFAULT" --embed\` + \`node tools/viz-engine.js --sankey\` 按真实业务数据还原）`);
    }

    if (hasTopoSemantics && !usedKeys.has('VIZ2-ATTACK-PATH') && !usedKeys.has('VIZ2-AGG-TOPO') && !usedKeys.has('VIZ2-LINK-SEGMENTS') && !usedKeys.has('VIZ-08-B') && !usedKeys.has('VIZ-08-C') && !usedKeys.has('VIZ-08-E')) {
      errors.push(`${pid} 含攻击路径/拓扑语义却未装配 VIZ2-ATTACK-PATH#DEFAULT / VIZ2-AGG-TOPO#N21|12N|M2N / VIZ2-LINK-SEGMENTS（严禁编造借口走 REF 绕过现成 Catalog 拓扑资产）`);
    }

    if ((pageHasKpi || refBlocks.some((rb) => /(KPI|指标条|核心指标|总分构成|分段点击过滤)/i.test(rb.plain + ' ' + refDeclsText))) && !usedKeys.has('VIZ2-KPI-STRIP') && !usedKeys.has('VIZ-01-A') && !usedKeys.has('VIZ-01-A2') && !usedKeys.has('VIZ-01-B2')) {
      errors.push(`${pid} 含 ≥3 项顶部 KPI 指标条/构成条却未装配 VIZ2-KPI-STRIP#A~F（严禁编造“不支持分段点击过滤”等借口走 REF——VIZ2-KPI-STRIP#E 天然内置 kpi-stack-seg + data-kpi-filter 点击过滤！请运行 \`node tools/viz-ref.js "VIZ2-KPI-STRIP#E" --embed\`）`);
    }

    if (hasStackedDistSemantics && !usedKeys.has('VIZ2-CHART-BAR') && !usedKeys.has('VIZ2-OBJ-DIST') && !usedKeys.has('VIZ2-CHARTS-CORE')) {
      errors.push(`${pid} 含业务影响构成/堆叠占比/对象分布语义却落成 REF 手绘（请装配 VIZ2-CHART-BAR#STACKED·HBAR 或 VIZ2-OBJ-DIST#DIST/#CLUSTER/#BAR-RANK/#RANK/#C/#D，严禁手绘单色粗条敷衍）`);
    }

    // F2 #3：UI 工艺黑话泄露拦截（如副标题直接写“柱宽 5px · 流带 .19 透明度 / 堆叠柱 · 总量与内部对象构成同屏”）
    const jargonHit = wfPlain.match(UI_CRAFT_JARGON_RE);
    if (jargonHit) {
      errors.push(`${pid} 产品界面文案中泄露了设计工艺参数黑话「${jargonHit[0]}」（违反 5.0 铁律 26：规格参数与图表类型名只进附录与批注，严禁写进 UI 标题/副标题）`);
    }

    // F4 #1：同页禁止 VIZ2-KPI-STRIP 与旧 .wf-kpi--strip 双份叠加
    if (usedKeys.has('VIZ2-KPI-STRIP')) {
      const wfWithoutV2Kpi = stripBalancedVizBlocks(wf, 'VIZ2-KPI-STRIP');
      // 仅在未拆进独立子 Tab 面板的同页主体内拦截叠加
      if (/\bwf-kpi--strip\b/.test(wfWithoutV2Kpi) && !/data-wf-pane=/.test(wfWithoutV2Kpi)) {
        errors.push(`${pid} 同页叠加了两份 KPI 统计条（已装配 VIZ2-KPI-STRIP，又保留了旧 .wf-kpi--strip）：Part2 装配 VIZ2-KPI-STRIP 是【替换】Part1 概念稿顶部的统计条，而非【叠加】两份 KPI，请删除多余的旧统计条`);
      }
    }

    // 全页 REF 滥用红线：同页 ≥2 个 REF 且 0 个 VIZ2-*，同时具备标准概览/图表语义时直接阻断（真失配且已合规登记时放行）
    if (refBlocks.length >= 2 && v2Count === 0 && !(hasMismatchRefDecl && pageLedgerCustom) && (pageHasKpi || hasSankeySemantics || hasTopoSemantics || hasStackedDistSemantics)) {
      errors.push(`${pid} 出现全页 REF 滥用（${refBlocks.length} 个 REF、0 个 VIZ2-* 在册资产）：命中高频可视化语义时必须优先从 01-catalog/ 装配真实 VIZ2-*#VARIANT`);
    }
  });

  // 4.5 前置契约（主防线 · v2.4 四段式匹配协议）：Part1 block-ledger 1:1 跨文件强承接 + shape↔geometry 精确变体校验
  if (ledgerVizRows.length) {
    ledgerVizRows.forEach((row) => {
      const pNumM = String(row.page || '').match(/(\d+)/);
      const targetPid = pNumM ? `Page-${pNumM[1].padStart(2, '0')}` : '';
      const pageKeys = targetPid && pageBaseKeysMap.has(targetPid) ? pageBaseKeysMap.get(targetPid) : null;
      const pageFullKeys = targetPid && pageFullKeysMap.has(targetPid) ? pageFullKeysMap.get(targetPid) : null;

      // 若 Part1 标了精确 shape，先查 Catalog 路由器判断是 MATCH 还是合法 CATALOG_MISMATCH
      if (row.shape) {
        if (row.shape === 'custom-shape') {
          return; // 库外新几何合法走 REF Clone & Polish
        }
        const mRes = matchCatalogVariant(catalogRaw, row.shape, row.slot);
        if (!mRes.matched) {
          // 真正的 Catalog 失配：合法放行 REF（要求该页存在带失配说明的 REF 声明，不允许无账丢弃）
          const okRef = (targetPid && pageHasValidMismatchRefMap.get(targetPid)) || [...pageHasValidMismatchRefMap.values()].some(Boolean);
          if (!okRef && pageKeys && !pageKeys.has('REF')) {
            errors.push(`Part1 block-ledger 区块 ${row.page || '某页'}「${row.blockName}」(shape=${row.shape}) 触发 CATALOG_MISMATCH，Part2 未声明 data-viz="REF"（Clone & Polish）也未承接`);
          }
          return;
        }
        const expectedFullKeys = mRes.candidates.map((c) => `${c.item.key}#${c.variant.id}`.toUpperCase());
        const expectedBaseKeys = [...new Set(mRes.candidates.map((c) => c.item.key.toUpperCase()))];
        requiredByLedger.push({ ...row, requiredKeys: expectedBaseKeys, expectedVariants: expectedFullKeys });
        const hitExactInPage = pageFullKeys ? expectedFullKeys.some((fk) => pageFullKeys.has(fk)) : false;
        const hitExactOverall = expectedFullKeys.some((fk) => allUsedVariantKeys.has(fk));
        if (!hitExactInPage && !hitExactOverall) {
          // 特别给出精准诊断：如 linear-chain 误套 ATTACK-PATH#DEFAULT，或 single-rank-list 误套三合一 OBJ-DIST#A
          const actualInPage = pageFullKeys ? [...pageFullKeys].join(' / ') : '无';
          errors.push(`Part1→Part2 几何/变体错配：${row.page || '某页'}「${row.blockName || row.carrier}」定性为 shape=\`${row.shape}\`${row.slot ? ` (slot=\`${row.slot}\`)` : ''}，唯一匹配变体为 ${expectedFullKeys.join(' / ')}（当前页面装配：${actualInPage}；严禁跨几何硬套或用三合一复合件倒灌冗余子块！）`);
        }
        return;
      }

      // 兼容旧版 4 列 block-ledger（无 shape 字段时退回 carrier 大类承接）
      const allowedV2 = CARRIER_TO_VIZ2[row.carrier] || [];
      if (!allowedV2.length) return;
      requiredByLedger.push({ ...row, requiredKeys: allowedV2 });
      const hitInPage = pageKeys ? allowedV2.some((k) => pageKeys.has(k)) : false;
      const hitOverall = allowedV2.some((k) => allUsedBaseKeys.has(k));
      if (!hitInPage && !hitOverall) {
        errors.push(`Part1 block-ledger 前置定性未承接：${row.page || '某页'}「${row.blockName || row.carrier}」已定性为 \`${row.carrier}\`，Part2 必须装配 ${allowedV2.join(' / ')}（严禁降级为 REF 手绘或丢弃）`);
      }
    });
  }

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

  return { errors, warnings, pages, usedVariantKeys: [...allUsedVariantKeys], requiredByLedger, skipped: false };
}

if (require.main === module) {
  const spec = process.argv[2];
  const sketch = process.argv[3] || '';
  if (!spec || !fs.existsSync(spec)) {
    console.log('用法: node tools/viz-audit.js <design-spec.html> [草图.html]');
    process.exit(2);
  }
  const sketchHtml = sketch && fs.existsSync(sketch) ? fs.readFileSync(sketch, 'utf-8') : '';
  const res = audit(fs.readFileSync(spec, 'utf-8'), { sketchHtml });
  if (res.skipped) {
    console.log('PASS|说明书未出现可视化件（无 data-viz / viz-decl / 非图标 SVG / KPI 条），本项自适应跳过');
    process.exit(0);
  }
  if (res.errors.length) {
    console.log('FAIL|' + [...new Set(res.errors)].join('；'));
    process.exit(1);
  }
  const n = res.pages.reduce((a, p) => a + p.keys.length, 0);
  console.log(`PASS|件型与变体真身对账通过（v2.3 前定后锁）：${res.pages.length} 页 / ${n} 个可视化件，键与 #VARIANT 在册、真源特征指纹命中`);
  process.exit(0);
}

module.exports = { audit, CARRIER_TO_VIZ2, VALID_BLOCK_CARRIERS, parseBlockLedger };
