#!/usr/bin/env node
/**
 * 可视化件参考实现抽取器与单变体无损嵌入生成器（v2.1 · 支持 KEY#VARIANT 变体寻址与预渲染快照）
 *
 * 用法：
 *   node tools/viz-ref.js --list                                   # 列出全部 15 组 v2 单件及 37 个子变体型号
 *   node tools/viz-ref.js VIZ2-SANKEY#DEFAULT --schema             # 打印最小可粘贴 JSON 数据入参范例
 *   node tools/viz-ref.js VIZ2-SANKEY#DEFAULT --embed --data s.json# 一步直出完整隔离样式 + 真算业务数据 .viz-embed
 *   node tools/viz-ref.js VIZ2-KPI-STRIP#E --embed                 # 输出可直接粘入 design-spec.html 的隔离样式 + 预渲染单变体 DOM
 *   node tools/viz-ref.js VIZ2-AGG-TOPO#N21 --embed-html           # 仅输出单变体 DOM（同页已引过同件 CSS 时避免重复）
 *   node tools/viz-ref.js VIZ2-KPI-STRIP#E --embed-css             # 仅输出作用域隔离后的 <style data-viz-style="...">
 *   node tools/viz-ref.js --build-embeds                           # 用安全无头浏览器重新预渲染生成 catalog-embeds.json
 *   node tools/viz-ref.js --check                                  # 校验索引、变体锚点与预渲染包完整性
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const CATALOG_DIR = path.join(__dirname, '..', '03-design-assets', 'visual-styles', '01-catalog');
const INDEX_FILE = path.join(CATALOG_DIR, 'catalog-index.json');
const EMBEDS_FILE = path.join(CATALOG_DIR, 'catalog-embeds.json');
const ARCHIVE_REF_DIR = path.join(__dirname, '..', '03-design-assets', '_archive', 'visual-styles-v1', '内容件', '参考实现');

const ALIAS_VARIANT_MAP = {
  'VIZ-01-A': { key: 'VIZ2-KPI-STRIP', variant: 'C' },
  'VIZ-01-A2': { key: 'VIZ2-KPI-STRIP', variant: 'A' },
  'VIZ-01-B2': { key: 'VIZ2-KPI-STRIP', variant: 'D' },
  'VIZ-11-A': { key: 'VIZ2-AI-INSIGHT', variant: 'C' },
  'VIZ-09-A': { key: 'VIZ2-OBJ-DIST', variant: 'A' },
  'VIZ-09-B': { key: 'VIZ2-OBJ-DIST', variant: 'B' },
  'VIZ-09-C': { key: 'VIZ2-OBJ-DIST', variant: 'B' },
  'VIZ-10-A': { key: 'VIZ2-OBJ-DIST', variant: 'A' },
  'VIZ-10-B': { key: 'VIZ2-OBJ-DIST', variant: 'C' },
  'VIZ-02': { key: 'VIZ2-OBJ-HEADER', variant: 'DEFAULT' },
  'VIZ-08-C': { key: 'VIZ2-LINK-SEGMENTS', variant: 'A' },
  'CHART-柱状图·基础-竖向': { key: 'VIZ2-CHARTS-CORE', variant: 'BAR' },
  'CHART-折线图·面积': { key: 'VIZ2-CHARTS-CORE', variant: 'AREA' },
  'CHART-饼图·环形带总数': { key: 'VIZ2-CHARTS-CORE', variant: 'DONUT' },
  'CHART-柱状图·基础-横向': { key: 'VIZ2-CHART-BAR', variant: 'HBAR' },
  'CHART-柱状图·分组-竖向': { key: 'VIZ2-CHART-BAR', variant: 'GROUPED' },
  'CHART-柱状图·堆叠-竖向': { key: 'VIZ2-CHART-BAR', variant: 'STACKED' },
  'CHART-柱状图·参考线': { key: 'VIZ2-CHART-BAR', variant: 'MARKLINE' },
  'CHART-折线图·平滑': { key: 'VIZ2-CHART-LINE', variant: 'MULTI' },
  'CHART-折线图·双Y轴': { key: 'VIZ2-CHART-LINE', variant: 'DUAL' },
  'CHART-饼图·图例带数值百分比': { key: 'VIZ2-CHART-PIE', variant: 'RING' },
  'CHART-饼图·玫瑰': { key: 'VIZ2-CHART-PIE', variant: 'ROSE' },
  'CHART-热力矩阵': { key: 'VIZ2-CHART-MATRIX', variant: 'HEATMAP' },
  'CHART-行内微图': { key: 'VIZ2-CHART-MATRIX', variant: 'SPARKLINE' },
};

function loadCatalog() {
  return JSON.parse(fs.readFileSync(INDEX_FILE, 'utf-8'));
}

function loadEmbeds() {
  if (!fs.existsSync(EMBEDS_FILE)) return null;
  try { return JSON.parse(fs.readFileSync(EMBEDS_FILE, 'utf-8')); } catch { return null; }
}

function parseQueryKey(rawKey, explicitVariant) {
  const s = String(rawKey || '').trim();
  const hashIdx = s.indexOf('#');
  const baseKey = hashIdx >= 0 ? s.slice(0, hashIdx).trim() : s;
  const subVar = explicitVariant || (hashIdx >= 0 ? s.slice(hashIdx + 1).trim() : '');
  return { baseKey, variantId: subVar ? subVar.toUpperCase() : '' };
}

function resolveItem(catalog, rawQuery, explicitVariant) {
  const { baseKey, variantId } = parseQueryKey(rawQuery, explicitVariant);
  const items = catalog.items || [];
  let hit = items.find((it) => it.key === baseKey);
  let viaAlias = false;
  let mappedVariant = variantId;

  if (!hit) {
    const aliasMap = ALIAS_VARIANT_MAP[baseKey];
    if (aliasMap) {
      hit = items.find((it) => it.key === aliasMap.key);
      viaAlias = true;
      if (!mappedVariant) mappedVariant = aliasMap.variant;
    } else {
      hit = items.find((it) => Array.isArray(it.legacyAliases) && it.legacyAliases.includes(baseKey));
      if (hit) viaAlias = true;
    }
  }
  if (!hit) return null;

  const variants = hit.variants || [];
  const targetVarId = mappedVariant || hit.defaultVariant || (variants[0] && variants[0].id) || 'DEFAULT';
  const variant = variants.find((v) => v.id.toUpperCase() === targetVarId.toUpperCase());
  if (!variant) {
    return {
      error: `件型 ${hit.key} 不存在变体型号 "${targetVarId}"；可选变体：${variants.map((v) => `${hit.key}#${v.id}（${v.name}）`).join(' / ')}`,
    };
  }
  return { item: hit, variant, viaAlias, explicitVariantUsed: !!mappedVariant };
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

/**
 * 将单件演示页 CSS 转换为严格限制在 .viz-embed[data-viz="KEY"] 命名空间下的零污染样式
 */
function scopeCatalogCss(rawCss, key) {
  const scope = `.viz-embed[data-viz="${key}"]`;
  const cleaned = String(rawCss || '').replace(/\/\*[\s\S]*?\*\//g, '');
  const SKIP_SEL = /^(?:\*|html|body|\.topbar\b|\.brand\b|\.nav-links\b|\.container\b|\.section\b|\.sec-hd\b|\.sec-title\b|\.sec-num\b|\.sec-tag\b|\.sec-desc\b|\.state-switcher\b|\.state-label\b|\.state-btn\b|#toast\b|#viz-tooltip\b)/i;

  function transformRules(cssChunk) {
    const out = [];
    let i = 0;
    const n = cssChunk.length;
    while (i < n) {
      while (i < n && /\s/.test(cssChunk[i])) i++;
      if (i >= n) break;
      if (cssChunk[i] === '@') {
        const atStart = i;
        const braceIdx = cssChunk.indexOf('{', i);
        const semiIdx = cssChunk.indexOf(';', i);
        if (semiIdx >= 0 && (braceIdx < 0 || semiIdx < braceIdx)) {
          out.push(cssChunk.slice(atStart, semiIdx + 1));
          i = semiIdx + 1;
          continue;
        }
        if (braceIdx < 0) break;
        const header = cssChunk.slice(atStart, braceIdx).trim();
        let depth = 1;
        let p = braceIdx + 1;
        while (p < n && depth > 0) {
          if (cssChunk[p] === '{') depth++;
          else if (cssChunk[p] === '}') depth--;
          p++;
        }
        const inner = cssChunk.slice(braceIdx + 1, p - 1);
        if (/^@keyframes\b/i.test(header)) {
          out.push(`${header}{${inner.trim()}}`);
        } else if (/^@media\b/i.test(header)) {
          if (!/^@media\s+print/i.test(header)) {
            const innerScoped = transformRules(inner);
            if (innerScoped.trim()) out.push(`${header}{${innerScoped}}`);
          }
        }
        i = p;
        continue;
      }
      const braceIdx = cssChunk.indexOf('{', i);
      if (braceIdx < 0) break;
      const selRaw = cssChunk.slice(i, braceIdx).trim();
      let depth = 1;
      let p = braceIdx + 1;
      while (p < n && depth > 0) {
        if (cssChunk[p] === '{') depth++;
        else if (cssChunk[p] === '}') depth--;
        p++;
      }
      const decls = cssChunk.slice(braceIdx + 1, p - 1).trim();
      i = p;
      if (!selRaw || !decls) continue;

      const sels = selRaw.split(',').map((s) => s.trim()).filter(Boolean);
      const mapped = [];
      for (const s of sels) {
        if (s === ':root') {
          mapped.push(scope);
          continue;
        }
        if (SKIP_SEL.test(s)) continue;
        if (s.startsWith('.sample-wrap')) {
          const rest = s.slice('.sample-wrap'.length).trim();
          mapped.push(rest ? `${scope} ${rest}` : scope);
          continue;
        }
        mapped.push(`${scope} ${s}`);
      }
      if (mapped.length) {
        out.push(`${mapped.join(', ')}{${decls.replace(/\s+/g, ' ')}}`);
      }
    }
    return out.join('\n');
  }

  const baseReset = [
    `${scope}{font-family:var(--font-sans,"Inter","PingFang SC","Helvetica Neue",Arial,sans-serif);font-size:13px;line-height:1.5;color:var(--text-primary,#1E232B);box-sizing:border-box;width:100%;}`,
    `${scope} *,${scope} *::before,${scope} *::after{box-sizing:border-box;}`,
  ].join('\n');

  return baseReset + '\n' + transformRules(cleaned);
}

async function buildEmbeds() {
  const { launchHeadless, connectCdp } = require('./lib/headless-chrome');
  const catalog = loadCatalog();
  let session = null;
  let cdp = null;
  try {
    session = await launchHeadless({ width: 1360, height: 960 });
    cdp = await connectCdp(session.wsUrl);
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1360, height: 960, deviceScaleFactor: 1, mobile: false,
    });

    const bundle = {
      version: catalog.version || '2.1.0',
      generatedAt: new Date().toISOString().slice(0, 10),
      items: {},
    };

    for (const item of catalog.items || []) {
      const htmlPath = path.join(CATALOG_DIR, item.template);
      const rawHtml = fs.readFileSync(htmlPath, 'utf-8');
      const scopedCss = scopeCatalogCss(styleOf(rawHtml), item.key);
      const fileUrl = pathToFileURL(htmlPath).href;

      const navWait = cdp.waitEvent('Page.loadEventFired', 8000).catch(() => {});
      await cdp.send('Page.navigate', { url: fileUrl });
      await navWait;
      await new Promise((r) => setTimeout(r, 120));

      const variantsOut = {};
      for (const v of item.variants || []) {
        if (v.clickSel) {
          await cdp.send('Runtime.evaluate', {
            expression: `(() => { const b = document.querySelector(${JSON.stringify(v.clickSel)}); if (b) b.click(); })()`,
            returnByValue: true,
          });
          await new Promise((r) => setTimeout(r, 80));
        }

        const evalRes = await cdp.send('Runtime.evaluate', {
          expression: `(() => {
            const key = ${JSON.stringify(item.key)};
            const varId = ${JSON.stringify(v.id)};
            const sel = ${JSON.stringify(v.extractSel || '[data-viz-variant]')};
            let target = document.querySelector(sel);
            if (!target) return { err: 'selector not found: ' + sel };
            // 对 link-segments 等子面板位于 .card 内的情况，连同外层 .card 头部与详情条一并克隆并只保留当前变体面板
            let host = target;
            if (target.hasAttribute('data-variant-pane') && target.closest('.card')) {
              host = target.closest('.card');
            }
            const clone = host.cloneNode(true);
            clone.removeAttribute('data-viz-variant');
            clone.removeAttribute('data-pane-group');
            clone.removeAttribute('data-pane');
            if (clone.style && clone.style.display === 'none') clone.style.removeProperty('display');
            if (clone.getAttribute('style') === '') clone.removeAttribute('style');
            // 移除非当前变体子面板、演示态切换条与隐藏异常遮罩层
            clone.querySelectorAll('.state-overlay, #topo-mode-tabs, #mode-tabs, #link-variant-tabs').forEach((n) => n.remove());
            clone.querySelectorAll('[data-variant-pane]').forEach((n) => {
              if (n.getAttribute('data-variant-pane') !== (${JSON.stringify(v.id === 'A' ? 'linear' : v.id === 'B' ? 'capsule' : '')})) {
                if (${JSON.stringify(item.key === 'VIZ2-LINK-SEGMENTS')}) n.remove();
              } else {
                n.style.removeProperty('display');
              }
            });
            // 移除内联 onclick 事件避免脱离上下文报错
            clone.querySelectorAll('[onclick]').forEach((n) => n.removeAttribute('onclick'));
            return { html: clone.outerHTML };
          })()`,
          returnByValue: true,
        });

        const val = evalRes && evalRes.result && evalRes.result.value;
        if (!val || val.err || !val.html) {
          throw new Error(`${item.key}#${v.id} 预渲染抽取失败：${(val && val.err) || 'empty'}`);
        }
        variantsOut[v.id] = {
          id: v.id,
          name: v.name,
          html: val.html,
        };
      }

      bundle.items[item.key] = {
        key: item.key,
        name: item.name,
        defaultVariant: item.defaultVariant,
        css: scopedCss,
        variants: variantsOut,
      };
      console.log(`  ✅ 已生成预渲染片段: ${item.key}（${Object.keys(variantsOut).join(' / ')}）`);
    }

    fs.writeFileSync(EMBEDS_FILE, JSON.stringify(bundle, null, 2));
    console.log(`\n🎉 已写入 ${EMBEDS_FILE}（${Object.keys(bundle.items).length} 组单件）`);
  } finally {
    if (cdp) { try { cdp.close(); } catch (_) {} }
    if (session) { try { session.cleanup(); } catch (_) {} }
  }
}

function escHtml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const DATA_SCHEMAS = {
  'VIZ2-SANKEY#DEFAULT': {
    title: '路径风险分布',
    sub: '入口 → 风险 → 资产',
    badge: '247 条路径',
    width: 560,
    height: 210,
    unit: '条',
    columns: [
      [{ id: 'inet', label: '互联网', value: 168, color: '#1C6EFF' }, { id: 'oa', label: '办公网', value: 63, color: '#0BA7B5' }, { id: 'br', label: '分支机构', value: 16, color: '#6366F1' }],
      [{ id: 'hi', label: '高危', value: 86, color: '#D9363E' }, { id: 'md', label: '中危', value: 122, color: '#FA721B' }, { id: 'lo', label: '低危', value: 39, color: '#64748B' }],
      [{ id: 'core', label: '核心资产', value: 83, color: '#1C6EFF' }, { id: 'oth', label: '其他资产', value: 164, color: '#94A0B2' }]
    ],
    flows: [
      { from: 'inet', to: 'hi', value: 64, risk: true }, { from: 'inet', to: 'md', value: 82, color: '#FA721B' }, { from: 'inet', to: 'lo', value: 22, color: '#94A0B2' },
      { from: 'oa', to: 'hi', value: 18, risk: true }, { from: 'oa', to: 'md', value: 32, color: '#FA721B' }, { from: 'oa', to: 'lo', value: 13, color: '#94A0B2' },
      { from: 'br', to: 'hi', value: 4, risk: true }, { from: 'br', to: 'md', value: 8, color: '#FA721B' }, { from: 'br', to: 'lo', value: 4, color: '#94A0B2' },
      { from: 'hi', to: 'core', value: 62, risk: true }, { from: 'hi', to: 'oth', value: 24, color: '#94A0B2' },
      { from: 'md', to: 'core', value: 19, color: '#FA721B' }, { from: 'md', to: 'oth', value: 103, color: '#94A0B2' },
      { from: 'lo', to: 'core', value: 2, color: '#94A0B2' }, { from: 'lo', to: 'oth', value: 37, color: '#94A0B2' }
    ]
  },
  'VIZ2-OBJ-DIST#D': {
    title: '业务影响构成',
    sub: '按受影响对象维度拆解',
    badge: '共 3 组维度',
    rows: [
      { label: '受影响资产', unit: '台', segments: [{ name: '服务器', value: 86 }, { name: '终端', value: 174 }, { name: '应用', value: 52 }] },
      { label: '暴露凭证', unit: '个', segments: [{ name: 'VPN 账号', value: 18 }, { name: '域账号', value: 12 }, { name: '数据库账号', value: 9 }, { name: '应用密钥', value: 8 }] },
      { label: '波及数据', unit: '类', segments: [{ name: '客户信息', value: 54 }, { name: '财务数据', value: 31 }, { name: '研发源码', value: 28 }, { name: '合同文档', value: 15 }] }
    ]
  },
  'VIZ2-CHART-BAR#HBAR': {
    title: '高频风险对象分布',
    sub: '按受影响路径数统计',
    badge: '点击筛选',
    sortDesc: true,
    items: [{ name: '核心业务服务器', value: 186 }, { name: '办公终端', value: 142 }, { name: '业务应用', value: 84 }, { name: '数据库实例', value: 46 }]
  },
  'VIZ2-CHART-BAR#STACKED': {
    title: '各入口风险等级构成',
    sub: '按风险等级拆解',
    categories: ['互联网', '办公网', '分支机构', '合作伙伴'],
    series: [
      { name: '高危', color: '#F5654F', values: [64, 18, 4, 12] },
      { name: '中危', color: '#FFC145', values: [82, 32, 8, 19] },
      { name: '低危', color: '#458FFF', values: [22, 13, 4, 9] }
    ]
  },
  'VIZ2-CHART-BAR#GROUPED': {
    title: '本周与上周风险路径对比',
    categories: ['周一', '周二', '周三', '周四', '周五'],
    series: [
      { name: '本周', values: [142, 168, 124, 196, 154] },
      { name: '上周', values: [118, 134, 148, 152, 138] }
    ]
  },
  'VIZ2-CHARTS-CORE#DONUT': {
    title: '资产风险类型占比',
    sub: '近 7 天',
    totalLabel: '总路径',
    unit: '条',
    items: [{ name: '漏洞利用', value: 112 }, { name: '弱口令横向', value: 78 }, { name: '凭证窃取', value: 57 }]
  },
  'VIZ2-KPI-STRIP#E': {
    variant: 'E',
    lead: {
      title: '有效攻击路径构成',
      badge: '快照 09:40',
      badgeTone: 'blue',
      unit: '条有效路径（置信度 ≥80%）',
      segments: [
        { label: '高危', value: 86, tone: 'err' },
        { label: '中危', value: 122, tone: 'warn' },
        { label: '低危', value: 39, color: '#CBD5E1' }
      ]
    },
    cards: [
      { title: '受影响核心资产', badge: '影响率 37.5%', badgeTone: 'err', value: 9, denominator: 24, progressPct: 37.5, foot: '含核心数据区、财务系统等 9 个核心资产' },
      { title: '关键遏制点', badge: '6 个 P0 待处置', badgeTone: 'warn', value: 35, unit: '个收敛咽喉', tone: 'blue', chips: [{ label: 'P0', value: 6, tone: 'err' }, { label: 'P1', value: 11 }, { label: 'P2', value: 18 }] }
    ]
  },
  'VIZ2-KPI-STRIP#D': {
    variant: 'D',
    items: [
      { label: '有效路径', value: '247', sub: '置信度 ≥80%' },
      { label: '高危路径', value: '86', tone: 'err', dotColor: '#D9363E', sub: '占比 34.8%' },
      { label: '受影响核心资产', value: '9', denominator: '24', tone: 'err', sub: '影响率 37.5%' },
      { label: '关键遏制点', value: '35', tone: 'blue', sub: '含 6 个 P0' }
    ]
  },
  'VIZ2-KPI-STRIP#F': {
    variant: 'F',
    items: [
      { label: '待处置', value: '6', tone: 'err', badge: 'P0 优先', foot: '处置后可阻断 92 条路径' },
      { label: '治理中', value: '11', tone: 'blue', badge: 'SLA 正常', foot: '平均耗时 1.2 天' },
      { label: '已闭环', value: '18', tone: 'ok', badge: '完成率 51%', foot: '已复测确认收敛' }
    ]
  },
  'VIZ2-AGG-TOPO#M2N': {
    title: '攻击路径全景拓扑',
    sub: '3 入口 · 3 关键遏制点 · 3 核心资产',
    width: 960,
    columns: [
      { title: '入口面', nodes: [{ id: 'e1', label: '互联网入口', sub: '168 条路径', status: 'err' }, { id: 'e2', label: '办公网入口', sub: '63 条路径', status: 'warn' }] },
      { title: '关键遏制点', nodes: [{ id: 'c1', label: '跳板主机 Jump-01', sub: '覆盖 92 条', status: 'err', badge: 'P0' }, { id: 'c2', label: '域控 DC-02', sub: '覆盖 48 条', status: 'warn', badge: 'P1' }] },
      { title: '核心资产', nodes: [{ id: 'a1', label: '核心交易库', sub: '高危暴露', status: 'err' }, { id: 'a2', label: '财务系统', sub: '中危暴露', status: 'warn' }] }
    ],
    links: [
      { from: 'e1', to: 'c1', status: 'err' }, { from: 'e2', to: 'c2', status: 'warn' },
      { from: 'c1', to: 'a1', status: 'err' }, { from: 'c2', to: 'a2', status: 'warn' }
    ]
  },
  'VIZ2-ATTACK-PATH#DEFAULT': {
    title: '单起攻击路径因果链路',
    sub: '入口 → 横向跳板 → 核心资产',
    width: 900,
    height: 260,
    layers: [
      { title: '入口点', nodes: [{ id: 'n1', label: '外网 Web 网关', sub: '114.22.10.8', risk: true }] },
      { title: '遏制点', nodes: [{ id: 'n2', label: '运维跳板机', sub: '10.12.4.18', risk: true, badge: 'P0' }] },
      { title: '目标资产', nodes: [{ id: 'n3', label: '财务核心库', sub: '10.12.99.5', risk: true }] }
    ],
    edges: [{ from: 'n1', to: 'n2', label: '漏洞提权', risk: true }, { from: 'n2', to: 'n3', label: '凭证横向', risk: true }]
  }
};

function getSchemaExample(itemKey, variantId) {
  const full = `${itemKey}#${variantId}`.toUpperCase();
  if (DATA_SCHEMAS[full]) return DATA_SCHEMAS[full];
  if (itemKey === 'VIZ2-AGG-TOPO') return DATA_SCHEMAS['VIZ2-AGG-TOPO#M2N'];
  return null;
}

function renderEmbedWithData(embeds, item, variant, spec, mode) {
  const entry = embeds && embeds.items && embeds.items[item.key];
  if (!entry) throw new Error(`未找到 ${item.key} 的隔离样式快照，请先运行 node tools/viz-ref.js --build-embeds`);
  const engine = require('./viz-engine');
  const full = `${item.key}#${variant.id}`.toUpperCase();
  const title = escHtml(spec.title || variant.name);
  const sub = spec.sub ? ` <span class="card-sub">${escHtml(spec.sub)}</span>` : '';
  const badge = spec.badge ? `<span class="pill pill-blue">${escHtml(spec.badge)}</span>` : '';
  let innerHtml = '';

  if (item.key === 'VIZ2-SANKEY') {
    const svg = engine.renderSankeySVG(spec);
    innerHtml = `<div class="card"><div class="state-normal"><div class="card-hd"><div class="card-title">${title}${sub}</div>${badge}</div><div class="viz-svg-wrap">${svg}</div></div></div>`;
  } else if (item.key === 'VIZ2-OBJ-DIST' && variant.id === 'D') {
    const body = engine.renderSegBarsHTML(spec);
    innerHtml = `<div class="card"><div class="card-hd"><div class="card-title">${title}${sub}</div>${badge}</div><div class="state-normal">${body}</div></div>`;
  } else if (item.key === 'VIZ2-CHART-BAR' && variant.id === 'HBAR') {
    const svg = engine.renderHBarSVG(spec);
    innerHtml = `<div class="card"><div class="card-hd"><div class="card-title">${title}${sub}</div>${badge || '<span class="pill pill-mute">点击筛选</span>'}</div><div class="state-normal"><div class="chart-box">${svg}</div></div></div>`;
  } else if (item.key === 'VIZ2-CHART-BAR' && variant.id === 'STACKED') {
    const svg = engine.renderStackedBarSVG(spec);
    const defaultCols = ['#F5654F', '#FFC145', '#458FFF', '#20CC94', '#8B5CF6'];
    const leg = (spec.series || []).map((s, idx) => `<span class="legend-item" data-s="${idx}"><i class="legend-dot" style="background:${escHtml(s.color || defaultCols[idx % defaultCols.length])};"></i>${escHtml(s.name)}</span>`).join('');
    innerHtml = `<div class="card"><div class="card-hd"><div class="card-title">${title}${sub}</div><div class="chart-legend">${leg}</div></div><div class="state-normal"><div class="chart-box">${svg}</div></div></div>`;
  } else if (item.key === 'VIZ2-CHART-BAR' && variant.id === 'GROUPED') {
    const svg = engine.renderGroupedBarSVG(spec);
    const seq = ['#458FFF', '#20CC94', '#6A6AFD', '#FFC145'];
    const leg = (spec.series || []).map((s, idx) => `<span class="legend-item" data-s="${idx}"><i class="legend-dot" style="background:${escHtml(s.g1 || seq[idx % seq.length])};"></i>${escHtml(s.name)}</span>`).join('');
    innerHtml = `<div class="card"><div class="card-hd"><div class="card-title">${title}${sub}</div><div class="chart-legend">${leg}</div></div><div class="state-normal"><div class="chart-box">${svg}</div></div></div>`;
  } else if (item.key === 'VIZ2-CHARTS-CORE' && variant.id === 'DONUT') {
    const body = engine.renderDonutHTML(spec);
    innerHtml = `<div class="card"><div class="card-hd"><div class="card-title">${title}${sub}</div>${badge}</div><div class="state-normal">${body}</div></div>`;
  } else if (item.key === 'VIZ2-KPI-STRIP') {
    innerHtml = engine.renderKpiStripHTML({ ...spec, variant: variant.id });
  } else if (item.key === 'VIZ2-AGG-TOPO') {
    const svg = engine.renderAggTopoSVG(spec);
    const focusText = escHtml(spec.focusHint || '点击节点或链路高亮关联路径');
    innerHtml = `<div class="card"><div class="card-hd"><div class="card-title">${title}${sub}</div>${badge}</div><div class="state-normal"><div class="topo-stage">${svg}</div><div class="focus-bar">${focusText}</div></div></div>`;
  } else if (item.key === 'VIZ2-ATTACK-PATH') {
    const svg = engine.renderLayeredTopoSVG(spec);
    const evText = escHtml(spec.evidenceHint || '选中链路节点查看原始告警与取证上下文');
    innerHtml = `<div class="card"><div class="card-hd"><div class="card-title">${title}${sub}</div>${badge}</div><div class="state-normal"><div class="viz-svg-wrap">${svg}</div><div class="evidence-drawer-bar">${evText}</div></div></div>`;
  } else {
    throw new Error(`${full} 暂未接入 --data 参数化引擎（已支持：VIZ2-KPI-STRIP#D/E/F、VIZ2-SANKEY#DEFAULT、VIZ2-OBJ-DIST#D、VIZ2-CHART-BAR#HBAR/STACKED/GROUPED、VIZ2-CHARTS-CORE#DONUT、VIZ2-AGG-TOPO、VIZ2-ATTACK-PATH）`);
  }

  const styleBlock = `<style data-viz-style="${item.key}">\n${entry.css}\n</style>`;
  const domBlock = `<div class="viz-embed" data-viz="${item.key}" data-viz-variant="${variant.id}" data-viz-generated="engine">\n${innerHtml}\n</div>`;
  if (mode === 'css') return styleBlock;
  if (mode === 'html') return domBlock;
  return `${styleBlock}\n${domBlock}`;
}

function formatEmbedSnippet(embeds, item, variant, mode) {
  const entry = embeds && embeds.items && embeds.items[item.key];
  if (!entry || !entry.variants || !entry.variants[variant.id]) {
    throw new Error(`未找到 ${item.key}#${variant.id} 的预渲染快照，请先运行 node tools/viz-ref.js --build-embeds`);
  }
  const styleBlock = `<style data-viz-style="${item.key}">\n${entry.css}\n</style>`;
  const domBlock = [
    `<div class="viz-embed" data-viz="${item.key}" data-viz-variant="${variant.id}">`,
    entry.variants[variant.id].html,
    `</div>`,
  ].join('\n');

  if (mode === 'css') return styleBlock;
  if (mode === 'html') return domBlock;
  return `${styleBlock}\n${domBlock}`;
}

function check() {
  const catalog = loadCatalog();
  const embeds = loadEmbeds();
  const errs = [];
  let totalVars = 0;

  if (!embeds || !embeds.items) {
    errs.push('缺少 catalog-embeds.json 预渲染包（请运行 node tools/viz-ref.js --build-embeds）');
  }

  for (const it of catalog.items || []) {
    const htmlPath = path.join(CATALOG_DIR, it.template);
    const specPath = path.join(CATALOG_DIR, it.spec);
    if (!fs.existsSync(specPath)) errs.push(`${it.key} 缺规格卡：${it.spec}`);
    if (!fs.existsSync(htmlPath)) { errs.push(`${it.key} 缺样板：${it.template}`); continue; }
    const html = fs.readFileSync(htmlPath, 'utf-8');
    if (!elementOf(html, it.key)) errs.push(`${it.key} 样板缺少 data-viz="${it.key}" 根元素`);
    if (!/data-viz-variant=/.test(html)) errs.push(`${it.key} 样板缺少 data-viz-variant 变体边界锚点`);
    if (!Array.isArray(it.variants) || !it.variants.length) {
      errs.push(`${it.key} 在 catalog-index.json 中缺少 variants 定义`);
      continue;
    }
    for (const v of it.variants) {
      totalVars++;
      const eb = embeds && embeds.items && embeds.items[it.key] && embeds.items[it.key].variants && embeds.items[it.key].variants[v.id];
      if (!eb || !eb.html || eb.html.length < 40) {
        errs.push(`${it.key}#${v.id} 缺少有效预渲染 HTML`);
        continue;
      }
      for (const fp of v.fingerprints || []) {
        if (eb.html.indexOf(fp) < 0) {
          errs.push(`${it.key}#${v.id} 预渲染 HTML 未命中特征类名指纹 "${fp}"`);
        }
      }
    }
  }
  if (errs.length) {
    console.log('FAIL|' + errs.join('；'));
    process.exit(1);
  }
  console.log(`PASS|v2.1 参考实现与变体预渲染对账通过：${catalog.items.length} 组单件 / ${totalVars} 个变体，规格卡、DOM 锚点与预渲染真源全部就绪`);
}

function argVal(args, prefix) {
  const hit = args.find((a) => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : '';
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes('--build-embeds')) {
    await buildEmbeds();
    return;
  }
  if (args[0] === '--check') return check();

  const catalog = loadCatalog();
  if (args[0] === '--list') {
    for (const it of catalog.items || []) {
      const aliases = (it.legacyAliases || []).join(', ') || '—';
      console.log(`${it.key}\t${it.category}\t${it.name}\t[默认: #${it.defaultVariant || 'DEFAULT'} | 旧键: ${aliases}]`);
      for (const v of it.variants || []) {
        console.log(`    ├─ ${it.key}#${v.id}\t${v.name} —— ${v.whenToUse}`);
      }
    }
    return;
  }

  const rawKey = args.find((a) => !a.startsWith('--'));
  if (!rawKey) {
    console.error('用法: node tools/viz-ref.js <VIZ2-KEY[#VARIANT]> [--embed | --embed-html | --embed-css | --html | --css] | --list | --check');
    process.exit(2);
  }

  const explicitVar = argVal(args, '--variant=');
  const resolved = resolveItem(catalog, rawKey, explicitVar);
  if (!resolved) {
    const archIdx = path.join(ARCHIVE_REF_DIR, '参考实现索引.json');
    if (fs.existsSync(archIdx)) {
      const aj = JSON.parse(fs.readFileSync(archIdx, 'utf-8'));
      const hit = (aj.keys || []).find((k) => k.key === rawKey);
      if (hit) {
        console.error(`提示：${rawKey} 属于已淘汰的 v1 历史件型；新需求请走 data-viz="REF" 或选用 v2 Catalog（--list 查看）。`);
        process.exit(1);
      }
    }
    console.error('键不在索引：' + rawKey + '（用 --list 查看 v2 在册键与 #VARIANT 型号；库外创新件请用 data-viz="REF"）');
    process.exit(1);
  }
  if (resolved.error) {
    console.error(resolved.error);
    process.exit(1);
  }

  const { item, variant, viaAlias } = resolved;
  const embeds = loadEmbeds();

  if (args.includes('--schema')) {
    const ex = getSchemaExample(item.key, variant.id);
    if (!ex) {
      console.error(`${item.key}#${variant.id} 暂无参数化 JSON Schema（可直接用 --embed 取样板结构后按业务文案替换）`);
      process.exit(1);
    }
    console.log(JSON.stringify(ex, null, 2));
    return;
  }

  const dataFlagIdx = args.indexOf('--data');
  const dataEq = argVal(args, '--data=');
  const dataSrc = dataEq || (dataFlagIdx >= 0 ? args[dataFlagIdx + 1] : '');
  if (dataSrc) {
    const rawJson = dataSrc === '-' ? fs.readFileSync(0, 'utf8') : fs.readFileSync(dataSrc, 'utf8');
    const spec = JSON.parse(rawJson);
    const mode = args.includes('--embed-html') ? 'html' : (args.includes('--embed-css') ? 'css' : 'both');
    console.log(renderEmbedWithData(embeds, item, variant, spec, mode));
    return;
  }

  if (args.includes('--embed')) {
    console.log(formatEmbedSnippet(embeds, item, variant, 'both'));
    return;
  }
  if (args.includes('--embed-html')) {
    console.log(formatEmbedSnippet(embeds, item, variant, 'html'));
    return;
  }
  if (args.includes('--embed-css')) {
    console.log(formatEmbedSnippet(embeds, item, variant, 'css'));
    return;
  }

  const html = fs.readFileSync(path.join(CATALOG_DIR, item.template), 'utf-8');
  const spec = fs.readFileSync(path.join(CATALOG_DIR, item.spec), 'utf-8');
  if (args.includes('--html')) {
    console.log(embeds ? formatEmbedSnippet(embeds, item, variant, 'html') : (elementOf(html, item.key) || ''));
    return;
  }
  if (args.includes('--css')) {
    console.log(embeds ? formatEmbedSnippet(embeds, item, variant, 'css') : styleOf(html));
    return;
  }

  console.log(`# [${item.key}#${variant.id}] ${item.name} · ${variant.name}` + (viaAlias ? `（由旧键 ${rawKey} 映射）` : ''));
  console.log(`适用判据：${variant.whenToUse}`);
  console.log(`代码真源：03-design-assets/visual-styles/01-catalog/${item.template} ｜ 规格卡：01-catalog/${item.spec}`);
  console.log(`一键嵌入说明书命令：node tools/viz-ref.js "${item.key}#${variant.id}" --embed\n`);
  console.log('--- 规格卡 ---');
  console.log(spec.trim());
  console.log('\n--- 单变体预渲染可嵌入代码（Scoped CSS + 真实 SVG/DOM） ---');
  if (embeds) {
    console.log(formatEmbedSnippet(embeds, item, variant, 'both'));
  } else {
    console.log(elementOf(html, item.key) || '');
  }
}

if (require.main === module) {
  main().catch((e) => {
    console.error('执行失败：' + e.message);
    process.exit(1);
  });
}

module.exports = { loadCatalog, loadEmbeds, resolveItem, scopeCatalogCss, formatEmbedSnippet, renderEmbedWithData, getSchemaExample };
