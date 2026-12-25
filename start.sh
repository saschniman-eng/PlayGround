#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$PROJECT_DIR"
PORT="${PORT:-3000}"
BUILT_DIR="$PROJECT_DIR/dist"
DEPLOYMENT_DIR="${OPENCODE_WEB_DIR:-${RUNNER_TEMP:-/home/runner/work/_temp}/omgithub-web}"
DEPLOYMENT_FILE="$DEPLOYMENT_DIR/deployment-output.json"

[[ "$PORT" =~ ^[0-9]+$ ]] && (( PORT > 0 && PORT < 65536 )) || { echo "PORT must be between 1 and 65535." >&2; exit 1; }

if [[ -f "$PROJECT_DIR/package.json" ]]; then
  if [[ -f "$PROJECT_DIR/package-lock.json" ]]; then
    /usr/bin/time -p npm ci --no-audit --no-fund
  else
    /usr/bin/time -p npm install --no-audit --no-fund
  fi
  if /usr/bin/time -p node -e 'const p=require(process.argv[1]); process.exit(p.scripts?.build ? 0 : 1)' "$PROJECT_DIR/package.json"; then
    /usr/bin/time -p npm run build
  elif [[ ! -f "$BUILT_DIR/index.html" ]]; then
    echo "package.json has no build script and dist/index.html is missing." >&2
    exit 1
  fi
elif [[ -f "$PROJECT_DIR/index.html" ]]; then
  /usr/bin/time -p rm -rf "$BUILT_DIR"
  /usr/bin/time -p mkdir -p "$BUILT_DIR"
  /usr/bin/time -p bash -c 'tar -C "$1" --exclude=./.git --exclude=./dist --exclude=./node_modules --exclude=./.agents --exclude=./.github --exclude=./.omgithub -cf - . | tar -C "$2" -xf -' _ "$PROJECT_DIR" "$BUILT_DIR"
fi

if [[ ! -f "$BUILT_DIR/index.html" ]]; then
  echo "No built static application found. Add a root index.html or build output at $BUILT_DIR/index.html." >&2
  exit 1
fi

BUILT_ABS="$(/usr/bin/time -p realpath "$BUILT_DIR")"
PROJECT_ABS="$(/usr/bin/time -p realpath "$PROJECT_DIR")"
case "$BUILT_ABS/" in
  "$PROJECT_ABS/"*) ;;
  *) echo "Built static directory must remain inside PROJECT_DIR." >&2; exit 1 ;;
esac
/usr/bin/time -p mkdir -p "$DEPLOYMENT_DIR"
/usr/bin/time -p node -e 'const fs=require("node:fs"); const out={project:process.argv[1],directory:process.argv[2]}; fs.writeFileSync(process.argv[3], JSON.stringify(out));' "$PROJECT_ABS" "$BUILT_ABS" "$DEPLOYMENT_FILE"
export PORT
exec /usr/bin/time -p python3 -m http.server "$PORT" --bind 0.0.0.0 --directory "$BUILT_DIR"
