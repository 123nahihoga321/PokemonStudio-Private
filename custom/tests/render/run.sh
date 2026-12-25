#!/bin/sh
# Renders the Story events page (all tabs + old-format events), the World state page (10,000 entries, edits, import,
# condition builder) and World > Events (Verdia nodes, states, placements, problems) in a simulated browser.
# The event test also exports what the editor saves to /tmp/verdia-studio-export for the game-side round trip.
# One-time: npm i --no-save esbuild jsdom        Run from the repo root: sh custom/tests/render/run.sh
cd "$(dirname "$0")" && ../../../node_modules/.bin/esbuild entry.tsx --bundle --platform=node --format=cjs --jsx=automatic --outfile=/tmp/story-render.cjs --alias:@src/GlobalStateProvider=./stub.tsx --external:jsdom --external:react --external:react-dom --external:styled-components --log-level=error \
  && ../../../node_modules/.bin/esbuild world_entry.tsx --bundle --platform=node --format=cjs --jsx=automatic --outfile=/tmp/world-render.cjs --alias:@src/GlobalStateProvider=./world_stub.tsx --external:jsdom --external:react --external:react-dom --external:styled-components --log-level=error \
  && node build_event.mjs \
  && cd ../../.. && NODE_PATH=$PWD/node_modules node /tmp/story-render.cjs | grep -v deprecated && NODE_PATH=$PWD/node_modules node /tmp/world-render.cjs | grep -v deprecated \
  && rm -rf /tmp/verdia-studio-export && VERDIA_EXPORT=/tmp/verdia-studio-export NODE_PATH=$PWD/node_modules node /tmp/event-render.cjs | grep -v deprecated
