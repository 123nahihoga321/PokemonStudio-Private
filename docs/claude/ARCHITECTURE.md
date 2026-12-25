# Verdia Engine — Architecture

The design every milestone builds toward. Read with `HANDOFF.md` (how we work) and `CUSTOM_CHANGES.md` (what exists today).
Owner: creative director. Claude: architect and lead developer. Decided 2026-12-25.

## 0. Decisions already taken
- **One event system**, built on Studio's native event editor (World > Events, "Event V3"). The separate Story events page is
  migrated into it and then retired. Old RPG Maker XP / Tiled events keep running beside it, untouched.
- **We own the engine.** PSDK is our fork (`DoranVale/pokemonsdk-verdia`). Official PSDK and Studio updates are optional and
  will not be relied on. Engine changes are as large as the design needs; each is listed in `CUSTOM_CHANGES.md`.
- **Reuse what PSDK already does well** (message boxes, camera, emotions, dynamic light, weather, follower, quests, scripted
  battles, save system) by extending it, never by building a parallel copy.

## 1. Pillars
1. **One truth per concept.** A flag, a character, a quest, a faction exists once, by name. Nothing refers to "switch 47".
2. **Authors describe intent, the engine handles mechanics.** "Lyra walks to the door and says goodbye", not move routes and
   self-switches.
3. **Everything is data, compiled once.** Studio saves JSON; the game compiles it at build/boot into `psdk.dat`. No JSON
   parsing and no string-built Ruby during play.
4. **Everything is visible.** Every piece of content shows what uses it, what it uses, and what is broken. Every runtime
   decision can be traced in debug mode.
5. **Saves never break.** Stable names, a versioned save schema, migrations, and tolerance of deleted content.
6. **Fast on the target PC** (Intel HD 4400, 8 GB): the whole event system under 1 ms per frame with 100 events on a map;
   no per-frame work for idle events.
7. **A non-programmer can build a whole game**, and a programmer can still drop to Ruby anywhere through one escape hatch.

## 2. The loom: how the systems flow through each other
Four shared building blocks connect every system. They are built first (milestone 1) because everything else stands on them.

```
                 ┌──────────── Studio (authoring) ────────────┐
   Databases:  Characters · Factions · World state · Quests · Conversations · Cutscenes · Events · Items · Pokémon · Maps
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
Typed, named variables in a Studio database, replacing raw switches and variables for new content.
- Types: on/off, number (with optional min/max), choice from a list (enum), text, and reference (to a character, map, item...).
- Scopes: global; per map; per event instance (replaces self-switches); per character; per quest.
- Built-in derived state, read-only: time of day, weekday, season, money, party contents, badges, Pokédex counts, quest states.
- Relationships and faction standing are world state attached to a character or faction (section 6), so every condition can read them.
- Story chapters: an optional enum "chapter" so authors can gate content by act without dozens of flags.
- Old switches and variables stay readable and writable through the same model (for RMXP events and scripts).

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
- A new executor in the fork, beside PSDK's Interpreter (both fiber-based; old events keep using the old one).
- Compiled graphs: nodes become a flat array with resolved jumps; no hash lookups while running.
- **Concurrency done properly**: several graphs can run at once; characters are locked by the graph that drives them (a
  wandering NPC stops when a cutscene takes it, and resumes after); nodes either block or continue; explicit wait/join nodes.
- Reuses PSDK helpers for message boxes, choices, camera, emotions, battles, shops and scenes.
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
- **Quests never contain scripts.** They describe goals and outcomes; events do the acting.
- Events change quests through effects (start, advance stage, complete objective, fail).
- Quests talk back through signals and conditions: an event state can be "while quest X is at stage 2", and an event can
  trigger "when quest X finishes".
- Studio shows both directions: each quest lists every event, dialogue and character that touches it; each event lists the
  quests it affects. The quest problem checker finds objectives nothing can complete and quests nothing can start.

## 5. Cutscenes
### 5.1 Authoring
A cutscene is a timeline with tracks, edited in Studio, with a sequential "story list" view of the same data for simple scenes:
- **Actors**: roles bound to characters, the player, the follower Pokémon, or temporary actors spawned for the scene.
  Move (path-found or exact), face, run/walk, jump, animate, emote, change sprite, appear/disappear.
- **Camera**: pan to tile/actor, follow actor, hold, return to player; easing; shake. Zoom only if it holds 60 FPS on the target PC.
- **Screen**: fade, tone, flash, letterbox bars, weather, dynamic light, pictures and overlays, particles.
- **Audio**: music cross-fade, sound effects, Pokémon cries, ambience, music ducking under dialogue.
- **Dialogue**: conversations (section 7) on the timeline, with portraits and emotions.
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
Later milestone: scrub the timeline in Studio over the map picture to see actor positions and camera framing without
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
- Conversations as data: lines with speaker (a character), portrait and emotion, text effects, variables in text,
  conditions per line, choices with conditions and effects, branches and jumps.
- One conversation can be reused by many events and cutscenes.
- Goes through PSDK's text/CSV pipeline, so the game stays translatable.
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
- All new runtime state lives in one object, registered through PSDK's `PFM::GameState.on_player_initialize` /
  `on_expand_global_variables` hooks, so it saves and loads with the rest of the game.
- The save carries a schema version; migrations run on load. Everything is keyed by stable names (dbSymbols), so renaming
  in Studio never breaks a save, and deleted content is ignored with a debug warning.
- Running parallel events resume after load; cutscenes cannot be saved mid-way.

## 10. Data pipeline and performance
- Studio JSON → PSDK's `Studio2PSDK` (extended in the fork; it currently skips `events`) → `psdk.dat`.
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
1. **Foundations**: world state database, conditions, effects, signal bus, save integration (Studio + fork + tests).
2. **Event runtime**: compile pipeline, executor, states, all triggers including on-signal, map placement from Studio,
   debug trace; first real commands (message, choice, wait, conditions, state, move, teleport, sound, screen effects).
3. **Characters and dialogue**: characters database, conversation editor, portraits, barks.
4. **Quests 2.0**: stages, automatic objectives, branches, fail conditions, outcomes, two-way references.
5. **Cutscenes**: timeline editor and runtime, actors, camera, skipping, pre-loading.
6. **Living world**: schedules, relationships, factions, memory.
7. **Migration**: convert Story events data, retire the Story events page; complete every remaining command; templates library.
8. **Weave**: encounters, battle hooks, item effects, time and calendar, regions, codex, achievements.
9. **Tooling**: problem checker, in-game debug console, cutscene preview.
Then: UI editor, trainer and NPC AI.
