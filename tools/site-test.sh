#!/bin/sh
export LD_LIBRARY_PATH=/workspace/work/pwlibs:$LD_LIBRARY_PATH
# fall back to the sandbox-local browser cache when the default one is absent
[ -d "$HOME/.cache/ms-playwright" ] || export PLAYWRIGHT_BROWSERS_PATH="${PLAYWRIGHT_BROWSERS_PATH:-/workspace/work/pw-browsers}"
cd "$(dirname "$0")/.." && node tools/build.mjs && node tools/site-test.mjs "$@"
