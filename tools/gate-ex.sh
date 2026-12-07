#!/usr/bin/env bash
# ============================================================
# Part A · 执行环节准出门禁（EX）
# 口径唯一来源：04-workflows-and-cases/准出门禁总表.md
#
# 用法:
#   bash tools/gate-ex.sh 1.1 _output/<业务名>/01-主场景-<业务名>.md
#   bash tools/gate-ex.sh 1.2 _output/<业务名>/02-体验目标-<业务名>.md _output/<业务名>/01-主场景-<业务名>.md
#   bash tools/gate-ex.sh 1.3 _output/<业务名>/03-突破点-<业务名>.md _output/<业务名>/01-主场景-<业务名>.md
#   bash tools/gate-ex.sh 1.4 _output/<业务名>/草图-<业务名>.html
#         # 附加开关注意量：--no-visual 跳过视觉专项（V 组）；--no-measure 只关量测项
#   bash tools/gate-ex.sh 4.1 _output/<业务名>/草图-<业务名>.html _output/<业务名>/04-扫读-<业务名>.md
#        # 定稿页面清单前（EX-4.1-01/02/04，静默执行）
#        # 第三参数 = 逐页决策域扫读表；不传则 EX-4.1-05 只告警，不阻断
#
# 1.4 原 sketch-selfcheck.sh 结构级 6 条已于 2026-12-07 无损合入 gate.js（EX-1.4-34 结构组）与 V-18，消除独立双跑
# 1.4 会额外调用 visual-audit.js --profile=sketch（视觉专项 V-01~V-25，判据见 门禁-V-视觉专项.md）
#     27 条全量可执行；端口未开时 V-01/V-02/V-05/V-24 报 ⚠️ 未量测；V-04/V-21 有 metrics 用 bbox、无端口走静态近似；V-05/V-24 量测部分观察期至 2026-12-10 只 WARN
# 1.4 额外硬检（仅对 _output/<业务名>/ 产物生效，不误伤 tools/fixtures/）：
#     - EX-1.4-41 上游过程文档三件套完整性：同目录必须存在非空的 01-主场景-*.md / 02-体验目标-*.md / 03-突破点-*.md
#     - EX-1.4-42 交付目录纯净度：同目录禁止残留 *.js / *.mjs / *.cjs / *.sh 构建/截图脚本及 parts/ 目录（临时构建须放 /tmp/）
# 1.4 机检覆盖 EX-1.4-01~39（01~20 + 21 交付面纯净 / 22 主图存在 / 24 框内解释禁令 / 25 页面内禁说明文字 / 26 跨方案切换面板 / 27 浮层页层级闭合 / 28 序列不换行 / 29 主图非卡片墙 / 30 每页声明视图数 / 31 高保真区可交接 / 32 图框内禁规格值 / 33 切换方案后落到 S1 / 34 四层结构与步骤齐 / 35 步骤-页面承接与闭环 / 36 重复副本一致 / 37 页面覆盖 / 38 两套剧本对齐 / 39 监控页可视化拆块契约（viz-split-audit，不数字符串））
# 39 反例自测：node tools/viz-split-audit.js --selftest（假拆/重复问题/换皮/单块放行必须红，真拆分必须绿）
# 4.1 为静默自检：不过就自己回补，不向用户提问、不新增停顿
# 退出码: 0 = 本环可准出；1 = 退回本环重做
# ============================================================
set -uo pipefail

# 视觉专项开场：任意位置出现 --no-visual / --no-measure 即生效（供单点调试与降级）
NO_VISUAL=0
NO_MEASURE=0
POS=()
for a in "$@"; do
  case "$a" in
    --no-visual)  NO_VISUAL=1 ;;
    --no-measure) NO_MEASURE=1 ;;
    *)            POS+=("$a") ;;
  esac
done

STAGE="${POS[0]:-}"
ART="${POS[1]:-}"
UP="${POS[2]:-}"
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

if [ -z "$STAGE" ] || [ -z "$ART" ] || [ ! -f "$ART" ]; then
  echo "用法: bash tools/gate-ex.sh <1.1|1.2|1.3|1.4|4.1> <产物文件> [上游场景文件 / 4.1 的扫读表] [--no-visual] [--no-measure]"
  exit 2
fi

RC=0
UP13=""

if [ "$STAGE" = "1.4" ]; then
  # EX-1.4-41 & EX-1.4-42：针对 _output/ 正式交付目录检查上游三件套（并真正复跑 1.1/1.2/1.3 门禁）、自动透传上游、校验目录纯净度
  ART_DIR="$(cd "$(dirname "$ART")" && pwd)"
  if [[ "$ART_DIR" == *"/_output/"* ]] || [[ "$ART" == _output/* ]]; then
    echo "── EX-1.4-41/42 · 上游三件套真实复验与交付目录纯净度检查 ──"
    DOC01="$(find "$ART_DIR" -maxdepth 1 -type f -name "01-主场景-*.md" -size +0c 2>/dev/null | head -n 1 || true)"
    DOC02="$(find "$ART_DIR" -maxdepth 1 -type f -name "02-体验目标-*.md" -size +0c 2>/dev/null | head -n 1 || true)"
    DOC03="$(find "$ART_DIR" -maxdepth 1 -type f -name "03-突破点-*.md" -size +0c 2>/dev/null | head -n 1 || true)"
    MISSING_DOCS=()
    [ -z "$DOC01" ] && MISSING_DOCS+=("01-主场景-*.md")
    [ -z "$DOC02" ] && MISSING_DOCS+=("02-体验目标-*.md")
    [ -z "$DOC03" ] && MISSING_DOCS+=("03-突破点-*.md")

    if [ "${#MISSING_DOCS[@]}" -eq 0 ]; then
      # 自动透传 01-主场景与 03-突破点，杜绝不传参数跳过跨环对账
      [ -z "$UP" ] && UP="$DOC01"
      UP13="$DOC03"
      # 真实复跑 1.1 / 1.2 / 1.3 门禁，杜绝“写一个空格骗过 >0 字节”
      UP_FAIL=0
      node "$DIR/gate.js" ex 1.1 "$DOC01" >/dev/null 2>&1 || { echo "  ❌ [EX-1.4-41] 上游 01-主场景 未通过 EX-1.1 门禁: $(basename "$DOC01")"; UP_FAIL=1; }
      node "$DIR/gate.js" ex 1.2 "$DOC02" "$DOC01" >/dev/null 2>&1 || { echo "  ❌ [EX-1.4-41] 上游 02-体验目标 未通过 EX-1.2 门禁: $(basename "$DOC02")"; UP_FAIL=1; }
      node "$DIR/gate.js" ex 1.3 "$DOC03" "$DOC01" >/dev/null 2>&1 || { echo "  ❌ [EX-1.4-41] 上游 03-突破点 未通过 EX-1.3 门禁: $(basename "$DOC03")"; UP_FAIL=1; }
      if [ "$UP_FAIL" -eq 0 ]; then
        echo "  ✅ [EX-1.4-41] 上游三件套齐全且均已通过 EX-1.1/1.2/1.3 真实复验（已自动透传 01/03 供跨环对账）"
      else
        RC=1
      fi
    else
      echo "  ❌ [EX-1.4-41] 上游过程文档缺失：${MISSING_DOCS[*]}"
      echo "     「1.1→1.4 一路贯通」= 交互不停顿，不等于省文件！请补齐缺失文档并通过 gate-ex.sh 1.1/1.2/1.3。"
      RC=1
    fi

    DIRTY_ITEMS=()
    while IFS= read -r f; do
      [ -n "$f" ] && DIRTY_ITEMS+=("$(basename "$f")")
    done < <(find "$ART_DIR" -maxdepth 1 \( -type f \( -name "*.js" -o -name "*.mjs" -o -name "*.cjs" -o -name "*.sh" -o -name "*.py" -o -name "*.ts" -o -name "*.png" -o -name "*.jpg" \) -o -type d \( -name "parts" -o -name "tmp" -o -name "build" -o -name "screenshots" \) \) 2>/dev/null)
    if [ "${#DIRTY_ITEMS[@]}" -eq 0 ]; then
      echo "  ✅ [EX-1.4-42] 交付目录纯净（无构建/截图脚本或临时产物残留）"
    else
      echo "  ❌ [EX-1.4-42] 交付目录存在构建/截图中间态残留：${DIRTY_ITEMS[*]}"
      echo "     大文件如需分片拼装或截图自检，临时脚本/图片请放 /tmp/，交付前必须保持 _output/<业务名>/ 纯净。"
      RC=1
    fi
    echo
  fi
fi

EX_UPSTREAM_13="$UP13" node "$DIR/gate.js" ex "$STAGE" "$ART" ${UP:+"$UP"} || RC=1

if [ "$STAGE" = "1.4" ]; then
  echo
  # 原 sketch-selfcheck.sh 6 条结构规范已 100% 无损合入 gate.js + V-18，不再单独双跑

  # 视觉专项（V 组）：Fail-Closed，不允许用 --no-visual / --no-measure 静默拿绿灯
  if [ "$NO_VISUAL" -eq 1 ]; then
    echo "  ❌ 视觉专项（V 组）被 --no-visual 跳过：按 Fail-Closed 铁律阻断准出（调试完请去掉 --no-visual 重跑）"
    RC=1
  elif [ -f "$DIR/visual-audit.js" ]; then
    VA_ARGS=("$ART" "--profile=sketch")
    if [ "$NO_MEASURE" -eq 1 ]; then
      VA_ARGS+=("--no-measure")
      echo "  ❌ 量测项被 --no-measure 跳过：按 Fail-Closed 铁律阻断准出（调试完请去掉 --no-measure 重跑）"
      RC=1
    fi
    node "$DIR/visual-audit.js" "${VA_ARGS[@]}" || RC=1
  fi
fi

echo
echo "============================================================"
if [ "$RC" -eq 0 ]; then
  echo "🎉 EX-$STAGE 准出：可进入下一环（人检项交付时自行核对）。"
else
  echo "🚫 EX-$STAGE 未过：退回本环重做，不许带病往下走。"
fi
exit "$RC"
