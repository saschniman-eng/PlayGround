#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
DIST_DIR="$PROJECT_DIR/dist"
PORT="${PORT:-3000}"
DEPLOYMENT_OUTPUT="/home/runner/work/_temp/omgithub-web/deployment-output.json"
run() { /usr/bin/time -p "$@"; }

cd "$PROJECT_DIR"
run test -f "$PROJECT_DIR/public/index.html"
run mkdir -p "$DIST_DIR" "$(dirname "$DEPLOYMENT_OUTPUT")"
# This is a dependency-free static project; copying public assets is its build step.
run find "$DIST_DIR" -mindepth 1 -maxdepth 1 -exec rm -rf -- {} +
run cp -a "$PROJECT_DIR/public/." "$DIST_DIR/"
run python3 -c 'import json,sys; json.dump({"project":sys.argv[1],"directory":sys.argv[2]},open(sys.argv[3],"w"),indent=2); print()' "$PROJECT_DIR" "$DIST_DIR" "$DEPLOYMENT_OUTPUT"

# Keep the static server in the foreground for the controller-owned tmux session.
run python3 -m http.server "$PORT" --bind 0.0.0.0 --directory "$DIST_DIR"
