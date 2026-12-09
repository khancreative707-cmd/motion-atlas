#!/bin/sh
export LD_LIBRARY_PATH=/workspace/work/pwlibs:$LD_LIBRARY_PATH
cd "$(dirname "$0")/.." && node tools/build.mjs && node tools/site-test.mjs "$@"
