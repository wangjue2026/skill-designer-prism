#!/usr/bin/env node
/**
 * 复合业务模式标杆资产 CLI 工具（PAT-*）
 * 对标 tools/viz-ref.js，服务 Part2 消费 03-design-assets/pattern-catalog/ 全部 21 项 PAT-* 标杆资产
 *
 * 用法：
 *   node tools/pat-ref.js --list                    # 列出全部 21 项 PAT-* 及其变体与状态
 *   node tools/pat-ref.js --spec PAT-CONFIRM-TIER   # 输出该资产 spec.md 规范全文（支持带 #VARIANT 后缀）
 *   node tools/pat-ref.js --preview PAT-TABLE-PRO   # 输出高保真 preview.html 路径与源码
 *   node tools/pat-ref.js --check                   # 校验全部 21 项 PAT-* 规范与预览文件在磁盘存在
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const CAT_DIR = path.join(ROOT, '03-design-assets', 'pattern-catalog');

const REGISTRY = [
  // 01-table-and-list
  { id: 'PAT-TABLE-PRO', tier: 'T1', variants: ['MANAGE', 'ANALYZE'], spec: '01-table-and-list/PAT-TABLE-PRO/spec.md', preview: '01-table-and-list/PAT-TABLE-PRO/preview.html', name: '现代高密 B 端台账标杆', idux: '@idux-vue2/pro: IxProTable, IxProTableLayoutTool, IxProTableEditableActions | @idux-vue2/components: IxPagination, IxTag, IxDropdown, IxSwitch' },
  { id: 'PAT-CARD-TASK', tier: 'T1', variants: ['DEFAULT', 'COLLAPSIBLE'], spec: '01-table-and-list/PAT-CARD-TASK/spec.md', preview: '01-table-and-list/PAT-CARD-TASK/preview.html', name: '单列任务卡片流', idux: '@idux-vue2/components: IxList, IxCard, IxCollapse, IxStatistic, IxTag, IxButton, IxDropdown' },
  { id: 'PAT-MASTER-DETAIL', tier: 'T2', variants: ['DEFAULT'], spec: '01-table-and-list/PAT-MASTER-DETAIL/spec.md', preview: null, name: '主从同屏分屏页', idux: '@idux-vue2/components: IxRow, IxCol, IxList, IxInput | @idux-vue2/pro: IxProTable' },
  // 02-filter-and-search
  { id: 'PAT-FILTER-BAR', tier: 'T1', variants: ['INLINE', 'PROSEARCH'], spec: '02-filter-and-search/PAT-FILTER-BAR/spec.md', preview: '02-filter-and-search/PAT-FILTER-BAR/preview.html', name: '列表工具栏筛选区组合', idux: '@idux-vue2/components: IxSelect, IxInput, IxDateRangePicker, IxButton | @idux-vue2/pro: IxProSearch, IxProSearchShortcut' },
  { id: 'PAT-TIME-RANGE', tier: 'T1', variants: ['RANGE-COMBO', 'DATETIME'], spec: '02-filter-and-search/PAT-TIME-RANGE/spec.md', preview: '02-filter-and-search/PAT-TIME-RANGE/preview.html', name: '时间/日期/区间复合筛选器', idux: '@idux-vue2/components: IxDateRangePicker, IxDatePicker, IxTimePicker' },
  { id: 'PAT-SPL-SEARCH', tier: 'T1', variants: ['DUAL'], spec: '02-filter-and-search/PAT-SPL-SEARCH/spec.md', preview: '02-filter-and-search/PAT-SPL-SEARCH/preview.html', name: '专业研判双态检索栏', idux: '@idux-vue2/pro: IxProSearch, IxProSearchShortcut, IxProTextarea | @idux-vue2/components: IxSwitch' },
  // 03-form-and-selector
  { id: 'PAT-COND-BUILDER', tier: 'T1', variants: ['INLINE', 'NESTED'], spec: '03-form-and-selector/PAT-COND-BUILDER/spec.md', preview: '03-form-and-selector/PAT-COND-BUILDER/preview.html', name: '条件/规则组合录入件', idux: '@idux-vue2/pro: IxProFormList, IxProFormDependency | @idux-vue2/components: IxSelect, IxInput, IxButton' },
  { id: 'PAT-PICKER-MASS', tier: 'T1', variants: ['MODAL-LIST', 'TRANSFER'], spec: '03-form-and-selector/PAT-PICKER-MASS/spec.md', preview: '03-form-and-selector/PAT-PICKER-MASS/preview.html', name: '海量对象选择器', idux: '@idux-vue2/pro: IxProTree, IxProTable, IxProTransfer | @idux-vue2/components: IxModal' },
  { id: 'PAT-FORM-ANCHOR', tier: 'T2', variants: ['ANCHOR', 'ADV-COLLAPSE'], spec: '03-form-and-selector/PAT-FORM-ANCHOR/spec.md', preview: null, name: '长表单左侧锚点与高级设置折叠', idux: '@idux-vue2/pro: IxProAnchor, IxProFormGroup | @idux-vue2/components: IxCollapse, IxCollapsePanel' },
  { id: 'PAT-MULTILINE-IP', tier: 'T2', variants: ['DEFAULT'], spec: '03-form-and-selector/PAT-MULTILINE-IP/spec.md', preview: null, name: '多值批量自由文本录入', idux: '@idux-vue2/pro: IxProTextarea | @idux-vue2/components: IxAlert' },
  // 04-feedback-and-confirm
  { id: 'PAT-CONFIRM-TIER', tier: 'T1', variants: ['POP', 'STD', 'IMPACT', 'AUTH'], spec: '04-feedback-and-confirm/PAT-CONFIRM-TIER/spec.md', preview: '04-feedback-and-confirm/PAT-CONFIRM-TIER/preview.html', name: '四档分级破坏性确认弹窗', idux: '@idux-vue2/components: IxPopconfirm, IxModal, IxAlert, IxInput, IxButton' },
  { id: 'PAT-STATES-6', tier: 'T1', variants: ['PARTIAL-FAIL', 'SKELETON', 'EMPTY-INIT', 'EMPTY-FILTER', 'ERROR-RETRY', 'NO-AUTH'], spec: '04-feedback-and-confirm/PAT-STATES-6/spec.md', preview: '04-feedback-and-confirm/PAT-STATES-6/preview.html', name: '批量部分成功清单与六态占位', idux: '@idux-vue2/components: IxSkeleton, IxSpin, IxEmpty, IxResult, IxAlert, IxModal, IxTable' },
  // 05-async-and-ai-trust
  { id: 'PAT-TASK-BELL', tier: 'T1', variants: ['BELL-POPOVER', 'TASK-DRAWER'], spec: '05-async-and-ai-trust/PAT-TASK-BELL/spec.md', preview: '05-async-and-ai-trust/PAT-TASK-BELL/preview.html', name: '后台异步任务通知中心与进度面板', idux: '@idux-vue2/components: IxBadge, IxPopover, IxDrawer, IxList, IxProgress | @idux-vue2/pro: IxProTable' },
  { id: 'PAT-AI-CONFIDENCE', tier: 'T1', variants: ['CONFIDENCE', 'COMPLETENESS'], spec: '05-async-and-ai-trust/PAT-AI-CONFIDENCE/spec.md', preview: '05-async-and-ai-trust/PAT-AI-CONFIDENCE/preview.html', name: 'AI可信度降级与证据完整度', idux: '@idux-vue2/components: IxCard, IxProgress, IxTag, IxAlert（业务封装）' },
  { id: 'PAT-RULE-ALERT', tier: 'T2', variants: ['COMPACT'], spec: '05-async-and-ai-trust/PAT-RULE-ALERT/spec.md', preview: null, name: '业务判定口径前置披露条', idux: '@idux-vue2/components: IxAlert, IxPopover' },
  // 06-standard-features
  { id: 'PAT-FEAT-IMPORT', tier: 'T1', variants: ['CONFIG', 'PROGRESS', 'ERROR-EDIT', 'RESULT'], spec: '06-standard-features/import.md', preview: '06-standard-features/import.preview.html', name: '批量导入流程套件', idux: '@idux-vue2/components: IxModal, IxStepper, IxUpload, IxUploadFiles, IxProgress | @idux-vue2/pro: IxProTable, IxProTableEditableActions' },
  { id: 'PAT-FEAT-EXPORT', tier: 'T1', variants: ['QUICK', 'ASYNC', 'INTERCEPT'], spec: '06-standard-features/export.md', preview: '06-standard-features/export.preview.html', name: '数据导出三档套件', idux: '@idux-vue2/components: IxPopconfirm, IxModal, IxCheckboxGroup, IxAlert, IxMessage' },
  { id: 'PAT-FEAT-BATCH-EDIT', tier: 'T1', variants: ['MODAL', 'DRAWER'], spec: '06-standard-features/batch-edit.md', preview: '06-standard-features/batch-edit.preview.html', name: '批量编辑多属性套件', idux: '@idux-vue2/pro: IxProFormModal, IxProFormDrawer, IxProFormDependency | @idux-vue2/components: IxCheckbox' },
  { id: 'PAT-FEAT-EXEC-CYCLE', tier: 'T1', variants: ['DEFAULT'], spec: '06-standard-features/execution-cycle.md', preview: '06-standard-features/execution-cycle.preview.html', name: '执行周期配置控件组', idux: '@idux-vue2/pro: IxProFormGroup, IxProFormDependency | @idux-vue2/components: IxSelect, IxTimePicker' },
  { id: 'PAT-FEAT-PRIORITY', tier: 'T1', variants: ['INLINE', 'MOVE-MODAL'], spec: '06-standard-features/priority-configuration.md', preview: '06-standard-features/priority-configuration.preview.html', name: '策略/规则优先级配置', idux: '@idux-vue2/components: IxSelect, IxRadioGroup, IxModal' },
  { id: 'PAT-FEAT-TAG', tier: 'T1', variants: ['ASSIGN', 'MANAGE'], spec: '06-standard-features/tag-management.md', preview: '06-standard-features/tag-management.preview.html', name: '标签配置与标签管理', idux: '@idux-vue2/pro: IxProTagSelect, IxProTable | @idux-vue2/components: IxTag, IxTagGroup, IxModal' },
];

function findItem(rawKey) {
  if (!rawKey) return { item: null, variant: null };
  const [base, variant] = String(rawKey).trim().toUpperCase().split('#');
  const item = REGISTRY.find((r) => r.id === base);
  return { item, variant: variant || null };
}

function main() {
  const args = process.argv.slice(2);
  if (args.includes('--list') || args.length === 0) {
    console.log('PAT-* 复合业务标杆资产清单（共 ' + REGISTRY.length + ' 项：17 项 T1 高保真 + 4 项 T2 轻规范）\n');
    for (const r of REGISTRY) {
      const vars = r.variants.map((v) => '#' + v).join(' / ');
      const tag = r.preview ? '[T1 spec+html]' : '[T2 spec-only]';
      console.log(`${r.id.padEnd(22)} ${tag.padEnd(16)} ${r.name} | 变体: ${vars}`);
    }
    return;
  }

  if (args.includes('--check')) {
    const errs = [];
    for (const r of REGISTRY) {
      const sp = path.join(CAT_DIR, r.spec);
      if (!fs.existsSync(sp)) errs.push(`${r.id} 缺少规范文件: ${r.spec}`);
      if (r.preview) {
        const pp = path.join(CAT_DIR, r.preview);
        if (!fs.existsSync(pp)) errs.push(`${r.id} 缺少预览文件: ${r.preview}`);
      }
    }
    if (errs.length) {
      console.error('FAIL|pat-ref 校验失败:\n' + errs.join('\n'));
      process.exit(1);
    }
    console.log(`PASS|全部 ${REGISTRY.length} 项 PAT-* 资产真源完备（17 项含高保真 preview.html，4 项含 T2 轻规范 spec.md）`);
    return;
  }

  const specIdx = args.indexOf('--spec');
  if (specIdx >= 0) {
    const key = args[specIdx + 1];
    const { item, variant } = findItem(key);
    if (!item) {
      console.error('ERROR: 未找到 PAT-* 资产: ' + key + '（运行 --list 查看全部）');
      process.exit(1);
    }
    if (variant && !item.variants.includes(variant)) {
      console.error(`ERROR: ${item.id} 不存在变体 #${variant}（合法变体: ${item.variants.map((v) => '#' + v).join(', ')}）`);
      process.exit(1);
    }
    const sp = path.join(CAT_DIR, item.spec);
    console.log(`<!-- PAT-REF: ${item.id}${variant ? '#' + variant : ''} | ${item.spec} -->`);
    if (item.idux) console.log(`<!-- IDUX-VUE2: ${item.idux} -->\n`);
    console.log(fs.readFileSync(sp, 'utf8'));
    return;
  }

  const prevIdx = args.indexOf('--preview');
  if (prevIdx >= 0) {
    const key = args[prevIdx + 1];
    const { item, variant } = findItem(key);
    if (!item) {
      console.error('ERROR: 未找到 PAT-* 资产: ' + key);
      process.exit(1);
    }
    if (variant && !item.variants.includes(variant)) {
      console.error(`ERROR: ${item.id} 不存在变体 #${variant}`);
      process.exit(1);
    }
    if (!item.preview) {
      console.log(`INFO: ${item.id} 为 T2 按需轻规范资产，暂无 preview.html；请使用 --spec ${item.id} 读取规格卡。`);
      return;
    }
    const pp = path.join(CAT_DIR, item.preview);
    console.log(`<!-- PAT-PREVIEW: ${item.id}${variant ? '#' + variant : ''} | 03-design-assets/pattern-catalog/${item.preview} -->\n`);
    console.log(fs.readFileSync(pp, 'utf8'));
    return;
  }

  console.error('用法: node tools/pat-ref.js [--list | --check | --spec <PAT-ID[#VARIANT]> | --preview <PAT-ID[#VARIANT]>]');
  process.exit(1);
}

if (require.main === module) main();
module.exports = { REGISTRY, findItem };
