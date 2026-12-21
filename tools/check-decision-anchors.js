#!/usr/bin/env node
/**
 * 通用设计决策（D-01 ~ D-12）资产锚点全量校验器
 * 防止决策层与资产层（03-design-assets/）再次出现悬空 ID、废弃变体或虚拟别名断层
 *
 * 用法：node tools/check-decision-anchors.js
 */

const fs = require('fs');
const path = require('path');
const { REGISTRY: PAT_REGISTRY } = require('./pat-ref');

const ROOT = path.resolve(__dirname, '..');
const DEC_DIR = path.join(ROOT, '01-system-solution-design', '②设计思考与决策', '通用设计决策');
const PAGE_TYPES_MD = path.join(ROOT, '03-design-assets', 'page-templates', '01-page-types.md');
const VIZ_INDEX_JSON = path.join(ROOT, '03-design-assets', 'visual-styles', '01-catalog', 'catalog-index.json');

// 1. 读取 01-page-types.md 全部合法 page-* ID
const pageTypesTxt = fs.readFileSync(PAGE_TYPES_MD, 'utf8');
const validPageIds = new Set();
for (const m of pageTypesTxt.matchAll(/页面类型 ID：`([a-z0-9-]+)`/g)) {
  validPageIds.add(m[1]);
}

// 2. 读取 PAT-* 注册表
const patMap = new Map();
for (const p of PAT_REGISTRY) {
  patMap.set(p.id, new Set(p.variants));
}

// 3. 读取 VIZ2-* 注册表
const vizJson = JSON.parse(fs.readFileSync(VIZ_INDEX_JSON, 'utf8'));
const vizMap = new Map();
for (const item of vizJson.items || []) {
  const vars = new Set((item.variants || []).map((v) => String(v.id).toUpperCase()));
  // #DEFAULT 兼容 #A（仅 OBJ-HEADER）
  if (item.key === 'VIZ2-OBJ-HEADER') vars.add('DEFAULT');
  vizMap.set(item.key.toUpperCase(), vars);
}

const files = fs.readdirSync(DEC_DIR).filter((f) => /^D-\d\d-.*\.md$/.test(f)).sort();
const errors = [];
let checkedRefs = 0;

for (const f of files) {
  const full = path.join(DEC_DIR, f);
  const txt = fs.readFileSync(full, 'utf8');
  // 去掉自动生成的 VIZ-INDEX 块（兼容旧键列含历史名 VIZ2-VPN-TUNNEL 等）
  const clean = txt.replace(/<!-- VIZ-INDEX:BEGIN[\s\S]*?<!-- VIZ-INDEX:END -->/g, '');

  // A. 禁止未注册的虚拟别名 TPL-* / COMP-*
  const badAlias = clean.match(/\b(?:TPL|COMP)-[A-Z0-9-]+\b/g);
  if (badAlias) {
    errors.push(`${f}: 存在已废弃虚拟别名 ${[...new Set(badAlias)].join('、')}（应改用 page-* 或 Ix*）`);
  }

  // B. 校验 page-* ID（排除目录/文件名如 page-templates/、01-page-types.md、comp-page-title.md）
  const IGNORE_PAGE_WORDS = new Set(['page-table-', 'page-0x', 'page-templates', 'page-types', 'page-title']);
  for (const m of clean.matchAll(/(?<![a-z0-9-])\b(page-[a-z0-9-]+)\b(?!\.md|\/)/g)) {
    const pid = m[1];
    if (IGNORE_PAGE_WORDS.has(pid)) continue;
    checkedRefs++;
    if (!validPageIds.has(pid)) {
      errors.push(`${f}: 未注册的页面模板 ID "${pid}"（不在 01-page-types.md 中）`);
    }
  }

  // C. 校验 PAT-* 及精确变体
  for (const m of clean.matchAll(/\b(PAT-[A-Z0-9-]+)(?:#([A-Z0-9-]+))?/g)) {
    const base = m[1];
    const variant = m[2];
    if (base === 'PAT-FEAT-' || base === 'PAT-') continue;
    checkedRefs++;
    if (!patMap.has(base)) {
      errors.push(`${f}: 未注册的复合标杆 ID "${base}"（不在 tools/pat-ref.js 中）`);
    } else if (variant && !patMap.get(base).has(variant)) {
      errors.push(`${f}: "${base}#${variant}" 变体不存在（合法变体: ${[...patMap.get(base)].join(', ')}）`);
    }
  }

  // D. 校验 VIZ2-* 及单个精确变体（跳过范围简写如 #A~F、#N21·12N 与占位符 VIZ2-KEY）
  for (const m of clean.matchAll(/\b(VIZ2-[A-Z0-9-]+)(?:#([A-Z0-9~·-]+))?/g)) {
    const base = m[1].toUpperCase();
    const variant = m[2] ? m[2].toUpperCase() : null;
    if (base === 'VIZ2-KEY' || base === 'VIZ2-') continue;
    checkedRefs++;
    if (!vizMap.has(base)) {
      errors.push(`${f}: 未注册的可视化件 ID "${base}"（不在 catalog-index.json 中）`);
    } else if (variant && !/[~·]/.test(variant)) {
      if (!vizMap.get(base).has(variant)) {
        errors.push(`${f}: "${base}#${variant}" 变体不存在（合法变体: ${[...vizMap.get(base)].join(', ')}）`);
      }
    }
  }
}

if (errors.length) {
  console.error(`FAIL|决策库资产锚点校验失败（${errors.length} 处问题）：\n- ` + errors.join('\n- '));
  process.exit(1);
}

console.log(`PASS|D-01~D-12 共 ${files.length} 个决策文件、${checkedRefs} 处资产锚点（page-* / PAT-* / VIZ2-*）全部 100% 命中唯一真源，0 悬空 ID`);
