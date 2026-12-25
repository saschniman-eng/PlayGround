#!/usr/bin/env bash
set -Eeuo pipefail

PROJECT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
cd "$PROJECT_DIR"
[[ -n "${CAPTURE_URL:-}" ]] || { echo 'CAPTURE_URL is required.' >&2; exit 1; }
[[ -n "${CAPTURE_DIR:-}" ]] || { echo 'CAPTURE_DIR is required.' >&2; exit 1; }

# Capture evidence belongs in the worker's temp area, never in the source tree.
mkdir -p -- "$CAPTURE_DIR"
CAPTURE_DIR="$(cd -- "$CAPTURE_DIR" && pwd -P)"
case "$CAPTURE_DIR/" in
  "$PROJECT_DIR/"*) echo 'CAPTURE_DIR must be outside the project source directory.' >&2; exit 1 ;;
esac
export PROJECT_DIR CAPTURE_DIR

/usr/bin/time -p node --input-type=module - <<'NODE'
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const runtime = join(process.env.HOME, '.local/share/omgithub-playwright');
const require = createRequire(join(runtime, 'package.json'));
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch (error) {
  console.error('Playwright is not available:', error.message);
  process.exit(75);
}

let config;
try {
  config = JSON.parse(readFileSync(join(runtime, process.platform === 'darwin' ? 'metal.json' : 'linux.json'), 'utf8'));
  if (process.platform === 'linux') process.env.DISPLAY ||= ':' + readFileSync(join(runtime, 'display'), 'utf8').trim();
} catch (error) {
  console.error('Browser capture configuration is unavailable:', error.message);
  process.exit(75);
}

const url = process.env.CAPTURE_URL;
try {
  const parsed = new URL(url);
  if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('CAPTURE_URL must use HTTP or HTTPS.');
} catch (error) {
  console.error(error.message);
  process.exit(1);
}

mkdirSync(process.env.CAPTURE_DIR, { recursive: true });
let browser;
let exitCode = 0;
const temporary = error => Object.assign(error, { captureExitCode: 75 });
try {
  browser = await chromium.launch({ ...config.browser.launchOptions, timeout: 30000 }).catch(temporary);
  for (const [name, width, height] of [['desktop', 1440, 900], ['mobile', 390, 844]]) {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 }).catch(temporary);
    page.setDefaultTimeout(30000);
    page.on('pageerror', error => console.error(`Page rendering error (${name}): ${error.message}`));
    let response;
    try {
      response = await page.goto(url, { waitUntil: 'load', timeout: 45000 });
    } catch (error) {
      throw temporary(error);
    }
    if (!response?.ok()) {
      const status = response?.status();
      throw Object.assign(new Error(`Preview returned HTTP ${status ?? 'no response'} at ${url}`), {
        captureExitCode: !status || [408, 429, 500, 502, 503, 504].includes(status) ? 75 : 1
      });
    }
    const selector = process.env.CAPTURE_READY_SELECTOR || 'body';
    try {
      await page.locator(selector).waitFor({ state: 'visible', timeout: 30000 });
      await page.waitForFunction(() => document.fonts.status === 'loaded', { timeout: 30000 });
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const rendered = await page.evaluate(() => {
        const body = document.body;
        if (!body) return false;
        const candidates = [body, ...body.querySelectorAll('canvas, main, section, svg, img, button, [role="application"]')];
        return candidates.some(element => {
          const rect = element.getBoundingClientRect();
          const style = getComputedStyle(element);
          return rect.width > 1 && rect.height > 1 && style.display !== 'none' && style.visibility !== 'hidden' && Number(style.opacity) > 0;
        });
      });
      if (!rendered) throw new Error(`No visible rendered content found at ${url}`);
      await page.screenshot({ path: join(process.env.CAPTURE_DIR, `final-${name}.png`), timeout: 30000 });
    } catch (error) {
      if (error.name === 'TimeoutError' || !browser.isConnected()) throw temporary(error);
      throw error;
    } finally {
      await page.close().catch(() => {});
    }
    console.log(`Saved ${name} capture at ${width}x${height}: ${join(process.env.CAPTURE_DIR, `final-${name}.png`)}`);
  }
} catch (error) {
  console.error(error);
  exitCode = error.captureExitCode || 1;
} finally {
  try { await browser?.close(); }
  catch (error) { console.error('Could not close capture browser:', error); exitCode ||= 75; }
}
process.exitCode = exitCode;
NODE
