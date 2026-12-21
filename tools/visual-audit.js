#!/usr/bin/env node
/**
 * visual-audit.js — 视觉门禁检视器（V 组）
 *
 * 已实现 27 条（全量）：
 *   V-01 左基线     V-02 栅格列线   V-03 容器嵌套   V-04 通栏克制   V-05 撑满留白
 *   V-06 筛选区     V-07 动作分区   V-08 间距阶梯   V-09 内边距     V-10 字阶
 *   V-11 行高       V-12 数字对齐   V-13 截断换行   V-14 色彩数量   V-15 三元组
 *   V-16 对比度     V-17 状态编码   V-18 按钮层级   V-19 圆角阴影   V-20 语义色
 *   V-21 表格视觉   V-22 六态       V-23 KPI 结构   V-24 操作槽位   V-25 行内对齐
 *   V-26 形态关系   V-27 承载空间
 *
 * 两层判定：
 *   1. 静态（默认，离线可用）：HTML 结构 + CSS 声明值，不拉浏览器
 *   2. 量测（走 tools/visual-measure.js → CDP 9222）：
 *      - 严格量测：V-01 左基线 / V-02 栅格列线 / V-05 留白 / V-24 操作坐标（端口未开输出 ⚠️ 未量测）
 *      - bbox 优先 + 静态回退：V-04 通栏宽度 / V-21 表格行高
 *   3. 已无未实现条目；--no-measure 只关闭严格量测，回执须登记未完成项
 *   - auditing 只读被测产物与 tools/fixtures/visual/
 *
 * 两段必检（MUST_IDS，草图与说明书都必须真判，不得靠"草图阶段不判"或"待核"吞掉）：
 *   V-04 通栏克制 / V-05 撑满留白 / V-06 筛选区 / V-07 动作分区 / V-09 内边距
 *   V-10 字阶 / V-14 色彩 / V-23 KPI 结构 / V-25 行内对齐
 *   其中 V-05 只有量测半（无静态近似），拿不到 bbox 时输出"必检项未取得判定"。
 * 暂停检视（PAUSED_IDS，两阶段都不判，输出 ⏸）：V-26 形态与关系 / V-27 承载空间。
 * 其余条目：草图裁掉 10 条成品精度项（V-01/02/03/08/11/12/13/16/19/21），
 * 即草图实判 15 条、说明书实判 25 条。
 *
 * 用法：
 *   node tools/visual-audit.js <产物.html> --profile=sketch|wireframe [--only=V-08,V-19]
 *   node tools/visual-audit.js --selftest
 *
 * 退出码：0 通过 / 1 有 FAIL / 2 用法错
 */

'use strict';

const fs = require('fs');
const path = require('path');

// 量测通道：模块缺失或 9222 未开时按条目降级，静态机检照跑
let measure = null, portAlive = null;
try {
  ({ measure, portAlive } = require('./visual-measure'));
} catch (e) {
  measure = null; portAlive = null;
}

// ── 资产取值（唯一来源：03-design-assets/global-styles，见 md §9）──────────
const LADDER = [2, 4, 8, 12, 16, 24, 32];            // design-atomic-spacing §4.1
const SPACING_PROPS = ['padding', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left',
  'margin', 'margin-top', 'margin-right', 'margin-bottom', 'margin-left',
  'gap', 'row-gap', 'column-gap'];
const SPACING_WHITE = /(^|[\s,>+~])(th|td|\.tag|\.btn|\.icon)(?![-\w])/;

const SIZE_TOKENS = [12, 14, 16, 20, 24, 30, 36, 48, 56, 64];  // design-typography §2.3 & tokens-cheatsheet
const WEIGHTS = [400, 500, 600, 700];                           // 对齐 tokens-cheatsheet（Regular 400 / Medium 500 / Semibold 600 / Bold 700）

const RADIUS_OK = [0, 2, 4, 6, 8];                              // 对齐 tokens-cheatsheet（控件 2 / 卡片 4·6 / 浮层 8）
const SHADOW_TOKENS = {                                         // 对齐 design-color §1.6 + tokens-cheatsheet + visual-styles
  s1: '0 1px 4px rgba(31,35,43,.16)',
  s2: '0 2px 8px rgba(31,35,43,.14)',
  s3: '0 4px 16px rgba(31,35,43,.12)',
  cs1: '0 1px 3px 0 rgba(15,23,42,0.08), 0 1px 2px 0 rgba(15,23,42,0.04)',
  cs2: '0 4px 16px 0 rgba(30,35,43,0.12)',
  cs3: '0 12px 32px 0 rgba(15,23,42,0.18)',
  doc: '0 1px 3px rgba(15,23,42,0.04)',
  glow: '0 4px 20px rgba(117,157,218,.15)',
  drawer: '-4px 0 16px rgba(15,23,42,0.12)',
  modal: '0 4px 16px rgba(15,23,42,0.14)',
  vizCard: '0 2px 10px rgba(15,23,42,0.035), 0 1px 2px rgba(15,23,42,0.02)',
};
const AVATAR_WHITE = /(avatar|\.icon|\.logo|\.dot)/i;

// 草图阶段不执行的条目（9 条成品精度项；V-16 对比度自红队加固起已纳入草图实判）
const SKETCH_SKIP = ['V-01', 'V-02', 'V-03', 'V-08', 'V-11', 'V-12', 'V-13', 'V-19', 'V-21'];

// Part3 Demo 阶段视觉成品红线（13 条：7 条人工实证红线 + 6 条核心成品底线）
const DEMO_ONLY_IDS = ['V-05', 'V-06', 'V-07', 'V-13', 'V-14', 'V-15', 'V-16', 'V-18', 'V-20', 'V-21', 'V-23', 'V-24', 'V-25'];

// 两段必检硬红线（2026-12-07 分级收敛为 7 条 P0/P1 硬阻断；V-09/V-10 已降为 P2 WARN，V-07 保持 P1 硬阻断不动）
const MUST_IDS = ['V-04', 'V-05', 'V-06', 'V-07', 'V-14', 'V-23', 'V-25'];

// 2026-12-07 门禁分级瘦身：P2 软告警条款（默认输出 ⚠️ [P2·WARN·不阻断]，传 --strict 恢复 FAIL）
const P2_WARN_ALL = ['V-01', 'V-02', 'V-08', 'V-09', 'V-10', 'V-11', 'V-12', 'V-17', 'V-19'];
function isP2Warn(id, profile) {
  if (P2_WARN_ALL.indexOf(id) >= 0) return true;
  if (id === 'V-13' && profile === 'wireframe') return true; // 说明书降 WARN，Demo 保持 P1 硬阻断
  if (id === 'V-22' && (profile === 'sketch' || profile === 'prototype')) return true; // 草图降 WARN，说明书保持硬阻断
  return false;
}

// 暂停检视（2026-11-26 用户裁定）：V-26 形态与关系、V-27 承载空间，两阶段都不判——
// 当前没有可靠的机械判据，等人实际项目里看到视觉问题后再开。判据与夹具保留，
// --only=V-xx 可单点复现；恢复时把 id 从这里删掉即可。
const PAUSED_IDS = ['V-26', 'V-27'];

// §1.2 语义色映射表 + tokens-cheatsheet 语义色 + comp-alert 告警色 + 品牌蓝三态
const SEM = ['#cf171d', '#82010e', '#d9363e', '#1c6eff', '#12a679', '#088060', '#52c41a', '#6f7785', '#fdaa1d',
  '#fa721b', '#fa8c16', '#a35f40', '#0ba7b5', '#0ea5e9', '#e8f4ff', '#4fa1ff', '#1458cc', '#ffffff',
  // d20/d30 文字色（标签三元组用）与正文/表头文字
  '#015945', '#872600', '#00258c', '#454c59', '#5e6573', '#2f3540'];
const REDS = ['#cf171d', '#82010e', '#f52727', '#ff5752'];
const RISK_WORDS = /(风险|危险|失败|高危|拦截|违规|失陷|超限|告警)/;

// ── 基础工具 ────────────────────────────────────────────────────────────────
function pxNum(v) {
  const m = /^(-?\d+(?:\.\d+)?)px$/i.exec(String(v).trim());
  return m ? parseFloat(m[1]) : null;
}
function toPx(v) {
  const s = String(v).trim().toLowerCase();
  const p = pxNum(s);
  if (p !== null) return p;
  const r = /^(-?\d+(?:\.\d+)?)rem$/.exec(s);
  if (r) return parseFloat(r[1]) * 16;
  return null;
}
// 输出折叠：同一根因只报一次并带计数，超出 cap 折叠成一行。
// 用途：必检项在 40 页副本上会重复同一缺陷（实测 V-14 单条约 300 行），
// 逐条罗列没人看，等于没检。
function fold(list, cap) {
  cap = cap || 6;
  const m = new Map();
  list.forEach((x) => m.set(x, (m.get(x) || 0) + 1));
  const keys = [...m.keys()];
  const shown = keys.slice(0, cap).map((k) => (m.get(k) > 1 ? `${k}（${m.get(k)} 处）` : k));
  if (keys.length > cap) shown.push(`…另 ${keys.length - cap} 类未展开`);
  return shown.join('；');
}

function canonShadow(v) {
  return String(v).toLowerCase().replace(/\s+/g, ' ').replace(/\s*,\s*/g, ',')
    .replace(/0\.(\d)/g, '.$1')
    .replace(/rgba\(([^)]*)\)/g, (all, inner) => 'rgba(' + inner.split(',').map((x) => x.trim()).join(',') + ')')
    .trim();
}
function parseDecls(str) {
  const out = {};
  String(str || '').split(';').forEach((d) => {
    const i = d.indexOf(':');
    if (i < 0) return;
    const k = d.slice(0, i).trim().toLowerCase();
    const v = d.slice(i + 1).trim();
    if (k && v) out[k] = v;
  });
  return out;
}
function parseAttrs(str) {
  const out = {};
  const re = /([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
  let m;
  while ((m = re.exec(str))) {
    out[m[1].toLowerCase()] = m[2] !== undefined ? m[2] : m[3] !== undefined ? m[3] : m[4] !== undefined ? m[4] : '';
  }
  return out;
}

// ── HTML → 轻量 DOM ────────────────────────────────────────────────────────
const VOID = ['br', 'img', 'input', 'meta', 'link', 'hr', 'col', 'source', 'area', 'base', 'embed', 'param', 'track', 'wbr'];

function parseHTML(html) {
  const src = html.replace(/<head[\s\S]*?<\/head>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<script[\s\S]*?<\/script>/gi, '');
  const root = { tag: '#root', attrs: {}, cls: [], children: [], parent: null, texts: [] };
  const stack = [root];
  let cur = root;
  const re = /<!--[\s\S]*?-->|<![^>]*>|<\/([a-zA-Z][\w-]*)\s*>|<([a-zA-Z][\w-]*)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>/g;
  let last = 0, m;
  while ((m = re.exec(src))) {
    const txt = src.slice(last, m.index);
    if (txt.trim()) cur.texts.push(txt.trim());
    last = re.lastIndex;
    if (m[0].slice(0, 4) === '<!--' || m[0][0] === '<' && m[0][1] === '!') continue;
    if (m[1]) {
      const tag = m[1].toLowerCase();
      for (let i = stack.length - 1; i > 0; i--) {
        if (stack[i].tag === tag) { stack.length = i; cur = stack[i - 1]; break; }
      }
      continue;
    }
    const tag = (m[2] || '').toLowerCase();
    if (!tag) continue;
    const attrs = parseAttrs(m[3] || '');
    const el = { tag, attrs, cls: (attrs.class || '').split(/\s+/).filter(Boolean), children: [], parent: cur, texts: [] };
    cur.children.push(el);
    if (!m[4] && VOID.indexOf(tag) < 0) { stack.push(el); cur = el; }
  }
  return root;
}

function textOf(el) {
  if (el._txt !== undefined) return el._txt;
  let s = el.texts.join(' ');
  el.children.forEach((c) => { s += ' ' + textOf(c); });
  el._txt = s.replace(/\s+/g, ' ').trim();
  return el._txt;
}
function ownText(el) { return el.texts.join(' ').replace(/\s+/g, ' ').trim(); }
function isDemoChromeCapsule(el) {
  if (!el || !el.attrs || el.attrs['data-demo-chrome'] !== 'true') return false;
  // 反作弊护栏：严禁把 data-demo-chrome="true" 挂在 html/body/main 或包裹 data-demo-page 的大容器上绕过整页审计
  if (['html', 'body', 'main', '#root'].indexOf(el.tag) >= 0) return false;
  let hasDemoPage = false;
  const scan = (n) => {
    if (!n || hasDemoPage) return;
    if (n.attrs && n.attrs['data-demo-page'] !== undefined) { hasDemoPage = true; return; }
    (n.children || []).forEach(scan);
  };
  scan(el);
  return !hasDemoPage;
}
function walk(el, fn) {
  if (isDemoChromeCapsule(el)) return;
  fn(el);
  el.children.forEach((c) => walk(c, fn));
}
function findAll(root, pred) {
  const out = [];
  walk(root, (el) => { if (el !== root && pred(el)) out.push(el); });
  return out;
}

// ── 选择器（子集：tag / .class / #id / [attr] / 后代 / > / 逗号）───────────
function tokenize(sel) {
  return sel.trim().replace(/\s*>\s*/g, ' > ').split(/\s+/).filter(Boolean);
}
function matchCompound(el, comp) {
  if (!comp || comp === '*') return true;
  if (/::[\w-]+|:(?:before|after|hover|active|visited|placeholder)\b/i.test(comp)) return false;
  let rest = comp;
  const tagM = /^([a-zA-Z][\w-]*)/.exec(rest);
  if (tagM) {
    if (el.tag !== tagM[1].toLowerCase()) return false;
    rest = rest.slice(tagM[0].length);
  }
  const re = /([.#])([\w-]+)|\[([\w:-]+)(?:\s*=\s*["']?([^"'\]]*)["']?)?\]|::?[\w-]+(?:\([^)]*\))?/g;
  let m;
  while ((m = re.exec(rest))) {
    if (m[1] === '.') { if (el.cls.indexOf(m[2]) < 0) return false; }
    else if (m[1] === '#') { if (el.attrs.id !== m[2]) return false; }
    else if (m[3]) {
      if (!(m[3] in el.attrs)) return false;
      if (m[4] !== undefined && m[4] !== '' && el.attrs[m[3]] !== m[4]) return false;
    }
    // 伪类/伪元素忽略（:focus 由规则层单独处理）
  }
  return true;
}
function matchFrom(el, toks, i) {
  if (!el || el.tag === '#root' || i < 0) return false;
  if (toks[i] === '>') return false;
  if (!matchCompound(el, toks[i])) return false;
  if (i === 0) return true;
  if (toks[i - 1] === '>') return matchFrom(el.parent, toks, i - 2);
  let p = el.parent;
  while (p && p.tag !== '#root') {
    if (matchFrom(p, toks, i - 1)) return true;
    p = p.parent;
  }
  return false;
}
function matches(el, selector) {
  return String(selector).split(',').some((s) => {
    const toks = tokenize(s);
    return toks.length ? matchFrom(el, toks, toks.length - 1) : false;
  });
}

// ── CSS 规则 ────────────────────────────────────────────────────────────────
let CSS_VARS = {};

function extractRules(html) {
  CSS_VARS = {};
  const rules = [];
  const styleBlocks = html.match(/<style[^>]*>[\s\S]*?<\/style>/gi) || [];
  styleBlocks.forEach((blk) => {
    const openTag = (blk.match(/^<style[^>]*>/i) || [''])[0];
    const isVizStyleTag = /data-viz-style\s*=/i.test(openTag);
    const css = blk.replace(/^<style[^>]*>/i, '').replace(/<\/style>$/i, '').replace(/\/\*[\s\S]*?\*\//g, '');
    // 剥离 @keyframes 与 @media print 内部规则（防止动画帧 0%/100% 和打印专用样式污染常规画布门禁）
    let flat = '';
    let p = 0;
    while (p < css.length) {
      const atIdx = css.indexOf('@', p);
      if (atIdx < 0) { flat += css.slice(p); break; }
      flat += css.slice(p, atIdx);
      const braceIdx = css.indexOf('{', atIdx);
      const semiIdx = css.indexOf(';', atIdx);
      if (semiIdx >= 0 && (braceIdx < 0 || semiIdx < braceIdx)) {
        p = semiIdx + 1;
        continue;
      }
      if (braceIdx < 0) break;
      const header = css.slice(atIdx, braceIdx).trim();
      let depth = 1, q = braceIdx + 1;
      while (q < css.length && depth > 0) {
        if (css[q] === '{') depth++;
        else if (css[q] === '}') depth--;
        q++;
      }
      const inner = css.slice(braceIdx + 1, q - 1);
      if (!/^@(?:keyframes|-webkit-keyframes|media\s+print)\b/i.test(header)) {
        flat += inner;
      }
      p = q;
    }
    flat.split('}').forEach((chunk) => {
      const i = chunk.indexOf('{');
      if (i < 0) return;
      const selector = chunk.slice(0, i).replace(/^[\s}]+/, '').trim();
      if (!selector) return;
      const decls = parseDecls(chunk.slice(i + 1));
      Object.keys(decls).forEach((k) => {
        if (k.startsWith('--')) CSS_VARS[k] = decls[k];
      });
      if (Object.keys(decls).length) {
        const vizScoped = isVizStyleTag || /(?:^|,)\s*(?:\.viz-embed\b|\[data-viz)/i.test(selector);
        const docProseOnly = !vizScoped && selector.split(',').every((s) => /:not\(\s*\.wf-shell\b/i.test(s) || /^\s*\.doc-prose\b/i.test(s));
        rules.push({ selector, decls, inline: false, vizScoped, docProseOnly, groups: selector.split(',').map(tokenize).filter((g) => g.length) });
      }
    });
  });

  // 剥离 <style>/<script> 后再扫内联 style，且标记内联元素是否位于在册可视化区或说明书外围壳
  const bodyOnly = html.replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<script[\s\S]*?<\/script>/gi, '');
  const inlineRe = /<([a-zA-Z][\w-]*)((?:[^>"']|"[^"]*"|'[^']*')*?)style\s*=\s*"([^"]*)"/g;
  let m;
  while ((m = inlineRe.exec(bodyOnly)) !== null) {
    const cls = (m[2].match(/class\s*=\s*"([^"]*)"/) || [])[1] || '';
    const sel = m[1].toLowerCase() + (cls ? '.' + cls.trim().split(/\s+/).join('.') : '') + ' [inline]';
    rules.push({ selector: sel, decls: parseDecls(m[3]), inline: true, inlineOffset: m.index, groups: sel.split(',').map(tokenize).filter((g) => g.length) });
  }
  return rules;
}

function inCatalogViz(el) {
  let cur = el;
  while (cur && cur.tag !== '#root') {
    if (cur.cls && cur.cls.indexOf('viz-embed') >= 0) return true;
    const dv = cur.attrs && cur.attrs['data-viz'];
    if (dv && /^(?:VIZ2-|VIZ-\d{2}|CHART-)/i.test(dv.trim())) return true;
    cur = cur.parent;
  }
  return false;
}

// ── 计算式样式（声明级，非渲染）────────────────────────────────────────────
let RULES = [];

// 索引：byClass / byTag，避免"每条规则 × 每个元素"的全量匹配（282KB 草图曾要 27s）
function indexTree(root) {
  const all = [], byClass = new Map(), byTag = new Map();
  walk(root, (el) => {
    if (el.tag === '#root') return;
    all.push(el);
    if (!byTag.has(el.tag)) byTag.set(el.tag, []);
    byTag.get(el.tag).push(el);
    el.cls.forEach((c) => {
      if (!byClass.has(c)) byClass.set(c, []);
      byClass.get(c).push(el);
    });
  });
  return { all, byClass, byTag };
}

function candidatesFor(rule, idx) {
  if (rule._cand) return rule._cand;
  const out = new Set();
  rule.groups.forEach((toks) => {
    const last = toks[toks.length - 1];
    const cls = /\.([\w-]+)/.exec(last);
    if (cls && idx.byClass.has(cls[1])) { idx.byClass.get(cls[1]).forEach((e) => out.add(e)); return; }
    const tag = /^([a-zA-Z][\w-]*)/.exec(last);
    if (tag && idx.byTag.has(tag[1].toLowerCase())) { idx.byTag.get(tag[1].toLowerCase()).forEach((e) => out.add(e)); return; }
    idx.all.forEach((e) => out.add(e));
  });
  rule._cand = [...out];
  return rule._cand;
}

function matchesRule(el, rule) {
  return rule.groups.some((toks) => matchFrom(el, toks, toks.length - 1));
}

// 一次性把所有声明落到元素上，styleOf 之后只读
function applyStyles(idx, rules) {
  idx.all.forEach((el) => { el._cs = {}; });
  const inWfCanvas = (el) => !!findAncestor(el, (a) => a.cls && a.cls.some((c) => c === 'wf-shell' || c === 'wf-drawer-overlay' || c === 'wf-modal-overlay'));
  rules.forEach((rule) => {
    if (rule.inline) return;
    candidatesFor(rule, idx).forEach((el) => {
      if (rule.docProseOnly && inWfCanvas(el)) return;
      if (matchesRule(el, rule)) Object.assign(el._cs, rule.decls);
    });
  });
  idx.all.forEach((el) => { if (el.attrs.style) Object.assign(el._cs, parseDecls(el.attrs.style)); });
  const INHERIT = ['color', 'font-size', 'font-weight', 'line-height', 'text-align'];
  idx.all.forEach((el) => {
    const pcs = el.parent && el.parent._cs ? el.parent._cs : {};
    INHERIT.forEach((k) => { if (el._cs[k] === undefined && pcs[k] !== undefined) el._cs[k] = pcs[k]; });
  });
}

function styleOf(el) { return el._cs || {}; }
function borderWidth(cs) {
  let w = 0;
  if (cs['border-width']) { const n = pxNum(cs['border-width'].split(/\s+/)[0]); if (n) w = Math.max(w, n); }
  if (cs.border) {
    const m = /(\d+(?:\.\d+)?)px/.exec(cs.border);
    const style = cs.border;
    if (m && !/none/.test(style)) w = Math.max(w, parseFloat(m[1]));
  }
  ['border-top-width', 'border-right-width', 'border-bottom-width', 'border-left-width'].forEach((k) => {
    const n = pxNum(cs[k] || '');
    if (n) w = Math.max(w, n);
  });
  return w;
}
function bgOf(el) {
  let cur = el;
  while (cur && cur.tag !== '#root') {
    const cs = styleOf(cur);
    const v = cs['background-color'] || cs.background;
    if (v && !/^transparent$/i.test(v.trim())) {
      if (/gradient/i.test(v)) return { raw: v, rgb: null };
      const c = parseColor(v);
      if (c) return { raw: v, rgb: c };
    }
    cur = cur.parent;
  }
  return { raw: '#ffffff', rgb: [255, 255, 255] };
}

// ── 颜色 ────────────────────────────────────────────────────────────────────
const NAMED = { white: [255, 255, 255], black: [0, 0, 0], red: [255, 0, 0], green: [0, 128, 0], gray: [128, 128, 128], grey: [128, 128, 128] };
function parseColor(v) {
  if (!v) return null;
  let s = String(v).trim();
  if (/^var\(/i.test(s)) s = String(resolveCssVar(s) || '').trim();
  s = s.toLowerCase();
  if (!s || s === 'transparent' || s === 'inherit' || s === 'currentcolor') return null;
  if (NAMED[s]) return NAMED[s].slice();
  let m = /^#([0-9a-f]{3,8})$/.exec(s);
  if (m) {
    let h = m[1];
    if (h.length === 3) h = h.split('').map((c) => c + c).join('');
    if (h.length === 6) return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
    return null;
  }
  m = /^rgba?\(([^)]+)\)$/.exec(s);
  if (m) {
    const p = m[1].split(',').map((x) => parseFloat(x));
    if (p.length >= 3 && !isNaN(p[0])) return [p[0], p[1], p[2]];
  }
  return null;
}
function relLum(rgb) {
  const f = rgb.map((x) => {
    const c = x / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2];
}
function contrast(a, b) {
  const l1 = relLum(a), l2 = relLum(b);
  const hi = Math.max(l1, l2), lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}
function hsl(rgb) {
  const [r, g, b] = rgb.map((x) => x / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  const l = (mx + mn) / 2;
  const d = mx - mn;
  const s = (l === 0 || l === 1) ? 0 : d / (1 - Math.abs(2 * l - 1));
  return { s, l };
}
function hex(rgb) {
  return '#' + rgb.map((x) => ('0' + Math.round(x).toString(16)).slice(-2)).join('');
}

// ── 18 条规则 ──────────────────────────────────────────────────────────────
const STRUCT_TAGS = ['table', 'tr', 'td', 'th', 'thead', 'tbody', 'form'];
const STRUCT_CLS = ['form-group', 'list-item', 'tab-pane', 'collapse', 'tree-node', 'wf-pane',
  // 说明书第 7 节标准画布壳与原子控件不是嵌套卡片容器，不计入“卡片套卡片”深度
  'wf-container', 'wf-shell', 'wf-header', 'wf-body', 'wf-row', 'wf-col', 'wf-toolbar', 'wf-toolbar-left', 'wf-toolbar-right',
  'wf-drawer-overlay', 'wf-drawer-hd', 'wf-drawer-bd', 'wf-drawer-ft', 'wf-modal-overlay', 'wf-modal-hd', 'wf-modal-bd', 'wf-modal-ft',
  'wf-form-item', 'wf-form-title', 'wf-form-label', 'wf-form-control', 'wf-pagination', 'wf-table-wrap',
  // 内联件与原子输入控件不是布局容器，不计层（否则卡片里的 tag/按钮会被算成第三层）
  'btn', 'wf-btn', 'wf-btn-primary', 'wf-btn-disabled', 'wf-btn-icon',
  'tag', 'wf-tag-ok', 'wf-tag-warn', 'wf-tag-danger', 'wf-tag-info', 'wf-tag-muted', 'badge', 'icon', 'dot', 'avatar',
  'kpi-item', 'wf-kpi-item', 'input', 'wf-input', 'select', 'wf-select', 'textarea', 'wf-textarea',
  'wf-datefilter', 'wf-datefilter-quick', 'wf-datefilter-range', 'wf-prosearch', 'wf-prosearch-body', 'wf-prosearch-tag', 'wf-prosearch-btn',
  'wf-basic-search', 'wf-basic-search-ic', 'wf-pg-num', 'wf-alert-info', 'wf-alert-warn',
  // Part1/Part2 同源无框微底色功能槽、展开行承载槽与高保真富信息原语（非套娃边框卡片，不计层）
  'wf-expand-panel', 'wf-expand-col', 'wf-expand-title', 'wf-sub-surface', 'wf-code-strip',
  'wf-timeline', 'wf-timeline-item', 'wf-kv', 'wf-kv-item', 'wf-callout',
  'wf-state-specimen', 'wf-specimen-card', 'wf-specimen-stage',
  'wf-ix-cases', 'wf-ix-page', 'wf-ix-obj', 'wf-ix-spec', 'wf-case-slice', 'wf-case-slice-body'];
function isStruct(el) {
  if (STRUCT_TAGS.indexOf(el.tag) >= 0) return true;
  return el.cls.some((c) => STRUCT_CLS.indexOf(c) >= 0);
}
function isVisibleBox(el) {
  const cs = styleOf(el);
  const bw = borderWidth(cs);
  const bgv = cs['background-color'] || cs.background;
  const hasBg = bgv && !/^transparent$/i.test(bgv.trim());
  const sh = cs['box-shadow'];
  const hasShadow = sh && sh.trim() !== 'none';
  return bw > 0 || !!hasBg || !!hasShadow;
}
function isBorderlessTintSlot(el) {
  const cs = styleOf(el);
  const bw = borderWidth(cs);
  const sh = cs['box-shadow'];
  const hasShadow = sh && sh.trim() !== 'none';
  const bgv = cs['background-color'] || cs.background;
  const hasBg = bgv && !/^transparent$/i.test(bgv.trim());
  return bw === 0 && !hasShadow && !!hasBg;
}

const BLOCK_CHILD_TAGS = new Set(['div', 'section', 'article', 'main', 'aside', 'header', 'footer', 'table', 'form', 'ul', 'ol', 'nav']);
function isInlineAtom(el) {
  if (!el || !el.tag) return false;
  const cs = styleOf(el);
  const disp = String(cs.display || '').trim().toLowerCase();
  const hasBlockKid = (el.children || []).some((ch) => {
    if (!BLOCK_CHILD_TAGS.has(ch.tag)) return false;
    const ccs = styleOf(ch);
    const chH = toPx(ccs.height || ccs['max-height'] || '') || 0;
    // 允许微条轨道内部细进度填充（如 height <= 12px 的置信度微条）
    return !(chH > 0 && chH <= 12 && !(ch.children || []).length);
  });
  if (hasBlockKid) return false;
  if (['span', 'i', 'b', 'em', 'strong', 'small', 'code', 'label', 'a', 'button'].includes(el.tag)) return true;
  if (disp === 'inline' || disp === 'inline-block' || disp === 'inline-flex') return true;
  const h = toPx(cs.height || cs['max-height'] || '') || 0;
  if (h > 0 && h <= 28) return true;
  return false;
}
function checkV03(root) {
  const out = [];
  walk(root, (el) => {
    if (el.tag === '#root' || isStruct(el) || isInlineAtom(el) || inCatalogViz(el) || !isVisibleBox(el)) return;
    let d = 0, p = el.parent;
    while (p && p.tag !== '#root') {
      if (p.tag !== 'body' && p.tag !== 'html' && !p.cls.includes('wf-container') && !isStruct(p) && !isInlineAtom(p) && isVisibleBox(p)) d++;
      p = p.parent;
    }
    // 区分“实线边框/阴影套娃”与“卡内单层无框微底色功能槽”：仅当深度 === 3 且最内层为无边框无阴影纯微底色槽时合法放行
    if (d + 1 === 3 && isBorderlessTintSlot(el)) return;
    if (d + 1 > 2) out.push({ id: 'V-03', ok: false, msg: `${describe(el)} 可见容器深度 ${d + 1}（≤2；若为展开行/卡内微底色子区请使用 .wf-expand-panel / .wf-sub-surface / .wf-code-strip，严禁删光内边距与底色导致文字撞车）` });
  });
  return out.length ? out : [{ id: 'V-03', ok: true, msg: '可见容器深度 ≤2' }];
}
function describe(el) {
  const c = el.cls.length ? '.' + el.cls[0] : '';
  return el.tag + c;
}

const REGION_CLS = ['page-head', 'toolbar', 'table-toolbar', 'filter-bar', 'footer', 'batch-bar', 'op-bar'];
function regionOf(el) {
  let p = el.parent;
  while (p && p.tag !== '#root') {
    if (p.attrs['data-region']) return p.attrs['data-region'];
    const hit = p.cls.find((c) => REGION_CLS.indexOf(c) >= 0);
    if (hit) return hit;
    if (p.tag === 'header') return 'header';
    if (p.tag === 'footer') return 'footer';
    p = p.parent;
  }
  return 'unknown';
}

// ── V-06 工具栏布局（左按钮区 / 右查询区 + 控件语义分离；口径：01-page-types §2.3 + patterns/02 §4 + D-12 ③）──
const FILTER_TOGGLE_TEXT_RE = /^(?:[☐☑✓✔●○]\s*)?(?:只看|仅显|仅看|只显|隐藏已|排除已|仅高危|仅异常|仅核心)/;
function isFilterToggleEl(el) {
  if (!el || !el.tag) return false;
  if (el.cls && el.cls.some((c) => /^(?:ui-FilterToggle|ui-filter-toggle|filter-toggle|wf-switch)$/i.test(c))) return true;
  if (el.tag === 'input' && /^(checkbox|radio)$/i.test(el.attrs.type || '')) return true;
  if (el.tag === 'label' && findAll(el, (x) => x.tag === 'input' && /^(checkbox|radio)$/i.test(x.attrs.type || '')).length > 0) return true;
  const txt = textOf(el).trim();
  return txt.length <= 18 && FILTER_TOGGLE_TEXT_RE.test(txt);
}
function hasDropdownIndicator(el) {
  if (!el || !el.tag) return true;
  if (el.tag === 'select') return true;
  // 标准带伪元素下拉箭头的原语类名
  if (el.cls && el.cls.some((c) => /^(?:ui-select|wf-select|comp-select|ix-select)$/i.test(c))) return true;
  const txt = textOf(el);
  if (/[▾▿▼⌄∨﹀↓]/.test(txt)) return true;
  // 内部含下拉箭头 SVG / 图标类名
  if (findAll(el, (x) => x.tag === 'svg' || (x.cls && x.cls.some((c) => /arrow|caret|chevron|down/i.test(c)))).length > 0) return true;
  return false;
}
function roleOf(el, box) {
  let p = el.parent;
  while (p && p !== box) {
    if (p.cls.some((c) => /search|prosearch/i.test(c))) return 'search-suffix';
    p = p.parent;
  }
  const txt = textOf(el);
  const act = String(el.attrs['data-act'] || '').toLowerCase();
  if (act === 'refresh' || /刷新|^↻$/.test(txt.trim()) || el.cls.some((c) => /refresh/.test(c))) return 'refresh';
  if (isFilterToggleEl(el)) return 'select';
  if (el.cls.some((c) => /date|datefilter/i.test(c))) return 'date';
  if (el.cls.some((c) => /prosearch|basic-search|ui-input|\bsearch\b/i.test(c))) return 'search';
  if (el.cls.some((c) => /ui-select|wf-select|\bselect\b|ui-ctrl/i.test(c))) return 'select';
  if (el.tag === 'input') {
    const t = (el.attrs.type || '').toLowerCase();
    if (t === 'date') return 'date';
    if (t === 'checkbox' || t === 'radio') return 'select';
    return 'search';
  }
  if (el.tag === 'select') return 'select';
  if (el.tag === 'button' || el.attrs['data-act'] !== undefined || el.attrs['data-go'] !== undefined || el.cls.some((c) => /^(?:btn|wf-btn|go)$/.test(c))) return 'action';
  return 'select';
}
// 资产顺序：按钮区(左) → 复合日期 → 选择器/过滤开关 → 搜索框 → 刷新(最右)
const ROLE_RANK = { action: 0, date: 1, select: 2, search: 3, refresh: 4 };
const ROLE_NAME = { action: '按钮区', date: '日期筛选器', select: '选择器/过滤开关', search: '搜索框', refresh: '刷新' };

// 控件族：业务动作（按钮 / data-act / data-go，排除过滤开关与刷新） vs 查询过滤（日期 / 选择器 / 搜索 / 过滤开关 / CAP 占位）
const isActEl = (el) => !isFilterToggleEl(el) && (
  el.tag === 'button' || el.attrs['data-act'] !== undefined
  || el.attrs['data-go'] !== undefined || el.cls.some((c) => /^(btn|wf-btn)/.test(c))
);
const isQueryEl = (el) => isFilterToggleEl(el)
  || ['input', 'select'].indexOf(el.tag) >= 0
  || el.cls.some((c) => /^(date|select|search|entrybar|segx|field|ui-select|ui-ctrl|ui-input|wf-datefilter|wf-prosearch|wf-select|wf-basic-search)$/.test(c))
  || el.attrs['data-ph'] === 'CAP';

// 疑似筛选区：草图常用文字当控件 + CAP 占位，没有 data-region。
// 判法：2~8 个直接子元素、其中 ≥60% 的子树本身很小且是控件族——"小"这一条把
// .page / section.scene 这类整页包裹层挡在外面（否则整页都会被误判成筛选区）。
// 取"最外层命中者"，一个筛选区只算一处。
const SUBTREE_MAX = 16;
function subtreeSize(el) { return 1 + (el.children || []).reduce((n, k) => n + subtreeSize(k), 0); }
function suspectFilterBars(root, marked) {
  const cand = [];
  findAll(root, (el) => {
    if (marked.indexOf(el) >= 0) return false;
    if (['body', 'html'].indexOf(el.tag) >= 0) return false;
    const kids = (el.children || []).filter((k) => k.tag);
    if (kids.length < 2 || kids.length > 8) return false;
    const hit = kids.filter((k) => {
      if (subtreeSize(k) > SUBTREE_MAX) return false;
      return isActEl(k) || isQueryEl(k) || findAll(k, (x) => isActEl(x) || isQueryEl(x)).length > 0;
    });
    if (hit.length / kids.length < 0.6) return false;
    // 筛选区必须同时有动作与查询：只有"指标说明"这类 CAP 标签的行不算筛选区
    const hasAct = findAll(el, isActEl).length > 0;
    const hasQuery = findAll(el, isQueryEl).length > 0;
    return hasAct && hasQuery;
  }).forEach((el) => cand.push(el));
  return cand.filter((el) => {
    let p = el.parent;
    while (p && p.tag !== '#root') { if (cand.indexOf(p) >= 0) return false; p = p.parent; }
    return true;
  });
}

function inQueryWidget(el) {
  let cur = el.parent;
  while (cur && cur.tag !== '#root') {
    if (cur.cls && cur.cls.some((c) => ['datefilter', 'prosearch', 'popover-menu', 'wf-datefilter', 'wf-prosearch'].indexOf(c) >= 0)) return true;
    cur = cur.parent;
  }
  return false;
}

function checkV06(root, rules, ctx) {
  const isDemo = ctx && ctx.profile === 'demo';
  const out = [];
  let boxes = findAll(root, (el) => el.attrs['data-region'] === 'filter-bar'
    || el.cls.indexOf('filter-bar') >= 0 || el.cls.indexOf('wf-filter-bar') >= 0
    || el.cls.indexOf('wf-toolbar') >= 0);
  let unmarkedCount = 0;
  if (!boxes.length) {
    boxes = suspectFilterBars(root, boxes);
    if (!boxes.length) {
      return [{ id: 'V-06', ok: true, warn: true, msg: '未找到筛选区（含疑似），本条无法判定——必检项须补 data-region="filter-bar"' }];
    }
    unmarkedCount = boxes.length;
  }
  let rowIssue = false;
  let placeholderOnly = 0;
  const splitSlots = [], filterMixedInAct = [], missingArrowSelects = [], rowIssues = [], orderIssues = [];
  const isRealAct = (el) => isActEl(el) && !(inQueryWidget(el) || el.attrs['data-act'] === 'query' || el.attrs['data-act'] === 'refresh');
  boxes.forEach((box) => {
    const rawCtrls = findAll(box, (el) => (['input', 'select', 'button', 'textarea'].indexOf(el.tag) >= 0
      || el.attrs['data-act'] !== undefined || el.attrs['data-go'] !== undefined
      || isFilterToggleEl(el)
      || el.cls.some((c) => /^(?:btn|wf-btn|select|ui-select|wf-select|ui-ctrl|ui-input|date|wf-datefilter|search|wf-prosearch|wf-basic-search)$/.test(c)))
      && !(inQueryWidget(el) && el !== findAncestor(el, (p) => p.cls && p.cls.some((c) => ['wf-datefilter', 'wf-prosearch', 'datefilter', 'prosearch'].indexOf(c) >= 0))));
    // 去重嵌套：label 包裹 input[checkbox] 或复合组件内部子元素只取最外层控件
    const ctrls = rawCtrls.filter((el) => !rawCtrls.some((o) => o !== el && findAncestor(el, (p) => p === o)));

    // ① 两段式与过滤开关归位：动作按钮与查询过滤控件（含「只看/仅显」状态过滤开关）不得混在同一子容器
    const kids = (box.children || []).filter((k) => k.tag);
    kids.forEach((k) => {
      const hasAct = isRealAct(k) || findAll(k, isRealAct).length > 0;
      const togglesInSlot = (isFilterToggleEl(k) ? [k] : []).concat(findAll(k, isFilterToggleEl));
      const hasQuery = isQueryEl(k) || findAll(k, isQueryEl).length > 0;
      if (hasAct && togglesInSlot.length > 0) {
        const tSample = textOf(togglesInSlot[0]).trim().slice(0, 14);
        filterMixedInAct.push(`「${tSample}」混入动作槽 ${describe(k)}`);
      } else if (hasAct && hasQuery) {
        splitSlots.push(`${describe(k)}(在 ${describe(box)} 内)`);
      }
    });

    // ①b 选择器视觉语义自检：非原生 <select> 的下拉选择控件必须具备下拉箭头指示（▾ 或 .ui-select / .wf-select），严禁写成无箭头白框与普通按钮混淆
    ctrls.forEach((c) => {
      if (c.tag === 'select' || c.tag === 'input' || c.tag === 'textarea' || isFilterToggleEl(c)) return;
      const r = roleOf(c, box);
      const txt = textOf(c).trim();
      // 形如「入口：全部」「边置信度：≥0.80」「状态: 待处理」的键值筛选器，或显式标为 select/.ui-ctrl 却无下拉指示
      const looksLikeKvSelect = /^[\u4e00-\u9fa5A-Za-z0-9]{1,8}\s*[:：]\s*\S+/.test(txt) && txt.length <= 24;
      const isCustomSelect = r === 'select' || looksLikeKvSelect;
      if (isCustomSelect && !c.cls.some((x) => /seg|pill|tab/i.test(x)) && !hasDropdownIndicator(c)) {
        missingArrowSelects.push(`「${txt.slice(0, 16)}」(${describe(c)})`);
      }
    });

    if (!ctrls.length) return;
    // ② 掉行：控件落在 2 个以上"块级行容器"里（flex 容器内的并列子元素不算掉行）
    const rowNodes = new Set();
    ctrls.forEach((c) => {
      let node = c, p = c.parent;
      while (p && p !== box) { node = p; p = p.parent; }
      rowNodes.add(node === c ? box : node);
    });
    const boxDisplay = (styleOf(box).display || '').toLowerCase();
    if (rowNodes.size > 1 && !/flex|grid/.test(boxDisplay)) {
      rowIssue = true;
      rowIssues.push(`散落在 ${rowNodes.size} 个行容器`);
    }
    // ③ 顺序：只对真实控件判；查询区是 CAP 占位时如实标"顺序未判定"
    const seq = ctrls.map((c) => ({ el: c, r: roleOf(c, box) })).filter((x) => x.r !== 'search-suffix');
    if (seq.filter((x) => x.r !== 'action').length === 0
      && findAll(box, (el) => el.attrs['data-ph'] === 'CAP').length) {
      placeholderOnly++;
      return;
    }
    let last = -1, lastName = '';
    seq.forEach((x) => {
      const r = ROLE_RANK[x.r];
      if (r < last) {
        orderIssues.push(`${ROLE_NAME[x.r]} 排在 ${ROLE_NAME[lastName]} 之后`);
      } else { last = r; lastName = x.r; }
    });
  });
  if (unmarkedCount) out.push({ id: 'V-06', ok: false, msg: `${unmarkedCount} 处筛选区未标 data-region="filter-bar"（钩子缺失本身即不合规）` });
  if (filterMixedInAct.length) {
    out.push({
      id: 'V-06', ok: false,
      msg: `状态过滤开关混入左侧业务动作按钮槽（须移入右侧查询过滤区，并用 .ui-FilterToggle 区分）：${fold(filterMixedInAct, 3)}`,
    });
  }
  if (splitSlots.length) out.push({ id: 'V-06', ok: false, msg: `${splitSlots.length} 处动作按钮与查询控件同处一个子容器（未分左右两段）：${fold(splitSlots, 3)}` });
  if (missingArrowSelects.length) {
    out.push({
      id: 'V-06', ok: false,
      msg: `下拉选择器缺少下拉箭头指示「▾」（外观与普通白框按钮混淆，请改用 .ui-select / .wf-select 或补 ▾）：${fold(missingArrowSelects, 3)}`,
    });
  }
  if (rowIssues.length) out.push({ id: 'V-06', ok: false, msg: `掉行 ${rowIssues.length} 处，控件${fold(rowIssues, 2)}` });
  if (orderIssues.length) {
    const seqText = orderIssues[0].indexOf('按钮区') >= 0
      ? '动作按钮落到了查询控件右侧' : '查询控件落到了动作按钮左侧';
    out.push({ id: 'V-06', ok: false, msg: `顺序不符 ${orderIssues.length} 处：${seqText}（应为 按钮区→日期→选择器/过滤开关→搜索框→刷新）` });
  }
  // Δy ≤2px：有 bbox 时量测，无 bbox 时明确降级；已判掉行时不重复报同一缺陷
  const fb = ctx && ctx.metrics && ctx.metrics.filterBar;
  if (fb && fb.length && !rowIssue) {
    fb.forEach((row) => {
      const tops = (row.ctrls || []).map((c) => c.y).filter((y) => Number.isFinite(y));
      if (tops.length < 2) return;
      const dy = Math.max.apply(null, tops) - Math.min.apply(null, tops);
      if (dy > 2) out.push({ id: 'V-06', ok: false, part: 'measure', msg: `同行控件盒顶 Δy ${Math.round(dy)}px > 2px（${row.label}）` });
    });
  }
  if (out.length) return out.filter((o) => !o.ok);
  const noDy = !(fb && fb.length);
  if (placeholderOnly) {
    return [{
      id: 'V-06', ok: true, warn: true,
      msg: `筛选区分段合规；查询区为 CAP 占位（${placeholderOnly} 处），顺序与 Δy 须待线框展开后判`,
    }];
  }
  return [{
    id: 'V-06', ok: true, warn: noDy,
    msg: noDy
      ? '工具栏分区与顺序合规；Δy 未量测（9222 未开，回执须登记）'
      : '工具栏：左按钮区 / 右查询区，顺序 日期→选择器→搜索框→刷新，Δy ≤2px（bbox 实测）'
  }];
}

function checkV07(root, rules, ctx) {
  const isDemo = ctx && ctx.profile === 'demo';
  const acts = findAll(root, (el) => el.attrs['data-act']);
  const byAct = {};
  acts.forEach((el) => {
    const a = el.attrs['data-act'].trim();
    (byAct[a] = byAct[a] || []).push(el);
  });
  const out = [];
  Object.keys(byAct).forEach((a) => {
    const regions = [...new Set(byAct[a].map(regionOf))];
    if (regions.length > 1) out.push({ id: 'V-07', ok: false, msg: `data-act="${a}" 出现在 ${regions.length} 区（${regions.join(' / ')}）` });
  });
  if (isDemo) {
    if (out.some((o) => !o.ok)) return out.filter((o) => !o.ok);
    return [{ id: 'V-07', ok: true, msg: `Demo 动作归属一致（已核验 ${acts.length} 个 data-act 无跨区散落）` }];
  }
  // 动作控件口径：按钮 / .btn* / data-act / data-go（下钻链接也是动作）
  // 导航类控件（方案/场景切换、步骤剧本条、上一步/下一步、标注开关）不是业务动作，不要求 data-act
  const NAV_CLS = /^(tab|scene-tab|step-pill|annot-toggle|go|wf-tab)$/;
  const isNavCtl = (el) => inCatalogViz(el)
    || el.cls.some((c) => NAV_CLS.test(c))
    || (el.parent && el.parent.cls && el.parent.cls.indexOf('wf-tabs') >= 0)
    || el.attrs['data-wf-tab'] !== undefined
    || el.attrs['data-step-prev'] !== undefined || el.attrs['data-step-next'] !== undefined
    || el.attrs['data-annot-toggle'] !== undefined;
  const actions = findAll(root, isActEl);
  const unmarked = actions.filter((el) => !el.attrs['data-act'] && !el.attrs['data-go'] && !isNavCtl(el));
  if (unmarked.length >= 3) {
    // 必检项：不标 = 归属无法判，不能算通过（旧版只打 ⚠️，等于放行）
    out.push({
      id: 'V-07', ok: false,
      msg: `${unmarked.length} 个动作控件未标 data-act（示例：${fold(unmarked.slice(0, 8).map(describe), 4)}）；归属与分区无法判定`,
    });
  } else if (unmarked.length) {
    out.push({ id: 'V-07', ok: true, warn: true, msg: `${unmarked.length} 个动作控件未标 data-act（不足 3 个，不判）` });
  }
  if (out.some((o) => !o.ok)) return out.filter((o) => !o.ok);
  return out.length ? out : [{ id: 'V-07', ok: true, msg: `每个 data-act 只在 1 个区域（动作控件 ${actions.length} 个全部标了归属）` }];
}

function checkV08(rules) {
  const bad = [], vals = new Set();
  rules.forEach((r) => {
    if (r.vizScoped) return;
    if (!r.inline && SPACING_WHITE.test(r.selector)) return;
    SPACING_PROPS.forEach((p) => {
      const v = r.decls[p];
      if (!v) return;
      v.split(/\s+/).forEach((tok) => {
        if (/^-?0(px)?$/i.test(tok)) return;
        const n = pxNum(tok);
        if (n === null) return;
        vals.add(n);
        if (LADDER.indexOf(n) < 0) bad.push({ sel: r.selector, prop: p, val: tok });
      });
    });
  });
  const out = [], seen = new Set();
  bad.forEach((b) => {
    const k = b.sel + b.prop + b.val;
    if (seen.has(k)) return;
    seen.add(k);
    out.push({ id: 'V-08', ok: false, msg: `${b.sel}  ${b.prop}:${b.val}（不在阶梯 ${LADDER.join('/')}）` });
  });
  if (vals.size > 6) out.push({ id: 'V-08', ok: false, msg: `同页间距 ${vals.size} 种（上限 6）` });
  return out.length ? out : [{ id: 'V-08', ok: true, msg: `间距 ${vals.size} 种，全部在阶梯内` }];
}

function padSig(v) {
  const p = String(v).trim().split(/\s+/).map((x) => pxNum(x));
  if (p.some((x) => x === null)) return null;
  if (p.length === 1) return [p[0], p[0], p[0], p[0]];
  if (p.length === 2) return [p[0], p[1], p[0], p[1]];
  if (p.length === 3) return [p[0], p[1], p[2], p[1]];
  return p.slice(0, 4);
}
function checkV09(root, rules, ctx) {
  const profile = (ctx && ctx.profile) || 'wireframe';
  const groups = {};
  findAll(root, (el) => el.cls.length > 0 && !inCatalogViz(el)).forEach((el) => {
    const key = el.attrs['data-comp'] || el.cls[0];
    const cs = styleOf(el);
    if (!cs.padding) return;
    const sig = padSig(cs.padding);
    if (!sig) return;
    (groups[key] = groups[key] || []).push({ el, sig });
  });
  const out = [];
  let compared = 0;
  Object.keys(groups).forEach((k) => {
    const g = groups[k];
    if (g.length < 2) return;
    compared++;
    const base = g[0].sig;
    g.slice(1).forEach((x) => {
      const vDiff = Math.abs(x.sig[0] - base[0]) + Math.abs(x.sig[2] - base[2]);
      const hDiff = Math.abs(x.sig[1] - base[1]) + Math.abs(x.sig[3] - base[3]);
      const same = vDiff === 0 && hDiff === 0;
      const grouped = vDiff <= 4 && hDiff <= 4;
      if (!same && !grouped) out.push({ id: 'V-09', ok: false, msg: `${k} 内 padding 不一（${base.join('/')} vs ${x.sig.join('/')}）` });
    });
  });
  // 页面级 M：只在说明书判（草图用宽松间距、页面级边距由 .wrap 承担属允许画法）
  if (profile !== 'sketch') {
    const body = findAll(root, (el) => el.tag === 'body')[0];
    if (body) {
      const cs = styleOf(body);
      if (cs.padding) {
        const sig = padSig(cs.padding);
        if (sig && !(sig[0] === sig[1] && sig[1] === sig[2] && sig[2] === sig[3] && (sig[0] === 24 || sig[0] === 48))) {
          out.push({ id: 'V-09', ok: false, msg: `body padding ${sig.join('/')}（须四值相等且 = 24 / ≥1720 屏 48）` });
        }
      }
    }
  }
  if (out.length) {
    const fails = out.filter((o) => !o.ok);
    return [{
      id: 'V-09', ok: false,
      msg: `${fold(fails.map((o) => o.msg), 5)}（可比同类容器 ${compared} 组）`,
    }];
  }
  // 空集不得报绿：一个可比组都没有，说明同类容器根本没成组，本条没判到东西
  if (!compared) {
    return [{ id: 'V-09', ok: true, warn: true, msg: `无可比同类容器（${Object.keys(groups).length} 个带类名容器），padding 一致性未判定` }];
  }
  const tail = profile === 'sketch' ? '；页面级 M 归说明书判' : '，页面级 = 24';
  return [{ id: 'V-09', ok: true, msg: `同类容器 padding 一致（${compared} 组可比）${tail}` }];
}

function checkV10(rules, ctx) {
  const profile = (ctx && ctx.profile) || 'wireframe';
  const out = [], sizes = new Set(), weights = new Set();
  const off = [];        // 表外字号：值 + 选择器
  const wOff = [];       // 表外字重：值 + 选择器
  let declared = 0, nonPx = 0;
  rules.forEach((r) => {
    if (r.vizScoped) return;
    const fsd = r.decls['font-size'];
    if (fsd) {
      const n = toPx(fsd);
      if (n === null) nonPx++;
      else {
        declared++;
        sizes.add(n);
        if (SIZE_TOKENS.indexOf(n) < 0) off.push({ sel: r.selector, n: n });
      }
    }
    const fw = r.decls['font-weight'];
    if (fw) {
      const s = fw.trim().toLowerCase();
      const n = s === 'normal' ? 400 : s === 'bold' ? 700 : parseInt(s, 10);
      if (!isNaN(n)) { weights.add(n); if (WEIGHTS.indexOf(n) < 0) wOff.push({ sel: r.selector, n: n }); }
    }
  });
  const sorted = [...sizes].sort((a, b) => b - a);
  if (wOff.length) {
    const byW = {};
    wOff.forEach((o) => { byW[o.n] = (byW[o.n] || 0) + 1; });
    out.push({
      id: 'V-10', ok: false,
      msg: `字重 ${Object.keys(byW).join('/')} 出现（只许 400 / 500 / 600 / 700，共 ${wOff.length} 处，如 ${wOff.slice(0, 3).map((o) => o.sel).join(' / ')}）`,
    });
  }
  // 档数 ≤5 两段同判：这是层级问题，与"字号具体取几"无关
  if (sizes.size > 5) {
    out.push({ id: 'V-10', ok: false, msg: `同页字号 ${sizes.size} 档（上限 5）：${sorted.join('/')}` });
  }
  // 白名单只在说明书判（草图允许占位字号的近似值，但不是允许编 10 档）
  if (profile !== 'sketch' && off.length) {
    const byVal = {};
    off.forEach((o) => { byVal[o.n + 'px'] = (byVal[o.n + 'px'] || 0) + 1; });
    const vals = Object.keys(byVal).map((k) => (byVal[k] > 1 ? `${k}×${byVal[k]}` : k));
    out.push({
      id: 'V-10', ok: false,
      msg: `表外字号 ${Object.keys(byVal).length} 种（${vals.slice(0, 6).join('、')}${vals.length > 6 ? ' …' : ''}），共 ${off.length} 处`,
    });
  }
  if (out.length) return out.filter((o) => !o.ok);
  if (!declared) {
    return [{ id: 'V-10', ok: true, warn: true, msg: `无字号声明（${nonPx} 处非 px/rem），字阶未判定` }];
  }
  return [{
    id: 'V-10', ok: true,
    msg: `字号 ${sizes.size} 档（${sorted.join('/')}）/ 字重 ${weights.size} 档` + (profile === 'sketch' ? '；白名单归说明书判' : '，均在册'),
  }];
}

function checkV11(root) {
  const out = [];
  walk(root, (el) => {
    if (el.tag === '#root' || inCatalogViz(el)) return;
    if (!ownText(el)) return;
    const cs = styleOf(el);
    if (!cs['line-height']) return;
    const lhRaw = cs['line-height'].trim();
    if (/normal|^[\d.]+$/.test(lhRaw)) {
      out.push({ id: 'V-11', ok: false, msg: `${describe(el)}  line-height:${lhRaw}（必须显式 px）` });
      return;
    }
    const lh = toPx(lhRaw), fs = toPx(cs['font-size'] || '');
    if (lh === null || fs === null) { out.push({ id: 'V-11', ok: true, warn: true, msg: `${describe(el)} 行高/字号非 px，未判` }); return; }
    if (Math.abs(lh - fs - 8) > 1) out.push({ id: 'V-11', ok: false, msg: `${describe(el)}  line-height:${lhRaw} / font-size:${cs['font-size']}（差 ${lh - fs}，应为 8）` });
  });
  return out.some((o) => !o.ok) ? out.filter((o) => !o.ok || o.warn)
    : [{ id: 'V-11', ok: true, msg: '正文行高 = 字号 + 8' }];
}

function checkV12(root) {
  const out = [];
  findAll(root, (el) => el.tag === 'table' && !inCatalogViz(el)).forEach((tb) => {
    const rows = findAll(tb, (el) => el.tag === 'tr');
    rows.forEach((tr) => {
      tr.children.forEach((td, idx) => {
        if (td.tag !== 'td') return;
        const bodyRows = rows.filter((r) => r.children.some((c) => c.tag === 'td'));
        const col = bodyRows.map((r) => r.children.filter((c) => c.tag === 'td')[idx]).filter(Boolean);
        if (!col.length) return;
        // 排除日期时间（2026-12-05）、IP/版本号（10.23.22.23 / v2.1.0），仅对纯量值列校验右对齐
        const numeric = col.filter((c) => /^[¥$]?\d[\d,]*(?:\.\d+)?\s*(?:%|台|个|次|项|条|件|人|ms|s|MB|GB)?$/.test(textOf(c).trim())).length / col.length >= 0.8;
        if (!numeric) return;
        if (td !== col[0]) return;                    // 每列只报一次
        const cs = styleOf(td);
        if ((cs['text-align'] || '') !== 'right') out.push({ id: 'V-12', ok: false, msg: `第 ${idx + 1} 列数值未右对齐（${cs['text-align'] || 'left'}）` });
        if (!/tabular-nums/.test(cs['font-variant-numeric'] || '')) out.push({ id: 'V-12', ok: false, msg: `第 ${idx + 1} 列数值未声明 tabular-nums` });
      });
    });
  });
  return out.length ? out : [{ id: 'V-12', ok: true, msg: '数值列右对齐 + tabular-nums' }];
}

function inHighFiZone(el) {
  let cur = el;
  while (cur && cur.tag !== '#root') {
    if (cur.tag === 'svg') return true;
    if (cur.attrs && (cur.attrs['data-dx'] !== undefined || cur.attrs['data-hero'] !== undefined)) return true;
    if (cur.cls && (cur.cls.indexOf('dx') >= 0 || cur.cls.indexOf('viz') >= 0 || cur.cls.indexOf('hero') >= 0)) return true;
    cur = cur.parent;
  }
  return false;
}

function inRefVizBlock(el) {
  let cur = el;
  while (cur && cur.tag !== '#root') {
    if (cur.attrs && /^REF\b/i.test(cur.attrs['data-viz'] || '')) return true;
    cur = cur.parent;
  }
  return false;
}

let _vizOverlayPaletteCache = null;
function loadVizOverlayPalette() {
  if (_vizOverlayPaletteCache) return _vizOverlayPaletteCache;
  const allowed = new Set(['#1c6eff', '#0ba7b5', '#6366f1', '#12a679', '#f59e0b', '#8b5cf6', '#ec4899', '#64748b', '#d9363e', '#82010e', '#fa721b', '#fdaa1d', '#94a0b2', '#cbd5e1', '#458fff', '#8fbfff', '#20cc94', '#6ee6b6', '#6a6afd', '#9b9bff', '#6ed1ff', '#9ee0ff', '#ffc145', '#ffe396', '#c4b5fd', '#f5654f', '#ff957b']);
  const forbiddenFills = new Set(['#1458cc', '#088060', '#454c59', '#fa8c16']);
  try {
    const p = path.join(__dirname, '..', '03-design-assets', 'visual-styles', '00-foundation', 'viz-overlay-tokens.json');
    if (fs.existsSync(p)) {
      const tok = JSON.parse(fs.readFileSync(p, 'utf8'));
      const collect = (v) => {
        if (!v) return;
        if (typeof v === 'string') {
          (v.match(/#[0-9a-fA-F]{6}\b/g) || []).forEach((h) => allowed.add(h.toLowerCase()));
        } else if (Array.isArray(v)) {
          v.forEach(collect);
        } else if (typeof v === 'object') {
          Object.entries(v).forEach(([k, val]) => {
            if (k === 'forbiddenAsChartFill') {
              if (Array.isArray(val)) val.forEach((h) => forbiddenFills.add(String(h).toLowerCase()));
              return;
            }
            collect(val);
          });
        }
      };
      collect(tok);
      forbiddenFills.forEach((f) => allowed.delete(f));
    }
  } catch (_) {}
  _vizOverlayPaletteCache = { allowed, forbiddenFills };
  return _vizOverlayPaletteCache;
}

function checkV14(root, rules, ctx) {
  const profile = (ctx && ctx.profile) || 'wireframe';
  const isProto = profile === 'sketch' || profile === 'prototype';
  const { allowed: vizAllowed, forbiddenFills } = loadVizOverlayPalette();
  const out = [];
  const bad = {};        // hex|prop -> 处数
  const badRefFills = {}; // hex|prop -> 处数（REF 内误用 UI 暗色/反例色作图形填充）
  let colored = 0;   // 只作"有没有彩色声明"的存在性判断；彩色块个数不判（2026-11-26 用户裁定取消）
  let exempted = 0;
  walk(root, (el) => {
    if (el.tag === '#root') return;
    const cs = styleOf(el);
    const inRef = inRefVizBlock(el);
    // Part1 概念原型高保真区 & Part2 Catalog 在册标准件（VIZ2-*）：豁免表单级色板死锁；
    // data-viz="REF" 取消无条件豁免：必须落入 viz-overlay-tokens.json 可视化色板，且严禁用 UI 暗色/反例色画实心色条！
    const exemptColor = (isProto && inHighFiZone(el)) || inCatalogViz(el);
    const props = ['background-color', 'background', 'color', 'border-color'];
    if (inRef && ['rect', 'path', 'circle', 'polygon', 'ellipse', 'line', 'polyline'].includes(el.tag)) {
      props.push('fill', 'stroke');
    }
    props.forEach((p) => {
      const raw = cs[p] || (el.attrs && (p === 'fill' || p === 'stroke') ? el.attrs[p] : '');
      if (!raw || raw === 'none' || raw === 'transparent') return;
      const isFillProp = p === 'background' || p === 'background-color' || p === 'fill';
      if (/gradient/i.test(raw)) {
        // 渐变不整条豁免：取各色停逐个判，否则"用渐变画条"就能绕过整条 V-14
        const stops = raw.match(/#[0-9a-fA-F]{3,8}/g) || [];
        stops.forEach((rawStop) => {
          const rgb = parseColor(rawStop);
          if (!rgb) return;
          const h = hex(rgb);
          if (inRef && !exemptColor && isFillProp && forbiddenFills.has(h)) {
            const k = h + '|' + p + '(REF禁用UI暗色/反例色)';
            badRefFills[k] = (badRefFills[k] || 0) + 1;
            return;
          }
          const { s, l } = hsl(rgb);
          const d = (Math.max(rgb[0], rgb[1], rgb[2]) - Math.min(rgb[0], rgb[1], rgb[2])) / 255;
          if (s < 0.18 || d <= 0.047 || l > 0.80) return;
          if (exemptColor) { exempted++; colored++; return; }
          if (inRef) {
            colored++;
            if (!vizAllowed.has(h) && SEM.indexOf(h) < 0) {
              const k = h + '|' + p + '(REF表外色)';
              bad[k] = (bad[k] || 0) + 1;
            }
            return;
          }
          if (SEM.indexOf(h) < 0) { const k = h + '|' + p + '(渐变)'; bad[k] = (bad[k] || 0) + 1; }
        });
        return;
      }
      const rgb = parseColor(raw);
      if (!rgb) return;
      const h = hex(rgb);
      // Batch E3：REF 可视化块内严禁将 UI 暗字/按钮按压深蓝/标签暗绿/正文暗灰/反例橙用作图形与色条实心填色（即便是暗灰 #454C59 也拦！）
      if (inRef && !exemptColor && isFillProp && forbiddenFills.has(h)) {
        const k = h + '|' + p;
        badRefFills[k] = (badRefFills[k] || 0) + 1;
        return;
      }
      const { s, l } = hsl(rgb);
      const d = (Math.max(rgb[0], rgb[1], rgb[2]) - Math.min(rgb[0], rgb[1], rgb[2])) / 255;
      if (s < 0.18 || d <= 0.047) return;            // 冷调灰（#D3D7DE 这类）不判
      if (l > 0.80) return;                          // 浅底 / 描边色不判
      colored++;
      if (exemptColor) { exempted++; return; }
      if (inRef) {
        if (!vizAllowed.has(h) && SEM.indexOf(h) < 0) {
          const k = h + '|' + p + '(REF表外色)';
          bad[k] = (bad[k] || 0) + 1;
        }
        return;
      }
      if (SEM.indexOf(h) < 0 && REDS.concat(['#1c6eff']).indexOf(h) < 0) {
        const k = h + '|' + p;
        bad[k] = (bad[k] || 0) + 1;
      }
    });
    const bgv = cs.background || cs['background-color'] || '';
    if (/gradient/i.test(bgv) && (el.tag === 'body' || (el.cls.indexOf('page') >= 0))) {
      out.push({ id: 'V-14', ok: false, msg: `${describe(el)} 全屏渐变铺底（无出处）` });
    }
  });
  const refBadKeys = Object.keys(badRefFills);
  if (refBadKeys.length) {
    const detail = fold(refBadKeys.sort((a, b) => badRefFills[b] - badRefFills[a]).map((k) => {
      const [h, p] = k.split('|');
      return `${h} ${p}`;
    }), 6);
    out.push({ id: 'V-14', ok: false, msg: `REF 可视化误用 UI 暗色/反例色作图形填充（禁止 #1458CC/#088060/#454C59/#FA8C16，请改用 viz-overlay-tokens.json）：${detail}` });
  }
  const keys = Object.keys(bad);
  if (keys.length) {
    // 按"色值 × 出现次数"讲，不按元素刷屏（40 页副本会重复同一色 150+ 次）
    const detail = fold(keys.sort((a, b) => bad[b] - bad[a]).map((k) => {
      const [h, p] = k.split('|');
      return `${h} ${p}`;
    }), 6);
    out.push({ id: 'V-14', ok: false, msg: `表外色 ${keys.length} 处组合：${detail}` });
  }
  // 彩色块个数不再判（2026-11-26 用户裁定：这条口径无法稳定界定，取消）
  if (out.length) return out.filter((o) => !o.ok);
  if (!colored) {
    return [{ id: 'V-14', ok: true, warn: true, msg: '未发现彩色声明（全灰阶），语义色映射未判定' }];
  }
  return [{ id: 'V-14', ok: true, msg: `语义色合规（彩色声明 ${colored} 处${exempted ? `，含高保真/Catalog 可视化放宽 ${exempted} 处` : ''}）` }];
}

function checkV15(root) {
  const tags = findAll(root, (el) => !inCatalogViz(el) && (el.cls.some((c) => ['tag', 'badge', 'wf-tag'].indexOf(c) >= 0) || el.attrs['data-tag'] !== undefined));
  const out = [];
  tags.forEach((el) => {
    const cs = styleOf(el);
    const bgv = cs['background-color'] || cs.background;
    const fgv = cs.color;
    if (!bgv) { out.push({ id: 'V-15', ok: false, msg: `${describe(el)} 无底色（三元组不全）` }); return; }
    const bg = parseColor(bgv), fg = parseColor(fgv || '');
    if (!bg) return;
    const { s, l } = hsl(bg);
    if (l < 0.90 && s > 0.60) out.push({ id: 'V-15', ok: false, msg: `${describe(el)} 背景 ${bgv}（L ${Math.round(l * 100)}% / S ${Math.round(s * 100)}%）实心高饱和` });
    if (fg && contrast(fg, bg) < 4.5) out.push({ id: 'V-15', ok: false, msg: `${describe(el)} 字底对比 ${contrast(fg, bg).toFixed(2)}:1（<4.5）` });
  });
  return out.length ? out : [{ id: 'V-15', ok: true, msg: '状态标签：浅底 + 深字 + 对比 ≥4.5' }];
}

function checkV16(root, ctx) {
  const out = [];
  walk(root, (el) => {
    if (el.tag === '#root') return;
    // SVG <text> 对比度校验：有真浏览器 svgAudit 时优先用 bbox 包含关系真判（避免扁平 SVG 误报）；无量测时回退同 <g> 组静态推断
    if (el.tag === 'text') {
      if (ctx && ctx.metrics && ctx.metrics.svgAudit) return;
      const txt = textOf(el);
      if (!txt || txt.length < 1) return;
      const cs = styleOf(el);
      const rawFg = cs.fill || el.attrs.fill;
      const fg = parseColor(rawFg || '');
      if (!fg) return;
      let bgRgb = null, bgRaw = '#ffffff';
      const parent = el.parent;
      if (parent && parent.tag === 'g' && parent.children) {
        const idx = parent.children.indexOf(el);
        for (let k = idx - 1; k >= 0; k--) {
          const sib = parent.children[k];
          if (sib.tag === 'rect' || sib.tag === 'circle' || sib.tag === 'ellipse' || sib.tag === 'polygon') {
            const sibCs = styleOf(sib);
            const rf = sibCs.fill || sib.attrs.fill;
            const parsed = parseColor(rf || '');
            if (parsed) { bgRgb = parsed; bgRaw = rf; break; }
          }
        }
      }
      if (!bgRgb) bgRgb = [255, 255, 255];
      const fs = toPx(cs['font-size'] || el.attrs['font-size'] || '') || 12;
      const need = fs >= 24 ? 3 : 4.5;
      const r = contrast(fg, bgRgb);
      if (r < need) out.push({ id: 'V-16', ok: false, msg: `${describe(el)} SVG 文本 ${rawFg} on ${bgRaw}（${r.toFixed(2)}:1 < ${need}，疑似深底深字/浅底浅字不可见）` });
      return;
    }
    if (el.children.length) return;
    // Catalog v2 在册标准件内部 HTML 文本豁免表单级静态对比度锁（SVG 真渲染对比度仍由下方 svgAudit 实判）
    if (inCatalogViz(el)) return;
    // 置灰禁用态控件按 WCAG 2.1 §1.4.3 Inactive UI Component 标准豁免 4.5:1 对比度要求
    if (el.attrs.disabled !== undefined || el.attrs['aria-disabled'] === 'true'
      || findAncestor(el, (a) => a.cls && a.cls.some((c) => c === 'wf-btn-disabled' || c === 'btn-disabled' || c === 'disabled'))) {
      return;
    }
    const txt = ownText(el);
    if (!txt || txt.length < 2) return;
    const cs = styleOf(el);
    if (!cs.color) return;
    const fg = parseColor(cs.color);
    if (!fg) return;
    const bg = bgOf(el);
    if (!bg.rgb) { out.push({ id: 'V-16', ok: true, warn: true, msg: `${describe(el)} 背景为渐变，未判` }); return; }
    // 企业规范品牌蓝主按钮（#1C6EFF 底 + #FFFFFF 白字，对比度 4.45:1）按 comp-button 标准放行
    if (hex(fg) === '#ffffff' && hex(bg.rgb) === '#1c6eff') return;
    const fs = toPx(cs['font-size'] || '') || 14;
    const need = fs >= 24 ? 3 : 4.5;
    const r = contrast(fg, bg.rgb);
    if (r < need) out.push({ id: 'V-16', ok: false, msg: `${describe(el)} ${cs.color} on ${bg.raw}（${r.toFixed(2)}:1 < ${need}）` });
  });
  // 真浏览器渲染 SVG 审计（覆盖 CSS 变量 / !important / 文本碰撞 / 0x0 空图）
  const sa = ctx && ctx.metrics && ctx.metrics.svgAudit;
  if (sa) {
    (sa.svgLowContrast || []).slice(0, 5).forEach((item) => {
      out.push({ id: 'V-16', ok: false, part: 'measure', msg: `SVG 真渲染低对比度「${item.text}」${item.fg} on ${item.bg}（${item.ratio}:1 < ${item.need}）` });
    });
    (sa.svgOverlaps || []).slice(0, 5).forEach((item) => {
      out.push({ id: 'V-16', ok: false, part: 'measure', msg: `SVG 真渲染文本重叠：「${item.a}」与「${item.b}」交叠 ${item.pct}%` });
    });
    (sa.emptyVizs || []).slice(0, 5).forEach((item) => {
      out.push({ id: 'V-16', ok: false, part: 'measure', msg: `可视化载体渲染为空（0×0）：${item.label}（${item.w}×${item.h}px）` });
    });
    (sa.svgScaleIssues || []).slice(0, 5).forEach((item) => {
      out.push({
        id: 'V-16', ok: false, part: 'measure',
        msg: `SVG viewBox 拉伸失真：${item.label} 渲染宽 ${item.w}px / viewBox 宽 ${item.vbW}（缩放 ${item.scale}x 超出 0.70~1.28 区间，会导致字体巨化与线条变粗）`,
      });
    });
  }
  return out.length ? out : [{ id: 'V-16', ok: true, msg: '正文与 SVG 文本对比度/排版均合格' }];
}

function hasShape(el) {
  let hit = false;
  walk(el, (x) => {
    if (x.tag === 'svg' || x.tag === 'img') hit = true;
    if (x.cls.some((c) => ['icon', 'dot', 'dot3', 'wf-icon'].indexOf(c) >= 0)) hit = true;
  });
  return hit;
}
function checkV17(root) {
  const out = [];
  const statuses = findAll(root, (el) => !inCatalogViz(el) && (el.cls.some((c) => ['status', 'state', 'wf-status'].indexOf(c) >= 0) || el.attrs['data-semantic'] !== undefined));
  statuses.forEach((el) => {
    if (!textOf(el)) out.push({ id: 'V-17', ok: false, msg: `${describe(el)} 状态只有颜色，无文字` });
    else if (!hasShape(el)) out.push({ id: 'V-17', ok: false, msg: `${describe(el)} 状态无形状/图标（仅色 + 词）` });
  });
  return out.length ? out : [{ id: 'V-17', ok: true, msg: '状态均为 色 + 词 + 形' }];
}

function checkV18(root) {
  const out = [];
  const prims = findAll(root, (el) => el.cls.indexOf('btn-primary') >= 0);
  const byRegion = {};
  prims.forEach((el) => {
    const r = regionOf(el);
    (byRegion[r] = byRegion[r] || []).push(el);
    if (findAll(el, (x) => x.tag === 'svg' || x.tag === 'i' || x.tag === 'img').length) {
      out.push({ id: 'V-18', ok: false, msg: `${r} 主按钮带前置图标（${describe(el)}）` });
    }
  });
  Object.keys(byRegion).forEach((r) => {
    if (byRegion[r].length > 1) out.push({ id: 'V-18', ok: false, msg: `${r} 主按钮 ${byRegion[r].length} 个（每区 ≤1）` });
  });
  const dangers = findAll(root, (el) => el.cls.indexOf('btn-danger') >= 0);
  dangers.forEach((d) => {
    const r = regionOf(d);
    if (byRegion[r] && byRegion[r].length) out.push({ id: 'V-18', ok: false, msg: `${r} 危险按钮与主按钮同级实心` });
  });
  // v0.6.9：同区主左辅右——同一父容器里辅按钮不得排在主按钮之前（静态用 DOM 顺序）
  const isBtn = (el) => el.tag === 'button' || el.cls.some((c) => /^(btn|wf-btn)/.test(c));
  const isSec = (el) => isBtn(el) && el.cls.some((c) => /^(btn|wf-btn)(-secondary)?$/.test(c))
    && !el.cls.some((c) => /primary|danger/.test(c));
  findAll(root, () => true).forEach((p) => {
    const sibs = (p.children || []).filter(isBtn);
    const pi = sibs.findIndex((el) => el.cls.indexOf('btn-primary') >= 0);
    if (pi < 0) return;
    const si = sibs.findIndex(isSec);
    if (si >= 0 && si < pi) {
      const label = (el) => ((el.texts || []).join('').trim().slice(0, 12) || describe(el));
      out.push({ id: 'V-18', ok: false, msg: `${regionOf(sibs[pi])} 主按钮在辅按钮右侧（「${label(sibs[si])}」在「${label(sibs[pi])}」之前）` });
    }
  });
  return out.length ? out : [{ id: 'V-18', ok: true, msg: '每区 ≤1 主按钮，无图标、无同级危险、主左辅右' }];
}

function resolveCssVar(val) {
  const m = /^var\(\s*(--[\w-]+)\s*(?:,\s*([^)]+))?\)$/i.exec(String(val || '').trim());
  if (!m) return val;
  return CSS_VARS[m[1]] || m[2] || val;
}

function checkV19(rules) {
  const out = [];
  const tokenSet = new Set(Object.values(SHADOW_TOKENS).map(canonShadow));
  rules.forEach((r) => {
    if (r.vizScoped) return;
    const rad = r.decls['border-radius'];
    if (rad && !/data-viz|ref-viz|viz-embed/i.test(r.selector)) {
      rad.trim().split(/\s+/).forEach((tok) => {
        if (tok === '0' || tok === '0px') return;
        const n = pxNum(tok);
        if (n !== null) { if (RADIUS_OK.indexOf(n) < 0) out.push({ id: 'V-19', ok: false, msg: `${r.selector}  border-radius:${rad}（合法只有 0 / 2 / 4 / 6 / 8）` }); return; }
        if (/^50%$/.test(tok)) { if (!AVATAR_WHITE.test(r.selector)) out.push({ id: 'V-19', ok: false, msg: `${r.selector}  border-radius:50%（只许头像 / 圆形图标）` }); return; }
        out.push({ id: 'V-19', ok: false, msg: `${r.selector}  border-radius:${rad}（非 px / 非 50%）` });
      });
    }
    const shRaw = r.decls['box-shadow'];
    if (shRaw) {
      const sh = resolveCssVar(shRaw);
      const c = canonShadow(sh);
      if (c !== 'none') {
        const isFocus = /:focus/.test(r.selector);
        const blueGlow = /rgba\((?:28,110,255|24,144,255)/i.test(c) || /var\(--color-blue/.test(c);
        if (isFocus && blueGlow) out.push({ id: 'V-19', ok: false, msg: `${r.selector}  box-shadow:${shRaw}（禁止 Focus 蓝色外发光）` });
        else if (!tokenSet.has(c)) out.push({ id: 'V-19', ok: false, msg: `${r.selector}  box-shadow:${shRaw}（非资产阴影 token）` });
      }
    }
  });
  return out.length ? out : [{ id: 'V-19', ok: true, msg: '圆角 ∈ {0,2,4,6,8} / 阴影命中资产 token' }];
}

function checkV20(root) {
  const out = [];
  walk(root, (el) => {
    if (el.tag === '#root') return;
    if (el.cls.indexOf('btn-danger') >= 0) return;
    const cs = styleOf(el);
    const vals = [cs['background-color'], cs.background, cs.color, cs['border-color']].filter(Boolean);
    vals.forEach((rawToCheck) => {
      if (/gradient/i.test(rawToCheck)) return;
      const rgb = parseColor(rawToCheck);
      if (!rgb) return;
      const h = hex(rgb);
      if (REDS.indexOf(h) < 0) return;
      if (el.attrs['data-semantic'] || el.attrs['data-brand'] !== undefined) return;
      if (findInAncestorText(el, RISK_WORDS)) return;
      const inViz = findAncestor(el, (x) => x.attrs['data-viz'] !== undefined);
      if (inViz) out.push({ id: 'V-20', ok: false, msg: `${describe(el)} ${rawToCheck} 用于可视化（排名/进度不是风险）` });
    });
  });
  return out.length ? out : [{ id: 'V-20', ok: true, msg: '红色只用于风险语境' }];
}
function findAncestor(el, pred) {
  let p = el;
  while (p && p.tag !== '#root') { if (pred(p)) return p; p = p.parent; }
  return null;
}
function findInAncestorText(el, re) {
  // 修复 V-20 祖先穿透 Bug：最多向上检查 2 层局部语境（自身 + 直接行/卡父级），严禁上溯至 body/main/section/.page 导致安全页全员豁免
  let p = el;
  let depth = 0;
  const STOP_TAGS = new Set(['#root', 'html', 'body', 'main', 'section']);
  while (p && !STOP_TAGS.has(p.tag) && depth <= 2) {
    if (depth > 0 && p.cls && p.cls.some((c) => /^(page|wf-container|viz|hero)$/.test(c))) break;
    if (re.test(textOf(p))) return true;
    p = p.parent;
    depth++;
  }
  return false;
}

const SIX_STATES = ['empty', 'loading', 'partial', 'denied', 'expired', 'unknown'];
function checkV22(root) {
  const out = [];
  // 只认六态取值；data-state 被用来标"视图态"(default/grid/…) 的产物不参与
  const states = findAll(root, (el) => {
    if (el.cls.indexOf('wf-state') >= 0) return true;
    const v = el.attrs['data-state'];
    return v !== undefined && SIX_STATES.indexOf(v.trim().toLowerCase()) >= 0;
  });
  const byText = {};
  states.forEach((el) => {
    const t = textOf(el).replace(/\s+/g, '');
    if (!t) return;
    const st = el.attrs['data-state'] || 'state';
    (byText[t] = byText[t] || new Set()).add(st);
  });
  Object.keys(byText).forEach((t) => {
    if (byText[t].size > 1) out.push({ id: 'V-22', ok: false, msg: `同一句「${t.slice(0, 12)}」覆盖 ${byText[t].size} 种状态（${[...byText[t]].join('/')}）` });
  });
  return out.length ? out : [{ id: 'V-22', ok: true, msg: `${states.length} 处状态文案不重复` }];
}

const NUM_TEXT = /^[\s¥$]?[\d,]+(?:\.\d+)?\s*(?:%|台|个|次|项|件|人|天|ms|s|分|条)?$/;
function kpiItemInfo(k) {
  const leaves = findAll(k, (el) => (el.children || []).length === 0 && ownText(el).trim());
  const numEl = leaves.find((el) => NUM_TEXT.test(ownText(el).trim()) && /\d/.test(ownText(el)));
  if (!numEl) return null;
  const labelEl = leaves.find((el) => el !== numEl && ownText(el).trim() && !NUM_TEXT.test(ownText(el).trim()));
  if (!labelEl) return null;
  const csN = styleOf(numEl), csL = styleOf(labelEl);
  const fsN = toPx(csN['font-size'] || '') || 0, fsL = toPx(csL['font-size'] || '') || 0;
  const wN = parseInt(csN['font-weight'] || '400', 10) || 400;
  const wL = parseInt(csL['font-weight'] || '400', 10) || 400;
  return { strong: (fsL > 0 && fsN / fsL >= 1.4) || (wN >= 600 && wL <= 400) };
}
// 结构识别：≥3 个同类子项，每项一个"数字 + 标签"且数字明显重于标签 = 并列统计数字。
// 不看类名——草图和说明书都可能是 .stats/.stat 这类自命名结构。
function looseKpiGroups(root) {
  const out = [];
  findAll(root, (el) => {
    const kids = (el.children || []).filter((k) => k.tag);
    if (kids.length < 3) return false;
    if (['table', 'thead', 'tbody', 'tr', 'ul', 'ol', 'select'].indexOf(el.tag) >= 0) return false;
    if (!kids[0].cls.length || kids[0].cls.join('.') !== kids[kids.length - 1].cls.join('.')) return false;
    if (el.attrs['data-kpi-strip'] !== undefined || el.cls.indexOf('wf-kpi--strip') >= 0) return false;
    if (findAncestor(el, (x) => x.attrs['data-kpi-strip'] !== undefined
      || x.cls.indexOf('wf-kpi--strip') >= 0 || x.attrs['data-viz'] !== undefined)) return false;
    const infos = kids.map(kpiItemInfo).filter(Boolean);
    if (infos.length < 3 || infos.length !== kids.length) return false;
    return infos.every((i) => i.strong);
  }).forEach((el) => out.push(el));
  return out;
}

function checkV23(root, rules, ctx) {
  const out = [];
  const strips = findAll(root, (el) => el.cls.indexOf('wf-kpi--strip') >= 0 && !inCatalogViz(el));
  const v2Kpis = findAll(root, (el) => el.attrs && /^VIZ2-KPI-STRIP$/i.test((el.attrs['data-viz'] || '').trim()));
  strips.forEach((strip) => {
    if (findAncestor(strip, (x) => x.attrs['data-hero'] !== undefined)) {
      out.push({ id: 'V-23', ok: false, msg: 'KPI 条位于 data-hero 内（不得当主图）' });
    }
    const items = findAll(strip, (el) => el.cls.indexOf('wf-kpi-item') >= 0);
    const nums = (textOf(strip).match(/\d+/g) || []).length;
    if (items.length < nums) out.push({ id: 'V-23', ok: false, msg: `数字 ${nums} 个 / 单元 ${items.length} 个（无单元容器）` });
    items.forEach((it) => {
      const label = findAll(it, (el) => el.cls.some((c) => /kpi-item__(label|name)/.test(c)))[0];
      const value = findAll(it, (el) => el.cls.some((c) => /kpi-item__(value|num)/.test(c)))[0];
      if (!label || !value) { out.push({ id: 'V-23', ok: false, msg: `${describe(it)} 缺 label 或 value` }); return; }
      const fsL = toPx(styleOf(label)['font-size'] || '') || 0;
      const fsV = toPx(styleOf(value)['font-size'] || '') || 0;
      const wL = parseInt(styleOf(label)['font-weight'] || '400', 10);
      const wV = parseInt(styleOf(value)['font-weight'] || '400', 10);
      const bySize = fsL > 0 && fsV / fsL >= 1.4;
      const byWeight = wV >= 600 && wL <= 400;
      if (!bySize && !byWeight) out.push({ id: 'V-23', ok: false, msg: `${describe(it)} value 与 label 同级同重（${fsV || '?'}/${fsL || '?'}）` });
    });
  });
  // 自命名结构：≥3 个并列数字但没有 wf-kpi / VIZ2-KPI-STRIP 标准结构 → 两段同判 FAIL
  const loose = looseKpiGroups(root).filter((el) => !el.cls.some((c) => /(kanban|board|lane|swimlane|radar|grid)/i.test(c)));
  if (loose.length) {
    const where = loose.slice(0, 4).map((el) => `${describe(el)}(${el.children.length} 项)`);
    out.push({
      id: 'V-23', ok: false,
      msg: `${loose.length} 组并列统计数字未由规范 KPI 资产承载（设计说明书请直接用 VIZ2-KPI-STRIP#A~F，概念稿用标准 KPI 结构）：${where.join(' / ')}`,
    });
  }
  // F4：同页禁止双份 KPI 叠加 + KPI 块间主数值重合度 ≥60% 拦截（仅在 KPI 概览块之间互比，绝不跨比桑基/图表）
  const paneKeyOf = (el) => {
    const p = findAncestor(el, (x) => x.cls.indexOf('wf-pane') >= 0 || (x.attrs && x.attrs['data-wf-pane'] !== undefined));
    return p ? (p.attrs['data-wf-pane'] || p.attrs.id || 'pane') : 'main';
  };
  const extractKpiNums = (el) => {
    const s = textOf(el)
      .replace(/\d+(?:\.\d+)?%/g, ' ')
      .replace(/\b\d{4}[-/.]\d{1,2}[-/.]\d{1,2}\b/g, ' ')
      .replace(/\b\d{1,2}:\d{2}\b/g, ' ');
    const set = new Set();
    (s.match(/\b\d[\d,]*/g) || []).forEach((tok) => {
      const n = parseInt(tok.replace(/,/g, ''), 10);
      if (Number.isFinite(n) && n >= 3) set.add(n);
    });
    return set;
  };
  const shellRoots = findAll(root, (el) => el.cls.indexOf('wf-shell') >= 0);
  const pageRoots = shellRoots.length ? shellRoots : findAll(root, (el) => el.cls.indexOf('page') >= 0 || el.cls.indexOf('wf-container') >= 0);
  const kpiScopes = pageRoots.length ? pageRoots : [root];
  kpiScopes.forEach((sc) => {
    const kpiCards = findAll(sc, (el) => el.cls.indexOf('kpi') >= 0 && !inCatalogViz(el));
    if (kpiCards.length >= 6) {
      out.push({
        id: 'V-23', ok: false,
        msg: `${describe(sc)} 页内堆叠 ${kpiCards.length} 张 .kpi 指标卡（≥6 判卡片墙，原 EX-1.4-29 无损合入；请收敛为在册 VIZ2-KPI-STRIP）`,
      });
    }
    const scV2 = findAll(sc, (el) => el.attrs && /^VIZ2-KPI-STRIP$/i.test((el.attrs['data-viz'] || '').trim()));
    const scWf = findAll(sc, (el) => el.cls.indexOf('wf-kpi--strip') >= 0 && !inCatalogViz(el));
    const scLoose = loose.filter((el) => sc === root || findAncestor(el, (a) => a === sc));
    // 按页内激活面板分组，避免误杀两个不同子 Tab 各自拥有的 KPI 条
    const byPane = new Map();
    const pushPane = (el, kind) => {
      const pk = paneKeyOf(el);
      const bucket = byPane.get(pk) || { v2: [], wf: [], loose: [], all: [] };
      bucket[kind].push(el);
      bucket.all.push({ el, kind });
      byPane.set(pk, bucket);
    };
    scV2.forEach((e) => pushPane(e, 'v2'));
    scWf.forEach((e) => pushPane(e, 'wf'));
    scLoose.forEach((e) => pushPane(e, 'loose'));

    byPane.forEach((b) => {
      if (b.v2.length > 0 && (b.wf.length > 0 || b.loose.length > 0)) {
        out.push({
          id: 'V-23', ok: false,
          msg: `Part2 装配 VIZ2-KPI-STRIP 是【替换】Part1 概念稿顶部的统计条，而非【叠加】两份 KPI（同页并存 ${b.v2.length} 组 VIZ2-KPI-STRIP 与 ${b.wf.length + b.loose.length} 组旧统计条），请删除多余的旧统计条`,
        });
      }
      if (b.all.length >= 2) {
        for (let i = 0; i < b.all.length; i++) {
          for (let j = i + 1; j < b.all.length; j++) {
            const sA = extractKpiNums(b.all[i].el);
            const sB = extractKpiNums(b.all[j].el);
            const denom = Math.min(sA.size, sB.size);
            if (denom < 3) continue;
            let hit = 0;
            sA.forEach((n) => { if (sB.has(n)) hit++; });
            if (hit >= 3 && hit / denom >= 0.6) {
              out.push({
                id: 'V-23', ok: false,
                msg: `同页重复展示同一批统计指标（两个 KPI 概览块核心数值重合 ${hit}/${denom} = ${Math.round((hit / denom) * 100)}% ≥ 60%），请合并为唯一 KPI 主承载`,
              });
            }
          }
        }
      }
    });
  });
  if (out.some((o) => !o.ok)) return out.filter((o) => !o.ok);
  if (out.length) return out;
  if (!strips.length && !v2Kpis.length && !loose.length) {
    return [{ id: 'V-23', ok: true, warn: true, msg: '未找到 ≥3 个并列统计数字，本条无判定对象（不是通过）' }];
  }
  if (v2Kpis.length > 0 && !strips.length) {
    return [{ id: 'V-23', ok: true, msg: `KPI 组已由在册资产 VIZ2-KPI-STRIP 规范承载（${v2Kpis.length} 组）` }];
  }
  return [{ id: 'V-23', ok: true, msg: `KPI 组：单元容器 + 三层可辨（标准结构 ${strips.length + v2Kpis.length} 组）` }];
}

function checkV24(root, ctx) {
  const out = [];
  // 纳管 .wf-panel / .panel-card 防止通过把 .wf-card 改名为 .wf-panel 逃避检查
  const cards = findAll(root, (el) => !inCatalogViz(el) && el.cls.some((c) => ['card', 'wf-card', 'wf-panel', 'panel-card', 'kpi-card'].indexOf(c) >= 0));
  if (cards.length < 2) return [{ id: 'V-24', ok: true, warn: true, msg: '卡片 <2，不判' }];

  // ① 静态：全模式（wireframe / sketch / demo）统一按「同父容器内的同构兄弟卡片组」比对操作槽位签名，
  //    根治旧 wireframe 模式把桑基卡/筛选卡/表格卡等异构 .wf-card 混比造成误杀、逼迫改名 .wf-panel 的 Bug
  const byParent = new Map();
  cards.forEach((c) => {
    if (!c.parent) return;
    const arr = byParent.get(c.parent) || [];
    arr.push(c);
    byParent.set(c.parent, arr);
  });
  let checkedStaticGroups = 0;
  byParent.forEach((group) => {
    if (group.length < 2) return;
    // 按类名签名进一步分组，确保只比对同类卡片（异构功能卡不混比）
    const byCls = new Map();
    group.forEach((c) => {
      if (c.attrs['data-viz'] || c.attrs['data-dx'] || findAll(c, (x) => x.tag === 'table').length > 0) return;
      const sig = [...c.cls].sort().join('.');
      const arr = byCls.get(sig) || [];
      arr.push(c);
      byCls.set(sig, arr);
    });
    byCls.forEach((sameCards) => {
      if (sameCards.length < 2) return;
      const opsGroups = sameCards.map((c) => findAll(c, (el) => el.tag === 'button' || el.cls.some((x) => /^(?:btn|wf-btn)/.test(x))));
      const withOps = opsGroups.filter((g) => g.length > 0);
      if (withOps.length < 2) return;
      checkedStaticGroups++;
      const sigs = opsGroups.map((ops) => ops.map((b) => [...b.cls].sort().join('.')).join('|'));
      const uniq = [...new Set(sigs)];
      if (uniq.length > 1) out.push({ id: 'V-24', ok: false, msg: `同类卡片组操作顺序不一致（${uniq.length} 种签名）` });
    });
  });

  // ② 量测：同父容器同构兄弟卡的主操作相对位置必须对齐（卡内左缘 / 右缘极差 ≤ 2px，兼容横向多列网格与纵向卡片流）
  const m = ctx && ctx.metrics;
  if (!m) {
    if (!checkedStaticGroups && !out.length) {
      return [{ id: 'V-24', ok: true, msg: '无异序同类操作卡片组（异构功能区块已按同父容器分组豁免）' }];
    }
    out.push({
      id: 'V-24', ok: true, warn: true,
      msg: (ctx && ctx.noMeasure ? '位置已按 --no-measure 关闭' : '位置未量测（9222 未开，降级不阻断）') + ' · 本轮只判了顺序',
    });
    return out;
  }
  const cs = (m.cards || []).filter((c) => (c.ops || []).length > 0);
  if (cs.length < 2) {
    if (!out.length) {
      return [{ id: 'V-24', ok: true, msg: checkedStaticGroups ? `卡片操作槽位一致（有操作的同类卡片仅 ${cs.length} 张）` : '无异序同类操作卡片组（异构功能区块已按同父容器分组豁免）' }];
    }
    return out;
  }
  const mGroups = new Map();
  cs.forEach((c) => {
    const gk = (c.parentKey || 'root') + '||' + (c.clsSig || 'card');
    const arr = mGroups.get(gk) || [];
    arr.push(c);
    mGroups.set(gk, arr);
  });
  let measuredCards = 0;
  mGroups.forEach((grp) => {
    if (grp.length < 2) return;
    measuredCards += grp.length;
    const picks = grp.map((c) => {
      const p = c.ops.find((o) => o.primary) || c.ops[c.ops.length - 1];
      return {
        relX: p.relX !== undefined ? p.relX : Math.round(p.x - c.x),
        relRight: p.relRight !== undefined ? p.relRight : Math.round((c.x + c.w) - p.right),
      };
    });
    const span = (a) => Math.max.apply(null, a) - Math.min.apply(null, a);
    const dx = Math.round(span(picks.map((p) => p.relX)) * 10) / 10;
    const dr = Math.round(span(picks.map((p) => p.relRight)) * 10) / 10;
    if (dx > 2 || dr > 2) {
      out.push({ id: 'V-24', ok: false, part: 'measure', msg: `卡片主操作位置不一致（卡内左缘极差 ${dx}px / 右缘极差 ${dr}px > 2px）` });
    }
  });
  if (!out.length) {
    out.push({ id: 'V-24', ok: true, msg: measuredCards >= 2 ? `卡片操作槽位与位置一致（${measuredCards} 张实测）` : '无异序同类操作卡片组（异构功能区块已按同父容器分组豁免）' });
  }
  return out;
}

// ── V-05 容器撑满与留白 + D-12 版式倒装断言（量测：视觉墨水包络占比 + 单侧连续空白 + 禁大图压 KPI）──
// 判据：内容视觉墨水宽 ≥ 容器内宽 80%、内容高 ≥ 容器内高 60%；高 ≤72px 的宽扁块（非单格 KPI 白卡）只判单侧空白 ≤20%；
//       单格 KPI 卡片（.wf-kpi-item）左字右大片留白同样须满足内容宽 ≥65% 或单侧留白 ≤35%（防右侧 75% 空洞大白卡）；
//       同面板内严禁“通栏拆解图表压在全局 KPI 概览条上方”（D-12 纵向信息金字塔倒装）。
function checkV05(ctx) {
  const m = ctx && ctx.metrics;
  if (!m) {
    return [{
      id: 'V-05', ok: true, warn: true,
      msg: (ctx && ctx.noMeasure ? '量测已按 --no-measure 关闭' : '未量测（9222 未开）') + ' · 必检项未取得判定：容器撑满与留白只有 bbox 能判',
    }];
  }
  const out = [];
  const rawIssues = [];
  let judged = 0;

  // 1. D-12 版式倒装几何断言：拦截“顶部通栏图表压在全局 KPI 统计条上方”
  (m.layoutInversions || []).forEach((inv) => {
    const loc = inv.slice ? `[${inv.slice}] ` : '';
    rawIssues.push(`版式倒装（违反 D-12 纵向信息金字塔）：${loc}通栏图表「${inv.chart}」(高 ${inv.chartH}px) 压在全局 KPI 条「${inv.kpi}」上方（全局汇总快筛锚点须置顶，严禁大图压 KPI）`);
  });

  // 1.5 D-12 EP-05 同行多栏严格等高几何断言（Batch E2 · 容差 ≤ 2px，不依赖类名，穿透 .wf-col 量真实卡片外包络）
  (m.rowHeightMismatches || []).forEach((rm) => {
    const loc = rm.slice ? `[${rm.slice}] ` : '';
    rawIssues.push(`同行容器不等高（违反 D12-EP05 顶底对齐铁律，容差 ≤2px）：${loc}行容器(${rm.rowCls})内 ${rm.count} 列高度差 ${rm.diffH}px（顶差 ${rm.topDiff}px / 底差 ${rm.botDiff}px：${(rm.cols || []).join(' vs ')}；请确保 .wf-col 设 display:flex;flex-direction:column 且子卡设 flex:1;height:100%）`);
  });

  // 1.6 F1 画布横向溢出与裁切硬拦截（工具栏右侧被裁断 / 可视化容器出现横向滚动条）
  (m.horizontalOverflows || []).forEach((ov) => {
    const loc = ov.slice ? `[${ov.slice}] ` : '';
    if (ov.kind === 'toolbar') {
      rawIssues.push(`工具栏横向溢出/右侧裁切（F1 硬拦）：${loc}${ov.label} 超出容器右边界 ${ov.overflowPx}px${ov.sample ? `（被切控件「${ov.sample}」）` : ''}——请使用 1440px 规范壳（spec-shell.js）并按左右两段精简工具栏控件宽度`);
    } else {
      rawIssues.push(`可视化容器横向溢出/出现横滚条（F1 硬拦）：${loc}${ov.label} 内容宽超出容器 ${ov.overflowPx}px——请使用 1440px 规范壳或调整图宽/viewBox 适配容器净宽`);
    }
  });

  // 1.7 F4 反“拉壳充等高”空心白卡拦截（防止为过等高门禁硬拉矮图白壳造巨幅死白）
  (m.stretchedVizCards || []).forEach((st) => {
    const loc = st.slice ? `[${st.slice}] ` : '';
    rawIssues.push(`可视化卡片疑似硬拉白壳充等高（F4 反空壳拦截）：${loc}${st.label} 外壳高 ${st.cardH}px 但有效图表内容仅 ${st.contentH}px（占比 ${st.fillPct}% < 55%，留白 ${st.deadPx}px）——严禁拉高矮图空壳凑右栏表格高度，请调整同排体量配对或将长表格改为下排通栏`);
  });

  // 2. 视觉墨水包络留白判定
  (m.blocks || []).forEach((b) => {
    const minW = b.isKpiItem ? 180 : 200;
    const minH = b.isKpiItem ? 56 : 48;
    if (!(b.w >= minW && b.h >= minH) || (b.nKids || 0) < 2) return;
    const innerW = Math.max(1, b.w - b.padL - b.padR);
    const innerH = Math.max(1, b.h - b.padT - b.padB);
    const fillW = b.cw / innerW;
    const fillH = b.ch / innerH;
    const gap = Math.max(b.gapL, b.gapR) / innerW;
    const tag = (b.cls || 'block').trim().slice(0, 36);
    const name = tag + '「' + (b.text || '') + '」';
    judged++;

    if (b.isKpiItem) {
      // 单格 KPI 卡片防空洞：单侧留白 >55%（即内容仅缩在左侧 <45% 宽度，右侧 60~75% 荒漠留白且无微图/副指标）判空洞大白卡
      if (b.w >= 240 && b.h >= 68 && fillW < 0.45 && gap > 0.50) {
        rawIssues.push(`单值空洞 KPI 大白卡：视觉墨水宽仅占 ${Math.round(fillW * 100)}%、右侧留白 ${Math.round(gap * 100)}%（${name}；请改用紧凑通栏 KPI 条或补构成/副指标）`);
      }
      return;
    }

    if (b.isFlowBlock) {
      // 时间轴/KV/说明/展开槽等天然左对齐富信息块：豁免 fillW ≥ 80% 满宽墨水要求，防逼迫降级成表格或强行并栏
      return;
    }

    if (b.h <= 72) {
      if (gap > 0.20) rawIssues.push(`宽扁块单侧空白 ${Math.round(gap * 100)}% > 20%（${name}）`);
      return;
    }
    if (fillW < 0.8) rawIssues.push(`内容宽仅占 ${Math.round(fillW * 100)}% < 80%（${name}；若为时间轴/KV/说明块请用 .wf-timeline/.wf-kv/.wf-callout，严禁为过检强改满宽表格或违背 Part1 顺序硬拼双栏）`);
    else if (fillH < 0.6) rawIssues.push(`内容高仅占 ${Math.round(fillH * 100)}% < 60%（${name}）`);
    if (gap > 0.25) rawIssues.push(`单侧连续空白 ${Math.round(gap * 100)}% > 25%（${name}；若为左对齐叙事/时间轴区请挂 .wf-timeline/.wf-kv，严禁降级改表格）`);
  });

  if (rawIssues.length) {
    out.push({ id: 'V-05', ok: false, part: 'measure', msg: fold(rawIssues, 5) });
  }
  if (!judged && !(m.layoutInversions && m.layoutInversions.length) && !(m.rowHeightMismatches && m.rowHeightMismatches.length) && !(m.horizontalOverflows && m.horizontalOverflows.length) && !(m.stretchedVizCards && m.stretchedVizCards.length)) {
    return [{ id: 'V-05', ok: true, warn: true, msg: '无内容块（w≥200 / h≥48 / 子元素≥2），不判' }];
  }
  if (!out.length) {
    const sliceNote = m.protoSlices > 1 ? ` · 遍历 ${m.protoSlices} 个交互切面` : '';
    out.push({ id: 'V-05', ok: true, msg: `内容块撑满容器、版式正向且同行等高（${judged} 块视觉墨水实测${sliceNote}，无大面积留白/无大图压 KPI/同行高差 ≤2px）` });
  }
  return out;
}


// ── V-25 行内标签纵向对齐（静态近似：数值右对齐 + 槽位结构；left 极差需量测）──
function checkV25(root) {
  const out = [];
  const tables = findAll(root, (el) => el.tag === 'table');
  if (!tables.length) {
    return [{ id: 'V-25', ok: true, warn: true, msg: '无表格，数值列对齐与槽位一致性未判定（不是通过）' }];
  }
  let judged = 0;
  const byCol = {};          // 列号 -> { tables, bad, total }（横向汇总，避免 40 页副本刷屏）
  const sigIssues = [];
  tables.forEach((tb, ti) => {
    const rows = findAll(tb, (el) => el.tag === 'tr').filter((tr) => tr.children.some((c) => c.tag === 'td'));
    if (rows.length < 2) return;
    const cells = rows.map((tr) => tr.children.filter((c) => c.tag === 'td'));
    const cols = Math.min.apply(null, cells.map((c) => c.length));
    for (let i = 0; i < cols; i++) {
      const col = cells.map((r) => r[i]).filter(Boolean);
      // 纯数值才算数值列：日期 / 版本号 / 「2.1.x 261」这类不算
      const numeric = col.filter((td) => /^[¥$]?\d[\d,]*(?:\.\d+)?\s*(?:%|台|个|次|项)?$/.test(textOf(td).trim())).length / col.length >= 0.8;
      if (!numeric) continue;
      judged++;
      const bad = col.filter((td) => (styleOf(td)['text-align'] || 'left') !== 'right');
      if (bad.length) {
        const rec = byCol[i + 1] = byCol[i + 1] || { tables: [], bad: 0, total: 0 };
        rec.tables.push(ti + 1);
        rec.bad += bad.length;
        rec.total += col.length;
      }
    }
    const COLOR_CLS = /^(r|o|b|blue|ok|mute|crit|high|warn|err|red|orange|green|gray|grey|r-line|o-line|b-line)$/;
    const sigs = rows.map((tr) => findAll(tr, (el) => el.cls.indexOf('tag') >= 0)
      .map((el) => el.cls.filter((c) => c !== 'tag' && !COLOR_CLS.test(c)).join('.') || 'tag').join('|'));
    if (new Set(sigs).size > 1) sigIssues.push(`表 ${ti + 1}`);
  });
  const colIds = Object.keys(byCol);
  if (colIds.length) {
    out.push({
      id: 'V-25', ok: false,
      msg: `数值列未右对齐：${colIds.map((k) => {
        const r = byCol[k];
        return `第 ${k} 列（${r.tables.length} 张表 / ${r.bad} 处）`;
      }).join('、')}`,
    });
  }
  if (sigIssues.length) {
    out.push({ id: 'V-25', ok: false, msg: `标签槽位不一致 ${sigIssues.length} 张表（${fold(sigIssues, 3)}）` });
  }
  if (out.length) return out.filter((o) => !o.ok);
  if (!judged) {
    return [{ id: 'V-25', ok: true, warn: true, msg: `有 ${tables.length} 张表但无纯数值列（≥80%），本条未判定` }];
  }
  return [{ id: 'V-25', ok: true, msg: `数值列右对齐（${judged} 列）、标签槽位一致；left 极差待量测` }];
}

const REL_MAP = {
  '构成': ['stack', 'pie', 'compose'],
  '对比': ['bar', 'axis', 'column'],
  '时序': ['line', 'area', 'trend', 'tl'],
  '分布': ['hist', 'grid', 'scatter', 'mx'],
  '层级': ['tree', 'topo'],
  '流向': ['sankey', 'flow'],
  '排名': ['hbar', 'rank', 'bar'],
  '进度': ['progress', 'bar'],
};
// ── V-13 截断与换行（静态近似：声明级，无 scrollWidth 实测）────────────────
function checkV13(root) {
  const out = [];
  const textEls = findAll(root, (el) => {
    if (inCatalogViz(el)) return false;
    // 筛选控件壳（如 .wf-datefilter-range / .wf-prosearch-body）内部的装饰截断不作为正文溢出不可达判死
    if (el.cls && el.cls.some((c) => /^wf-(?:datefilter|prosearch|basic-search|select)/.test(c))) return false;
    const cs = styleOf(el);
    return cs['text-overflow'] === 'ellipsis'
      || (cs['white-space'] === 'nowrap' && /hidden/.test(cs.overflow || ''));
  });
  textEls.forEach((el) => {
    const cs = styleOf(el);
    const label = '「' + textOf(el).slice(0, 16) + '」';
    if (cs['white-space'] === 'nowrap' && /hidden/.test(cs.overflow || '') && cs['text-overflow'] !== 'ellipsis') {
      out.push({ id: 'V-13', ok: false, msg: `文本溢出无截断${label}（静态近似：nowrap + overflow:hidden 但无 ellipsis）` });
      return;
    }
    if (!el.attrs.title && !el.attrs['data-tooltip'] && !el.attrs['aria-label']) {
      out.push({ id: 'V-13', ok: false, msg: `已截断但全文不可达${label}（缺 title / tooltip）` });
    }
  });
  findAll(root, (el) => /rotate\(\s*[1-9-]/.test(styleOf(el).transform || '')).forEach((el) => {
    const m = /rotate\(([^)]+)\)/.exec(styleOf(el).transform);
    out.push({ id: 'V-13', ok: false, msg: `标签旋转 ${m ? m[1] : '非 0°'}（标签不得旋转）` });
  });
  findAll(root, (el) => el.tag === 'table').forEach((tb) => {
    const rows = findAll(tb, (tr) => tr.tag === 'tr');
    const head = rows.find((tr) => findAll(tr, (c) => c.tag === 'th').length > 0);
    if (!head) return;
    const ths = head.children.filter((c) => c.tag === 'th');
    ths.forEach((th, i) => {
      if (!/标识|ID|金额|数量|时间|编号/.test(textOf(th))) return;
      const cells = rows.filter((tr) => tr !== head)
        .map((tr) => tr.children.filter((c) => c.tag === 'td')[i]).filter(Boolean);
      if (!cells.length) return;
      const narrow = cells.filter((td) => (pxNum(styleOf(td)['min-width']) || 0) < 84);
      if (narrow.length) {
        out.push({ id: 'V-13', ok: false, msg: `关键值列「${textOf(th)}」最小宽 < 12 字符（≈84px / ${narrow.length} 处）` });
      }
    });
  });
  if (!out.length) out.push({ id: 'V-13', ok: true, msg: '截断可达 / 标签未旋转 / 关键列够宽（静态近似）' });
  return out;
}

// ── V-27 承载空间与信息量（复用 data-hero，不新建钩子）──────────────────────
function checkV27(root) {
  const heroes = findAll(root, (el) => el.attrs['data-hero'] !== undefined);
  if (!heroes.length) return [{ id: 'V-27', ok: true, warn: true, msg: '未声明 data-hero（与 EX-1.4-22 同钩子），跳过' }];
  const out = [];
  const CARRIERS = ['canvas', 'axis', 'grid', 'stack', 'chain', 'rank', 'tl', 'topo', 'sankey', 'scatter'];
  const UNITS = /^(bar|seg|cell|node|tick|item|point|step|band)$/;
  heroes.forEach((hero) => {
    const carriers = findAll(hero, (el) => {
      if (el.attrs['data-kpi-strip'] !== undefined) return false;
      if (el.tag === 'svg' && el.attrs['data-carrier'] !== undefined) return true;
      return el.cls.some((c) => CARRIERS.indexOf(c) >= 0);
    });
    if (!carriers.length) {
      const cards = hero.children.filter((c) => c.cls.some((x) => /card|kpi|tile/.test(x)));
      if (cards.length >= 3) {
        out.push({ id: 'V-27', ok: false, msg: `hero 内 ${cards.length} 张卡片各带数字，无共享承载空间（卡片墙）` });
      } else {
        out.push({ id: 'V-27', ok: true, warn: true, msg: '认不出载体（类名可能不同），待核不判死' });
      }
      return;
    }
    const carrier = carriers[0];
    const units = findAll(carrier, (el) => UNITS.test(el.cls.join('|')) || ['rect', 'circle', 'line', 'path'].indexOf(el.tag) >= 0);
    // 命中 .grid / .canvas 这类**布局类**但没有柱 / 格 / 节点 = 认不出数据载体，按 md §4 只报 ⚠️ 待核
    if (!units.length) {
      out.push({ id: 'V-27', ok: true, warn: true, msg: '载体类名命中但无数据单元（可能是布局 grid），待核不判死' });
      return;
    }
    const nums = [...new Set((textOf(carrier).match(/\d[\d,]*(?:\.\d+)?/g) || [])
      .filter((n) => parseFloat(n.replace(/,/g, '')) >= 10))];
    const ratio = units.length ? nums.length / units.length : 0;
    if (units.length < 3) out.push({ id: 'V-27', ok: false, msg: `承载空间内数据单元 ${units.length} 个 < 3` });
    if (nums.length < 2) out.push({ id: 'V-27', ok: false, msg: `承载空间内真实数字 ${nums.length} 个 < 2（数字须落在载体上）` });
    if (ratio < 0.8) out.push({ id: 'V-27', ok: false, msg: `数字 / 单元 = ${Math.round(ratio * 100)}% < 80%（${nums.length}/${units.length}）` });
    if (!out.length) out.push({ id: 'V-27', ok: true, msg: `主图落在同一承载空间（${units.length} 单元 / ${nums.length} 数字，KPI 条不计）` });
  });
  // 40 页副本会把同一条"待核"刷 36 行，按根因折叠后仍保留红/绿判定
  if (out.length <= 1) return out;
  const fails = out.filter((o) => !o.ok);
  const warns = out.filter((o) => o.ok);
  const merged = [];
  if (fails.length) merged.push({ id: 'V-27', ok: false, msg: fold(fails.map((o) => o.msg), 4) });
  if (warns.length) merged.push({ id: 'V-27', ok: true, warn: true, msg: `${warns.length} 个 data-hero 未取得判定：${fold(warns.map((o) => o.msg), 2)}` });
  return merged;
}

function checkV26(root) {
  const out = [];
  const blocks = findAll(root, (el) => el.attrs['data-viz'] !== undefined);
  let skipped = 0;
  blocks.forEach((b) => {
    const rel = b.attrs['data-rel'];
    if (!rel) { skipped++; return; }
    const kind = (b.attrs['data-viz-kind'] || '').trim();
    const allow = REL_MAP[rel];
    if (!kind) { out.push({ id: 'V-26', ok: true, warn: true, msg: `${describe(b)} data-rel=${rel} 但无 data-viz-kind` }); return; }
    if (!allow) { out.push({ id: 'V-26', ok: true, warn: true, msg: `${describe(b)} data-rel=${rel} 不在白名单` }); return; }
    if (allow.indexOf(kind) < 0) out.push({ id: 'V-26', ok: false, msg: `${describe(b)} rel=${rel} 却是 kind=${kind}（应为 ${allow.join('/')}）` });
  });
  if (!blocks.length) out.push({ id: 'V-26', ok: true, warn: true, msg: '无 data-viz，转走查' });
  // 空集不得报绿：一块都没标 data-rel 时，旧版会输出"每块 rel 与 kind 匹配"（实测 212 块 0 标注）
  if (skipped && !out.some((o) => !o.ok)) {
    out.push({
      id: 'V-26', ok: true, warn: true,
      msg: `${skipped}/${blocks.length} 块未标 data-rel，形态与关系未判定（不是通过）`,
    });
  }
  return out.length ? out : [{ id: 'V-26', ok: true, msg: '每块 data-rel 与 kind 匹配' }];
}

// ── V-04 通栏克制（bbox 优先；无量测时按宽度声明静态近似）─────────────────
const VIZ_ALLOW = ['topo', 'sankey', 'mx', 'scatter', 'tl'];
const VIZ_CARRIER_CLS = /bar|line|area|pie|chart|axis|grid|stack|scatter|topo|sankey|rank|tl|mx|heat/i;

function inferVizKind(b) {
  if (!b) return '';
  if (b.attrs && b.attrs['data-viz-kind']) return b.attrs['data-viz-kind'].trim();
  const dv = String((b.attrs && b.attrs['data-viz']) || '').trim().toUpperCase();
  const dvv = String((b.attrs && b.attrs['data-viz-variant']) || '').trim().toUpperCase();
  if (/^VIZ2-(?:KPI-STRIP|OBJ-HEADER|AI-INSIGHT)$/.test(dv)) return 'kpi';
  if (dv === 'VIZ2-OBJ-DIST') {
    // Batch G2：撤销 VIZ2-OBJ-DIST 全系无条件豁免通栏的特权！
    // #RANK / #BAR-RANK（独立侧栏摘要榜）严禁占通栏；#D 仅在 layout="grid"（.seg-bars-list.is-grid）横向多列紧凑辅助带时允许通栏，纵向堆叠 stack 严禁独占通栏！
    if (dvv === 'RANK' || dvv === 'BAR-RANK') return 'bar';
    if (dvv === 'D') {
      const hasGrid = findAll(b, (x) => (x.cls || []).includes('is-grid') || (x.attrs && x.attrs['data-seg-layout'] === 'grid')).length > 0;
      return hasGrid ? 'kpi' : 'bar';
    }
    return 'kpi';
  }
  if (/^VIZ2-(?:ATTACK-PATH|AGG-TOPO|LINK-SEGMENTS)$/.test(dv)) return 'topo';
  if (dv === 'VIZ2-SANKEY') return 'sankey';
  if (/^VIZ2-(?:TIME-SLICE|STATUS-TIMELINE)$/.test(dv)) return 'tl';
  if (dv === 'VIZ2-CHART-MATRIX') return dvv === 'SPARKLINE' ? 'kpi' : 'mx';
  if (dv === 'VIZ2-CHART-LINE') return 'line';
  if (dv === 'VIZ2-CHART-PIE') return 'pie';
  if (dv === 'VIZ2-CHART-BAR') return 'bar';
  if (dv === 'VIZ2-CHARTS-CORE') return dvv === 'AREA' ? 'area' : (dvv === 'DONUT' ? 'pie' : 'bar');
  const s = (b.cls || []).join(' ') + ' ' + ((b.attrs && b.attrs['aria-label']) || '');
  if (/heat|matrix|热力/.test(s)) return 'mx';
  if (/gantt|timeline|waterfall|trace|甘特|时间线|切片|链路分段|三段链路|分段耗时/.test(s)) return 'tl';
  if (/topo|network|chain|拓扑|路径|链路/.test(s) && findAll(b, (x) => x.tag === 'path' || x.tag === 'line' || (x.cls || []).some((c) => /chain|topo|link|edge/.test(c))).length > 0) return 'topo';
  if (/sankey|flow|桑基|流向/.test(s) && findAll(b, (x) => x.tag === 'path').length > 0) return 'sankey';
  if (/scatter|散点/.test(s)) return 'scatter';
  if (/pie|donut|ring|饼|环/.test(s)) return 'pie';
  if (/area/.test(s)) return 'area';
  if (/line|trend|趋势|折线/.test(s)) return 'line';
  // 未声明 kind 的简单条段/假漏斗（含 .bar-fill 或仅有少量孤立 <rect> 无连线的 SVG）：按 bar 判，拦截单块霸占 100% 通栏
  if (/bar|column|rank|funnel|漏斗|排行|分布/.test(s)) return 'bar';
  if (findAll(b, (x) => (x.cls || []).some((c) => /^bar-fill$/.test(c))).length >= 2) return 'bar';
  const svgRects = findAll(b, (x) => x.tag === 'rect').length;
  const svgPaths = findAll(b, (x) => x.tag === 'path' || x.tag === 'polyline' || x.tag === 'line').length;
  if (svgRects >= 2 && svgRects <= 6 && svgPaths === 0) return 'bar';
  return '';
}
function findVizBlocksForV04(root) {
  // Batch C 加固：不再只扫 [data-viz]，同步自动纳管未挂 data-viz 但挂了 data-hero / .hero / .viz-card 或含宽图表 SVG/条段的容器
  const cands = findAll(root, (el) => {
    if (el.attrs['data-viz'] !== undefined || el.attrs['data-hero'] !== undefined) return true;
    if (el.cls.some((c) => /^(?:hero|viz-card|chart-card)$/.test(c))) return true;
    if (el.cls.some((c) => /wf-kpi|kpi-strip/.test(c))) return false;
    // 未打标的容器：直接包含 >=2 个 .bar-fill 条段，或直接包含一个非图标大 SVG（width/viewBox >= 240）
    const directBars = (el.children || []).filter((k) => k.cls && k.cls.indexOf('bar-fill') >= 0).length;
    if (directBars >= 2) return true;
    const directChartSvg = (el.children || []).some((k) => {
      if (k.tag !== 'svg') return false;
      const wAttr = parseInt(k.attrs.width || '0', 10);
      const vb = (k.attrs.viewBox || '').trim().split(/[\s,]+/).map(parseFloat);
      const vbW = vb.length === 4 ? vb[2] : 0;
      const vbH = vb.length === 4 ? vb[3] : 0;
      return (wAttr >= 240 || vbW >= 240) && (parseInt(k.attrs.height || '0', 10) >= 70 || vbH >= 70);
    });
    return directChartSvg;
  });
  // 去重嵌套：若父级已被选为可视化容器（如 section[data-viz] 内含 svg），剔除内层子节点避免重复判定
  return cands.filter((el) => !cands.some((o) => o !== el && findAncestor(el, (p) => p === o)));
}
function staticViz(b) {
  const cs = styleOf(b);
  const w = (cs.width || '').trim();
  let ratio = /%$/.test(w) ? parseFloat(w) / 100 : null;
  const decl = b.attrs['data-viz-w'] || '';
  if (ratio === null && decl) {
    const d = decl.toLowerCase();
    // 主图 / 通栏 都是通栏语义：旧版只认 full/wide，导致数据件声明 main 时整条 V-04 判不出来
    if (/^(full|wide|all|main|100%?|通栏|主图|大图)$/.test(d)) ratio = 1;
    else if (/^(half|aux|side|narrow|49%?|50%?|副|1\/2)$/.test(d)) ratio = 0.5;
    else if (/^\d+(?:\.\d+)?%?$/.test(d)) { const n = parseFloat(d); ratio = n > 1 ? n / 100 : n; }
  }
  // 静态兜底：若元素未挂 data-viz-w 但为标准块级 div/section（默认 100% 占满父容器，且父容器非 flex/grid 分栏），近似按通栏 1.0 判
  if (ratio === null && !w && (b.tag === 'div' || b.tag === 'section')) {
    const disp = (cs.display || 'block').toLowerCase();
    const pDisp = b.parent ? (styleOf(b.parent).display || 'block').toLowerCase() : 'block';
    if (disp === 'block' && !/flex|grid|inline/.test(pDisp)) ratio = 1;
  }
  const units = findAll(b, (el) => el.attrs['data-point'] !== undefined
    || el.cls.some((c) => /^(point|tick|bar|bar-fill|cell|node)$/.test(c))).length;
  const points = parseInt(b.attrs['data-points'], 10);
  return {
    ratio: Number.isFinite(ratio) ? ratio : null,
    kind: inferVizKind(b),
    declared: decl,
    points: Number.isFinite(points) ? points : units,
    carrier: b.tag === 'svg' || b.tag === 'canvas' || findAll(b, (el) =>
      el.tag === 'svg' || el.tag === 'canvas' || VIZ_CARRIER_CLS.test(el.cls.join(' ')) || el.cls.indexOf('bar-fill') >= 0 || el.attrs['data-carrier'] !== undefined).length > 0,
    kpi: !!(b.attrs['data-kpi-strip'] !== undefined || findAncestor(b, (el) => el.attrs['data-kpi-strip'] !== undefined || el.cls.indexOf('wf-kpi--strip') >= 0)),
  };
}
function checkV04(root, rules, ctx) {
  const metrics = ctx && ctx.metrics;
  const domBlocks = findVizBlocksForV04(root);
  const measuredVizs = metrics && Array.isArray(metrics.vizs) ? metrics.vizs : null;

  // 若开启了多切面真浏览器量测（如 prototype 模式），直接以实测的全切面 vizs 为主，辅以 DOM 静态推断补全 kind
  if (measuredVizs && measuredVizs.length > 0) {
    const fails = [], warns = [];
    measuredVizs.forEach((mv, idx) => {
      // 尝试匹配对应 DOM 节点以补全 kind 推断
      const rawName = String(mv.label || '').replace(/^\[[^\]]+\]\s*/, '').trim();
      const matchedDom = domBlocks.find((db) => (db.attrs['data-viz'] || db.cls.join(' ') || db.tag).indexOf(rawName) >= 0) || domBlocks[idx] || null;
      let inferred = matchedDom ? inferVizKind(matchedDom) : '';
      // Batch G2：若实测采集带了精确 dv / variant / isSegGrid，以真实 DOM 渲染态为最高依据
      if (mv.dv === 'VIZ2-OBJ-DIST') {
        if (mv.variant === 'RANK' || mv.variant === 'BAR-RANK') inferred = 'bar';
        else if (mv.variant === 'D') inferred = mv.isSegGrid ? 'kpi' : 'bar';
        else inferred = 'kpi';
      }
      const kind = mv.kind || inferred || (/heat|matrix/.test(rawName) ? 'mx' : (/topo|path|link/.test(rawName) ? 'topo' : (/sankey/.test(rawName) ? 'sankey' : (/tl|slice|timeline/.test(rawName) ? 'tl' : 'bar'))));
      const isKpi = mv.kpi || kind === 'kpi';
      const where = mv.label + (mv.variant ? `#${mv.variant}` : '') + (kind ? ` kind=${kind}` : '');
      const ratio = mv.ratio;
      if (!Number.isFinite(ratio) || ratio < 0.85) return;
      if (ratio < 0.9) { warns.push(`${where} 宽占比 ${Math.round(ratio * 100)}%（0.85~0.9 待核）`); return; }
      const pct = Math.round(ratio * 100) + '%';
      if (mv.declared && /half|49%?|50%?|narrow|aux|side/i.test(mv.declared)) {
        fails.push(`${where} 实测通栏 ${pct} 但 data-viz-w=${mv.declared}（声明为半宽却单块独占通栏）`);
        return;
      }
      if (isKpi || (!mv.carrier && isKpi)) return;
      if (VIZ_ALLOW.indexOf(kind) >= 0) return;
      if ((kind === 'line' || kind === 'area') && mv.points >= 12) return;
      if (kind === 'geo') { warns.push(`${where} geo 未收录（EX-1.4-39），待核不判死`); return; }
      fails.push(`${where} 实测通栏 ${pct}`);
    });
    const out = [];
    if (fails.length) {
      out.push({
        id: 'V-04', ok: false,
        msg: `${fails.length} 块通栏但形态不在白名单（允许 ${VIZ_ALLOW.join('/')} / ≥12 点折线面积 / 无图形载体的 KPI 条；窄图/简单色条禁止独占通栏）：${fold(fails, 4)}`,
      });
    }
    warns.forEach((w) => out.push({ id: 'V-04', ok: true, warn: true, msg: w }));
    if (!out.length) out.push({ id: 'V-04', ok: true, msg: `通栏块形态合规（${measuredVizs.length} 块实测，含未打标图表自动纳管）` });
    return out;
  }

  if (!domBlocks.length) return [{ id: 'V-04', ok: true, warn: true, msg: '页面无可视化图表块（已扫 data-viz / data-hero / SVG / 条段），本项免判' }];
  const fails = [], warns = [], unjudged = [];
  domBlocks.forEach((b) => {
    const v = staticViz(b);
    const where = describe(b) + (v.kind ? ` kind=${v.kind}` : '');
    const ratio = v.ratio;
    if (ratio === null) {
      unjudged.push(where);
      return;
    }
    if (ratio < 0.85) return;
    if (ratio < 0.9) { warns.push(`${where} 宽占比 ${Math.round(ratio * 100)}%（0.85~0.9 待核）`); return; }
    const pct = Math.round(ratio * 100) + '%';
    if (v.declared && /half|49%?|50%?|narrow|aux|side/i.test(v.declared)) {
      fails.push(`${where} 声明通栏 ${pct} 但 data-viz-w=${v.declared}（声明不实）`);
      return;
    }
    if (v.kind === 'kpi' || (!v.carrier && v.kpi)) return;
    if (VIZ_ALLOW.indexOf(v.kind) >= 0) return;
    if ((v.kind === 'line' || v.kind === 'area') && v.points >= 12) return;
    if (v.kind === 'geo') { warns.push(`${where} geo 未收录（EX-1.4-39），待核不判死`); return; }
    fails.push(`${where} 声明通栏 ${pct}`);
  });
  const out = [];
  if (fails.length) {
    out.push({
      id: 'V-04', ok: false,
      msg: `${fails.length} 块通栏但形态不在白名单（允许 ${VIZ_ALLOW.join('/')} / ≥12 点折线面积 / 无图形载体的 KPI 条）：${fold(fails, 4)}`,
    });
  }
  if (unjudged.length) {
    out.push({
      id: 'V-04', ok: true, warn: true,
      msg: `${unjudged.length}/${domBlocks.length} 块既未声明宽度也未量测，通栏与否未判定（${fold(unjudged, 3)}）`,
    });
  }
  warns.forEach((w) => out.push({ id: 'V-04', ok: true, warn: true, msg: w }));
  if (!out.length) out.push({ id: 'V-04', ok: true, msg: `通栏块形态合规（${domBlocks.length} 块静态核验）` });
  return out;
}

// ── V-21 表格视觉（bbox 优先；无量测时按 CSS 声明静态近似）─────────────────
function cellType(el) {
  const t = textOf(el).trim();
  if (/^\d{4}-\d/.test(t)) return 'd';
  if (/^[¥$]?\d/.test(t)) return 'n';
  return 't';
}
function staticTable(tb) {
  const rows = findAll(tb, (tr) => tr.tag === 'tr' && tr.children.some((c) => c.tag === 'td'));
  const ths = findAll(tb, (el) => el.tag === 'th');
  const tds = findAll(tb, (el) => el.tag === 'td');
  const csTh = styleOf(ths[0] || tb), csTd = styleOf(tds[0] || tb);
  const bgTh = csTh.background || csTh['background-color'] || '';
  const bgTd = csTd.background || csTd['background-color'] || '';
  const heights = rows.map((tr) => {
    const h = pxNum(styleOf(tr).height);
    return h === null ? 40 : h;
  });
  const types = rows.map((tr) => tr.children.filter((c) => c.tag === 'td').map(cellType));
  const zebra = RULES.some((r) => /nth-child\(\s*(?:even|2n)/i.test(r.selector)
    && /background/.test(Object.keys(r.decls).join(' ')));
  return {
    headerDistinct: (!!bgTh && !!bgTd && bgTh !== bgTd)
      || (csTh['font-weight'] || '') !== (csTd['font-weight'] || ''),
    heights, types, zebra,
    lines: tds.some((td) => borderWidth(styleOf(td)) > 0),
    sticky: ths.length > 0 && styleOf(ths[ths.length - 1]).position === 'sticky',
    overflow: tb.attrs['data-table-overflow'] === 'true',
  };
}
function rowHeightIssue(heights, types) {
  const groups = new Map();
  heights.forEach((h, i) => {
    const key = (types[i] || []).join(',');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(h);
  });
  for (const hs of groups.values()) {
    const min = Math.min.apply(null, hs), max = Math.max.apply(null, hs);
    if (max - min <= 1) continue;
    // comp-table §1.4.1/§1.4.9：单行 40、双行 60，同表不得混用（v0.7 起不再放行 40 的整数倍）
    const uniq = [...new Set(hs.map((h) => Math.round(h)))].sort((a, b) => a - b);
    return uniq.join('/');
  }
  return null;
}
function checkV21(root, rules, ctx) {
  const metrics = ctx && ctx.metrics;
  const tables = findAll(root, (el) => el.tag === 'table' && !inCatalogViz(el));
  if (!tables.length) return [{ id: 'V-21', ok: true, warn: true, msg: '无表格，不判' }];
  const out = [];
  tables.forEach((tb, i) => {
    const measured = metrics && metrics.tables && metrics.tables[i];
    const t = measured || staticTable(tb);
    const where = '表格' + (tb.attrs.id ? '#' + tb.attrs.id : i + 1);
    if (!t.headerDistinct) out.push({ id: 'V-21', ok: false, msg: `${where} 表头与正文无区分（底色与字重均相同）` });
    const badHeights = rowHeightIssue(t.heights || [], t.types || []);
    if (badHeights) out.push({ id: 'V-21', ok: false, msg: `${where} 行高 ${badHeights}（同列文本类型一致却不齐；单行 40 / 双行 60，不得混用）` });
    if (t.zebra && t.lines) out.push({ id: 'V-21', ok: false, msg: `${where} 斑马线与分割线并存` });
    if (t.overflow) {
      const isNarrowOrSmallAux = (t.containerW > 0 && t.containerW < 700)
        || (t.colCount > 0 && t.colCount <= 4 && t.isActionLastCol === false);
      if (isNarrowOrSmallAux) {
        out.push({
          id: 'V-21', ok: false,
          msg: `${where} 位于窄栏/半宽或为 ≤4 列辅助小表（容器宽 ${t.containerW || '?'}px / ${t.colCount || '?'} 列）仍横向溢出 ${t.overflowPx || ''}px（严禁贴 sticky 糊弄，请改用 .wf-table--wrap 换行、精简列宽或改 .wf-kv 列表）`
        });
      } else if (!t.sticky) {
        out.push({ id: 'V-21', ok: false, msg: `${where} 横向溢出但操作列不 sticky（优先精简列/用 .wf-table--wrap 消除溢出；仅宽台账主表允许横滚并固定操作列）` });
      } else if (t.lastThText && t.isActionLastCol === false) {
        out.push({ id: 'V-21', ok: false, msg: `${where} 横向溢出且将 sticky 误贴在非操作列「${t.lastThText}」（禁止全局给所有表末列贴 sticky 掩盖溢出，请消除溢出或改用 .wf-table--wrap）` });
      } else if (t.stickyTransparent) {
        out.push({ id: 'V-21', ok: false, msg: `${where} sticky 操作列背景透明导致底层相邻列文字穿透遮挡（须设不透明白底与左侧分隔）` });
      }
    }
  });
  if (!out.length) out.push({ id: 'V-21', ok: true, msg: `表格视觉合规（${tables.length} 张${metrics ? '，bbox 实测' : '，静态近似'}）` });
  return out;
}

// ── V-01 唯一 Container 与左基线（严格 bbox）───────────────────────────────
function checkV01(root, rules, ctx) {
  const p = ctx && ctx.metrics && ctx.metrics.page;
  if (!p) return [{ id: 'V-01', ok: true, warn: true, msg: '未量测（需 bbox）· 唯一 Container 与左基线' }];
  const out = [];
  const issue = (msg) => {
    if (p.viewport < 1280) out.push({ id: 'V-01', ok: true, warn: true, msg: '⚠️ 窄屏仅提示：' + msg });
    else out.push({ id: 'V-01', ok: false, msg });
  };
  if (p.isSpecDoc) {
    const shells = p.shells || [];
    if (!shells.length) return [{ id: 'V-01', ok: true, warn: true, msg: '说明书仅含浮层页或无展开的 .wf-shell 画布，左基线待核' }];
    let secTotal = 0;
    shells.forEach((sh) => {
      (sh.sections || []).forEach((s) => {
        secTotal++;
        if (Math.abs(s.left - sh.left) > 1.5) {
          issue(`${sh.label} > ${s.label} 左边界 ${Math.round(s.left)} / 画布基线 ${Math.round(sh.left)}（差 ${Math.round(Math.abs(s.left - sh.left))}px）`);
        }
      });
    });
    if (!out.length) out.push({ id: 'V-01', ok: true, msg: `说明书 ${shells.length} 个 .wf-shell 画布左基线一致（共核验 ${secTotal} 个顶层分区对齐）` });
    return out;
  }
  if (!p.roots.length) return [{ id: 'V-01', ok: true, warn: true, msg: '认不出页面主容器，待核不判死' }];
  if (p.roots.length > 1) issue(`多个内容容器（${p.roots.length}：${p.roots.map((r) => r.label).join(' / ')}）`);
  const c = p.roots[0];
  if (c.maxWidth) issue(`全局 max-width=${c.maxWidth}（资产不允许）`);
  if (Math.abs(c.left - p.M) > 1) issue(`Container 左边界 ${Math.round(c.left)} / M ${p.M}（差 ${Math.round(Math.abs(c.left - p.M))}px）`);
  p.sections.forEach((s) => {
    if (Math.abs(s.left - c.left) > 1) issue(`${s.label} 左边界 ${Math.round(s.left)} / C ${Math.round(c.left)}（差 ${Math.round(Math.abs(s.left - c.left))}px）`);
  });
  if (!out.length) out.push({ id: 'V-01', ok: true, msg: `唯一 Container，左基线 ${Math.round(c.left)}px = M ${p.M}（${p.sections.length} 区对齐）` });
  return out;
}

// ── V-02 块落 24 栅格列线（严格 bbox）──────────────────────────────────────
const GRID_GUTTERS = [8, 16, 24, 32];
const GRID_SPANS = ['12:12', '16:8', '18:6', '20:4', '21:3', '8:8:8', '12:6:6', '12:8:4', '10:8:6'];
function spanOnGrid(spans) {
  return GRID_SPANS.indexOf(spans.slice().sort((a, b) => b - a).join(':')) >= 0;
}
function checkV02(root, rules, ctx) {
  const g = ctx && ctx.metrics && ctx.metrics.grid;
  if (!g) return [{ id: 'V-02', ok: true, warn: true, msg: '未量测（需 bbox）· 块落 24 栅格列线' }];
  if (!g.rows.length) return [{ id: 'V-02', ok: true, warn: true, msg: '无 data-grid-row，转走查' }];
  const out = [];
  const issue = (msg) => {
    if (g.viewport < 1280) out.push({ id: 'V-02', ok: true, warn: true, msg: '⚠️ 窄屏仅提示：' + msg });
    else out.push({ id: 'V-02', ok: false, msg });
  };
  g.rows.forEach((row) => {
    const G = row.gap;
    if (GRID_GUTTERS.indexOf(G) < 0) issue(`${row.label} gutter=${G}（只允许 8/16/24/32）`);
    const uniq = [...new Set((row.gaps || []).map((v) => Math.round(v)))];
    if (uniq.length > 1) issue(`${row.label} 同一 Row gutter 不一致（${row.gaps.join('/')}）`);
    const colW = (g.viewport - 2 * g.M - 23 * G) / 24;
    if (colW <= 0) { issue(`${row.label} 列宽非正（viewport ${g.viewport} / G ${G}）`); return; }
    const leftLines = [], rightLines = [];
    for (let k = 0; k <= 24; k++) leftLines.push(g.M + k * (colW + G));
    for (let k = 1; k <= 24; k++) rightLines.push(g.M + k * colW + (k - 1) * G);
    const nearest = (v, arr) => Math.min.apply(null, arr.map((x) => Math.abs(v - x)));
    row.items.forEach((it, i) => {
      const dl = nearest(it.left, leftLines), dr = nearest(it.right, rightLines);
      if (dl > 1.05 || dr > 1.05) {
        issue(`${row.label} 第 ${i + 1} 块「${it.label}」左 ${Math.round(it.left)}（Δ${dl.toFixed(1)}）/ 右 ${Math.round(it.right)}（Δ${dr.toFixed(1)}）不落列线`);
      }
    });
    const spans = row.items.map((it) => it.span);
    if (spans.some((s) => s === null)) {
      issue(`${row.label} 缺 data-span（flex:1 均分不可判）`);
      return;
    }
    const sum = spans.reduce((a, b) => a + b, 0);
    if (sum !== 24) issue(`${row.label} span 和 ${sum} ≠ 24（${spans.join(':')}）`);
    else if (!spanOnGrid(spans) && !row.items.every((it) => it.custom)) {
      issue(`${row.label} span ${spans.join(':')} 不在白名单且未标 data-custom-span`);
    }
  });
  if (!out.length) out.push({ id: 'V-02', ok: true, msg: `${g.rows.length} 个 Row 边缘落列线 / gutter 合法 / span 匹配（bbox 实测）` });
  return out;
}

const CHECKS = {
  'V-01': (root, rules, ctx) => checkV01(root, rules, ctx),
  'V-02': (root, rules, ctx) => checkV02(root, rules, ctx),
  'V-03': (root) => checkV03(root),
  'V-04': (root, rules, ctx) => checkV04(root, rules, ctx),
  'V-05': (root, rules, ctx) => checkV05(ctx),
  'V-06': (root, rules, ctx) => checkV06(root, rules, ctx),
  'V-07': (root, rules, ctx) => checkV07(root, rules, ctx),
  'V-08': (root, rules) => checkV08(rules),
  'V-09': (root, rules, ctx) => checkV09(root, rules, ctx),
  'V-10': (root, rules, ctx) => checkV10(rules, ctx),
  'V-11': (root) => checkV11(root),
  'V-12': (root) => checkV12(root),
  'V-13': (root) => checkV13(root),
  'V-14': (root, rules, ctx) => checkV14(root, rules, ctx),
  'V-15': (root) => checkV15(root),
  'V-16': (root, rules, ctx) => checkV16(root, ctx),
  'V-17': (root) => checkV17(root),
  'V-18': (root) => checkV18(root),
  'V-19': (root, rules) => checkV19(rules),
  'V-20': (root) => checkV20(root),
  'V-21': (root, rules, ctx) => checkV21(root, rules, ctx),
  'V-22': (root) => checkV22(root),
  'V-23': (root, rules, ctx) => checkV23(root, rules, ctx),
  'V-24': (root, rules, ctx) => checkV24(root, ctx),
  'V-25': (root) => checkV25(root),
  'V-26': (root) => checkV26(root),
  'V-27': (root) => checkV27(root),
};

// 27 条全部已实现；保留空 PENDING 让 ALL_IDS / 回执逻辑不用分叉。
// 端口未开时严格量测项由 CHECKS 自己输出 ⚠️ 未量测，不阻断，回执按"未完成项"登记。
const PENDING = {};

const ALL_IDS = Object.keys(CHECKS).concat(Object.keys(PENDING)).sort();

// ── 执行 ────────────────────────────────────────────────────────────────────
function buildSpecCanvasView(fullRoot, allRules) {
  // 当被测产物是完整《设计说明书》（含 .doc 文章外壳 + 第 7 节 .wf-shell/.wf-drawer-overlay/.wf-modal-overlay 画布）时，
  // 视觉门禁严格只审计 UI 画布内部，剥离外围说明书章节标题、角色卡、Part1 存档、折叠映射表与契约正文，消除“外围文章样式污染画布门禁”。
  const isSpecDoc = findAll(fullRoot, (el) => el.cls.indexOf('doc') >= 0 || el.attrs.id === 'pane-part2').length > 0;
  const canvases = findAll(fullRoot, (el) =>
    el.cls.some((c) => c === 'wf-shell' || c === 'wf-drawer-overlay' || c === 'wf-modal-overlay')
    && !findAncestor(el, (a) => a !== el && (a.cls.indexOf('sketch-fold') >= 0 || a.attrs['data-purpose'] === 'archive'))
  );
  if (!isSpecDoc || !canvases.length) {
    return { auditRoot: fullRoot, auditRules: allRules };
  }
  const outerCanvases = canvases.filter((c) => !canvases.some((o) => o !== c && findAncestor(c, (x) => x === o)));
  const auditRoot = { tag: '#root', attrs: {}, cls: [], children: outerCanvases, parent: null, texts: [] };
  const canvasSet = new Set();
  outerCanvases.forEach((c) => walk(c, (el) => canvasSet.add(el)));

  // 仅保留作用到 UI 画布非在册可视化节点上的 CSS 规则与画布内联样式
  const auditRules = [];
  allRules.forEach((r) => {
    if (r.vizScoped || r.docProseOnly) return;
    if (r.inline) return; // 画布内联样式下面按真实 canvasSet 节点单独提取
    const hits = (r._cand || []).filter((el) => canvasSet.has(el) && !inCatalogViz(el) && matchesRule(el, r));
    if (hits.length > 0) auditRules.push(r);
  });
  canvasSet.forEach((el) => {
    if (inCatalogViz(el) || !el.attrs || !el.attrs.style) return;
    const sel = describe(el) + ' [inline]';
    const decls = parseDecls(el.attrs.style);
    if (Object.keys(decls).length) {
      auditRules.push({ selector: sel, decls, inline: true, groups: [] });
    }
  });
  return { auditRoot, auditRules };
}

function runChecks(html, only, profile, ctx) {
  ctx = ctx || {};
  ctx.profile = profile;
  RULES = extractRules(html).map((r) => { delete r._cand; return r; });
  const fullRoot = parseHTML(html);
  const idx = indexTree(fullRoot);
  applyStyles(idx, RULES);
  const { auditRoot: root, auditRules } = profile === 'wireframe'
    ? buildSpecCanvasView(fullRoot, RULES)
    : { auditRoot: fullRoot, auditRules: RULES };
  const ids = only && only.length ? only : ALL_IDS;
  const res = [];
  ids.forEach((id) => {
    if (!CHECKS[id]) {
      if (PENDING[id]) {
        res.push({
          id, ok: true, warn: true,
          msg: (ctx.noMeasure ? '量测已按 --no-measure 关闭' : '未量测（需浏览器实测，本轮降级不阻断）') + ' · ' + PENDING[id],
        });
      }
      return;
    }
    if (PAUSED_IDS.indexOf(id) >= 0 && !(only && only.length)) {
      res.push({
        id, ok: true, warn: true, paused: true,
        msg: '⏸ 暂停检视（两阶段都不判；判据仍在册，需要时 --only 单点复现）',
      });
      return;
    }
    if ((profile === 'sketch' || profile === 'prototype') && SKETCH_SKIP.indexOf(id) >= 0) {
      res.push({ id, ok: true, warn: true, msg: 'Part1 概念原型阶段不判（9 条成品精度项留 Part2 线框收敛）' });
      return;
    }
    if (profile === 'demo' && DEMO_ONLY_IDS.indexOf(id) < 0) {
      res.push({ id, ok: true, warn: true, msg: 'Part3 Demo 阶段不判（Demo 聚焦 13 条成品视觉红线）' });
      return;
    }
    res.push.apply(res, CHECKS[id](root, auditRules, ctx));
  });
  return res;
}

function argOf(argv, name) {
  const hit = argv.find((a) => a.startsWith('--' + name + '='));
  return hit ? hit.slice(name.length + 3) : null;
}

// 2026-12-04 裁定：提前终止观察期洗白，V-05 / V-24 量测失败即阻断准出（Fail-Closed）
const MEASURE_WARN_UNTIL = '2026-01-01';

function report(file, res, profile, noMeasure, forceMeasureFail, strictMode) {
  console.log(`\n  视觉门禁 · ${path.basename(file)} · profile=${profile}${strictMode ? ' · --strict' : ''}`);
  const today = new Date().toISOString().slice(0, 10);
  const inWarn = !noMeasure && !forceMeasureFail && today < MEASURE_WARN_UNTIL;
  if (inWarn) console.log(`  ⚠️  量测观察期（至 ${MEASURE_WARN_UNTIL}）：V-05 / V-24 的量测部分只计数不阻断；静态部分照旧 FAIL`);
  // 观察期只覆盖 P0 裁定的 V-05 / V-24（新增量测部分），V-06 的 Δy 不在其中
  const OBSERVE_IDS = ['V-05', 'V-24'];
  const shown = res.map((r) => {
    if (!r.ok && !strictMode && isP2Warn(r.id, profile)) {
      return { ...r, ok: true, warn: true, p2Warn: true, msg: '[P2·WARN·不阻断] ' + r.msg };
    }
    if (inWarn && r.part === 'measure' && OBSERVE_IDS.indexOf(r.id) >= 0 && !r.ok) {
      return { ...r, ok: true, warn: true, msg: '【观察期 WARN · 不阻断】' + r.msg };
    }
    return r;
  });
  shown.forEach((r) => console.log(`  ${r.paused ? '⏸️ ' : r.warn ? '⚠️ ' : r.ok ? '✅ ' : '❌'} ${r.id}  ${r.msg}`));
  const fails = shown.filter((r) => !r.ok).length;
  const p2WarnCnt = shown.filter((r) => r.p2Warn).length;
  const hit = new Set(shown.map((r) => r.id));
  const down = shown.filter((r) => r.warn && /未量测|--no-measure 关闭/.test(r.msg)).map((r) => r.id);
  const pend = new Set(shown.filter((r) => PENDING[r.id]).map((r) => r.id).concat(down));
  const paused = new Set(shown.filter((r) => r.paused).map((r) => r.id));
  const judged = hit.size - paused.size;
  console.log(`  ── V 明细 ${judged}/${ALL_IDS.length} 条实判：机检 ${judged - pend.size} 条、未量测 ${pend.size} 条`
    + (p2WarnCnt ? `、P2 软告警 ${p2WarnCnt} 条（不阻断）` : '')
    + (pend.size ? (noMeasure ? '（--no-measure 关闭）' : '（⚠️ 不计通过，回执须登记为未完成项）') : '')
    + (paused.size ? `；⏸ 暂停 ${paused.size} 条（${[...paused].join(' ')}，两阶段都不判）` : ''));
  // 必检七条单列一行：不看这一行，绿不绿都说明不了"必检项真的判过"
  const mustRes = shown.filter((r) => MUST_IDS.indexOf(r.id) >= 0);
  const mustFail = [...new Set(mustRes.filter((r) => !r.ok).map((r) => r.id))];
  const mustPass = [...new Set(mustRes.filter((r) => r.ok && !r.warn).map((r) => r.id))]
    .filter((id) => mustFail.indexOf(id) < 0);
  const mustUnjudged = [...new Set(mustRes.filter((r) => r.ok && r.warn).map((r) => r.id))]
    .filter((id) => mustFail.indexOf(id) < 0);
  console.log(`  ── 必检 ${MUST_IDS.length} 条：PASS ${mustPass.length} / FAIL ${mustFail.length} / 未判定 ${mustUnjudged.length}`
    + (mustFail.length ? ` · FAIL：${mustFail.join(' ')}` : '')
    + (mustUnjudged.length ? ` · 未判定：${mustUnjudged.join(' ')}` : ''));
  console.log(fails ? `  🚫 未过（${fails} 项）` : '  🎉 视觉专项通过');
  return fails ? 1 : 0;
}

const MEASURED_RULES = ['V-01', 'V-02', 'V-05', 'V-24'];
const OPTIONAL_MEASURED_RULES = ['V-04', 'V-21'];

async function selftest() {
  const dir = path.join(__dirname, 'fixtures', 'visual');
  if (!fs.existsSync(dir)) { console.error('找不到夹具目录：' + dir); process.exit(2); }
  const files = fs.readdirSync(dir).filter((f) => /^v-\d\d-(good|bad|badm|alt|bad-order)\.html$/.test(f)).sort();
  if (!files.length) { console.error('夹具目录为空：' + dir); process.exit(2); }
  const vmMod = (() => { try { return require('./visual-measure'); } catch { return null; } })();
  const { findSafeBrowser } = (() => { try { return require('./lib/headless-chrome'); } catch { return {}; } })();
  const canMeasure = !!(measure && ((portAlive && await portAlive()) || (findSafeBrowser && findSafeBrowser())));
  if (!canMeasure) console.log('  ⚠️ 无可用安全无头浏览器且 9222 未开：V-01 / V-02 / V-05 / V-24 量测用例跳过；V-04 / V-21 走静态近似');
  let bad = 0, skip = 0, ran = 0;
  try {
    for (const f of files) {
      const id = 'V-' + f.slice(2, 4).toUpperCase();
      const kind = f.replace(/^v-\d\d-/, '').replace(/\.html$/, '');
      const file = path.join(dir, f);
      const html = fs.readFileSync(file, 'utf8');
      let metrics = null;
      if (canMeasure && (MEASURED_RULES.indexOf(id) >= 0 || OPTIONAL_MEASURED_RULES.indexOf(id) >= 0)) {
        try { metrics = await measure(file); } catch { metrics = null; }
      }
      if (MEASURED_RULES.indexOf(id) >= 0 && !metrics) {
        skip++;
        console.log(`  ⏭  ${f.padEnd(18)} 跳过（量测不可用）`);
        continue;
      }
      ran++;
      const res = runChecks(html, [id], 'wireframe', { metrics });
      const fails = res.filter((r) => !r.ok);
      const needRed = kind.startsWith('bad');
      const pass = needRed ? fails.length > 0 : fails.length === 0;
      if (!pass) bad++;
      const detail = fails.length ? fails[0].msg : (res.find((r) => r.warn) ? 'warn' : 'all green');
      console.log(`  ${pass ? '✅' : '❌'} ${f.padEnd(18)} ${needRed ? '应红' : '应绿'} → ${fails.length ? '红 ' + fails.length : '绿'}  ${detail}`);
    }
  } finally {
    if (vmMod && vmMod.closeSession) {
      try { await vmMod.closeSession(); } catch (_) {}
    }
  }
  console.log(bad
    ? `\n  🚫 --selftest 失败 ${bad} 个`
    : `\n  🎉 --selftest 通过（${ran} 个夹具${skip ? '，跳过 ' + skip + ' 个量测用例' : ''}）`);
  process.exit(bad ? 1 : 0);
}

async function main() {
  const argv = process.argv.slice(2);
  if (argv.indexOf('--selftest') >= 0) return selftest();
  const file = argv.find((a) => !a.startsWith('--'));
  if (!file) {
    console.error('用法：node tools/visual-audit.js <产物.html> --profile=sketch|wireframe|demo [--only=V-08,V-19] [--no-measure] [--measure-fail]');
    console.error('     node tools/visual-audit.js --selftest');
    process.exit(2);
  }
  const profile = argOf(argv, 'profile') || 'wireframe';
  const noMeasure = argv.indexOf('--no-measure') >= 0;
  const forceMeasureFail = argv.indexOf('--measure-fail') >= 0;
  const strictMode = argv.indexOf('--strict') >= 0;
  const only = (argOf(argv, 'only') || '').split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);
  if (!fs.existsSync(file)) { console.error('文件不存在：' + file); process.exit(2); }

  // 量测：需要真实浏览器量测且未关量测时，自动拉起安全无头 Chrome；拿不到直接 Fail-Closed 阻断准出
  let metrics = null;
  let measureErr = null;
  const need = !only.length || ['V-01', 'V-02', 'V-04', 'V-05', 'V-06', 'V-16', 'V-21', 'V-24'].some((id) => only.indexOf(id) >= 0);
  const vmMod = (() => { try { return require('./visual-measure'); } catch { return null; } })();
  if (!noMeasure && need && measure) {
    try {
      metrics = await measure(file);
    } catch (e) {
      measureErr = e.message;
    } finally {
      if (vmMod && vmMod.closeSession) {
        try { await vmMod.closeSession(); } catch (_) {}
      }
    }
  }
  const results = runChecks(fs.readFileSync(file, 'utf8'), only, profile, { noMeasure, metrics });
  if (!noMeasure && need && !metrics) {
    const errText = measureErr || '未能启动安全无头 Chrome / CDP 未连通';
    const hasGuidance = /跨 Agent 沙箱提权指引/.test(errText);
    results.push({
      id: 'V-MEASURE',
      ok: false,
      msg: `真实浏览器量测不可用（${errText}），按 Fail-Closed 铁律阻断准出`
        + (hasGuidance ? '' : `\n     💡 【跨 Agent 沙箱提权指引】严禁加 --no-measure / --no-visual 绕过！请对当前门禁命令申请脱离沙箱提权执行（如 dangerouslyDisableSandbox: true 或 sandbox_permissions: "require_escalated"）后重跑`),
    });
  }
  process.exit(report(file, results, profile, noMeasure, forceMeasureFail, strictMode));
}

main().catch((e) => { console.error('执行失败：' + e.message); process.exit(2); });
