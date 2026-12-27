# Habitat H4 — Memory 2.0 and consolidation

Status: **H4.1 (Play from here, checkpoints) playtested OK 2026-12-27 (section 16). H4.2 (Memory page, meters, situations) playtested OK 2026-12-27 (section 17). H4.3 (facts, the journal's two pages) playtested OK 2026-12-27 (section 18). H4.4 (scenes, line cards, clearing out) built and tested 2026-12-27, waiting for the owner's playtest: section 19 says how it was built, what differs, and the playtest steps.** Spec answered by the owner 2026-12-27 (section 15, already worked into the text). Follows `claude/verdia-direction.md` (building blocks 1 and 2, section 5) and `claude/habitat-plan.md` (H4).
Two repositories change: Studio (`claude/development`) and the PSDK fork (`verdia/integration`). Four parts, each with its own
patch and playtest (section 12).

## Goal
- **One place for everything the game knows** (Memory), with numbers that mean something (meters), knowledge (facts) and
  named moments (situations).
- **Start the game at any moment of the story**, from Studio, in one click.
- **One way to do each thing.** Today a story change can be written on five pages; after H4 there are five words in the menu:
  Map, Characters, Scenes, Quests, Memory.

## Facts that shape this milestone (read in Studio and the fork, 2026-12-27)
Game:
- World state already has numbers with min and max, choices, and values kept per character, map or quest. A number has no named
  bands, never changes by itself, and is never shown to the player.
- Every change of a value is announced once with the old and the new value (`state.changed`). A band crossing can be read from
  that, with nothing to look at each frame.
- The day count exists (`World::Clock`, `time.day`). With the PC's clock several days can pass at once.
- **There is no general "when this becomes true, do that".** An event's signal start only listens while its map is loaded, and it
  needs the event graph. A quest can start by itself when a condition holds, but every quest shows in the journal.
- The code that watches a condition by its inputs exists (`World::Quests.inputs_of`) and can be shared.
- Quick debug start skips the title but **opens the load screen as soon as one save exists**, and a test play saves into the
  same files as a real one.
- PSDK's journal has four categories (primary, secondary, finished, failed), all lists of quests. Its Y button does nothing.
- Scenes (conversations) have six kinds of block: line, choice, branch, effects, jump, end. The same runner already plays
  waits, sounds, screen tone, shake, flash and teleports for event graphs, but **a conversation cannot use them**.
Studio:
- "As if" on the map view already lists the facts a map depends on, with a control for each. It is a preview only.
- `questUsage.ts` finds who reads and changes each quest. Nothing does this for flags, numbers or memory.
- The same "when" is written again on every line, place and shop that needs it.
- World state's second tab, Condition builder, saves nothing: it only shows what a condition looks like.
- The event graph's menu lists 80 blocks in development mode; 30 work in the game.

## 1. The first question: what can't quests and events do yet?
| Wanted | Possible today | Missing piece, and all that gets built |
|---|---|---|
| Meters | a number, compared by hand ("trust ≥ 40") in every place | names for ranges, a Then on entering one, change per day, a way to show it |
| Facts | a flag, plus a line about it | journal text, who told the player, who else knows |
| Situations | the same When copied everywhere; reactions only through a quest or a graph | a name for a When, and one Then for the moment it becomes true |
| Checkpoints, Play from here | Story events' Playtest tab (flags, values, money, items; not where, who or which quest) | a start state with place, party, quests and memory |
| Scenes that do more than talk | an event graph | the blocks the runner already knows, offered in scenes |
| Who changes, who reads | quests only | the same index for all of Memory |

Not built because the answer was "nothing": a rule editor of its own (situations do it), a rumour simulation, a chapter system (a
choice value plus situations), quest-like "fact boards".

## 2. The Memory page (World › Memory, replaces Database › World state)
```
┌ Memory ───────────────┐┌ Trust in Doran                                     meter ┐
│ 🔍 search             ││ Kept     once for the game | for each character | each map │
│ Things  Meters  Facts ││ From 0 to 100, starts at 60                                │
│ Situations  Recorded  ││ Bands    0 Broken · 25 Cold · 50 Brothers · 85 Inseparable │
│ ▾ oars_rest           ││   Broken: Then…  [+]                                       │
│   ◐ Trust in Doran    ││ Each day  — nothing —                                      │
│   ◐ Debt              ││ Player sees   never | always | when…    as  word ▾         │
│   ✎ The rebel camp    ││ Changed by  4   Doran: 3 lines · quest The Debt, stage 2   │
│   ⚑ paid_collector    ││ Read by     7   Doran: 5 lines · Harbour map: 2 people     │
└───────────────────────┘└────────────────────────────────────────────────────────────┘
```
- Five filters: **Things** (yes/no, choices, plain numbers, texts), **Meters**, **Facts**, **Situations**, **Recorded** (what
  the game remembers by itself: read-only, with who asks about it).
- **Changed by / Read by** on every entry; a click opens the line, stage, shop or map. Built once by one scan of all project
  data (`questUsage.ts` grows into this index, and the quest page uses it too).
- Hidden behind "Details": switch and variable numbers, keys, tags, the import from RPG Maker. The Condition builder tab goes.
- **Make one where you need it:** the pickers in When and Then get "New yes/no, meter, fact, situation…", so the page is for
  looking after things, not a stop on the way.
- Saved data stays in `Data/Studio/worldStates/`; existing entries load unchanged.

## 3. Meters
A number with four additions. A plain number without them stays what it is.
- **Bands:** a list "from N: name", with an optional **Then when it enters this band**. Conditions can ask "is Cold", "at least
  Cold", "at most Cold", so numbers can be tuned later without touching a line.
- **Each day** (optional): by N or N %, up, down or towards a value where it stops, only while an optional When holds.
- **Player sees it** (optional, off): never, always, or once a When holds; as a word, a number or a bar. A separate switch shows
  a short message when it changes.
- **Kept** once for the game, for each character, or for each map ("trust" is made once and every character has their own).

Rules in the game:
- A change that jumps over a band announces only the band it lands in. "At least" covers the ones in between.
- A band's Then that changes the same meter again is applied after it, at most 8 times in a row, then a debug warning.
- Several days at once are added up in one step. With the game's own clock every day counts (an author may skip a month on
  purpose). With the PC's clock at most 7 days count (a project setting), so nobody comes back from a break to a ruined game. A percentage is rounded away from zero, so a debt always grows.
- "For each character" drifts only for characters whose value has been changed at least once.
- A crossing is remembered (`meter.band`), so "was ever hunted" and "reached Brothers twice" are ordinary memory questions, and a
  quest goal can be "reach band X".

**Verdia:** Debt: 0 Clear, 1 Owing, 500 Pressed, 1500 Hunted; +2 % each day while the lender is not paid off. *Pressed: Then* the
collector's lines unlock. **A ranch game:** Fondness, for each character: Shy, Friendly, Close; −1 each day towards Shy unless the
player talked to them today; shown as a bar.

## 4. Facts
Something the player can know. Made on the Memory page or from a line's Then.
- **Title and text** for the journal, with up to three texts: *heard* (first told), *confirmed*, *turned out false*. Only the
  first is needed.
- **Player sees it: never / always / once a When holds** (owner, 2026-12-27: the author controls what the player gets to see). Same
  setting as meters: a fact can be known to the game and to lines without appearing in the journal. A meter kept for each
  character can be shown for some characters and hidden for others. Meters stay hidden by default. What the game records by itself
  is never shown to the player.
- **Then when the player learns it** (optional), and a small "New in your journal" message (on, can be turned off per fact).
- **Who knows it from the start:** characters or background types.
- **Changes** (Then): the player hears it / it is confirmed / it turns out false; *someone* learns it; the player tells *someone*.
  Who told the player is filled in by the game: whoever is talking.
- **Questions** (When): the player knows it (heard, confirmed, false); learned it from X; X knows it; the player told X.
- **Telling is a choice option** with the When "the player knows it" and the Then "the player tells X". Both are filled in by one
  button, "Option: tell a fact".
- Each fact also owns a switch ("the player knows it"), so encounter groups and old events can depend on it.
- News does not travel by itself. If the guards should hear of it, some Then says so.

**Verdia:** "The rebels meet at the old mill", heard from Doran. The player can tell the captain; Doran's lines ask "the captain knows,
and the player told him". **A mystery:** "The lamp was still warm", confirmed after a look at the desk; accusing the butler needs three
facts, and one of them turns out false.

## 5. Situations (added to the plan, owner 2026-12-27)
A named When: "The harbour is under attack" = quest at stage attack, and not evening.
- It can be used in every When as one word. Change it once and every line, place and shop follows. "Save as a situation" in the
  condition editor turns an existing When into one and offers to replace equal ones elsewhere.
- **Optional: when it becomes true, Then…** once, or every time. This is the general rule the engine lacks: no person, no quest
  and no graph needed. From part 4 on it can also play a scene, at the next quiet moment (no message, battle or running event).
- Situations can use other situations (circles are refused). No chance and no "this character" inside: a situation is the same
  for everyone.
- Only those with a Then are watched, by their inputs, with the code quests already use. The others cost nothing until asked.

**Verdia:** "Oars-Rest has no work" = the supply meter is Empty or the ships are gone: job lines, shop goods and Doran's mood read it.
**A badge journey:** "Ready for the League" = eight badges; when it becomes true the rival's letter arrives.

## 6. Checkpoints and Play from here
**Play from here:** right-click a tile on the map view. The game starts there, in debug mode, as things stand in *As if*. What As if
shows is what you play.

**A checkpoint** is a saved start with a name ("Act 1, before the betrayal"):
- where, facing, time of day, money, items, badges, party (PSDK's own Pokémon form, as for trainers);
- what is true: values, meters, facts, quests at a stage or ending, memory. Edited with As if's controls, plus "add anything".
- Listed in the Play menu and on the map view. As if can load one. Play from here uses the checkpoint last chosen for the party and
  the rest.

**Take one from the game:** in debug mode F9 keeps the current moment as a checkpoint: the complete game state, plus a readable
summary for Studio. Use it for what is too much to type.

Rules in the game:
- **Test plays never touch real saves:** a game started this way saves into a file of its own.
- **Setting a state is not living through it:** no Then, no reward, no message runs while a checkpoint is applied. A quest at stage 3
  counts as being at stage 3; what happened before is only true if the checkpoint says so.
- Conditions that are scripts or chance cannot be set and are listed as such.
- Studio saves the project first, because the game reads the saved files.
- Only in debug mode, never in a released game.

Replaces Story events' Playtest tab.

## 7. What the player sees
The journal gets two pages after the quests, reached with Y: **What I know** (facts, newest first, with who told it and
when) and **Standing** (the meters shown to the player). A page with nothing to show does not exist, so a game that uses neither
sees no difference. Titles of both pages can be changed per project and translated. They are drawn with PSDK's own interface
pieces, no new pictures needed.

## 8. Scenes
- **Conversations become Scenes** (World › Scenes): the same data and files, a new name, and a list with folders and used-by.
- **New blocks**, all of them things the game's runner or PSDK can already do: **Wait · Sound and music · Screen** (fade, tone, flash,
  shake) **· Go to** (a map, spot or door) **· Battle** (trainer or wild, with what follows a win and a loss, and "losing is allowed")
  **· Play a scene**. Walking, camera and several things at once stay in H5; these blocks appear on its timeline.
- The script view writes them as short words (`wait 1`, `sound …`).
- Every scene is marked for skipping already here: blocks either show something or change the world (ARCHITECTURE 1C).

**Verdia:** the arrest: Doran is speaking, a knock, fade to black, the player wakes at the quay. **A horror game:** the light goes out, a
sound, one second of nothing, a wild battle that may be lost.

## 8b. Line cards (parked after H1.1, now in H4.4)
**What lines can't do yet:** say one thing in different words. Today that takes several cards with the same When, and each of them
takes a turn of its own, so "nice weather" in three versions is said three times as often as anything else.
- **Several wordings in one card:** one When, priority, Then and scene; each wording has its own text and emotion. The card counts once
  per round. Wordings are said in order, one per time, then from the start; the save remembers which was last. "Heard the line"
  means any wording.
- **Three priorities instead of four roles:**

| New | Was | Meaning |
|---|---|---|
| **Always first** | Must say | before everything else whenever it fits |
| **Takes turns** (default) | News, Small talk | a card never heard comes first (the one with the most precise When before others), then all take turns |
| **Only if nothing else fits** | Only when nothing else | as today |

- News needs no setting any more: a line whose When has just become true was never heard, so it comes first by itself. For background
  people "heard" stays shared, so one of them says it.
- Lines convert on load. One difference: a News line *without* a When no longer comes before other unheard lines; Studio lists those,
  so they can be set to Always first + only once.
- The choice exists twice (game and Why?); both change together and `lines_studio.rb` compares them.

**Verdia:** Doran's "We'll manage" in four moods, one card. **A ranch game:** an animal's owner greets in five ways without drowning out the
one line about the sick Miltank.

## 9. Clearing out
| Today | After H4 |
|---|---|
| Database: Quests, Quest graph, Story events, World state, Characters | gone from there. World has **Map · Characters · Scenes · Quests · Memory** |
| Quest graph page | the view "Overview" of the Quests page |
| World state, Condition builder | Memory |
| Conversations | Scenes |
| Story events: events, NPC placement, outcomes, world state, playtest | removed, nothing is converted (only tests in it) |
| World › Events | shown only when the project has events of this kind, or through a setting; still opens and edits them |
| 50 blocks that do nothing in the game | hidden, in development mode too. The graph's "message" and "choice" are no longer offered for new blocks (a scene does it); existing ones keep working |

**Removing Story events** takes more than the page, so nothing of it keeps running unseen:
- the script Studio installed in the game (`scripts/00200_story_events.rb`) is removed, or its test NPCs would stay on the maps;
- `Data/story_events.json` and `story_debug.json` are moved to a backup folder in the project, not deleted;
- Studio: page, menu entry, backend task, script copy, the outcome import, its share of the quest index, World state's import and the
  grey "older things" on the map view; its tests (`custom/tests/runtime`, the compatibility test) go or move to the fork's own code;
- values imported from it into World state stay; "never read" in Memory shows which ones can go;
- its recipes are not carried over: the map view's jobs and lines already cover the common ones.

**Two things from the old H4 list are dropped, with reasons:**
- *Turning message blocks of old graphs into inline scenes.* The owner no longer makes graphs and the blocks keep working, so a
  converter would have no user.
- *Event states joining the rule engine.* It would change nothing an author sees. What is worth having from it, a person or thing that
  **looks** different when something is true, belongs to "places that change" in the world kit.

RPG Maker and Tiled events are untouched.

## 10. Data and saves
- `worldStates/*.json`: entry types `fact` and `situation`; a number may have `meter` (bands with stable keys, `daily`, `show`).
- `line.ts`: `wordings` (text, emotion), `priority` replaces `role`; older lines convert on load.
- Names and texts of Memory the player sees: dialog files from 760000 (free today: maps end below, quests start at 800000).
- `worldLogic.ts`: conditions `state` with band operators, `fact`, `situation`; effect `fact`. The scan for memory questions also
  reads situations.
- `Data/Studio/checkpoints/<name>.json`, with a `.save` beside it when taken from the game.
- Game: meters stay in PSDK's variables. `PFM::World` version 4 adds facts (status, from whom, day, who knows), which situations
  were true, and the last wording of a card. Older saves load: no facts known, situations take their present value **without** running their Then.
- Bands are worked out from the number and never saved, so moving a border later is safe.

## 11. Knock-on check (every major system)
| System | Effect |
|---|---|
| Pokémon data and battles | A scene can start a battle and go on after it; checkpoints set a party. Battle code unchanged |
| Quests and events | Quests move to World; goals can be a band, a fact or a situation; a checkpoint puts a quest at a stage |
| NPCs, dialogue, relationships | Trust is a meter for each character; lines ask about bands, facts and who knows |
| Factions, world state | Standing with a faction is a meter; a faction as "who knows" waits for the world kit (a background type works today) |
| NPC and trainer AI | Nothing now; faction trainers read meters later |
| Maps and encounters | Play from here; a fact's switch can drive an encounter group |
| Save/load | Section 10; test plays use their own file |
| Menus and UI editors | Two journal pages |
| PSDK integration | Alias hooks on the save's file name, the title's quick start and the journal; no PSDK core file planned |

**Later blocks this prepares:** Later (a situation with a day count), Notices (contraband checks read a meter), Pokémon jobs (a
"missing" fact), level caps ("until" a situation), the drawn story overview (the used-by index).

## 12. Parts and order
Play from here comes first: every playtest after it takes seconds instead of a walk through the story.
1. **H4.1 Play from here and checkpoints.** Works with everything that exists today; meters and facts join by themselves later,
   because they appear in As if.
2. **H4.2 Memory page, meters, situations.** Used-by index, creating from pickers, new menu order, blocks hidden.
3. **H4.3 Facts and the journal pages.**
4. **H4.4 Scenes, line cards and clearing out.** New blocks, situations play scenes, wordings and priorities, Quests overview, Story
   events removed. The largest part; if it grows too big for one playtest, line cards become H4.5.

## 13. Tests, targets, problems shown
- Ruby against the fork's real files: bands (jumps, loops, limits), drift over 1, 7 and 400 days, facts, situations inside situations,
  M1 to H2 saves, a checkpoint compared with the same state reached by playing, test saves kept apart from real ones.
- Studio and game must agree on bands, facts and situations: the test with 400 random situations is extended, also for wordings and
  priorities.
- Targets on the build machine: a value change with bands under 2 µs more than today; 500 watched situations add nothing to a frame;
  a day change with 200 drifting meters under 5 ms; the used-by index for 10,000 entries under 1 s, then kept.
- Problems page: never read; never changed; a band nobody reacts to; a fact nobody can teach or nothing uses; a situation that can
  never be true or goes in circles; daily change while the game's clock is off; a checkpoint inside a wall or with deleted things.
- Claude cannot run Studio or PSDK: the journal pages, F9, starting from Studio and battles inside scenes are untested until the
  owner's playtest of each part.

## 14. Questions for the owner (answered: section 15)
1. Is anything in Story events worth keeping? 2. Where does the player read facts and meters? 3. Add situations to the plan?
4. When do the parked line changes come (wordings, three priorities)?

## 15. Answers and decisions (2026-12-27)
Owner: **1** nothing, only tests: Story events is removed without a converter. **2** in the quest journal, behind Y. **3** yes, with
"when it becomes true, Then…". **4** in H4, with the last part (recommended was later; section 8b is the result).

Claude's calls, open to change until the part is built: Play from here comes first; test plays save to their own file; nothing runs while
a checkpoint is applied; at most 7 days of daily change at once with the PC's clock; news never travels by itself; the two dropped items in section 9.

### Playtest H4.1
0. Your game's opening usually chooses the player's look. Start the game in debug mode, play to the first moment you can walk, press
   F9, and pick that moment in As if > Start from: everything below then starts from it.
1. Map view: right-click a tile > Play from here. The game starts on that tile, without title or load screen.
2. As if: night, a quest at its second stage, a flag on. Play from here: is it night, is the quest there, who is on the map?
3. Make a checkpoint with two Pokémon, money and an item. Start it from the Play menu.
4. In that game press F9, close the game, name the moment in Studio (World > Checkpoints) and start from it.
5. Save inside a test play, then start the game normally: your real save must be unchanged.
6. Send the console lines starting with `[Checkpoint]` or `[World]`, and anything that differed from As if.

## 16. H4.1 as built (2026-12-27)
**One idea carries it:** a checkpoint's "what is true" is a list of the same facts As if has, by the same ids (`state:12:lyra`,
`quest:old_rod` = `stage:find`, `memory:character.talked:lyra`). Studio writes them, the game sets them, reads them back and reports
differences; F9 writes them the same way. When H4.2 and H4.3 add meters, situations and facts to As if, checkpoints get them too:
add the kind to `leafOf` (Studio) and to `put` / `read` (game).

- **Files:** `Data/checkpoints/<name>.json`, `<name>.save`, `_start.json` (what the next start does). *Differs from section 10:* not in
  `Data/Studio`, because the game compiles every folder in there and stops at one it does not know. Several checkpoints can share one
  `.save`; it is deleted with the last of them. They are written at once, not with "Save project", and there is no undo.
- **Start:** Studio saves the project, writes `_start.json`, runs `psdk.bat debug skip_title play_from`. The fork's
  `4_Systems_812_World_Checkpoints.rb` hooks the title's "play". F12 starts the same moment again.
- **Order in the game:** new game (without the project's start map) or the kept save > player, party > facts > clock > map > weather. All
  of it inside `World::Signals.quietly`: nothing is announced, recorded or rewarded. Then listeners are rebuilt as after loading.
- **What the game does once it runs is ordinary play:** a quest set to start by itself starts, a stage whose goals are already met
  moves on, an area the player stands in is entered. That is what a loaded save does too.
- **Not started** is one place: whether a quest is available follows from its conditions.
- **Hour and time of day go together:** changing one in As if changes the other; the hour wins in the game. A start with a time switches
  off "use the computer's clock" for that test play.
- **A new game skips the opening**, so what an opening does is missing: the look comes from the first actor (`hero_m_walk` > set `hero`),
  or from the checkpoint; running and the day/night tint are switched on. A moment kept with F9 has everything.
- **"This character"** in As if becomes a value for everyone on the map who asks for it.
- **As if** now starts from a chosen checkpoint (remembered per project). The visit to the open map counts as the first one, as in the game.
- *Differs from section 6:* F9 does not ask for a name in the game (no typing screen); the moment is named in Studio and until then
  shown by map and time. PSDK's trainer party editor is tied to the trainer pages, so the party has its own short form plus "Copy a
  trainer's party", which keeps everything the trainer page can say.
- Not built: undo for checkpoints; continuing a test play's own save later (F9 does that better).
- The Playtest tab of Story events is ignored in games started this way and goes with the rest in H4.4.

Tests: `custom/tests/world/world_checkpoints_test.rb` (52 checks), 24 new ones in `custom/tests/map/run.mjs`; three starts made with the mouse are
played by the game's code and the people on the map compared. **Untested until the playtest:** starting from Studio on Windows, the title
hook in a real PSDK window, F9's message, weather and tint after a start, starting on a map whose events run by themselves.

## 17. H4.2 as built (2026-12-27)
**Data.** An entry of `worldStates/*.json` may have `label` (name for people; the key is made from it once), `meter` (`bands` with keys
that are never used again, `nextBand`, `daily`, `show`) and the type `situation` (`when`, `then`, `repeat` once / every). Names the player
can see are texts of **one** dialog file, 760000 (`nextText` in `worldStateIds.json`); moving an entry to another folder changes nothing else.
`daysAway` in the same file is the "7 days" of section 3 (Memory > Problems > Details).
Conditions: `state` with `band_is` / `band_ge` / `band_le` and the band's key; `situation` with its uid. A crossing is the memory
`meter.band` : `12` or `12.lyra` : band key.

**Rules decided while building:**
- Below the first band is still the first band.
- *Each day's* When is asked while it still is the day that ends, so "unless they talked today" means that day. Of several days at once the
  first is that day, on the others nothing happened.
- "Changed at least once": a value that drifts stays in the save even when it is back at its start.
- A situation is looked at once per frame, only after a signal it depends on. On and off again within one frame is nothing.
- True from the first moment of a new game, of a checkpoint or of a save from before H4.2 is not "becoming true": no Then runs.
- A situation counts as many facts as its own When has, so giving a When a name never changes which line is said.
- "Player sees it while…" is asked each time, not once and for ever: *differs from section 3 ("once a When holds")*. A When about the
  past ("talked to Lyra") stays true by itself.
- Changes by a Then of a band or a situation are silent: nobody is talking. A visible meter can tell by itself: a small box, top left,
  no key needed, at most three at once; several changes before it shows are one message. A meter shown as a word only speaks when the
  word changes.
- In As if and checkpoints a situation is never set: what its When asks is.

**Studio.** World is a menu of its own: Maps, Characters, Conversations, Quests, Memory, Checkpoints; Events appears when the project has
any, else under More, with the Quest graph (until H4.4). Old addresses lead to the new pages. Pickers make new things on the spot:
type a name, `folder/name` for another folder. "Save as a situation" is under every When and offers to replace equal ones.
"Used by" is one index for quests and Memory (`questUsage.ts`); a click opens the line, stage or person. The 50 blocks that do nothing are
gone from the event graph in development mode too.

**Not built, or later:** the journal page for meters (H4.3; the settings are there); a warning for a daily change while the game's clock is
off (Studio cannot see that switch); undo on the Memory page; Conversations keeps its name until scenes can do more (H4.4).
Fixed on the way: naming a quest's older goals now also updates people on maps, shops and Memory.

Tests: `custom/tests/world/world_meters_test.rb` (66 checks), `custom/tests/render/world_entry.tsx` (rewritten), the Memory part of
`custom/tests/map/run.mjs`; the 400 random situations now include bands and situations inside situations.
**Untested until the playtest:** the message box in a real PSDK window (it uses the same window as barks), the new menu inside the
real app, the project settings file after a save on Windows.

### Playtest H4.2
1. World > Memory > Meters: type `test/Debt`, Enter. Highest 5000. Four bands: from 0 Clear, 1 Owing, 500 Pressed, 1500 Hunted. Each day: goes
   up by 2 %. Player sees it: always, as a number, short message on.
2. Give a character a line with the When "Debt is at least Pressed" (Yes / no, number, meter…), and one with "Debt is Clear".
   Give another line the Then "Add to a number or meter: Debt 600".
3. Map view, As if: pick Pressed beside Debt. Does Why? choose the right line? Play from here: does the character say it?
4. In the game, talk until the debt grows: is there a small box top left, is it readable, does it go away by itself?
5. Situations: on any When choose "Save as a situation…", name it, use it in a second character's line. Change the situation once: do both
   follow? Give it a Then (set a new yes / no) and see in the game that it runs once.
6. Memory > Debt: does "Read by" list the lines, and does a click open the right one?
7. Look through the new World menu: is anything you use hard to find now?
8. Your older projects' values: are they all under Things, with the same names?
9. Send console lines starting with `[World] warning`.

## 18. H4.3 as built (2026-12-27)
**Data.** An entry of `worldStates/*.json` of type `fact` (always once for the game) has `fact`: `title`, `heard`, `confirmed`, `refuted` (texts of dialog file
760000; none = the name, or the words it was first told with), `show` (`see` always / when / never, `when`, `message`), `knownBy`; its Then is `then`.
It owns a switch. `worldStateIds.json` has `journal` (texts with the names of the two pages).
Condition `fact`: `uid`, `ask` (known, heard, confirmed, false; about someone: from, told, knows) and `who` (nothing = "this person").
Effect `fact`: `uid`, `do` (hear, confirm, refute, tell, learn) and `who`. As if and checkpoints: `fact:12` = unknown / heard / confirmed / false,
`fact:12:from:lyra`, `fact:12:told:lyra`, `fact:12:knows:@guard`. Save version 5: `PFM::World#facts`.

**Rules decided while building:**
- Known is known, whatever became of it: a fact that turned out false is still something the player can tell.
- Seeing something with one's own eyes ("learns it is true") is also learning it: one Then is enough, and the fact's own Then runs.
- Who told the player is the first one who did. Whoever tells it, and whoever is told, knows it from then on.
- A fact is shown *by default* once it is known (a meter stays hidden by default): most facts are made to be read. "Never" and "while…" are one click.
- "Once a When holds" became "while a When holds", as for meters in H4.2.
- The words for "true" and "false" replace the first ones; they are not added below them.
- An old event (or a script) that turns the switch on teaches the fact, from nobody; turning it off makes the player forget it. What others know stays.
- Two facts that teach each other stop by themselves: each is learned once.
- "Option: tell a fact" is offered once the player knows it *and until this person was told* (the spec had only the first half).
- Learning and telling are also ordinary memories (`fact.learned`, `fact.told`), for questions such as "in the last 3 days".
- A meter kept for each character is on the page for everyone it names under "Of"; without names, for everyone whose value was ever changed. To know
  that, a meter the player sees now stays in the save even when it is back at its start.
- A bar without a lowest or highest number is shown as a number (Problems says so).
- A page with nothing on it does not exist; with neither, the journal is PSDK's own.

**The pages** are a scene of their own (`GamePlay::JournalPages` in the fork's `4_Systems_814_World_Facts.rb`), opened with Y from PSDK's journal while no quest is
open. Y goes to the next page and then back, B goes back, up / down / wheel pick, left / right turn a long text. Drawn with the message window; the only
picture is the journal's own title plate.

**Found while building:** PSDK's main menu has no button for the journal; it opens only through the event command or script `quest_ui`. Nothing was changed about
that: the owner decides whether the menu gets one.

**Not built, or later:** a "new" mark on unread facts; undo on the Memory page (as in H4.2); turning an existing yes / no into a fact.

Tests: `custom/tests/world/world_facts_test.rb` (70 checks: rules, saves, both pages in PSDK's real journal scene with small stand-ins for windows and texts, which are
checked to fit 320 x 240), facts in `world_checkpoints_test.rb`, `world_entry.tsx`, the facts part of `custom/tests/map/run.mjs` (what the mouse made is played by the game's
code), and the 400 random situations.
**Untested until the playtest:** how both pages look in a real PSDK window (size of the letters, the cursor, the bars, the title plate), the fade to them and back, the mouse on them.

### Playtest H4.3
0. If your game has no way to open the journal yet: give any character a line with the Then "Ruby script": `quest_ui`.
1. World > Memory > Facts: type `test/The rebel camp`, Enter. Write "When the player hears it" and "Once they know it is true, instead".
2. Doran: a line with the Then "A fact: hear, confirm, tell" > The rebel camp > the player hears it. Repeat: only once, ever.
3. Lyra: a line "What is it?", Then play: a scene written here, a Choice, and in it "＋ Option: tell a fact" > The rebel camp. Delete the option "Yes", keep "No".
   Another line of hers with the When "A fact: who knows it" > The rebel camp > the player told it to > this person.
4. Talk to Lyra first: only "No". Talk to Doran: is there a small box "New in your journal"? Talk to Lyra again: is the option there? Pick it. Is it gone the next
   time, and does she say her other line?
5. Open the journal, press Y: is the fact there, with its words, "Doran" and the day? Is everything readable and inside its box? Y again: is your Debt meter
   there (Player sees it: always)? Try it as a word, a number and a bar. Y again and B: back at the quests?
6. A sign or person with the Then "the player learns it is true": do the words change, and does it say "confirmed"?
7. Set the fact to "Player sees it: never": is it gone from the journal while Lyra still reacts to it?
8. As if on the map: "the player told this person". Play from here: does the game agree? A checkpoint: "Add anything" > a fact.
9. Memory > Problems > Details: give a page another name. Is it in the game?
10. Save, load: is all of it still there? Send console lines starting with `[World] warning`.

## 19. H4.4 as built (2026-12-27)
**Data.** Scenes keep the name `conversations` in files and code: nothing moves, old scenes open as they are. New blocks: `wait`, `sound` (play, stop, the map's music, a cry), `screen`
(dark, normal, colour, flash, shake), `bubble`, `picture`, `go_to`, `battle` (`win`, `lose`, `flee`: lists of blocks), `scene`. Effects `badge` and `pokedex`. A situation has `scene`.
A line has `priority` (`first`, `turns`, `last`) instead of `role`, and `wordings` (`text`, `emotion`) beside its first text. Save version 6: `wordings` (which one was last), `scenes`
(those waiting for a quiet moment). `journal.menu` in `worldStateIds.json` is the name of the menu button.

**Rules decided while building:**
- A dark or coloured screen stays through transfers, battles and the change of the hour, until "back to normal". What a scene leaves (tone, picture) is put away when the outermost
  scene ends, so a forgotten "back to normal" cannot leave the player in the dark.
- "Go to" while the screen is dark makes no transition of its own.
- Losing a battle that may not be lost ends the scene *and* everything that started it; PSDK then takes the player to where they wake up. Allowed: the blocks under "lost" run.
  Someone without a Pokémon that can fight has lost before it starts.
- A bubble or "this" after "Go to" is still the person the scene began with. A background type means the nearest one.
- A scene inside itself stops after 20.
- A situation's scene waits until no message, event, transfer or battle is running and the player stands still. Waiting scenes are saved.
- Skipping: every block is marked as say / show / change / flow in `BLOCK_ROLES`. Skipping itself comes with H5.
- Script view: the new blocks are commands in brackets (`[wait 1]`, `[screen dark, 0.5 s]`, `[battle vex, may lose]` with `won`, `lost`, `away`), so that no sentence is taken for one.
- An old News line without a When keeps coming before what was already heard; the Problems of its character say how to put it before everything again.
- Wordings are per line, "heard" too: any wording counts as the line.

**Different from the spec:**
- World › Events has no setting: it is in the menu when the project has events of that kind, and not otherwise.
- The graph's "message" and "choice" are not offered for new blocks; the ones that exist work and open as before.
- Story events: script and data are moved to `backup_story_events/` in the project when Studio opens it. Nothing is deleted.
- Quests: "One quest / All quests" at the top of World › Quests is the old graph page.
- Added on the owner's word (2026-12-27): the Journal button in the game's menu, below the player's card, once a quest was started or a page has something on it. Its icon is
  `graphics/interface/menu_journal` (two pictures side by side: normal, picked) or, without that file, a small drawn notebook. Its name: World › Memory › Problems › Details.
- Clearer words for facts: "the player knows it (heard, true or false)" and "the player heard it, but isn't sure yet".

Tests: `custom/tests/world/world_scenes_test.rb` (PSDK's real trainer battle start, screen, pictures and menu, with a stand-in for the battle itself), the scenes part of
`custom/tests/map/run.mjs` (a scene made with the mouse is played by the game's code), wordings and priorities in `lines_entry.tsx`, and 400 random situations in which Why? and the
game must choose the same line. A scene waiting for nothing costs under 0.2 µs a frame.
**Untested until the playtest:** everything in a real PSDK window: whether a dark screen stays dark through a transfer and a battle without a flash, real battles inside a scene and
coming back from them, waking up after a loss that is not allowed, bubbles, pictures and music, the look and place of the menu button, and moving Story events' files on Windows.

### Playtest H4.4
1. Open the project in Studio. Is there a folder `backup_story_events` in it, and are Story events and Quest graph gone from Database? World has Maps, Characters, Scenes, Quests,
   Memory, Checkpoints.
2. World > Scenes: `test/doran_arrest`. "+" after the last block: Line (Doran), Sound, Screen "goes dark", Go to (pick a place on another map), Wait 1, Screen "is back to normal",
   Bubble over the player, Line.
3. A line of anyone, Then play > this scene. Play it: does the screen stay black during the change of map, without a flash of the map?
4. Remove "is back to normal". Is the screen normal again by itself at the end?
5. A second scene with a Battle against a trainer, "losing is allowed" on, a line under "won" and one under "lost". Win once, lose once: is the right line said? Then switch
   "losing is allowed" off and lose: do you wake up at the Pokémon Center, with nothing of the scene going on?
6. The same with a wild Pokémon: run away once.
7. Picture: a file of `graphics/pictures`. Is it above the map and below the message? Then "away".
8. A line card: "＋ Another wording" twice, each with another emotion. Talk several times: are they said in order?
9. Give one line "Always first" with a When, one "Only if nothing else fits". Does Why? on the page agree with the game?
10. World > Memory > Situations: one with "Money >= …" and Play > a scene. Reach that money in a shop: does the scene come after the shop has closed?
11. The game's menu: is Journal below your trainer card? Does it open the journal? In a new game without a quest it must not be there.
12. A line with the Then "Give a badge" 1, and "Give the Pokédex": trainer card and menu.
13. Your older characters: open Problems of each; do their lines still come in the order you expect?
14. World > Quests > All quests. Save, load. Send console lines starting with `[World] warning`.

## Not in H4
Later, Notices, Stashes, Pokémon in events, level caps, job boards (toolkit); walking, camera and scenes that start in an area (H5);
"Why?" and changing values in the running game (H6); factions as groups, news that spreads (world kit, H7).
