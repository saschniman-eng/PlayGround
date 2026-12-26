#!/usr/bin/env bash
set -euo pipefail

CAPTURE_URL="${CAPTURE_URL:?CAPTURE_URL must be set}"
CAPTURE_DIR="${CAPTURE_DIR:?CAPTURE_DIR must be set}"
run() { /usr/bin/time -p "$@"; }

run mkdir -p "$CAPTURE_DIR"
run test -x "$(command -v playwright-cli)"
session="capture-$$"
opened=false
cleanup() {
  if [[ "$opened" == true ]]; then
    /usr/bin/time -p playwright-cli -s="$session" close >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT

# Browser installation, launch, and navigation failures are temporary infrastructure failures.
opened=true
if ! run playwright-cli -s="$session" open "$CAPTURE_URL"; then
  exit 75
fi
if ! run playwright-cli -s="$session" eval 'document.readyState'; then
  exit 75
fi
# Let the canvas animation render, then fail as a project defect if its expected UI is absent.
run sleep 2
render_check="$(/usr/bin/time -p playwright-cli --raw -s="$session" eval 'Boolean(document.querySelector("#game") && document.querySelector("#game").width > 0 && document.querySelector("#start") && document.title === "Alpine Rush")')" || { echo 'Capture render check could not run.' >&2; exit 75; }
if [[ "$render_check" != true ]]; then
  echo 'Capture render check failed: Alpine Rush canvas or start UI is missing.' >&2
  exit 1
fi
run playwright-cli -s="$session" resize 1280 800
run playwright-cli -s="$session" screenshot --filename="$CAPTURE_DIR/final-desktop.png"
run playwright-cli -s="$session" resize 390 844
run playwright-cli -s="$session" screenshot --filename="$CAPTURE_DIR/final-mobile.png"
