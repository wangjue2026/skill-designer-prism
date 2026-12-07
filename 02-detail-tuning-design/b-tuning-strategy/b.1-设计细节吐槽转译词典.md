# 微观细节转译与全仓真源路由表 (Detail Tuning Router · v2.0)

> 💡 **中枢定位（v2.0 瘦身升级）**：
> 本文档负责在局部调优阶段完成 **「口语吐槽 → 真实病因穿透 → L1/L2 分级 → 全仓唯一真源路由」**。
> **零硬编码铁律**：本文档**不再写死任何过时的 CSS / Tailwind / 色值片段**，所有像素尺寸、色板、组件形态、可视化样板与动效一律动态指向全仓唯一真源（`03-design-assets/`、`D-01~11`、`tools/viz-engine.js`），根治跨赛道口径打架。

---

## 一、转译心法：三层穿透，不“按字面头痛医头”

```text
┌────────────────────────────────────────────────────────────────────────┐
│ 1. 表象层 (Symptom)   : 规划口语吐槽或截图批注（如：“这个表格太乱 / 抽屉好碎”）│
│         ↓ 语义转译与同理心还原                                         │
│ 2. 意图层 (Intent)    : 用户在当下任务中的受挫点（视线无锚点、层级过重、找重点累）│
│         ↓ 专业设计归因与资产定位                                       │
│ 3. 物理层 (Root Cause): 真实 DOM/布局/视觉/交互病因 → 路由全仓唯一真源修复 │
└────────────────────────────────────────────────────────────────────────┘
```

- **铁律**：绝不按字面意思机械改（如“太挤”≠“把字号调小”），必须先穿透到物理病因，再路由真源对症施策。

---

## 二、转轨红线与 L1 / L2 / L3 三级分流（下笔前静默判定）

> **赛道判定只看“问题范围”，不看“是不是截图”**：截图指出局部问题依然走本调优线；只有触碰以下转轨红线（需要重新进行业务需求理解与分析）才升档至 [`01-system-solution-design/`](../../01-system-solution-design/)（权威红线见 [`triage-rules.md`](../../00-triage-and-routing/triage-rules.md)）。

1. **L3 · 转轨红线（满足任一条即停下提示转轨）**：
   - **结构蔓延**：改动牵动多个模块或页面骨架，不重做信息架构无法自洽；
   - **流程重塑**：需新增页面状态、多步向导或改变用户主任务链路；
   - **认知推翻**：现有页面范式与业务本质完全错位，需重做需求理解。
2. **L1 · 像素与组件微雕**（直接改代码出结果）：
   - 间距、对齐、截断、对比度、按钮层级、状态三元组、报错文案、单个组件硬指标与微动效。
3. **L2 · 局部区块 / 单页视觉升维**（**核心增量能力**，先直接改出高质感结果再附精简思路与备选方向）：
   - **不改业务主流程与页面大骨架**，但重构目标区块的视觉层次、信息组织或可视化表达（如：详情页头部以下重排、抽屉去套卡开放式改造、列表顶部概览区升级、大段文字转结构化 AI 洞察卡、统计图表/关系图重构）。

---

## 三、6 大意图维度 → 全仓唯一真源路由表

先识别物理病因所属的意图维度，直接按表路由对应真源（**不凭记忆臆造数值**）：

| 意图维度 | 典型吐槽 / 截图信号 | 形态决策真源（`D-01~12`） | 视觉 / 组件 / 可视化 / 动效唯一真源 | 常见档位 |
| :--- | :--- | :--- | :--- | :---: |
| **① 空间、容器与信息密度** | 太挤 / 太散 / 空洞撑开 / 套娃边框 / 控件笨重 / 抽屉太碎 / 大图压住KPI / 首屏看不见表格 | `D-01`（信息架构）<br>`D-02`（分组/Tab）<br>`D-03`（密度）<br>`D-12`（页面版式与合栏） | • [`tokens-cheatsheet.md`](../../03-design-assets/tokens-cheatsheet.md)（8px 网格 + 详情类 `8px/2px` 专项覆盖）<br>• [`00-foundation/README.md`](../../03-design-assets/visual-styles/00-foundation/README.md)（三层微底色去框线 + 抽屉开放式禁套卡）<br>• [`01-page-types.md`](../../03-design-assets/page-templates/01-page-types.md) | L1 / L2 |
| **② 视觉层级、色彩与焦点** | 土气 / 花哨 / 没重点 / 一坨黑字 / 颜色刺眼 / 头部与内容无层次 | `D-01`（重点排序）<br>`D-11`（可视化权重） | • [`00-foundation/README.md`](../../03-design-assets/visual-styles/00-foundation/README.md)（5 档场景基线 + 详情页头尾分治）<br>• [`viz-overlay-tokens.json`](../../03-design-assets/visual-styles/00-foundation/viz-overlay-tokens.json)（柔和渐变与 8 色数据序列）<br>• [`tokens-cheatsheet.md`](../../03-design-assets/tokens-cheatsheet.md)（5 档网安语义色与三元组）<br>• [`design-typography.md`](../../03-design-assets/global-styles/design-typography.md)（字阶与 `字号+8px` 行高） | L1 / L2 |
| **③ 数据可视化与图表升维** | 图表太丑 / 折线成刷子 / 缺 Tooltip / 看不出重点 / 文字堆砌想变图 / 关系图乱 | `D-11`（可视化件选型与还原） | • [`visual-styles/01-catalog/`](../../03-design-assets/visual-styles/README.md)（12 组标杆件，Demo 可走 `viz-ref.js` 抽码）<br>• [`tools/viz-engine.js`](../../tools/viz-engine.js)（拓扑/桑基/瀑布精密算坐标）<br>• [`00-foundation/README.md`](../../03-design-assets/visual-styles/00-foundation/README.md)（Hover 降噪与通用五态）<br>• [`概念原型视觉与可视化配方.md`](../../01-system-solution-design/①需求理解与分析/概念原型视觉与可视化配方.md)（1 对 N 视觉形态矩阵） | **L2 主战场** |
| **④ 表格、筛选与标准组件** | 表格滚丢列 / 数字对不齐 / 筛选栏乱 / 按钮位置错 / 组件长相各异 | `D-03`（表格与冻结）<br>`D-07`（表单显隐）<br>`D-08` / `D-09`（筛选查询） | • [`idux-component-map.md`](../../03-design-assets/components/idux-component-map.md)（含标题栏 `IxHead` 等真实组件映射）<br>• [`comp-table.md`](../../03-design-assets/components/comp-table.md) / [`comp-date-picker.md`](../../03-design-assets/components/comp-date-picker.md) / [`comp-pro-search.md`](../../03-design-assets/components/comp-pro-search.md)<br>• [`comp-drawer.md`](../../03-design-assets/components/comp-drawer.md) / [`comp-modal.md`](../../03-design-assets/components/comp-modal.md) / [`design-form.md`](../../03-design-assets/components/design-form.md) | L1 / L2 |
| **⑤ 多状态并发与图标噪音** | 图标乱变色 / 状态色泛滥 / 未读红点太吵 / 禁用像死机 | `D-04`（状态反馈）<br>`D-07`（禁用与隐藏） | • [`patterns/05-state-patterns.md`](../../03-design-assets/patterns/05-state-patterns.md)<br>• [`tokens-cheatsheet.md`](../../03-design-assets/tokens-cheatsheet.md)（柔和状态三元组与对比度）<br>• [`comp-tag.md`](../../03-design-assets/components/comp-tag.md) | L1 |
| **⑥ 交互反馈、动效与文案** | 点击没反应 / 报错是错误码 / 高危怕误删 / 跳转断心流 / 切 Tab 生硬 | `D-04`（三阶状态机）<br>`D-05`（高危防错）<br>`D-10`（操作入口就地闭环） | • [`design-motion.md`](../../03-design-assets/global-styles/design-motion.md)（150/220/280ms 动效）<br>• [`patterns/04-interaction-patterns.md`](../../03-design-assets/patterns/04-interaction-patterns.md) / [`06-copywriting-terminology.md`](../../03-design-assets/patterns/06-copywriting-terminology.md)<br>• [`comp-alert.md`](../../03-design-assets/components/comp-alert.md) | L1 |

---

## 四、通用设计经验（`D-01~11`）联动与未命中四层兜底

1. **精准查域（复用主线桥协议）**：涉及形态选择（冻结哪列、平铺还是 Tab、弹窗还是抽屉、筛选怎么收折、选什么图表）时，直接按 [`横向库承接与场景拆解桥协议.md`](../../04-workflows-and-cases/横向库承接与场景拆解桥协议.md) Step 2.5 特征物检测表定位主域与连带域，取 `D0x-EPxx`（带档位）；
2. **可信度裁决（避免机械套用）**：遵循 `2.0` §4.4 的 A/B/C 可信度分级——若某条旧经验与新业务范式冲突，允许显式标注 `D0x-OVERRIDE` 放弃并说明一句理由；
3. **未命中 `D-01~11` 时的四层兜底链（绝不降级成朴素糙样式）**：
   - **层 1 · 场景基线与形态文法**：按 `00-foundation` 5 档基线 + `概念原型视觉与可视化配方` 1 对 N 矩阵自由创造视觉编排（`REF` 创新轨）；
   - **层 2 · 第一性推导**：走 [`经验未命中处理协议.md`](../../04-workflows-and-cases/经验未命中处理协议.md) 精简五步（谁用 → 在哪步用 → 最怕什么错 → 最小认知成本形态 → 边界态），回执如实标「业务独立推导」，严禁乱贴无关 `D0x-EPxx`；
   - **层 3 · 视觉与可用性底线**：用 [`b.2`](b.2-界面体验与可用性.md) 的「视觉三准则（轻量 / 简约 / 清晰）」与「尼尔森 10 原则」双把关；
   - **层 4 · 硬指标真源**：色板、字阶、间距、圆角、组件硬指标与动效 100% 落回 `03-design-assets/`。
