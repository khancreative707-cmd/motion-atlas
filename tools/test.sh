#!/bin/sh
# wrapper: sandbox lacks a few chromium libs; they live in /workspace/work/pwlibs
# order: JSX/JS parse check -> component harness (desktop/mobile/reduced) -> audio render check (full runs / string-nav)
export LD_LIBRARY_PATH=/workspace/work/pwlibs:$LD_LIBRARY_PATH
cd "$(dirname "$0")/.." || exit 1
node tools/check-jsx.mjs "$@" || exit 1
node tools/test.mjs "$@" || exit 1
case " $* " in
  "  "|*" string-nav "*) node tools/audio-test.mjs || exit 1 ;;
esac
