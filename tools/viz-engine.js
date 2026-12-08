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
 */
function renderSegBarsHTML(spec) {
  const rows = (spec.rows || []).map((row, ri) => {
    const segs = (row.segments || []).map((s, si) => ({
      name: String(s.name || `子项${si + 1}`),
      value: Math.max(0, Number(s.value) || 0),
      color: s.color || VIZ_SEQ[(ri * 2 + si) % VIZ_SEQ.length].hex,
    }));
    const sum = segs.reduce((a, b) => a + b.value, 0) || 1;
    const total = row.total != null ? row.total : sum;
    const trackHtml = segs.map((s) => {
      const pct = ((s.value / sum) * 100).toFixed(1);
      return `<div class="seg-bar-seg" style="width:${pct}%;background:${s.color};" title="${esc(s.name)} ${s.value}${esc(row.unit || '')} (${pct}%)"></div>`;
    }).join('');
    const subsHtml = segs.map((s) => `<span class="seg-bar-sub"><i class="seg-bar-dot" style="background:${s.color};"></i>${esc(s.name)} <b class="num">${s.value}</b></span>`).join('');
    return `<div class="seg-bar-row">
  <div class="seg-bar-head">
    <span class="seg-bar-title">${esc(row.label || '')}</span>
    <span class="seg-bar-total num">${Number(total).toLocaleString()}${row.unit ? `<span class="seg-bar-unit">${esc(row.unit)}</span>` : ''}</span>
  </div>
  <div class="seg-bar-track">${trackHtml}</div>
  <div class="seg-bar-subs">${subsHtml}</div>
</div>`;
  }).join('\n');
  return `<div class="seg-bars-list" data-viz-generated="engine">\n${rows}\n</div>`;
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
    const html = items.map((it, idx) => {
      const lead = idx === 0 ? ' is-lead' : '';
      const dot = it.dotColor ? `<span class="kpi-dot" style="background:${esc(it.dotColor)};"></span>` : '';
      const valStyle = it.tone ? ` style="color:${toneColor(it.tone)};"` : '';
      const valHtml = it.denominator != null
        ? `<span${valStyle}>${esc(it.value)}</span><span style="font-size:15px;font-weight:500;color:var(--text-weak);"> / ${esc(it.denominator)}</span>`
        : esc(it.value);
      const sep = idx > 0 ? '<div class="kpi-ws-sep" aria-hidden="true"></div>' : '';
      return `${sep}<div class="kpi-ws-item${lead}" data-kpi-filter="${esc(it.label)} (${esc(it.value)})">
  <div class="kpi-ws-label">${dot}${esc(it.label)}</div>
  <div class="kpi-ws-val num"${it.denominator == null ? valStyle : ''}>${valHtml}</div>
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
 * 多列聚合链路拓扑 SVG 渲染器（天然支持 多对1 / 1对多 / 多对多 关系）
 * spec = {
 *   width?: 1040, rowGap?: 66, cardH?: 48, topPad?: 40, bottomPad?: 28,
 *   columns: [{ title: '源入口', width?: 180, nodes: [{ id, label, sub?, badge?, status?: 'ok'|'warn'|'err' }] }],
 *   links: [{ from, to, status?: 'ok'|'warn'|'err', label? }]
 * }
 */
function renderAggTopoSVG(spec) {
  const cols = spec.columns || [];
  const W = spec.width || 1040;
  const rowGap = spec.rowGap || 66;
  const cardH = spec.cardH || 48;
  const topPad = spec.topPad || 40;
  const bottomPad = spec.bottomPad || 28;
  const padX = 24;

  const maxRows = Math.max(1, ...cols.map((c) => (c.nodes || []).length));
  const contentH = (maxRows - 1) * rowGap + cardH;
  const H = topPad + contentH + bottomPad;

  const colWidths = cols.map((c) => c.width || 168);
  const sumW = colWidths.reduce((a, b) => a + b, 0);
  const gapX = cols.length > 1 ? Math.max(60, (W - padX * 2 - sumW) / (cols.length - 1)) : 0;

  const pos = {};
  const colMeta = [];
  let curX = padX;
  cols.forEach((col, ci) => {
    const cw = colWidths[ci];
    const nodes = col.nodes || [];
    const colContentH = (Math.max(1, nodes.length) - 1) * rowGap + cardH;
    const startY = topPad + (contentH - colContentH) / 2;
    colMeta.push({ x: curX, w: cw, title: col.title || '' });
    nodes.forEach((n, ni) => {
      const y = startY + ni * rowGap;
      pos[n.id] = { x: curX, y, w: cw, h: cardH, cx: curX + cw / 2, cy: y + cardH / 2, node: n };
    });
    curX += cw + gapX;
  });

  const uid = nextSvgUid(spec, 'at');
  const okId = `agg-arr-ok-${uid}`;
  const warnId = `agg-arr-warn-${uid}`;
  const errId = `agg-arr-err-${uid}`;
  const defs = `<defs>
    <marker id="${okId}" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><polygon points="0 1, 5 3, 0 5" fill="#12A679" fill-opacity="0.45"/></marker>
    <marker id="${warnId}" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><polygon points="0 1, 5 3, 0 5" fill="#FA721B"/></marker>
    <marker id="${errId}" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><polygon points="0 1, 5 3, 0 5" fill="#D9363E"/></marker>
  </defs>`;

  const colTitles = colMeta.map((c) => c.title
    ? `<text x="${c.x}" y="22" font-size="11" font-weight="600" fill="#6F7785">${esc(c.title)}</text>`
    : '').join('');

  const linkSvg = (spec.links || []).map((l) => {
    const a = pos[l.from];
    const b = pos[l.to];
    if (!a || !b) return '';
    const x1 = a.x + a.w;
    const y1 = a.cy;
    const x2 = b.x - 4;
    const y2 = b.cy;
    const mx = (x1 + x2) / 2;
    const d = Math.abs(y1 - y2) < 1 ? `M ${x1} ${y1} L ${x2} ${y2}` : `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`;
    const st = l.status || 'ok';
    const stroke = st === 'err' ? '#D9363E' : (st === 'warn' ? '#FA721B' : '#12A679');
    const sw = st === 'err' ? 2.4 : (st === 'warn' ? 1.8 : 1.2);
    const op = st === 'err' ? 0.96 : (st === 'warn' ? 0.85 : 0.26);
    const dash = st === 'err' ? ' stroke-dasharray="5 3"' : '';
    const arr = st === 'err' ? `url(#${errId})` : (st === 'warn' ? `url(#${warnId})` : `url(#${okId})`);
    return `<g data-link-from="${esc(l.from)}" data-link-to="${esc(l.to)}" data-link-status="${st}">
      <path d="${d}" fill="none" stroke="transparent" stroke-width="14"/>
      <path d="${d}" fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-opacity="${op}"${dash} marker-end="${arr}"/>
    </g>`;
  }).join('\n');

  const nodeSvg = Object.values(pos).map((p) => {
    const n = p.node;
    const st = n.status || 'ok';
    const fill = st === 'err' ? '#FFF1F0' : (st === 'warn' ? '#FFF7E6' : '#FFFFFF');
    const stroke = st === 'err' ? '#D9363E' : (st === 'warn' ? '#FA721B' : '#DCE3EE');
    const accent = st === 'err' ? '#D9363E' : (st === 'warn' ? '#FA721B' : '#1C6EFF');
    const badge = n.badge
      ? `<rect x="${p.w - 44}" y="${p.h - 20}" width="36" height="14" rx="2" fill="${st === 'err' ? '#FFE4E2' : '#E8F4FF'}"/><text x="${p.w - 26}" y="${p.h - 10}" text-anchor="middle" font-size="9.5" font-weight="600" fill="${accent}">${esc(n.badge)}</text>`
      : '';
    const dotCy = n.sub ? 16 : p.h / 2;
    return `<g data-node-id="${esc(n.id)}" transform="translate(${p.x},${p.y})">
      <rect x="0" y="0" width="${p.w}" height="${p.h}" rx="5" fill="${fill}" stroke="${stroke}" stroke-width="${st === 'err' ? 1.5 : 1}"/>
      <circle cx="14" cy="${dotCy}" r="3.5" fill="${st === 'ok' ? '#12A679' : accent}"/>
      <text x="25" y="${n.sub ? 20 : 28}" font-size="12" font-weight="600" fill="#1E232B">${esc(n.label)}</text>
      ${n.sub ? `<text x="25" y="36" font-size="10.5" fill="#6F7785">${esc(n.sub)}</text>` : ''}
      ${badge}
    </g>`;
  }).join('\n');

  return `<svg data-viz-generated="engine" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" style="display:block;max-width:${W}px;">${defs}${colTitles}<g>${linkSvg}</g><g>${nodeSvg}</g></svg>`;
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
    const segBars = renderSegBarsHTML({ rows: [{ label: '受影响资产', unit: '台', segments: [{ name: '服务器', value: 86 }, { name: '终端', value: 174 }] }] });
    const kpiE = renderKpiStripHTML({ variant: 'E', lead: { title: '有效路径', unit: '条', segments: [{ label: '高危', value: 86, tone: 'err' }, { label: '中危', value: 122, tone: 'warn' }] }, cards: [{ title: '受影响核心资产', value: 9, denominator: 24, progressPct: 37.5, badge: '影响率 37.5%', badgeTone: 'err', foot: '含核心库等 9 个资产' }] });
    if (!/<svg[\s\S]*<\/svg>/.test(topo) || !/class="sankey-flow"/.test(sankey) || !/class="sankey-node"/.test(sankey) || !/width="5"/.test(sankey) || !/340ms/.test(wf) || !/agg-arr-err/.test(agg)
      || !/class="hb-row"/.test(hbar) || !/height="10"/.test(hbar) || !/class="sb-col"/.test(stacked) || !/class="gb-grp"/.test(grouped)
      || !/class="donut-layout"/.test(donut) || !/class="seg-bars-list"/.test(segBars) || !/class="kpi-comp-grid"/.test(kpiE)) {
      console.error('❌ viz-engine selftest failed');
      process.exit(1);
    }
    console.log('✅ viz-engine selftest passed (topo + sankey + waterfall + aggTopo + hbar + stacked + grouped + donut + segBars + kpiStrip)');
  } else {
    const modes = ['--sankey', '--topo', '--agg-topo', '--waterfall', '--hbar', '--stacked-bar', '--grouped-bar', '--donut', '--seg-bars', '--kpi-strip'];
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
      else if (mode === '--agg-topo') process.stdout.write(renderAggTopoSVG(spec) + '\n');
      else if (mode === '--waterfall') process.stdout.write(renderWaterfallHTML(spec) + '\n');
      else if (mode === '--hbar') process.stdout.write(renderHBarSVG(spec) + '\n');
      else if (mode === '--stacked-bar') process.stdout.write(renderStackedBarSVG(spec) + '\n');
      else if (mode === '--grouped-bar') process.stdout.write(renderGroupedBarSVG(spec) + '\n');
      else if (mode === '--donut') process.stdout.write(renderDonutHTML(spec) + '\n');
      else if (mode === '--seg-bars') process.stdout.write(renderSegBarsHTML(spec) + '\n');
      else if (mode === '--kpi-strip') process.stdout.write(renderKpiStripHTML(spec) + '\n');
    } else {
      console.log('用法: node tools/viz-engine.js --selftest | --sankey | --topo | --agg-topo | --waterfall | --hbar | --stacked-bar | --grouped-bar | --donut | --seg-bars | --kpi-strip <spec.json|-> [--variant=E]');
    }
  }
}

module.exports = {
  renderLayeredTopoSVG, renderSankeySVG, renderWaterfallHTML, renderAggTopoSVG,
  renderHBarSVG, renderStackedBarSVG, renderGroupedBarSVG, renderDonutHTML, renderSegBarsHTML, renderKpiStripHTML,
  niceAxisMax,
};
