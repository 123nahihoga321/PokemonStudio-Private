# Milestone 2 — Event runtime (states, triggers, placement, first commands)

Status: implemented 2026-12-25 (Studio + fork patches, all tests and benchmarks pass); owner playtest pending.
Owner's answers to section 9 and the decisions taken while building: section 10.
Implements ARCHITECTURE.md section 3 on top of milestone 1 (world state, conditions, effects, signals).
Two repositories change: Studio (`claude/development`) and the PSDK fork (`verdia/integration`). One patch per repo.

## Facts that shape this milestone
Studio (2.12 + our changes):
- Native events already exist: `Data/Studio/events/<dbSymbol>.json`, `klass: 'Event'` (`src/models/entities/event/event.ts`).
  An event is a graph: `commands` (record `CommandId -> command`), each command has `type`, `connections`
  (`sourceHandle -> target/targetHandle`) and `studioData` (canvas position, comments). `triggers` is an unused array.
- Entry points are `start` nodes (`startCommands/start.ts`): `trigger` (key_press, contact, overlap, before_transition,
  called, parallel, cinematic) and `priority`. One graph can hold several start nodes.
- 75 command types are declared; 21 have typed fields and an editor (message, choice, wait, stop, sound x4, wait movement,
  quest start/complete/fail, save menu x2, menu access, title, bestiary, script, screen animation, start). The other 54 are
  `GENERIC_COMMAND` placeholders without fields.
- Messages are text ids (`message`, `narrator`) in the event's CSV file (`csvFileId`), so they are translatable.
- Editor: World › Events (react-flow canvas, folder tree `event_tree.json`, `src/views/components/world/event/`).
- `MAP_EVENT_LINK_VALIDATOR` (placement: position, parameters, appearance) exists but nothing stores or uses it.
  Maps have no event list. Studio cannot draw maps (no tile view).
- `src/poc/ConvertEventsPage.tsx` converts RMXP events into native events (proof of concept, used for milestone 7).
PSDK fork:
- `tools/Studio2PSDK.rb` skips the `events` folder (line 101): native events never reach the game today.
- `Game_Map#setup` builds `Game_Event.new(map_id, rpg_event)` for each `@map.events` entry; the map linker gives
  neighbour-map events ids from 1000 + count.
- `Game_Event#refresh` takes the **last** page whose `page.condition.valid?(map_id, event_id)` holds and copies its graphic,
  movement, trigger (0 talk, 1 player touch, 2 event touch, 3 autorun, 4 parallel with its own `Interpreter`) and `list`.
- `Interpreter#execute_command` resumes `@fiber` when there is one (`create_fiber`); helpers such as `message` block by
  `Fiber.yield` inside a fiber. Commands are dispatched through `COMMAND_TRANSLATION` (code -> method).
- This project already injects hand-built `RPG::Event`s at map setup (Story events NPC placement), so the approach is proven.

## 1. Data (Studio)
### 1.1 Event file additions (all optional with defaults: every existing event file still loads)
```json
{ "klass": "Event", "dbSymbol": "lyra_bridge", "...": "existing fields",
  "states": [
    { "id": "s1", "name": "Bridge repaired",
      "condition": { "kind": "state", "uid": 1042, "op": "is", "value": true },
      "appearance": { "...": "EVENT_APPEARANCE_VALIDATOR (existing)" },
      "movement": { "moveType": 0, "moveSpeed": 3, "moveFrequency": 3, "walkAnime": true, "stepAnime": false,
                    "directionFix": false, "through": false, "alwaysOnTop": false } },
    { "id": "s0", "name": "Default", "condition": { "all": [] }, "...": "..." } ] }
```
- **States** replace RPG Maker pages. The first state from the top whose condition holds is active (reads like
  "if … else if …"; RMXP uses the last page). The condition is milestone 1's condition JSON, so any world state, quest,
  item, time or "has happened" can choose a state.
- An event without `states` gets one default state at load (always true, its current appearance): old files keep working.
- `start` nodes gain `state` (a state id, or `"any"`) and a new trigger `signal` with `signal` and optional `subject`
  (`"when quest fix_bridge finishes"`). Triggers shown to authors: talk, touch, step on, auto (once when the state becomes
  active), parallel, called, on signal, before transition.
- Per state, at most one of talk / touch / step on / auto (PSDK gives a page one trigger); parallel, called and on-signal
  starts can be added freely.

### 1.2 Placement — `Data/Studio/eventPlacements/<mapDbSymbol>.json`
```json
{ "klass": "EventPlacements", "id": 12, "dbSymbol": "verdale_town", "mapId": 12,
  "placements": [ { "uid": 7, "event": "lyra_bridge", "x": 14, "y": 9, "z": 0, "direction": 2, "alias": "lyra",
                    "appearance": null } ] }
```
- One file per map, beside (not inside) the map file: the map model stays upstream's, and Tiled imports cannot overwrite
  placements. `uid` is stable per map and never reused (it keys the event's saved data).
- One event can be placed many times (signs, item balls, the same NPC on several maps until characters arrive in M3).

### 1.3 New node types (typed, with editors)
| Node | Fields | Outputs |
|---|---|---|
| `condition` | condition JSON | yes / no |
| `effects` | effect list (milestone 1) | next |
| `once` | — (keyed by node id + placement) | first time / already done |
| `move_event` | target (this, player, alias), route steps, repeat, wait for completion | next |
| `teleport_player` | map, x, y, direction, fade | next |
| `teleport_event` | target, x, y, direction | next |
| `change_screen_tone`, flash, shake (`screen_effect`) | tone/colour, frames, wait | next |
| `call_event` | event dbSymbol (+ which start) | next |
| `emit` | custom signal + subject | next |
The 21 existing typed commands are all supported by the runtime. The 54 untyped placeholders are listed as
"not available yet" in the command library and refused by the compiler with a clear message.

## 2. Compile pipeline (fork, `tools/Studio2PSDK.rb`)
- The `events` folder is compiled into `psdk.dat` (`:events`, `:event_placements`) once per Studio save, so release games
  carry compiled data and never parse JSON while playing.
- A graph becomes a flat array of nodes `[op, args, next]` with branches as indices; `start` nodes become entry points
  grouped by state and trigger. Message ids are kept (text is read from the CSV at run time, so translations work).
- Conditions and effects stay JSON and are compiled once at load by `World::Conditions` / `World::Effects` (cached).
- Compile errors (dangling connection, unsupported command, unknown event in `call_event`) are logged once with event and
  node, and that node is skipped; Studio shows the same problems before saving.

## 3. Runtime (fork, new `scripts/4_Systems_806_World_Events.rb`)
- **Inside PSDK's event model.** After `Game_Map#setup` (alias chain), each placement of the map becomes an `RPG::Event`
  with id `20_000 + uid` (above RMXP and map-linker ids) and one page per state, ordered so PSDK's last-valid-page rule
  picks the top-most true state. The page's `condition` is a `World::StateCondition` whose `valid?` calls the compiled
  condition with the placement as "this". Sprites, collisions, shadows, reflections, particles and followers are unchanged.
- The page's `list` is one command (new code 9300) that runs a compiled graph from an entry point. `Interpreter#command_9300`
  runs it inside PSDK's fiber, so message, choice and every PSDK helper work exactly as in script commands.
- Talk / touch / step on / auto map to PSDK triggers 0 / 1 / 2 / 3. Parallel starts get their own `Interpreter` per
  placement (as PSDK trigger 4). On-signal starts subscribe while the placement's state is active and run on the map
  interpreter when it is free (queued in order). Called starts run from `call_event` and scripts (`call_event(:lyra_bridge)`).
- **Re-checks:** `state.changed`, quest and item signals refresh only the placements whose state conditions read them
  (index: state uid / signal type -> placements), instead of every event on the map.
- **Saved data:** "once" nodes and erase-forever use `$game_self_variables[[:ev, map_id, uid, key]]`; nothing else is added
  to saves. Removing a placement or node in Studio leaves harmless keys behind.
- **Debug trace** (debug mode): `[Event map 12 lyra#7 'Bridge repaired'] node 4 condition = true`, one line per node.

## 4. Studio editor
- Event editor gains a **States** panel: list (drag to reorder), name, condition (ConditionEditor), appearance and movement.
- Start node editor: state + trigger (including on signal).
- Editors for the new nodes in 1.3 (condition and effects reuse milestone 1's editors).
- **Placements** tab per event: where it is placed (map, x, y, direction, alias, appearance override); World › Map shows
  the events placed on the selected map. Coordinates are typed (see question 2).
- **Problems** panel in the editor: unreachable nodes, missing connections, unsupported commands, two talk starts in one
  state, unknown world state or quest.

## 5. Scale targets (generated data, Ruby benchmarks)
- 300 placed events on one map: setup work added by the runtime < 30 ms.
- A `state.changed` refreshes only dependent placements (1,000 placements, 10 dependent: < 1 ms).
- 2,000 event files compile in Studio2PSDK in < 3 s (once per save).

## 6. Tests
- Ruby, against the fork's real files and `custom/psdk-scripts` (compat): compile every node type; run graphs in a real
  `Interpreter` fiber with message/choice stubs; state selection and narrowed refresh; every trigger including on-signal;
  once nodes across save/load; erase forever; missing content tolerated.
- Studio: zod for the new fields; old event files load unchanged; render test of the editor (states, new nodes,
  placements); compiler problem list.

## 7. Playtest (owner)
1. World › Events: create `test_sign`, one state, talk start -> message "Hello" -> effects (`test.coins` + 1).
2. Add a second state at the top: condition `test.coins ≥ 3`, a different sprite, talk -> message "Rich!".
3. Place it on your test map at a tile you know; save; play.
4. Talk three times: message, coins go up; on the third the sprite changes and the new message shows.
5. Add an on-signal start "item.obtained potion" -> message; give yourself a potion from the console (`$bag.add_item(:potion)`).
6. Save, reload: the state is still the rich one; a `once` message does not repeat.

## 8. Not in this milestone
Characters (M3), conversation editor (M3), quests 2.0 (M4), cutscene timeline and actor locking across graphs (M5),
templates library and the 54 placeholder commands (M7), visual click-on-map placement (M9 tooling).

## 9. Questions for the owner (decide before implementation)
1. **State order:** top state wins (recommended; reads like "if … else if …") or RPG Maker's last page wins?
2. **Placement:** typed coordinates now and click-on-map in the tooling milestone, or should a map view (drawing Tiled
   maps inside Studio, a large piece of work) come first?
3. **Story events during the transition:** keep both systems side by side until milestone 7 converts Story events data
   (recommended), or stop adding to Story events now?

## 10. Answers and implementation decisions (2026-12-25)
Owner: 1. top state wins. 2. typed coordinates now; a map view inside Studio (or something of higher calibre) is wanted
later and is planned for the tooling milestone. 3. Claude's call: both systems stay side by side until milestone 7 moves
Story events data into native events; afterwards only the native system remains, and it must be the most complete,
cohesive and intuitive of the two.
Decisions taken while building:
- Multi-output nodes follow Studio's handle numbering, counted from the bottom of the node: choice option i of n is
  `Sright_(n - i)`, cancel `Sright_0`; condition true `Sright_1` / false `Sright_0`; once first time `Sright_1` / already
  done `Sright_0`.
- "Auto" runs once each time its state becomes active (also on each map entry); RPG Maker's endless autorun is not used.
- Placement direction comes from the placement; a per-placement appearance exists in the data (no editor yet).
- Placed events' positions are restored when a save is loaded, not across map-linker transfers; placements on linked
  neighbour maps are not shown yet.
- Messages: the speaker is the message's narrator text; name colour, portraits, box position and skipping are kept in the
  data but not applied in game yet.
- `before_transition` and the bestiary node are shown as "not run by the game yet"; the command library only lists
  nodes the game runs (the full list stays in Studio's developer mode).
- World › Events is open to everyone (upstream hid it behind developer mode).
