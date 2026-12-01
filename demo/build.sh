#!/usr/bin/env bash
# يبني نسخة المعاينة: bash demo/build.sh <مجلد الإخراج>
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="${1:-$ROOT/demo/dist}"
TMP="$(mktemp -d)"
cd "$ROOT/app"
EXPO_PUBLIC_API_URL=https://api.demo.iraqfit EXPO_OFFLINE=1 EXPO_NO_DOCTOR=1 CI=1 npx expo export --platform web --output-dir "$TMP/web" > "$TMP/export.log" 2>&1 || { tail -20 "$TMP/export.log"; exit 1; }
cd "$ROOT/demo"
NODE_PATH="$ROOT/demo/node_modules:$ROOT/server/node_modules" npx esbuild shim.js --bundle --format=iife --platform=browser --minify --target=safari15 \
  --loader:.sql=text --loader:.jpg=binary --alias:cloudflare:workers=./cf-stub.js \
  --external:fs --external:path --external:crypto --outfile="$TMP/demo-shim.js" --log-level=warning
python3 "$ROOT/demo/assemble.py" "$TMP/web" "$TMP/demo-shim.js" "$OUT"
rm -rf "$TMP"
