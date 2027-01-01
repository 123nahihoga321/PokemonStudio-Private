#!/bin/sh
# World system, Studio event, dialogue, quest and lines tests and benchmarks (milestones 1-4, Habitat H1 to H5), against the PSDK fork's real script files.
# Usage from the repo root: sh custom/tests/world/run.sh <path to PSDK scripts folder>   (use Ruby 3.0, the version of the game)
# Run custom/tests/render/run.sh first: it exports what the event editor saves for the round-trip test.
set -e
export LANG=C.UTF-8 LC_ALL=C.UTF-8
DIR="$(cd "$(dirname "$0")" && pwd)"
WORK="$(mktemp -d)"
ruby "$DIR/world_test.rb" "$1" "$WORK"
ruby -W0 "$DIR/world_compat_test.rb" "$1"
WORK="$(mktemp -d)"
ruby -W0 "$DIR/world_events_test.rb" "$1" "$WORK" bench
WORK="$(mktemp -d)"
ruby -W0 "$DIR/world_dialogue_test.rb" "$1" "$WORK" bench /tmp/verdia-studio-export
WORK="$(mktemp -d)"
ruby -W0 "$DIR/world_quests_test.rb" "$1" "$WORK" bench /tmp/verdia-studio-export
WORK="$(mktemp -d)"
ruby -W0 "$DIR/world_lines_test.rb" "$1" "$WORK" bench
WORK="$(mktemp -d)"
ruby -W0 "$DIR/world_places_test.rb" "$1" "$WORK" bench /tmp/verdia-studio-export
WORK="$(mktemp -d)"
ruby -W0 "$DIR/world_jobs_test.rb" "$1" "$WORK" bench /tmp/verdia-studio-export
WORK="$(mktemp -d)"
ruby -W0 "$DIR/world_speed_check_test.rb" "$1" "$WORK"
for SIZE in "320 240" "400 240" "480 270"; do
  WORK="$(mktemp -d)"
  ruby -W0 "$DIR/world_picture_test.rb" "$1" "$WORK" $SIZE
done
WORK="$(mktemp -d)"
ruby -W0 "$DIR/world_checkpoints_test.rb" "$1" "$WORK"
WORK="$(mktemp -d)"
ruby -W0 "$DIR/world_meters_test.rb" "$1" "$WORK" bench /tmp/verdia-studio-export
WORK="$(mktemp -d)"
ruby -W0 "$DIR/world_facts_test.rb" "$1" "$WORK" bench /tmp/verdia-studio-export
WORK="$(mktemp -d)"
ruby -W0 "$DIR/world_scenes_test.rb" "$1" "$WORK" bench /tmp/verdia-studio-export
WORK="$(mktemp -d)"
ruby -W0 "$DIR/world_stage_test.rb" "$1" "$WORK" bench /tmp/verdia-studio-export
WORK="$(mktemp -d)"
ruby -W0 "$DIR/world_companions_test.rb" "$1" "$WORK" bench /tmp/verdia-studio-export
WORK="$(mktemp -d)"
ruby -W0 "$DIR/world_starts_test.rb" "$1" "$WORK" /tmp/verdia-studio-export
WORK="$(mktemp -d)"
ruby -W0 "$DIR/world_every_start_test.rb" "$1" "$WORK" /tmp/verdia-studio-export
WORK="$(mktemp -d)"
ruby -W0 "$DIR/world_linked_maps_test.rb" "$1" "$WORK" /tmp/verdia-studio-export
WORK="$(mktemp -d)"
ruby -W0 "$DIR/world_elsewhere_test.rb" "$1" "$WORK" bench /tmp/verdia-studio-export
WORK="$(mktemp -d)"
ruby -W0 "$DIR/world_together_test.rb" "$1" "$WORK" bench /tmp/verdia-studio-export
WORK="$(mktemp -d)"
ruby -W0 "$DIR/world_routines_test.rb" "$1" "$WORK" bench /tmp/verdia-studio-export
WORK="$(mktemp -d)"
ruby -W0 "$DIR/world_clock_test.rb" "$1" "$WORK" bench /tmp/verdia-studio-export
WORK="$(mktemp -d)"
ruby -W0 "$DIR/world_ways_test.rb" "$1" "$WORK" bench /tmp/verdia-studio-export
WORK="$(mktemp -d)"
ruby -W0 "$DIR/world_crowds_test.rb" "$1" "$WORK" bench /tmp/verdia-studio-export
ruby -W0 "$DIR/world_lives_test.rb" "$1" /tmp/verdia-studio-export
ruby -W0 "$DIR/world_asking_test.rb" "$1" /tmp/verdia-studio-export
WORK="$(mktemp -d)"
ruby "$DIR/world_bench.rb" "$1" "$WORK"
if [ -d /tmp/verdia-studio-export ]; then
  ruby -W0 "$DIR/world_roundtrip_test.rb" "$1" /tmp/verdia-studio-export
else
  echo "SKIP Studio -> game round trip (run custom/tests/render/run.sh first)"
fi
ruby -W0 "$DIR/world_named_test.rb" "$1" /tmp/verdia-studio-export
WORK="$(mktemp -d)"
ruby -W0 "$DIR/world_own_test.rb" "$1" "$WORK" bench
ruby -W0 "$DIR/world_own_real_test.rb" "$1"
