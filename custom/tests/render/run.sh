#!/bin/sh
# Renders World > Memory (10,000 entries, meters, situations, import,
# pickers), World > Events (Verdia nodes, states, placements, problems), World > Characters,
# World > Scenes (the page they are written on, Conversation node; its rows and edits: scene_rows.tsx; who and where it is played: scene_play.tsx) and World > Quests (stages, used by, problems) in a
# simulated browser; lines, background types, Why? and quest-owned lines (Habitat H1).
# The event, dialogue and quest tests also export what the editor saves to /tmp/verdia-studio-export for the game-side round trip.
# scene_stage.tsx: steps that move people and the camera (H5.1); scene_along.tsx: who comes along, poses (H5.2); scene_starts.tsx: scenes that start in an area (H5.3); scene_moments.tsx: the moments of the stage (H5.3), exported so that the game's code can be compared with them; every_start.tsx: "Try every start" (H5.3c), exported too; linked_maps.tsx: maps side by side, exported too; elsewhere.tsx: another place without the player (H5.3d), exported too; together.tsx: at the same time (H5.4), exported too; scene_ways.tsx: the way someone walks (Habitat H5.1), exported so that the game's search can be compared with it.
# sound_lengths.mjs: how long sound files are, exported too (H5.4.1).
# clock.mjs: the hours of the day, exported too, and the clock a project is given when it is opened (H3.2a).
# day_strip.tsx: somebody's day hour by hour, exported too, edges, problems of a day (H3.2b).
# ways.tsx: from map to map, and "… is at …", exported too (H3.3).
# crowds.tsx: people who fill an area, exported too (H3.4).
# moments.tsx: what each Pokémon remembers, exported too (P1.1). asking.tsx: asking about a Pokémon (P1.2), with 400 questions the game answers as well. named.tsx: choosing, changing and naming one (P1.3), exported too. own.tsx: the player's own Pokémon in a scene (P2), 200 random scenes and the evening at a fire exported too.
# Last: the files of the removed Story events leave a project that is opened (story_retire.mjs).
# One-time: npm i --no-save esbuild jsdom        Run from the repo root: sh custom/tests/render/run.sh
cd "$(dirname "$0")" && ../../../node_modules/.bin/esbuild world_entry.tsx --bundle --platform=node --format=cjs --jsx=automatic --outfile=/tmp/world-render.cjs --alias:@src/GlobalStateProvider=./world_stub.tsx --external:jsdom --external:react --external:react-dom --external:styled-components --log-level=error \
  && node build_event.mjs && node build_event.mjs dialogue_entry.tsx /tmp/dialogue-render.cjs && node build_event.mjs quest_entry.tsx /tmp/quest-render.cjs && node build_event.mjs lines_entry.tsx /tmp/lines-render.cjs \
  && node build_event.mjs scene_rows.tsx /tmp/scene-rows.cjs && node build_event.mjs scene_play.tsx /tmp/scene-play.cjs && node build_event.mjs scene_stage.tsx /tmp/scene-stage.cjs && node build_event.mjs scene_along.tsx /tmp/scene-along.cjs && node build_event.mjs scene_starts.tsx /tmp/scene-starts.cjs && node build_event.mjs scene_moments.tsx /tmp/scene-moments.cjs && node build_event.mjs every_start.tsx /tmp/every-start.cjs && node build_event.mjs linked_maps.tsx /tmp/linked-maps.cjs && node build_event.mjs elsewhere.tsx /tmp/elsewhere.cjs && node build_event.mjs together.tsx /tmp/together.cjs && node build_event.mjs day_strip.tsx /tmp/day-strip.cjs && node build_event.mjs ways.tsx /tmp/ways.cjs && node build_event.mjs crowds.tsx /tmp/crowds.cjs && node build_event.mjs moments.tsx /tmp/moments.cjs && node build_event.mjs asking.tsx /tmp/asking.cjs && node build_event.mjs named.tsx /tmp/named.cjs && node build_event.mjs own.tsx /tmp/own.cjs \
  && cd ../../.. && NODE_PATH=$PWD/node_modules node /tmp/world-render.cjs | grep -v deprecated \
  && rm -rf /tmp/verdia-studio-export && VERDIA_EXPORT=/tmp/verdia-studio-export NODE_PATH=$PWD/node_modules node /tmp/event-render.cjs | grep -v deprecated \
  && VERDIA_EXPORT=/tmp/verdia-studio-export NODE_PATH=$PWD/node_modules node /tmp/dialogue-render.cjs | grep -v deprecated \
  && VERDIA_EXPORT=/tmp/verdia-studio-export NODE_PATH=$PWD/node_modules node /tmp/quest-render.cjs | grep -v deprecated \
  && VERDIA_EXPORT=/tmp/verdia-studio-export NODE_PATH=$PWD/node_modules node /tmp/lines-render.cjs | grep -v deprecated \
  && node_modules/.bin/esbuild custom/tests/render/scene_ways.tsx --bundle --platform=node --format=cjs --outfile=/tmp/scene-ways.cjs --log-level=error && VERDIA_EXPORT=/tmp/verdia-studio-export node /tmp/scene-ways.cjs \
  && NODE_PATH=$PWD/node_modules node /tmp/scene-rows.cjs && NODE_PATH=$PWD/node_modules node /tmp/scene-play.cjs && NODE_PATH=$PWD/node_modules node /tmp/scene-stage.cjs && NODE_PATH=$PWD/node_modules node /tmp/scene-along.cjs && NODE_PATH=$PWD/node_modules node /tmp/scene-starts.cjs && VERDIA_EXPORT=/tmp/verdia-studio-export NODE_PATH=$PWD/node_modules node /tmp/scene-moments.cjs && VERDIA_EXPORT=/tmp/verdia-studio-export NODE_PATH=$PWD/node_modules node /tmp/every-start.cjs && VERDIA_EXPORT=/tmp/verdia-studio-export NODE_PATH=$PWD/node_modules node /tmp/linked-maps.cjs && VERDIA_EXPORT=/tmp/verdia-studio-export NODE_PATH=$PWD/node_modules node /tmp/elsewhere.cjs && VERDIA_EXPORT=/tmp/verdia-studio-export NODE_PATH=$PWD/node_modules node /tmp/together.cjs \
  && VERDIA_EXPORT=/tmp/verdia-studio-export node custom/tests/render/sound_lengths.mjs \
  && VERDIA_EXPORT=/tmp/verdia-studio-export node custom/tests/render/clock.mjs \
  && VERDIA_EXPORT=/tmp/verdia-studio-export NODE_PATH=$PWD/node_modules node /tmp/day-strip.cjs \
  && VERDIA_EXPORT=/tmp/verdia-studio-export NODE_PATH=$PWD/node_modules node /tmp/ways.cjs \
  && VERDIA_EXPORT=/tmp/verdia-studio-export NODE_PATH=$PWD/node_modules node /tmp/crowds.cjs \
  && VERDIA_EXPORT=/tmp/verdia-studio-export NODE_PATH=$PWD/node_modules node /tmp/moments.cjs | grep -v Router \
  && VERDIA_EXPORT=/tmp/verdia-studio-export NODE_PATH=$PWD/node_modules node /tmp/asking.cjs | grep -v Router \
  && VERDIA_EXPORT=/tmp/verdia-studio-export NODE_PATH=$PWD/node_modules node /tmp/named.cjs | grep -v Router \
  && VERDIA_EXPORT=/tmp/verdia-studio-export NODE_PATH=$PWD/node_modules node /tmp/own.cjs | grep -v Router \
  && node custom/tests/render/story_retire.mjs
