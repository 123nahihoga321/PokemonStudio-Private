# Milestone 4 — Quests 2.0

Status: implemented 2026-12-25, waiting for the owner's playtest. Section 12 (answers) and section 13 (what was built and what
differs) override the earlier sections.
Implements ARCHITECTURE.md section 4 (quests and how they relate to events) on top of milestones 1 (world state,
conditions, effects, signals), 2 (events in the game) and 3 (characters and dialogue).
Two repositories change: Studio (`claude/development`) and the PSDK fork (`verdia/integration`). One patch per repo.

## Facts that shape this milestone
PSDK fork (`4_Systems_800_Quest.rb`, read 2026-12-25):
- `$quests` (`PFM::Quests`) holds `active_quests`, `finished_quests`, `failed_quests` (Hash id -> `Quest`) and
  `@signal[:start|:finish|:failed]`. `check_up_signal` moves quests between the hashes and shows the banner
  (`UI::QuestInformer`, text only: `ext_text(9000, 147/148/149)` + a colour). It returns early unless the scene is `Scene_Map`.
- A running `Quest` keeps its progress in a free hash `@data` (`data_get` / `data_set`), saved with the game. Progress keys
  are per objective type and keyed by the objective's arguments, not its position (`:spoken`, `:npc_beaten`,
  `:obtained_items`, `:custom_objectives`, …).
- `Quest#finished?` = every objective's test passes. `start` refuses a finished quest (no repeating).
- Visibility: `:goals_visibility` per objective index; `objective?` skips hidden objectives, so a hidden objective does not
  count progress, and the journal (`objective_text_list`) does not show it.
- PSDK itself calls `catch_pokemon`, `beat_pokemon`, `see_pokemon` (battle code), `hatch_egg` and `add_item`.
  **Nothing calls `speak_to_npc` or `beat_npc`**: today those objectives only complete through scripts or our effects.
- Journal (`GamePlay::QuestUI`): tabs `primary secondary finished failed`; shows the quest's description (text file 46),
  the first unfinished objective, the objective list and the rewards. Rewards are given only by `get_earnings` (an event).
- Trainer battles: `Interpreter#start_trainer_battle` stores the trainer in `$game_variables[Yuki::Var::Trainer_Battle_ID]`;
  `Battle::Scene#battle_end` reads `@logic.battle_result` (0 = won) and then calls `battle_proc`, which clears that variable.
  So an alias on `battle_end` can announce "won/lost against trainer X" before PSDK forgets the trainer.
- Time: PSDK has hour/weekday/month variables (`TJN_*`) and play time (`$trainer.update_play_time`), but no absolute day count.

Already ours (M1–M3):
- Conditions `quest` (not_started, available, active, finished, unrewarded, rewarded, failed) and `objective` (by **index**);
  effect `quest` (start, objective, reveal, finish, fail, reward; objective by **index**). Signals `quest.started/finished/failed`
  emitted after PSDK's `check_up_signal`. World state can be scoped per quest. Studio quest graph (`requires`).
- Story events: Quest outcomes (`quests.<sym>.{start,finish,fail}` in `story_events.json`, applied by `00200_story_events.rb`)
  and a Quests overview tab. Both stay until milestone 7 retires Story events; this milestone takes over quest outcomes (section 8).
- Studio2PSDK turns unknown quest fields into instance variables (the 805 file already reads `@requires` this way), but
  `Studio::Quest::Objective.try_create` copies only the four PSDK fields: the fork must add `@verdia` there.
  Studio's zod validators also drop unknown fields, so `verdia` is added to both quest and objective validators.

## 1. Principle
**A quest describes goals and consequences; events do the acting.** Quests never contain dialogue or move routes.
Every quest, old or new, runs through one model: a quest without stages behaves as one stage holding all its objectives,
which finishes when they are all done — exactly PSDK's behaviour today, so existing quests and saves keep working.

## 2. Data (Database › Quests, extended)
Upstream fields stay untouched; everything new lives in one `verdia` object (on the quest and on each objective),
so Studio's own quest editor, PSDK's journal and older files keep working. Old files load with `verdia` absent.
```json
{ "klass": "Quest", "id": 12, "dbSymbol": "bridge_repair", "isPrimary": false, "resolution": "default",
  "objectives": [
    { "objectiveMethodName": "objective_verdia", "objectiveMethodArgs": ["planks"], "textFormatMethodName": "text_verdia",
      "hiddenByDefault": false,
      "verdia": { "key": "planks", "stage": "gather", "text": 3, "optional": false, "group": null,
                  "track": { "kind": "have_item", "item": "plank", "count": 5 }, "effects": [] } },
    { "objectiveMethodName": "objective_verdia", "objectiveMethodArgs": ["tell_lyra"], "textFormatMethodName": "text_verdia",
      "hiddenByDefault": false,
      "verdia": { "key": "tell_lyra", "stage": "deliver", "text": 4, "track": { "kind": "talk_to", "character": "lyra" } } }
  ],
  "earnings": [ { "earningMethodName": "earning_money", "earningArgs": [500], "textFormatMethodName": "text_earn_money" } ],
  "requires": ["lyra_intro"],
  "verdia": {
    "category": "side", "giver": "lyra", "turnIn": "lyra", "textFile": 800012, "nextTextId": 7,
    "start": "by_event", "availableWhen": null, "rewards": "on_finish", "repeatable": null,
    "failWhen": null, "timeLimit": null,
    "outcomes": { "start": [], "finish": [], "fail": [] },
    "stages": [
      { "key": "gather", "name": 1, "journal": 2, "effects": [], "failWhen": null,
        "next": [ { "when": null, "to": "deliver" } ] },
      { "key": "deliver", "name": 5, "journal": 6, "effects": [],
        "next": [ { "when": { "kind": "state", "state": "verdale.bridge.toll", "op": "eq", "value": 0 }, "end": "kind" },
                  { "when": null, "end": "greedy" } ] }
    ] } }
```
| Field | Meaning |
|---|---|
| `category` | main, side, character, faction (journal: main = PSDK "primary", the rest "secondary"; see question 3). `isPrimary` is kept in step |
| `giver`, `turnIn` | characters (M3). Shown in the journal; `turnIn` makes "Talk to X" the default last objective of a new quest |
| `start` | `by_event` (an effect starts it) or `when_available` (starts by itself when `requires` + `availableWhen` hold) |
| `availableWhen` | extra prerequisite condition beside the quest graph's `requires` |
| `rewards` | `on_finish` (given when it finishes) or `by_event` (PSDK today: an event gives them). See question 4 |
| `repeatable` | null, or `{ "max": n }` (0 = unlimited): a finished quest can be started again; progress resets, the count is kept |
| `failWhen`, `timeLimit` | fail the quest when a condition becomes true / when time runs out (question 2); stages have their own `failWhen` |
| `outcomes` | effect lists on start, finish (any ending) and fail. Each stage has `effects` run on entering it |
| `stages` | ordered; the first is where the quest starts. `next` rules are tried top to bottom when the stage's required objectives are done: `to` a stage, `end` with an ending word, or `fail`. `when: null` = otherwise |
| objective `verdia` | `key` (stable id, never reused), `stage`, `text` (journal line), `optional`, `group` (same group = "A **or** B"), `track` (how it completes), `effects` (run once when it completes) |

**Texts**: stage names, journal texts and new objective lines live in a per-quest dialog file `800000 + quest id`
(translatable, loaded only when that quest is shown). Quest name and description stay where PSDK keeps them.
Text ids are never reused (`nextTextId`), like M3.

**Endings**: an `end` word (kind, greedy, …) is the quest's ending. Every ending is a "finished" quest for PSDK and the journal;
conditions and event triggers can ask which ending.

## 3. Objectives that track themselves
New objective type `objective_verdia` (a method added to PSDK's `Quest` class, so PSDK's journal, `finished?` and
`objective_text_list` call it like any other). `track.kind`:
| Kind | Completes when | Driven by |
|---|---|---|
| `talk_to` | a talk with an event that is this character ends | new signal `character.talked` |
| `defeat_trainer` | a trainer battle against this trainer is won | new signal `battle.won` (alias on `Battle::Scene#battle_end`) |
| `reach_map` | the player enters this map | existing `map.entered` |
| `have_item` | the bag holds N of an item (checked on gain, and on entering the stage) | existing `item.obtained` + bag count |
| `condition` | a condition becomes true (any M1 condition: state, relationship, quest, time window…) | `state.changed` of the states it reads |
| `signal` | a signal is seen N times while the stage is active (`custom.*` included) | that signal |
| `count` | a quest counter reaches N (events add to it with an effect) | effect |
| `manual` | an event says so (effect "complete objective") | effect |
PSDK's own types (catch, see, defeat Pokémon, obtain item, eggs) keep working unchanged and become stage-aware for free
through visibility (section 4). PSDK's `speak_to` / `beat_npc` stay loadable and completable by effect; Studio offers
`talk_to` / `defeat_trainer` for new work. Any objective of any type can be marked optional or put in a group, and can
also be completed by an event effect.

## 4. Runtime (fork, new `scripts/4_Systems_808_World_Quests.rb`)
- **Quest plans**: at boot each `Studio::Quest` is compiled once into a plan (stages with objective indexes, compiled
  conditions and effects, `next` rules). Quests without `verdia` get the implicit one-stage plan.
- **Progress** stays in PSDK's own `Quest#@data`, under `:verdia` (`stage`, objective counts by key, `ending`, `runs`, start time).
  Entering a stage sets PSDK's `:goals_visibility` for that stage's objectives, so PSDK's tracking and journal only see
  the current and earlier stages (earlier ones stay ticked).
- **Listeners only for what is live**: starting a quest or entering a stage subscribes to exactly the signals its open
  objectives, fail conditions and `next` rules need (indexed by type and subject, M1); they are released when they no
  longer matter, and rebuilt for active quests after loading a save. Nothing scans quests per frame.
- **Stage change** order: objective done -> its effects -> `quest.objective` signal -> if the stage's required objectives
  are done, try `next` rules -> leave stage, enter the next one (its effects, `quest.stage` signal, "Quest updated" banner)
  or end (PSDK's `@signal[:finish]` / `fail_quest`, so the journal and banners stay PSDK's own). If no rule matches, the
  stage waits and re-tries when the rules' inputs change.
- **Finishing**: `quest.finished` carries the ending; `rewards: on_finish` calls PSDK's `get_earnings` right after;
  `outcomes.finish` runs once. Failing: `fail_quest`, `outcomes.fail`. Repeatable quests move back to active on start.
- **Auto start**: `when_available` quests listen to the inputs of their prerequisites and start themselves (banner as usual).
- **New signals**: `quest.stage` (subject quest, data stage), `quest.objective` (subject quest, data objective key),
  `character.talked` (subject character, emitted when an interaction with that character's event ends),
  `battle.won` / `battle.lost` (subject trainer, nil for wild battles), and `pokemon.caught/seen/defeated` (by aliasing the
  `PFM::Quests` methods PSDK's battle code already calls — one hook, every caller covered).
- **Script helpers** (escape hatch and debug): `quest_stage(:bridge_repair)`, `quest_go(:bridge_repair, :deliver)`,
  `quest_complete(:bridge_repair, :planks)`, `quest_ending(:bridge_repair)`.
- **Debug trace**: `[Quest bridge_repair] objective planks done -> stage gather complete -> stage deliver` and why each
  `next` rule passed or failed, like M2's node trace.

## 5. Events, dialogue and quests talk both ways
- Conditions gain: quest **at stage** X, quest **ended with** X, objective done **by key** (index still read for old data;
  Studio converts index -> key on load once objectives have keys).
- Effects gain: go to stage, complete objective by key, add to a quest counter, restart (repeatable).
- Event trigger "on signal" gains an optional **detail** (stage, objective key or ending), so an event can start
  "when bridge_repair reaches stage deliver" or "when it ends greedy".
- Event states can already be "while quest X at stage Y" through the condition; conversations and barks use the same conditions.
- **Used by** (Studio): each quest lists every event, conversation, character (giver, turn-in, barks), other quest and Story
  event that reads or changes it, with a click to open it. Each event's side panel gains "Quests this event affects".

## 6. Studio
- **Database › Quests** keeps upstream's frames and adds: **Setup** (category, giver, turn-in, start, availability, rewards,
  repeatable), **Stages** (question 1), **Fail** (condition, time limit), **Outcomes**, **Used by**, **Problems**.
- **Objectives**: the existing objective editor gains the "Story objective" type (the kinds of section 3) and, on every
  objective, stage, optional, "or" group and completion effects. Keys are created automatically from the text and never change.
- **Problems** (quest page, and a count on the quest graph): nothing starts the quest; an objective nothing can complete
  (manual with no effect, talk_to a character no event plays, deleted item/trainer/map); a stage nothing leads to; a stage
  whose rules can all fail with no "otherwise"; an ending nothing tests (information only); conditions or effects pointing at
  deleted content; time limit with no fail outcome (information only).
- Quest-scoped world state entries (M1) are listed on the quest page with "add".
- Quest graph: nodes show category colour and a problem badge; `requires` editing unchanged.
- **Story events quest outcomes** move here: one "Import from Story events" button per project copies them into
  `outcomes`. To make double application impossible, `00200_story_events.rb` skips its own outcomes for any quest that has
  Verdia outcomes, whether or not the old ones were cleared.

## 7. Journal (PSDK's `GamePlay::QuestUI`, extended in the fork)
- The description area shows the current stage's journal text (the quest description when there is none), with
  "Given by Lyra" above it when a giver is set. Finished quests show the ending's final stage text.
- Objective list: current stage first, earlier stages ticked; optional ones marked "(optional)"; groups shown as "A / or B".
- "Current objective" line: first open required objective of the current stage.
- Banner: "Quest updated" on stage change (one new `ext_text` line, PSDK's informer; no new image).
- Tabs: question 3.

## 8. Saves and old data
- Nothing new outside PSDK's quest hash and `$world`; `$world` schema version +1 with a migration that only adds defaults.
- Old saves: an active quest with no stage recorded is placed in its first stage, with every objective PSDK already counts
  as done kept done. A saved stage or objective key that no longer exists falls back to the first stage / is ignored, with a
  debug warning. Deleted quests are ignored (already PSDK's behaviour through `__undef__`).
- Old Studio files: M1 `objective` conditions/effects by index keep working; Studio rewrites them to keys when it saves.

## 9. Knock-on check (every major system)
| System | Effect of this milestone |
|---|---|
| Pokémon data and battles | `battle.won/lost` with trainer; `pokemon.caught/seen/defeated` signals; no battle code changed |
| Quests and events | the milestone itself; events gain stage/ending conditions, effects and trigger detail |
| NPCs, dialogue, relationships | `character.talked`; giver/turn-in; relationship thresholds work as `condition` objectives once M6 adds them |
| Factions and world state | `faction` category is a label until M6; quest-scoped state surfaced on the quest page |
| NPC and trainer AI | none (trainer is only a signal subject) |
| Maps and encounters | `reach_map`; map markers deferred (section 10) |
| Save/load | section 8 |
| Menus and UI editors | journal changes (section 7) inside PSDK's own scene |
| PSDK integration | extends `PFM::Quests`, `Quest`, `QuestUI`, `Battle::Scene#battle_end` by `alias_method` chaining only (never `prepend`) |

Deferred: quest markers on maps (needs the map view of M5 and a town-map design), region objectives (M8), an in-game
"jump quest to stage" debug menu (M9; the script helper exists now), Story events' own Quests tab (retired in M7).

## 10. Scale targets and tests
- Generated data: 1,000 quests × 6 stages × 5 objectives. Boot plan build < 50 ms; a signal with 50 active quests
  < 0.05 ms; Studio's Used by / Problems for 1,000 quests and 5,000 events < 300 ms (computed when the page opens, then
  kept); Studio2PSDK quest compile < 2 s.
- Ruby (real PSDK files, headless game from M3): implicit single stage = PSDK's old behaviour; stages, `next` rules,
  endings, fail by condition and time, optional and "or" objectives, every tracking kind, effects order, banners queued,
  repeatable, rewards on finish, old-save migration, listener release, Story events outcome skip, `battle_end` alias with
  `world_compat_test.rb`.
- Studio: zod (old quests load, `verdia` round-trips), index -> key conversion, render tests of the new frames, problems,
  Studio -> game round trip of a saved quest.
- Owner playtest (after implementation): build "Fix the bridge" — stage 1 have 5 planks (a plank event gives them),
  stage 2 talk to Lyra, two endings by a choice in her conversation; watch the banner, the journal, the console trace;
  save mid-quest, reload; give an NPC a state "while bridge_repair at stage deliver".

## 11. Questions for the owner (decide before implementation)
1. **Stages editor:** a list of stage cards in order (objectives inside each, "then go to…" rules at the bottom of each card,
   a small read-only flow picture above; recommended — fast to write, reads like a plan) or a node graph like events
   (shows branches best, slower to edit)?
2. **Time limits counted in:** in-game days (recommended — "the festival ends in 3 days"; the fork adds a day counter that
   milestone 8's calendar will reuse) or the player's play time (simple, works today)?
3. **Journal tabs:** keep PSDK's four tabs (Main, Side, Finished, Failed) with the category shown on each quest
   (recommended — no new graphics) or add Character and Faction tabs?
4. **Rewards for new quests:** given automatically when the quest finishes (recommended) or only when an event gives them
   (PSDK today)? Existing quests keep PSDK's behaviour either way; each quest can switch.

## 12. Answers and decisions (2026-12-25)
Owner: 1 Claude decides, for very complex quests with many branches and outcomes; 2 in-game days; 3 rewards that change
character or faction affinity can be shown in the journal, or be hidden changes, **hidden by default**; 4 automatic rewards.

**1. Stages editor: a stage graph** (decided by Claude). With many branches and endings a list hides the shape of the quest;
a graph shows merges, dead ends and every ending at a glance, and the problem checker can mark the exact node.
- Nodes: Start, one per stage, one per ending, Fail. Arrows are `next` rules, labelled with their condition in words
  ("if verdale.bridge.toll = 0", "otherwise"); order of rules is the order of a stage's outputs (top first), like events.
- Clicking a stage opens its card in a side panel: name, journal text, objectives (with stage, optional, "or" group),
  effects on entering, fail condition and time limit, and its rules. Clicking an ending opens its card (section 12.3).
- Automatic layout (left to right, endings on the right); the author can drag nodes, positions are saved per stage
  (`graph: {x, y}`, as the quest graph does). Same graph library and look as the event editor (`@xyflow/react`).
- A quest without stages shows Start -> one stage -> Finished, so the editor looks the same for every quest.

**2. Time limits in in-game days.** The fork adds an in-game day counter to `$world`, advanced each time PSDK's clock passes
midnight (whatever clock mode the project uses; the exact hook is read from PSDK's time code during implementation).
`timeLimit: { "days": 3 }` on a quest counts from its start; on a stage, from entering it. It runs out at midnight
of the last day; the quest then fails (or, on a stage, follows that stage's `fail` rule if it has one, else the quest fails).
When the project's clock is off, days never pass: Studio's problem list says so for quests with a time limit.
Milestone 8's calendar will reuse the same counter.

**3. Endings and rewards.** Complex quests reward differently per ending, so endings become data:
`"endings": [ { "key": "kind", "journal": 8, "rewards": [ { "effect": {…}, "show": false, "label": 9 } ] } ]`.
- Rewards common to every ending: PSDK's earnings (money, item, Pokémon, egg; always shown, as today) plus
  `outcomes.finish` effects, which now also carry `show` and `label`.
- Ending rewards are given after the common ones when the quest ends that way.
- Any effect can be a reward; an affinity change today is a change to a character- or faction-scoped world state value
  (e.g. `lyra.trust + 5`); milestone 6's relationship and faction effects plug into the same field.
- **`show` defaults to false** (a hidden change). Shown rewards appear in the journal's reward list as text rows with no icon
  (the label, or an automatic one such as "Lyra — trust +5"); icons are left for the polish milestone.
- Before the quest ends, the journal shows only the common rewards; ending rewards appear on the finished quest.
- **Tabs** (not answered): PSDK's four tabs are kept, with the category shown on each quest. Changing this later is small.

**4. Rewards are automatic** for new quests (`rewards: on_finish`): all of them, earnings included, are given as the quest
finishes. Existing quests keep `by_event`; each quest can switch.

## 13. Implementation notes (2026-12-25)
Decided while implementing, where the spec was open or a better way showed up:
- **Where a stage goes when it fails** is one field, `failTo` (`{to}` or `{end}`; empty = the quest fails), used by both its condition
  and its time limit. Section 12.2's "that stage's fail rule" is this field. A rule may also lead to `fail`.
- **A stage with nothing to complete waits.** Its "otherwise" rule is not taken by itself; only a rule with a condition, or an event
  effect, moves it. Without this a quest whose objectives are not written yet would finish the moment it starts.
- **Entering a stage starts its objectives afresh**, so going back to a stage means doing it again, and the same PSDK goal in two stages
  counts separately.
- **"Talk to" ignores the talk that opened the stage** (`Signals.moment`), so the talk that gives a quest cannot complete it.
- **Defeat trainer** counts a win from before the stage (`past`, on by default): trainers rarely fight twice.
- **Reach map** is done at once when the player is already there.
- **Hidden objectives**: a story objective still counts while hidden and appears when done; PSDK's own goals keep PSDK's rule (they
  count only once revealed).
- **Changes go through a queue** (`World::Quests.batch`): PSDK loops over its active quests while tracking, and starting a quest inside
  that loop would crash.
- **Banners and endings wait** for a frame without a message or a running event. Effects run from an event still act at once.
- **Conditions no signal announces** (time, weekday, money, badge, party, chance, script) are looked at every game minute and on
  entering a map.
- **Rewards by event** hold back the ending's own rewards too; the common changes (`outcomes.finish`) always apply at the end.
- **Repeatable**: `max` counts finishes in all. A quest that requires a repeatable one stays unlocked while it runs again.
- Extra signals: `quest.rewarded`, `item.lost`, `egg.obtained`, `egg.hatched`, `time.day`.
- **Studio**: story objectives are edited in the Stages tab, not in PSDK's goal window (that one opens from there for catch, defeat, see,
  obtain and egg goals). Setup, Fail and Outcomes are cards of the graph (Start, Failed) instead of separate frames. References by
  position become keys when an older quest is first edited, not on load, so opening a project changes nothing.
- Keys of deleted stages, objectives and endings are kept in `retiredKeys` and never handed out again.

Deferred: icons for shown rewards (polish); quest markers on maps (M5 map view); a project-wide clock check for time limits (Studio only
says that days need the clock); short forms for the new quest effects in the conversation script box (they are written as JSON there).

### Playtest (owner)
1. World › Conversations: `lyra_bridge` with a choice; one option sets a flag (e.g. `bridge.lied`), the other does not.
2. Database › Quests › New quest "Fix the bridge", tab **Stages**. Start card: given by `lyra`. Add stage "Gather" with "Have items in the
   bag" 5 of some item, and stage "Deliver" with "Talk to a character" `lyra`. Endings `kind` and `greedy`.
   Ways out: Gather -> Deliver; Deliver -> greedy if the flag is on, otherwise kind. Delete `stage_1` and the ending `finished`.
   Give `kind` a shown reward. The Problems tab should only say that nothing starts it.
3. World › Events: an event that is `lyra` starts the quest (effect Quest › start) in one state; a second state "quest at stage deliver"
   plays the conversation. Another event gives the 5 items. A third starts "on signal quest.stage, bridge…, Deliver" and says something.
4. In the game (debug): talk to Lyra (banner "New"), collect the items (banner "Quest updated", the third event speaks), open the
   journal (stage text, objectives), save, quit, reload, talk to Lyra, finish. Check the ending's text and rewards in the journal.
5. An older quest of the project still starts, shows and finishes as before.
6. Optional: a time limit of 1 day on a stage, with the clock running.
Send the console lines starting with `[Quest`, and any error.
