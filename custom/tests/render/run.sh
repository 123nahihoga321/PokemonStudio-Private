#!/bin/sh
# Renders the Story events page (all tabs + old-format events) and the World state page (10,000 entries, edits, import,
# condition builder) in a simulated browser and fails on any crash.
# One-time: npm i --no-save esbuild jsdom        Run from the repo root: sh custom/tests/render/run.sh
cd "$(dirname "$0")" && ../../../node_modules/.bin/esbuild entry.tsx --bundle --platform=node --format=cjs --jsx=automatic --outfile=/tmp/story-render.cjs --alias:@src/GlobalStateProvider=./stub.tsx --external:jsdom --external:react --external:react-dom --external:styled-components --log-level=error \
  && ../../../node_modules/.bin/esbuild world_entry.tsx --bundle --platform=node --format=cjs --jsx=automatic --outfile=/tmp/world-render.cjs --alias:@src/GlobalStateProvider=./world_stub.tsx --external:jsdom --external:react --external:react-dom --external:styled-components --log-level=error \
  && cd ../../.. && NODE_PATH=$PWD/node_modules node /tmp/story-render.cjs | grep -v deprecated && NODE_PATH=$PWD/node_modules node /tmp/world-render.cjs | grep -v deprecated
