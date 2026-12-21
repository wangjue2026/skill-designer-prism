#!/usr/bin/env node
/**
 * 可视化件参考实现抽取器与单变体无损嵌入生成器（v2.1 · 支持 KEY#VARIANT 变体寻址与预渲染快照）
 *
 * 用法：
 *   node tools/viz-ref.js --list                                   # 列出全部 15 组 v2 单件及 39 个子变体型号
 *   node tools/viz-ref.js --match <shape> [--slot=<slot>]          # 按 Part1 四维画像一键匹配唯一合法变体（或返回 CATALOG_MISMATCH）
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
  'VIZ-09-A': { key: 'VIZ2-OBJ-DIST', variant: 'DIST' },
  'VIZ-09-B': { key: 'VIZ2-OBJ-DIST', variant: 'GRID-DIST' },
  'VIZ-09-C': { key: 'VIZ2-OBJ-DIST', variant: 'TOP10-RANK' },
  'VIZ-10-A': { key: 'VIZ2-OBJ-DIST', variant: 'BAR-RANK' },
  'VIZ-10-B': { key: 'VIZ2-OBJ-DIST', variant: 'C' },
  'VIZ-02': { key: 'VIZ2-OBJ-HEADER', variant: 'A' },
  'VIZ-08-C': { key: 'VIZ2-LINK-SEGMENTS', variant: 'A' },
  'VIZ2-VPN-TUNNEL': { key: 'VIZ2-LINK-SEGMENTS', variant: 'TUNNEL-DIRECT' },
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
  let targetVarId = mappedVariant || hit.defaultVariant || (variants[0] && variants[0].id) || 'DEFAULT';
  // 向后兼容历史 VIZ2-OBJ-HEADER#DEFAULT → #A、VIZ2-OBJ-DIST#B → #GRID-DIST、VIZ2-VPN-TUNNEL#DIRECT|ACCEL → VIZ2-LINK-SEGMENTS#TUNNEL-DIRECT|TUNNEL-ACCEL
  if (hit.key === 'VIZ2-OBJ-HEADER' && targetVarId.toUpperCase() === 'DEFAULT') targetVarId = 'A';
  if (hit.key === 'VIZ2-OBJ-DIST' && targetVarId.toUpperCase() === 'B') targetVarId = 'GRID-DIST';
  if (hit.key === 'VIZ2-LINK-SEGMENTS' && targetVarId.toUpperCase() === 'DIRECT') targetVarId = 'TUNNEL-DIRECT';
  if (hit.key === 'VIZ2-LINK-SEGMENTS' && targetVarId.toUpperCase() === 'ACCEL') targetVarId = 'TUNNEL-ACCEL';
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
          // 跳过裸 .sample-wrap 的外边距/居中展示壳样式，避免污染说明书内的同行等高与栅格对齐
          if (!rest) continue;
          mapped.push(`${scope} ${rest}`);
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
            clone.querySelectorAll('.state-overlay, #topo-mode-tabs, #mode-tabs, #link-variant-tabs, .vpn-scenario-tabs').forEach((n) => n.remove());
            clone.querySelectorAll('[data-variant-pane]').forEach((n) => {
              const targetPane = ${JSON.stringify(v.id === 'A' ? 'linear' : v.id === 'TUNNEL-DIRECT' ? 'tunnel-direct' : v.id === 'TUNNEL-ACCEL' ? 'tunnel-accel' : '')};
              if (targetPane && n.getAttribute('data-variant-pane') !== targetPane) {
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
  'VIZ2-OBJ-DIST#DIST': {
    title: '对象健康度分布',
    sub: '三色分段统计',
    groups: [
      { unit: '个分支', ok: 18, warn: 4, err: 3 },
      { unit: '个用户', ok: 43, warn: 6, err: 8 },
      { unit: '个应用', ok: 28, warn: 4, err: 5 }
    ]
  },
  'VIZ2-OBJ-DIST#CLUSTER': {
    title: '异常共性特征（TOP 4）',
    sub: '自动归因聚类',
    items: [
      { tag: '同地区', name: '华南大区', metricLabel: '异常', metricValue: '6人', sub: '2分支', tone: 'err' },
      { tag: '同网关', name: 'SZ-GW02', metricLabel: '异常', metricValue: '5人', sub: '2分支', tone: 'err' },
      { tag: '同链路', name: '跨境专线', metricLabel: '异常', metricValue: '4人', sub: '1分支', tone: 'warn' },
      { tag: '同应用', name: '审批门户', metricLabel: '异常', metricValue: '9人', sub: '3分支', tone: 'warn' }
    ]
  },
  'VIZ2-OBJ-DIST#BAR-RANK': {
    title: '高频风险事件 TOP 5',
    badge: '总计 87 起',
    style: 'compact',
    items: [
      { title: '敏感文件外发至个人网盘', value: 78, meta: '6 人', tone: 'err' },
      { title: '异常时段批量下载源码', value: 63, meta: '5 人', tone: 'warn' },
      { title: '外部邮箱发送机密文档', value: 32, meta: '5 人', tone: 'warn' },
      { title: '加密附件绕过内容审计', value: 24, meta: '2 人', tone: 'blue' }
    ]
  },
  'VIZ2-OBJ-DIST#RANK': {
    title: '高优攻击路径',
    sub: '全部入口 · 5 条',
    style: 'rich',
    items: [
      { id: 'AP-1042', badge: '高危', tone: 'err', source: '互联网入口', summary: '公网 Web → VPN 网关 → 运维跳板 → 域控 → ERP 核心库', metrics: ['6 跳', '6 条证据', '核心资产 2'], linkText: '查看链路', scoreText: '置信度 0.92' },
      { id: 'AP-1038', badge: '高危', tone: 'err', source: '办公网入口', summary: '办公网 → VPN 网关 → 域控 → 客户数据平台', metrics: ['5 跳', '5 条证据', '核心资产 1'], linkText: '查看链路', scoreText: '置信度 0.88' },
      { id: 'AP-1033', badge: '高危', tone: 'warn', source: '分支机构入口', summary: '分支出口 → 运维跳板 → 域控 → 财务系统', metrics: ['7 跳', '4 条证据', '核心资产 1'], linkText: '查看链路', scoreText: '置信度 0.86' }
    ],
    footerLink: '查看更多全部路径',
    footerNote: '当前 5 条高优 · 全部 126 条'
  },
  'VIZ2-OBJ-DIST#D': {
    layout: 'grid',
    rows: [
      { label: '受影响资产', unit: '', total: 46, segments: [{ name: '核心', value: 12 }, { name: '非核心', value: 34 }], note: '核心 12 · 非核心 34 · 占全部资产近三成' },
      { label: '泄露凭证', unit: '', total: 23, segments: [{ name: '域账号', value: 9 }, { name: 'API 令牌', value: 14 }], note: '域账号 9 · API 令牌 14 · 高风险复用 6' },
      { label: '泄露数据', unit: '', total: 8, segments: [{ name: '客户数据', value: 5 }, { name: '财务数据', value: 3 }], note: '客户数据 5 · 财务数据 3 · 均命中核心资产' }
    ]
  },
  'VIZ2-OBJ-HEADER#A': {
    variant: 'A',
    name: 'SRV-ERP-01',
    badges: [{ text: '在线', tone: 'ok' }, { text: '核心资产', tone: 'blue' }],
    actionText: '复制信息',
    fields: [
      { label: '所属部门', value: '供应链研发部' },
      { label: '操作系统', value: 'Linux 5.15 LTS' },
      { label: '管理地址', value: '10.12.99.5', mono: true },
      { label: '高危路径', value: '18 条', tone: 'err', num: true },
      { label: '责任人', value: '周明' },
      { label: '最近快照', value: '09:40', num: true }
    ]
  },
  'VIZ2-OBJ-HEADER#B': {
    variant: 'B',
    name: 'AP-1042',
    badges: [{ text: '高危', tone: 'err' }, { text: '互联网入口', tone: 'blue' }],
    meta: '最近更新 2026-12-07 09:40',
    sub: '互联网暴露面 → 公网 Web → VPN 网关 → 运维跳板 → 域控 → ERP 核心库',
    actionText: '复制编号',
    metrics: [
      { label: '路径跳数', value: '6' },
      { label: '取证数量', value: '6 条' },
      { label: '核心资产', value: '2', tone: 'err' },
      { label: '置信度', value: '0.92', tone: 'blue' }
    ]
  },
  'VIZ2-OBJ-HEADER#C': {
    variant: 'C',
    name: 'SRV-FIN-DB01',
    score: 92,
    scoreLabel: '高危分',
    badges: [{ text: '失陷风险', tone: 'err' }, { text: '待隔离', tone: 'warn' }],
    meta: '核心财务区 · 10.12.99.5',
    primaryAction: '一键隔离',
    actionText: '复制信息',
    fields: [
      { label: '业务系统', value: '核心账务库' },
      { label: '波及路径', value: '18 条高危', tone: 'err', num: true },
      { label: '责任人', value: '财务运维组' },
      { label: '首次发现', value: '08:15', num: true }
    ]
  },
  'VIZ2-OBJ-HEADER#D': {
    variant: 'D',
    name: 'KP-01 · VPN 网关',
    badges: [{ text: 'P0 遏制点', tone: 'err' }, { text: '待收敛', tone: 'mute' }],
    actionText: '复制',
    fields: [
      { label: '覆盖路径', value: '41 条', num: true },
      { label: '核心资产', value: '9 个', tone: 'err', num: true },
      { label: '节点地址', value: '10.12.4.18', mono: true },
      { label: '快照', value: '09:40', num: true }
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
      { label: '高危路径', value: '86', tone: 'err', sub: '占比 34.8%' },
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
    title: '攻击路径全景',
    sub: '流带宽 = 路径数量 · 色阶 = 风险等级',
    width: 840,
    columns: [
      { title: '入口范围', nodes: [{ id: 'e1', label: '互联网入口', sub: '82 条路径', tone: 'blue' }, { id: 'e2', label: '办公网入口', sub: '31 条路径', tone: 'mint' }, { id: 'e3', label: '分支机构入口', sub: '13 条路径', tone: 'peach' }] },
      { title: '暴露节点', nodes: [{ id: 'x1', label: '公网 Web 集群', sub: '53 条经此', badgeTop: 'KP-02', highlightRing: true }, { id: 'x2', label: 'VPN 网关', sub: '41 条经此', badgeTop: 'KP-01', highlightRing: true }, { id: 'x3', label: '分支出口', sub: '13 条经此', badgeTop: 'KP-05', highlightRing: true }] },
      { title: '横向 / 权限节点', nodes: [{ id: 'm1', label: '运维跳板', sub: '18 条经此', badgeTop: 'KP-04' }, { id: 'm2', label: '域控', sub: '26 条经此', badgeTop: 'KP-03' }, { id: 'm3', label: '财务库读账号', sub: '9 条经此', badgeTop: 'KP-06' }] },
      { title: '核心资产', nodes: [{ id: 'a1', label: 'ERP 核心库', sub: '高危 18 条', status: 'err' }, { id: 'a2', label: '客户数据平台', sub: '高危 11 条', status: 'err' }, { id: 'a3', label: '财务系统', sub: '高危 9 条', status: 'err' }] }
    ],
    links: [
      { from: 'e1', to: 'x1', status: 'err', weight: 53 }, { from: 'e1', to: 'x2', status: 'err', weight: 29 },
      { from: 'e2', to: 'x2', status: 'err', weight: 31 }, { from: 'e3', to: 'x3', status: 'warn', weight: 13 },
      { from: 'x1', to: 'm1', status: 'err', weight: 18 }, { from: 'x2', to: 'm2', status: 'err', weight: 26 },
      { from: 'x3', to: 'm3', status: 'ok', weight: 9 }, { from: 'm1', to: 'a1', status: 'err', weight: 18 },
      { from: 'm2', to: 'a2', status: 'err', weight: 11 }, { from: 'm3', to: 'a3', status: 'warn', weight: 9 }
    ],
    legend: '红=高危流 · 橙=中危流 · 灰=低危流 · 蓝环/标号=关键遏制点'
  },
  'VIZ2-ATTACK-PATH#LINEAR': {
    title: '全链路径',
    sub: '单向 6 跳顺序证据链',
    rightHint: '节点下方为证据数与边置信度 · 蓝色标记为关键遏制点',
    width: 1120,
    nodes: [
      { id: 'h1', label: '互联网入口', sub: '82 条路径', foot: '入口 · 全部路径', role: 'entry' },
      { id: 'h2', label: '公网 Web 集群', sub: '53 条经此', foot: '证据 2 条 · 0.91' },
      { id: 'h3', label: 'VPN 网关', sub: '41 条经此', foot: '证据 3 条 · 0.94', badgeTop: 'KP-01', role: 'kp' },
      { id: 'h4', label: '运维跳板', sub: '18 条经此', foot: '证据 2 条 · 0.88', badgeTop: 'KP-04' },
      { id: 'h5', label: '域控', sub: '26 条经此', foot: '证据 3 条 · 0.92', badgeTop: 'KP-03', role: 'kp' },
      { id: 'h6', label: 'ERP 核心库', sub: '高危 18 条', foot: '核心资产 · 2 个', role: 'target', status: 'err' }
    ],
    conclusion: '链路结论：互联网暴露面经 VPN 网关与运维跳板到达域控，最终可读取 ERP 核心库；6 条证据中 4 条为流量验证。'
  },
  'VIZ2-ATTACK-PATH#DEFAULT': {
    title: '单起攻击路径因果链路（多分支）',
    sub: '入口 → 横向跳板 → 多支路影响目标',
    width: 900,
    height: 260,
    layers: [
      { title: '入口点', nodes: [{ id: 'n1', label: '外网 Web 网关', sub: '114.22.10.8', risk: true }] },
      { title: '遏制点', nodes: [{ id: 'n2', label: '运维跳板机', sub: '10.12.4.18', risk: true, badge: 'P0' }] },
      { title: '目标资产', nodes: [{ id: 'n3', label: '财务核心库', sub: '10.12.99.5', risk: true }, { id: 'n4', label: '客户数据平台', sub: '10.12.99.8', risk: false }] }
    ],
    edges: [{ from: 'n1', to: 'n2', label: '漏洞提权', risk: true }, { from: 'n2', to: 'n3', label: '凭证横向', risk: true }, { from: 'n2', to: 'n4', label: '关联探测', risk: false }]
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
  } else if (item.key === 'VIZ2-OBJ-DIST' && variant.id === 'DIST') {
    const body = engine.renderTriDistHTML(spec);
    innerHtml = `<div class="card"><div class="card-hd"><div class="card-title">${title}${sub}</div>${badge}</div><div class="state-normal">${body}</div></div>`;
  } else if (item.key === 'VIZ2-OBJ-DIST' && variant.id === 'CLUSTER') {
    const body = engine.renderClusterHTML(spec);
    innerHtml = `<div class="card"><div class="card-hd"><div class="card-title">${title}${sub}</div>${badge}</div><div class="state-normal">${body}</div></div>`;
  } else if (item.key === 'VIZ2-OBJ-DIST' && (variant.id === 'RANK' || variant.id === 'BAR-RANK')) {
    const body = engine.renderRankListHTML({ ...spec, style: variant.id === 'BAR-RANK' ? 'compact' : (spec.style || 'rich') });
    const rightMeta = spec.sub ? `<span style="font-size:11px;color:var(--text-weak);">${escHtml(spec.sub)}</span>` : badge;
    innerHtml = `<div class="card"><div class="card-hd"><div class="card-title">${title}</div>${rightMeta}</div><div class="state-normal">${body}</div></div>`;
  } else if (item.key === 'VIZ2-OBJ-DIST' && variant.id === 'D') {
    const rawRows = spec.rows || [];
    const layout = spec.layout || (rawRows.length >= 2 && rawRows.length <= 4 ? 'grid' : 'stack');
    const body = engine.renderSegBarsHTML({ ...spec, layout });
    if (layout === 'grid') {
      // 通栏横向紧凑辅助卡带：直接平铺 2~4 张轻盈小卡，不套笨重外层大白壳
      innerHtml = `<div class="state-normal">${body}</div>`;
    } else {
      innerHtml = `<div class="card"><div class="card-hd"><div class="card-title">${title}${sub}</div>${badge}</div><div class="state-normal">${body}</div></div>`;
    }
  } else if (item.key === 'VIZ2-OBJ-HEADER') {
    innerHtml = engine.renderObjHeaderHTML({ ...spec, variant: variant.id });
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
    const legendHtml = spec.legend ? `<div class="legend-foot"><span>${escHtml(spec.legend)}</span></div>` : '';
    innerHtml = `<div class="card"><div class="card-hd"><div class="card-title">${title}${sub}</div>${badge}</div><div class="state-normal"><div class="topo-stage">${svg}</div><div class="focus-bar">${focusText}</div>${legendHtml}</div></div>`;
  } else if (item.key === 'VIZ2-ATTACK-PATH' && variant.id === 'LINEAR') {
    const svg = engine.renderLinearPathSVG(spec);
    const rightHint = spec.rightHint ? `<span style="font-size:11px;color:var(--text-weak);">${escHtml(spec.rightHint)}</span>` : badge;
    const conc = escHtml(spec.conclusion || '点击任意节点高亮对应证据记录');
    innerHtml = `<div class="card"><div class="card-hd"><div class="card-title">${title}${sub}</div>${rightHint}</div><div class="state-normal"><div class="linear-path-stage">${svg}</div><div class="linear-path-conclusion">${conc}</div></div></div>`;
  } else if (item.key === 'VIZ2-ATTACK-PATH') {
    const svg = engine.renderLayeredTopoSVG(spec);
    const evText = escHtml(spec.evidenceHint || '选中链路节点查看原始告警与取证上下文');
    innerHtml = `<div class="card"><div class="card-hd"><div class="card-title">${title}${sub}</div>${badge}</div><div class="state-normal"><div class="viz-svg-wrap">${svg}</div><div class="evidence-drawer-bar">${evText}</div></div></div>`;
  } else {
    throw new Error(`${full} 暂未接入 --data 参数化引擎（已支持：VIZ2-KPI-STRIP#D/E/F、VIZ2-OBJ-HEADER#DEFAULT、VIZ2-OBJ-DIST#RANK/D、VIZ2-SANKEY#DEFAULT、VIZ2-CHART-BAR#HBAR/STACKED/GROUPED、VIZ2-CHARTS-CORE#DONUT、VIZ2-AGG-TOPO、VIZ2-ATTACK-PATH#LINEAR/DEFAULT）`);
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

function normalizeSlot(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return '';
  if (s === '2fr' || s === 'left' || s === 'left-2fr') return 'left-2fr';
  if (s === '1fr' || s === 'right' || s === 'right-1fr') return 'right-1fr';
  if (s === 'aux' || s === 'aux-band' || s === 'aux-band-3col' || s === 'bottom-aux') return 'aux-band-3col';
  if (s === 'header' || s === 'page-header' || s === 'page-header-full') return 'page-header-full';
  if (s === 'top' || s === 'top-full') return 'top-full';
  if (s === 'main' || s === 'main-full') return 'main-full';
  return s;
}

function matchCatalogVariant(catalog, shapeRaw, slotRaw) {
  const shape = String(shapeRaw || '').trim().toLowerCase();
  const slot = normalizeSlot(slotRaw);
  const geoMatches = [];
  for (const it of catalog.items || []) {
    for (const v of it.variants || []) {
      const geos = [v.geometry].concat(v.altGeometries || []).filter(Boolean).map((g) => String(g).toLowerCase());
      if (geos.includes(shape)) {
        geoMatches.push({ item: it, variant: v });
      }
    }
  }
  if (!geoMatches.length) {
    return {
      matched: false,
      reason: `Catalog 中无几何形态 "${shape}" 对应的在册变体`,
      candidates: [],
    };
  }
  if (!slot) {
    return { matched: true, candidates: geoMatches };
  }
  const slotMatches = geoMatches.filter(({ variant }) => {
    const allowed = (variant.allowedSlots || []).map((x) => normalizeSlot(x));
    return !allowed.length || allowed.includes(slot) || (slot === 'main-full' && allowed.includes('full')) || (slot === 'full' && allowed.includes('main-full'));
  });
  if (!slotMatches.length) {
    return {
      matched: false,
      reason: `几何 "${shape}" 虽有候选（${geoMatches.map((m) => `${m.item.key}#${m.variant.id}`).join(' / ')}），但与槽位 "${slot}" 冲突（允许槽位：${geoMatches.map((m) => (m.variant.allowedSlots || []).join('/')).join('；')}）`,
      candidates: geoMatches,
    };
  }
  return { matched: true, candidates: slotMatches };
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes('--build-embeds')) {
    await buildEmbeds();
    return;
  }
  if (args[0] === '--check') return check();

  const catalog = loadCatalog();
  if (args.includes('--match')) {
    const mIdx = args.indexOf('--match');
    const shape = argVal(args, '--match=') || (mIdx >= 0 ? args[mIdx + 1] : '');
    const slot = argVal(args, '--slot=');
    if (!shape || shape.startsWith('--')) {
      console.error('用法: node tools/viz-ref.js --match <shape> [--slot=<slot>]');
      process.exit(2);
    }
    const res = matchCatalogVariant(catalog, shape, slot);
    if (!res.matched) {
      console.log(`CATALOG_MISMATCH|${res.reason}`);
      console.log('建议动作：严禁硬套不匹配变体或连锅端复合件！请走 data-viz="REF" Clone & Polish（直接复用 Part1 概念稿设计代码 + 微调色板/字阶对齐 00-foundation），并在《可视化件声明》与 04-装配台账 表 3 登记资产库待补建议。');
      process.exit(0);
    }
    res.candidates.forEach(({ item, variant }) => {
      const fullKey = `${item.key}#${variant.id}`;
      const cmd = variant.engineSupport
        ? `node tools/viz-ref.js "${fullKey}" --embed --data spec.json`
        : `node tools/viz-ref.js "${fullKey}" --embed`;
      console.log(`MATCH|${fullKey}|${variant.name}`);
      console.log(`  几何: ${variant.geometry}${variant.altGeometries ? ' / ' + variant.altGeometries.join(' / ') : ''} | 允许槽位: ${(variant.allowedSlots || []).join(', ')} | 复合件: ${variant.composite ? '是（全需才选）' : '否（独立原子）'} | 字段自由替换: ${variant.fieldsFlexible !== false ? '是' : '否'}`);
      console.log(`  适用情形: ${variant.whenToUse}`);
      if ((variant.antiPatterns || []).length) console.log(`  禁用红线: ${variant.antiPatterns.join('；')}`);
      console.log(`  直出命令: ${cmd}${variant.engineSupport ? `（先跑 --schema 查 JSON 范例）` : ''}`);
    });
    return;
  }
  if (args[0] === '--list') {
    for (const it of catalog.items || []) {
      const aliases = (it.legacyAliases || []).join(', ') || '—';
      console.log(`${it.key}\t${it.category}\t${it.name}\t[默认: #${it.defaultVariant || 'DEFAULT'} | 旧键: ${aliases}]`);
      for (const v of it.variants || []) {
        const geo = v.geometry ? `[${v.geometry}]` : '';
        const eng = v.engineSupport ? ' [⚡--data]' : '';
        console.log(`    ├─ ${it.key}#${v.id}\t${geo}${eng}\t${v.name} —— ${v.whenToUse}`);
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
    if (item.key === 'VIZ2-KPI-STRIP' && variant.id === 'D') {
      console.error('💡 视觉语法约定（VIZ2-KPI-STRIP#D）：标题/主数值/副文案统一左对齐；dotColor 仅用于 ≥2 项并列风险分档（如高/中/低危），禁止同组内仅单项孤立加圆点；高亮单指标请仅使用 tone 字段。');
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

module.exports = { loadCatalog, loadEmbeds, resolveItem, matchCatalogVariant, normalizeSlot, scopeCatalogCss, formatEmbedSnippet, renderEmbedWithData, getSchemaExample };
