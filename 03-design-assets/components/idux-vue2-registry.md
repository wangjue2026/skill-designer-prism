# IDUX-Vue2 真实组件全量导出清单与设计资产映射真源 (`idux-vue2-registry`)

> 🎯 **定位**：本文件为 **Frieren Design 平台（Vue 2 + IDUX 工程底座）** 的真实组件导出唯一真源。
> 当在 Frieren 平台执行 **Part 2（《设计说明书》）** 时，必须按本表将设计语义、原子规范、`PAT-*` 复合标杆与 `VIZ2-*` 可视化件精确映射到**真实可 `import` 的 IDUX 导出组件名与所属包**，直接供给 Part 3 编码落地，彻底消灭“杜撰组件名”与“设计与研发命名脱节”。
>
> ⚠️ **重点命名纠正**：设计文档历史中曾写作 `IxHead`（页面标题栏），其在 `@idux-vue2/components` 中的真实导出名为 **`IxHeader`**；凡在 Frieren 平台交付的《设计说明书》组件映射与引用清单中一律以本表真实导出名为准。

---

## 一、全量真实导出清单（按包分类 · 共 171 个组件导出 + 22 个 CDK 模块）

### 1. `@idux-vue2/components`（基础组件，68 个模块 / 124 个导出组件名）

- **通用与基础**：`IxButton`、`IxButtonGroup`、`IxIcon`、`IxText`、`IxDivider`、`IxSpace`、`IxSpaceItem`、`IxAffix`、`IxWatermark`、`IxAlert`、`IxControlTrigger`、`IxControlTriggerOverlay`
- **布局**：`IxLayout`、`IxLayoutHeader`、`IxLayoutSider`、`IxLayoutContent`、`IxLayoutFooter`、`IxLayoutSiderTrigger`、`IxRow`、`IxCol`、`IxHeader`
- **导航**：`IxAnchor`、`IxAnchorLink`、`IxBreadcrumb`、`IxBreadcrumbItem`、`IxDropdown`、`IxMenu`、`IxMenuDivider`、`IxMenuItem`、`IxMenuItemGroup`、`IxMenuSub`、`IxPagination`、`IxStepper`、`IxStepperItem`、`IxTabs`、`IxTab`、`IxBackTop`
- **数据录入**：`IxForm`、`IxFormItem`、`IxFormWrapper`、`IxInput`、`IxInputNumber`、`IxTextarea`、`IxSelect`、`IxSelectPanel`、`IxSelectOption`、`IxSelectOptionGroup`、`IxSelectOptionDesc`、`IxSelector`、`IxCascader`、`IxCascaderPanel`、`IxCheckbox`、`IxCheckboxGroup`、`IxRadio`、`IxRadioGroup`、`IxSwitch`、`IxSlider`、`IxRate`、`IxDatePicker`、`IxDatePanel`、`IxDateRangePicker`、`IxDateRangePanel`、`IxTimePicker`、`IxTimeRangePicker`、`IxTreeSelect`、`IxTree`、`IxTransfer`、`IxTransferList`、`IxUpload`、`IxUploadFiles`、`IxColorPicker`、`IxColorPickerPanel`、`IxColorPickerTrigger`、`IxColorPickerIndicator`、`IxColorPickerPalette`、`IxColorPickerEditor`、`IxColorPickerPresets`
- **数据展示**：`IxTable`、`IxTableColumn`、`IxTableFilterableConsumer`、`IxTablePaginationConsumer`、`IxTableSelectableConsumer`、`IxTableSortableConsumer`、`IxCard`、`IxCardGrid`、`IxList`、`IxListItem`、`IxComment`、`IxBadge`、`IxAvatar`、`IxImage`、`IxImageViewer`、`IxCarousel`、`IxCollapse`、`IxCollapsePanel`、`IxDesc`、`IxDescItem`、`IxEmpty`、`IxProgress`、`IxResult`、`IxSkeleton`、`IxSpin`、`IxSpinProvider`、`IxStatistic`、`IxTimeline`、`IxTimelineItem`、`IxTag`、`IxTagGroup`
- **反馈与浮层**：`IxTooltip`、`IxTooltipProvider`、`IxPopover`、`IxPopoverProvider`、`IxPopconfirm`、`IxModal`、`IxModalProvider`、`IxDrawer`、`IxDrawerProvider`、`IxMessage`、`IxMessageProvider`、`IxNotification`、`IxNotificationProvider`、`IxLoadingBarProvider`、`IxTour`、`IxThemeProvider`
- *非组件模块*：`config`、`locales`、`theme`、`utils`、`version`

### 2. `@idux-vue2/pro`（Pro 业务组件，14 个模块 / 36 个导出）

- **表格**：`IxProTable`、`IxProTableLayoutTool`（列设置）、`IxProTableConsumer`、`IxProTableRowEditButton`、`IxProTableRowSaveButton`、`IxProTableRowCancelButton`、`IxProTableEditableActions`（行内编辑）
- **表单**：`IxProForm`、`IxProFormItem`、`IxProFormGroup`、`IxProFormList`、`IxProFormCard`、`IxProFormDependency`（条件联动）、`IxProFormModal`、`IxProFormDrawer`、`IxProFormStepper`、`IxProFormStepperItem`、`IxProFormDeprecated`
- **搜索**：`IxProSearch`、`IxProSearchShortcut`（常用/收藏快捷视图）、`IxProSearchQuickSelectItem`
- **布局**：`IxProLayout`、`IxProLayoutSiderTrigger`
- **锚点**：`IxProAnchor`、`IxProAnchorItem`、`IxProAnchorLink`、`IxProAnchorList`、`IxProAnchorMenu`
- **描述**：`IxProDesc`、`IxProDescItem`
- **其他**：`IxProTagSelect`、`IxProTextarea`、`IxProTransfer`、`IxProTransferConsumer`、`IxProTree`、`IxValueType`

### 3. `@idux/charts`（图表组件，11 个）

- `IxChart`、`IxBarChart`、`IxAreaChart`、`IxLineChart`、`IxRadarChart`、`IxWordCloudChart`、`IxBulletChart`、`IxGaugeChart`、`IxLiquidFillChart`、`IxMapChart`、`IxPieChart`

### 4. `@idux-vue2/cdk`（无头能力模块，22 个，非组件）

- `a11y`、`auto-width`、`breakpoint`、`click-outside`、`clipboard`、`directive`、`dnd`、`drag-drop`、`forms`、`fragment`、`platform`、`popper`、`portal`、`render-helper`、`request`、`resize`、`scroll`、`teleport`、`theme`、`utils`、`vue`、`vue-test-utils`

> 💡 **说明**：部分子组件（如 `IxTable*Consumer`、`IxColorPicker*` 内部面板、`IxProFormDeprecated`）属内部配套导出，业务中按需使用；如需查某组件具体 Props / Events / Slots，按平台 `idux-vue2` 技能查真实 API。

---

## 二、复合标杆 (`PAT-*`) 与可视化件 (`VIZ2-*`) ➔ 真实 IDUX 候选参考池（按 Part 1 实况评判）

> 🛑 **A / B / C 三类分层映射铁律（同名基础件直映，重型件审慎评判，可视化默认不硬套！）**：
> - **🟢 A 类 · 基础同名语义组件（安全直映）**：`comp-*` 与 `@idux-vue2/components` 同名基础原子组件（`IxButton`、`IxInput`、`IxSelect`、`IxDatePicker / IxDateRangePicker`、`IxModal`、`IxDrawer`、`IxTabs`、`IxTag`、`IxPagination`、`IxAlert`、`IxMessage`、`IxHeader`、`IxTable` 等）天然 1:1 对应，可直接精确映射，风险极低；
> - **🟠 B 类 · 页面模板壳 & `@idux-vue2/pro` 重型高级组件（必须先审 Part 1 实况，严禁盲目强套！）**：如 `IxProLayout`、`IxProForm*`、`IxProSearch`、`IxProTransfer`、`IxProAnchor` 及各类复合 `PAT-*` 组装——**只有当 Part 1 真实画布的大布局、槽位与交互完全落在该高级组件原生能力范围内时才选用**；一旦强套会破坏 Part 1 大布局或压丑视觉效果，**一律降级为「自定义 Flex/Grid 布局或业务封装 + 内部调用 A 类基础原子组件」**，绝不削足适履；
> - **🔵 C 类 · 全部可视化件（`VIZ2-*` / `REF` · 默认不映射 IDUX，严禁硬套！）**：绝大多数可视化形态与 `@idux/charts` / `IxStatistic` 匹配不上，**默认直接按本技能 `01-catalog/`（`viz-ref.js` / `viz-engine.js`）或 Part 1 画布 + `viz-overlay-tokens.json` 独立定制封装**（内部仅小徽标/悬浮提示按需用 `IxTag / IxTooltip`）；**严禁硬套 `@idux/charts` 导致样式降级**（仅极简标准柱/折/环且视觉不降级时才可按需考虑）。

| 设计资产 ID | 变体 / 场景 | 候选 IDUX 参考组件池（按 Part 1 实况按需选用） | 所属包 | 默认策略（须结合 Part 1 评判） |
| :--- | :--- | :--- | :--- | :---: |
| **页面壳 / 导航** | `left-shaped` / `l-shaped` / 标题栏 | `IxProLayout` / `IxLayout`、`IxMenu`、`IxHeader`、`IxBreadcrumb` | `@idux-vue2/pro` + `components` | 按需直调（大布局不符时用自定义 Flex/Grid 壳） |
| **`PAT-TABLE-PRO`** | `#MANAGE` / `#ANALYZE` | `IxProTable`、`IxProTableLayoutTool`（≥6 列才用）、`IxProTableEditableActions`（仅行内编辑才用）、`IxPagination`、`IxTag`、`IxDropdown`、`IxSwitch` | `@idux-vue2/pro` + `components` | 按需直调 |
| **`PAT-CARD-TASK`** | `#DEFAULT` / `#COLLAPSIBLE` | `IxCard` / `IxList`、`IxCollapse`（仅需折叠）、`IxTag`、`IxButton`、`IxDropdown` | `@idux-vue2/components` | 评判后组合或定制封装（禁硬套毁卡片排版） |
| **`PAT-MASTER-DETAIL`** | `#DEFAULT` | `IxRow` / `IxCol`、`IxList`、`IxInput`、`IxProTable` | `@idux-vue2/components` + `pro` | 按需组合（左右比例以 Part 1 为准） |
| **`PAT-FILTER-BAR`** | `#INLINE` / `#PROSEARCH` | `#INLINE`: `IxSelect`、`IxInput`、`IxDateRangePicker`、`IxButton`<br>`#PROSEARCH`: `IxProSearch`、`IxProSearchShortcut`、`IxDateRangePicker` | `@idux-vue2/components` + `pro` | 按需直调 |
| **`PAT-TIME-RANGE`** | `#RANGE-COMBO` / `#DATETIME` | `#RANGE-COMBO`: `IxDateRangePicker`（配快捷预设）<br>`#DATETIME`: `IxDatePicker` / `IxTimePicker` | `@idux-vue2/components` | 按需直调 |
| **`PAT-SPL-SEARCH`** | `#DUAL` | `IxProSearch`、`IxProSearchShortcut`、`IxProTextarea`、`IxSwitch` | `@idux-vue2/pro` + `components` | 评判后组合封装 |
| **`PAT-COND-BUILDER`** | `#INLINE` / `#NESTED` | `IxProFormList`、`IxProFormDependency`、`IxSelect`、`IxInput`、`IxButton` | `@idux-vue2/pro` + `components` | 评判后组合封装（复杂嵌套可定制） |
| **`PAT-PICKER-MASS`** | `#MODAL-LIST` / `#TRANSFER` | `#MODAL-LIST`: `IxModal`、`IxProTree`、`IxProTable`<br>`#TRANSFER`: `IxProTransfer` | `@idux-vue2/pro` + `components` | 按需直调组合 |
| **`PAT-FORM-ANCHOR`** | `#ANCHOR` / `#ADV-COLLAPSE` | `#ANCHOR`: `IxProAnchor`、`IxProFormGroup`<br>`#ADV-COLLAPSE`: `IxCollapse`、`IxCollapsePanel` | `@idux-vue2/pro` + `components` | 按需直调组合 |
| **`PAT-MULTILINE-IP`** | `#DEFAULT` | `IxProTextarea`、`IxAlert` | `@idux-vue2/pro` + `components` | 按需直调 |
| **`PAT-CONFIRM-TIER`** | `#POP` / `#STD` / `#IMPACT` / `#AUTH` | `#POP`: `IxPopconfirm`<br>`#STD / #IMPACT / #AUTH`: `IxModal`、`IxAlert`、`IxInput`、`IxButton` | `@idux-vue2/components` | 按需直调组合 |
| **`PAT-STATES-6`** | 6 态 + 部分失败 | `IxSkeleton`、`IxSpin`、`IxEmpty`、`IxResult`、`IxAlert`、`IxModal` + `IxTable`（失败明细） | `@idux-vue2/components` | 按需直调 |
| **`PAT-TASK-BELL`** | `#BELL-POPOVER` / `#TASK-DRAWER` | `#BELL-POPOVER`: `IxBadge`、`IxPopover`、`IxList`、`IxProgress`<br>`#TASK-DRAWER`: `IxDrawer`、`IxProgress`、`IxProTable` | `@idux-vue2/components` + `pro` | 评判后组合封装 |
| **`PAT-AI-CONFIDENCE`** | `#CONFIDENCE` / `#COMPLETENESS` | `IxCard`、`IxProgress`、`IxTag`、`IxAlert`（配可视化 Token 定制） | `@idux-vue2/components` | 定制封装优先（保 AI 视觉层次） |
| **`PAT-RULE-ALERT`** | `#COMPACT` | `IxAlert`、`IxPopover` | `@idux-vue2/components` | 按需直调 |
| **`PAT-FEAT-IMPORT`** | `#CONFIG~#RESULT` | `IxModal`、`IxStepper`、`IxUpload`、`IxUploadFiles`、`IxProgress`、`IxProTable` | `@idux-vue2/components` + `pro` | 评判后组合封装 |
| **`PAT-FEAT-EXPORT`** | `#QUICK / #ASYNC / #INTERCEPT` | `#QUICK`: `IxPopconfirm`、`IxMessage`<br>`#ASYNC / #INTERCEPT`: `IxModal`、`IxCheckboxGroup`、`IxAlert`、`IxMessage` | `@idux-vue2/components` | 按需直调组合 |
| **`PAT-FEAT-BATCH-EDIT`** | `#MODAL` / `#DRAWER` | `IxProFormModal` / `IxProFormDrawer`、`IxCheckbox`、`IxProFormDependency` | `@idux-vue2/pro` + `components` | 按需直调组合 |
| **`PAT-FEAT-EXEC-CYCLE`** | `#DEFAULT` | `IxProFormGroup`、`IxSelect`、`IxTimePicker`、`IxProFormDependency` | `@idux-vue2/pro` + `components` | 评判后组合封装 |
| **`PAT-FEAT-PRIORITY`** | `#INLINE` / `#MOVE-MODAL` | `IxSelect`、`IxRadioGroup`、`IxModal` | `@idux-vue2/components` | 评判后组合封装 |
| **`PAT-FEAT-TAG`** | `#ASSIGN` / `#MANAGE` | `IxProTagSelect`、`IxTag` / `IxTagGroup`、`IxModal`、`IxProTable` | `@idux-vue2/pro` + `components` | 按需直调组合 |
| **`VIZ2-CHARTS-CORE / BAR / LINE / PIE`** | 柱 / 折 / 面积 / 饼环 | **默认不硬套 `@idux/charts`**；按 `viz-ref.js` / ECharts / SVG 定制还原（仅普通无定制样式需求时才可选 `IxBarChart / IxAreaChart / IxLineChart / IxPieChart`） | 定制封装为主（`@idux/charts` 仅可选） | 默认定制（严禁硬套降级视觉） |
| **`VIZ2-KPI-STRIP / OBJ-HEADER / OBJ-DIST / AI-INSIGHT`** | 指标条 / 对象头 / 分布榜 / AI 卡 | **不映射重型组件**；主体容器严格按 `viz-ref.js` 样式定制封装，仅内部状态/提示小件按需用 `IxTag`、`IxTooltip`、`IxButton` | 业务定制 + A 类小件 | 定制封装（严禁硬套 `IxStatistic`） |
| **`VIZ2-SANKEY / ATTACK-PATH / LINK-SEGMENTS / AGG-TOPO / TIMELINE`** | 拓扑 / 桑基 / 链路 / 时间线 | **无对应 IDUX 组件**；直接按 `01-catalog/` + `tools/viz-engine.js` 与 `viz-overlay-tokens.json` 定制 SVG / Canvas 组件 | 业务定制 | 定制封装 |
