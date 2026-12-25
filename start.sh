#!/usr/bin/env bash
set -Eeuo pipefail

PROJECT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
cd "$PROJECT_DIR"
export PROJECT_DIR
PORT="${PORT:-3000}"
export PORT

[[ "$PORT" =~ ^[0-9]+$ ]] && (( PORT > 0 && PORT < 65536 )) || { echo "PORT must be between 1 and 65535." >&2; exit 1; }

if [[ -f package.json ]]; then
  if [[ -f package-lock.json || -f npm-shrinkwrap.json ]]; then
    /usr/bin/time -p npm ci --no-audit --no-fund
  else
    /usr/bin/time -p npm install --no-audit --no-fund
  fi
  has_build="$(/usr/bin/time -p node -e 'const p=require("./package.json"); process.stdout.write(p.scripts?.build ? "yes" : "no")')"
  if [[ "$has_build" == yes ]]; then
    /usr/bin/time -p npm run build
  fi
fi

if [[ -f "$PROJECT_DIR/dist/index.html" ]]; then
  STATIC_DIR="$PROJECT_DIR/dist"
elif [[ -f "$PROJECT_DIR/index.html" ]]; then
  STATIC_DIR="$PROJECT_DIR"
else
  # Keep an absent application from making the worker's preview endpoint unusable.
  # This diagnostic shell is not a substitute for the project's actual game build.
  STATIC_DIR="$PROJECT_DIR/dist"
  /usr/bin/time -p mkdir -p "$STATIC_DIR"
  /usr/bin/time -p node - "$STATIC_DIR/index.html" <<'NODE'
const fs = require('node:fs');
const output = process.argv[2];
const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>PlayGround — build required</title>
<style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:#10151d;color:#eff4ff;font:16px/1.6 system-ui,sans-serif}.card{width:min(680px,100%);padding:clamp(28px,6vw,56px);border:1px solid #334154;border-radius:24px;background:linear-gradient(145deg,#1c2634,#141a24);box-shadow:0 24px 80px #0006}small{color:#78e0c1;text-transform:uppercase;letter-spacing:.16em;font-weight:700}h1{margin:14px 0;font-size:clamp(2rem,6vw,3.4rem);line-height:1.1}p{color:#b6c2d2}.note{margin-top:28px;padding:16px 18px;border-left:3px solid #f2b766;background:#ffffff08;color:#e7d2b4}
</style></head><body><main class="card"><small>PlayGround · preview</small><h1>Build required</h1><p>The project directory currently has no application entry point or build script. The preview server is running, but this diagnostic page is not the game.</p><div class="note">Add the game source and a build that creates <code>dist/index.html</code>, or provide a root <code>index.html</code>.</div></main></body></html>`;
fs.writeFileSync(output, html);
NODE
fi

# The deployment manifest is worker metadata; the site and build stay in PROJECT_DIR.
METADATA_DIR="${OPENCODE_WEB_DIR:-/home/runner/work/_temp/omgithub-web}"
/usr/bin/time -p mkdir -p "$METADATA_DIR"
/usr/bin/time -p node - "$PROJECT_DIR" "$STATIC_DIR" "$METADATA_DIR/deployment-output.json" <<'NODE'
const fs = require('node:fs');
const path = require('node:path');
const [project, directory, output] = process.argv.slice(2).map(value => path.resolve(value));
if (directory !== project && !directory.startsWith(project + path.sep)) {
  throw new Error('Built static directory must be inside PROJECT_DIR.');
}
if (!fs.existsSync(path.join(directory, 'index.html'))) {
  throw new Error('Built static directory must contain index.html.');
}
fs.writeFileSync(output, JSON.stringify({ project, directory }, null, 2) + '\n');
NODE

# Keep the server in the foreground so the controller can supervise it.
exec /usr/bin/time -p node --input-type=module - "$STATIC_DIR" "$PORT" <<'NODE'
import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';

const root = resolve(process.argv[2]);
const port = Number(process.argv[3]);
const mime = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.ico': 'image/x-icon', '.glb': 'model/gltf-binary',
  '.wasm': 'application/wasm'
};

const server = createServer((request, response) => {
  let pathname;
  try { pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname); }
  catch { response.writeHead(400).end('Bad request'); return; }
  let file = resolve(root, `.${pathname}`);
  if (file !== root && !file.startsWith(root + sep)) {
    response.writeHead(403).end('Forbidden');
    return;
  }
  try {
    if (statSync(file).isDirectory()) file = resolve(file, 'index.html');
  } catch {
    // Support client-side routes by serving the app shell for extensionless paths.
    if (!extname(pathname)) file = resolve(root, 'index.html');
  }
  try {
    const stat = statSync(file);
    if (!stat.isFile()) throw new Error('Not a file');
    response.writeHead(200, { 'Content-Type': mime[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    createReadStream(file).pipe(response);
  } catch {
    response.writeHead(404).end('Not found');
  }
});
server.listen(port, '0.0.0.0', () => console.log(`Static app served from ${root} on port ${port}`));
NODE
