# Working agreements (read first in a new conversation)

Read this file and `CUSTOM_CHANGES.md` instead of re-auditing the codebase.

## What we are building
A professional-quality, extensible Pokémon RPG development platform on Pokémon Studio (editor) + PSDK (runtime) + Tiled (maps),
with a reference game set in Verdia. It is not a battle simulator or a lightly modified Studio. The owner is a non-programmer
(creative director and playtester); Claude is lead developer and technical architect. Target PC: Windows, Intel HD 4400, 8 GB RAM.
Top priority: event creation in Studio (NPC behaviour, interactions, quests, cutscenes) that is easy to use and flexible.

Every major feature is checked for knock-on effects across: Pokémon data and battles, quests and events, NPCs/dialogue/relationships,
factions and world state, NPC and trainer AI, maps and encounters, save/load, menus and UI editors, PSDK runtime integration.

## How we work
- One coherent milestone at a time, each tested and committed as a Git checkpoint. Architecture quality before speed.
- Save the owner's Claude Pro usage: no re-reading the whole codebase, no repeating finished analysis, no regenerating unchanged
  files, no overlapping patches, keep conversations short (start a new one per milestone).
- When proposing the next task, add a short block: development approach (normal chat or Claude Code, and why), model
  (current if known, recommended, switch yes/no, why), effort (current if known, recommended, change yes/no, why), usage notes.
  Say "unknown" for settings Claude cannot see; say "all set" when nothing should change; never name a model that is not verified
  to be in the owner's selector.
- Ecosystem: no RPG Maker XP for events.
- Branches: work on `claude/development` and feature branches; never commit to `main`; never push upstream.
- Delivery: Claude cannot push. Each milestone is one commit, delivered as a `git format-patch` file applied with `git am`.
  Claude can clone the repository (public) to read it at the start of a chat.
- Story events: editor `src/views/pages/database/StoryEvents.page.tsx`; runtime `custom/psdk-scripts/00200_story_events.rb`.
  After editing the Ruby file run `node scripts/syncStoryScript.cjs` (Studio bundles it and installs it into
  `<game>/scripts/` when the Story events page opens). PSDK only loads project scripts named `NNNNN_name.rb`.
- Claude cannot run PSDK or Studio. Each milestone ends with the owner playtesting in debug mode and sending console lines.
  PSDK source for audits: the owner's uploaded `scripts.rar` (the PSDK submodule is on GitLab, unreachable from Claude).
  Attach it to any chat that changes runtime behaviour.

## Checks to run before each delivery
- `npx tsc --noEmit -p .` (one upstream error in `@electron-forge/plugin-vite` is expected)
- `npx eslint src/views/pages/database/StoryEvents.page.tsx` (0 errors)
- `npm i --no-save esbuild jsdom && sh custom/tests/render/run.sh` (every line PASS, no THROWN)
- `sh custom/tests/runtime/run.sh <PSDK scripts folder>` (runs the runtime against PSDK's real quest code; needs Ruby 3.x)
