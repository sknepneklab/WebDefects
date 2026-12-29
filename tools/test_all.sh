#!/bin/bash
# Builds the engine natively and as WebAssembly and runs all tests, several at a time.
#
#   tools/test_all.sh [--no-build] [text]        with a text, only the tests that have it in their name
#
# Needs CMake, a C++17 compiler, Node, Emscripten (source emsdk_env.sh first), and Python with NumPy. JOBS sets how many
# tests run at the same time (default 6), and PYTHON which Python is used (default python3).

set -euo pipefail
cd "$(dirname "$0")/.."
export JOBS="${JOBS:-6}" PYTHON="${PYTHON:-python3}" PYTHONDONTWRITEBYTECODE=1 OPENBLAS_NUM_THREADS=1 MKL_NUM_THREADS=1 OMP_NUM_THREADS=1
export logs=$(mktemp -d "${TMPDIR:-/tmp}/webdefects.XXXXXX")
trap 'rm -rf "$logs"' EXIT

if [ "${1:-}" = "--no-build" ]; then shift; else
  native() { cmake -S . -B build -DCMAKE_BUILD_TYPE=Release && cmake --build build --parallel "$JOBS"; }
  native > "$logs/native" 2>&1 & one=$!
  tools/build_web.sh > "$logs/web" 2>&1 & two=$!
  wait $one || { cat "$logs/native"; exit 1; }
  wait $two || { cat "$logs/web"; exit 1; }
fi
export only="${1:-}"

part() {                                       # name, command and its arguments
  case "$1" in *"$only"*) ;; *) return 0 ;; esac
  log="$logs/$(echo "$1" | tr -c 'a-zA-Z0-9\n' '_')" from=$SECONDS
  if "${@:2}" > "$log" 2>&1; then echo "ok      $1 ($((SECONDS - from)) s)"; else echo "FAILED  $1"; grep -i 'fail\|error' "$log" | head; exit 1; fi
}
compare() { node tests/compare.mjs "$logs/compare" "$1" && "$PYTHON" tests/compare.py "$logs/compare/$1.json"; }
export -f part compare
{
  # The long ones first
  for group in stiffness_64 stiffness_32 stiffness_16 heat heat_partners heat_taken_away strings quench split walls cone curvature holes aster sphere pair same hands free; do printf 'physics: %s\0physics\0%s\0' "$group" "$group"; done
  for group in lattice mixed box disc ring sphere ellipsoid torus bump cone pretzel splay_flat bend_flat splay_curved bend_curved; do printf 'NumPy: %s\0compare\0%s\0' "$group" "$group"; done
  for group in examples_1 examples_2 examples_3 examples_4 examples_5 settings tools changes heat analysis narrow files; do printf 'whole page: %s\0whole\0%s\0' "$group" "$group"; done
  for group in finer_sphere finer_disc energy charges buttons_1 buttons_2 buttons_3 order theory running commands partners cooling scan refusals saving references texts files; do printf 'page: %s\0page\0%s\0' "$group" "$group"; done
  for group in meshes charges slope pair rings contrast hands loops stiffness symmetries mixtures cold counting repeating refusals; do printf 'WebAssembly: %s\0web\0%s\0engine: %s\0engine\0%s\0' "$group" "$group" "$group" "$group"; done
} | xargs -0 -n 3 -P "$JOBS" bash -c 'case "$1" in
  engine) part "$0" ./build/engine_tests "$2" ;;
  web) part "$0" node build-wasm/engine_tests.js "$2" ;;
  compare) part "$0" compare "$2" ;;
  *) part "$0" node "tests/$1.mjs" "$2" ;;
esac' && echo "all tests passed" || { echo "some tests FAILED"; exit 1; }
