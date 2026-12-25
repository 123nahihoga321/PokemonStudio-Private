# Milestone 1 — Foundations (world state, conditions, effects, signals, saves)

Status: implemented 2026-12-25 (Studio + fork patches, all tests and benchmarks pass); owner playtest pending.
What was built and the decisions taken while building it: `CUSTOM_CHANGES.md` section H.

Implements ARCHITECTURE.md sections 1A, 1B, 2 and 9. Everything later (events, quests 2.0, cutscenes) depends on it.
Two repositories change: Studio (`claude/development`) and the PSDK fork (`verdia/integration`). Deliver one patch per repo.

## Facts from PSDK 26.63 (fork) that shape this milestone
- `Game_Switches < Array` (`1_RMXP_Scripts.rb`): bit-packed in saves (`_dump`/`_load`); initial size = `$data_system.switches.size`.
- `Game_Variables < Array`: **integers only** (`[]=` raises `TypeError` otherwise). Text cannot live there.
- `Game_SelfSwitches` / `Game_SelfVariables`: hashes with arbitrary keys and values; only set values use memory.
- Reserved engine IDs: `Yuki::Sw` uses switches 1–100, `Yuki::Var` uses variables 1–56 (`0_Dependencies.rb`). The engine never
  allocates below 201 (switches) and 101 (variables) for new entries.
- Saved state: `PFM::GameState.on_player_initialize(name)` and `on_expand_global_variables(name)` (`4_Systems_000_General_3_GameState.rb`).
- Studio data: `Studio2PSDK` (`tools/Studio2PSDK.rb`) converts every folder of `Data/Studio/` except `events` into `psdk.dat`
  by `klass` (`Studio.const_get`); runtime reads with `__game_data` (`3_Studio.rb`). Studio deletes `psdk.dat` on every save.
- New core files are added to `scripts/script_index.txt`. Map load: `Game_Map#setup(map_id)` (`4_Systems_003_Map_Engine.rb`).
  Items: `PFM::Bag#add_item` (`4_Systems_103_Bag.rb`). Quests: `PFM::Quests` signals and `check_up_signal` (`4_Systems_800_Quest.rb`).
- Story events (`Data/story_events.json`) keeps one `values` map `name → id` for both flags and values; type comes from usage.

## 1. Data format (Studio side)
### 1.1 State groups — `Data/Studio/worldStates/<dbSymbol>.json` (one file per group)
```json
{ "klass": "StateGroup", "id": 3, "dbSymbol": "verdale_bridge", "path": "verdale/bridge", "description": "",
  "entries": [
    { "uid": 1042, "key": "repaired", "type": "flag", "scope": "global", "switchId": 312, "default": false,
      "description": "", "tags": ["main_story"], "owner": { "kind": "quest", "dbSymbol": "fix_bridge" } },
    { "uid": 1043, "key": "planks", "type": "number", "scope": "global", "variableId": 140, "default": 0, "min": 0, "max": 20 },
    { "uid": 1044, "key": "mood", "type": "choice", "scope": "character", "choices": ["calm", "angry", "sad"], "default": 0 },
    { "uid": 1045, "key": "nickname", "type": "text", "scope": "global", "default": "" }
  ] }
```
- Full name shown to authors: `<path>.<key>` with `/` shown as `.` (`verdale.bridge.repaired`); unique across the project.
- Types: `flag`, `number`, `choice` (stored as index), `reference` (`refKind`: character, map, item, creature, quest, trainer; stored as id), `text`.
- Scopes: `global`, `event`, `character`, `map`, `quest`. Only global flag/number/choice/reference entries own a switch or variable ID.
- Storage: global flag → `$game_switches[switchId]`; global number/choice/reference → `$game_variables[variableId]`;
  global text → `$game_self_variables[[:ws, uid]]`; scoped → `$game_self_variables[[:ws, uid, owner_key]]`.

### 1.2 ID counters — `Data/Studio/worldStateIds.json`
`{ "nextUid": 1046, "nextSwitch": 313, "nextVariable": 141 }`. IDs are never reused, even after deletion. Starts at 201/101 or
above the highest imported ID.

### 1.3 Conditions (shared JSON, used everywhere from now on)
```json
{ "all": [ { "kind": "state", "uid": 1042, "op": "is", "value": true },
           { "any": [ { "kind": "quest", "quest": "fix_bridge", "is": "finished" },
                      { "not": { "kind": "item", "item": "plank", "count": 5 } } ] } ] }
```
Leaf kinds (M1): `state` (ops `is eq ne gt ge lt le in`), `quest` (not_started available active finished unrewarded rewarded failed),
`objective` (quest + index), `item`, `pokemon` (in party), `badge`, `money`, `time` (`"18:00-06:00"`), `weekday`, `chance`,
`happened` (signal type + optional subject), `script` (Ruby escape hatch). Groups: `all`, `any`, `not`. Empty `all` = true.

### 1.4 Effects (shared JSON)
Array of `{ "kind": ... }`: `set_state` (uid, value), `add_state` (uid, amount, clamped to min/max), `toggle_state`, `give_item`,
`take_item`, `money`, `give_pokemon`, `quest` (start, objective, reveal, finish, fail, reward), `heal_party`, `emit` (custom signal +
subject), `script`. Scoped state effects take an `owner` (`this`, or explicit).

## 2. PSDK fork
New file `scripts/4_Systems_805_World.rb` (after Quests), listed in `script_index.txt`. Contents:
- `Studio::StateGroup` and `Studio::StateGroup::Entry` (data classes, built by `Studio2PSDK` through `klass`), plus `data_state_group`.
- `Studio2PSDK`: entries are plain hashes inside `entries` → add `Studio::StateGroup::Entry.try_create`. Undef entity for `:worldStates`.
- `PFM::World` (saved): schema `VERSION`, `happened` record (Hash keyed `"type"` and `"type:subject"`), running-graph slot (empty
  in M1), migrations on load. Registered with `on_player_initialize(:world)` / `on_expand_global_variables(:world)` → `$world`.
- `World::Registry` (not saved, built once from `psdk.dat`): uid → entry, full name → uid, arrays indexed by switch/variable ID
  for O(1) watch checks. On boot it writes entry names into `$data_system.switches` / `.variables` (debugger shows names) and
  grows the switch/variable arrays to the highest ID.
- `World::State`: `get(uid_or_name, owner = nil)`, `set`, `add`, `toggle`; type checks, clamping, defaults for unset scoped values.
- `World::Conditions.compile(json) → Condition` (proc + list of state uids and signal types it reads). Cache by object identity.
- `World::Effects.compile(json) → Proc`, `.run(json, context)`.
- `World::Signals`: `emit(type, subject = nil, **data)`, `subscribe(type, subject = nil) { }` → handle, `unsubscribe`. Index
  `Hash[type] → Hash[subject or :any] → Array`. Every emit records `happened`. Debug mode logs each emit.
- Emitters in M1: `state.changed` (Game_Switches/Game_Variables `[]=` and state writes, only when that ID is watched: one array
  lookup), `quest.started/finished/failed` (from `check_up_signal`), `map.entered` (`Game_Map#setup`), `item.obtained`
  (`PFM::Bag#add_item`), custom via the `emit` effect.
- Script helpers on `Interpreter` and globally: `state(name)`, `set_state(name, value)`, `condition?(json)`, `emit_signal(type, subject)`.
- Log every core change in `CUSTOM_CHANGES.md` › PSDK core changes.

## 3. Studio
- Register `worldStates` as a project data key (same path as natures/quests: `readProjectData`, `GlobalStateProvider`,
  `deserializeProjectData` with a zod validator, `useProjectData`, `entityCreation`, `generateSelectedIdentifier`, saving).
  Empty folder allowed. Counters file read/written beside it.
- Page **Database › World state**: virtualised group list with search (name, tag, description) and folders by `path`;
  group editor with an entries table (name, type, scope, default, limits/choices, tags, description, storage ID read-only);
  add/rename/delete group and entry; rename keeps uid and IDs.
- **Import**: switch/variable names from `Data/System.rxdata` (keep their IDs, group `imported`), and Story events' `values`
  map (flag if used as a flag, otherwise number; keep their IDs). Idempotent: running twice adds nothing.
- Reusable `ConditionEditor` and `EffectEditor` components (blocks, `all/any/not`, state picker with search over thousands),
  validated by zod; first real use comes in milestone 2.
- Story events keeps working unchanged in M1 (its values now also appear in World state after import).

## 4. Tests and benchmarks
- Ruby (headless, against the fork's real files, pattern of `custom/tests/runtime`): state get/set per type and scope,
  clamping, conditions (every leaf and group), effects, signals (subject filtering, unsubscribe, happened), save round-trip via
  `Marshal`, registry naming, import idempotence.
- Benchmarks with generated data: 10,000 entries in 200 groups, 1,000 conditions. Targets: registry build < 150 ms;
  condition evaluation < 2 µs average; emit with no listener < 1 µs; save size growth < 2 KB for 10,000 flags.
- Studio: render test of the World state page with 10,000 entries (opens, searches, edits without errors); `tsc`, `eslint`.

## 5. Owner playtest (debug mode)
1. Database › World state: Import; check old switch names and Story events values appear with their IDs.
2. Create group `test`, flag `door_open`, number `coins` (0–10). Save.
3. Launch the game in debug; in the console run `set_state('test.coins', 15); state('test.coins')` → 10 (clamped).
4. `set_state('test.door_open', true)` → console shows `[World] state.changed test.door_open = true`.
5. Save, quit, reload: both values kept. Send the console lines.

## Done when
All tests and benchmarks pass, the four standard checks pass, the playtest succeeds, and `CUSTOM_CHANGES.md` lists every file.
