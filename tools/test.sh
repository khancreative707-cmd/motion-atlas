#!/bin/sh
# wrapper: sandbox lacks a few chromium libs; they live in /workspace/work/pwlibs
export LD_LIBRARY_PATH=/workspace/work/pwlibs:$LD_LIBRARY_PATH
cd "$(dirname "$0")/.." && node tools/test.mjs "$@"
