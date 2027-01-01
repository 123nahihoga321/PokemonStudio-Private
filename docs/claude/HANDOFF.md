# Working agreements (read first in a new conversation)

Read this file, `ARCHITECTURE.md` (the design every milestone builds toward) and `CUSTOM_CHANGES.md` (what exists today)
instead of re-auditing the codebase. The current milestone's spec is in `docs/claude/milestones/`. PSDK source: clone the fork from GitLab (reachable since 2026-12-25).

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
- Before building anything, check whether a new chat is needed and tell the owner (his rule, 2026-12-28).
- Do not add development-approach, model or effort recommendations to replies. Mention usage only when it matters
  (for example a task that needs a long chat or an expensive model).
- Ecosystem: no RPG Maker XP for events. PSDK source: the owner's fork `DoranVale/pokemonsdk-verdia` (`origin`), official PSDK as
  `upstream`; see "PSDK fork" in `CUSTOM_CHANGES.md`. Engine changes may be as large as the design needs; log every core change there.
- Branches: work on `claude/development` and feature branches; never commit to `main`; never push upstream.
- Delivery: each milestone is one commit per repo, delivered as a `git format-patch` file applied with `git am --keep-cr`
  (`--keep-cr` is needed: PSDK's `script_index.txt` uses CRLF line endings).
  Claude can clone the repository (public) to read it at the start of a chat.
- Event system (milestone 2, done and playtested 2026-12-25): World › Events (states, placements, problems) runs in game
  through fork `scripts/4_Systems_806_World_Events.rb`. Spec + decisions: `docs/claude/milestones/M2_EVENT_RUNTIME.md`.
- Characters and dialogue (milestone 3, done and playtested 2026-12-25): Database › Characters, World ›
  Conversations, Conversation node, Voice sounds option, barks; fork `scripts/4_Systems_807_World_Dialogue.rb` plus a
  small hook in `4_Systems_004_Message.rb`. Spec + decisions: `docs/claude/milestones/M3_CHARACTERS_DIALOGUE.md`.
  Bark bubble position fix playtested OK.
- Quests 2.0 (milestone 4, done and playtested OK 2026-12-26): Database › Quests has the tabs Quest, Stages (graph + cards),
  Used by and Problems; fork `scripts/4_Systems_808_World_Quests.rb` (engine, clock, journal) and
  `5_Battle_95_World_Signals.rb` (battle.won / lost). Spec and decisions: `docs/claude/milestones/M4_QUESTS.md`.
- **Roadmap: Habitat** (agreed 2026-12-26) replaces milestones 5 to 9. Plan: `claude/habitat-plan.md` in the Claude project;
  summary in ARCHITECTURE.md section 13.
- **H0 Graph fixes: done, playtested OK 2026-12-26.** Studio only, no PSDK change. `docs/claude/milestones/H0_GRAPH_FIXES.md`.
- **H1 Memory and lines: done; H1.1 (roles, taking turns, fixes) playtested OK 2026-12-26.**
  `docs/claude/milestones/H1_MEMORY_AND_LINES.md`: sections 15 (answers), 16 (game), 17 (Studio) and 18 (H1.1, playtest
  steps) override the rest. Use `askConfirm`, never `window.confirm` (Electron typing bug). The choice of a line exists twice (game: `4_Systems_809_World_Lines.rb`; Studio's Why?: `src/utils/lines/`);
  `custom/tests/world/lines_studio.rb` fails when they differ.
- **H2.1 Map view: done, playtested OK 2026-12-26.** Map, people, places, own lines, signs, events, spots and areas.
  `docs/claude/milestones/H2_MAP_VIEW.md`, sections 15 (answers) and 16 (as built).
- **H2.2 Jobs: done, playtested OK 2026-12-27** (same file, section 17). Door, item, gift, trainer, shop (Database › Shops), healer,
  blocks the path. A job is an entry of `behaviours` of a placement or a character (`src/models/entities/job.ts`); the game runs
  them in fork `4_Systems_811_World_Jobs.rb`. A gift is a line, not a job. The owner no longer uses World › Events (its 50
  unfinished blocks show only in development mode; they stay until H4).
- **Direction and order (agreed 2026-12-27): `claude/verdia-direction.md` in the Claude project.** Read it before any spec.
  Rules: the engine stays general (Verdia is the first game, not its shape); every spec has a Verdia example and one from a
  different game; **for every feature first ask what it needs that quests and events can't do yet**, and build only that piece.
  **Order agreed 2026-12-28** (reasons: `claude/habitat-plan.md`, "New order"): H5 cutscenes → the owner builds one or two Act 1 scenes as a
  test → H3 schedules (same walking) → small missing pieces (Later, Stashes, choosing and changing a Pokémon in a scene, Notices, level
  caps; the rest of the old toolkit are templates) → screen editor, while the owner builds Act 1 → a few battle mechanics → world kit, H6/H7.
- **Speed check: done 2026-12-27** (`docs/claude/milestones/SPEED_CHECK.md`, section "Results"). F8 in debug mode, fork
  `4_Systems_890_Speed_Check.rb`. 200 walkers are fine; PSDK's pathfinding is not usable for several people at once, so the first
  milestone that needs walking to a place (H5 or H3) brings its own pathfinder.
- **H4 Memory 2.0 and consolidation: all four parts playtested OK 2026-12-27; H4 is done.** `docs/claude/milestones/H4_MEMORY_AND_CONSOLIDATION.md`.
  H4.4 = scenes that do more than talk, line cards with several wordings and three priorities, clearing out. How it was
  built: section 19 of that file.
- **H4.5a, one page to write scenes on: done, playtested OK 2026-12-28** (`docs/claude/milestones/H4_5_SCENE_PAGE.md`, section 8; Studio only).
- **H4.5b, "Play this scene": done, playtested OK 2026-12-28; H4.5 is done** (section 9 of that file; Studio and fork file 816). ▶ at a scene starts the game beside whoever plays it. The stage comes with H5 and is the map view opened on a scene.
  The owner found Script + Outline redundant and the outline long and not intuitive: a scene has **one** editor, and how easily it is written comes first.
- **H5.1, people walk and the camera moves: done, playtested OK 2026-12-28** (`docs/claude/milestones/H5_CUTSCENES.md`, section 18).
- **H5.2, somebody comes along, poses, everyone in the picture: done, playtested OK 2026-12-28** (same file, section 19).
- **H5.3a, scenes that start in an area, "The player is in …": done, playtested OK 2026-12-28** (same file, section 20).
- **H5.3b, the stage (the map view opened on a scene): done, playtested OK 2026-12-29** (same file, section 21).
- **H5.3c, "Try every start", and H5.3c.1, maps side by side: done, playtested OK 2026-12-29** (same file, sections 22 and 23).
- **H5.3d, "Meanwhile, somewhere else": done, playtested OK 2026-12-29** (same file, section 24). H5.3 is done.
- **H5.4, at the same time, skipping, black bars: done, playtested OK 2026-12-30 with fixes 1 and 2; H5 is done** (same file, section 25). The first "at the same time" crashed the game (`Fiber#alive?`, not in Ruby 3.0): repaired in the fork the same day, H5.4 fix 1. "Hold to skip" stayed after the scene when tapped just before its end: H5.4 fix 2 (2026-12-30). The owner keeps skipping as it is: one hold skips to the next question or battle. 
- **H5.4.1, "At the same time" repaired: done, playtested OK 2026-12-30** (same file, section 26). The owner then built a few scenes of his own: they work and feel fine for now (2026-12-30).
- **H3 Schedules: spec answered 2026-12-30** (`docs/claude/milestones/H3_SCHEDULES.md`). **H3.1 (what people do where they are, walking to the next place): done, playtested OK 2026-12-30** (section 13). **H3.2a (the clock and resting): playtested 2026-12-30, everything works, with fix 1** (section 14). **H3.2b (the day strip, the time above the map, everybody's day): done, playtested OK 2026-12-31** (section 15; Studio only). **H3.3 (through doors and over borders, going after somebody, "… is at …"): done, playtested OK 2026-12-31** (section 16). **H3.4 (crowds; rounds in the F8 check): done, playtested OK 2026-12-31** (section 17). **H3 is done.**
- **Order agreed 2026-12-31 (replaces the one of 2026-12-28; details: `claude/habitat-plan.md`, "New order agreed 2026-12-31"):** P1 Pokémon memory → P2 first small camp → P3 temperaments instead of natures (**before its spec: a talk with the owner about temperaments, he asked for it**) → P4 trauma → parts of the map that change → Notices → the wild (lure, traps, area mood, Alpha) → screen editor → the rest (Later, Stashes, level caps, world kit, H6, H7).
- **P1 Pokémon memory: spec written and answered 2026-12-31** (`docs/claude/milestones/P1_POKEMON_MEMORY.md`, answers in section 13). **P1.1 (the record and the life story page): done, playtested OK 2026-12-31** (section 14). **P1.2 (asking about a Pokémon): done, playtested OK 2026-12-31** (section 15). **P1.3 (choosing, changing, naming a Pokémon): done, playtested OK 2027-01-01, with fix 1** (section 16). **P1 is done.** Read its "Traps found in the source" before touching battles or evolution.
- **P2, the first small camp: spec written and answered 2027-01-01** (`docs/claude/milestones/P2_FIRST_CAMP.md`, answers in section 11). **Built and tested 2027-01-01, waiting for the owner's playtest** (section 12: as built, what differs, playtest steps). Fix 1 (2027-01-01): a crash of H3.1, found in that playtest. Camp is a place to rest with a scene, not a system. **Next, after the playtest: the talk about temperaments the owner asked for, in a new chat, before the spec of P3.**
- **The player's own Pokémon in a scene (P2):** fork 831 (`World::Own`), Studio `ownPokemon.ts`. As a "who": `pokemon:chosen`, `pokemon:first`, `pokemon:named:<uid>`, and for what several can do at once `pokemon:party` (gathers, is gone, looks, hops, bubble). Ask `isOwn` before treating a `who` as a character.
  **One Pokémon is one body:** it is kept by the Pokémon itself in `Stage.extras` (`Own.key`), never by the word that meant it; on Studio's stage its key is `own:<place in the party>`. It is brought with `world_own_body` / `world_own_bring`, found with `Own.body`, and leaves when the talk's fiber ends (`Own.talk_over`), not when a scene ends: a scene played by a line leaves it there for the next words.
  **Which tiles the party takes exists twice** (`Own.tiles` / `src/utils/dialogue/gather.ts`): change both; `gather_studio.rb` fails when they differ (1,000 grounds), and `own_studio.rb` when the stage and the game show somebody elsewhere (200 scenes).
  PSDK's followers hide while the same Pokémon is in a scene (`Own.seen?`). A new way of playing something before or after a scene that speaks of the chosen one has to be known to `nobodyFindsOne` (`conversationProblems.ts`), or Studio warns falsely.
- **A picture that moves on the spot (P2):** `movement.stepAnime` of a thing; the game allows it only for a place to rest (`thing_movement`, 810). Another thing that should move needs a case there.
- **Deleting scenes (P2):** only through `removeScenes` of `useDialogueData` (several at once, their words and their own starts in one change).
- **Pokémon memory (P1.1):** fork 827 (`World::Life`, `Moments`, `Lives`), 828 (the page), `5_Battle_96_World_Lives.rb` (`World::Fight`); Studio `pokemonMoments.ts`, `MomentEditor.tsx`, `MomentFields.tsx`. **The sentences exist twice** (`Moments::SENTENCES`, `MOMENT_SENTENCES`): change both; `world_lives_test.rb` fails when they differ. A new kind of moment: `KINDS`, `LESS_IMPORTANT`, `keep`, `tell`, its sentences in both, `NOTED`.
  A Pokémon that becomes the player's in a new way: `World::Lives.with_way({ how: … }) { }` around it, or it "joined". "Stronger" is asked with `Lives.ratio` only. Never hook `PFM::Pokemon#evolve` (a module is prepended to it: an alias calls itself for ever). `World::Life` and `World::Moment` are in every save: add to them, never rename. Whose Pokémon it is: `from_player?`, not `trainer_id` (shortened for the screen).
- **Asking about a Pokémon (P1.2):** fork 829 (`World::Asking`), Studio `pokemonAsk.ts` (rows), `pokemonQuestions.ts` (words, "the chosen one"), `PokemonQuestion.tsx`. Read a question only through `questionOf` / `asks_of`: older ones have `pokemon` and `form` instead of `asks`.
  **The answer exists twice** (`Asking.test` / `partyAnswers.ts`): change both; `world_asking_test.rb` puts 400 random questions to both. The same rows are a checkpoint's "Its story" and what F9 writes (`Asking.make`, `describe` / `tell`): a new row needs `test`, `make`, `describe` in the game, and the validator, `describeAsk`, `newAsk`, `AskFields`, `holds`, `tell` in Studio.
  **The chosen one** is `Context#chosen`; in a talk it lives in `@world_chosen` and ends with the fiber. Ask a When in a talk with `world_asks?` (keeps the one it finds) or `world_look` (only looks), never with `Conditions.compile(...).call(world_context)`, or {chosen} is lost. The step "Choose a Pokémon" (P1.3) sets `@world_chosen`.
  Entries of Memory with the scope `pokemon` are kept on the Pokémon (`Life#values`), the owner of such a value is the Pokémon itself. Whatever changes a party in a new way calls `World::Asking.changed` (signal `pokemon.changed`, never recorded).
- **All of PSDK without a window: `custom/tests/world/whole_game.rb`** (since P1.1). Real battles (`Battle::Rehearsal`), real screens (`GamePlay::Summary`), PSDK's own data through Studio2PSDK. Use it for anything about Pokémon, battles and menus (P1.2, P1.3, camp, temperaments, the screen editor) before guessing from the source.
- **A larger picture: built and measured 2026-12-31; a setting that can be changed at any time** (Dashboard › Display), so nothing new may count on 320 × 240 or 480 × 270. What is left comes with the screen editor. `docs/claude/milestones/PICTURE_SIZE.md`; fork `8_World_Picture.rb`. He prefers performance to resolution. Whatever makes a viewport of its own over the map does so inside `World::Picture.whole { }`.
- **Choosing, changing, naming (P1.3):** fork 830 (`World::Named`, `PokemonChanges`, `Choosing`), Studio `WhichPokemon.tsx`, `PokemonChange.tsx`, `NamedEditor.tsx`, `ChoosePokemonForm`. A name in the story is an entry of Memory of the type `named`; everywhere else it is `"named:<uid>"` (`namedUid`, `namedWho`; `Named.uid_in`). `$world.named` has the Pokémon itself: never copy one that may have a name.
  Where it is: ask `Named.where`, never note it. A new place where Pokémon can be (camp!) has to be known to `where` and `take_out`, and to `POKEMON_PLACES` / `Named::WHERE`. A new way in which the player can lose a Pokémon asks `Named.kept?`; a new way in which the story takes one goes through `Named.leave` (it keeps the last one that can fight).
  A new change of a Pokémon: `ACTIONS` + `do_…` (830), `POKEMON_CHANGES`, `PokemonChange.tsx`, `describePokemonChange`; if it opens a box or a screen also `TOLD` and `opensBox` (`conversation.ts`), and its screen goes inside `PokemonChanges.ask_player` (skipping stops, the message closes).
  Names of types (and abilities) are at their `textId`, all others at their id: test data must have both, different (P1.3 fix 1).
  The effect is `change_pokemon`, the question is `pokemon`: whatever looks for a kind in raw data must not mix them.
- Ruby 3.0 for ARM machines: the same address with `ruby-3.0.6-ubuntu-22.04-arm64.tar.gz`.
- **Crowds (H3.4):** fork 826 (`World::Crowds`), Studio `crowd.ts`, `src/utils/map/crowds.ts`, `CrowdPart.tsx`. Part of an area (`crowd`). **Which tiles they can be on and the mix exist twice** (`Crowds.tiles`, `Crowd#mix` / `crowdTiles`, `crowdMix`): change both; `crowds_studio.rb` fails when they differ.
  Each of them is an ordinary placed person made for the visit (`placement.crowd`), away while the crowd is smaller than their number: whatever works for background people works for them. Everything about a visit is drawn from `$world.crowd_visit`, never from `rand`, or a loaded game has other people.
  Anything that lists who is on a map in Studio (`thing.kind === 'person'`) does not see them: ask `crowdsOf` as well, as `peopleOn` does. One of a crowd is called `map012.a1#@sailor` (`isCrowdKey`; test it before `isPlacedKey`).
- **Through doors (H3.3):** fork 825 (`World::Ways`), Studio `src/utils/map/ways.ts`. **The search from map to map exists twice** (`Ways::Network`, `ways.ts`): change both; `ways_studio.rb` fails when they differ. While somebody leaves or crosses the map their `standing.now` is a `Ways::Transit`: whatever asks `standing.now` has to stand that.
  `World::Places.settle` asks `Ways.on_it?` first; whoever looks somebody up for a scene calls `Ways.needed`. The time of a journey is `Ways.now` (frames of all maps). Every new way in which nobody sees the map must go through `settle_all(true)`, which ends all journeys.
- **"… is at …" (H3.3):** condition `whereabouts`. In Studio `expandCondition` replaces it by what the places of that character ask (`data.placesOf`), so nothing else needs to know it; only `way`, and "this person", are facts of their own. In the game `World::Ways.is_at?`.
- **The clock (H3.2a):** fork 824 (`World::Clock`, `World::Rest`), Studio `clock.ts`, `useClock`, `ClockWindow.tsx`, `RestForm.tsx`. Settings: `clock` in `worldStateIds.json` (`:world_clock` in psdk.dat; none = PSDK's own clock). **Anything that moves the time uses `World::Clock.set`**, never the variables: it passes each midnight
  as the clock would. Hours of the parts of the day: `World::Clock.hours` / `hoursOf(clock)`, never `TJN::TIME` or fixed numbers (`periodAt` and `middleOf` exist twice; `clock_studio.rb` fails when they differ). A new way in which the game waits has to count as a talk (`world_talking?`), or time goes on meanwhile.
  A place to rest is a thing (`THING_KINDS`) and a job of people; its scenes are `before` / `after`, which `playedScene`'s neighbour in `questUsage.ts` knows. A change (Then) that can be seen on the map afterwards belongs into `isSeen` of `scenePlay.ts`.
- **Somebody's day (H3.2b):** `src/utils/map/dayStrip.ts` (pure: `dayOf`, `edgesOf`, `moveEdge`, `addHours`), `dayProblems.ts`, `components/world/day/`. Nothing of a day is saved: every edit changes the list of places. **Hour and time of day are one fact, `time`:** never store `period` in a situation or checkpoint
  (`oneTime` reads old ones); the hours come with `data.hours` of `useWorldLogicData`. A new question whose answer changes with the hour needs a case in `turnsOf` (`reachable.ts`), or the strip misses its edge; `day_studio.rb` compares the strip with `active_place`.
  The hour and weekday of the map view are the same for all maps (`clock` in `useMapView`), the stage has its own. Pick something on a map that is only being opened with `view.openMap(map, ids)`, never `openMap` + `select`: the real state arrives later and the pick is lost.
- **What people do (H3.1):** fork 823 (`World::Routines`), Studio `activity.ts`, `src/utils/map/activities.ts`, `WhatTheyDo.tsx`. One `Routine` for each person, kept by what their `Standing` shows: whatever changes `standing.now` needs nothing more. A new activity is a class with `start`, `again`, `update` in `KINDS`, a case in `RoutinesCompiler`
  and a kind in `activity.ts`. A scene gets somebody through `Stage.borrow`, which asks `Routines.lend` first (it hands over the pose). A place a scene made knows the one that held then (`held`): only another one makes them walk. Never add members to the Structs `CharacterPlace` and `Placement` (psdk.dat): use `attr_accessor`.
  A schedule is the list of places a character already has; what people do is built before the clock (why: the spec's "Facts").
  After H3: P1 and P2 (see "Order agreed 2026-12-31" above).
- **At the same time (H5.4):** fork 821 (`World::Together`), Studio `together.ts` and `TogetherLine.tsx`. **The order in which parts change something exists twice** (`each_in_order` / `inOrder`): change both; `together_studio.rb` fails when they differ. What can be a part: `TOGETHER_KINDS` (Studio) and `KINDS` (821).
  When something is over (somebody behind another, a sound) is asked with `span` / `spanOf`, never from the part alone. **Never add a member to `World::Together::Part`:** it is kept in `psdk.dat`, and every compiled project would be unreadable.
- **How long a sound is (H5.4.1):** read from the file, twice: `World::SoundLength` (821) and `src/utils/soundLength.ts`; change both. In Studio ask `soundFrames` (`soundLengths.ts`) and redraw with `useSoundLengths`.
  In a list inside "at the same time" there is no empty line to write in: `writeAt` goes behind it.
- **Skipping (H5.4):** fork 822 (`World::Skip`) only has the key and the ring; the steps ask `World::Scenes.at_once`. Every new kind of step needs its answer: wait for nothing, show nothing, leave the same as watching. `world_together_test.rb` compares watched and skipped: add the new step to its `step`.
- **Another place without the player (H5.3d):** fork 820 (`World::Elsewhere`) puts a second `Game_Map` in place of the first. In the game "the map" of a question or a quest is `World.map_id`, never `$game_map.map_id`; whatever looks at the player every frame needs `return if World.elsewhere?`; a module that
  keeps something about the current map has to be in `Elsewhere::PARTS`. In Studio: `State.away` of `stageMoments.ts` (the rules exist twice, `elsewhere_studio.rb` fails when they differ).
- **Maps side by side (H5.3c.1):** the game has people near the border of a linked map on this one too. In Studio ask `peopleAround`, not `peopleOn`, and `groundAround`, not `groundOf`, for anybody but the player.
- **Where a scene can begin (H5.3c):** `startGroups` in `src/utils/dialogue/everyStart.ts`. A new way to start a scene needs a group there. What it plays are the rules of `stageMoments.ts`, never a copy of them. Whoever is talked to turns to the player first (`StageStart.turned`).
- **The stage (H5.3b):** `src/utils/dialogue/stageMoments.ts` works out who stands where after each step, exactly as fork 818 does; **the rules exist twice, change both** (`moments_checks.rb` fails when they differ). A new step that moves somebody or changes what is seen needs a case in `step` there, in `lasts`
  (`stageTimeline.ts`) and, when it is only told, nothing more. What the mouse writes goes through `add` / `update` of `SceneStage.tsx` as ordinary steps; the stage never writes places. `sceneMoments.ts` stays for what is certain without a moment. Open it with `useStage().open`.
- **Where a scene starts (H5.3a):** an ordinary situation (Memory folder `scene_starts`); read and write it only through `src/utils/memory/sceneStarts.ts`.
- **Somebody comes along (H5.2):** `World::Companions` (fork 819) is the only place that makes, moves or drops them. Anything that asks where a character is has to ask `$world.companions` / `event.companion` first (game), `companionsOf` / `withPlayer` (Studio): their places do not count meanwhile.
- **H5 cutscenes.** Spec: `docs/claude/milestones/H5_CUTSCENES.md` (2026-12-28), answered by the owner (section 16). Four parts: walking and camera; somebody who comes along (Doran) and poses; the stage; at the same time and skipping. Read its "Facts that shape
  this milestone" before touching movement: PSDK's forced routes and its path slot both break when someone's state changes in mid-walk (tried).
- **Scenes (H4.4):** World › Scenes; in the data and the code they are still `conversation(s)` (files stay where they are). A new kind of block needs: its validator and
  `BLOCK_ROLES` (`src/models/entities/conversation.ts`), `stepLabels.ts` (icon, chip, entries of the "/" menu), a form in `SceneBlocks.tsx` + `StepSettings.tsx`, `sceneScript.ts` (as text), `innerLists` and `pathsOf` (`sceneRows.ts`) if it holds other blocks, and
  `World::SceneCompiler` + a `world_scene_…` method in fork `4_Systems_815_World_Scenes.rb`. What a scene leaves on the screen is put away at the end of the
  outermost one. A scene that nobody starts (a situation's) waits for `World::Scenes.quiet?`.
- **Scene page (H4.5a):** `ScenePage.tsx` is the only editor of a scene, also inside line cards (`inline`). Every edit goes through `act` of `useSceneEditing`; never keep words of a scene in a component except with
  `useWords`. Anything that writes while one types is tested with `custom/tests/render/tracked_stub.tsx` (Studio's kind of state), not only with `world_stub.tsx`.
- **Play this scene (H4.5b):** `useScenePlay` + `PlayScene`; a scene page gets it as `play`. A new kind of block that leaves something behind (H5: camera, who stands where) needs a case in `leave` (`src/utils/dialogue/scenePlay.ts`) and in
  `World::ScenePlay.set_stage` (fork 816), or "from here" starts without it. Nothing in a row above the words may change its size while one types: a click then misses.
- **People and camera in scenes (H5.1):** fork 817 (`World::Paths`) and 818 (`World::Stage`). A new step that moves somebody is a task with `update`, `done?`, `idle?` and `finish`, an op in `SceneCompiler::STAGE_OPS`, and a branch of `world_stage_node`; in Studio
  a form in `StageBlocks.tsx`, a case in `peopleIn` (`conversation.ts`), `sceneMoments.ts`, `sceneScript.ts`, `directedEntries`. `who` can be "+key" (an extra: `conversation.cast`). **The search exists twice** (817 and `src/utils/map/paths.ts`): change both; `paths_checks.rb` fails when
  they differ. Never use PSDK's `no_slide`, forced routes or path slot for people of a scene. Event commands 9300 to 9304 are taken; a test finds a number used twice.
- **Lines (H4.4):** `priority` (`first`, `turns`, `last`) replaces `role`; old lines convert on load in Studio (`withPriority`) *and* in the game (`priority_and_repeat`).
  `text` / `emotion` are the first wording, `wordings` the others.
- **Memory (H4.2):** World › Memory replaces World state. `data.rows` has no situations (`data.situations` has them); look entries up with
  `data.row(uid)`, show `row.name`. Everything that answers or counts conditions looks inside situations with `expandCondition`
  (`src/utils/memory/situations.ts`). Make entries with `useMemoryEdits().create`, never by hand. Who uses what: `useProjectUsage`;
  open it with `useOpenUsage`, receive it with `useOpenRequest`. Game: fork `4_Systems_813_World_Meters.rb` (`World::Meters`, `Situations`, `Notes`);
  signals a condition depends on: `World::Conditions.inputs_of`. A new kind of condition also needs a case there.
- **Facts (H4.3):** `data.facts` (not in `data.rows`); pickers `FactQuestion`, `FactChange`, `PersonSelect` (`FactFields.tsx`); what follows from a changed fact in As if: `withKnowledge`
  (`src/utils/lines/situation.ts`), the same rules as `World::Facts` in fork `4_Systems_814_World_Facts.rb` (also `World::Journal`, `GamePlay::JournalPages`). "Not picked yet" is `NO_ENTRY`.
  The game's menu has a Journal button since H4.4 (`UI::JournalMenuButton`, fork 815), there once there is something to read.
- World pages live under `/world/…` (Characters, Scenes, Quests with its view "All quests", Memory too); `/database/…` addresses of them only redirect.
- **Play from here / checkpoints (H4.1):** one list of facts for As if, checkpoints and the game, by the ids of `factId`
  (`src/utils/lines/situation.ts`). A new kind of condition needs: `factId` + `describeFact`, `leafOf` (`src/utils/checkpoints/checkpointFacts.ts`) and
  `put` / `read` in fork `4_Systems_812_World_Checkpoints.rb`. Engine code that sets state without living through it runs inside `World::Signals.quietly`.
- Edits on the map go through a `MapDraft` (`src/utils/map/mapDraft.ts`): one draft = one saved and undone step. Someone placed with
  own words is a speaker named `map012#7` (`StudioPlacedPerson`), so `useLineApi` and `LineCard` edit them like a character.
- **Story model (decided 2026-12-26): three kinds of logic, state, rules and scenes**, on one base; conversations and
  cutscenes are one Scenes library with one editor (H4.5; a timeline only inside one step); quest stages own their lines and scenes, written on
  the quest page. ARCHITECTURE.md section 1C. The H1 spec must follow it (a line's result plays any scene).
- Every graph uses `src/views/components/graph/*` and `useGraphHistory`; a new graph page uses them too, never its own keys,
  menu or arrows.
- New i18n keys go into every `assets/i18n/*.json` (the owner synced M3's by hand), not only `en.json`.
- Lines on any page go through `useLineApi` and `LineCard`; memory words live in `src/utils/memory/memoryThings.ts`.
- Render tests need `npm i --no-save esbuild jsdom` once; run `custom/tests/render/run.sh` before `custom/tests/world/run.sh`
  (it exports the editor's files for the Studio -> game round trip).
- World system (milestone 1, done and playtested 2026-12-25): fork `scripts/4_Systems_805_World.rb`, Studio World › Memory.
  New code uses world state by uid, conditions/effects JSON (`worldLogic.ts`) and signals; never raw switch numbers.
  Fork Ruby must stay Ruby 3.0-compatible (PSDK ships Ruby 3.0.1). **Run the world tests with Ruby 3.0**, or they pass and the game crashes (H5.4): built for Ubuntu at
  `https://github.com/ruby/ruby-builder/releases/download/toolcache/ruby-3.0.7-ubuntu-22.04.tar.gz`; unpack, then set `LD_LIBRARY_PATH`=`x64/lib`, `RUBYLIB`=`x64/lib/ruby/3.0.0` and its `x86_64-linux`, `PATH`=`x64/bin` first.
  Hook PSDK methods with `alias_method` chaining (guarded by `unless method_defined?`), never `prepend`: project scripts
  alias the same methods and alias + prepend loops forever. Test new hooks with `world_compat_test.rb`.
- Story events is gone (H4.4). `src/backendTasks/retireStoryEvents.ts` moves its script and data of a project into `backup_story_events/` when the project opens.
  PSDK only loads project scripts named `NNNNN_name.rb`.
- Instructions for the owner: Windows, **cmd** (not PowerShell); patches are in `C:\Users\Admin\Downloads`.
- Claude cannot run PSDK or Studio. Each milestone ends with the owner playtesting in debug mode and sending console lines.
  PSDK source for audits: `git clone --depth 1 -b verdia/integration https://gitlab.com/DoranVale/pokemonsdk-verdia.git`.

## Checks to run before each delivery
- `custom/tests/world/world_jobs_test.rb` walks a real player: `engine_harness.rb` loads PSDK's own Game_Character, Game_Player and
  Game_Map on a small text map (`$ground`). Use it (`REAL_ENGINE = true` before `event_harness`) for anything about steps, walls,
  bumps and triggers. The timing checks "emit with memory < 2 us" and "choosing a line < 0.05 ms" can fail on a busy build machine: run them again, or compare with the last commit.
- `npx tsc --noEmit -p .` (one upstream error in `@electron-forge/plugin-vite` is expected)
- `npx eslint` on the changed files (0 errors)
- `npm i --no-save esbuild jsdom && sh custom/tests/render/run.sh` (every line PASS, no THROWN)
- `sh custom/tests/world/run.sh <PSDK fork scripts folder>` (with Ruby 3.0, see above; world, event, dialogue, quest and scene tests + benchmarks + Studio -> game round trips; every line PASS)
- `npm i --no-save esbuild playwright && node custom/tests/graph/run.mjs [screenshot folder]` (mouse and keyboard on the three
  graphs in a real Chromium; `CHROMIUM` = path of the browser, `PLAYWRIGHT` = a file next to a global playwright's node_modules)
- `node custom/tests/scenes/run.mjs [screenshot folder]` (the scene page in Chromium; before `custom/tests/world/run.sh`, which plays what it wrote)
- `node custom/tests/scenes/stage.mjs [screenshot folder]` (people and camera in a scene, in Chromium; before `custom/tests/world/run.sh`, which plays what it wrote). Use a complete Chromium (`CHROMIUM`, in Claude's workspace `/opt/pw-browsers/chromium-*/chrome-linux*/chrome`): the headless shell has no clipboard.
- `node custom/tests/scenes/along.mjs`, `starts.mjs`, `arrange.mjs`, `every.mjs`, `elsewhere.mjs`, `together.mjs [screenshot folder]` (coming along; scenes that start in an area; the stage with the mouse; "Try every start"; another place without the player; at the same time; also before `run.sh`)
- `world/run.sh` stops at the first file with a failure, also a timing check: on a slow machine run it without `set -e`, else later files are silently left out.
- `node custom/tests/map/clock.mjs [screenshot folder]` (the clock window, beds, the changes of the time; before `custom/tests/world/run.sh`, which plays what it saved)
- `ruby -W0 custom/tests/world/world_lives_test.rb <PSDK fork scripts folder> /tmp/verdia-studio-export` (Pokémon memory with real battles; part of `world/run.sh`; `render/run.sh` first, it reads what Studio saved)
- `ruby -W0 custom/tests/world/world_asking_test.rb <PSDK fork scripts folder> /tmp/verdia-studio-export` (questions about Pokémon, the chosen one, checkpoints; part of `world/run.sh`; `render/run.sh` first)
- `ruby -W0 custom/tests/world/world_named_test.rb <PSDK fork scripts folder> /tmp/verdia-studio-export` (names, changes, choosing; part of `world/run.sh`; `render/run.sh` first), `node custom/tests/scenes/choose.mjs [screenshot folder]` (the step and a name with the mouse)
- `ruby -W0 custom/tests/world/world_own_test.rb <PSDK fork scripts folder> <empty folder> bench` and `world_own_real_test.rb <PSDK fork scripts folder>` (the player's own Pokémon in a scene, with stand-ins and with PSDK's own; part of `world/run.sh`; the evening at a fire is `camp_checks.rb`, in `world_clock_test.rb`), `node custom/tests/scenes/own.mjs [screenshot folder]` (a campfire, its evening, deleting scenes, with the mouse)
- `world_stage_test.rb`, "afterwards he stays while the player sees him", fails in about one run of six on a busy machine, also before P2 (found 2027-01-01, not looked into yet): run it again.
- `node custom/tests/map/asking.mjs [screenshot folder]` (the question in a When, a value for each Pokémon, a party with a story)
- `node custom/tests/map/day.mjs [screenshot folder]` (the time above the map, strips, edges, everybody's day; before `custom/tests/world/run.sh`, which asks the game who is where)
- `node custom/tests/map/ways.mjs [screenshot folder]` (how somebody comes from another map, "Where somebody is", removing a place; before `custom/tests/world/run.sh`, which plays what it saved)
- `node custom/tests/map/crowds.mjs [screenshot folder]` (a crowd made with the mouse, its numbers and hours; before `custom/tests/world/run.sh`, which plays what it saved)
- `node custom/tests/map/routines.mjs [screenshot folder]` (rounds, strolls, poses on the map view; before `custom/tests/world/run.sh`, which plays what it saved)
- `npm i --no-save esbuild playwright && node custom/tests/map/run.mjs [screenshot folder]` (the map view in Chromium; run it before
  `custom/tests/world/run.sh`, which plays what it saved). Close other programs first: the speed checks are sensitive.
- New screens can also be looked at for real: bundle the page with Vite against `custom/tests/render/world_stub.tsx` and drive it with
  Playwright (Chromium is in Claude's workspace). The page needs `<div id="dialogs">` and `window.api` set before the bundle loads.
