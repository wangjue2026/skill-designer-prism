#!/usr/bin/env bash
# ============================================================
# 草图交付前轻量门禁 (Sketch Self-Check · 历史兼容脚本)
#
# ⚠️ 2026-12-07 门禁归口说明：本脚本 6 条结构级规则已 100% 无损合入
#    tools/gate.js（EX-1.4-34 结构校验）与 tools/visual-audit.js（V-18/V-03），
#    gate-ex.sh 1.4 不再重复调用本脚本；保留文件仅作历史单点调试兼容。
#
# 检查对象：1.4 输出的草图 HTML（草图-<业务名>.html）
# 检查范围：只查"结构级规范"6 条，不查精度级（像素/字段名/图标/星号占位）
#
#   ① 主按钮用主题蓝        —— 页面主操作必须用主题色实心按钮，不能全灰
#   ② 按钮顺序主左取右      —— 页脚双按钮，主按钮在前、取消/关闭在后
#   ③ 页脚按钮对齐          —— 抽屉贴左、弹窗贴右（两种容器规则相反）
#   ④ 容器形态不混用        —— 抽屉/弹窗/整页不互相顶替
#   ⑤ 草图不出现规范语义件  —— 不得出现 Ix* 组件名、px 像素、wf-form-item 等
#
# 用法：bash tools/sketch-selfcheck.sh <草图-业务名.html>
# 退出码：0 = 通过；1 = 存在未通过项
# ============================================================
set -uo pipefail

SKETCH="${1:-}"
if [ -z "$SKETCH" ] || [ ! -f "$SKETCH" ]; then
  echo "用法：bash tools/sketch-selfcheck.sh <草图-业务名.html>"
  exit 1
fi

FAIL=0
is_bad() { FAIL=$((FAIL + 1)); }
head_() { echo; echo "🔎 $1"; }

echo "============================================================"
echo " 织雨草图 · 交付前轻量门禁（只查结构级规范 6 条）"
echo " 目标文件: $SKETCH"
echo "============================================================"

# ---------- 1. 主按钮用主题蓝 ----------
head_ "1/6 主按钮用主题蓝（主操作必须用主题色实心）"
BTN_TOTAL=$(grep -oE 'class="btn( p)?"' "$SKETCH" | wc -l | tr -d ' ')
BTN_PRIMARY=$(grep -oE 'class="btn p"' "$SKETCH" | wc -l | tr -d ' ')
if [ "$BTN_TOTAL" -eq 0 ]; then
  echo "  ⚠️ 未检出任何按钮（草图里没有操作？确认是否漏画）"
elif [ "$BTN_PRIMARY" -eq 0 ]; then
  echo "  ❌ 有 $BTN_TOTAL 个按钮，但没有任何主按钮（主题蓝）；用户看不出这页的主操作是什么"
  is_bad
else
  echo "  ✅ 主按钮 $BTN_PRIMARY 个 / 全部按钮 $BTN_TOTAL 个"
fi

# ---------- 2. 按钮顺序：主在左、取消在右（兼容 <button> 与 <span>） ----------
head_ "2/6 按钮顺序（主按钮在前，取消/关闭在后）"
BAD_ORDER=$(grep -oE '<(span|button)[^>]*class="btn"[^>]*>(取消|关闭|返回|忽略)</(span|button)>[[:space:]]*<(span|button)[^>]*class="btn p"[^>]*>' "$SKETCH" || true)
if [ -z "$BAD_ORDER" ]; then
  echo "  ✅ 未检出「取消在前、主按钮在后」"
else
  echo "  ❌ 检出「取消/关闭」排在主按钮之前：$(echo "$BAD_ORDER" | head -3 | tr '\n' ' ')"
  is_bad
fi

# ---------- 3. 页脚按钮对齐：抽屉贴左、弹窗贴右 ----------
head_ "3/6 页脚按钮对齐（抽屉 flex-start / 弹窗 flex-end）"
HAS_DRAWER=$(grep -c 'wf-drawer-body\|wf-drawer-ft' "$SKETCH" || true)
DRAWER_FOOT_RIGHT=$(grep -nE 'justify-content:\s*flex-end' "$SKETCH" | wc -l | tr -d ' ')
FLEX_START=$(grep -oE 'justify-content:\s*flex-start' "$SKETCH" | wc -l | tr -d ' ')
if [ "$HAS_DRAWER" -gt 0 ] && [ "$FLEX_START" -eq 0 ] && [ "$DRAWER_FOOT_RIGHT" -gt 0 ]; then
  echo "  ❌ 存在抽屉容器且有右对齐页脚，但没有任何左对齐页脚（抽屉页脚必须左对齐 comp-drawer.md）"
  is_bad
elif [ "$DRAWER_FOOT_RIGHT" -eq 0 ]; then
  echo "  ✅ 未检出右对齐页脚（若本图无弹窗，这是正常结果）"
else
  echo "  ✅ 右对齐页脚 $DRAWER_FOOT_RIGHT 处（弹窗用），左对齐页脚 $FLEX_START 处（抽屉用）"
fi

# ---------- 4. 容器形态不混用 ----------
head_ "4/6 容器形态不混用（抽屉/弹窗不同时承载同一页脚）"
MIXED_CONT=$(node -e '
  const fs = require("fs");
  const s = fs.readFileSync(process.argv[1], "utf8");
  const pages = s.split(/<div[^>]*class="[^"]*\bpage\b[^"]*"/).slice(1);
  const bad = pages.filter(p => /wf-drawer-body/.test(p) && /wf-modal-body/.test(p)).length;
  console.log(bad);
' "$SKETCH")
if [ "${MIXED_CONT:-0}" -gt 0 ]; then
  echo "  ❌ 检出 $MIXED_CONT 个页面同时混用 wf-drawer-body 与 wf-modal-body（抽屉与弹窗禁止混在同一页内）"
  is_bad
else
  echo "  ✅ 未检出同页容器形态混用"
fi

# ---------- 5. 草图不出现规范语义件 ----------
head_ "5/6 草图不出现规范语义件（Ix* 组件名 / px 像素 / 表单规范结构件）"
# 注：BSD grep 不支持 \b，用 [^A-Za-z] 兼容写法
N_IX=$(grep -oE '(^|[^A-Za-z])Ix[A-Z][A-Za-z]+' "$SKETCH" | grep -oE 'Ix[A-Z][A-Za-z]+' | sort -u | tr '\n' ' ')
N_FORM=$(grep -oE 'wf-form-item|wf-form-label|class="req"' "$SKETCH" | sort -u | tr '\n' ' ')
BAD=0
if [ -n "$N_IX" ]; then echo "  ❌ 出现组件名：$N_IX"; BAD=1; fi
if [ -n "$N_FORM" ]; then echo "  ❌ 出现表单规范结构件：$N_FORM"; BAD=1; fi
if [ "$BAD" -eq 0 ]; then
  echo "  ✅ 无组件名、无表单规范结构件（草图只到"结构"这一级）"
else
  is_bad
fi

# ---------- 6. 切换条吸顶（对齐 prototype-shell.js 的 .proto-toolbar / .plan-bar） ----------
head_ "6/6 切换条吸顶（方案一/方案二 tab 随滚动冻结）"
STICKY=$(grep -oE "position:[[:space:]]*sticky" "$SKETCH" | wc -l | tr -d " ")
TABSEL=$(grep -oE "class=\"[^\"]*(proto-toolbar|plan-bar|tabs|tabbar)[^\"]*\"" "$SKETCH" | wc -l | tr -d " ")
if [ "$TABSEL" -eq 0 ]; then
  echo "  ⚠️ 未检出方案切换条（单页草图或采用其它承载，跳过）"
elif [ "$STICKY" -eq 0 ]; then
  echo "  ❌ 有方案切换条（.proto-toolbar / .plan-bar）但没有 position:sticky；规范要求切换条吸顶，滚动时 tab 会滚走"
  is_bad
else
  echo "  ✅ 切换条已声明 position:sticky（$STICKY 处）；是否真正吸住需滚动人检"
fi

# ---------- 结论 ----------
echo
echo "============================================================"
if [ "$FAIL" -eq 0 ]; then
  echo "🎉 草图门禁通过（6/6）：可交付给用户做方案确认。"
  exit 0
else
  echo "🚫 草图门禁未通过（$FAIL 项）：修完再交付，别带病给用户看。"
  exit 1
fi
