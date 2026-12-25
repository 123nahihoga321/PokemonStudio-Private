#!/bin/sh
# World system tests and benchmarks (milestone 1), against the PSDK fork's real script files.
# Usage from the repo root: sh custom/tests/world/run.sh <path to PSDK scripts folder>   (needs Ruby 3.x)
set -e
DIR="$(cd "$(dirname "$0")" && pwd)"
WORK="$(mktemp -d)"
ruby "$DIR/world_test.rb" "$1" "$WORK"
ruby -W0 "$DIR/world_compat_test.rb" "$1" "$DIR/../../psdk-scripts"
WORK="$(mktemp -d)"
ruby "$DIR/world_bench.rb" "$1" "$WORK"
