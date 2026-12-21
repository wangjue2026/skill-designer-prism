#!/usr/bin/env bash
# ============================================================
# 织雨 · 零弹窗安全截图工具 (Safe Headless Screenshot)
#
# 设计目标（2026-11-30 复盘固化）：
#   1. 彻底杜绝 macOS 钥匙串 "Chromium Safe Storage" 弹窗：
#      - 优先级 1：Playwright 缓存中的 chromium_headless_shell（不加载密码管理器，天生不碰钥匙串）
#      - 优先级 2：系统正规签名的 Chrome / Edge（强制加 --use-mock-keychain --password-store=basic + 临时 user-data-dir）
#      - 明确禁止：直接裸启未受信任签名的 "Google Chrome for Testing"
#   2. 零目录污染：默认将截图输出到 /tmp/，绝不往 _output/<业务名>/ 写临时脚本或垃圾图。
#
# 用法：
#   bash tools/screenshot.sh <产物.html> [输出.png] [--width=1440] [--height=1800]
#   bash tools/screenshot.sh --check   # 仅检测当前环境可用的安全二进制，不启动浏览器
# ============================================================
set -euo pipefail

WIDTH=1440
HEIGHT=1800
CHECK_ONLY=0
HIDE_SCROLLBARS=0
POS=()

for arg in "$@"; do
  case "$arg" in
    --width=*)  WIDTH="${arg#*=}" ;;
    --height=*) HEIGHT="${arg#*=}" ;;
    --check)    CHECK_ONLY=1 ;;
    --hide-scrollbars) HIDE_SCROLLBARS=1 ;;
    -h|--help)
      echo "用法: bash tools/screenshot.sh <产物.html> [输出.png] [--width=1440] [--height=1800] [--hide-scrollbars]"
      echo "      bash tools/screenshot.sh --check"
      exit 0
      ;;
    *) POS+=("$arg") ;;
  esac
done

find_safe_browser() {
  # 优先级 0：显式传入的 CHROME_PATH（支持 Frieren 平台解压的 @sparticuz/chromium 等）
  if [ -n "${CHROME_PATH:-}" ]; then
    if [[ "$CHROME_PATH" == *"Chrome for Testing"* ]]; then
      echo "❌ 禁止使用未签名钥匙串敏感的 Google Chrome for Testing: $CHROME_PATH" >&2
      return 1
    fi
    if [ -x "$CHROME_PATH" ] && [ -s "$CHROME_PATH" ]; then
      local base_name
      base_name="$(basename "$CHROME_PATH")"
      if [[ "$base_name" == *headless*shell* ]]; then
        echo "headless_shell|$CHROME_PATH"
      else
        echo "system_browser|$CHROME_PATH"
      fi
      return 0
    fi
    echo "❌ 指定的 CHROME_PATH 不可执行或为空文件: $CHROME_PATH" >&2
    return 1
  fi

  # 优先级 1：chromium_headless_shell（不加载 macOS Keychain，零弹窗）
  local cache_dirs=(
    "$HOME/Library/Caches/ms-playwright"
    "$HOME/.cache/ms-playwright"
  )
  for d in "${cache_dirs[@]}"; do
    if [ -d "$d" ]; then
      local shell_bin=""
      shell_bin="$(find "$d" -maxdepth 4 -type f \( -name "chrome-headless-shell" -o -name "headless_shell" \) 2>/dev/null | sort -r | head -n 1 || true)"
      if [ -n "$shell_bin" ] && [ -x "$shell_bin" ]; then
        echo "headless_shell|$shell_bin"
        return 0
      fi
    fi
  done

  # 优先级 2：系统正规签名的浏览器（配合 --use-mock-keychain 零弹窗）
  local sys_bins=(
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"
    "/Applications/Chromium.app/Contents/MacOS/Chromium"
  )
  for b in "${sys_bins[@]}"; do
    if [ -x "$b" ]; then
      echo "system_browser|$b"
      return 0
    fi
  done

  for cmd in google-chrome chromium chromium-browser; do
    if command -v "$cmd" >/dev/null 2>&1; then
      local resolved
      resolved="$(command -v "$cmd")"
      if [[ "$resolved" != *"Chrome for Testing"* ]]; then
        echo "system_browser|$resolved"
        return 0
      fi
    fi
  done

  # 优先级 3：Linux 容器中已解压就绪的 Frieren @sparticuz/chromium（$TMPDIR/chromium）
  if [ "$(uname -s)" = "Linux" ]; then
    local frieren_bins=("${TMPDIR:-/tmp}/chromium" "/tmp/chromium")
    for fb in "${frieren_bins[@]}"; do
      if [ -x "$fb" ] && [ -s "$fb" ]; then
        echo "system_browser|$fb"
        return 0
      fi
    done
  fi

  return 1
}

FOUND=""
if ! FOUND="$(find_safe_browser)"; then
  echo "⚠️  未找到安全的无头浏览器（chromium_headless_shell 或系统正规签名的 Chrome/Edge）。"
  echo "   按规范禁止裸启缓存中的 Google Chrome for Testing（会触发 macOS 钥匙串弹窗）。"
  echo "   建议：直接使用 IDE 内置浏览器预览，或直接交付 HTML 由用户本地打开。"
  exit 3
fi

KIND="${FOUND%%|*}"
BIN="${FOUND#*|}"

if [ "$CHECK_ONLY" -eq 1 ]; then
  echo "✅ 检测到安全截图引擎 [$KIND]: $BIN"
  exit 0
fi

HTML_IN="${POS[0]:-}"
if [ -z "$HTML_IN" ] || [ ! -f "$HTML_IN" ]; then
  echo "❌ 请提供存在的 HTML 文件路径。"
  echo "用法: bash tools/screenshot.sh <产物.html> [输出.png] [--width=1440] [--height=1800]"
  exit 2
fi

ABS_HTML="$(cd "$(dirname "$HTML_IN")" && pwd)/$(basename "$HTML_IN")"
BASE_NAME="$(basename "$ABS_HTML" .html)"

# 沙箱安全临时目录探测：优先 ${TMPDIR:-/tmp}，不可写时自动回退至 workspace 下 browser-tmp/shots
TMP_BASE="${TMPDIR:-/tmp}"
if [ ! -d "$TMP_BASE" ] || [ ! -w "$TMP_BASE" ]; then
  TMP_BASE="${PWD}/browser-tmp/shots"
  mkdir -p "$TMP_BASE"
fi

OUT_PNG="${POS[1]:-${TMP_BASE}/prism-shot-${BASE_NAME}.png}"
mkdir -p "$(dirname "$OUT_PNG")"

TMP_PROFILE="$(mktemp -d "${TMP_BASE%/}/prism-chrome-profile.XXXXXX")"
trap 'rm -rf "$TMP_PROFILE"' EXIT

FILE_URL="file://${ABS_HTML}"

COMMON_FLAGS=(
  "--no-sandbox"
  "--disable-gpu"
  "--no-first-run"
  "--no-default-browser-check"
  "--use-mock-keychain"
  "--password-store=basic"
  "--disable-sync"
  "--disable-extensions"
  "--user-data-dir=${TMP_PROFILE}"
  "--window-size=${WIDTH},${HEIGHT}"
  "--screenshot=${OUT_PNG}"
)
if [ "$HIDE_SCROLLBARS" -eq 1 ]; then
  COMMON_FLAGS+=("--hide-scrollbars")
fi

if [ "$(uname -s)" = "Linux" ]; then
  COMMON_FLAGS+=(
    "--disable-setuid-sandbox"
    "--disable-dev-shm-usage"
    "--font-render-hinting=none"
  )
  if [ -z "${FONTCONFIG_PATH:-}" ] && [ -d "/etc/fonts" ]; then
    export FONTCONFIG_PATH="/etc/fonts"
  fi
fi

if [ "$KIND" = "headless_shell" ]; then
  "$BIN" "--headless" "${COMMON_FLAGS[@]}" "$FILE_URL" >/dev/null 2>&1
else
  "$BIN" "--headless=new" "${COMMON_FLAGS[@]}" "$FILE_URL" >/dev/null 2>&1
fi

if [ -f "$OUT_PNG" ]; then
  SIZE="$(stat -f "%z" "$OUT_PNG" 2>/dev/null || stat -c "%s" "$OUT_PNG" 2>/dev/null || echo "?")"
  echo "✅ 截图已生成 [$KIND]: $OUT_PNG (${SIZE} bytes)"
else
  echo "❌ 截图失败：未生成目标文件 $OUT_PNG"
  exit 1
fi
