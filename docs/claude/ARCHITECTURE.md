# Verdia Engine — Architecture

The design every milestone builds toward. Read with `HANDOFF.md` (how we work) and `CUSTOM_CHANGES.md` (what exists today).
Owner: creative director. Claude: architect and lead developer. Decided 2026-12-25.

## 0. Decisions already taken
- **One story model** (section 1C): state, rules and scenes on shared memory, conditions, effects and signals. Studio's
  native event editor (World > Events, "Event V3") is its graph view. The separate Story events page was removed
  in H4.4 (only tests in it). Old RPG Maker XP / Tiled events keep running beside it, untouched.
- **We own the engine.** PSDK is our fork (`DoranVale/pokemonsdk-verdia`). Official PSDK and Studio updates are optional and
  will not be relied on. Engine changes are as large as the design needs; each is listed in `CUSTOM_CHANGES.md`.
- **One with PSDK.** Every new concept follows PSDK's and Studio's existing design (section 1A). We extend PSDK's own classes
  and stores (switches, variables, self switches/variables, `Game_Event`, `Interpreter`, `PFM::Quests`, the CSV text system,
  `Studio2PSDK`, the save system) instead of building parallel copies.
- **Built for thousands.** Any game made with the engine will have thousands of flags, events, quests and lines of dialogue
  (section 1B).

## 1. Pillars
1. **One truth per concept.** A flag, a character, a quest, a faction exists once, by name. Authors never see "switch 47"; the engine does.
2. **Authors describe intent, the engine handles mechanics.** "Lyra walks to the door and says goodbye", not move routes and
   self-switches.
3. **Everything is data, compiled once.** Studio saves JSON; the game compiles it at build/boot into `psdk.dat`. No JSON
   parsing and no string-built Ruby during play.
4. **Everything is visible.** Every piece of content shows what uses it, what it uses, and what is broken. Every runtime
   decision can be traced in debug mode.
5. **Saves never break.** Stable names, a versioned save schema, migrations, and tolerance of deleted content.
6. **Fast on the target PC** (Intel HD 4400, 8 GB): the whole event system under 1 ms per frame with 100 events on a map;
   no per-frame work for idle events.
7. **Scale is designed in, not patched in.** Every list, lookup, file layout and save structure is chosen for thousands of entries.
8. **A non-programmer can build a whole game**, and a programmer can still drop to Ruby anywhere through one escape hatch.

## 1A. One with PSDK: how new concepts map onto existing design
| Concept | Studio (editor side) | PSDK (runtime side) |
|---|---|---|
| New databases: characters, factions, scenes, world state | One JSON per entity in `Data/Studio/<folder>/`, with `dbSymbol` and `id`, like quests or items | `Studio::Character`, `Studio::Faction`... compiled by `Studio2PSDK` into `psdk.dat`; read with `data_character(:sym)` etc., like `data_quest`, `data_item` |
| Names and descriptions, dialogue lines | Text IDs into PSDK's CSV files (`csvFileId`), like every Studio name | PSDK's text system (`text_get`, CSV), so everything stays translatable |
| On/off flags | Named flags in the world state database | `$game_switches` (each flag owns a stable switch ID) |
| Numbers, choices, references | Named values | `$game_variables` (each value owns a stable variable ID; PSDK variables hold integers only) |
| Text values | Named text | `$game_self_variables` under a world-state key (PSDK's store for non-numbers) |
| Per-event, per-character, per-map, per-quest state | Scoped state | `$game_self_switches` / `$game_self_variables` (hash keyed by scope; only values that were set use memory) |
| Native events | Studio's event files and tree (`Data/Studio/events/`) | `Game_Event` instances whose pages are the event's states; graphs run by PSDK's `Interpreter`, extended in the fork |
| Quests | Studio's quest database, extended | `PFM::Quests` and `Studio::Quest`, extended |
| Saves | — | PSDK's save system, through `PFM::GameState.on_player_initialize` / `on_expand_global_variables` |

Consequences: RPG Maker XP events, PSDK scripts, PSDK's debugger and the new editor all see the same flags and values;
the engine's own reserved IDs (`Yuki::Sw`, `Yuki::Var`, currently up to 100 and 56) are never handed out.

## 1B. Scale targets
Designed and benchmarked for at least: 10,000 flags and values, 5,000 events, 1,000 maps, 1,000 quests, 2,000 characters,
50,000 lines of dialogue, 500 cutscenes.
- **Studio**: one file per entity (never one big file); folders, tags and namespaces
  (`verdale.bridge.repaired`); virtualised lists; a search index; saving writes only changed files.
- **Compile**: incremental. Only changed files are recompiled (Studio2PSDK keeps file times); events and dialogue are split
  into per-map and per-file chunks so the game boots fast and holds only what the current map needs.
- **Runtime**: state read by integer ID (array access); listeners indexed by signal type and subject (a `quest.finished`
  for quest 12 only wakes listeners of quest 12); only the current map's events are loaded; nothing scans all content during play.
- **Saves**: flags are bit-packed by PSDK (10,000 flags ≈ 1.25 KB); scoped state stores only values that were set.
- **Tooling**: the problem checker and reference index update incrementally in the background, never by re-reading the project.

## 1C. Three kinds of logic (decided with the owner 2026-12-26)
Conversations, cutscenes, quests and world events are not separate systems, and they are not one generic event either
(the RPG Maker way: no journal, no safe skipping, no checks, switch spaghetti). Every piece of story logic has one of
three shapes, on the shared base of section 2 and with the same tools (Used by, Problems, Why?):

| Kind | What it is | Covers | Saved |
|---|---|---|---|
| **State** | Facts and progress that last | Memory (world state + automatic records), quest stages and objectives; later friendship levels, faction ranks, chapter | Yes |
| **Rules** | "When this happens, the best matching thing happens" | Event states, lines, barks, greetings, schedule entries; later storylets | Only "heard" and "once" marks |
| **Scenes** | Things that happen over time | Conversations, cutscenes, event graphs | Never halfway |

- **The loop.** A rule's result changes state, plays a scene, or both. A scene changes the world only through effects.
  Every change emits a signal, which moves quests on and decides which rules match next.
- **Nothing waits across a save inside a scene.** PSDK saves with Marshal, which cannot store a running fiber, and an edit
  between two saves would invalidate the position anyway. Anything that spans time ("come back in three days") is state
  plus a rule.
- **Scenes: one model, one runner, one editor** (changed with the owner 2026-12-27; it was three views). The runner is the
  M2/M3 node runner inside PSDK's `Interpreter`. A scene is written on one page
  (`milestones/H4_5_SCENE_PAGE.md`) and checked in the game with "Play this scene"; a timeline (actor, camera and audio tracks: H5) opens only inside a step where several
  things happen at the same time. Old event graphs keep the graph editor. A scene is written
  inline where it is used (a line's result, a stage start, an event) and becomes a named scene in the Scenes library with
  one action ("Make reusable"). Each step is marked "presentation" or "changes the world", so skipping applies the changes
  and places the actors (5.4); skipping stops at choices and battles.
- **Rules: one selection engine, two orders.** "First true in order" (event states: what a placement looks like and does)
  and "most specific, then unheard, then random" (lines, barks, greetings). Evaluated when something happens (talk, map
  entry, signal, state change), indexed by trigger and by what the condition reads; never every frame.
- **State: quests are stage machines with stable keys** (M4). The same machine can later run friendship levels and faction
  ranks (stages with effects on entry) instead of new systems.
- **Ownership and windows.** Every rule and scene has an owner: a quest stage, a character, a background type, a map or an
  event. A quest's stages own the lines and scenes they cause; those are written on the quest page, stored as rules on the
  character or type, shown on the character page ("from The Old Rod") and on the map view. One copy, several windows.
  Renaming, moving or deleting an owner lists what it owns.
- **A ladder, not a rewrite.** One line → several lines → a line with effects → a line that plays a scene → choices, actors,
  camera → owned by a quest stage. Each step adds to the previous one.
- **Who drives an actor.** A scene borrows a character; priority scene > schedule > idle behaviour; barks are muted during
  scenes; the character goes back to its schedule afterwards.
- **Words in Studio:** Map, Characters, Lines, Scenes, Quests, Memory. "Event" stays for old events and one-off graph moments.
- Owner decisions: the three kinds instead of one event form; one Scenes library for conversations and cutscenes. Claude's
  calls (asked to decide): the quest page is where each stage's lines and scenes are written; the quest page UI is part of
  the H1 spec.

## 2. The loom: how the systems flow through each other
Four shared building blocks connect every system. They are built first (milestone 1) because everything else stands on them.

```
                 ┌──────────── Studio (authoring) ────────────┐
   Databases:  Characters · Factions · Memory · Quests · Scenes · Events · Items · Pokémon · Maps
                 └───────────────┬────────────────────────────┘
                                 │ compile (Studio2PSDK, extended)
                 ┌───────────────▼────────────────────────────┐
   Runtime:      │  WORLD STATE  ◄── EFFECTS ◄── events, dialogue choices, quest outcomes, items, battles
                 │      │                                     │
                 │      ▼ changes                             │
                 │  SIGNAL BUS  ──► event triggers, quest objectives, journal, codex, achievements, schedules
                 │      │                                     │
                 │      ▼                                     │
                 │  CONDITIONS (read world state) ──► event states, dialogue lines, quest availability,
                 │                                    NPC schedules, shop stock, encounters, map variants
                 └────────────────────────────────────────────┘
```

### 2.1 World state
A Studio database of named, typed state, stored in PSDK's own switches and variables (section 1A).
- Types: on/off (switch), number with optional min/max, choice from a list, text, reference to a character/map/item (variables).
- Every entry gets a stable ID once, never reused, even after deletion. Renaming never changes it. Studio also writes the
  names into the project's switch and variable name lists, so PSDK's debugger shows readable names.
- Existing switches and variables in a project are imported as entries, so old RMXP events and new content share one list.
- Scopes: global (switches/variables); per event instance, character, map or quest (self switches/variables keyed by scope).
- Organisation for thousands: namespaced names, folders, tags, a description, and an owner (the quest, character or event it
  belongs to). Quests and characters can create their own state automatically (for example relationship values).
- Built-in derived state, read-only: time of day, weekday, season, money, party, badges, Pokédex counts, quest states.
- Story chapter: an optional choice value so content can be gated by act without dozens of flags.

### 2.2 Signals
Everything that happens is announced once, with typed data. Systems subscribe instead of polling.
`state.changed`, `quest.started/stage/objective/finished/failed`, `dialogue.choice`, `battle.started/won/lost` (with trainer),
`pokemon.caught/seen/evolved`, `item.obtained/used`, `map.entered/left`, `region.entered`, `time.hour/day/period`,
`character.met`, `relationship.threshold`, `cutscene.finished`, `custom.<name>` (authors can define their own).
Subscribers are indexed by signal type, so a signal costs only its listeners.

### 2.3 Conditions
One condition model used everywhere: event states, dialogue branches and lines, quest prerequisites, objective completion,
fail conditions, NPC schedules, shop stock, encounter tables, map variants, menu options.
- Built in Studio from blocks: any world state comparison, quest/objective state, has item / Pokémon / badge, time window,
  relationship or faction threshold, random chance, "has happened" (a signal was ever seen), plus all / any / not groups.
- Compiled once to a Ruby proc. Each condition records which state it reads, so the engine knows exactly which events to
  re-check when something changes (instead of RPG Maker's "refresh every event on every switch change").

### 2.4 Effects
One effect model for every change to the world: set/add state, give/take item or money or Pokémon, start/advance/fail quest,
change relationship or faction standing, unlock codex entry, heal, teleport, play sound, emit signal, run another event,
Ruby script (escape hatch). Used by event nodes, dialogue choices, quest outcomes, item use and battle results.
Effects are separate from presentation, which is what makes cutscene skipping (5.4) and save safety possible.

## 3. Events
### 3.1 What an event is
A graph of nodes (Studio's native format: commands + connections), with:
- **States** (the modern version of RPG Maker pages): ordered variants, each with a condition, appearance, movement behaviour,
  trigger and graph. The first state whose condition holds is active. Re-evaluated only when its inputs change.
- **Triggers**: talk, touch, step on, auto (runs once when its state becomes active), parallel, called, and
  **on signal** ("when quest X finishes", "when the player enters this region", "at 18:00").
- **Local variables** per instance, and "once" blocks that never repeat.

### 3.2 Placement
- Events are placed on maps from Studio (the native `MapEventLink`: position, conditions, per-placement overrides).
- **Characters** (section 6) are placed by their schedule, not hand-placed copies per map.
- **Templates / prefabs** with parameters: sign, item ball, hidden item, door/warp, berry tree, nurse, shopkeeper, move tutor,
  trainer (sight line, approach, battle, rematch), gate guard (condition + message), cutscene trigger zone. One edit to a
  template updates every use.

### 3.3 Runtime
- **Inside PSDK's own event model.** On map load, the map's placed native events become ordinary `Game_Event`s whose pages are
  the event's states; collision, sprites, shadows, reflections, particles and followers all work unchanged. PSDK's
  `Interpreter` is extended in the fork to run compiled graphs, so one interpreter runs both old and new events and every
  existing helper (message, choice, camera, emotion, battle, shop, scene) is available to both.
- Compiled graphs: nodes become a flat array with resolved jumps; no hash lookups while running.
- **Concurrency done properly**: several graphs can run at once; characters are locked by the graph that drives them (a
  wandering NPC stops when a cutscene takes it, and resumes after); nodes either block or continue; explicit wait/join nodes.
- State re-checks follow PSDK's `need_refresh`, narrowed to the events whose conditions read the changed state.
- Debug mode traces every node and every condition result to the console, with the event and map name.

## 4. Quests (and how they relate to events)
### 4.1 Model
Extend PSDK's own quest system (`PFM::Quests`, Studio quest database) in the fork, so the journal and existing data keep working.
- **Stages**: a quest moves through named stages, each with its own journal text, objectives and map markers.
- **Objectives**: typed and **tracked automatically from signals** (talk to character, defeat trainer, catch/see Pokémon,
  obtain item, reach place, any condition becoming true), plus manual. Optional, hidden and alternative ("A or B") objectives.
- **Branches and outcomes**: a stage can lead to different next stages depending on conditions; several endings.
- **Fail conditions** (condition or time limit) and **prerequisites** (the quest graph we already have).
- **Outcome effects** on start, each stage, finish and fail (generalises today's Quest outcomes).
- Giver and turn-in characters, rewards, categories (main / side / character / faction), repeatable quests.

### 4.2 The relationship
- **Quests never run scripts; they own the content that does** (section 1C). A quest describes goals and outcomes; the lines
  and scenes of its stages are rules and scenes owned by the quest and written on its page.
- Events change quests through effects (start, advance stage, complete objective, fail).
- Quests talk back through signals and conditions: an event state can be "while quest X is at stage 2", and an event can
  trigger "when quest X finishes".
- Studio shows both directions: each quest lists every event, dialogue and character that touches it; each event lists the
  quests it affects. The quest problem checker finds objectives nothing can complete and quests nothing can start.

## 5. Cutscenes
### 5.1 Authoring
A cutscene is a scene (section 1C) with actors, camera and audio, written on the scene page; what overlaps is
arranged on a timeline inside one step ("At the same time"). There is no separate cutscene database:
- **Actors**: roles bound to characters, the player, the follower Pokémon, or temporary actors spawned for the scene.
  Move (path-found or exact), face, run/walk, jump, emote, appear/disappear. A scene borrows them until it ends.
- **Elsewhere** (H5.3d): a scene shows another map without the player; no visit. The player's `Game_Map` waits untouched, a second one takes its place (`World::Elsewhere`).
- **At the same time, skipping** (H5.4): the only timeline of a scene is inside one step; parts hang on each other, not only on seconds (`World::Together`). Skipping is no second way to play a scene: the same steps, done at once (`World::Scenes.at_once`, `World::Skip`).
- **Camera**: pan to tile/actor, follow actor, hold, return to player; easing; shake. No zoom (H5 spec, section 5).
- **Screen**: fade, tone, flash, letterbox bars, weather, dynamic light, pictures and overlays, particles.
- **Audio**: music cross-fade, sound effects, Pokémon cries, ambience, music ducking under dialogue.
- **Dialogue**: lines and choices are steps of the same scene, with portraits and emotions.
- **Flow**: wait/sync points, parallel blocks, choices that branch the scene, battles inside the scene that resume after.

### 5.2 Running
Input lock, HUD hidden, save blocked, follower handled, player state restored after.
All assets of a scene are pre-loaded before it starts, so it never stutters.

### 5.3 Triggers
Any event trigger, including on-signal and step-on zones, with "play once" handled automatically.

### 5.4 Skipping (a professional must-have)
Every cutscene can be skipped. Skipping applies all of its effects and moves actors to their final places, so the world ends
in exactly the state it would have reached by watching. This is why effects (2.4) are kept apart from presentation.

### 5.5 Preview
The stage is the map view opened on a scene (H5): scrub the timeline in Studio over the map picture to see actor positions and camera framing without
launching the game.

## 6. Characters and a living world
- **Characters database**: name, sprite set, portraits with emotions, voice blip, home map, description, tags. Every NPC that
  matters is a character; trainers can be characters too.
- **Schedules**: rules by time, weekday and story state decide where a character is and what they do (we have a first version).
- **Ambient behaviour**: wander in an area, patrol, idle animations, look at the player, short ambient lines (barks).
- **Relationships**: named measures per character (for example trust, friendship), thresholds that emit signals, and dialogue
  or quests gated by them.
- **Factions**: standing and ranks; they can change prices, dialogue, access, encounters and who controls a region.
- **Memory**: characters can remember facts ("player helped me", "player lied") as character-scoped state.

## 7. Dialogue
- A conversation is a scene (section 1C) with lines and choices, written on the scene page, inline where it is used or
  named in the Scenes library.
- Lines with speaker (a character), portrait and emotion, text effects, variables in text,
  conditions per line, choices with conditions and effects, branches and jumps.
- One named scene can be played by many rules, events, quest stages and other scenes.
- Every line lives in PSDK's CSV text files (the JSON holds only text IDs), so tens of thousands of lines stay fast to load
  and the game stays translatable.
- Relationship- and faction-aware lines without extra events.

## 8. The Pokémon and RPG weave
- **Encounters** chosen by conditions: time, weather, season, story state, who controls the region; swarms and special events.
- **Battles**: trainer and wild battles started from events with results as signals; scripted moments inside battles
  (PSDK's scenarised battles) reachable from Studio; rematches and level scaling per trainer.
- **Items**: use effects built with the same effect model; key items can trigger events.
- **Time and calendar**: day/night, weekdays, seasons, and scheduled world events (festivals, markets).
- **Regions**: region-level state (weather, danger, controlling faction) that conditions can read.
- **Codex and achievements**: lore entries and achievements unlocked by signals.
- Later: menu/UI editor, trainer and NPC AI, overworld Pokémon.

## 9. Saves
- Flags and values are PSDK's switches and variables; scoped state is PSDK's self switches/variables. They save as they always have.
- The little that does not fit (running parallel graphs, the "has happened" record of signals, schema version) lives in one
  small object registered through `PFM::GameState.on_player_initialize` / `on_expand_global_variables`.
- Migrations run on load when the schema version changes. Content is referenced by stable IDs and dbSymbols, so renaming in
  Studio never breaks a save, and deleted content is ignored with a debug warning.
- Running parallel events resume after load; cutscenes cannot be saved mid-way.

## 10. Data pipeline and performance
- Studio JSON → PSDK's `Studio2PSDK` (extended in the fork; it currently skips `events`) → `psdk.dat` plus per-map chunks for
  events and dialogue (section 1B), recompiled incrementally.
- Compiled conditions and graphs, signal listeners indexed by type, event states re-checked only on relevant change,
  no per-frame allocation for idle events, parallel graphs limited per frame.
- Benchmarks run headless in Ruby as part of the tests, with the target numbers in pillar 6.

## 11. Studio tooling
- "Used by" and "uses" on every entity; one problem checker across all data (dead ends, unreachable quests, missing assets,
  unused state, broken references).
- Global search; undo everywhere; templates library.
- Playtest launcher with a chosen start state (we have one) and an in-game debug console: watch and edit state, fire signals,
  jump a quest to a stage, warp, replay a cutscene.

## 12. Testing
- Headless Ruby tests for compiler, executor, conditions, effects, signals, quests and saves against the fork's real code
  (pattern of today's `custom/tests/runtime`).
- Studio render tests per new page (pattern of `custom/tests/render`).
- Each milestone ends with an owner playtest in debug mode, with a short script of what to try.

## 13. Roadmap
Each milestone is one coherent, tested commit set; later ones depend on earlier ones.
1. **Foundations**: world state database on PSDK switches/variables (with import of existing ones), conditions, effects,
   signal bus, save integration, scale benchmarks with generated 10,000-entry data (Studio + fork + tests).
2. **Event runtime**: compile pipeline, executor, states, all triggers including on-signal, map placement from Studio,
   debug trace; first real commands (message, choice, wait, conditions, state, move, teleport, sound, screen effects).
3. **Characters and dialogue**: characters database, conversation editor, portraits, barks.
4. **Quests 2.0**: stages, automatic objectives, branches, fail conditions, outcomes, two-way references.

Milestones 1 to 4 are finished and playtested. **Habitat**, the living-world system, replaces everything that followed
(agreed with the owner 2026-12-26; full plan in the Claude project: `claude/habitat-plan.md`):
- **H0 Graph fixes**: one set of graph tools (delete, move arrows, right-click, undo) for the event and quest graphs.
- **H1 Memory and lines**: the game records what happens; characters and background types have pools of reactive lines
  (rules) whose result can play any scene; quest stages own lines, written on the quest page.
- **H2 Map view**: Studio's home screen; place and edit characters, doors, items, spots and areas on the map.
- **H3 Schedules** (`milestones/H3_SCHEDULES.md`, spec 2026-12-30): what people do where they are and walking to the next place; the clock and the day; through doors; crowds. The speed check is done. All four parts are done (2026-12-31).
- **H4 Memory 2.0 and consolidation** (done 2026-12-27; H4.5, the scene page, follows, `milestones/H4_MEMORY_AND_CONSOLIDATION.md`): Play from here and
  checkpoints; meters, situations (a named When with an optional Then: the general rule without an owner), facts; Conversations
  become the Scenes library; fewer pages. Story events is removed, not converted. Dropped: turning old graphs' message blocks into
  scenes, and merging event states into the rule engine.
- **H4.5 One page to write scenes on** (`milestones/H4_5_SCENE_PAGE.md`): before the toolkit.
- **H5 Cutscenes**: walking, camera, things at the same time (a timeline inside one step). **H6 Live link, "Why?" in the game, writer's room, health checks.**
- **H7 Storylets, factions, Pokémon reactivity**, then the remaining event commands and templates.
Old events keep working throughout: nothing is removed before its replacement and a conversion work.
Then: UI editor, trainer and NPC AI.

**Order changed 2026-12-31** (agreed with the owner; replaces the ones below): P1 Pokémon memory (`milestones/P1_POKEMON_MEMORY.md`) → P2 first small camp (`milestones/P2_FIRST_CAMP.md`) → P3 temperaments → P4 trauma → parts of the map that change → Notices → the wild → screen editor → the rest.

**Order of 2026-12-28** (agreed with the owner): H5 (`milestones/H5_CUTSCENES.md`) → H3 → small missing pieces → screen editor → a few battle mechanics → world kit, H6/H7.
What follows is the older order; its rules still hold.

**Order and rules changed 2026-12-27** (`claude/verdia-direction.md` in the Claude project; H0 to H2 done): speed check (the
speed check part of H3, moved first) → H4 with Memory 2.0 (meters: Memory numbers with named bands, drift, shown to the player
or not; facts: Memory entries with journal text and "who knows"; story checkpoints; Play from here) → toolkit (Later: effects
after days or on entering a place; Notices: generalised trainer sight; Stashes: party, items, money put away and returned;
Pokémon in events and quests: pick a Pokémon, changes to it, repeatable quests, job boards; simple level caps over PSDK's
`level_max_limit`) → H5 → the owner builds the first act → H3 schedules and walking → world kit → H6/H7. The engine stays
general: each spec has a Verdia example and one from another kind of game, and first asks what a feature needs that quests and
events can't do yet. Not building: economic simulation, NPCs with own goals, procedural quests, a stealth system, level
scaling, a separate assignments system.
