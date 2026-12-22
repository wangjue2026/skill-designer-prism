# 微观细节转译与全仓真源路由表 (Detail Tuning Router · v3.0)

> 💡 **中枢定位（v3.0 全仓双库贯通升级）**：
> 本文档负责在局部调优阶段完成 **「（可选 Step 0 代码逆向还原）→ 口语吐槽/截图三层病因穿透 → L1/L2/L2.5/L3 四级速判 → 全仓唯一真源路由」**。
> **零硬编码铁律**：本文档**不写死任何过时的 CSS / Tailwind / 色值片段**，所有形态决策、复合模式、可视化样板、组件规范与动效一律动态指向全仓唯一真源（`D-01~12`、`pattern-catalog/`、`visual-styles/`、`idux-vue2-registry.md`、`03-design-assets/`、`tools/pat-ref.js`、`tools/viz-ref.js`、`tools/viz-engine.js`），根治跨赛道口径打架。

---

## 一、转译心法：三层穿透，不“按字面头痛医头”

```text
┌────────────────────────────────────────────────────────────────────────┐
│ 0. 代码基线 (Code-First · 无PRD存量工程/Frieren 预览时先做 5 维定向读码)  │
│         ↓ 叠加用户吐槽 / 截图批注                                      │
│ 1. 表象层 (Symptom)   : 规划口语吐槽或截图批注（如：“表格太乱 / 抽屉好碎”）│
│         ↓ 语义转译与同理心还原                                         │
│ 2. 意图层 (Intent)    : 用户在当下任务中的受挫点（视线无锚点、层级过重、找重点累）│
│         ↓ 专业设计归因与资产定位                                       │
│ 3. 物理层 (Root Cause): 真实 DOM/布局/视觉/交互病因 → 路由全仓唯一真源修复 │
└────────────────────────────────────────────────────────────────────────┘
```

- **铁律**：绝不按字面意思机械改（如“太挤”≠“把字号调小”），必须先穿透到物理病因，再路由真源对症施策。

---

## 二、L1 / L2 / L2.5 / L3 四级分流与 5 问速判卡（下笔前静默判定）

> **赛道判定只看“影响范围 + 解法是否唯一”，不看“是不是截图”或“有没有 PRD”**（完整红线与转轨交接单见 [`triage-rules.md`](../../00-triage-and-routing/triage-rules.md)）。

**5 问速判卡（自上而下，命中即定档）**：
1. **是否需新增/拆分/合并独立页面，或改动多页导航与跨页主流程？** → `Yes` 进 **L3 全量转轨**
2. **是否推翻了当前页面的核心业务对象、核心状态机或主任务闭环？** → `Yes` 进 **L3 全量转轨**
3. **虽在单页/单模块内，但存在 ≥2 种截然不同的交互/信息架构走法需用户拍板（非唯一标准规范解）？** → `Yes` 进 **L2.5 轻量转轨**（带《转轨诊断交接单》直入 `1.4` 局部双方案草图 → 选定后增量回写原工程）
4. **是否涉及区块重排、标准容器升级（平铺筛选→`IxProSearch` / 超长弹窗→`720px+` 抽屉）、单图换型、详情去套卡或补标准 `PAT-*` 能力？** → `Yes` 进 **L2 区块升维**（直改出结果 + 附 1 条备选思路）
5. **以上皆否（仅间距、对齐、截断、配色、文案、单组件硬指标或单控件交互态）？** → 进 **L1 像素与组件微雕**（直改出结果）

---

## 三、6 大意图维度 → 全仓唯一真源路由表

先识别物理病因所属的意图维度，直接按表路由对应真源（**不凭记忆臆造数值**）：

| 意图维度 | 典型吐槽 / 截图信号 | 形态决策真源（`D-01~12`） | 复合模式标杆（`PAT-*` · `pat-ref.js --spec`） | 视觉 / 组件 / 可视化 / 动效唯一真源 | 常见档位 |
| :--- | :--- | :--- | :--- | :--- | :---: |
| **① 空间、容器与信息密度** | 太挤 / 太散 / 空洞撑开 / 套娃边框 / 控件笨重 / 抽屉太碎 / 大图压住 KPI / 首屏看不见表格 / 弹窗塞不下 | `D-01`（信息架构）<br>`D-02`（容器与抽屉 `720~1200px`）<br>`D-03`（密度与分组）<br>`D-12`（页面版式与首屏预算） | `PAT-MASTER-DETAIL`<br>`PAT-CARD-TASK`<br>`PAT-FORM-ANCHOR`<br>`PAT-RULE-ALERT` | • [`tokens-cheatsheet.md`](../../03-design-assets/tokens-cheatsheet.md)（8px 网格 + 详情类 `8px/2px` 专项覆盖）<br>• [`00-foundation/README.md`](../../03-design-assets/visual-styles/00-foundation/README.md)（三层微底色去框线 + 详情抽屉开放式禁套卡）<br>• [`01-page-types.md`](../../03-design-assets/page-templates/01-page-types.md) / [`comp-drawer.md`](../../03-design-assets/components/comp-drawer.md) | L1 / L2 |
| **② 视觉层级、色彩与焦点** | 土气 / 花哨 / 没重点 / 一坨黑字 / 颜色刺眼 / 头部与内容无层次 / AI 结论太假 | `D-01`（重点排序）<br>`D-04`（置信度表达）<br>`D-11`（可视化权重） | `PAT-AI-CONFIDENCE` | • [`00-foundation/README.md`](../../03-design-assets/visual-styles/00-foundation/README.md)（5 档场景基线 + 详情页头尾分治锁 `IxHeader` 与顶部概览）<br>• [`viz-overlay-tokens.json`](../../03-design-assets/visual-styles/00-foundation/viz-overlay-tokens.json)（柔和渐变、8 色数据序列与色板分层铁律）<br>• [`tokens-cheatsheet.md`](../../03-design-assets/tokens-cheatsheet.md)（5 档网安语义色三元组）<br>• [`design-typography.md`](../../03-design-assets/global-styles/design-typography.md)（`行高 = 字号 + 8px`） | L1 / L2 |
| **③ 数据可视化与图表升维** | 图表太丑 / 折线成刷子 / 缺 Tooltip / 看不出重点 / 文字堆砌想变图 / 关系图乱 / 悬浮没聚焦 | `D-08`（整页驾驶舱）<br>`D-11`（局部件选型与退化）<br>`D-12`（窄图合栏） | `PAT-AI-CONFIDENCE` | • [`CATALOG-VARIANT-INDEX.md`](../../03-design-assets/visual-styles/01-catalog/CATALOG-VARIANT-INDEX.md)（15 组 46 变体；`viz-ref.js --match` / `--embed --data` 直出）<br>• [`tools/viz-engine.js`](../../tools/viz-engine.js)（拓扑/桑基/瀑布精密算坐标）<br>• [`viz-overlay-tokens.json`](../../03-design-assets/visual-styles/00-foundation/viz-overlay-tokens.json)（`interactionStates` Hover 降噪 `0.18` + 点击锁定态）<br>• [`概念原型视觉与可视化配方.md`](../../01-system-solution-design/①需求理解与分析/概念原型视觉与可视化配方.md)（1 对 N 视觉形态矩阵） | **L2 主战场** |
| **④ 表格、筛选、表单与标准组件** | 表格滚丢列 / 数字对不齐 / 筛选栏挤爆 / 按钮位置错 / 组件长相各异 / 导入导出难用 / 条件录入乱 | `D-03`（表格冻结/列序）<br>`D-07`（表单控件/校验）<br>`D-09`（筛选壳/时间件）<br>`D-10`（操作入口/批量） | `PAT-TABLE-PRO`<br>`PAT-FILTER-BAR`<br>`PAT-TIME-RANGE`<br>`PAT-SPL-SEARCH`<br>`PAT-COND-BUILDER`<br>`PAT-PICKER-MASS`<br>`PAT-MULTILINE-IP`<br>`PAT-FEAT-*`（6 项标准能力） | • [`idux-vue2-registry.md`](../../03-design-assets/components/idux-vue2-registry.md)（171 真实导出含 `IxHeader` + A/B/C 分层铁律）<br>• [`idux-component-map.md`](../../03-design-assets/components/idux-component-map.md)<br>• [`comp-table.md`](../../03-design-assets/components/comp-table.md) / [`comp-date-picker.md`](../../03-design-assets/components/comp-date-picker.md) / [`comp-pro-search.md`](../../03-design-assets/components/comp-pro-search.md) / [`comp-drawer.md`](../../03-design-assets/components/comp-drawer.md) / [`comp-modal.md`](../../03-design-assets/components/comp-modal.md) / [`design-form.md`](../../03-design-assets/components/design-form.md) | L1 / L2 |
| **⑤ 多状态并发、空态与图标噪音** | 图标乱变色 / 状态色泛滥 / 未读红点太吵 / 禁用像死机 / 空态裸奔 / 批量黑盒无失败明细 | `D-04`（五类空态/进度/部分失败）<br>`D-05`（无权限隐藏或置灰+Tooltip）<br>`D-07`（禁用 vs 隐藏） | `PAT-STATES-6`<br>`PAT-TASK-BELL` | • [`patterns/05-state-patterns.md`](../../03-design-assets/patterns/05-state-patterns.md)<br>• [`tokens-cheatsheet.md`](../../03-design-assets/tokens-cheatsheet.md)（柔和状态三元组与对比度）<br>• [`comp-tag.md`](../../03-design-assets/components/comp-tag.md) | L1 / L2 |
| **⑥ 交互反馈、防错、动效与文案** | 点击没反应 / 报错是错误码 / 高危怕误删 / 关抽屉列表丢了 / 切 Tab 生硬 / 新建找不到刚建的项 | `D-04`（三阶状态机）<br>`D-05`（四档确认+标准文案+未保存拦截）<br>`D-06`（保上下文/退层刷新）<br>`D-10`（就地闭环/转后台） | `PAT-CONFIRM-TIER`<br>（`#POP / #STD / #IMPACT / #AUTH`）<br>`PAT-TASK-BELL` | • [`design-motion.md`](../../03-design-assets/global-styles/design-motion.md)（`150 / 220 / 280ms` 三档动效）<br>• [`patterns/04-interaction-patterns.md`](../../03-design-assets/patterns/04-interaction-patterns.md)（四档确认、引用冲突与批量跳过）<br>• [`patterns/06-copywriting-terminology.md`](../../03-design-assets/patterns/06-copywriting-terminology.md)<br>• [`comp-alert.md`](../../03-design-assets/components/comp-alert.md) / [`comp-modal.md`](../../03-design-assets/components/comp-modal.md) | L1 / L2 |

---

## 四、通用设计经验（`D-01~12`）联动、产线开关与未命中四层兜底

1. **精准查域（复用主线桥协议）**：涉及形态选择（冻结哪列、平铺还是 Tab、弹窗还是 `720px+` 抽屉、筛选怎么收折、纵向金字塔位次、选什么图表）时，直接按 [`横向库承接与场景拆解桥协议.md`](../../04-workflows-and-cases/横向库承接与场景拆解桥协议.md) Step 2.5 特征物检测表定位主域与连带域，取 `D0x-EPxx`（带档位），再按其路由的唯一资产 ID（`PAT-*#VARIANT` / `VIZ2-*#VARIANT` / `Ix*`）取料；
2. **产线兼容开关（`PL-*`）**：默认一律执行**通用现代最佳实践**；**仅当用户或存量代码明确归属 SASE / XDR / aES 特定产线时**，叠加读取 [`product-lines-knowledge/<产线>/profile.md`](../../03-design-assets/product-lines-knowledge/) 做局部产线习惯对齐；
3. **可信度裁决（避免机械套用）**：遵循 [`2.0`](../../01-system-solution-design/②设计思考与决策/2.0-设计决策总览与调度.md) §4.4 规则——若某条旧经验与新业务范式或当前项目架构冲突，允许显式标注 `D0x-OVERRIDE` 放弃并说明一句理由；
4. **未命中 `D-01~12` 时的四层兜底链（绝不降级成朴素糙样式）**：
   - **层 1 · 场景基线与形态文法**：按 `00-foundation` 5 档基线 + `概念原型视觉与可视化配方` 1 对 N 矩阵自由创造视觉编排（`REF` 创新轨）；
   - **层 2 · 第一性推导**：走 [`经验未命中处理协议.md`](../../04-workflows-and-cases/经验未命中处理协议.md) 精简五步（谁用 → 在哪步用 → 最怕什么错 → 最小认知成本形态 → 边界态），回执如实标「业务独立推导」，严禁乱贴无关 `D0x-EPxx`；
   - **层 3 · 视觉与可用性底线**：用 [`b.2`](b.2-界面体验与可用性.md) 的「视觉三准则（轻量 / 简约 / 清晰）」与「尼尔森 10 原则」双把关；
   - **层 4 · 硬指标真源**：色板、字阶、间距、圆角、组件硬指标与动效 100% 落回 `03-design-assets/`。
