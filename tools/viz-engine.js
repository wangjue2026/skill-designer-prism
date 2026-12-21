#!/usr/bin/env node
/**
 * 织雨 · 零依赖精密 SVG 几何绘图微引擎 (Craft-Layer Visualization Engine)
 *
 * 设计理念（工艺层与形态层解耦）：
 *   - 只负责「模型肉眼难以手算精确的纯几何与布局计算」（防重叠坐标、三次贝塞尔连线、
 *     桑基流带闭合路径、时间轴比例映射、色阶归一化），绝不锁死业务视觉风格与创新形态；
 *   - 支持在 Node 端预渲染为纯静态 SVG 字符串（嵌入单文件原型 HTML，无 JS 亦可见），
 *     也支持作为纯几何工具在浏览器端动态交互渲染。
 *
 * 导出函数：
 *   - renderLayeredTopoSVG(spec)  : 分层全局拓扑 / 攻击路径 / 机理图 SVG（自动算坐标 + 贝塞尔边）
 *   - renderSankeySVG(spec)       : 多列桑基流转图 SVG（自动按比例算柱高 + 闭合贝塞尔流带）
 *   - renderWaterfallHTML(spec)   : 精确比例时间轴 Trace 瀑布图 HTML
 */
'use strict';

let _svgUid = 0;
function nextSvgUid(spec, prefix) {
  if (spec && spec.idPrefix) return esc(spec.idPrefix);
  return prefix + (++_svgUid);
}

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/**
 * 分层拓扑 / 机理路径 SVG 渲染器
 * spec = {
 *   width?: 900, height?: 300,
 *   layers: [{ title: '入口层', nodes: [{ id, label, sub?, accent?, badge?, risk?, go? }] }],
 *   edges: [{ from, to, label?, risk?, dashed?, weight? }]
 * }
 */
function renderLayeredTopoSVG(spec) {
  const W = spec.width || 900;
  const H = spec.height || 300;
  const layers = spec.layers || [];
  const edges = spec.edges || [];
  const padX = 28, padTop = 36, padBot = 20;
  const colW = (W - padX * 2) / Math.max(layers.length, 1);
  const nodeW = Math.min(168, colW - 36);
  const nodeH = 54;
  const pos = {};
  const parts = [];
  const uid = nextSvgUid(spec, 'lt');
  const shId = `viz-sh-${uid}`;
  const arrNId = `arr-n-${uid}`;
  const arrRId = `arr-r-${uid}`;

  // defs: 阴影滤镜 + 箭头（加唯一后缀，防多步骤/多 Tab 切换前图 display:none 时 url(#id) 失效）
  parts.push(`<defs>
    <filter id="${shId}" x="-10%" y="-10%" width="120%" height="130%">
      <feDropShadow dx="0" dy="2" stdDeviation="3" flood-color="#0F172A" flood-opacity="0.07"/>
    </filter>
    <marker id="${arrNId}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#94A3B8"/>
    </marker>
    <marker id="${arrRId}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#D9363E"/>
    </marker>
  </defs>`);

  // 泳道背景与节点坐标计算
  layers.forEach((layer, li) => {
    const cx = padX + colW * li + colW / 2;
    const laneX = padX + colW * li + 6;
    parts.push(`<rect x="${laneX.toFixed(1)}" y="8" width="${(colW - 12).toFixed(1)}" height="${H - 16}" rx="8" fill="#F8FAFC" stroke="#EEF1F6" stroke-dasharray="4 4"/>`);
    parts.push(`<text x="${cx.toFixed(1)}" y="26" text-anchor="middle" font-size="12" font-weight="600" fill="#64748B">${esc(layer.title || '')}</text>`);
    const nodes = layer.nodes || [];
    const availH = H - padTop - padBot;
    const stepY = availH / Math.max(nodes.length, 1);
    nodes.forEach((nd, ni) => {
      const x = cx - nodeW / 2;
      const y = padTop + stepY * ni + (stepY - nodeH) / 2;
      pos[nd.id] = { x, y, w: nodeW, h: nodeH, cx, cy: y + nodeH / 2, rx: x + nodeW, lx: x };
    });
  });

  // 贝塞尔连线（先画正常边，再画风险高亮边确保置顶）
  const orderedEdges = edges.slice().sort((a, b) => (a.risk ? 1 : 0) - (b.risk ? 1 : 0));
  orderedEdges.forEach((e) => {
    const a = pos[e.from], b = pos[e.to];
    if (!a || !b) return;
    const x1 = a.rx, y1 = a.cy, x2 = b.lx, y2 = b.cy;
    const dx = Math.max(36, (x2 - x1) * 0.45);
    const stroke = e.risk ? '#D9363E' : '#94A3B8';
    const sw = e.weight || (e.risk ? 2.4 : 1.5);
    const dash = e.dashed ? ' stroke-dasharray="5 4"' : '';
    const marker = e.risk ? `url(#${arrRId})` : `url(#${arrNId})`;
    parts.push(`<path d="M ${x1.toFixed(1)},${y1.toFixed(1)} C ${(x1 + dx).toFixed(1)},${y1.toFixed(1)} ${(x2 - dx).toFixed(1)},${y2.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}" fill="none" stroke="${stroke}" stroke-width="${sw}"${dash} marker-end="${marker}"/>`);
    if (e.label) {
      const mx = (x1 + x2) / 2, my = (y1 + y2) / 2 - 6;
      const lbW = Math.max(48, e.label.length * 9 + 16);
      parts.push(`<rect x="${(mx - lbW / 2).toFixed(1)}" y="${(my - 11).toFixed(1)}" width="${lbW}" height="18" rx="9" fill="${e.risk ? '#FFF1F0' : '#FFFFFF'}" stroke="${e.risk ? '#FFA39E' : '#E2E8F0'}"/>`);
      parts.push(`<text x="${mx.toFixed(1)}" y="${(my + 2).toFixed(1)}" text-anchor="middle" font-size="12" font-weight="${e.risk ? '600' : '400'}" fill="${e.risk ? '#D9363E' : '#454C59'}">${esc(e.label)}</text>`);
    }
  });

  // 节点绘制
  layers.forEach((layer) => {
    (layer.nodes || []).forEach((nd) => {
      const p = pos[nd.id];
      const accent = nd.accent || (nd.risk ? '#D9363E' : '#1C6EFF');
      const border = nd.border || (nd.risk ? '#FFA39E' : '#DCE3EE');
      const fill = nd.risk ? '#FFFDFD' : '#FFFFFF';
      const goAttr = nd.go ? ` data-go="${esc(nd.go)}" data-act="node-${esc(nd.id)}"` : '';
      parts.push(`<g class="svg-node"${goAttr} data-node="${esc(nd.id)}">`);
      parts.push(`  <rect x="${p.x.toFixed(1)}" y="${p.y.toFixed(1)}" width="${p.w}" height="${p.h}" rx="6" fill="${fill}" stroke="${border}" stroke-width="${nd.risk ? 1.25 : 1}" filter="url(#${shId})"/>`);
      parts.push(`  <text x="${(p.x + 14).toFixed(1)}" y="${(p.y + 23).toFixed(1)}" font-size="12" font-weight="600" fill="#1E293B">${esc(nd.label)}</text>`);
      if (nd.sub) {
        parts.push(`  <text x="${(p.x + 14).toFixed(1)}" y="${(p.y + 41).toFixed(1)}" font-size="12" fill="#64748B">${esc(nd.sub)}</text>`);
      }
      if (nd.badge) {
        const bw = Math.max(24, String(nd.badge).length * 7 + 12);
        parts.push(`  <rect x="${(p.rx - bw - 6).toFixed(1)}" y="${(p.y - 8).toFixed(1)}" width="${bw}" height="17" rx="8.5" fill="${accent}"/>`);
        parts.push(`  <text x="${(p.rx - bw / 2 - 6).toFixed(1)}" y="${(p.y + 4).toFixed(1)}" text-anchor="middle" font-size="12" font-weight="600" fill="#FFFFFF">${esc(nd.badge)}</text>`);
      }
      parts.push(`</g>`);
    });
  });

  return `<svg class="viz-svg" data-viz-generated="engine" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">\n${parts.join('\n')}\n</svg>`;
}

/**
 * 桑基流转图 SVG 渲染器（v2.2 · 100% 对齐 VIZ2-SANKEY#DEFAULT Catalog 真源工艺与指纹）
 *
 * 工艺基准（对齐 00-foundation/viz-overlay-tokens.json 与 01-catalog/03-topology/sankey-flow.html）：
 *   - 纤细节点柱 barW = 5px, rx = 2.5；
 *   - 柔和流带 fill-opacity = 0.19（无粗糙边框与杂乱虚线），挂 class="sankey-flow"；
 *   - 节点分组挂 class="sankey-node"，采用 11px/500 标题 + 10px .num 轻量数值字阶，中列配半透白底衬底防文字被流带遮挡；
 *   - 默认色板取自 viz-overlay-tokens.json dataSequence 与 semanticViz（禁止暗沉 UI 文本色）。
 *
 * spec = {
 *   width?: 1040, height?: 236, unit?: '',
 *   columns: [[{ id, label, value, color?, sub? }], ...],
 *   flows: [{ from, to, value, color?, risk? }]
 * }
 */
function renderSankeySVG(spec) {
  const W = spec.width || 1040;
  const H = spec.height || 236;
  const cols = spec.columns || [];
  const flows = spec.flows || [];
  const unit = spec.unit != null ? String(spec.unit) : '';
  const padX = spec.padX || Math.min(130, Math.max(96, Math.round(W * 0.12)));
  const padY = 18;
  const barW = spec.barW || 5;
  const gapY = spec.gapY || 14;
  const usableH = Math.max(40, H - padY * 2);
  const stepX = cols.length > 1 ? (W - padX * 2 - barW) / (cols.length - 1) : 0;
  const SEQ = ['#1C6EFF', '#0BA7B5', '#6366F1', '#12A679', '#F59E0B', '#8B5CF6', '#EC4899', '#64748B'];
  const nPos = {};
  const parts = [];

  cols.forEach((col, ci) => {
    const x = padX + stepX * ci;
    const sum = col.reduce((s, n) => s + (n.value || 1), 0) || 1;
    const totalGap = Math.max(0, col.length - 1) * gapY;
    const scale = Math.max(0.01, (usableH - totalGap) / sum);
    let curY = padY;
    col.forEach((n, ni) => {
      const h = Math.max(14, (n.value || 1) * scale);
      const color = n.color || SEQ[(ci * 3 + ni) % SEQ.length];
      nPos[n.id] = { x, y: curY, h, val: n.value || 1, outY: curY, inY: curY, scale, color, label: n.label, sub: n.sub, ci };
      curY += h + gapY;
    });
  });

  // 1. 绘制柔和闭合贝塞尔流带（class="sankey-flow" 满足 VIZ2-SANKEY 指纹）
  flows.forEach((f, idx) => {
    const a = nPos[f.from], b = nPos[f.to];
    if (!a || !b) return;
    const hA = Math.max(2, (f.value / a.val) * a.h);
    const hB = Math.max(2, (f.value / b.val) * b.h);
    const x1 = a.x + barW, y1a = a.outY, y1b = a.outY + hA;
    const x2 = b.x, y2a = b.inY, y2b = b.inY + hB;
    a.outY += hA;
    b.inY += hB;
    const mx = (x1 + x2) / 2;
    const fill = f.color || (f.risk ? '#D9363E' : b.color || '#64748B');
    const op = f.opacity != null ? String(f.opacity) : '0.19';
    const d = `M ${x1.toFixed(1)},${y1a.toFixed(1)} C ${mx.toFixed(1)},${y1a.toFixed(1)} ${mx.toFixed(1)},${y2a.toFixed(1)} ${x2.toFixed(1)},${y2a.toFixed(1)} ` +
              `L ${x2.toFixed(1)},${y2b.toFixed(1)} C ${mx.toFixed(1)},${y2b.toFixed(1)} ${mx.toFixed(1)},${y1b.toFixed(1)} ${x1.toFixed(1)},${y1b.toFixed(1)} Z`;
    parts.push(`<path class="sankey-flow" data-from="${esc(f.from)}" data-to="${esc(f.to)}" data-idx="${idx}" d="${d}" fill="${fill}" fill-opacity="${op}"><title>${esc(a.label)} → ${esc(b.label)}：${f.value}${esc(unit)}</title></path>`);
  });

  // 2. 绘制纤细节点柱与轻量双行字阶标签（class="sankey-node" 满足 VIZ2-SANKEY 指纹）
  const estTextW = (s) => {
    let w = 0;
    for (const ch of String(s || '')) w += /[\u4e00-\u9fff]/.test(ch) ? 11.2 : 6.4;
    return Math.ceil(w);
  };
  Object.keys(nPos).forEach((id) => {
    const n = nPos[id];
    const isFirst = n.ci === 0;
    const isMid = n.ci > 0 && n.ci < cols.length - 1;
    const subTxt = n.sub != null ? String(n.sub) : `${n.val}${unit ? ' ' + unit : ''}`;
    const midY = n.y + n.h / 2;
    const tx = isFirst ? (n.x - 10) : (isMid ? (n.x + barW + 10) : (n.x + barW + 10));
    const anchor = isFirst ? 'end' : 'start';
    let backing = '';
    if (isMid) {
      const boxW = Math.max(estTextW(n.label), estTextW(subTxt)) + 14;
      backing = `<rect x="${(n.x + barW + 4).toFixed(1)}" y="${(midY - 14.5).toFixed(1)}" width="${boxW}" height="29" rx="4" fill="rgba(255,255,255,0.86)"/>`;
    }
    parts.push(`<g class="sankey-node" data-id="${esc(id)}">
  <rect x="${n.x.toFixed(1)}" y="${n.y.toFixed(1)}" width="${barW}" height="${n.h.toFixed(1)}" rx="${(barW / 2).toFixed(1)}" fill="${n.color}"/>
  ${backing}
  <text x="${tx.toFixed(1)}" y="${(midY - 2).toFixed(1)}" text-anchor="${anchor}" font-size="11" font-weight="500" fill="#2F3540">${esc(n.label)}</text>
  <text x="${tx.toFixed(1)}" y="${(midY + 11).toFixed(1)}" text-anchor="${anchor}" font-size="10" fill="#8A92A1" class="num">${esc(subTxt)}</text>
</g>`);
  });

  return `<svg class="viz-svg" data-viz-generated="engine" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">\n${parts.join('\n')}\n</svg>`;
}

/**
 * 向上取整至干净坐标轴上限（确保任意数据值绝不超过轴最大刻度）
 */
function niceAxisMax(maxVal, ticks) {
  const n = ticks || 4;
  const v = Math.max(1, Number(maxVal) || 1);
  const rawStep = v / n;
  const pow = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const frac = rawStep / pow;
  const niceFrac = frac <= 1 ? 1 : (frac <= 2 ? 2 : (frac <= 2.5 ? 2.5 : (frac <= 5 ? 5 : 10)));
  return Math.ceil(niceFrac * pow * n);
}

const VIZ_SEQ = [
  { hex: '#1C6EFF', g1: '#458FFF', g2: '#8FBFFF' },
  { hex: '#0BA7B5', g1: '#20CC94', g2: '#6EE6B6' },
  { hex: '#6366F1', g1: '#6A6AFD', g2: '#9B9BFF' },
  { hex: '#12A679', g1: '#20CC94', g2: '#6EE6B6' },
  { hex: '#F59E0B', g1: '#FFC145', g2: '#FFE396' },
  { hex: '#8B5CF6', g1: '#8B5CF6', g2: '#C4B5FD' },
  { hex: '#EC4899', g1: '#F5654F', g2: '#FF957B' },
  { hex: '#64748B', g1: '#94A3B8', g2: '#CBD5E1' },
];

/**
 * 横向柱状图 SVG 渲染器（100% 对齐 VIZ2-CHART-BAR#HBAR 真源工艺）
 * spec = { width?: 520, height?: 220, sortDesc?: false, items: [{ name, value, color? }] }
 */
function renderHBarSVG(spec) {
  const rawItems = (spec.items || []).map((d) => ({ name: String(d.name || ''), value: Math.max(0, Number(d.value) || 0), color: d.color || '' }));
  const data = spec.sortDesc ? rawItems.slice().sort((a, b) => b.value - a.value) : rawItems;
  const W = spec.width || 520;
  const H = spec.height || Math.max(190, data.length * 36 + 40);
  const maxLabelChars = Math.max(4, ...data.map((d) => d.name.length));
  const padL = spec.padL || Math.min(160, Math.max(96, maxLabelChars * 11 + 18));
  const padR = 48, padT = 10, padB = 26, barH = 10;
  const plotW = Math.max(120, W - padL - padR);
  const plotH = Math.max(60, H - padT - padB);
  const maxV = spec.maxValue && spec.maxValue >= Math.max(1, ...data.map((d) => d.value))
    ? spec.maxValue
    : niceAxisMax(Math.max(1, ...data.map((d) => d.value)), 4);
  const step = plotH / Math.max(1, data.length);
  const uid = nextSvgUid(spec, 'hb');
  const gradId = `hb-g-${uid}`;
  const parts = [
    `<defs><linearGradient id="${gradId}" x1="1" y1="0" x2="0" y2="0"><stop offset="0%" stop-color="#458FFF"/><stop offset="100%" stop-color="#8FBFFF"/></linearGradient></defs>`
  ];
  for (let i = 0; i <= 4; i++) {
    const v = Math.round((maxV / 4) * i);
    const x = padL + (v / maxV) * plotW;
    parts.push(`<line x1="${x.toFixed(1)}" y1="${padT}" x2="${x.toFixed(1)}" y2="${padT + plotH}" stroke="#E1E5EB" stroke-width="1"/>`);
    parts.push(`<text x="${x.toFixed(1)}" y="${H - 8}" text-anchor="middle" font-size="11" fill="#6F7785" class="num">${v}</text>`);
  }
  data.forEach((d, i) => {
    const cy = padT + step * i + step / 2;
    const w = Math.max(2, (d.value / maxV) * plotW);
    const y = cy - barH / 2;
    const fill = d.color || `url(#${gradId})`;
    parts.push(`<g class="hb-row" data-i="${i}" data-val="${d.value}">
  <rect x="0" y="${(padT + step * i).toFixed(1)}" width="${W}" height="${step.toFixed(1)}" fill="transparent"/>
  <text x="${padL - 10}" y="${(cy + 4).toFixed(1)}" text-anchor="end" font-size="11.5" fill="#454C59">${esc(d.name)}</text>
  <rect class="hb-bar" x="${padL}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${barH}" rx="1.5" fill="${fill}"/>
  <text class="num hb-val" x="${(padL + w + 8).toFixed(1)}" y="${(cy + 4).toFixed(1)}" font-size="11.5" font-weight="600" fill="#2F3540">${d.value}</text>
</g>`);
  });
  return `<svg data-viz-generated="engine" viewBox="0 0 ${W} ${H}" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">\n${parts.join('\n')}\n</svg>`;
}

/**
 * 堆叠柱状图 SVG 渲染器（100% 对齐 VIZ2-CHART-BAR#STACKED 真源工艺：10px 柱宽、仅顶段圆角 <path>、下段 <rect>）
 * spec = { width?: 520, height?: 220, categories: [...], series: [{ name, color?, values: [...] }] }
 */
function renderStackedBarSVG(spec) {
  const cats = spec.categories || [];
  const defaultStackColors = ['#F5654F', '#FFC145', '#458FFF', '#20CC94', '#8B5CF6'];
  const series = (spec.series || []).map((s, idx) => ({
    name: String(s.name || `系列${idx + 1}`),
    color: s.color || defaultStackColors[idx % defaultStackColors.length],
    values: (s.values || []).map((v) => Math.max(0, Number(v) || 0)),
  }));
  const W = spec.width || 520;
  const H = spec.height || 220;
  const padL = 38, padR = 14, padT = 16, padB = 28, bw = 10;
  const plotW = Math.max(120, W - padL - padR);
  const plotH = Math.max(60, H - padT - padB);
  const totals = cats.map((_, ci) => series.reduce((sum, s) => sum + (s.values[ci] || 0), 0));
  const maxV = spec.maxValue && spec.maxValue >= Math.max(1, ...totals)
    ? spec.maxValue
    : niceAxisMax(Math.max(1, ...totals), 4);
  const step = plotW / Math.max(1, cats.length);
  const parts = [];
  for (let i = 0; i <= 4; i++) {
    const v = Math.round((maxV / 4) * i);
    const y = padT + plotH - (v / maxV) * plotH;
    parts.push(`<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="#E1E5EB"/>`);
    parts.push(`<text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="11" fill="#6F7785" class="num">${v}</text>`);
  }
  cats.forEach((c, ci) => {
    const cx = padL + step * ci + step / 2;
    const x = cx - bw / 2;
    let curY = padT + plotH;
    const segs = [];
    const ordered = series.slice().reverse().filter((s) => (s.values[ci] || 0) > 0);
    ordered.forEach((s, idx) => {
      const val = s.values[ci] || 0;
      const h = (val / maxV) * plotH;
      const y = curY - h;
      const isTop = idx === ordered.length - 1;
      if (isTop && h > 2) {
        const r = 1.5;
        segs.push(`  <path d="M ${x.toFixed(1)},${(y + r).toFixed(1)} Q ${x.toFixed(1)},${y.toFixed(1)} ${(x + r).toFixed(1)},${y.toFixed(1)} L ${(x + bw - r).toFixed(1)},${y.toFixed(1)} Q ${(x + bw).toFixed(1)},${y.toFixed(1)} ${(x + bw).toFixed(1)},${(y + r).toFixed(1)} L ${(x + bw).toFixed(1)},${(y + h).toFixed(1)} L ${x.toFixed(1)},${(y + h).toFixed(1)} Z" fill="${s.color}"><title>${esc(c)} · ${esc(s.name)}：${val}</title></path>`);
      } else {
        segs.push(`  <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${bw}" height="${h.toFixed(1)}" fill="${s.color}"><title>${esc(c)} · ${esc(s.name)}：${val}</title></rect>`);
      }
      curY = y;
    });
    parts.push(`<g class="sb-col" data-i="${ci}">
  <rect x="${(padL + step * ci + 4).toFixed(1)}" y="${padT}" width="${Math.max(10, step - 8).toFixed(1)}" height="${plotH}" fill="transparent"/>
${segs.join('\n')}
  <text x="${cx.toFixed(1)}" y="${H - 8}" text-anchor="middle" font-size="11" fill="#6F7785" class="num">${esc(c)}</text>
</g>`);
  });
  return `<svg data-viz-generated="engine" viewBox="0 0 ${W} ${H}" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">\n${parts.join('\n')}\n</svg>`;
}

/**
 * 分组对比柱状图 SVG 渲染器（100% 对齐 VIZ2-CHART-BAR#GROUPED 真源工艺：8px 子柱、4px 缝、rx=1.5、渐变填充）
 */
function renderGroupedBarSVG(spec) {
  const cats = spec.categories || [];
  const series = (spec.series || []).map((s, idx) => {
    const pal = VIZ_SEQ[idx % VIZ_SEQ.length];
    return {
      name: String(s.name || `系列${idx + 1}`),
      g1: s.g1 || pal.g1,
      g2: s.g2 || pal.g2,
      values: (s.values || []).map((v) => Math.max(0, Number(v) || 0)),
    };
  });
  const W = spec.width || 520;
  const H = spec.height || 220;
  const padL = 38, padR = 14, padT = 16, padB = 28, bw = 8, gap = 4;
  const plotW = Math.max(120, W - padL - padR);
  const plotH = Math.max(60, H - padT - padB);
  const flatMax = Math.max(1, ...series.flatMap((s) => s.values));
  const maxV = spec.maxValue && spec.maxValue >= flatMax ? spec.maxValue : niceAxisMax(flatMax, 4);
  const step = plotW / Math.max(1, cats.length);
  const uid = nextSvgUid(spec, 'gb');
  const defs = series.map((s, si) => `<linearGradient id="gb-${uid}-${si}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${s.g1}"/><stop offset="100%" stop-color="${s.g2}"/></linearGradient>`).join('');
  const parts = [`<defs>${defs}</defs>`];
  for (let i = 0; i <= 4; i++) {
    const v = Math.round((maxV / 4) * i);
    const y = padT + plotH - (v / maxV) * plotH;
    parts.push(`<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="#E1E5EB"/>`);
    parts.push(`<text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="11" fill="#6F7785" class="num">${v}</text>`);
  }
  const totalW = series.length * bw + Math.max(0, series.length - 1) * gap;
  cats.forEach((c, ci) => {
    const cx = padL + step * ci + step / 2;
    const rects = series.map((s, si) => {
      const val = s.values[ci] || 0;
      const h = (val / maxV) * plotH;
      const x = cx - totalW / 2 + si * (bw + gap);
      const y = padT + plotH - h;
      return `  <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${bw}" height="${h.toFixed(1)}" rx="1.5" fill="url(#gb-${uid}-${si})"><title>${esc(c)} · ${esc(s.name)}：${val}</title></rect>`;
    });
    parts.push(`<g class="gb-grp" data-i="${ci}">
  <rect x="${(padL + step * ci + 4).toFixed(1)}" y="${padT}" width="${Math.max(10, step - 8).toFixed(1)}" height="${plotH}" fill="transparent"/>
${rects.join('\n')}
  <text x="${cx.toFixed(1)}" y="${H - 8}" text-anchor="middle" font-size="11" fill="#6F7785">${esc(c)}</text>
</g>`);
  });
  return `<svg data-viz-generated="engine" viewBox="0 0 ${W} ${H}" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">\n${parts.join('\n')}\n</svg>`;
}

/**
 * 中心带总数环形构成图 HTML 渲染器（对齐 VIZ2-CHARTS-CORE#DONUT）
 */
function renderDonutHTML(spec) {
  const items = (spec.items || []).map((it, idx) => ({
    name: String(it.name || `项${idx + 1}`),
    value: Math.max(0, Number(it.value) || 0),
    color: it.color || VIZ_SEQ[idx % VIZ_SEQ.length].hex,
  }));
  const total = items.reduce((s, x) => s + x.value, 0) || 1;
  const r = 64, cx = 86, cy = 86, sw = 14;
  const circ = 2 * Math.PI * r;
  let offset = 0;
  const arcs = items.map((it) => {
    const len = (it.value / total) * circ;
    const dash = `${Math.max(1, len - 2).toFixed(1)} ${(circ - Math.max(1, len - 2)).toFixed(1)}`;
    const seg = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${it.color}" stroke-width="${sw}" stroke-dasharray="${dash}" stroke-dashoffset="${(-offset).toFixed(1)}" transform="rotate(-90 ${cx} ${cy})"/>`;
    offset += len;
    return seg;
  });
  const legRows = items.map((it) => {
    const pct = ((it.value / total) * 100).toFixed(1);
    return `<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;font-size:12px;padding:4px 0;">
      <span style="display:inline-flex;align-items:center;gap:6px;color:#454C59;"><i style="width:8px;height:8px;border-radius:2px;background:${it.color};display:inline-block;"></i>${esc(it.name)}</span>
      <span class="num" style="font-weight:600;color:#2F3540;">${it.value.toLocaleString()} <span style="color:#94A0B2;font-weight:400;margin-left:4px;">${pct}%</span></span>
    </div>`;
  }).join('\n');
  return `<div class="donut-layout" data-viz-generated="engine">
  <div style="width:172px;height:172px;flex-shrink:0;position:relative;">
    <svg data-viz-generated="engine" viewBox="0 0 172 172" width="172" height="172" xmlns="http://www.w3.org/2000/svg">
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#EEF1F6" stroke-width="${sw}"/>
      ${arcs.join('\n      ')}
      <text x="${cx}" y="${cy - 2}" text-anchor="middle" font-size="22" font-weight="700" fill="#1E232B" class="num">${total.toLocaleString()}</text>
      <text x="${cx}" y="${cy + 16}" text-anchor="middle" font-size="11" fill="#6F7785">${esc(spec.totalLabel || '总计')}${spec.unit ? ' (' + esc(spec.unit) + ')' : ''}</text>
    </svg>
  </div>
  <div style="flex:1;min-width:0;display:flex;flex-direction:column;justify-content:center;gap:2px;">${legRows}</div>
</div>`;
}

/**
 * 多维异构横向分段构成条 HTML 渲染器（100% 对齐 VIZ2-OBJ-DIST#D 真源工艺）
 * 支持 layout: 'grid'（通栏 2~4 列紧凑辅助卡，推荐用于主图下方辅助带）与 'stack'（侧栏/半宽纵向堆叠）
 */
function renderSegBarsHTML(spec) {
  const SOFT_SEG_PAL = ['#1C6EFF', '#0BA7B5', '#6366F1', '#12A679', '#F59E0B', '#94A0B2'];
  const rawRows = spec.rows || [];
  const layout = spec.layout || (rawRows.length >= 2 && rawRows.length <= 4 ? 'grid' : 'stack');
  const isGrid = layout === 'grid';
  const rows = rawRows.map((row, ri) => {
    const segs = (row.segments || []).map((s, si) => {
      const isLastOther = (row.segments || []).length >= 2 && si === (row.segments || []).length - 1 && /非核心|其他|其余|常规|低危|归档/.test(String(s.name || ''));
      const defCol = isLastOther ? '#CBD5E1' : SOFT_SEG_PAL[(ri === 0 ? si : (si === 0 ? 0 : (ri + si) % (SOFT_SEG_PAL.length - 1))) % SOFT_SEG_PAL.length];
      return {
        name: String(s.name || `子项${si + 1}`),
        value: Math.max(0, Number(s.value) || 0),
        color: s.color || defCol,
      };
    });
    const sum = segs.reduce((a, b) => a + b.value, 0) || 1;
    const total = row.total != null ? row.total : sum;
    const trackHtml = segs.map((s) => {
      const pct = ((s.value / sum) * 100).toFixed(1);
      return `<div class="seg-bar-seg" style="width:${pct}%;background:${s.color};" title="${esc(s.name)} ${s.value}${esc(row.unit || '')} (${pct}%)"></div>`;
    }).join('');
    const subsHtml = row.note
      ? `<div class="seg-bar-note">${esc(row.note)}</div>`
      : `<div class="seg-bar-subs">${segs.map((s) => `<span class="seg-bar-sub"><i class="seg-bar-dot" style="background:${s.color === '#CBD5E1' ? '#94A0B2' : s.color};"></i>${esc(s.name)} <b class="num">${s.value}</b></span>`).join('')}</div>`;
    return `<div class="seg-bar-row">
  <div class="seg-bar-head">
    <span class="seg-bar-title">${esc(row.label || '')}</span>
    <span class="seg-bar-total num">${Number(total).toLocaleString()}${row.unit ? `<span class="seg-bar-unit">${esc(row.unit)}</span>` : ''}</span>
  </div>
  <div class="seg-bar-track">${trackHtml}</div>
  ${subsHtml}
</div>`;
  }).join('\n');
  const cols = Math.min(4, Math.max(2, rawRows.length || 3));
  const cls = isGrid ? 'seg-bars-list is-grid' : 'seg-bars-list';
  const styleAttr = isGrid ? ` style="--seg-cols:${cols};"` : '';
  return `<div class="${cls}" data-seg-layout="${esc(layout)}" data-viz-generated="engine"${styleAttr}>\n${rows}\n</div>`;
}

/**
 * 独立 TopN 条目摘要榜 HTML 渲染器（对齐 VIZ2-OBJ-DIST#RANK / #BAR-RANK 真源工艺）
 * - #RANK (style='rich')：无进度条，左信息列（编号+风险胶囊 / 摘要 / 指标）‖ 右操作元信息列（来源 / 查看链路 / 置信度）
 * - #BAR-RANK (style='compact')：左侧 3px 语义细竖条 + 极淡比例底条 + 右对齐计数
 */
function renderRankListHTML(spec) {
  const mode = spec.style || 'rich';
  const toneAccent = (t) => (t === 'err' || t === 'high' ? '#D9363E' : (t === 'warn' || t === 'medium' ? '#FA721B' : (t === 'ok' ? '#12A679' : '#1C6EFF')));
  const pillCls = (t) => (t === 'err' || t === 'high' ? 'pill pill-err' : (t === 'warn' || t === 'medium' ? 'pill pill-warn' : (t === 'ok' ? 'pill pill-ok' : 'pill pill-mute')));
  const items = spec.items || [];
  let rowsHtml = '';
  if (mode === 'compact') {
    const maxV = Math.max(1, ...items.map((x) => Number(x.value) || 0));
    rowsHtml = items.map((it) => {
      const acc = it.color || toneAccent(it.tone || 'blue');
      const pct = it.pct != null ? Number(it.pct) : Math.round(((Number(it.value) || 0) / maxV) * 88);
      return `<div class="rank-row" style="--row-accent:${acc};--row-bg:rgba(28,110,255,0.05);">
  <div class="rank-bg-bar" style="width:${Math.min(100, Math.max(6, pct))}%;"></div>
  <span class="rank-title">${esc(it.title || it.summary || it.id || '')}</span>
  <span class="rank-meta"><b class="num" style="color:var(--text-primary);">${esc(it.value != null ? it.value : '')}</b>${it.meta ? `<span>${esc(it.meta)}</span>` : ''}</span>
</div>`;
    }).join('\n');
  } else {
    rowsHtml = items.map((it) => {
      const metricsHtml = Array.isArray(it.metrics) && it.metrics.length
        ? `<div class="rank-rich-sub">${it.metrics.map((m) => `<span>${esc(m)}</span>`).join('')}</div>`
        : '';
      return `<div class="rank-row is-rich">
  <div class="rank-rich-main">
    <div class="rank-rich-hd">
      <span class="rank-rich-id">${it.id ? `<span class="mono">${esc(it.id)}</span>` : ''}${it.title ? `<span>${esc(it.title)}</span>` : ''}${it.badge ? `<span class="${pillCls(it.tone || 'err')}">${esc(it.badge)}</span>` : ''}</span>
    </div>
    ${it.summary ? `<div class="rank-rich-summary" title="${esc(it.summary)}">${esc(it.summary)}</div>` : ''}
    ${metricsHtml}
  </div>
  <div class="rank-rich-side">
    ${it.source ? `<span class="rank-rich-src">${esc(it.source)}</span>` : ''}
    ${it.linkText ? `<span class="rank-rich-link">${esc(it.linkText)}</span>` : ''}
    ${it.scoreText ? `<span class="rank-rich-score num">${esc(it.scoreText)}</span>` : ''}
  </div>
</div>`;
    }).join('\n');
  }
  const footHtml = (spec.footerLink || spec.footerNote)
    ? `<div class="rank-card-foot"><span class="rank-card-foot-link">${esc(spec.footerLink || '')}</span><span class="num">${esc(spec.footerNote || '')}</span></div>`
    : '';
  return `<div class="rank-list" data-viz-generated="engine">\n${rowsHtml}\n</div>${footHtml}`;
}

/**
 * 三色分段对象分布卡 HTML 渲染器（对齐 VIZ2-OBJ-DIST#DIST 独立件）
 */
function renderTriDistHTML(spec) {
  const groups = (spec.groups || []).map((g) => {
    const ok = Number(g.ok) || 0, warn = Number(g.warn) || 0, err = Number(g.err) || 0;
    const total = g.total != null ? Number(g.total) : (ok + warn + err);
    const sum = Math.max(1, ok + warn + err);
    const okPct = ((ok / sum) * 100).toFixed(1);
    const warnPct = ((warn / sum) * 100).toFixed(1);
    const errPct = ((err / sum) * 100).toFixed(1);
    const labels = g.labels || ['正常', '一般', '差'];
    const errRate = g.errRate || `${labels[2]} ${errPct}%`;
    return `<div class="obj-dist-card">
  <div class="obj-dist-hd">
    <span><b class="num" style="font-size:22px;color:var(--text-primary);">${total}</b> <span style="font-size:12px;color:var(--text-muted);">${esc(g.unit || g.label || '')}</span></span>
    <span class="obj-dist-bad num">${esc(errRate)}</span>
  </div>
  <div class="seg-bar">
    <div class="seg-bar-part" style="width:${okPct}%;background:#12A679;"></div>
    <div class="seg-bar-part" style="width:${warnPct}%;background:#F59E0B;"></div>
    <div class="seg-bar-part" style="width:${errPct}%;background:#D9363E;"></div>
  </div>
  <div class="obj-stat-chips">
    <span class="obj-stat-chip"><span style="width:6px;height:6px;border-radius:50%;background:#12A679;"></span><span class="chip-lbl">${esc(labels[0])}</span><span class="chip-val num">${ok}</span></span>
    <span class="obj-stat-chip"><span style="width:6px;height:6px;border-radius:50%;background:#F59E0B;"></span><span class="chip-lbl">${esc(labels[1])}</span><span class="chip-val num">${warn}</span></span>
    <span class="obj-stat-chip"><span style="width:6px;height:6px;border-radius:50%;background:#D9363E;"></span><span class="chip-lbl">${esc(labels[2])}</span><span class="chip-val num">${err}</span></span>
  </div>
</div>`;
  }).join('\n');
  const cols = Math.min(4, Math.max(2, (spec.groups || []).length || 3));
  return `<div class="obj-dist-3" data-viz-generated="engine" style="margin-bottom:0;grid-template-columns:repeat(${cols},minmax(0,1fr));">\n${groups}\n</div>`;
}

/**
 * 异常共性特征聚类卡 HTML 渲染器（对齐 VIZ2-OBJ-DIST#CLUSTER 独立件）
 */
function renderClusterHTML(spec) {
  const isSingle = spec.layout === 'list' || spec.layout === 'single' || Number(spec.columns) === 1;
  const items = (spec.items || []).map((it) => {
    const col = it.tone === 'err' ? 'var(--sem-err-text)' : (it.tone === 'warn' ? 'var(--sem-warn-text)' : 'var(--color-blue)');
    return `<div class="cluster-item">
  <div style="display:flex;align-items:center;gap:6px;"><span class="cluster-tag">${esc(it.tag || '')}</span><b>${esc(it.name || '')}</b></div>
  <span style="font-size:11px;color:var(--text-muted);">${esc(it.metricLabel || '')} <b class="num" style="color:${col};">${esc(it.metricValue || '')}</b>${it.sub ? ` / ${esc(it.sub)}` : ''}</span>
</div>`;
  }).join('\n');
  return `<div class="cluster-grid${isSingle ? ' is-single' : ''}" data-viz-generated="engine">\n${items}\n</div>`;
}

/**
 * 顶部对象信息卡 HTML 渲染器（对齐 VIZ2-OBJ-HEADER#A / #B / #C / #D 四种排版变体）
 */
function renderObjHeaderHTML(spec) {
  const variant = String(spec.variant || 'A').toUpperCase();
  const pillCls = (t) => (t === 'err' || t === 'high' ? 'pill pill-err' : (t === 'warn' || t === 'medium' ? 'pill pill-warn' : (t === 'ok' ? 'pill pill-ok' : (t === 'blue' ? 'pill pill-blue' : 'pill pill-mute'))));
  const valTone = (t) => (t === 'err' ? ' style="color:var(--sem-err-text);"' : (t === 'warn' ? ' style="color:var(--sem-warn-text);"' : (t === 'ok' ? ' style="color:var(--sem-ok-text);"' : (t === 'blue' ? ' style="color:var(--color-blue);"' : ''))));
  const badgesHtml = (spec.badges || []).map((b) => `<span class="${pillCls(b.tone || 'blue')}">${esc(b.text)}</span>`).join('');
  const iconSvg = `<span class="obj-icon"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6l7-3z"/></svg></span>`;

  if (variant === 'B') {
    const metrics = (spec.metrics || []).slice(0, 5);
    const mHtml = metrics.map((m) => `<div class="obj-metric-cell"><span class="obj-metric-lbl">${esc(m.label)}</span><span class="obj-metric-val num"${valTone(m.tone)}>${esc(m.value)}</span></div>`).join('');
    return `<div class="obj-header-card is-metrics state-normal" data-viz-generated="engine">
  <div class="obj-metrics-left">
    <div class="obj-hd-top"><div class="obj-identity">${iconSvg}<b class="obj-name${spec.nameMono !== false ? ' mono' : ''}">${esc(spec.name || '对象详情')}</b>${badgesHtml}${spec.meta ? `<span class="obj-hd-meta">${esc(spec.meta)}</span>` : ''}</div></div>
    ${spec.sub ? `<div class="obj-hd-sub">${esc(spec.sub)}</div>` : ''}
  </div>
  <div class="obj-metrics-strip">${mHtml}</div>
  ${spec.actionText ? `<div class="obj-actions"><button class="btn-ghost" type="button">${esc(spec.actionText)}</button></div>` : ''}
</div>`;
  }

  if (variant === 'C') {
    const score = Math.min(100, Math.max(0, Number(spec.score != null ? spec.score : 88)));
    const sTone = spec.scoreTone || (score >= 80 ? 'err' : (score >= 50 ? 'warn' : 'ok'));
    const sCol = sTone === 'err' ? '#D9363E' : (sTone === 'warn' ? '#FA721B' : '#12A679');
    const sBg = sTone === 'err' ? '#FFE4E2' : (sTone === 'warn' ? '#FFE58F' : '#B7EB8F');
    const circ = 163.4;
    const dash = ((score / 100) * circ).toFixed(1);
    const fields = (spec.fields || []).slice(0, 4);
    const cols = Math.min(4, Math.max(2, fields.length || 4));
    const fieldsHtml = fields.map((f) => {
      const v = (f.value == null || String(f.value).trim() === '') ? '—' : String(f.value);
      const cls = [f.mono ? 'mono' : '', f.num ? 'num' : '', v === '—' ? 'is-empty' : ''].filter(Boolean).join(' ');
      return `<div class="obj-field"><label>${esc(f.label || '')}</label><span${cls ? ` class="${cls}"` : ''}${valTone(f.tone)}>${esc(v)}</span></div>`;
    }).join('');
    return `<div class="obj-header-card is-score state-normal" data-viz-generated="engine">
  <div class="obj-score-ring"><svg viewBox="0 0 64 64" width="64" height="64" xmlns="http://www.w3.org/2000/svg"><circle cx="32" cy="32" r="26" fill="none" stroke="${sBg}" stroke-width="5"/><circle cx="32" cy="32" r="26" fill="none" stroke="${sCol}" stroke-width="5" stroke-linecap="round" stroke-dasharray="${dash} ${circ}" transform="rotate(-90 32 32)"/><text x="32" y="34" text-anchor="middle" font-size="16" font-weight="700" fill="${sCol}" class="num">${score}</text><text x="32" y="46" text-anchor="middle" font-size="9.5" fill="#6F7785">${esc(spec.scoreLabel || '风险分')}</text></svg></div>
  <div class="obj-score-body">
    <div class="obj-hd-top">
      <div class="obj-identity"><b class="obj-name${spec.nameMono !== false ? ' mono' : ''}">${esc(spec.name || '对象详情')}</b>${badgesHtml}${spec.meta ? `<span class="obj-hd-meta">${esc(spec.meta)}</span>` : ''}</div>
      <div class="obj-actions">${spec.primaryAction ? `<button class="btn-primary" type="button">${esc(spec.primaryAction)}</button>` : ''}${spec.actionText ? `<button class="btn-ghost" type="button">${esc(spec.actionText)}</button>` : ''}</div>
    </div>
    <div class="obj-fields" style="grid-template-columns:repeat(${cols},minmax(0,1fr));">${fieldsHtml}</div>
  </div>
</div>`;
  }

  if (variant === 'D') {
    const fields = (spec.fields || []).slice(0, 5);
    const kvHtml = fields.map((f, idx) => {
      const sep = idx > 0 ? '<span class="obj-compact-sep"></span>' : '';
      const cls = [f.mono ? 'mono' : '', f.num ? 'num' : ''].filter(Boolean).join(' ');
      return `${sep}<span class="obj-compact-item">${esc(f.label || '')} <b${cls ? ` class="${cls}"` : ''}${valTone(f.tone)}>${esc(f.value != null ? f.value : '—')}</b></span>`;
    }).join('');
    return `<div class="obj-header-card is-compact state-normal" data-viz-generated="engine">
  <div class="obj-hd-top">
    <div class="obj-identity">${iconSvg}<b class="obj-name${spec.nameMono !== false ? ' mono' : ''}">${esc(spec.name || '对象详情')}</b>${badgesHtml}</div>
    ${spec.actionText ? `<div class="obj-actions"><button class="btn-ghost" type="button">${esc(spec.actionText)}</button></div>` : ''}
  </div>
  <div class="obj-compact-kv">${kvHtml}</div>
</div>`;
  }

  // 默认变体 A：标准 4~6 列自由字段网格
  const fields = (spec.fields || []).slice(0, 6);
  const cols = Math.min(6, Math.max(3, fields.length || 4));
  const fieldsHtml = fields.map((f) => {
    const v = (f.value == null || String(f.value).trim() === '') ? '—' : String(f.value);
    const cls = [f.mono ? 'mono' : '', f.num ? 'num' : '', v === '—' ? 'is-empty' : ''].filter(Boolean).join(' ');
    return `<div class="obj-field"><label>${esc(f.label || '')}</label><span${cls ? ` class="${cls}"` : ''}${valTone(f.tone)}>${esc(v)}</span></div>`;
  }).join('\n    ');
  return `<div class="obj-header-card state-normal" data-viz-generated="engine">
  <div class="obj-hd-top">
    <div class="obj-identity">${iconSvg}<b class="obj-name${spec.nameMono !== false ? ' mono' : ''}">${esc(spec.name || '对象详情')}</b>${badgesHtml}${spec.meta ? `<span class="obj-hd-meta">${esc(spec.meta)}</span>` : ''}</div>
    ${spec.actionText ? `<div class="obj-actions"><button class="btn-ghost" type="button">${esc(spec.actionText)}</button></div>` : ''}
  </div>
  ${spec.sub ? `<div class="obj-hd-sub">${esc(spec.sub)}</div>` : ''}
  <div class="obj-fields" style="grid-template-columns:repeat(${cols},minmax(0,1fr));">
    ${fieldsHtml}
  </div>
</div>`;
}

/**
 * 单条线性顺序多跳攻击链 SVG 渲染器（100% 对齐 VIZ2-ATTACK-PATH#LINEAR 真源工艺，吸收概念稿 P3 线性证据链）
 * spec = { width?: 1120, nodes: [{ id?, label, sub?, foot?, badgeTop?, role?: 'entry'|'target'|'kp'|'normal', status?: 'err'|'warn'|'ok' }] }
 */
function renderLinearPathSVG(spec) {
  const nodes = spec.nodes || [];
  const count = Math.max(1, nodes.length);
  const W = spec.width || 1120;
  const H = spec.height || 154;
  const padX = 16;
  const gap = count >= 7 ? 20 : 28;
  const nodeW = Math.max(108, Math.floor((W - padX * 2 - gap * Math.max(0, count - 1)) / count));
  const nodeH = 60;
  const startY = 38;
  const totalW = count * nodeW + Math.max(0, count - 1) * gap;
  const offsetX = Math.max(padX, Math.round((W - totalW) / 2));
  const uid = nextSvgUid(spec, 'lp');
  const arrId = `lp-arr-${uid}`;

  const parts = [
    `<defs><marker id="${arrId}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#D9363E"/></marker></defs>`,
  ];

  // 顺序箭头
  for (let i = 0; i < count - 1; i++) {
    const x1 = offsetX + i * (nodeW + gap) + nodeW;
    const x2 = offsetX + (i + 1) * (nodeW + gap) - 3;
    const cy = startY + nodeH / 2;
    parts.push(`<line class="lp-edge" data-edge-idx="${i}" x1="${x1}" y1="${cy}" x2="${x2}" y2="${cy}" stroke="#D9363E" stroke-width="1.5" marker-end="url(#${arrId})"/>`);
  }

  // 节点与底部证据注记（含 lp-node-rect 与 title 原生悬浮提示，兼容 CSS hover/点击聚焦态）
  nodes.forEach((n, idx) => {
    const x = offsetX + idx * (nodeW + gap);
    const role = n.role || (idx === 0 ? 'entry' : (idx === count - 1 ? 'target' : (n.badgeTop ? 'kp' : 'normal')));
    const fill = role === 'entry' ? '#EEF4FF' : (role === 'target' ? '#F4F8FF' : '#FFFFFF');
    const stroke = (role === 'kp' || n.highlight) ? '#4FA1FF' : (role === 'entry' || role === 'target' ? '#BFDBFE' : '#E1E5EB');
    const sw = (role === 'kp' || n.highlight) ? 1.5 : 1;
    const subCol = n.status === 'err' || role === 'target' ? '#D9363E' : (role === 'entry' ? '#1C6EFF' : '#6F7785');
    const badgeTop = n.badgeTop || n.badge || '';
    const bw = Math.max(36, String(badgeTop).length * 5.8 + 12);
    const badgeSvg = badgeTop
      ? `<rect x="${(nodeW - bw - 6).toFixed(1)}" y="-8" width="${bw.toFixed(1)}" height="15" rx="3.5" fill="#E8F4FF" stroke="#93C5FD" stroke-width="0.9"/><text x="${(nodeW - bw / 2 - 6).toFixed(1)}" y="2.5" text-anchor="middle" font-size="8.5" font-weight="600" fill="#1C6EFF" class="mono">${esc(badgeTop)}</text>`
      : '';
    const tip = `${n.label || ''}${badgeTop ? ' [' + badgeTop + ']' : ''}${n.sub ? ' · ' + n.sub : ''}${n.foot ? ' · ' + n.foot : ''}`;
    parts.push(`<g class="lp-node" data-node="${esc(n.id || ('hop-' + (idx + 1)))}" data-idx="${idx}" data-label="${esc(n.label || '')}" data-sub="${esc(n.sub || '')}" data-foot="${esc(n.foot || '')}" transform="translate(${x},${startY})">
  <title>${esc(tip)}</title>
  <rect class="lp-node-rect" width="${nodeW}" height="${nodeH}" rx="8" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>
  ${badgeSvg}
  <text x="${(nodeW / 2).toFixed(1)}" y="25" text-anchor="middle" font-size="12" font-weight="600" fill="#1E232B">${esc(n.label || '')}</text>
  ${n.sub ? `<text x="${(nodeW / 2).toFixed(1)}" y="44" text-anchor="middle" font-size="11" font-weight="${role === 'target' ? '600' : '400'}" fill="${subCol}" class="num">${esc(n.sub)}</text>` : ''}
  ${n.foot ? `<text x="${(nodeW / 2).toFixed(1)}" y="${nodeH + 22}" text-anchor="middle" font-size="11" fill="#6F7785" class="num">${esc(n.foot)}</text>` : ''}
</g>`);
  });

  return `<svg data-viz-generated="engine" viewBox="0 0 ${W} ${H}" width="100%" style="display:block;" xmlns="http://www.w3.org/2000/svg">\n${parts.join('\n')}\n</svg>`;
}

/**
 * 顶部 KPI 概览条 HTML 渲染器（100% 对齐 VIZ2-KPI-STRIP#D / #E / #F 真源工艺）
 */
function renderKpiStripHTML(spec) {
  const variant = String(spec.variant || 'E').toUpperCase();
  const toneColor = (tone) => {
    if (tone === 'err' || tone === 'danger' || tone === 'high') return 'var(--sem-err-text)';
    if (tone === 'warn' || tone === 'medium') return 'var(--sem-warn-text)';
    if (tone === 'ok' || tone === 'normal') return 'var(--sem-ok-text)';
    if (tone === 'blue' || tone === 'focus') return 'var(--color-blue)';
    return '#94A0B2';
  };
  const pillCls = (tone) => {
    if (tone === 'err' || tone === 'danger') return 'pill pill-err';
    if (tone === 'warn') return 'pill pill-warn';
    if (tone === 'ok') return 'pill pill-ok';
    if (tone === 'mute') return 'pill pill-mute';
    return 'pill pill-blue';
  };

  if (variant === 'D') {
    const items = spec.items || [];
    // 同组色点语法一致性防护：若 ≥3 项中仅孤立 1 项带 dotColor，自动忽略孤立圆点（避免同组视觉语法分裂；≥2 项风险分档如高/中/低危则正常保留）
    const dotCount = items.filter((x) => x && x.dotColor).length;
    const allowDot = !(items.length >= 3 && dotCount === 1);
    const html = items.map((it, idx) => {
      const lead = idx === 0 ? ' is-lead' : '';
      const dot = (allowDot && it.dotColor) ? `<span class="kpi-dot" style="background:${esc(it.dotColor)};"></span>` : '';
      const colorDecl = it.tone ? `color:${toneColor(it.tone)};` : '';
      const valStyle = colorDecl ? ` style="${colorDecl}"` : '';
      const valBoxStyle = ` style="text-align:left;${it.denominator == null ? colorDecl : ''}"`;
      const valHtml = it.denominator != null
        ? `<span${valStyle}>${esc(it.value)}</span><span style="font-size:15px;font-weight:500;color:var(--text-weak);"> / ${esc(it.denominator)}</span>`
        : esc(it.value);
      const sep = idx > 0 ? '<div class="kpi-ws-sep" aria-hidden="true"></div>' : '';
      return `${sep}<div class="kpi-ws-item${lead}" data-kpi-filter="${esc(it.label)} (${esc(it.value)})">
  <div class="kpi-ws-label">${dot}${esc(it.label)}</div>
  <div class="kpi-ws-val num"${valBoxStyle}>${valHtml}</div>
  ${it.sub ? `<div class="kpi-ws-sub">${esc(it.sub)}</div>` : ''}
</div>`;
    }).join('\n');
    return `<div data-viz-generated="engine"><div class="kpi-white-strip">\n${html}\n</div></div>`;
  }

  if (variant === 'F') {
    const items = spec.items || [];
    const cards = items.map((it) => {
      const acc = toneColor(it.tone || 'blue');
      return `<div class="kpi-status-card" style="--accent:${acc};" data-kpi-filter="${esc(it.label)} (${esc(it.value)})">
  <div class="kpi-status-top"><span>${esc(it.label)}</span>${it.badge ? `<span class="${pillCls(it.badgeTone || it.tone)}">${esc(it.badge)}</span>` : ''}</div>
  <div class="kpi-status-num num" style="color:${acc};">${esc(it.value)}</div>
  ${it.foot ? `<div class="kpi-status-foot">${esc(it.foot)}</div>` : ''}
</div>`;
    }).join('\n');
    return `<div data-viz-generated="engine"><div class="kpi-status-grid">\n${cards}\n</div></div>`;
  }

  // 默认变体 E：1 张总分构成主卡 + 2 张业务影响卡
  const lead = spec.lead || {};
  const segs = lead.segments || [];
  const segTotal = segs.reduce((s, x) => s + (Number(x.value) || 0), 0) || 1;
  const leadTotal = lead.total != null ? lead.total : segTotal;
  const stackSegs = segs.map((s) => {
    const pct = ((Number(s.value) || 0) / segTotal * 100).toFixed(1);
    const col = s.color || toneColor(s.tone);
    return `<div class="kpi-stack-seg" style="width:${pct}%;background:${col};" data-kpi-filter="${esc(s.label)} (${s.value})" title="${esc(s.label)} ${s.value} (${pct}%)"></div>`;
  }).join('');
  const stackLeg = segs.map((s) => {
    const pct = ((Number(s.value) || 0) / segTotal * 100).toFixed(1);
    const col = s.color || toneColor(s.tone);
    const numStyle = (s.tone === 'err' || s.tone === 'high') ? ` style="color:var(--sem-err-text);"` : '';
    return `<span class="kpi-leg-chip" data-kpi-filter="${esc(s.label)} (${s.value})"><span class="kpi-dot" style="background:${col};"></span>${esc(s.label)} <b class="num"${numStyle}>${Number(s.value).toLocaleString()}</b> <span style="color:var(--text-weak);">${pct}%</span></span>`;
  }).join('');

  const sideCards = (spec.cards || []).map((c) => {
    let valHtml = '';
    if (c.denominator != null) {
      valHtml = `<span class="kpi-comp-num num"><span style="color:${toneColor(c.tone || 'err')};">${esc(c.value)}</span><span style="font-size:16px;font-weight:500;color:var(--text-weak);"> / ${esc(c.denominator)}</span></span>`;
    } else {
      valHtml = `<span class="kpi-comp-num num" style="color:${toneColor(c.tone || 'blue')};">${esc(c.value)}</span>${c.unit ? `<span style="font-size:12px;color:var(--text-weak);">${esc(c.unit)}</span>` : ''}`;
    }
    let bodyHtml = '';
    if (c.progressPct != null) {
      bodyHtml += `<div class="kpi-prog-track"><div class="kpi-prog-fill" style="width:${Math.min(100, Math.max(0, Number(c.progressPct) || 0))}%;"></div></div>`;
    }
    if (Array.isArray(c.chips) && c.chips.length) {
      bodyHtml += `<div class="kpi-comp-legend">${c.chips.map((ch) => `<span class="kpi-leg-chip" data-kpi-filter="${esc(ch.label)} (${esc(ch.value)})">${esc(ch.label)} <b class="num"${ch.tone ? ` style="color:${toneColor(ch.tone)};"` : ''}>${esc(ch.value)}</b></span>`).join('')}</div>`;
    }
    if (c.foot) bodyHtml += `<div class="kpi-comp-foot">${esc(c.foot)}</div>`;
    return `<div class="kpi-comp-card">
  <div class="kpi-comp-hd"><span>${esc(c.title)}</span>${c.badge ? `<span class="${pillCls(c.badgeTone || c.tone)}">${esc(c.badge)}</span>` : ''}</div>
  <div class="kpi-comp-val-row">${valHtml}</div>
  ${bodyHtml}
</div>`;
  }).join('\n');

  return `<div data-viz-generated="engine"><div class="kpi-comp-grid">
  <div class="kpi-comp-card">
    <div class="kpi-comp-hd"><span>${esc(lead.title || '核心构成总览')}</span>${lead.badge ? `<span class="${pillCls(lead.badgeTone || 'blue')}">${esc(lead.badge)}</span>` : ''}</div>
    <div class="kpi-comp-val-row"><span class="kpi-comp-num num">${Number(leadTotal).toLocaleString()}</span>${lead.unit ? `<span style="font-size:12px;color:var(--text-weak);">${esc(lead.unit)}</span>` : ''}</div>
    <div class="kpi-stack-bar" role="img" aria-label="${esc(lead.title || '构成分布')}">${stackSegs}</div>
    <div class="kpi-comp-legend">${stackLeg}</div>
  </div>
  ${sideCards}
</div></div>`;
}

/**
 * 精确比例时间轴 Trace 瀑布图 HTML 渲染器
 * spec = { totalMs: 600, spans: [{ label, startMs, durMs, depth?, risk?, ok?, tag?, go? }] }
 */
function renderWaterfallHTML(spec) {
  const total = Math.max(spec.totalMs || 100, 1);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((r) => Math.round(total * r) + 'ms');
  const rows = (spec.spans || []).map((s) => {
    const left = Math.min(96, Math.max(0, (s.startMs / total) * 100));
    const width = Math.max(4, Math.min(100 - left, (s.durMs / total) * 100));
    const padL = (s.depth || 0) * 16;
    const bg = s.risk ? '#CF171D' : (s.ok ? '#12A679' : '#1C6EFF');
    const rowBg = s.risk ? 'background:#FFF8F8;' : '';
    const goAttr = s.go ? ` data-go="${esc(s.go)}"` : '';
    return `<div style="display:grid;grid-template-columns:34% 66%;align-items:center;padding:8px 14px;border-bottom:1px solid #EEF1F6;font-size:12px;cursor:pointer;${rowBg}"${goAttr}>
      <div style="padding-left:${padL}px;color:#1F232B;font-weight:${s.risk ? 600 : 400}">${esc(s.label)}${s.tag ? ` <span style="font-size:12px;color:${bg};margin-left:4px">[${esc(s.tag)}]</span>` : ''}</div>
      <div style="position:relative;height:20px;background:repeating-linear-gradient(to right,transparent,transparent calc(25% - 1px),#EEF1F6 calc(25% - 1px),#EEF1F6 25%);border-radius:3px;">
        <div class="seg" style="position:absolute;left:${left.toFixed(1)}%;width:${width.toFixed(1)}%;top:2px;height:16px;border-radius:3px;background:${bg};color:#FFF;font-size:12px;line-height:16px;padding:0 6px;white-space:nowrap;">${s.durMs}ms</div>
      </div>
    </div>`;
  }).join('\n');
  return `<div style="background:#FFF;border-radius:8px;overflow:hidden;box-shadow:0 1px 3px rgba(15,23,42,.04);">
    <div style="display:grid;grid-template-columns:34% 66%;padding:8px 14px;background:#F7F9FC;color:#64748B;font-size:12px;font-weight:600;border-bottom:1px solid #E5E8EF;">
      <div>调用链路节点</div>
      <div style="display:flex;justify-content:space-between;">${ticks.map((t) => `<span>${t}</span>`).join('')}</div>
    </div>
    ${rows}
  </div>`;
}

/**
 * 多列聚合链路拓扑 SVG 渲染器（v2.2 吸收概念稿流宽拓扑美学 · 原生适配 2fr 840px 与通栏 · 支持 3~4 列 + 柔和流宽 + 蓝环遏制点）
 * spec = {
 *   width?: 840, height?: auto, rowGap?: 72, cardH?: 52, topPad?: 44, bottomPad?: 28,
 *   columns: [{ title: '入口范围', width?: auto, nodes: [{ id, label, sub?, badgeTop?, badge?, tone?: 'blue'|'mint'|'peach'|'target', highlightRing?: boolean, status?: 'ok'|'warn'|'err' }] }],
 *   links: [{ from, to, status?: 'ok'|'warn'|'err', weight?: number }]
 * }
 */
function renderAggTopoSVG(spec) {
  const cols = spec.columns || [];
  const colCount = Math.max(1, cols.length);
  const W = spec.width || (colCount >= 4 ? 860 : 840);
  const rowGap = spec.rowGap || 74;
  const cardH = spec.cardH || 50;
  const topPad = spec.topPad || 44;
  const bottomPad = spec.bottomPad || 26;
  const padX = 20;

  const maxRows = Math.max(1, ...cols.map((c) => (c.nodes || []).length));
  const contentH = (maxRows - 1) * rowGap + cardH;
  const H = spec.height ? Math.max(spec.height, topPad + contentH + bottomPad) : (topPad + contentH + bottomPad);
  const innerContentH = H - topPad - bottomPad;

  // 按画布宽与列数自适应计算节点宽，确保 2fr (840px) 下 4 列零拥挤、零横滚条
  const defaultColW = Math.min(168, Math.max(120, Math.floor((W - padX * 2 - Math.max(0, colCount - 1) * 52) / colCount)));
  const colWidths = cols.map((c) => c.width || defaultColW);
  const sumW = colWidths.reduce((a, b) => a + b, 0);
  const gapX = colCount > 1 ? Math.max(36, (W - padX * 2 - sumW) / (colCount - 1)) : 0;

  const pos = {};
  const colMeta = [];
  let curX = padX;
  cols.forEach((col, ci) => {
    const cw = colWidths[ci];
    const nodes = col.nodes || [];
    const colSpan = nodes.length > 1 ? Math.min(rowGap, (innerContentH - cardH) / (nodes.length - 1)) : 0;
    const colContentH = (Math.max(1, nodes.length) - 1) * colSpan + cardH;
    const startY = topPad + (innerContentH - colContentH) / 2;
    colMeta.push({ x: curX, w: cw, title: col.title || '', ci });
    nodes.forEach((n, ni) => {
      const y = startY + ni * colSpan;
      pos[n.id] = { x: curX, y, w: cw, h: cardH, cx: curX + cw / 2, cy: y + cardH / 2, ci, node: n };
    });
    curX += cw + gapX;
  });

  const colTitles = colMeta.map((c) => c.title
    ? `<text x="${(c.x + c.w / 2).toFixed(1)}" y="22" text-anchor="middle" font-size="11.5" font-weight="600" fill="#6F7785">${esc(c.title)}</text>`
    : '').join('');

  // 流宽归一化：支持传入 weight（或按 status 赋柔和宽度），用半透明平滑贝塞尔流带替代杂乱红虚线
  const rawWeights = (spec.links || []).map((l) => Number(l.weight) || 0).filter((w) => w > 0);
  const maxW = rawWeights.length ? Math.max(...rawWeights) : 1;
  const linkSvg = (spec.links || []).map((l) => {
    const a = pos[l.from];
    const b = pos[l.to];
    if (!a || !b) return '';
    const x1 = a.x + a.w;
    const y1 = a.cy;
    const x2 = b.x;
    const y2 = b.cy;
    const mx = (x1 + x2) / 2;
    const d = Math.abs(y1 - y2) < 1 ? `M ${x1.toFixed(1)} ${y1.toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)}` : `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${mx.toFixed(1)} ${y1.toFixed(1)}, ${mx.toFixed(1)} ${y2.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;
    const st = l.status || 'ok';
    const stroke = st === 'err' ? '#D9363E' : (st === 'warn' ? '#FA721B' : '#94A3B8');
    const sw = l.weight
      ? (1.6 + (Math.max(0, Number(l.weight)) / maxW) * 4.4).toFixed(1)
      : (st === 'err' ? '3.4' : (st === 'warn' ? '2.2' : '1.6'));
    const op = st === 'err' ? '0.58' : (st === 'warn' ? '0.52' : '0.42');
    return `<g data-link-from="${esc(l.from)}" data-link-to="${esc(l.to)}" data-link-status="${st}">
      <path d="${d}" fill="none" stroke="transparent" stroke-width="14"/>
      <path d="${d}" fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" stroke-opacity="${op}"/>
    </g>`;
  }).join('\n');

  const nodeSvg = Object.values(pos).map((p) => {
    const n = p.node;
    const st = n.status || 'ok';
    const isFirstCol = p.ci === 0;
    const isLastCol = p.ci === colCount - 1;
    const tone = n.tone || (isFirstCol ? (st === 'err' ? 'blue' : (st === 'warn' ? 'peach' : 'mint')) : (isLastCol ? 'target' : 'white'));
    const fill = tone === 'blue' ? '#EEF4FF' : (tone === 'mint' ? '#ECF9F4' : (tone === 'peach' ? '#FFF4EE' : (tone === 'target' ? '#F4F8FF' : '#FFFFFF')));
    const stroke = tone === 'blue' ? '#BFDBFE' : (tone === 'mint' ? '#B7EB8F' : (tone === 'peach' ? '#FFE58F' : (tone === 'target' ? '#D6E4FF' : '#E1E5EB')));
    const subCol = (isLastCol && st === 'err') ? '#CF171D' : (tone === 'blue' ? '#1458CC' : (tone === 'mint' ? '#088060' : (tone === 'peach' ? '#A35F40' : '#454C59')));
    const badgeTop = n.badgeTop || n.badge || '';
    const bw = Math.max(36, String(badgeTop).length * 5.8 + 12);
    const badge = badgeTop
      ? `<rect x="${(p.w / 2 - bw / 2).toFixed(1)}" y="-8" width="${bw.toFixed(1)}" height="15" rx="7.5" fill="#E8F4FF" stroke="#BFDBFE" stroke-width="0.9"/><text x="${(p.w / 2).toFixed(1)}" y="2.5" text-anchor="middle" font-size="8.5" font-weight="600" fill="#1458CC" class="mono">${esc(badgeTop)}</text>`
      : '';
    const ring = n.highlightRing
      ? `<circle cx="${(p.w / 2).toFixed(1)}" cy="${(p.h / 2).toFixed(1)}" r="${Math.min(p.w, p.h) * 0.56}" fill="none" stroke="#1C6EFF" stroke-width="1.4" stroke-dasharray="4 3" opacity="0.72"/>`
      : '';
    return `<g data-node-id="${esc(n.id)}" transform="translate(${p.x.toFixed(1)},${p.y.toFixed(1)})">
      <rect x="0" y="0" width="${p.w}" height="${p.h}" rx="7" fill="${fill}" stroke="${stroke}" stroke-width="1"/>
      ${ring}
      <text x="${(p.w / 2).toFixed(1)}" y="${n.sub ? 22 : 29}" text-anchor="middle" font-size="12" font-weight="600" fill="#1E232B">${esc(n.label)}</text>
      ${n.sub ? `<text x="${(p.w / 2).toFixed(1)}" y="39" text-anchor="middle" font-size="10.5" font-weight="${isLastCol && st === 'err' ? '600' : '400'}" fill="${subCol}" class="num">${esc(n.sub)}</text>` : ''}
      ${badge}
    </g>`;
  }).join('\n');

  return `<svg data-viz-generated="engine" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" style="display:block;">${colTitles}<g>${linkSvg}</g><g>${nodeSvg}</g></svg>`;
}

if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.indexOf('--selftest') >= 0) {
    const topo = renderLayeredTopoSVG({
      layers: [
        { title: '用户层', nodes: [{ id: 'u', label: '张明远', sub: '研发部' }] },
        { title: '工具层', nodes: [{ id: 'db', label: 'query_db', sub: '340ms', risk: true, badge: '拦截' }] }
      ],
      edges: [{ from: 'u', to: 'db', label: '越权 SQL', risk: true }]
    });
    const sankey = renderSankeySVG({
      columns: [
        [{ id: 'a', label: '互联网入口', value: 80 }],
        [{ id: 'm', label: '高危路径', value: 80, color: '#D9363E' }],
        [{ id: 'b', label: '核心资产', value: 80, color: '#1C6EFF' }]
      ],
      flows: [{ from: 'a', to: 'm', value: 80, risk: true }, { from: 'm', to: 'b', value: 80, risk: true }]
    });
    const wf = renderWaterfallHTML({ totalMs: 500, spans: [{ label: 'query_db', startMs: 120, durMs: 340, risk: true }] });
    const agg = renderAggTopoSVG({
      columns: [
        { title: '源入口', nodes: [{ id: 'g1', label: '华东入口', sub: '1,240人' }, { id: 'g2', label: '海外入口', sub: '680人', status: 'err' }] },
        { title: '汇聚节点', nodes: [{ id: 'p1', label: '深圳POP', status: 'err' }] },
        { title: '目标服务', nodes: [{ id: 'a1', label: 'OA系统' }] }
      ],
      links: [{ from: 'g1', to: 'p1', status: 'ok' }, { from: 'g2', to: 'p1', status: 'err' }, { from: 'p1', to: 'a1', status: 'ok' }]
    });
    const hbar = renderHBarSVG({ items: [{ name: '服务器', value: 86 }, { name: '终端', value: 174 }], sortDesc: true });
    const stacked = renderStackedBarSVG({ categories: ['互联网', '办公网'], series: [{ name: '高危', values: [64, 18] }, { name: '中危', values: [82, 32] }] });
    const grouped = renderGroupedBarSVG({ categories: ['周一', '周二'], series: [{ name: '本周', values: [42, 58] }, { name: '上周', values: [30, 44] }] });
    const donut = renderDonutHTML({ totalLabel: '总拦截', items: [{ name: '文档', value: 64 }, { name: '源码', value: 36 }] });
    const segBars = renderSegBarsHTML({ layout: 'grid', rows: [{ label: '受影响资产', unit: '台', segments: [{ name: '核心', value: 12 }, { name: '非核心', value: 34 }] }, { label: '泄露凭证', unit: '个', segments: [{ name: '域账号', value: 9 }, { name: '令牌', value: 14 }] }] });
    const triDist = renderTriDistHTML({ groups: [{ unit: '个分支', ok: 18, warn: 4, err: 3 }, { unit: '个用户', ok: 43, warn: 6, err: 8 }] });
    const cluster = renderClusterHTML({ items: [{ tag: '同地区', name: '广州', metricLabel: '体验差', metricValue: '6人', tone: 'err' }] });
    const rankList = renderRankListHTML({ items: [{ id: 'AP-1042', badge: '高危', tone: 'err', source: '互联网入口', summary: '公网 Web → VPN → 域控 → ERP', metrics: ['6 跳', '6 证据'], linkText: '查看链路', scoreText: '置信度 0.92' }] });
    const objHdrA = renderObjHeaderHTML({ variant: 'A', name: 'PC-01', fields: [{ label: '组织', value: '研发' }, { label: '系统', value: 'Win11' }, { label: '状态', value: '正常' }] });
    const objHdrB = renderObjHeaderHTML({ variant: 'B', name: 'AP-1042', badges: [{ text: '高危', tone: 'err' }], sub: '互联网 → ERP', metrics: [{ label: '跳数', value: '6' }, { label: '证据', value: '6' }] });
    const objHdrC = renderObjHeaderHTML({ variant: 'C', name: 'DB-01', score: 92, fields: [{ label: '路径', value: '18条' }] });
    const objHdrD = renderObjHeaderHTML({ variant: 'D', name: 'KP-01', fields: [{ label: '覆盖', value: '41条' }] });
    const linPath = renderLinearPathSVG({ nodes: [{ label: '互联网入口', sub: '82 条' }, { label: 'VPN 网关', sub: '41 条', badgeTop: 'KP-01' }, { label: 'ERP 核心库', sub: '高危 18 条' }] });
    const kpiE = renderKpiStripHTML({ variant: 'E', lead: { title: '有效路径', unit: '条', segments: [{ label: '高危', value: 86, tone: 'err' }, { label: '中危', value: 122, tone: 'warn' }] }, cards: [{ title: '受影响核心资产', value: 9, denominator: 24, progressPct: 37.5, badge: '影响率 37.5%', badgeTone: 'err', foot: '含核心库等 9 个资产' }] });
    if (!/<svg[\s\S]*<\/svg>/.test(topo) || !/class="sankey-flow"/.test(sankey) || !/class="sankey-node"/.test(sankey) || !/width="5"/.test(sankey) || !/340ms/.test(wf) || !/data-link-status="err"/.test(agg)
      || !/class="hb-row"/.test(hbar) || !/height="10"/.test(hbar) || !/class="sb-col"/.test(stacked) || !/class="gb-grp"/.test(grouped)
      || !/class="donut-layout"/.test(donut) || !/class="seg-bars-list is-grid"/.test(segBars) || !/class="obj-dist-3"/.test(triDist) || !/class="cluster-grid"/.test(cluster)
      || !/class="rank-rich-side"/.test(rankList) || /rank-rich-track/.test(rankList)
      || !/class="obj-header-card/.test(objHdrA) || !/obj-metrics-strip/.test(objHdrB) || !/obj-score-ring/.test(objHdrC) || !/obj-compact-kv/.test(objHdrD)
      || !/class="lp-node-rect"/.test(linPath) || !/class="kpi-comp-grid"/.test(kpiE)) {
      console.error('❌ viz-engine selftest failed');
      process.exit(1);
    }
    console.log('✅ viz-engine selftest passed (topo + linearPath + sankey + waterfall + aggTopo + hbar + stacked + grouped + donut + segBars + triDist + cluster + rankList + objHeader[A~D] + kpiStrip)');
  } else {
    const modes = ['--sankey', '--topo', '--linear-path', '--agg-topo', '--waterfall', '--hbar', '--stacked-bar', '--grouped-bar', '--donut', '--seg-bars', '--tri-dist', '--cluster', '--rank-list', '--obj-header', '--kpi-strip'];
    const modeIdx = args.findIndex((a) => modes.includes(a));
    if (modeIdx >= 0) {
      const fs = require('fs');
      const mode = args[modeIdx];
      const src = args[modeIdx + 1] && !args[modeIdx + 1].startsWith('--') ? args[modeIdx + 1] : '';
      const raw = (!src || src === '-') ? fs.readFileSync(0, 'utf8') : fs.readFileSync(src, 'utf8');
      const spec = JSON.parse(raw);
      const varArg = args.find((a) => a.startsWith('--variant='));
      if (varArg && !spec.variant) spec.variant = varArg.split('=')[1];
      if (mode === '--sankey') process.stdout.write(renderSankeySVG(spec) + '\n');
      else if (mode === '--topo') process.stdout.write(renderLayeredTopoSVG(spec) + '\n');
      else if (mode === '--linear-path') process.stdout.write(renderLinearPathSVG(spec) + '\n');
      else if (mode === '--agg-topo') process.stdout.write(renderAggTopoSVG(spec) + '\n');
      else if (mode === '--waterfall') process.stdout.write(renderWaterfallHTML(spec) + '\n');
      else if (mode === '--hbar') process.stdout.write(renderHBarSVG(spec) + '\n');
      else if (mode === '--stacked-bar') process.stdout.write(renderStackedBarSVG(spec) + '\n');
      else if (mode === '--grouped-bar') process.stdout.write(renderGroupedBarSVG(spec) + '\n');
      else if (mode === '--donut') process.stdout.write(renderDonutHTML(spec) + '\n');
      else if (mode === '--seg-bars') process.stdout.write(renderSegBarsHTML(spec) + '\n');
      else if (mode === '--tri-dist') process.stdout.write(renderTriDistHTML(spec) + '\n');
      else if (mode === '--cluster') process.stdout.write(renderClusterHTML(spec) + '\n');
      else if (mode === '--rank-list') process.stdout.write(renderRankListHTML(spec) + '\n');
      else if (mode === '--obj-header') process.stdout.write(renderObjHeaderHTML(spec) + '\n');
      else if (mode === '--kpi-strip') process.stdout.write(renderKpiStripHTML(spec) + '\n');
    } else {
      console.log('用法: node tools/viz-engine.js --selftest | --sankey | --topo | --linear-path | --agg-topo | --waterfall | --hbar | --stacked-bar | --grouped-bar | --donut | --seg-bars | --tri-dist | --cluster | --rank-list | --obj-header | --kpi-strip <spec.json|-> [--variant=E]');
    }
  }
}

module.exports = {
  renderLayeredTopoSVG, renderLinearPathSVG, renderSankeySVG, renderWaterfallHTML, renderAggTopoSVG,
  renderHBarSVG, renderStackedBarSVG, renderGroupedBarSVG, renderDonutHTML, renderSegBarsHTML,
  renderTriDistHTML, renderClusterHTML, renderRankListHTML, renderObjHeaderHTML, renderKpiStripHTML,
  niceAxisMax,
};
