#!/bin/sh
# Renders the Story events page (all tabs + old-format events), the World state page (10,000 entries, edits, import,
# condition builder), World > Events (Verdia nodes, states, placements, problems), Database > Characters,
# World > Conversations (outline, script box, Conversation node) and Database > Quests (stages, used by, problems) in a
# simulated browser; lines, background types, Why? and quest-owned lines (Habitat H1).
# The event, dialogue and quest tests also export what the editor saves to /tmp/verdia-studio-export for the game-side round trip.
# One-time: npm i --no-save esbuild jsdom        Run from the repo root: sh custom/tests/render/run.sh
cd "$(dirname "$0")" && ../../../node_modules/.bin/esbuild entry.tsx --bundle --platform=node --format=cjs --jsx=automatic --outfile=/tmp/story-render.cjs --alias:@src/GlobalStateProvider=./stub.tsx --external:jsdom --external:react --external:react-dom --external:styled-components --log-level=error \
  && ../../../node_modules/.bin/esbuild world_entry.tsx --bundle --platform=node --format=cjs --jsx=automatic --outfile=/tmp/world-render.cjs --alias:@src/GlobalStateProvider=./world_stub.tsx --external:jsdom --external:react --external:react-dom --external:styled-components --log-level=error \
  && node build_event.mjs && node build_event.mjs dialogue_entry.tsx /tmp/dialogue-render.cjs && node build_event.mjs quest_entry.tsx /tmp/quest-render.cjs && node build_event.mjs lines_entry.tsx /tmp/lines-render.cjs \
  && cd ../../.. && NODE_PATH=$PWD/node_modules node /tmp/story-render.cjs | grep -v deprecated && NODE_PATH=$PWD/node_modules node /tmp/world-render.cjs | grep -v deprecated \
  && rm -rf /tmp/verdia-studio-export && VERDIA_EXPORT=/tmp/verdia-studio-export NODE_PATH=$PWD/node_modules node /tmp/event-render.cjs | grep -v deprecated \
  && VERDIA_EXPORT=/tmp/verdia-studio-export NODE_PATH=$PWD/node_modules node /tmp/dialogue-render.cjs | grep -v deprecated \
  && VERDIA_EXPORT=/tmp/verdia-studio-export NODE_PATH=$PWD/node_modules node /tmp/quest-render.cjs | grep -v deprecated \
  && VERDIA_EXPORT=/tmp/verdia-studio-export NODE_PATH=$PWD/node_modules node /tmp/lines-render.cjs | grep -v deprecated
