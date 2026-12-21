# Frieren Design 沙箱平台适配规程（按需读取）

> 💡 **触发条件**：仅当检测到当前运行于企业内部 **Frieren Design** 沙箱平台时读取并执行本规程。
> **非 Frieren 环境严禁读取本文件**（本地直接走 `headless-chrome.js` / `screenshot.sh` 探测本机 Chrome，零额外开销）。

---

## 1. 平台指纹识别（命中任一即自动激活）

当且仅当满足以下任一特征时，自动判定当前处于 **Frieren Design 沙箱平台**，免去用户在提示词中手贴安装与量测指令：

1. **系统角色特征**：系统提示词/角色定义包含 `Frieren Design`（如「Frieren Design 的产品设计助手」）；
2. **工具集特征**：当前环境工具列表中挂载了 `frieren_preview_*`、`frieren_workspace_*` 等 Frieren MCP 工具（如 `preview_get_context`、`workspace_register_artifact`）；
3. **工程目录硬指纹**：当前 workspace 根目录下存在 `.frieren-design/workflows.json`（或 `.frieren-design/` 目录）。

---

## 2. 阶段交付差异（Part 1 / Part 2 vs Part 3）

| 阶段 | 在 Frieren 平台上的交付形态 | 浏览器量测与自审要求 |
| :--- | :--- | :--- |
| **Part 1（1.4 概念原型稿）** | 输出单文件 HTML（`_output/<业务名>/草图-<业务名>.html`），可选调用 `workspace_register_artifact` 注册 | **必跑**：自举 `@sparticuz/chromium` → `gate-ex.sh 1.4` 全绿（含 `V-05 / V-06 / V-MEASURE`）→ 同浏览器截 **默认态 + 两套主战场图** 视觉自审 → 清理 `browser-tmp/` |
| **Part 2（5.0 设计说明书）** | 输出单文件 HTML（`_output/<业务名>/design-spec-<业务名>.html`），**必含 §3.5 真实 IDUX 组件引用映射明细**，可选调用 `workspace_register_artifact` 注册 | **必跑**：复用已解压浏览器 → `gate-sp.sh` 全绿（含 `V-MEASURE`）→ 同浏览器 `screenshot.sh` 逐页视觉自审 → 清理 `browser-tmp/` |
| **Part 3（6.0 Demo 开发）** | **不输出单文件 HTML Demo**：直接在 Frieren 平台 workspace 内按 **Vue 2 + 企业内部 IDUX 组件库** 底座开发并走平台实时预览 | **必跑 §4 三条铁律 + 平台内置编码工作流 `.frieren-design/workflows.json`**（全量承接说明书零遗漏 + 从本技能设计资产取参考经验与可视化样式 + 跑通 IDUX 机械审计、组件用法检视、视觉检视） |

---

## 3. Frieren 无头浏览器自举、门禁与视觉自审四步闭环

> 🔒 **铁律**：严禁修改项目根 `package.json`，严禁全局安装（`npm install -g`），严禁将临时目录或截图写入 `_output/<业务名>/`（防触犯 `EX-1.4-42`），严禁使用 `--no-measure` / `--no-visual` 绕过量测。

### Step 1：临时目录自举 `@sparticuz/chromium`（幂等，会话内只需跑一次）

```bash
node tools/frieren-bootstrap.js prepare --workspace "$(pwd)"
```

- 自动在 workspace 下建隔离目录 `browser-tmp/`（仅写 `{"name":"browser-tmp","private":true}`），优先读取 workspace 内网镜像源（未配置时兜底 `http://npm.uedc.sangfor.com.cn/`）安装 `@sparticuz/chromium`；
- 自动解压 `executablePath()`，若遇沙箱常见的 `chown EINVAL` 自动补齐 `$TMPDIR/fonts`、`$TMPDIR/libGLESv2.so`、`FONTCONFIG_PATH=/etc/fonts` 并清理 0 字节 `$TMPDIR/chromium` 后重试；
- 从输出的 JSON 中拿到 `executablePath`（通常为 `/tmp/chromium`）。

### Step 2：以 `CHROME_PATH` 跑满真实无头浏览器门禁（Fail-Closed）

- **Part 1（1.4 概念原型稿）**：
  ```bash
  CHROME_PATH="<executablePath>" bash tools/gate-ex.sh 1.4 _output/<业务名>/草图-<业务名>.html _output/<业务名>/01-主场景-<业务名>.md
  ```
  必须确保 **`EX-1.4` 与 `V` 组（含 `V-05` / `V-06` / `V-MEASURE`）全部绿灯**，任一红项必须先修复再重跑。

- **Part 2（5.0 设计说明书）**：
  ```bash
  CHROME_PATH="<executablePath>" bash tools/gate-sp.sh _output/<业务名>/design-spec-<业务名>.html _output/<业务名>/草图-<业务名>.html
  ```
  必须确保 **SP + V(wireframe) + `V-MEASURE` 全绿**。

### Step 3：复用同一浏览器截图并做视觉自审

- **Part 1（1.4 概念原型稿 — 必截默认态 + 两套主战场图）**：
  ```bash
  CHROME_PATH="<executablePath>" node tools/proto-shots.js _output/<业务名>/草图-<业务名>.html
  ```
  脚本自动把 3 张图落盘到 `/tmp/prism-shots-<业务名>/`（`01-default.png`、`02-plan1-main.png`、`03-plan2-main.png`），**必须读取这 3 张图完成肉眼视觉自审**（核对留白、版式层级、主战场图表与对比度），发现问题就地修改并重跑 Step 2 + Step 3。

- **Part 2（5.0 设计说明书 — 逐页看图自审）**：
  ```bash
  CHROME_PATH="<executablePath>" bash tools/screenshot.sh _output/<业务名>/design-spec-<业务名>.html /tmp/spec-review.png --width=1440 --height=2600
  ```
  读取 `/tmp/spec-review.png` 完成 Part 2 视觉自审七项核对。

### Step 4：收尾清理与可选产物注册

```bash
node tools/frieren-bootstrap.js cleanup --workspace "$(pwd)"
```

- 安全删除 `browser-tmp/` 临时目录，确保不污染工程目录；
- 核对 `_output/<业务名>/` 仅含正式产物（无脚本/截图残留）；
- 若当前环境挂载了 `workspace_register_artifact`，可将最终的 `草图-<业务名>.html`（Part 1）或 `design-spec-<业务名>.html`（Part 2）注册为平台产物，便于评审者直接打开查看。

---

## 3.5 Frieren 平台 Part 2 真实 IDUX 组件引用映射规范（打通 Part 2 ➔ Part 3）

> 🎯 **核心原则（按 Part 1 真实界面评判 · 保布局与保效果优先）**：[`03-design-assets/components/idux-vue2-registry.md`](../03-design-assets/components/idux-vue2-registry.md) 中的 `PAT-* / VIZ2-*` 映射表仅为**辅助分析的候选参考池**，**严禁机械查表全量硬套**！在 Frieren 平台执行 Part 2 时，必须先对照 **Part 1 真实画布内容与大布局** 逐项评判：
> - **🟢 A 类 · 同名基础原子控件**（按钮、输入、下拉、日期、弹窗、抽屉、标准表格、分页、标签、提示、`IxHeader` 等）→ 直接精确映射到 `@idux-vue2/components` 真实导出名；
> - **🟠 B 类 · 页面模板壳 & `@idux-vue2/pro` 重型高级组件** → 先审 Part 1 真实布局与交互，仅当完全契合原生能力时选用，否则降级为「自定义布局/业务封装 + A 类基础件」，严禁强套毁布局；
> - **🔵 C 类 · 全部可视化件（`VIZ2-*` / `REF`）** → **默认不映射 IDUX、严禁硬套 `@idux/charts` 或 `IxStatistic`**（绝大多数形态匹配不上），直接按本技能 `01-catalog/`（`viz-ref.js` / `viz-engine.js`）或 Part 1 画布 + `viz-overlay-tokens.json` 独立定制封装，仅内部状态/提示小件按需用 `IxTag / IxTooltip`。

1. **第 7 节每页映射清单**：每行「组件 / 件型」列须给出**真实可 `import` 的 IDUX 导出名**（如页面标题栏写 `IxHeader` 而非 `IxHead`；列设置写 `IxProTableLayoutTool`；日期区间写 `IxDateRangePicker`；长表单锚点写 `IxProAnchor`；标签选择写 `IxProTagSelect`；标准柱/折/饼图写 `IxBarChart / IxLineChart / IxPieChart`）；命中 `PAT-*` 标杆时写清 `PAT-*#VARIANT` 及其底层 IDUX 组装清单（可运行 `node tools/pat-ref.js --spec <PAT-ID>` 自动读取）。
2. **文末编码契约 `③ 组件、Token 与全局样式` 必增《真实 IDUX 组件引用清单》**：按包汇总本需求全部页面涉及的真实导出名（4 列：`设计能力 / 标杆 ID | 真实 IDUX 导出名 | 所属包（@idux-vue2/components · @idux-vue2/pro · @idux/charts） | 落地方式（直调 / 组合封装 / 定制 SVG）`）；无现成 IDUX 组件的复杂拓扑/桑基明确标注 `业务定制封装（参考 viz-ref.js / viz-engine.js）`，严禁杜撰不存在的 `Ix*` 名称。
3. **文末机读契约 `#spec-contract` 追加 `iduxComponents` 字段**：列出本需求按包分组的真实 IDUX 组件白名单，供 Part 3 Frieren 编码工作流直接消费并核对零遗漏。

---

## 4. Part 3（6.0 Demo 开发）在 Frieren 平台上的自动执行闭环

当用户在 Frieren 平台确认 Part 2《设计说明书》（例如只回复「确认」或「继续输出 Demo」）时，**无需用户再次手贴额外约束**，Agent 自动按以下三条硬要求 + 平台内置工作流执行：

1. **全量实现说明书内容，零遗漏**：
   - 全量解析 Part 2 `design-spec-<业务名>.html`（含所有 `Page-0x`、所有页内子 Tab、折叠映射清单、六节编码契约 `SP-D` 与 `#spec-contract` 冻结表头/文案/状态/资产键），在 Frieren Vue 2 + IDUX 工程中完整落地，严禁静默删减页面、缩水非默认 Tab 或篡改规格。
2. **参考经验与可视化样式从本技能设计资产获取**：
   - 说明书中引用的设计经验（`D0x-EPxx`）与可视化样式参考（`VIZ2-*` / `03-design-assets/visual-styles/`、`03-design-assets/components/`、`tokens-cheatsheet.md`、`design-motion.md` 等），**必须直接回查本技能的设计资产库真源**（必要时运行 `node tools/viz-ref.js` / `tools/viz-engine.js` 取码）并封装为独立组件迁入工程，严禁凭记忆手搓降级或退化成粗糙卡片。
3. **强制走平台编码工作流 `.frieren-design/workflows.json` 与全量规范检视**：
   - 整体项目编码必须读取并严格按 workspace 内的 **`.frieren-design/workflows.json`** 编码工作流推进；
   - 确保最终完整执行平台自带的 **IDUX 机械审计、组件用法检视、视觉检视（还原度与公司规范检视）** 等全部检视节点，逐项修复检视发现的问题直至通过，并在平台预览验证无误后再交付。
