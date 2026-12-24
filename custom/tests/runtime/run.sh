#!/bin/sh
# Runs the story-events runtime against PSDK's real quest code.
# Usage from the repo root: sh custom/tests/runtime/run.sh <path to PSDK scripts folder>   (needs Ruby 3.x)
set -e
DIR="$(cd "$(dirname "$0")" && pwd)"
WORK="$(mktemp -d)"
mkdir -p "$WORK/Data/Studio/quests"
ruby -r "$DIR/rpg_stub.rb" "$DIR/quest_runtime_test.rb" "$1/4_Systems_800_Quest.rb" "$WORK" | grep -v "script loaded"
