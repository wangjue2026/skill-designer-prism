# 复合业务模式与标杆资产总索引 (`PATTERN-INDEX`)

> 🎯 **定位**：本目录是 `03-design-assets/` 的 **L3 复合业务标杆层**（与 `visual-styles/01-catalog/CATALOG-VARIANT-INDEX.md` 对称），专门沉淀经过质量评估与最佳体验收敛（每场景 **1~2 种最优形态**）的跨产品复合交互与业务模式真源。
> 🔗 **双库分工**：
> - **何时选哪个（`When & Why`）**：由 [`01-system-solution-design/②设计思考与决策/通用设计决策/`](../../01-system-solution-design/②设计思考与决策/通用设计决策/00-索引与决策域.md) 的 `D-01 ~ D-12` 负责精准路由；
> - **选中后长什么样（`What & How`）**：唯一认本目录 `PAT-*` 标杆资产、[`components/`](../components/)（`COMP-*`）、[`page-templates/`](../page-templates/01-page-types.md)（`TPL-*`）与 [`visual-styles/01-catalog/`](../visual-styles/01-catalog/CATALOG-VARIANT-INDEX.md)（`VIZ2-*`）。
> 🖼️ **本地画廊预览**：[`pattern-gallery.html`](pattern-gallery.html)（随 Phase 4 分批重绘持续注入高保真 HTML 预览真源）。

---

## 一、已入册标准业务能力模式（`06-standard-features/` · 原 `feature/` 合并统一）

| 精确资产 ID | 名称 | 适用场景（何时选它） | 关键形态与变体 | 规范文件 | 状态 |
| :--- | :--- | :--- | :--- | :--- | :---: |
| **`PAT-FEAT-IMPORT`** | 批量导入流程套件 | 资产/策略/对象批量上传、模板下载、冲突策略、错误行在线修正与部分失败结果 | `#CONFIG` / `#PROGRESS` / `#ERROR-EDIT` / `#RESULT` | [`import.md`](06-standard-features/import.md) · [`preview.html`](06-standard-features/import.preview.html) | ✅ 规范与高保真已入库 |
| **`PAT-FEAT-EXPORT`** | 数据导出套件（已对齐三档口径） | 表格全量/筛选/选中导出；含中小表直出、字段选择+后台通知、超量前置拦截 | `#QUICK`（气泡直出）/ `#ASYNC`（字段弹窗+后台下载）/ `#INTERCEPT` | [`export.md`](06-standard-features/export.md) · [`preview.html`](06-standard-features/export.preview.html) | ✅ 规范与高保真已入库 |
| **`PAT-FEAT-BATCH-EDIT`** | 批量编辑多属性套件 | 勾选多对象后批量改同一或多个字段（含属性级复选开关，未勾选不改） | `#MODAL` / `#DRAWER`（容器跟随新增形态） | [`batch-edit.md`](06-standard-features/batch-edit.md) · [`preview.html`](06-standard-features/batch-edit.preview.html) | ✅ 规范与高保真已入库 |
| **`PAT-FEAT-EXEC-CYCLE`** | 执行周期配置控件组 | 任务/策略定时触发频率（每天 / 每周 / 每月 + 执行时刻联动） | `#DEFAULT` | [`execution-cycle.md`](06-standard-features/execution-cycle.md) · [`preview.html`](06-standard-features/execution-cycle.preview.html) | ✅ 规范与高保真已入库 |
| **`PAT-FEAT-PRIORITY`** | 策略/规则优先级配置 | 新增/移动策略时指定“位于目标策略之前/之后”的组合控件 | `#INLINE` / `#MOVE-MODAL` | [`priority-configuration.md`](06-standard-features/priority-configuration.md) · [`preview.html`](06-standard-features/priority-configuration.preview.html) | ✅ 规范与高保真已入库 |
| **`PAT-FEAT-TAG`** | 标签配置与标签管理 | 对象打标/新建标签 + 独立标签台账与引用次数维护双入口联动 | `#ASSIGN` / `#MANAGE` | [`tag-management.md`](06-standard-features/tag-management.md) · [`preview.html`](06-standard-features/tag-management.preview.html) | ✅ 规范与高保真已入库 |

---

## 二、规划中的高体验复合模式标杆（`01~05` · 过渡期挂正式 ID，Phase 4 按批次重绘 HTML 真源）

> 📌 **过渡期使用口径（已冻结）**：在标为 `🚧 待重绘（过渡期）` 的资产完成 Phase 4 高保真 HTML 重绘前，Part2 仍使用正式 `PAT-*` ID 路由，落地时遵循下表「过渡期临时底座」及 `tokens-cheatsheet.md` / `.wf-*` 原语规范；一旦重绘定稿入库，无缝升级为高保真标杆。

### 01 · 表格与列表复合模式（`01-table-and-list/`）

| 精确资产 ID | 名称 | 上游决策路由 | 拟收敛形态（1~2 种最优） | 过渡期临时底座 | 阶段状态 |
| :--- | :--- | :---: | :--- | :--- | :---: |
| **`PAT-TABLE-PRO`** | 现代高密 B 端台账标杆（排序/冻结/列设置 `⋯`/行内快捷编辑与微件） | `D02-EP01` / `D03` / `D10-EP01` | `#MANAGE`（管理台账）/ `#ANALYZE`（研判台账） | [`spec.md`](01-table-and-list/PAT-TABLE-PRO/spec.md) · [`preview.html`](01-table-and-list/PAT-TABLE-PRO/preview.html) | ✅ 高保真标杆已入库（Batch P1） |
| **`PAT-CARD-TASK`** | 单列任务卡片流（字段不对称台账：左属性 + 中成对指标 + 右状态与动作） | `D02-EP01 ⑥` / `D03-EP08` | `#DEFAULT`（常规卡）/ `#COLLAPSIBLE`（卡头可折叠） | [`spec.md`](01-table-and-list/PAT-CARD-TASK/spec.md) · [`preview.html`](01-table-and-list/PAT-CARD-TASK/preview.html) | ✅ 高保真标杆已入库（Batch P2） |
| **`PAT-MASTER-DETAIL`** | 主从同屏分屏页（左对象清单 ‖ 右独立滚动明细表） | `D01-EP03` / `D02-EP04` / `D03-EP04` | `#DEFAULT`（左清单 320~360px ‖ 右表） | [`spec.md`](01-table-and-list/PAT-MASTER-DETAIL/spec.md) | 🟡 T2 轻规范已入库 |

### 02 · 检索与筛选复合模式（`02-filter-and-search/`）

| 精确资产 ID | 名称 | 上游决策路由 | 拟收敛形态（1~2 种最优） | 过渡期临时底座 | 阶段状态 |
| :--- | :--- | :---: | :--- | :--- | :---: |
| **`PAT-FILTER-BAR`** | 列表工具栏筛选区组合（左动作 ‖ 右筛选 / 已选回显与重置） | `D09-EP01/02/07` / `D12-EP03` | `#INLINE`（≤4 项平铺）/ `#PROSEARCH`（>4 项复合搜索） | [`spec.md`](02-filter-and-search/PAT-FILTER-BAR/spec.md) · [`preview.html`](02-filter-and-search/PAT-FILTER-BAR/preview.html) | ✅ 高保真标杆已入库（Batch P2） |
| **`PAT-TIME-RANGE`** | 时间 / 日期 / 时间段 / 时刻复合筛选控件 | `D09-EP10`（母尺 ⑫） | `#RANGE-COMBO`（左快捷 + 右绝对区间）/ `#DATETIME`（单点时刻） | [`spec.md`](02-filter-and-search/PAT-TIME-RANGE/spec.md) · [`preview.html`](02-filter-and-search/PAT-TIME-RANGE/preview.html) | ✅ 高保真标杆已入库（Batch P2） |
| **`PAT-SPL-SEARCH`** | 专业研判双态检索栏（简易点选 + SPL/表达式 + 收藏视图） | `D09-EP04/05` | `#DUAL`（简易/表达式切换 + 视图收藏） | [`spec.md`](02-filter-and-search/PAT-SPL-SEARCH/spec.md) · [`preview.html`](02-filter-and-search/PAT-SPL-SEARCH/preview.html) | ✅ 高保真标杆已入库（Batch P2） |

### 03 · 表单与选择器复合模式（`03-form-and-selector/`）

| 精确资产 ID | 名称 | 上游决策路由 | 拟收敛形态（1~2 种最优） | 过渡期临时底座 | 阶段状态 |
| :--- | :--- | :---: | :--- | :--- | :---: |
| **`PAT-COND-BUILDER`** | 条件 / 规则组合录入件 | `D02-EP05` / `D07-EP03` | `#INLINE`（扁平横排条件行）/ `#NESTED`（可嵌套且/或分组树） | [`spec.md`](03-form-and-selector/PAT-COND-BUILDER/spec.md) · [`preview.html`](03-form-and-selector/PAT-COND-BUILDER/preview.html) | ✅ 高保真标杆已入库（Batch P1） |
| **`PAT-PICKER-MASS`** | 海量对象选择器（千级~万级多维筛选与混选） | `D02-EP02` / `D07-EP02` | `#MODAL-LIST`（弹窗列表选择）/ `#TRANSFER`（双/三栏穿梭器） | [`spec.md`](03-form-and-selector/PAT-PICKER-MASS/spec.md) · [`preview.html`](03-form-and-selector/PAT-PICKER-MASS/preview.html) | ✅ 高保真标杆已入库（Batch P2） |
| **`PAT-FORM-ANCHOR`** | 长表单左侧锚点导航 & 高级设置默认折叠区 | `D03-EP10/11` | `#ANCHOR`（左 140px 目录 + 右分区）/ `#ADV-COLLAPSE`（带非默认状态摘要） | [`spec.md`](03-form-and-selector/PAT-FORM-ANCHOR/spec.md) | 🟡 T2 轻规范已入库 |
| **`PAT-MULTILINE-IP`** | 多值批量自由文本录入（逐行 IP/网段 + `#对象组#` 引用 + 行校验） | `D07-EP05` | `#DEFAULT` | [`spec.md`](03-form-and-selector/PAT-MULTILINE-IP/spec.md) | 🟡 T2 轻规范已入库 |

### 04 · 反馈、防错与状态复合模式（`04-feedback-and-confirm/`）

| 精确资产 ID | 名称 | 上游决策路由 | 拟收敛形态（1~2 种最优） | 过渡期临时底座 | 阶段状态 |
| :--- | :--- | :---: | :--- | :--- | :---: |
| **`PAT-CONFIRM-TIER`** | 四档分级破坏性确认与影响面试算弹窗 | `D05-EP01/03/04` | `#POP`（气泡）/ `#STD`（回显对象+数）/ `#IMPACT`（影响面清单+输入确认）/ `#AUTH`（高危鉴权） | [`spec.md`](04-feedback-and-confirm/PAT-CONFIRM-TIER/spec.md) · [`preview.html`](04-feedback-and-confirm/PAT-CONFIRM-TIER/preview.html) | ✅ 高保真标杆已入库（Batch P1） |
| **`PAT-STATES-6`** | 批量部分成功清单 & 六态标准化占位套件 | `D04-EP01~03` / `D05-EP02` | `#PARTIAL-FAIL`（成功/跳过清单）/ `#SKELETON` / `#EMPTY-INIT` / `#EMPTY-FILTER` / `#ERROR-RETRY` / `#NO-AUTH` | [`spec.md`](04-feedback-and-confirm/PAT-STATES-6/spec.md) · [`preview.html`](04-feedback-and-confirm/PAT-STATES-6/preview.html) | ✅ 高保真标杆已入库（Batch P1） |

### 05 · 异步任务与 AI 可信度模式（`05-async-and-ai-trust/`）

| 精确资产 ID | 名称 | 上游决策路由 | 拟收敛形态（1~2 种最优） | 过渡期临时底座 | 阶段状态 |
| :--- | :--- | :---: | :--- | :--- | :---: |
| **`PAT-TASK-BELL`** | 后台异步任务回看（通知中心铃铛弹窗 & 轻量进度条） | `D10-EP03/07` / `D04` | `#BELL-POPOVER`（铃铛消息+下载）/ `#TASK-DRAWER`（任务进度面板） | [`spec.md`](05-async-and-ai-trust/PAT-TASK-BELL/spec.md) · [`preview.html`](05-async-and-ai-trust/PAT-TASK-BELL/preview.html) | ✅ 高保真标杆已入库（Batch P2） |
| **`PAT-AI-CONFIDENCE`** | AI/排障可信度降级与证据完整度表达块 | `D04`（置信度/缺失度） | `#CONFIDENCE`（把握度 + 低阈值降级候选）/ `#COMPLETENESS`（证据齐全度 `4/5` + 未采/排除区分） | [`spec.md`](05-async-and-ai-trust/PAT-AI-CONFIDENCE/spec.md) · [`preview.html`](05-async-and-ai-trust/PAT-AI-CONFIDENCE/preview.html) | ✅ 高保真标杆已入库（Batch P2） |
| **`PAT-RULE-ALERT`** | 业务判定口径 / 聚合规则前置披露条 | `D02-EP06` | `#COMPACT`（单行常驻 + 展开详情） | [`spec.md`](05-async-and-ai-trust/PAT-RULE-ALERT/spec.md) | 🟡 T2 轻规范已入库 |
