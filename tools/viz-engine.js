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
      parts.push(`<rect x="${(mx - lbW / 2).toFixed(1)}" y="${(my - 11).toFixed(1)}" width="${lbW}" height="18" rx="9" fill="${e.risk ? '#FFF1F0' : '#FFFFFF'}" stroke="${e.risk ? '#FCA5A5' : '#E2E8F0'}"/>`);
      parts.push(`<text x="${mx.toFixed(1)}" y="${(my + 2).toFixed(1)}" text-anchor="middle" font-size="12" font-weight="${e.risk ? '600' : '400'}" fill="${e.risk ? '#991B1B' : '#475569'}">${esc(e.label)}</text>`);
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

  return `<svg class="viz-svg" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">\n${parts.join('\n')}\n</svg>`;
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

  return `<svg class="viz-svg" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">\n${parts.join('\n')}\n</svg>`;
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

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" style="display:block;max-width:${W}px;">${defs}${colTitles}<g>${linkSvg}</g><g>${nodeSvg}</g></svg>`;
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
    if (!/<svg[\s\S]*<\/svg>/.test(topo) || !/class="sankey-flow"/.test(sankey) || !/class="sankey-node"/.test(sankey) || !/width="5"/.test(sankey) || !/340ms/.test(wf) || !/agg-arr-err/.test(agg)) {
      console.error('❌ viz-engine selftest failed');
      process.exit(1);
    }
    console.log('✅ viz-engine selftest passed (topo + sankey[v2.2 catalog-aligned] + waterfall + aggTopo)');
  } else {
    const modeIdx = args.findIndex((a) => ['--sankey', '--topo', '--agg-topo', '--waterfall'].includes(a));
    if (modeIdx >= 0) {
      const fs = require('fs');
      const mode = args[modeIdx];
      const src = args[modeIdx + 1];
      const raw = (!src || src === '-') ? fs.readFileSync(0, 'utf8') : fs.readFileSync(src, 'utf8');
      const spec = JSON.parse(raw);
      if (mode === '--sankey') process.stdout.write(renderSankeySVG(spec) + '\n');
      else if (mode === '--topo') process.stdout.write(renderLayeredTopoSVG(spec) + '\n');
      else if (mode === '--agg-topo') process.stdout.write(renderAggTopoSVG(spec) + '\n');
      else if (mode === '--waterfall') process.stdout.write(renderWaterfallHTML(spec) + '\n');
    } else {
      console.log('用法: node tools/viz-engine.js --selftest | --sankey <spec.json|-> | --topo <spec.json|-> | --agg-topo <spec.json|-> | --waterfall <spec.json|->');
    }
  }
}

module.exports = { renderLayeredTopoSVG, renderSankeySVG, renderWaterfallHTML, renderAggTopoSVG };
