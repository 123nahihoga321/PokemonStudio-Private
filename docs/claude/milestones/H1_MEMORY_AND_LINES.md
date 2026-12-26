# Habitat H1 — Memory and lines

Status: built 2026-12-26 (sections 16, 17); playtested by the owner, then roles and taking turns added (section 18, H1.1). Done: H1.1 playtested OK 2026-12-26.
**Sections 15 to 18 override the earlier sections; section 18 replaces "importance" everywhere.**
Implements the first two parts of Habitat (`claude/habitat-plan.md`: Memory, Lines) and the **rules** kind of ARCHITECTURE.md
section 1C, on top of M1 (world state, conditions, effects, signals), M2 (events), M3 (characters, conversations, barks)
and M4 (quests). Two repositories change: Studio (`claude/development`) and the PSDK fork (`verdia/integration`).
One patch per repo.

## Goal
An author makes an NPC that feels alive without building a single graph: write the things Tomas might say, say *when*
each one fits, and the game picks the best one each time. The game remembers what the player did by itself, so lines
like "You again? Third time today!" or "You beat Coral? Impressive." need no flags.

## Facts that shape this milestone (read in the fork and Studio, 2026-12-26)
- `World::Signals.emit` records every signal (except `state.changed`, `world.tick`) in `$world.happened`, a hash of
  **counts only**, keyed `"type"` and `"type:subject"`. Nothing records *when*, so "since" and "today" cannot be asked yet.
- Signals emitted today: `character.talked` (only for events that are a character, at the **end** of the talk),
  `battle.won/lost` (subject = trainer), `map.entered` (map id), `item.obtained`, `item.lost`, `pokemon.caught/seen/defeated`,
  `egg.obtained/hatched`, `quest.started/stage/objective/finished/failed/rewarded`, `time.day`, `custom.*`.
  The pokemon/egg ones come from aliases on `PFM::Quests`' tracking methods, which PSDK's battle code calls.
- The condition leaf `happened` has `signal`, `subject`, `count` (at least) and is compiled once to a proc that reads
  `$world.happened?`.
- `PFM::World` is saved as `$world`, `VERSION = 2`, with a `migrate!` step on every load. `World::Clock` counts in-game days
  (`$world.day`, M4).
- Times of day: PSDK's switches `TJN_MorningTime` (13), `TJN_DayTime` (11), `TJN_SunsetTime` (14), `TJN_NightTime` (12).
  Weather: `$env.rain?`, `sunny?`, `sandstorm?`, `hail?`, `snowing?`, `strong_winds?`, `current_weather_db_symbol`.
- M3 barks: `character.barks` (text id, condition, weight, cooldown), `barkDistance`; checked every 10 frames by
  `World::Barks`; one bubble per character. Character texts live in dialog file `700000 + id` (`nextTextId`, never reused).
- A talk on an event that is a character runs the active state's graph (`Events.interaction`). Conversations (M3) are
  block lists run by the M2/M3 node runner; their choices have text ids but nothing records which one was picked.
- Studio: the Characters page is one long form (no tabs); conditions and effects are edited by the shared
  `ConditionEditor` / `EffectEditor`; the quest Stages tab has stage and ending cards (`StagePanel.tsx`).

## 1. Memory: what the game records by itself
Every record keeps **how many times**, **when first** and **when last**. "When" is two numbers: the in-game day and the
story order (a saved counter that grows with each record, so the game knows which of two things happened later).
A record exists at three levels: the kind of thing, the kind with its subject, and the kind with subject and a detail.

| What happens | Recorded as (signal) | Subject | Detail | New in H1 |
|---|---|---|---|---|
| Talked to a character | `character.talked` | character | time of day | detail |
| Talked to a background person | `type.talked` | background type | time of day | yes |
| A line was said (talk, greeting or bark) | `line.heard` | speaker.line key | — | yes |
| Picked an option in a conversation | `choice.made` | conversation (or speaker.line for inline scenes) | option key | yes |
| Gave an item to someone | `item.given` | character or type | item | yes |
| Received an item | `item.obtained` | item | who gave it (when inside a talk) | detail |
| Entered a map | `map.entered` | map | time of day | detail |
| Won / lost a battle | `battle.won` / `battle.lost` | trainer | — | no |
| Caught / saw / defeated a Pokémon, eggs | as today | species | — | no |
| Quest progress | as today | quest | stage / ending | detail recorded |
| Anything an author announces | `custom.*` | as given | — | no |

- **Rule: a thing is recorded when it is complete.** A talk is recorded when it ends, a map visit when the map is entered.
  So while choosing what Tomas says, "talked to Tomas" does not yet count this talk; while on the beach, "visited the
  beach" already counts this visit. Studio's "first time" option knows this (section 2), so authors never have to.
- `item.given` is emitted by the "take item" effect when it runs inside a talk with a character or background person.
- Hand-made memory stays world state (M1): only story facts that cannot be recorded automatically ("the player lied").
- Time of day words in Studio: morning, day, evening, night (PSDK's four switches).

## 2. Memory questions (the condition editor)
The leaf "Has happened" becomes **Memory**, written as a sentence. Old `happened` leaves load unchanged.
```
[Talked to ▾] [Tomas ▾] [at night ▾ (any time)]  [at least ▾] [3] times  [ever ▾]
```
- **Thing**: Talked to, Heard line, Chose option, Gave item to, Received item, Visited map, Beat trainer, Lost to trainer,
  Caught / Saw / Defeated Pokémon, Quest started / reached stage / finished with ending / failed, Custom signal.
  Each thing shows only the pickers it needs (a character list, a map list, a line picker…).
- **How often**: never, for the first time, at least N, exactly N, fewer than N.
  "For the first time" becomes "never" for talks, choices and lines (recorded at the end) and "exactly 1" for map visits
  (recorded on arrival); the condition summary always says it in words.
- **When**: ever, today, in the last N days, since *(another memory: "since quest Harbour attack finished")*.
  "Since" means "at least once after the last time the other thing happened"; if the other thing never happened it is false.
  - New questions about the present (not memory, but needed by lines): **Time of day** (morning/day/evening/night, beside
  the existing hour range), **Weather** (rain, sun, sandstorm, hail, snow, fog, wind), **Current map** (one of a list).
- JSON: the `happened` leaf gains optional `detail`, `op` (`ge` default, `eq`, `lt`, `never`, `first`) and `window`
  (`{ "days": 0 }` = today, `{ "days": 7 }`, `{ "since": { "signal", "subject", "detail" } }`). New leaves `period`,
  `weather`, `map`.

## 3. Lines
A line is something a character or background person can say, with **When** (a condition) and optional **Then**.
```json
{ "key": 12, "kind": "talk", "text": 34, "emotion": "happy",
  "when": { "all": [ { "kind": "happened", "signal": "battle.won", "subject": "coral" } ] },
  "then": [ { "kind": "add_state", "uid": 120, "amount": 1, "owner": "this" } ],
  "scene": null, "repeat": "always", "importance": "normal",
  "owner": null }
```
| Field | Meaning |
|---|---|
| `key` | stable number in its speaker, never reused (`nextLineKey`), so heard marks and references survive edits |
| `kind` | `talk` (when the player talks), `greeting` (bubble when the player first comes near), `bark` (ambient bubble) |
| `text` | text id in the speaker's dialog file; a blank line starts the next message box; optional when a scene follows |
| `emotion` | portrait emotion (M3 rules) |
| `when` | any condition (memory, state, quests, time, weather…); empty = always |
| `then` | effects (M1), applied after the text is shown |
| `scene` | `null`, `{ "conversation": "tomas_old_rod" }` (named), or `{ "blocks": [...] }` (written inline, M3 block format; texts in the speaker's file). Played after the text and effects |
| `repeat` | `always`, `once` (never again after heard), `daily` (once per in-game day) |
| `importance` | `important`, `normal`, `filler` |
| `owner` | `null` (the speaker's own) or `{ "quest", "stage" }` / `{ "quest", "ending" }` (section 5) |
| `weight`, `cooldown` | barks and greetings only (M3 meaning) |

**The ladder** (ARCHITECTURE 1C): one line → several lines → a line with effects → a line that plays a scene → a scene with
choices → owned by a quest stage. Each step adds a field; nothing is rewritten. "Make reusable" moves an inline scene into
World › Conversations (its texts move to the new conversation's file) and leaves a named reference behind.

## 4. How the game chooses a line
When Tomas has to say something of a kind (talk, greeting, bark):
1. **Candidates**: his lines of that kind whose When holds. Quest-owned lines also need their quest at that stage (or ended
   with that ending). `once` lines already heard and `daily` lines heard today are out.
2. **Importance**: keep only the highest band present (important > normal > filler).
3. **Most specific**: keep the lines whose When checks the most facts. Counting: each question = 1, "all" = the sum,
   "any" = its smallest branch, "not" = what it wraps, chance and script = 0; a quest owner adds 1.
4. **Unheard first**: if any of these was never heard, keep only those.
5. **Pick**: at random (by weight), never the line this speaker said last time if another is left.
6. Say it, apply Then, play the scene, record `line.heard`. If nothing is left after step 1, nothing is said (the debug
   console says why).

Example, Tomas at the pier, The Old Rod at stage "Find the rod", the player has beaten Coral:
"Did you find my rod?" (important, quest stage) wins over "You beat Coral? Impressive." (normal, 1 fact), which wins over
"Fish aren't biting today." (normal, 0 facts). After the quest ends, the Coral line plays once as unheard, then the two
share the turns. Debug mode prints:
`[Lines] tomas talk -> #12 "Did you find my rod?" (important, 2 facts) | #7 lower importance | #3 When false: weather is rain`

## 5. Who has lines
- **Characters** (Database › Characters, M3): `lines` and `nextLineKey` in the character file; texts in its dialog file.
- **Background types** (new, same page, second list): "Sailor", "Kid", "Old villager". File
  `Data/Studio/characterTypes/<dbSymbol>.json`, klass `CharacterType`: name and description texts, sprites (one picked per
  event, or chosen on the event), name colour, voice, bark distance, lines. Dialog files from 720000 up. An event can be
  **a character or a background type** (M3's "This event is" gains the type choice). Background people have no character
  memory of their own; `type.talked` counts talks to any person of that type.
- **Quest stages and endings own lines.** Written on the quest page (section 7.3), stored in the speaker's file with
  `owner`, shown on the character page under "From The Old Rod › Find the rod". One copy, two windows. Deleting a stage or
  ending does not delete its lines: they turn into problems with one-click fixes (move to another stage, make them the
  speaker's own, delete).
- Not in H1: personal lines on one placed background person (H2 map card), lines owned by a map.

## 6. When lines play
- **Talk**: an event that is a character or type and whose active state has **no talk start** in its graph says a talk
  line. A state with its own talk graph runs it as today (M2/M3 events keep working), and the graph can use the new node
  **Say a line** (kind: talk / greeting / bark as a box; outputs "said" and "nothing to say").
- **Greeting**: once per map visit per speaker, as a bubble, when the player first comes within bark distance
  (question 1). Barks wait until the greeting bubble is gone.
- **Barks**: as M3 (distance, cooldown, never during messages, events, transfers or battles), now chosen by section 4.
- `character.talked` / `type.talked` are emitted when the talk ends, as today.

## 7. Studio
### 7.1 Characters page: tabs Character · Lines · Used by
```
 Tomas                                   [Character] [Lines 9] [Used by]
 ┌ Talk 6 · Greetings 1 · Barks 2 ───────────── + Line ┐ ┌ Why? ─────────────────────────┐
 │ Tomas's own                                          │ │ Situation (only what lines read)│
 │  "Fish aren't biting today."         always          │ │  The Old Rod: [Find the rod ▾] │
 │  "You beat Coral? Impressive."  ⓘ 1 fact  once       │ │  Beat Coral:  [yes ▾]          │
 │ From The Old Rod › Find the rod                      │ │  Weather:     [clear ▾]        │
 │  "Did you find my rod?"   important  ▶ scene         │ │ Talk → "Did you find my rod?"  │
 │ From The Old Rod › ending Returned                   │ │  #7 lower importance           │
 │  "How's the old rod?"                                │ │  #3 When false: weather is rain│
 └──────────────────────────────────────────────────────┘ └────────────────────────────────┘
```
- One row per line: text, When in words, Then/scene icons, repeat, importance. Click to open its card: text box (with M3's
  marker buttons), emotion, When (condition editor), Then (effect editor), **Then play**: nothing / a scene written here
  (the conversation outline editor, inline) / a named conversation; Make reusable; repeat; importance; weight and cooldown
  for barks and greetings.
- Groups: the speaker's own first, then one group per quest stage or ending. Filters by kind; search in text.
- **Why?** panel: lists exactly the facts the lines read (quest stages, state, memory counts, time of day, weekday, weather,
  map, items, money), each with a control starting at a new game's value; shows which line each kind would say and why every
  other line would not (the same steps as section 4). Chance and script questions get an "assume yes / no" switch.
- M3's Barks section becomes bark lines (section 9).
### 7.2 Background types
The Characters page list has two headings, Characters and Background types; a type's page is the same with fewer fields.
### 7.3 Quest page
Each stage card and ending card gets **Lines during this stage** / **Lines after this ending**: grouped by speaker, the same
line rows and cards, "+ Line for…" picks a character or type. Saving writes the quest and the speakers' files in one
change, so one Ctrl+Z undoes it (H0's history covers the character files too).
### 7.4 Memory in every condition editor
The sentence leaf of section 2, everywhere conditions are edited (events, conversations, quests, lines).
### 7.5 Problems (on the character, type and quest pages)
Line with no text and no scene; owner stage or ending gone; When contradicts the owner (asks for another stage of the same
quest); a line that can never be chosen because a line above it always matches (higher importance, no When, repeat
always); a character with talk lines but none that is always possible (may say nothing; a warning, not an error); unknown
character, type, quest, conversation or emotion. Used by: quests and conversations list the lines that read or play them.

## 8. Runtime (fork)
- New file `scripts/4_Systems_809_World_Lines.rb`, loaded after 808: `Studio::CharacterType`, `data_character_type`;
  `World::Lines` (pools per speaker and kind, built on first use and kept; conditions compiled once; the section 4 choice;
  `say` = message with the speaker's name box, portrait and voice, then effects, then scene; debug trace).
- `PFM::World` version 3: `@memory` replaces `@happened` (same keys; value `[count, first order, last order, first day,
  last day]`), `@order`; `happened?` keeps working; `memory(type, subject, detail)` for the new questions. Migration turns
  each old count into a record with unknown times (treated as "long ago").
- `World::Signals.emit` records the detail level when `data[:detail]` is given; new emits for `type.talked`, `line.heard`,
  `choice.made` (conversation runner), `item.given` (take item effect with a speaker in context), time of day on
  `character.talked` and `map.entered`, giver on `item.obtained`.
- Conditions: `happened` with op / window / detail; new leaves `period`, `weather`, `map`.
- Events: `type` on events (default sprite and speaker from the type); talk with no talk start says a line; node op
  `say_line`; `World::Barks` takes greetings and barks from the pools, works for types too.
- Studio2PSDK: folder `characterTypes` -> `:world_character_types`; `World::DialogueCompiler` compiles lines and inline scenes
  of characters and types.
- Hooks by `alias_method` chaining only; Ruby 3.0-compatible.

## 9. Saves and old data
- Old saves: memory migrated (section 8); no heard marks, so every line counts as unheard once.
- Old characters: each bark becomes a bark line (same text id, condition, weight, cooldown); `barks` stays readable and is
  emptied when the character is saved. Old `happened` leaves are unchanged.
- Deleted lines: their heard marks stay in the save and are ignored. Keys are never reused, so a new line never inherits an
  old line's "heard".

## 10. Knock-on check (every major system)
| System | Effect |
|---|---|
| Pokémon data and battles | battles and Pokémon are memory questions; no battle code changes |
| Quests and events | stage/ending-owned lines; quest page sections; "Say a line" node; old talk graphs unchanged |
| NPCs, dialogue, relationships | the milestone itself; friendship as a measure comes in H7 and will plug into When |
| Factions and world state | world state stays hand-made memory; faction standing (H7) becomes one more question |
| NPC and trainer AI | none yet; schedules (H3) will use the same rule engine with "first true in order" |
| Maps and encounters | current map and visits as questions; map view (H2) will edit the same lines |
| Save/load | `PFM::World` v3, migration tested on M4 saves |
| Menus and UI editors | Characters page tabs, Why? panel, quest page sections, condition sentence |
| PSDK integration | message window, barks and interpreter reused; new fork file; no PSDK core file touched |

## 11. Scale targets and tests
- Generated data: 2,000 characters, 200 types, 50,000 lines. Choosing a line among 60: < 0.05 ms. Bark/greeting checks with
  100 speakers on a map: < 0.2 ms per frame on average. `emit` with memory: < 2 µs. Save with 20,000 memory records and
  10,000 heard lines: < 400 KB more. Studio: a character with 300 lines and its Why? panel stay instant (virtualised list).
- Ruby (real PSDK files, headless game): every step of section 4, specificity counting, repeat modes, quest owners, memory
  levels and windows, "first time" for each thing, old-save migration, talk without a graph, Say a line node, greetings and
  barks from pools, inline and named scenes, `choice.made`, `item.given`.
- Studio: zod (old characters load, barks convert), the TypeScript choice used by Why? gives the same answer as the Ruby one
  on shared fixtures, render tests of the tabs, type page, quest sections and Why?, Studio -> game round trip.

## 12. Playtest (owner, after implementation)
1. Database › Characters › Background types: "Old villager" with three talk lines: "Nice weather." (filler); "That bridge has
   been broken for weeks." (When: flag `verdale.bridge.repaired` off); "Thanks to you the bridge is fixed!" (When: flag on,
   important). A greeting "Morning!" (When: time of day is morning) and one bark. Place two villager events in Verdale.
2. Characters › Tomas: talk lines "Fish aren't biting today.", "You beat Coral? Impressive." (Memory: beat trainer Coral,
   once), "You again? Must like fishing." (Memory: talked to Tomas at least 3 times, today).
3. Quests › The Old Rod: stage "Ask" with a Tomas line that plays an inline scene (a choice; Yes starts the quest stage
   "Find the rod"), stage "Find the rod" with "Did you find my rod?", ending "Returned" with "How's the old rod?".
4. Use Why? on Tomas: change the quest stage and "talked to Tomas" and watch the chosen line change.
5. In the game (debug): talk to both villagers and Tomas several times, change the bridge flag, take the quest, finish it,
   save, reload. Send the `[Lines]` console lines and any error.

## 13. Questions for the owner (decide before implementation)
1. **Greetings:** a bubble when the player first comes near (recommended: the world talks to you as you walk through it) or
   the first box when you talk to them ("Morning!" then the talk line)?
2. **When a character has nothing new to say:** repeat one of the best lines at random (recommended: like Pokémon NPCs, and
   quest reminders keep working) or turn to the player and say nothing until something changes?
3. **Background people's name box:** show the type's name ("Sailor", editable, can be left blank; recommended) or never
   show a name for background people?

## 14. Not in H1
Personal lines on one placed person and lines on the map (H2 map view); reactions to something happening nearby
(H3, with schedules); a scene that starts when a stage begins (H5 timeline); "Why?" inside the running game, writer's room,
unread-memory checks (H6); friendship, factions, storylets (H7).

## 15. Answers and decisions (2026-12-26)
Owner: **1** greetings are the first box when the player talks; barks stay small bubbles. **2** repeat one of the best lines
at random (section 4 as written). **3** background people show the type's name (editable, can be blank).
Owner's size rule (habitat plan, part 1): memory keeps summaries, not a history, and only for things that happened; heavier
records only for what some question in the game reads; "since X" notes the count once when X happens.

What changes in the sections above:
- **Greetings (sections 3, 6, 7, 12).** A greeting is said as the first box of a talk, once per map visit per speaker, then
  the talk line follows in the next box. It is chosen by section 4 among the speaker's greeting lines. A talk with no
  matching greeting starts with the talk line. "Say a line" with kind greeting says only the greeting. Greetings have no
  weight or cooldown fields and never show as bubbles; barks are the only bubbles.
- **What is always kept:** for each thing that happened, its count and first/last time (day and story order), at the
  three levels of section 1. Heard marks for lines: per speaker, line key -> day last said (enough for unheard-first,
  `once`, `daily` and no-immediate-repeat), plus the key said last.
- **What is kept only when read:** `choice.made` records, and the count and times of `line.heard` as memory (asking
  "heard line X" in a condition). The game builds a **reads table** when it compiles the project: Studio2PSDK walks every
  condition in every compiled file and lists each memory key a question reads. A thing nobody asks about adds nothing to
  the save beyond what is always kept.
- **"How many times since" is possible after all** (section 2 said it was not): when X happens, for each question
  "Y at least N times since X", the game notes Y's count at that moment; the answer is Y's count now minus the note. The
  notes are listed in the reads table too. "Since" with no count still means "at least once after the last X".
- Studio offers "since" with every How often choice; the condition JSON window becomes
  `{ "since": { "signal", "subject", "detail" } }` with any `op`.

## 16. Implementation notes: game side (fork, 2026-12-26)
Built: `scripts/4_Systems_809_World_Lines.rb` (new) and changes in 805, 806, 807, 808, `Studio2PSDK.rb`, `script_index.txt`.
Tests: `custom/tests/world/world_lines_test.rb` (47 checks + benchmarks), in `run.sh`. Decided while building:
- **Memory store.** `PFM::World` v3 keeps `@happened` (counts, unchanged, so M1-M4 code and saves work as before) and adds
  `@times` (key -> first order, last order, first day, last day), `@notes`, `@order`, `@heard`, `@last_said`. Keys are frozen,
  so both hashes share one string in the save. Measured: 51 bytes per record (20,000 records about 1 MB; a large game with
  5,000 records about 250 KB). The 400 KB target of section 11 is replaced by "< 64 bytes per record".
- **Windows.** "Today" and "since" count exactly when the question existed when the project was compiled (a note is taken
  each time the other thing happens). A question added later counts at most 1 until the other thing happens again.
  "In the last n days" answers "at least once" and "never" only (summaries cannot count inside a window); Studio offers
  only those there. Records from older saves have no times: they never count as "today" and come before any "since".
- **Keys.** `type`, `type:subject`, `type:subject:detail` (a detail needs a subject). Background types speak as `@sailor`.
  `line.heard` subject: `<speaker>.<line key>` (`tomas.4`, `@villager.3`). `choice.made` subject: the conversation, or
  `<speaker>.<line key>` for a scene written in a line; detail: the option's text id.
- **Who talks with lines.** A placed event that is a character or a background type, whose speaker has talk or greeting
  lines, says lines in every state without a talk start (command 9302). The greeting is checked once per placed person per
  map visit. "Say a line" says what matches, whatever the visit; a greeting said by it counts as the visit's greeting.
- A line with no text and no scene is skipped (and reported). Older characters' barks are read as bark lines (keys -1, -2...)
  until Studio saves the character again.
- A background person's sprite is `sprites[placement uid % count]`; Studio's event field is `characterType` (`type` already
  means something else in Studio's event files).
- Inside a talk, "give item" records who gave it (`item.obtained` detail) and "take item" records `item.given`
  (subject: the speaker, detail: the item).
- New condition JSON: `{ kind: 'period', periods: [...] }`, `{ kind: 'weather', weathers: [...] }`, `{ kind: 'map', maps: [...] }`;
  memory: `happened` with `detail`, `op` (`ge` `eq` `lt` `never` `first`) and `window` (`{ days }`, `{ since }`).
- Debug trace: `[Lines] tomas talk -> #1 "Fish aren't biting today." (normal, 0 facts) | #2 When false | #8 lower importance`.
  The game says "When false"; which question failed is shown by Studio's Why? panel.
- Measured: choosing among 60 lines 0.025 ms; `emit` with three records 1.8 µs; compiling 132,000 lines 0.25 s.

### Untested (Claude cannot run PSDK)
PSDK's own talk start (lock, face the player) before command 9302; PSDK's day/night switches during play; `$env` weather
checks; message window and bubble drawing (same code paths as M3).

## 17. Implementation notes: Studio side (2026-12-26)
No PSDK change. Built as in section 7; decided while building:
- **One list, one selection.** Characters and background types share the Characters page. `selectedDataIdentifier.character` holds
  `tomas` or `@sailor`, the same names as the game's memory (`speakerKey`).
- **Barks of milestone 3** are shown as bark lines at once and saved as such at the character's first change (`withBarkLines`).
- **A scene written in a line** is edited by the same outline as World › Conversations (`ConversationOutline.tsx`); the line is
  presented to it as a conversation (`sceneAsConversation`). The script box stays in World › Conversations: "Make reusable" first.
  In a background type's scene, "this person" is a speaker (free name, text 0 of the type's file).
- **Owned lines** are changed in the speaker's file only; the quest is not touched (an older quest without stages gets its
  design saved first). The quest page's undo now also covers characters, background types and their dialog files (`useCompanions`).
- **Why?** runs a TypeScript copy of the game's choice (`chooseLine.ts`, `situation.ts`). "Talk to them" plays a talk: marks lines
  as heard and counts the talk in the memories the lines read. Counts "since" something else are set by hand, and a line's
  Then is not applied. `lines_studio.rb` compares both sides in 400 random situations with the real quest engine: change one
  side and this test fails until the other follows.
- **How often** offers "at least 1 times" rather than a separate "once"; over several days only "at least once" and "never".
- An event that is someone with lines and has no start node is no longer a problem. Any talk or touch start replaces the lines.
- Ids need two characters or more (Characters, Conversations): a one-letter id was accepted before but failed to load.
- Conditions and effects now show quest names instead of symbols.

Not built: jumping from a line straight to its stage on the quest page (the quest opens, not the stage); script view for
scenes inside lines.

### Untested
Studio itself was not run (screens were tested in jsdom and Chromium with a stand-in for the project). In the game: see section 16.

### Playtest (replaces section 12)
1. Characters › new id `old_villager` › ＋ Background type. Add a sprite. Lines: "Nice weather." (filler); "That bridge has been
   broken for weeks." (When: your bridge flag off); "Thanks to you the bridge is fixed!" (flag on, important). Greetings:
   "Morning!" (When: morning). Barks: one of your choice.
2. Tomas › Lines: "Fish aren't biting today."; "You beat Coral? Impressive." (Memory: beat the trainer, only once);
   "You again? Must like fishing." (Memory: talked to Tomas, at least 3, today).
3. Quests › The Old Rod › Stages: on the first stage ＋ Line for Tomas, "Then play" a scene written here with a choice, Yes ›
   Effects › Quest › go to the next stage. A line on the next stage and one on the ending.
4. Tomas › Lines › Why?: press "Talk to them" four times, then change the quest's place.
5. World › Events: one event for Tomas, one for the villager placed twice, no start node. Save, start in debug, talk to all of
   them several times, change the flag, do the quest, save, reload, talk again.

## 18. H1.1: roles and taking turns (2026-12-26, after the owner's playtest)
**Playtest findings.** (1) The old villager repeated one line forever: importance and "most facts" were filters, so a line
with a When shut out every line without one, and an important line shut out everything even after it was heard.
(2) "You beat Coral" with "for the first time": for anything not happening during the talk, the game reads that as "never".
(3) Text fields sometimes stopped taking keystrokes: native `window.confirm` boxes in Electron on Windows.

**Owner decisions.** Build the plan below; quest reminders once per visit, then small talk; news from background people is
said once by one of them (heard marks per type); topics shared by several speakers are later (H7, news spreading).

**Rules (game: `World::Lines.candidates`; Studio copy: `src/utils/lines/chooseLine.ts`).** A line has a role instead of an
importance. Among the lines that fit (When true, repeat allows):
1. **Must say** lines, if any: the most specific, never the one said last if another is left, at random.
2. Else **news** never heard (by this speaker key: a type shares it): the most specific, at random.
3. Else **small talk** (and news already heard) takes turns: lines not said this round, at random, never twice in a row.
   When all were said, the round of this kind starts again (round marks of this kind's lines are dropped).
4. Else **only when nothing else** (fallback) lines, never twice in a row.
Repeat gains **once per visit** (cleared when the player enters a map, like greetings; per speaker key, not saved).
Specificity only orders must-say and news. Weight still picks among the candidates.

**Data.** Line: `role` (`must` / `news` / `small` / `fallback`, default `small`), `repeat` adds `visit`. Files without a role
convert on load (Studio `line.ts`, game `role_and_repeat`, the same): important + quest owner -> must, repeat always -> visit;
important -> news; normal -> small; filler -> fallback. New quest lines: must, once per visit. Save: `PFM::World#rounds`
(speaker -> line keys said this round); older saves load with empty rounds.

**Studio.** Role menu on line cards (with a hint per role), "once per visit", problems for a must-say line that blocks
everything and fallbacks that are never reached, Why? keeps round and visit marks ("already said this round", "news comes
first"). "This is the first time" is offered only for talks and visits; elsewhere it is a problem with the fix in its text.
Every confirm box of our pages is now `askConfirm` (inside the window).

**Checks.** `world_lines_test.rb` (rounds: 30 picks of 3 lines, each once per round, never twice in a row; legacy
conversion; once per visit), `lines_studio.rb` (the playtest as Studio saved it; 400 random situations now also with
round and visit marks, comparing the candidates, "new round" and a reason for every other line), choice bench 0.035 ms.

**Untested.** The confirm-box cause of the typing problem is likely but not proven: it was not reproduced (no Windows
Electron here). Studio and the game themselves were not run.

### Playtest H1.1
1. Old villager: set "Thanks to you the bridge is fixed!" to **News** (Role) and "Nice weather." to **Small talk**.
   Why?: talk several times with the bridge broken (the two lines alternate), tick the bridge flag, talk (news once, then
   it takes turns).
2. Tomas: the Coral line's When: "at least 1 times", line repeat "only once, ever". Why?: it is said once after Coral is
   beaten, never at 0.
3. In the game: talk to both villagers after fixing the bridge (only the first thanks you); Tomas during the quest
   (reminder once, then small talk; again after leaving and coming back). Delete a line, then type in a field.
