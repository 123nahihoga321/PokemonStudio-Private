# Custom changes in this repository (branch claude/development)

Authoritative project source for the Verdia Studio/PSDK work. Keep this file current.

## Base
- Upstream: PokemonWorkshop/PokemonStudio at `a3fcbc55` (PSDK submodule 26.62), plus one commit
  `0d24f256 Import Claude's existing Studio customizations`.
- PSDK Ruby source used for audits: the owner's `scripts.rar` (140 files, re-uploaded 2026-12-25). The game reports
  PSDK 26.63 (the submodule above is 26.62, so scripts and Studio are one version apart; no known conflict).
  `custom/tests/runtime/run.sh` passes against this copy.

## PSDK fork (decided 2026-12-25)
- The owner's public PSDK fork: https://gitlab.com/DoranVale/pokemonsdk-verdia (`origin`). The official PSDK is `upstream`.
- Intent: develop PSDK independently when necessary and take upstream improvements selectively, only when the owner likes them.
- The Studio submodule `psdk-binaries/pokemonsdk` points at the fork (`.gitmodules`: branch `verdia/integration`; recorded commit 40ce9b1 before milestone 1).
  After applying a fork patch inside that folder, commit the new submodule pointer in Studio.
- Claude can clone the fork from GitLab (allowed 2026-12-25); audits use the fork directly. It reports PSDK 26.63 (version.txt 6719).
- Engine-level changes are as large as the design needs (owner, 2026-12-25). Official updates are optional and not relied on.
  Reuse PSDK systems by extending them rather than duplicating them. List every core change below. Never merge upstream
  without the owner asking.
- Event direction: Studio's native event editor becomes the single event system; Story events will be migrated into it and
  retired. See `ARCHITECTURE.md`. Native events have no runtime in PSDK yet (`Studio2PSDK` skips `events`).

### PSDK core changes (fork only)
| File | Change (milestone 1, 2026-12-25) |
|---|---|
| `scripts/4_Systems_805_World.rb` (new) | `Studio::StateGroup` + `::Entry`, `data_state_group`; `World::Registry`, `State`, `Conditions`, `Effects`, `Signals`, `Context`; `PFM::World` saved as `$world` (`on_player_initialize` / `on_expand_global_variables`); `PFM::Quests#verdia_state?`, `verdia_unlocked?`, `objective_done?`, `verdia_complete_objective`, `verdia_apply`; signals by `alias_method` chaining (never `prepend`) on `PFM::Quests#check_up_signal` (quest.started/finished/failed), `PFM::Bag#add_item` (item.obtained), `Game_Map#setup` (map.entered), `Game_Switches#[]=` / `Game_Variables#[]=` (state.changed, watched ids only); helpers `state`, `set_state`, `condition?`, `emit_signal` (global and `Interpreter`, which also has `run_effects`, `world_context`) |
| `scripts/script_index.txt` | loads `4_Systems_805_World.rb` after `4_Systems_800_Quest.rb` (file keeps CRLF) |
| `scripts/tools/Studio2PSDK.rb` | folder `worldStates` -> `:world_states`; empty folder allowed (undef group); `Studio::StateGroup::Entry.try_create` first in `psdk_studio_object_from_hash` (keeps strings) |

## A. Story events and quest graph (new Studio pages + a PSDK script)
| File | Purpose |
|---|---|
| `src/views/pages/database/StoryEvents.page.tsx` | Event editor, recipes, NPC placement, preview, problems list |
| `src/views/pages/database/QuestGraph.page.tsx` | Quest dependency graph |
| `src/backendTasks/storyEvents.ts` | Reads/writes `Data/story_events.json`, installs the game script, map picture and sprite lookups |
| `src/backendTasks/storyEventsScript.ts` | GENERATED from `custom/psdk-scripts/00200_story_events.rb` (`node scripts/syncStoryScript.cjs`) |
| `custom/psdk-scripts/00200_story_events.rb` | PSDK runtime: compiles story events to interpreter commands, spawns placed NPCs |
| `src/models/entities/quest.ts` | optional `requires` and `graph` fields |
| `src/preload.ts`, `src/main/index.ts`, `Database.page.tsx`, `NavigationDatabase.tsx` | wiring |

Runtime facts verified in PSDK source: project scripts load only from `<project>/scripts` and must be named
`NNN[ _]name.rb`; `Game_Event.new(map_id, event)`; RPG::Event/Page/EventCommand have no constructors (set fields by hand).

UI: Story events now renders inside a styled-components `Shell` using Studio's theme tokens (no hard-coded colours).
Tabs: Events, NPC placement, World state (relationship matrix, factions, flags/values with usage and safe rename).

## B. Native (Studio 3.0 style) event editor additions - from an earlier session, NOT yet audited
New commands: Play sound, Wait, Stop event execution, Call scene (bestiary), Show screen animation
(`src/models/entities/event/**`, `src/views/components/world/event/commands/**`), plus supporting changes in
`EventConvertUtils.ts`, `readRMXPEvents.ts`, `eventCommandCreation.ts`, input components, `path.ts`, `migrateData.ts`,
`selectMigrations.ts`. Status: type-checks. Owner playtest 2026-12-25: all work except that Show screen animation could not be found in the
command list; its menu label (and 20 other editor labels for these commands) was missing from `assets/i18n/*.json` and is now added.
Still to confirm in the game: Show screen animation (flash and shake) running in PSDK.

## C. Housekeeping
- Removed stray `src/main/index.ts.before-window-test.bak`.
- Type check (`npx tsc --noEmit`): only the upstream `@electron-forge/plugin-vite` error remains.

## H. Milestone 1: world state, conditions, effects, signals, saves (2026-12-25)
Spec: `docs/claude/milestones/M1_FOUNDATIONS.md`. Runtime: fork file above.
| File | Purpose |
|---|---|
| `src/models/entities/worldState.ts` | Group/entry/counters zod validators, entry rules, full names, key cleaning, `computeWorldStateIds` |
| `src/models/entities/worldLogic.ts` | Shared condition (`all/any/not` + 12 leaf kinds) and effect (11 kinds) validators and defaults |
| `src/utils/worldState/worldStateUtils.ts` | Rows + search, id allocator (never reuses, skips reserved ids), type/scope changes, problems |
| `src/utils/worldState/importWorldStates.ts` | Pure, idempotent import of `System.rxdata` names and Story events values (same ids) |
| `src/backendTasks/worldStateImportSources.ts`, `saveWorldStateIds.ts` | Read import sources (ts-marshal); write `Data/Studio/worldStateIds.json` |
| `src/hooks/useWorldStates.ts` | Multi-group updates with saving flags and counters |
| `src/views/pages/database/WorldState.page.tsx` | Database › World state: virtualised folder/group list, search over all entries, group editor, import, Condition builder tab |
| `src/views/components/worldLogic/*` | `WorldShell`, `VirtualList`, `CommitInput`, `StatePicker`, `ConditionEditor`, `EffectEditor`, field inputs, `worldLogicData` |
| Wiring | `GlobalStateProvider.tsx` (`worldStates`, `worldStateIds`, `savingWorldStateIds`, `selectedDataIdentifier.worldState`), `readProjectData.ts` (key, empty folder, counters file), `deserializeProjectData.ts`, `useProjectLoadProcessor.ts`, `useProjectLoad/types.ts`, `useProjectSave/*` (step `saveWorldStateIds`), `useProjectData.ts` (`useProjectWorldStates`), `generateSelectedIdentifier.ts`, `preload.ts`, `main/index.ts`, `Database.page.tsx`, `NavigationDatabase.tsx` |
| `src/views/pages/database/StoryEvents.page.tsx` | Save now gives new values a number above every number it used before and skips ids owned by World state (it used `901 + count`, which could repeat a deleted value's number) |
| `custom/tests/world/*` | Ruby tests (97) and 10,000-entry benchmarks against the fork's real files; `world_compat_test.rb` loads the world file with `custom/psdk-scripts` in game order |
| `custom/tests/render/world_entry.tsx`, `world_stub.tsx`, `run.sh` | World state page render test with 10,000 entries |

Decisions taken while implementing (spec deviations): psdk.dat key is `:world_states` (Ruby naming, like `:trainer_classes`);
`state.changed` is not recorded in `happened` (the state itself is the record; keeps saves small); `weekday` days are 0 = Sunday,
PSDK's virtual day 7 counts as Sunday; condition values of a choice are stored as the option name; defaults of global
entries are applied on a new game and, on load, only to entries newer than the save (`PFM::World#default_mark`); changing a
World switch/variable sets `$game_map.need_refresh` so RPG Maker event pages react as after "Control Switches".
Benchmarks on the build machine: registry 8 ms, condition 0.7 µs, emit 0.4-0.7 µs, 10,000 flags +1.25 KB of save.

## Known limitations
- Nothing here has been run inside PSDK by Claude; the owner playtests and reports console output.
- NPC routines are evaluated when a map loads.
- Milestone 1 runtime is untested inside the game until the owner's playtest; benchmarks ran on a faster CPU than the target.
- Fixed after the first playtest (2026-12-25): the fork hooked `Game_Map#setup` and `check_up_signal` with `prepend` while
  `00200_story_events.rb` aliases them; Ruby then loops between the two (SystemStackError at the first map).
- Story events renames are not mirrored into World state entries it imported (re-run Import for new values; renamed ones stay
  under their old name until Story events is migrated in milestone 7).
- Signal listeners are not cleared between games yet (no in-game subscribers exist before milestone 2).
- Item/money/party steps use `$bag`, `$pokemon_party`, `$actors` as read from PSDK source.

## Next
Visual UI editor (pause menu first), relationships/factions overview, Tiled sync checks, playtest launcher.

## D. Story Debug Toolkit (branch claude/story-debug-toolkit)
Debug mode only (`debug?`): the game prints which story steps run and which way each condition went
(`[Story map N event M] ...`). Studio's Playtest tab writes `Data/story_debug.json` (flags, values, relationships, factions, money, items),
applied once per debug launch by `StoryEvents.apply_debug_state`.

## E. Regression test
`custom/tests/render/run.sh` mounts the Story events page with old-format events and clicks every tab. It caught the v16 blank-screen crash
(unknown legacy step types + stages without conditions). Older saves are migrated on load; a boundary shows errors instead of a blank app.

## F. Quest outcomes
Studio > Story events > Quest outcomes stores `quests.<dbSymbol>.{start,finish,fail}` effect lists in `Data/story_events.json`.
Runtime hook: `PFM::Quests#check_up_signal` (aliased in `00200_story_events.rb`) applies them once PSDK has processed the signal.
Effects: flag, value, relationship, faction, item, take item, money, heal. They run without dialogue, so they are state changes only.
Verified in PSDK source: signals live in `@signal[:start|:finish|:failed]`; `check_up_signal` returns early unless the scene is `Scene_Map`.

## G. Quests in events, Quests overview, cleaner events
- Quest step: start, complete an objective (picked from the quest's real objectives), reveal a hidden objective, finish now,
  fail, give rewards. Conditions: `quest` (available / not started / in progress / finished / reward not given / rewarded /
  failed) and `objective` (that objective is done). Older quest_done/active/failed conditions are converted on load.
- Runtime (`00200_story_events.rb`): `StoryEvents.quest_state?`, `objective_done?` (calls the objective's own PSDK check),
  `complete_objective` (writes the same progress keys PSDK uses, per objective type, then `check_quest`), `finish_quest`
  (PSDK's `@signal[:finish]`). Verified against PSDK's `PFM::Quests` code from the uploaded scripts.
- Quests tab: per quest, its objectives and what completes each (PSDK tracks item/see/beat/catch/egg objectives itself),
  who starts / checks / rewards / fails it, problems (never started, objective never completed, rewards never given),
  world outcomes, and a link to Studio's quest editor.
- Conversation step: a whole exchange in one card (blank line = next box, "Name:" sets speaker, "Narrator:" no name).
- Any step can be moved into its own event (replaced by "Run another event"); called events open with one click and a
  back button; fold/unfold all; event list grouped by name prefix; each event shows which NPCs/events use it.
