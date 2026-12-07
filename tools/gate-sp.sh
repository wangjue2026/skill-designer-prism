#!/usr/bin/env bash
# ============================================================
# Part B · 设计说明书整体准出门禁（SP）
# 口径唯一来源：04-workflows-and-cases/准出门禁总表.md
#
# 组成（职责去重、零双跑）：
#   gate.js sp               —— SP-S 结构规模 / SP-W-04 数据完整 / SP-W-06~12 承接·能力·形态·面板·决策域·动线·件型对账 / SP-C 内容一致性 / SP-D 六节契约
#   design-spec-selfcheck.sh —— SP-A 资产真实性（6项）+ SP-W 组件结构硬指标 & 可视化件声明（2项）= 8 项精准机检
#   visual-audit.js          —— V 组视觉专项（--profile=wireframe）
#
# 用法: bash tools/gate-sp.sh design-spec-<业务名>.html [草图-<业务名>.html] [--no-visual] [--no-measure]
#       传草图时按说明书「方案来源」自动过滤选定方案的 ph-ledger / data-dx 做跨文件对账
# 退出码: 0 = 可交规划人员确认；1 = 退回（按编号定位到哪一组）
# ============================================================
set -uo pipefail
SPEC="${1:-}"
SKETCH="${2:-}"
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# 视觉专项开关：--no-visual 跳过 V 组；--no-measure 只关量测项（与 gate-ex.sh 对齐）
NO_VISUAL=0
NO_MEASURE=0
for a in "$@"; do
  [ "$a" = "--no-visual" ] && NO_VISUAL=1
  [ "$a" = "--no-measure" ] && NO_MEASURE=1
done
case "${SKETCH:-}" in --*) SKETCH="";; esac

if [ -z "$SPEC" ] || [ ! -f "$SPEC" ]; then
  echo "用法: bash tools/gate-sp.sh design-spec-<业务名>.html [草图-<业务名>.html] [--no-visual] [--no-measure]"
  exit 2
fi
RC=0
SPEC_DIR="$(cd "$(dirname "$SPEC")" && pwd)"
# 自动探测同目录草图，防止漏传参数跳过 SP-S-06 / SP-W-06⑥ / SP-W-07 跨文件对账
if [ -z "$SKETCH" ]; then
  AUTO_SKETCH="$(find "$SPEC_DIR" -maxdepth 1 -type f -name "草图-*.html" 2>/dev/null | head -n 1 || true)"
  if [ -n "$AUTO_SKETCH" ]; then
    SKETCH="$AUTO_SKETCH"
    echo "ℹ️ 自动关联同目录草图用于跨文件对账: $(basename "$SKETCH")"
  fi
fi
if [ -n "$SKETCH" ] && [ ! -f "$SKETCH" ]; then
  echo "❌ 草图文件不存在: $SKETCH（禁止跳过跨文件对账）"
  SKETCH=""
  RC=1
elif [ -z "$SKETCH" ] && { [[ "$SPEC_DIR" == *"/_output/"* ]] || [[ "$SPEC" == _output/* ]]; }; then
  echo "❌ [SP-W-06/07] 正式交付目录下缺少对应草图文件（草图-*.html），按 Fail-Closed 铁律阻断准出"
  RC=1
fi

# 自动探测同目录 04-装配台账-*.md（强闭环 B 前置防事后补账硬核验 · SP-S-08）
LEDGER=""
AUTO_LEDGER="$(find "$SPEC_DIR" -maxdepth 1 -type f -name "04-装配台账-*.md" -size +0c 2>/dev/null | head -n 1 || true)"
if [ -n "$AUTO_LEDGER" ]; then
  LEDGER="$AUTO_LEDGER"
  echo "ℹ️ 自动关联同目录 Part2 装配台账用于前置闭环对账: $(basename "$LEDGER")"
elif [[ "$SPEC_DIR" == *"/_output/"* ]] || [[ "$SPEC" == _output/* ]]; then
  echo "❌ [SP-S-08] 正式交付目录下缺少 Part2 前置装配台账（04-装配台账-*.md）！请按 4.0 Step 1 先落盘 3 张核心账（含表 2 Part1→Part2 纠偏记录与表 3 精确变体型号 KEY#VARIANT），严禁直接抄写 Part1 后事后补账"
  RC=1
fi

SP_LEDGER="$LEDGER" node "$DIR/gate.js" sp "$SPEC" ${SKETCH:+"$SKETCH"} || RC=1
echo
bash "$DIR/design-spec-selfcheck.sh" "$SPEC" || RC=1
echo

# 视觉专项（V 组）：visual-audit.js --profile=wireframe（Fail-Closed）
if [ "$NO_VISUAL" -eq 1 ]; then
  echo "  ❌ 视觉专项（V 组）被 --no-visual 跳过：按 Fail-Closed 铁律阻断准出（调试完请去掉 --no-visual 重跑）"
  RC=1
elif [ -f "$DIR/visual-audit.js" ]; then
  VA_ARGS=("$SPEC" "--profile=wireframe")
  if [ "$NO_MEASURE" -eq 1 ]; then
    VA_ARGS+=("--no-measure")
    echo "  ❌ 量测项被 --no-measure 跳过：按 Fail-Closed 铁律阻断准出（调试完请去掉 --no-measure 重跑）"
    RC=1
  fi
  node "$DIR/visual-audit.js" "${VA_ARGS[@]}" || RC=1
fi

echo
echo "============================================================"
if [ "$RC" -eq 0 ]; then
  echo "🎉 SP 准出：结构 + 资产 + 线框 + 内容 + 自包含 + 视觉均合格，可交共识确认。"
else
  echo "🚫 SP 未过：按上面编号退回对应环节，严禁带病交付。"
fi
exit "$RC"
