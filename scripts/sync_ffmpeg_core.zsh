#!/usr/bin/env zsh
set -euo pipefail

# --- config ---
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
DEST_DIR="${ROOT_DIR}/public/ffmpeg"
PKG_DIR="${ROOT_DIR}/node_modules/@ffmpeg/core"

# 抓 node_modules/@ffmpeg/core/package.json 版本，預設 0.12.6
CORE_CORE_PKG="${PKG_DIR}/package.json"
if [[ -f "$CORE_CORE_PKG" ]]; then
  CORE_DEP_VERSION="$(
    node - <<NODE
const pkg = require('${CORE_CORE_PKG}');
console.log(pkg.version);
NODE
  )"
else
  CORE_DEP_VERSION="0.12.6"
fi
CORE_DEP_VERSION="${CORE_DEP_VERSION//$'\n'/}"
CORE_DEP_VERSION="${CORE_DEP_VERSION#^}"
CORE_DEP_VERSION="${CORE_DEP_VERSION#~}"
CORE_DEP_VERSION="${CORE_DEP_VERSION:-0.12.6}"
CORE_BASE_URL="https://unpkg.com/@ffmpeg/core@${CORE_DEP_VERSION}/dist"

# --- helpers ---
function die() {
  echo "❌ $1" >&2
  exit 1
}

function first_match() {
  # usage: first_match "pattern"
  local pattern="$1"
  local found
  found="$(find "$PKG_DIR" -type f -name "$pattern" 2>/dev/null | head -n 1 || true)"
  echo "$found"
}

echo "🔎 Sync ffmpeg core assets from: $PKG_DIR"
[[ -d "$PKG_DIR" ]] || die "找不到 $PKG_DIR，請先 npm i -D @ffmpeg/core@0.12.6"

mkdir -p "$DEST_DIR"

CORE_JS="$(first_match 'ffmpeg-core.js')"
CORE_WASM="$(first_match 'ffmpeg-core.wasm')"
CORE_WORKER="$(first_match 'ffmpeg-core.worker.js')"

echo "CORE_JS=$CORE_JS"
echo "CORE_WASM=$CORE_WASM"
echo "CORE_WORKER=$CORE_WORKER"

[[ -n "$CORE_JS" ]] || die "找不到 ffmpeg-core.js"
[[ -n "$CORE_WASM" ]] || die "找不到 ffmpeg-core.wasm"

cp -f "$CORE_JS" "$DEST_DIR/ffmpeg-core.js"
cp -f "$CORE_WASM" "$DEST_DIR/ffmpeg-core.wasm"

# worker 檔有些版本可能不存在，改用本機 candidate 或 CDN fallback
FFMPEG_WORKER_CANDIDATE="${ROOT_DIR}/node_modules/@ffmpeg/ffmpeg/dist/esm/worker.js"

if [[ -z "$CORE_WORKER" ]]; then
  echo "⚠️  找不到本地 ffmpeg-core.worker.js，嘗試使用 @ffmpeg/ffmpeg 的 worker.js"
  if [[ -f "$FFMPEG_WORKER_CANDIDATE" ]]; then
    echo "使用候選 worker：$FFMPEG_WORKER_CANDIDATE"
    cp -f "$FFMPEG_WORKER_CANDIDATE" "$DEST_DIR/ffmpeg-core.worker.js"
  else
    echo "⚠️  找不到 @ffmpeg/ffmpeg 的 worker.js，改從 CDN 下載..."
    echo "WORKER_URL=${CORE_BASE_URL}/ffmpeg-core.worker.js"
    CORE_WORKER="${DEST_DIR}/ffmpeg-core.worker.js"
    curl -fLo "$CORE_WORKER" "${CORE_BASE_URL}/ffmpeg-core.worker.js" || die "無法從 CDN 下載 worker"
  fi
else
  cp -f "$CORE_WORKER" "$DEST_DIR/ffmpeg-core.worker.js"
fi

echo "✅ Copied to $DEST_DIR:"
ls -la "$DEST_DIR"
