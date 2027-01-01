# P1 — Pokémon memory: every Pokémon has a life of its own

Status: **spec answered by the owner 2026-12-31 (section 13). P1.1 built and playtested OK the same day (section 14). P1.2 built and playtested OK the same day (section 15). P1.3 built and tested the same day, waiting for his playtest (section 16: how it was built, what differs, playtest steps). With it P1 is complete; next: P2, the first small camp.**
Three parts, each with a playtest: P1.1 the record and the life story page; P1.2 asking about a Pokémon; P1.3 choosing and changing a Pokémon in a scene.
First step of "New order agreed 2026-12-31" (`claude/habitat-plan.md`). P2 camp, P3 temperaments and P4 trauma stand on it. Follows H4 (Memory, facts, scenes) and H3.2 (the clock).

## Goal
Two Magikarp are not the same Magikarp. The game knows what each one lived through, the player can read it, and every line, quest and scene can ask about it and add to it.

**Rules for this milestone:**
1. **The memory is kept on the Pokémon itself.** It goes wherever the Pokémon goes: box, daycare, evolution, a save.
2. **The game notes facts, never opinions.** "Was pulled back while badly hurt: 6 times", not "is timid". Which temperament that feeds is decided in P3, after the talk with the owner.
3. **The player reads moments, never numbers.** What the author wants hidden stays hidden.
4. **No second system.** What an author notes on a Pokémon is an entry of World › Memory, like everything else.

**Verdia** (a suggestion for the playtests, not story): after Doran's arrest his Growlithe goes with the player. It lives through the camp and the raid. When Doran leaves, it leaves with him. If it ever comes back, its page still tells all of it.
**Another game, a Pokémon shelter:** each one arrives with a past the author wrote. A visitor asks for a companion, the player chooses which one goes home with her, and she says something about its past. No battles.

## Facts that shape this milestone
Read in the fork (`ef8eea0`) and Studio (`b679c79`) on 2026-12-31. **Nothing was run in the game.** "Measured" = plain Ruby on Claude's machine with a made-up record.

What exists:
- PSDK keeps on each Pokémon: where, when and at what level it was caught, the ball, its first trainer, how an egg was obtained, friendship (0 to 255). Nothing about its life after that.
- **The date it keeps is the computer's date** (`Time.now`), and the first page of the summary prints it. That goes against the owner's rule that the game never depends on real time.
- When a battle ends, each battler still has its list of hits: who hit it, with which move, and whether it fell. So almost everything about a battle can be read once, at the end, without touching the battle itself.
- Studio can ask one thing about Pokémon ("this species is in the party") and do two ("give a Pokémon", "heal the party").
- PSDK has a screen for picking one Pokémon of the party. It cannot refuse one that doesn't fit.

Traps found in the source:
- **The evolution screen works on a shallow copy, which would share the record** (tried in plain Ruby: a change to the copy shows in the original). Only the real one may write "evolved".
- **A Pokémon caught a moment ago already counts as "from the party"** when the battle ends (`from_party?` asks `$actors`). Without care, it would remember having fought on the player's side. `from_player_party?` is the right question.
- In a battle the game works with stand-ins and copies only listed values back. The record is written to the original, never to the stand-in.
- The AI copies both parties when it thinks ahead (`SceneMock`). So the record has to be small, and nothing may be noted while it does.

**Measured:** a record with 24 moments is about 1 KB, with 40 about 1.5 KB. 600 Pokémon with 24 moments each: 0.5 MB more in the save, 11 ms to write. Copying a party of six: 0.25 ms. Most Pokémon in boxes will have two or three moments.

## 1. The first question: what can't quests, scenes and Memory do yet?
| Wish | Today | Missing |
|---|---|---|
| "The player caught a Magikarp" | works | — |
| "*This* Magikarp was half dead when you caught it" | — | **a record on each Pokémon** |
| The player reads its history | the place and a real date | **a life story page** |
| "It was there when the camp burned" | a flag for the whole game | **a Then: "it will remember this"** |
| A value for each Pokémon ("wary of people") | values for each character, map, quest, event | **the same for each Pokémon** |
| Somebody talks about a Pokémon's past | — | **questions about one Pokémon** |
| "Which of yours should carry it?" | — | **a step "Choose a Pokémon"** |
| It gets hurt, learns, leaves, comes back | — | **a Then "Change a Pokémon"** |
| A Pokémon of the story is known again later | — | **a name for one individual** |

Only the last column is built.

## 2. What the game notes by itself (P1.1)
The record begins when a Pokémon joins the player. Wild and trainers' Pokémon have none, so they cost nothing.

**How you met.** Caught, hatched, given, traded or joined · where · day and time of day of the game · level · from whom, if somebody gave it during a talk · for a caught one also its state: *unhurt*, *hurt* (under half), *barely standing* (under 15 %).

**How it was used.** Plain counts, for questions and for P3 and P4. The player never sees them:

| Count | Counts when |
|---|---|
| battles | it was sent out at least once |
| turns fought | each turn on the field |
| beat an opponent · a stronger one | the last hit was its own |
| fell · to a stronger one | it was knocked out |
| was pulled back badly hurt | the player switched it out under a third of its health |
| stood to the end badly hurt | the battle was won and it was on the field under a third |
| days with you · days in the party | at each midnight of the game |

- **"Stronger" has one definition in one place:** the sum of its six stats at its present level is at least 15 % higher (a first guess, one number to change). Not the level: a Dragonite at 25 is stronger than a Magikarp at 30. The confidence cue of P3 will use the same rule.
- For the last five times it fell, also to whom. P4 needs "again and again, to something it already feared".
- A new count can be added later; it begins at zero then.

**Moments.** Only what one would tell somebody about it:

| Moment | When | How often |
|---|---|---|
| You met | it joins | once |
| Its first victory | the first opponent it beats | once |
| Somebody who matters | in a battle against a **named character** it beat one of their Pokémon, or fell | one line for each person, eight people at most |
| Beat a much stronger one | 30 % stronger, by its own last hit | the three greatest |
| Fell for the first time | | once |
| The last one standing | everybody else had fallen: it won alone, or fell last (then it is added to "Fell to …") | the first and the latest |
| Evolved | | each time |
| Back after a long time | taken from a box after 20 days or more | the latest |

- **Named characters matter, background trainers don't.** Nothing has to be set. A trainer job and a scene's Battle step get a box "they will remember this battle" to change it.
- **One line for each person, however often they fight.** It is brought up to date: "Fell to Vex" becomes "Beat Vex". With more than eight people, the first and the latest seven stay.
- **Ordinary battles make no line,** apart from the firsts, the last one standing and the three greatest above. A hundred wild Pokémon are a hundred in the counts and nothing more on the page.
- **At most 24 moments are kept,** so that questions can ask about them; **the page lists them all** (section 4). Above 24 the oldest of the least important kinds goes. Meeting, evolving and what the author wrote always stay. Studio says so when one Pokémon could get more than 5 of the author's that are shown, because they leave less room for its own.
- Each kind can be switched off, and its sentence rewritten, in Studio (section 5).

## 3. What the author adds (P1.1)
**A Then: "It will remember this".** For the chosen Pokémon, a named one, or everybody in the party:
```
 [ everybody in the party ▾ ]  will remember  [ The night the camp burned ▾ ]      ＋ new
```
- The moment is an entry in World › Memory › **Moments** with one sentence for the page: *"Was there the night the camp burned."* It is made on the spot, like a fact, and so has Used by, Problems and renaming from the start.
- **The player sees it:** yes (default) · no. A hidden one can still be asked about.
- Facts are what the *player* knows. Moments are what a *Pokémon* lived through. That is the whole difference, and the Memory page says so.

**Give a Pokémon** (exists) gets four optional fields: its nickname · its name in the story (section 7) · the first sentence of its story · hidden moments from before. So Growlithe arrives with *"Doran found it as a starving pup."*

## 4. The life story page (P1.1)
**One new page in the summary, one short line for each moment, and it can be scrolled** (owner, 2026-12-31). The summary's other pages are not changed. Also reachable from the box:
```
 ┌──────────────────────────────────────────────┐
 │  Splash                          Magikarp ♂  │
 │                                              │
 │  Day 3   Caught at Oars-Rest, barely alive   │
 │  Day 5   First win, against a Wingull        │
 │  Day 12  Beat a much stronger Machop         │
 │  Day 19  Fell to Vex, the last one standing  │
 │  Day 24  Evolved into Gyarados               │
 │  Day 31  Beat Vex                            │
 │  Day 40  Was there the night the camp burned │
 └──────────────────────────────────────────────┘
```
- **All moments that are kept** (24 at most), in order of time, how you met on top.
- **The list fits itself:** how many lines are shown, and how wide they are, is worked out from the size of the frame the page stands in, never a fixed number. When the menus get a larger picture later, more is shown and one scrolls less or not at all. Nothing here may count on 320 × 240 or on 480 × 270.
- When not everything fits: A enters the list, up and down scroll, B leaves it; small arrows show that there is more. When everything fits, none of that is there.
- **A sentence has to fit its line** (about 35 letters beside the day; measured with the game's font when it is built). Studio shows the line as it will look and warns when it is too long. The game's own sentences are written to fit. Where something happened is only told for the meeting.
- One line for a person tells the latest: "Fell to Vex", later "Beat Vex". What happened before stays in the record, for questions.
- It is the last page. The pages go round, so **one press to the left of the first page opens it**. Placing it second would mean rewriting PSDK's page numbers in many places; the screen editor can do that later. Outside the list, up and down change the Pokémon, as on the first page.
- **The first page no longer prints the computer's date** but "Day 3, evening". This also holds for Pokémon caught before this milestone: they have no game day, so only place and level are shown.
- Sentences are put together when the page opens, from what is noted. Rename Vex, and old moments say the new name.
- Not shown for eggs, and not during a battle.
- The game's own sentences come in English and French, as with resting.
- The size of the picture is a setting of the project (`PICTURE_SIZE.md`). PSDK's menus stand in a frame of 320 × 240 for now.

## 5. In Studio (P1.1)
World › Memory gets a folder **Pokémon** with three parts:
- **Moments:** what authors made (section 3).
- **What the game notes:** the table of section 2; each kind on or off, with its sentence (`{it}`, `{place}`, `{who}`), and "a long time" in days.
- **For each Pokémon:** entries kept for each Pokémon (P1.2).

## 6. Asking about a Pokémon (P1.2)
**One question, "A Pokémon…",** in every When. The question "this species is in the party" becomes its simplest form; existing ones load unchanged.
```
 [ one in the party ▾ ]   is    [ Magikarp or its evolutions ]
                          and   [ how you met ▾ ] [ caught ] [ barely standing ]
                          and   [ lived through ▾ ] [ Its first victory ]
                          ＋
```
**Who:** the chosen one · one in the party · the first in the party · everybody in the party · a named one.
**What:** species or family, type, level, knows a move, holds an item, health (unhurt, hurt, badly hurt, fallen), friendship · how you met (way, place, from whom, state) · lived through (a moment, of the game or an author's) · how it was used (a count of section 2) · days with you · an entry kept for each Pokémon · for a named one: where it is (section 7).

- **All rows are about the same Pokémon.** Two questions may be about two different ones.
- **The one that was found is "the chosen one"** for the rest: its line, what follows, its scene. So Hemlock can say: *"That {chosen} of yours. I heard you carried it home half dead."* With several, the first in the party.
- In texts: `{chosen}`, `{chosen:species}`, `{named:growlithe}`.

**Kept for each Pokémon.** Entries of Memory (on/off, number with bands, choice, text) can be kept "for each: Pokémon", as for each character today. They are stored on the Pokémon.
- "The player sees it" shows a band's word on the life story page ("Wary of people"). Hidden by default.
- **No change per day in P1.** A number that moves in 600 boxed Pokémon every midnight needs its own rule, and care at camp (P2) decides which. Studio does not offer the field.
- Temperament and trauma can be entries of this kind, instead of a system of their own. P3 decides.

**When rules look again:** after a battle, a moment, a change by a Then, and when the party or a box is closed. Situations and people whose "when" asks about Pokémon follow then; nothing is checked every frame. A situation cannot ask about "the chosen one", because it belongs to no scene; Studio does not offer it there.

**"As if", Why? and checkpoints:** each question is one line to switch ("one in the party that was barely standing: yes"). A checkpoint's party members get "Its story": how you met, moments, counts, entries.

## 7. Choosing, changing, naming (P1.3)
**The step "Choose a Pokémon":**
```
 The player chooses a Pokémon   which  [ any that knows Strength ＋ ]
   the others say  [ It isn't strong enough. ]      [x] the player may change their mind
   ├ has chosen          …
   ├ changed their mind  …
   └ nobody fits         …
```
- PSDK's own party screen. Those that don't fit are darker and answer with the author's words. Eggs never fit, fallen ones only when ticked.
- If a later step sends the chosen one away, "not the last one that can fight" is ticked by itself.
- Skipping stops here, as at a question or a battle.
- It stays the chosen one until the outermost scene ends. A scene cannot be saved halfway, so nothing of this is in the save.

**The Then "Change a Pokémon",** for the chosen one, a named one or everybody in the party:

| Change | Note |
|---|---|
| heals · is hurt by … % | never below 1 HP, unless "it may fall" is ticked |
| gains friendship · experience | levels are told in a box; it evolves on the next usual occasion |
| learns a move · forgets one | with four moves PSDK's own screen asks which; outside a scene the move goes to those it can be reminded of |
| gets an item · gives it to the player | what it held goes to the bag |
| gets a value of its own | entries kept for each Pokémon |
| gets a nickname | the player types it, or the author sets it |
| **goes away** · **comes back** | named ones only; it is gone from the party but not lost |
| **leaves for good** | asks for nothing: the scene should have asked |

- For everybody in the party only: heals, is hurt, friendship, a value, remembers.
- The game never lets the last one that can fight leave. It stays, the console says so, and Studio warned before.
- If the party is full when it comes back, it goes to a box and the player is told.

**A name in the story.** "Call it [Growlithe]" (as a Then, or when it is given) lets every When and Then find this one individual for ever, whatever its nickname and even evolved.
- **The player can box a named one, but not release or trade it,** unless "the player may let it go" is ticked for that name.
- **Where it is:** with the player · in a box · at the daycare · away · gone. This is looked up, not noted, so it cannot be wrong.
- Because the game holds on to a named one, it can come back even from "gone", with its whole story.
- **"The chosen one for a whole quest" is a name.** A quest that lasts for days calls it "the carrier" and asks for it by that name. The name can be given to another one next time. (This replaces "for the rest of the quest" in `verdia-direction.md`, block 7.)
- A name can also be a role ("the starter"): lines and quests ask for it, whichever species the player took.

"Goes away" is as much of Stashes as this step needs. Stashes for parties, items and money stay where the order has them.

## 8. Problems Studio shows
A moment nobody gives, or nobody reads (information) · a line, step or change that asks for "the chosen one" where none can be chosen · a name nobody gives · "comes back" for a name that never goes away · a scene that may send away the last one that can fight · a question no Pokémon can meet (a move this species cannot learn is only a note) · a sentence without a text, or too long for its line · an entry kept for each Pokémon that is asked where there is no Pokémon.

## 9. In the code
**Game (fork), no PSDK core file changed:**
- `4_Systems_827_World_Pokemon.rb` — `World::Life` (the record; an ordinary class, not a Struct, so it can grow), `World::Lives` (joins, evolves, midnight, boxes; `stronger?`), `World::Moments` (which to keep, sentences), names, questions and changes. `PFM::Pokemon#life`, empty until it joins.
- `4_Systems_828_World_Life_Page.rb` — the page, the date on the first page, the picking screen that refuses.
- `5_Battle_96_World_Lives.rb` — reads the finished battle **before** `battle_end` runs, because evolution happens inside it and its moment has to come second. One small hook at switching (pulled back). Neither does anything in the AI's copy.
- Aliases: `PFM::GameState#add_pokemon` (whoever has no record yet has just joined; whoever has one is only back), `PFM::Pokemon#evolve` (only if it is really in the party), `#egg_finish`, `Battle::Scene#give_pokemon_procedure`, `GamePlay::Summary`, `UI::Summary_Memo#load_text_info`, `GamePlay::Party_Menu`, `GamePlay::PokemonStorage`.
- 805: scope `pokemon` (`Context#chosen`, `owner_for`), condition `pokemon` with `who` and `asks`, effects `pokemon` and `moment`, `inputs_of`, save version 9 (names). 807: text variables. 809: the one found goes with the line. 812: parties with a story. 815, 816: the step.
- `Studio2PSDK.rb`: moments, sentences and settings.
- A name is a reference to the Pokémon itself. Ruby keeps it the same object through save and load (measured in plain Ruby; the game writes everything in one piece).

**Studio:** entry type `moment` and scope `pokemon` (`worldState.ts`); `worldLogic.ts`; `PokemonQuestion.tsx`, `PokemonChange.tsx`; block `choose_pokemon` with every place HANDOFF.md lists for a new block (its paths, skipping, the stage, "Play from here"); `factId` and `leafOf` for the question; `CheckpointParty` with "Its story".
**Exists twice, so a test compares both sides:** the answer to a question about a Pokémon. Studio needs it for the party of a checkpoint ("As if", Why?). What the game notes, and how, exists only in the game.

**Older saves:** Pokémon caught before get a record when the save is loaded, with place and level but no day, and no moments. Nothing is made up.

## 10. Knock-on check
| System | Effect |
|---|---|
| Pokémon data, battles | One object more on each Pokémon the player owns. Battles are read at their end, not changed. Friendship keeps PSDK's rules until P3 |
| Quests, events | Pokémon jobs need no system: choose, name, goes away, comes back. Goals can ask about a Pokémon |
| NPCs, dialogue, relationships | Lines about a Pokémon's past; who gave it is part of its story |
| Factions, world state | A new "for each" in Memory. Moments can note what a faction did to it |
| NPC and trainer AI | Trainers' Pokémon have no record (owner). The AI's copy grows by at most 0.25 ms on Claude's machine |
| Maps, encounters | Wild ones have no record. P3 and the wild (lure, trap) can write "how you met: trapped" |
| Save, load | About 1 KB for a Pokémon that lived through a lot. Save version 9 |
| Menus, UI editors | One more page; the picking screen. Both are opened up again by the screen editor |
| PSDK | Three new files, aliases only. Online trades: the record goes along, a name does not |

## 11. Parts
- **P1.1 The record and its page.** Sections 2 to 5. *First, because a life only begins to be noted once this is in.*
- **P1.2 Asking.** Section 6.
- **P1.3 Choosing, changing, naming.** Section 7. Then P2, the first small camp, needs only content and a Pokémon by the fire.

Not in P1: temperaments, trauma, the new trust, the confidence cue, looks and scars, hidden levels, daily change for each Pokémon, choosing from a box, moments inside a battle.

## 12. Tests and targets
- **Real battles without a window,** with PSDK's own classes as far as the harness carries them: won, lost, fled, caught, double battle, a partner's Pokémon, evolution afterwards. The one just caught remembers no fight; a partner's Pokémon gets nothing; each moment comes once and in the right order. If PSDK's battle cannot run there, the end of a battle is rebuilt from its own classes, and the playtest has to cover the rest.
- **One Pokémon through everything:** caught, boxed, daycare, evolved, named, away, saved, loaded, back. Same record, same name.
- **The AI thinks 1,000 times:** nothing is noted.
- **Limits:** 10,000 battles, 60 named characters among them, leave at most 24 moments, eight people at most, under 1.5 KB; how you met is always one of them; the page fills frames of 320 × 240, 400 × 240 and 480 × 270 without a line cut off, and the last moment can be reached in each. A named one cannot be released or traded, also not in a group.
- **Speed, Claude's machine:** end of a battle under 1 ms; a line's question about six Pokémon under 0.05 ms; loading a save with 600 older Pokémon under 50 ms.
- **Studio and game agree:** 400 random questions about random parties, as with situations.
- Ruby 3.0, and everything of H1 to H5 again.
- **Only the owner's playtest can show:** the page's look, the picking screen, a real battle, PSDK's screen for learning a move inside a scene.

## 13. Answers of the owner (2026-12-31)
1. **The page also tells the bad moments.**
2. **It is told about the Pokémon, short:** "Fell to Vex. It was the last one standing."
3. **A Pokémon of the story (a named one) can be boxed, but not released or traded,** unless the author allows it for that one.
4. **Only named ones can come back** after they are gone. Every other released Pokémon is really gone.

He asked whether many battles would fill the page. Ordinary battles are only counted and never shown. Battles against named characters could have crowded it, so section 2 is stricter since then: one line for each person, only for a Pokémon that beat one of theirs or fell to them, at most eight people.

Decided by Claude, say so if it should be otherwise: the numbers are never shown; 24 moments, eight of them people; named characters matter and background trainers don't; the page is the last one, one press to the left of the first; friendship stays PSDK's until temperaments come; every percentage in section 2 is a first guess.

## 14. P1.1 as built (2026-12-31)
**Game (fork).** `4_Systems_827_World_Pokemon.rb`: `World::Life` (record), `World::Moment`, `World::Moments` (what is kept, sentences, lines of the page), `World::Lives` (joining, boxes, days, evolution, `ratio`, who is behind a trainer). `4_Systems_828_World_Life_Page.rb`: `UI::LifeRows` (rows, without a screen), `UI::LifePage`, the additions to `GamePlay::Summary`, the first page. `5_Battle_96_World_Lives.rb`: `World::Fight`.
805: entry type `moment`, effects `moment` and `give_pokemon` with `nickname` / `past`. 808: `Lives.new_days`. 811, 815: `remember` of a trainer job and of a scene's battle. `Studio2PSDK.rb`: `:pokemon_memory`. No core file changed; the save version stays 8 (names, P1.3, raise it).

**Studio.** `pokemonMoments.ts` (kinds, sentences), `MomentEditor.tsx` (`MomentEditor`, `GameMoments`), `MomentFields.tsx` (`MomentChange`, `GivePokemon`), entry type `moment` and `moments` of `worldStateIds.json` (`worldState.ts`), effect `moment` (`worldLogic.ts`), `data.moments`.

**What differs from sections 2 to 5:**
- **"Its past" is one field.** "First sentence of its story" and "hidden moments from before" were the same thing: moments of Memory it had before the player knew it. They stand on top of the page without a day; hidden ones are only for questions.
- **"Its name in the story" is not in "Give Pokémon" yet:** nothing reads it before P1.3.
- **"It will remember this" is for everybody in the party or the first in it.** "The chosen one" and "a named one" come with P1.2 and P1.3.
- **Boxes for "they will remember this battle":** a tick box on a trainer job (named characters yes, background people no). A scene's battle asks *with whom* instead, because whoever talks need not be the opponent: whoever has that trainer as a job (else whoever talks), the trainer's own name, nobody, or a character.
- **The first fall and the last one standing are not told twice.** While "Fell to Vex" is about the same battle they are left out (or added to it). When Vex's line moves on to "Beat Vex", "Fell for the first time, to Vex" gets a line of its own. For questions all of them are kept.
- **A sentence that is too long goes on in a second row** instead of being cut. Studio says so from about 37 letters on (counted, not measured with the game's font).
- **The page has the whole width:** the picture and name at the left of PSDK's pages go meanwhile; the name stands in the frame. A thin bar at the right shows that there is more, instead of arrows. The mouse wheel scrolls.
- PSDK's mouse buttons "left" and "right" showed the contest and ribbon pages even when they are switched off; they are passed over now.
- Hidden moments do not count among the 24. "Meeting, evolving, the author's" always stay, so only a Pokémon with very many of those can have more.
- A text of its own of a special gift (`memo_text`) still stands on the first page as PSDK writes it.

**Found with real battles, before the owner saw it:** PSDK's `trainer_id` is shortened for the screen, so comparing it called every gift "by trade"; `from_player?` is right. `reset_states` sets the number of turns to zero when one is switched, so turns are counted while the battle runs.

**Tests.** `custom/tests/world/whole_game.rb` is new: **all of PSDK's scripts run without a window** (LiteRGSS.rb as a stand-in for the drawing library, a small world made with `creature`, `move`, `put`), so real battles, the AI's copies and real screens can be tested. `world_lives_test.rb` uses it: battles won, lost, fled, caught, two against two with a friend, evolution, eggs, gifts, trades, boxes, 10,000 battles, 600 older Pokémon, PSDK's own summary with keys and mouse, three sizes of the frame, and what Studio saved. `render/moments.tsx`: Studio's side.
Measured on Claude's machine: a full record is under 2 KB (the text above guessed 1.5), reading a battle under 1 ms, 600 older ones when a save is loaded under 50 ms.
**Not tested, only the game can show it:** how the page looks (colours, the game's font, the bar), PSDK's real evolution screen, a battle on the screen, the box.

### Playtest steps
Start the game in debug mode with the console open. Every new moment writes a line there: `[World] … will remember: …`.
1. **A save from before.** Load one, open a Pokémon's summary, press left once: "Life". It says "Met at …", without a day. The first page no longer shows today's date.
2. **A new one.** Catch one with little health left: the page says "Caught at …, barely alive" (under 15 %), "wounded" (under half) or nothing more.
3. **Battles.** Win with it: "First win, against …". Win a few more: no new line. Let it fall: "Fell for the first time, to …".
4. **Somebody with a name.** Beat a named character who has the job Trainer: "Beat …". Lose to them (a rematch): the same line says "Fell to …".
5. **Studio, World › Memory › Pokémon.** New moment "The night the camp burned", with a sentence. On a line of somebody: Then › "Pokémon: it will remember this". Talk to them, look at the page of two of your Pokémon.
6. **Give Pokémon** on a line, with ＋ nickname, past: its page begins with what you wrote, then "From …, at …".
7. **More than fits.** In Memory › Pokémon nothing has to be set: with more than eleven lines the button says "Read": A enters, up and down scroll, B leaves.
8. **Switch one off** and write a sentence of your own over another: both show in the next battle.
9. **The rest of the summary** as before: stats, moves (swap two), up and down through the party, from the box, in a battle (there is no Life page there).

## 15. P1.2 as built (2026-12-31)
**Game (fork).** `4_Systems_829_World_Asking.rb` (`World::Asking`): the rows of a question, the other way round for checkpoints (`make`, `make_true`), what F9 writes (`describe`). 805: `Context#chosen`, scope `pokemon`, `Interpreter#world_asks?`. 827: `Life#values`, `Moments.now`. Smaller parts: CUSTOM_CHANGES.md. No core file changed; the save version stays 8 (a record of before simply has no values).

**Studio.** `pokemonAsk.ts`, `pokemonQuestions.ts`, `partyAnswers.ts`, `PokemonQuestion.tsx`, `ValueQuestion.tsx`.

**One vocabulary.** What a When asks, what is said of a Pokémon in a checkpoint ("Its story") and what F9 writes down are the same rows. So "As if" can answer for the party, and the game can be started with a question that is switched on.

**The chosen one, exactly:**
- "One in the party" and "the first in the party" choose; "everybody" and NOT choose nobody. With several that fit it is the first in the party.
- Two questions in one When: the one of the first question. In "any of these" the one of the way that was true.
- The last When that was true and found somebody counts, until the talk is over: line → its Then → its scene → an "if" in it. An "if" that is false changes nothing. An answer to a choice chooses only when it is picked.
- A When saved as a situation still finds the same one. A situation's own Then and its scene are about the one its When finds; for the scene it is asked again when the scene begins.
- `{chosen}` without anybody stays as it is written, and the console says so.

**What differs from section 6:**
- **Rows can be turned round** ("does not know Strength"). Not in the spec; without it "one that holds nothing" could not be asked.
- **Changes of a value that is kept for each Pokémon came along** (set, add, switch: of the chosen one, everybody, the first). Otherwise such a value could be asked for but never changed before P1.3. The Then "Change a Pokémon" stays in P1.3.
- **"Badly hurt" is also "hurt"**, and "wounded when caught" also means barely alive.
- **Eggs are never meant.** Until now "has Magikarp in the party" was also true for its egg.
- **When rules look again:** also when the party is healed, and still once every minute of the game, for what nobody announces (an item used on the way, walking).
- **On the Life page** a value the player may see stands on top, beside "Now", once it was changed. A band says it with its name alone; with a title of the author's in front of it.
- A question that is switched *off* in "As if" while the checkpoint's own party has such a Pokémon cannot be started with: the console says that the party has to be changed.
- `{named:…}` and "a named one" come with P1.3.
- Not checked: whether a species can learn a move that is asked for (the spec calls it only a note).

**Tests.** `world_asking_test.rb` (real PSDK: every row, whom is chosen, talks, situations, values, checkpoints, F9, speed), `render/asking.tsx`, `map/asking.mjs`; 400 random questions about random parties are answered by Studio and by the game. They found one difference before the owner could: which moves are kept when two are learned at the same level.
Claude's machine: a question with three rows about six Pokémon with full records takes under 0.01 ms (target 0.05).
**Not tested, only the game can show it:** a real talk on the screen, how "Now …" looks on the page, PSDK's own menus closing.

### Playtest steps
Debug mode, console open. Any character on a map will do; "Hemlock" stands for them.
1. **A line about one of yours.** Characters › Hemlock › Lines › ＋ Talk: *"That {chosen} of yours has seen a lot."* (the button {chosen} is below the text). ＋ Condition › "A Pokémon…" › one in the party › species › one you have. Put it on "Always first". Talk to him: he says its nickname.
2. **Its past.** In the same question "＋ and it…" › how hurt when caught › barely alive. He only says it when that one was caught with very little health.
3. **What it lived through.** "＋ and it…" › what it lived through › its first win. Before the first win he is silent, after it he says it.
4. **A value of its own.** World › Memory › Pokémon: type "Wary" › ＋ meter, two bands from 0 "Trusts people" and from 50 "Wary of people", "The player sees it: always". On Hemlock's line, Then › Add to a number or meter › Wary, 60, of the chosen one. Talk, then open that Pokémon's Life page: "Now  Wary of people" on top; the others do not have it.
5. **Two of them.** Two Pokémon of the same species: he talks about the first in the party. Swap them in the party and talk again.
6. **In a scene.** Give the line a scene with a second line that says {chosen}, and "it will remember this" › the chosen one. Only that one has the moment on its page.
7. **A checkpoint.** World › Checkpoints: a new one, a Pokémon, "＋ its story" › how hurt when caught, how it was used… Choose it in the map view: "As if" already knows the answer to Hemlock's question. ▶ Play: the game does too.
8. **What was there before:** old lines that ask "has … in the party" work as before.

## 16. P1.3 as built (2026-12-31)
**Game (fork).** `4_Systems_830_World_Named.rb`: `World::Named` (names, where somebody is, leaving, coming back), `World::PokemonChanges` (the Then), `World::Choosing` (the step), additions to PSDK's party screen, box, trade box and NPC trades. 805: entry type `named`, effect `change_pokemon`, `name` of `give_pokemon`, `$world.named`, `$world.away`, **save version 9**. 829: `who: "named:12"`, row `where`. 815: block `choose_pokemon`. 807: `{named:…}`. 812, 816, 821: smaller parts (CUSTOM_CHANGES.md). No core file changed.

**Studio.** `WhichPokemon.tsx`, `PokemonChange.tsx`, `NamedEditor.tsx`, `ChoosePokemonForm` (`SceneBlocks.tsx`); models in `pokemonAsk.ts`, `worldLogic.ts`, `worldState.ts`, `conversation.ts`.

**A name is an entry of World › Memory › Pokémon** ("name of a Pokémon", ☆), made on the spot like everything else there, with Used by and Problems. Everywhere else it is written `named:<uid>`. The game keeps the Pokémon itself behind it, so nothing about it can go out of date.

**What differs from section 7:**
- **"The first in the party" can be changed too**, as it can remember since P1.1. Everybody at once: heals, is hurt, friendship.
- **Levels as well as experience** ("gains 2 levels"): easier to think in.
- **"Which" of the step are the rows of a question** (P1.2), so whatever can be asked can be required, also a value of its own or what it lived through.
- **The game has words of its own for eggs, fallen ones and the last one that can fight.** The author's words are only for one that does not fit. {chosen} in them is the one that does not fit.
- **"Not the last one that can fight" is ticked by itself** also when the chosen one is sent away by a name it gets in the same scene. The rule exists twice (`sendsChosenAway`, `Choosing.finish`).
- **The last one that can fight never falls of "is hurt"** either, also with "it may fall".
- **Nothing is shown where nobody talks** (a quest, a situation, a band): a fifth move is then one it can be reminded of, a nickname has to be written by the author, and nobody says that somebody came back into a box.
- **A When about a named one chooses nobody:** it has its name for that. In texts `{named:growlithe}` (its key); while nobody has the name, the name itself.
- **"Where it is" has a sixth answer, "nobody yet".** Nothing else is true of a name nobody has, not even turned round.
- **Goes away** puts the day down as a box does: after 20 days or more it comes back with "Back with you after … days".
- **Releasing and trading are refused** in the box (one or several), in PSDK's box for trades (online) and in NPC trades of scripts. A script of the author's own that takes Pokémon away is not stopped.
- **"Play from here" behind the step:** the first of the party that fits counts as chosen.
- **A moment kept with F9** also knows the named ones who are somewhere else.
- Still not: whether a species can learn the move it is given (it learns it anyway), how the player gets to a Pokémon in a box in the step (choosing from a box was left out of P1).

**Tests.** `world_named_test.rb` (real PSDK: names through box, battle box, daycare, evolution, save; every change; the step on PSDK's real party screen with keys; checkpoints; what Studio saved), `render/named.tsx` (with 200 questions both answer), `scenes/choose.mjs` (Chromium). `world_crowds_test.rb` repaired: 30 of 30 runs pass (its checks of the mix were stricter than the draw, and it pushed people whose tile a stroller could take; the game was right).
Found on the way: a long step inside an answer pushed the side of the scene page out of the window (`contain: inline-size` in `ScenePageStyle.ts`).
**Not tested, only the game can show it:** how the darker ones look on the party screen, PSDK's screens for a move and a nickname in the middle of a scene, the box's messages.

**Fix 1 (2027-01-01, Studio only), found by the owner's playtest:** in the list of types every name stood on the type before it ("Fire" saved Normal, "Water" saved Fire), since P1.2. The name of a type is at its `textId`, not at its id (`databaseNames` in `worldLogicData.ts`). The game was right. What was picked before keeps the type that was saved, so each type has to be picked again once.

### Playtest steps
Debug mode, console open. Best with a save that has three Pokémon or more, one of which knows a move the others do not know (here: Strength).
1. **Choosing.** World › Scenes, a new scene. A line, then `/choose` › Enter. At the side: "＋ and it…" › a move › Strength. "The others say": *{chosen} is not strong enough.* Below "Has chosen": *{chosen} it is.* Below "Changed their mind" and "Nobody fits" one line each. ▶ Play with a checkpoint or moment that has your party. Try one that does not know it (darker, says your sentence), then the right one, then B.
2. **Changing.** Below "Has chosen": `/something happens` › Enter. Heal, hurt by 40 %, gains 2 levels, learns a move (with four moves PSDK's screen asks), gets an item. Look at it in the party after each.
3. **A nickname** with the field left empty: the player types it.
4. **A name.** `/gets a name` › Enter › Pick from Memory… › type "The carrier" › ＋ name of a Pokémon. Add effect › Pokémon: something happens to it › goes away. Play: it is gone from the party, and the console says so.
5. **While it is away.** A line of somebody: When › A Pokémon… › the one called… › The carrier › is › away. He says it only now.
6. **Coming back.** On that line, Then › Pokémon: something happens to it › The carrier › comes back. It is in the party again with its whole life story. Once more with six in the party: it goes into a box, and you are told.
7. **The box.** Put it into a box yourself and try to release it: refused. Another one: as before. World › Memory › Pokémon › The carrier › "may release or trade it": now it works.
8. **The last one that can fight.** With one Pokémon in the party (or the others fallen) play the scene of step 4: it says it is the last one that can fight.
9. **Give Pokémon** with ＋ nickname, name, past › in the story: "Growlithe". `{named:growlithe}` in any line is its nickname, also when you rename it.
10. **Save, close the game, load:** the names and who is away are still there.
