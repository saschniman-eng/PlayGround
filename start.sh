#!/usr/bin/env bash
set -euo pipefail

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
PORT="${PORT:-3000}"
OUTPUT_DIR="$PROJECT_ROOT/dist"
METADATA_DIR="${OPENCODE_WEB_DIR:-/home/runner/work/_temp/omgithub-web}"
export OPENCODE_WEB_DIR="$METADATA_DIR"

/usr/bin/time -p mkdir -p "$OUTPUT_DIR"
/usr/bin/time -p find "$OUTPUT_DIR" -mindepth 1 -maxdepth 1 -exec rm -rf {} +
/usr/bin/time -p cp -f "$PROJECT_ROOT/index.html" "$PROJECT_ROOT/style.css" "$PROJECT_ROOT/game.js" "$OUTPUT_DIR/"
/usr/bin/time -p mkdir -p "$METADATA_DIR"
/usr/bin/time -p python3 -c 'import json, os; path=os.path.join(os.environ["OPENCODE_WEB_DIR"], "deployment-output.json"); os.makedirs(os.environ["OPENCODE_WEB_DIR"], exist_ok=True); open(path,"w",encoding="utf-8").write(json.dumps({"project":"/home/runner/work/PlayGround/PlayGround","directory":"/home/runner/work/PlayGround/PlayGround/dist"}))'

cd "$OUTPUT_DIR"
exec /usr/bin/time -p python3 -m http.server "$PORT" --bind 0.0.0.0 --directory "$OUTPUT_DIR"
