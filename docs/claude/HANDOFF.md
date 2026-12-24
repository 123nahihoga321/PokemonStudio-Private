# Working agreements (read first in a new conversation)

Read this file and `CUSTOM_CHANGES.md` instead of re-auditing the codebase.

- Ecosystem: Pokémon Studio (editor) + PSDK (runtime) + Tiled (maps). No RPG Maker XP for events.
- Branches: work on `claude/development` and feature branches; never commit to `main`; never push upstream.
- Delivery: Claude cannot push. Each milestone is one commit, delivered as a `git format-patch` file applied with `git am`.
- Story events: editor `src/views/pages/database/StoryEvents.page.tsx`; runtime `custom/psdk-scripts/00200_story_events.rb`.
  After editing the Ruby file run `node scripts/syncStoryScript.cjs` (Studio bundles it and installs it into
  `<game>/scripts/` when the Story events page opens). PSDK only loads project scripts named `NNNNN_name.rb`.
- Claude cannot run PSDK or Studio. Each milestone ends with the owner playtesting in debug mode and sending console lines.
  PSDK source for audits: the owner's uploaded `scripts.rar` (the PSDK submodule is on GitLab, unreachable from Claude).

## Checks to run before each delivery
- `npx tsc --noEmit -p .` (one upstream error in `@electron-forge/plugin-vite` is expected)
- `npx eslint src/views/pages/database/StoryEvents.page.tsx` (0 errors)
- `npm i --no-save esbuild jsdom && sh custom/tests/render/run.sh` (every line PASS, no THROWN)
- `sh custom/tests/runtime/run.sh <PSDK scripts folder>` (runs the runtime against PSDK's real quest code)
