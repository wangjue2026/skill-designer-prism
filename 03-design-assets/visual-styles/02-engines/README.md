# 02-engines · 精密数学绘图引擎层

> **职责定位**：把大模型肉眼难以手算精确的**几何布局、防重叠坐标、三次贝塞尔流带、等比刻度映射**下沉到确定性代码，**只算坐标、不锁死业务视觉风格与创意形态**。
> **当前实体脚本**：[`../../../tools/viz-engine.js`](../../../tools/viz-engine.js)

---

## 一、可用渲染原语与 Phase 1 校准几何基准

| 引擎函数 | 适用业务关系 | Phase 1 实测校准后的推荐参数基准 | 对应标杆样板 |
| :--- | :--- | :--- | :--- |
| `renderLayeredTopoSVG(spec)` | 攻击路径、因果链路、系统架构、机理透视图 | 列间净距 ≥ `90px`（防连线胶囊遮挡）；节点 `178×56px` + 左侧 `28×28` 语义图标位 + `11.5px / 10px` 轻量字阶 | [`attack-path.html`](../01-catalog/03-topology/attack-path.html) |
| `renderSankeySVG(spec)` | 来源→风险→处置分流、流量漏斗、多维去向 | 竖向节点柱宽 **`barW = 5`**（严禁过粗突兀）；纯色半透流带 `fill-opacity: 0.19`（零多余虚线）；标签 `11px / 10px` + 中间列半透白底托衬 | [`sankey-flow.html`](../01-catalog/03-topology/sankey-flow.html) |
| `renderWaterfallHTML(spec)` | 多轮 Agent 执行轨、APM 调用链路耗时排障 | 左 34% 节点树 + 右 66% 比例刻度轨，风险段高亮 `#D9363E` | 后续按需沉淀入 `01-catalog/04-timeline/` |
| `renderAggTopoSVG(spec)` | 多对 1 汇聚 / 1 对多扇出 / 多对多网状访问链路拓扑 | 多列自适应居中对齐、列间距 ≥ `60px`、正常链 `0.26` 退底、异常链 `#D9363E` 虚线高亮 | [`aggregated-link-topo.html`](../01-catalog/03-topology/aggregated-link-topo.html) |

---

## 二、使用纪律

1. **Part1 自由创作**：凡涉及拓扑、桑基、精密比例瀑布，优先用数学布局算法计算无重叠 SVG 坐标，再叠加业务图标、语义色与点击联动（`data-go`）；
2. **Part2 / Part3 保骨直承**：Part2 说明书中若为 `REF` 创新可视化，直接保留其数学坐标骨架，仅按 [`../00-foundation/`](../00-foundation/README.md) 微调色板、字阶与五态。
