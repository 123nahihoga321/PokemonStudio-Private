# Habitat H3 — Schedules: people with a day of their own

Status: **spec written and answered 2026-12-30 (section 12). H3.1 built and tested the same day, playtested OK by the owner the same day: section 13. H3.2a (the clock and resting) built, tested and playtested by the owner 2026-12-30: everything works, with fix 1: section 14. H3.2b (the day strip, the time above the map, everybody's day) built and tested the same day, playtested OK by the owner 2026-12-31: section 15. H3.3 (through doors and over borders, going after somebody, "… is at …") built and tested 2026-12-31, playtested OK by the owner the same day: section 16. H3.4 (crowds, and rounds in the F8 check) built and tested 2026-12-31, playtested OK by the owner the same day: section 17. H3 is done.**
Four parts, each with a playtest: H3.1 what people do where they are, and walking to the next place; H3.2 the clock and the day; H3.3 through doors and over borders; H3.4 crowds.
Follows H2 (`H2_MAP_VIEW.md`: places, spots, areas, jobs) and H5 (`H5_CUTSCENES.md`: the search for ways, borrowed people, poses, coming along).

## Goal
A town looks lived in without an event being made for it. People do something where they are, go somewhere else when it is time, and one can follow them.
**Rules for this milestone:**
1. **One list.** A schedule is the list of places a character already has. No schedule page, no second list, no "routine" to be named and assigned.
2. **Nobody is ever in the player's way for good, and nobody is ever stuck.** Someone underway gives way; someone who cannot get through is put there when nobody looks.
3. **Where someone is follows from the time and the story; it is not saved.** What Studio shows for 18:00 is what the game does at 18:00.

**Verdia** (a suggestion for the playtests, not story): Old Man Hemlock sits at his nets on the quay in the morning, goes slowly between the quay and a bench in the afternoon, and is at home from the evening on. Late at night Doran leaves the house by himself. The
player can go after him, through the door and down to the cove.
**Another game, a haunted school:** a caretaker with a lantern goes round the corridors at night, room by room; by day he sits in his lodge. No quest, no battle, no villain.

## Facts that shape this milestone
Read in the fork (`f05229c`) and Studio (`91bceb4`) on 2026-12-30. **Measured** = run with PSDK's own map classes in our test harness, on Claude's machine, not in the game window.

What exists:
- A named character has an ordered list of places and is at the first whose "when" holds (`World::Places.active_place`). Hour, time of day, weekday, weather, quests and Memory can all be asked. **So "Tomas is in the inn at night" works today.**
- He changes place only when neither the old nor the new tile can be seen (`settle`). While the player looks on he stays for ever.
- `World::Paths` finds ways and `World::Stage.step` takes them, also over stairs and bridges. `Paths.update` is only called while a scene has borrowed someone (`Stage.frame`), so schedules have to call it themselves.
- `Stage::Walk` is made for scenes: after half a second it walks *through* whoever stands there, the player too. Right for a scene, wrong for daily life.
- "Wander" is PSDK's `move_type_random`: a step in any direction, without any limit. A shopkeeper who wanders leaves the shop's corner sooner or later, and may end up in a doorway.
- "Walk a route" is text (`left 2, wait 30`). It starts from wherever they stand, so after one bump the whole route is shifted.

**Measured:** 40 people in a town of 64 × 64 tiles with 49 houses, each looking for a way to another tile:

| | all 40 together | one, usually | slowest | usual way |
|---|---|---|---|---|
| anywhere in town | 74 to 81 ms | 1.7 to 2.0 ms | 7 ms | 43 to 46 steps |
| within 10 tiles | 14 to 15 ms | 0.3 ms | 1 ms | 7 to 8 steps |

With 3 ms per drawn frame the whole town has its ways in about half a second here, and even at a quarter of the speed in about two. **So ways need not be stored**, as the plan had it; people set off a few seconds apart, which also looks right.

The clock (read, not tried):
- One game minute is 600 drawn frames, 10 seconds at 60 fps: **a game day takes 4 hours.** A way of 30 tiles takes 8 seconds, less than one game minute. Two things follow. Nobody needs to be "half way there" when the player enters a map. And **a player who spends ten minutes in a town
  sees one game hour, so he rarely sees anyone change place. What people do where they are matters more for a living town than their schedule.** That is why it is built first.
- **The colours of the day, and with them "morning / day / evening / night", work only when switch 10 (`TJN_Enabled`) is on.** Nothing in PSDK's scripts turns it on: a game's opening event has to. "Play from here" does turn it on, so everything looks right in a test and can be missing in a
  real new game. A When with an hour (18:00 to 22:00) works either way.
- A new game starts at 00:00 unless something sets the hour.
- The clock goes on during scenes and while people talk; not in menus and battles.
- Studio has no setting for any of this. "As if" has the hour and the time of day as two separate things, which can contradict each other.

## 1. The first question: what can't places, quests and scenes do yet?
| Wish | Today | Missing |
|---|---|---|
| Be somewhere else at night, on Sundays, after a quest | works | — |
| Say something else there | works (lines) | — |
| Do something there | stand, look around, wander without limit | **a round, a stroll inside an area, a pose** |
| Go there in front of the player | — | **walking to the next place** |
| Leave through a door, come out of one, be followed | — | **ways between maps** |
| See somebody's day at a glance | a list of conditions | **a day strip and a time slider** |
| "It is night now", "time stands still" | — | **two changes (Then) and a clock setting** |
| The player sleeps or waits until night | — | **a job "Rest or wait here"** (the change above, with a choice of times, a price and scenes) |
| "Tomas is at the pier at this hour" | — | **one question (When)** |
| Twelve people in the market | twelve placed people | **a crowd** |

Only the last column is built.

## 2. What they do here (H3.1)
"Moves" on the card of a person, and of each place of a character, becomes **What they do here**:

| Choice | Settings |
|---|---|
| **stands** | facing (as today) |
| **looks around** | as today |
| **strolls** | in an area of this map, or within so many tiles of their place (4) · slowly / walks. They never stop in front of a door or in a passage one tile wide |
| **goes round** | stops, in this order · then: from the start again, back the same way, or any stop next · slowly / walks / runs |
| **holds a pose** | the picker of H5.2: sits, mends nets, sleeps; still or moving |
| *older ways* | "walk a route" in words and "walk toward the player" stay, folded, and work as before |

**A round is drawn, not written:**
```
 What they do here  [goes round ▾]   [slowly ▾]   then [back the same way ▾]
   1  the nets       looks ↓   stays 20 to 40 s   [mends nets]   ✕
   2  x 14 y 9       looks →   stays 3 s                         ✕
   3  the bench      looks ↑   stays 30 s         [sits]         ✕
   ＋ click on the map to add a stop
```
- The stops are numbered on the map and joined by the way they will really walk (Studio's own search). Drag a stop to move it, drop it on a spot to tie it to the spot. A stop without a way is orange.
- When the player enters, they are at any one of the stops, so the same picture does not greet him each time.
- Someone who is with a job keeps it: a trainer who goes round sees what is in front of him at every step (H2.2's sight), a shopkeeper sells wherever he is met.

## 3. Walking to the next place (H3.1)
When another place holds and the player can see the person or the new tile, **they walk there** (owner's answer). Otherwise they are simply there, as today.
- They finish the sentence and the scene first, wait a moment (0 to 4 s, each a different one), then go. On arrival they turn as the place says and begin what they do there.
- It makes no difference whether the clock or the story changed the place: a quest stage that sends Lyra to the bridge makes her walk to the bridge.
- **Per place, "comes here":** walks (default) · only when nobody looks (as before H3).
- If neither they nor the new tile can be seen any more, they are there at once.
- **Another map:** until H3.3 they stay until nobody looks, as today.
- **After a scene** H5's rule stays: they remain where the scene left them until nobody looks. Only if the scene changed which place holds do they walk to the new one.

**Someone underway:**
| | |
|---|---|
| Another person stands there | wait half a second, look for a way round, then pass through them |
| The player stands there | wait, after two seconds look for a way round. Never through the player and never pushing |
| The player walks into them | they step aside where there is room; in a narrow passage the player walks through them (H2.2's "makes way") |
| The player talks to them | they stop, turn, talk, and go on |
| No way at all | they stay, and are put there when nobody looks. Studio showed it in orange beforehand |

**Who moves a person,** strictly in this order, one at a time: a scene · coming along with the player · a talk · being underway · what they do here.

## 4. The clock and the day (H3.2)
**The clock** is one small window, opened from the day strip (⚙):
```
 A day takes            [ 2 h ▾ ]   an hour of the game is 5 minutes      ( ) use the computer's clock
 A new game begins      [ 08:00 ]  [ Monday ▾ ]
 Morning [07] Day [11] Evening [19] Night [22]
 [x] the map is coloured by the time of day        [x] time stands still during scenes
```
- **2 hours is the default** (owner); anything from 24 minutes to 24 hours can be chosen. Without a clock file a game keeps PSDK's 4 hours; Studio writes the file when it opens a project that has none, and says so once.
- **Never tied to the real time of day** (owner): the computer's clock stays off unless an author ticks it. Nobody waits for a real night.
- **A shorter day makes everything that goes by days faster in play time:** the daily change of meters, "after n days", daily quests. In game days nothing changes. The window says so beside the length, and lists the meters with a daily change, each with what it comes to per hour of play ("debt: +10 a day, about 5 an hour").
- The game sets switch 10 and the first hour from this window. An opening event is no longer needed for it, and what works in "Play from here" works in a new game.
- "During scenes" is on by default: with short days a long scene would otherwise cost an evening.

**The story and the clock** (owner's answer: it runs by itself, the story can set or stop it). Two changes, in every Then and as scene steps:
- **It is … now:** an hour, a time of day, or "the next morning". Always forward: past midnight the day counts, so meters, "after n days" and daily quests go on as if the time had passed. With a screen that is dark nobody sees people change.
- **Time stands still / goes on.** The evening of the arrest lasts until the scene is over, however long the player walks about.

**Rest or wait here** (owner's wish: the player has a say over the time). A job like shop and healer, on a thing (bed, bench, campfire) or a person (innkeeper, waiter):
```
 Rest or wait here   until  [x] morning  [ ] day  [ ] evening  [ ] night       only later the same day [ ]
   costs [ 50 money ▾ ]   heals [ fully ▾ ]   only when [ + ]   otherwise says [You can't sleep now, the guards are looking for you.]
   before the time moves [ + a scene ]    afterwards [ + a scene ]
```
- **Bed:** until the next morning, heals. **Café, bench:** only later the same day; what is already over is not offered. Two presets, everything can be changed.
- **The price** is money or an item, and may be nothing. In Verdia every bed costs money except at home (owner), so that skipping days to collect daily gifts has a price and nobody without money is stuck.
- It asks, takes the price, plays the scene before, goes dark, moves the time by the change above, heals, plays the scene afterwards. So a knock at the door at night, or Doran's empty bed in the morning, needs nothing new.
- While the time stands still, resting is refused with its own words (default: "I can't rest now.").
- **Prepared for camp** (agreed with the owner 2026-12-30, built later): a campfire at a fixed place is this job with food as its price, little healing and a scene before the time moves. Camp itself, choosing a Pokémon and memory for each Pokémon are not part of H3.
- What a jump in time has to bring along: the day count and its signals, one refresh of wild groups (Studio's "Night" is PSDK's switch 12), berries by the minutes skipped, colours of the day, everybody at their place.

**The hour in the game's menu.** Shown with the part of the day; can be switched off in the clock window.

**The day strip** is on the character's page and on the card in the map view:
```
 Hemlock   0 ─────── 7 ▓▓ the nets ▓▓ 12 ░░ quay and bench ░░ 19 ▒▒▒▒▒ home ▒▒▒▒▒ 24      as if: a new game
```
- It is worked out from the list of places by asking it for every quarter of an hour, with everything else as in "As if". So it also shows what a quest changes: choose the checkpoint and the strip is another one.
- **Drag an edge** and the hours in that place's "when" change; **click a gap or a block** to put someone somewhere else from … to …. A place whose hours cannot be moved this way (time of day, a situation) opens its "when" instead.
- Putting a character on a second tile of the map offers **"Also here, from [18:00] to [22:00]"** beside "Move him here" and "Also here, when…".
- **The map view gets a time slider** (the same fact as in "As if"): drag it and people change places on the map. Hour and time of day become one.
- **Everybody's day:** all characters of this map, or of the game, one strip under the other. Two on one tile at the same time and hours in which someone is nowhere are marked.

## 5. Through doors and over borders (H3.3)
- **Leaving.** The next place is on another map: they walk to the door that leads there, it opens, they are gone. Which door: the shortest chain of map view doors and joined borders between the two maps. **Coming:** they step out of the door they would arrive by, if the player is there.
- **Over a joined border** they walk on, as long as they can be seen.
- **No known way** (RPG Maker doors are not known to the map view; whether they can be read is checked when this is built): they walk out of the picture. A place can also say **"goes and comes by"** a spot.
- "Here when" of background people, and "leaves" of someone who blocked the path, do the same.
- **Following.** Whoever goes through the same door right behind them finds them inside, still walking: the game notes when each left and works out how far they are by now. After a save and load they are simply there.
- A locked door opens for them, not for the player.
- **New question: "… is at …"** (somebody; a map, spot or area; or "on the way", "nowhere"). Mira: "Tomas? He's at the pier at this hour." It reads the list, so it is right on every map. Two people whose places ask about each other are refused, with a problem in Studio.

## 6. Crowds (H3.4, asked for by the owner)
An area gets **＋ A crowd**:
```
 market   crowd   mostly [sailor ●●●] [shopper ●●] [kid ●]     they [stroll ▾]
   12  when  day
    4  when  evening
    0  otherwise
```
- Who is there is drawn anew at each visit; they say what their type says and count as the type in Memory. For anyone who should be somebody, a person is placed as before.
- The number is a list like places: the first whose "when" holds. It changes out of sight, or by coming and going through doors.
- They choose free tiles, not in front of doors or people, and give way to the player. A scene can use "the nearest sailor"; it cannot name one.
- Studio warns above 30 in one screen or 100 on a map (SPEED_CHECK.md, owner's PC, real map: 200 walkers held 60 fps; 25 people on screen took 4.6 ms of game work, spread over the map 2.0 ms).

## 7. Problems Studio shows
A place that never holds at any hour · hours in which someone is nowhere (information) · no way from one place to the next, or to a stop · an area to stroll in with no free tile · two people on one tile at the same time · no door or border to the next map · a "when" with a time of day while the
colours of the day are off · people whose places ask about each other · a crowd larger than its area or than the PC takes.

## 8. In the code
**Data** (all optional; files that exist load and are saved unchanged). Place of a character and placement: `activity` (`null` = `movement` as today): `{ kind: 'stroll', area | within, pace }`, `{ kind: 'round', stops: [{ key, x, y, spot, direction, stay: [from, to], pose }], order, pace }`, `{ kind: 'pose', pose }`;
place: `comes` (`walk` | `unseen`), later `by` (a spot). Area: `crowd`. Clock: a settings file of its own, compiled like shops. Job `rest` (`until`, `sameDay`, `price`, `heals`, `before`, `after`, `refused`). Effects `time` and `clock`; condition `whereabouts`.

**Game (fork), no PSDK core file changed:**
- `4_Systems_823_World_Routines.rb` — `World::Routines`: one routine per placed person at most (stroll, round, pose, underway); its walker uses `Paths.ask` and `Stage.step` with the rules of section 3. Runs in the frame of the map's logic behind `Stage.frame` and lets go of anybody who has
  `world_actor`, `companion`, a lock or a forced route. A page change must not stop it (H5's finding: PSDK's own routes are lost then).
- `World::Places.settle` asks "walk or be there?" instead of only "seen?". `standing.now` changes when they set off, not when they arrive, or a second change on the way would be lost.
- H3.2 `824` (clock: `one_minute`, the hours of the day, first hour, stop and set through `World::Clock`), H3.3 `825` (network of doors and borders, who left when), H3.4 `826` (crowds).
- Saves: nothing new. A stopped clock is PSDK's switch 8. Positions saved with the game stay as they are; a round goes on from the next stop.

**Studio:** `Moves` in `cardParts.tsx` becomes `WhatTheyDo.tsx`; stops on `MapCanvas` through a `MapDraft`; `src/utils/map/dayStrip.ts` (pure: places + situation → blocks; an edge dragged → a changed "when"); `ClockWindow.tsx`; `time` and `period` one fact in `situation.ts`. The stage (H5.3b) shows people at
the stop they start from.

## 9. Knock-on check
| System | Effect |
|---|---|
| Pokémon data, battles | none in the data. After a battle people go on where they were; hour-based evolutions and encounters follow the clock window |
| Quests, events | A day is 2 hours of play instead of 4, and resting skips days: daily changes and deadlines come sooner. Then: set and stop the time; When: "… is at …". Setting the time counts days as if they had passed |
| NPCs, dialogue, relationships | lines unchanged; talking stops a walk; barks also underway |
| Factions, world state | places already ask meters and situations; patrols of a faction are rounds with a "when" |
| NPC and trainer AI | trainers see along their round. Noticing somebody who is not a trainer's rival is "Notices", the milestone after this |
| Maps, encounters | the network of doors; people near a joined border walk over it |
| Save / load | nothing new is saved; loading puts everyone where they should be |
| Menus, UI editors | the hour in the game's menu |
| PSDK | up to four new fork files, hooks by `alias_method`; the clock keeps PSDK's switches and variables, so its own features (berries, tints) go on working |

## 10. Parts
- **H3.1 What they do, and walking there.** Sections 2 and 3. *First, because it is seen every minute and carries the risk: people who walk by themselves among the player.*
- **H3.2 The clock and the day.** Section 4, in two playtests: **H3.2a** the clock, the two changes, resting, the hour in the menu; **H3.2b** the day strip, the time slider, everybody's day.
- **H3.3 Through doors.** Section 5. Split if it grows: leaving and coming first, following and "… is at …" second.
- **H3.4 Crowds.** Section 6.

Later, not in H3: Notices (guards who react to the player), people who follow each other as a group, activities with sounds or props, shops that close by themselves (a door's "when" does it), visible wild Pokémon (the owner does not want them).

## 11. Tests and targets
- **Never stuck, never in the way:** 200 random grounds with 30 people on rounds and a player who walks at random for 10 minutes of play: the player gets everywhere he could without them; nobody stands in a wall or on the player; everyone reaches a stop again.
- **A corridor one tile wide,** player and person from both ends: both get through.
- **A change on the way:** story, scene, talk, battle, save and load in the middle of a walk: each ends at the right place, doing the right thing.
- **Studio and game agree:** the day strip of 100 made-up characters, every quarter of an hour, against `active_place`; the way of a round against the game's.
- **Speed:** 40 people on rounds add less than 1 ms of game work a frame on Claude's machine; when all change place in the same minute no frame spends more than the 3 ms of the search. Then the owner's PC decides (F8).
- All tests with Ruby 3.0 (HANDOFF.md), and everything of H2 and H5 again.

## 12. Answers of the owner (2026-12-30)
1. **Time** runs by itself; the story can set it or stop it.
2. **In view,** people walk to their next place in front of the player. Each place can still say "only when nobody looks". (This changes H2's "people change out of sight" for places of one map, and with H3.3 for all.)
3. **Crowds** are wanted, as the last part of H3.
4. **Resting:** the player can change the time by resting in a bed or waiting in a café. Beds cost money everywhere except at home. Not from the menu.
5. **A day takes 2 hours.**
6. **Camp** is prepared for, not built: campfires at fixed places. Order: H3.2 (rest can play scenes) → after H3, choosing and changing a Pokémon in a scene together with memory for each Pokémon → a first small camp → temperament, then trauma, with the battle mechanics.

Decided by Claude, say so if it should be otherwise: what people do is built before the clock; time stands still during scenes; people who are left somewhere by a scene stay there until nobody looks, as now.

## 13. H3.1 as built (2026-12-30)
Two patches (fork: new file 823 and small hooks in 806, 810, 811, 818, 820; no PSDK core file; Studio). Sections 2 and 3 are in. What differs or was decided while building:
- **The first stop of a round is their own place** and goes with them when they are moved; the others stay where they are. It looks where the place says.
- A stop can look "as they came" (default). "Stays" is one field: `3`, or `20 to 40`; 0 = they only walk by, which bends a way.
- **At any one of the stops when the player comes**, except with "Play this scene" and on a map a scene shows meanwhile: there they begin at their place, as on the stage.
- **Making way:** the player has to push for a third of a second, or a talk could not begin. Then they step aside, or let the player walk through them. Whoever holds a pose, is talked to, or blocks the path does not.
- A stop nobody gets to is left out and tried again after half a minute; a stop somebody else stands on is given up after three seconds.
- **While a scene plays, people it does not name go on with what they do.** Setting out for another place waits for its end.
- After a scene that moved somebody on a round, they stay there until nobody looks (rule of section 3). A scene that only talks to them or turns them does not end the round. Somebody in a pose keeps it in a scene until they walk.
- What people do also works for someone with an event graph ("Open full editor" keeps it).
- **No way between two places of one map is a note, not a warning:** several rooms on one map are common.
- A copy of a person has a round of the same shape at its own place. A picked area no longer covers the people in it on the map view.
- Files without anything of this are saved as before (`activity` and `comes` are absent).
- Left for H3.2b: the problems that need the day (a place that never holds, two on one tile at the same hour).

**Tested:** `world_routines_test.rb` (54 checks with Ruby 3.0): among them 60 random grounds with 30 people and a player who goes everywhere, people of a map beside this one, over the border, and what Studio saved, walked tile by tile as Studio drew it. 40 people on rounds: about 0.1 ms a frame on average, 99 of 100 frames below 1 ms (Claude's machine).
`custom/tests/map/routines.mjs`: 35 checks with mouse and keyboard. **Not tested:** inside PSDK's game window, on the owner's PC, with real pictures, stairs and bridges (the search for ways knows them since H5.1; nobody has gone a round over them).

## Playtest H3.1
1. Give someone "goes round" with three stops and a pose at one. Without reading: how did you add and move the stops?
2. Stand in his way. Walk into him. Do it in a narrow passage. Talk to him between two stops.
3. Someone strolls in a small area next to a door: does she stay in it, and is the door free?
4. A person with two places on one map and a flag as "when" for the first: change the flag with a line while watching. Does he walk there?
5. The same with "only when nobody looks".
6. Start a scene with somebody who is on a round. Does the round go on afterwards?
7. Save in the middle of a round, load. Win a battle next to one.
8. A town with as many people as you would like to have: F8. Does it stay at 60?

## 14. H3.2a as built (2026-12-30)
Two patches (fork: new file 824 and small changes in 805, 806, 811, 812, 818 and Studio2PSDK; no PSDK core file; Studio). The clock window, "It is … now", "Time stands still / goes on", "Rest or wait here", the hour in the menu.
What differs from section 4, or was decided while building:
- **No file of its own:** the clock is the part `clock` of `worldStateIds.json`, beside the other settings of a project (journal titles, days away). A project without it is given the usual clock when it is opened (`giveClock.ts`, which also removes `psdk.dat`);
  the button says "New: a day takes 2 h" until one has looked.
- **The window opens from a button above the map** (🕗 Clock), as the day strip comes with H3.2b.
- **The clock window decides also for a game that was saved before.** Only the first hour and day are for new games.
- **Colours off still leaves morning and night working:** switch 10 is always on, the tint is neutral. The problem "time of day while the colours are off" (section 7) is not needed.
- **"During scenes" includes talks** and everything else that runs through Studio's own interpreter commands; not old RPG Maker events, which may be waiting for an hour.
- **A jump passes each midnight as the clock would** (PSDK's own calendar, days counted, meters, time limits, Pokérus), berries grow by the minutes, wild groups are read anew once. **The hours in between are not lived through:** a situation "it is night" does not notice a night that was slept
  through, or its scene would play in the morning.
- "It is night now" does nothing when it is night already; "the next morning" is never now. An hour that is over today is tomorrow's.
- While time stands still the story can still set it; then it stands again.
- **The price is taken before the scene before.** A talk with an innkeeper: her line first, then the question. With a shop or a healer on the same person resting is never offered (Studio says so).
- **Three own texts** (question, not possible, cannot pay); without them the game's own, in English and French, said by nobody. The price is added to the question, or stands where `{price}` is written; the money window is shown.
- "Heals half" does not wake anybody who has fainted. "The player wakes up here after losing" is a box, as with the healer.
- The scenes before and afterwards are scenes of World › Scenes; ▶ starts the game beside the bed. One that begins with a dark screen or "Go to" keeps the screen dark.
- "Play from here" behind a step that moves the time: it is that late, and everybody is where they are then.
- PSDK counts one frame more than it says for a minute; ours is exact, so a day of 2 hours takes 2 hours.
- Found and repaired in Studio: with Studio's real kind of state the card of something just placed did not open (`useMapView`, `made`).
- Left for H3.2b: hour and time of day as one fact in "As if" (they already follow the clock window's hours), and the problems that need the day.

**Tested:** `world_clock_test.rb` (65 checks with Ruby 3.0, PSDK's own clock, berries, player, map and menu): among them 60 random jumps compared with a clock that ran there minute by minute, and what Studio saved. A jump over a day with 60 berry trees: about 12 ms. `custom/tests/map/clock.mjs`: 20 checks with mouse
and keyboard; `render/clock.mjs`: 10. **Not tested:** inside PSDK's game window, the look of the box in the menu, the money window beside the question, real tints, a real wild group "Night".

**Fix 1 (2026-12-30, from the owner's playtest):** a new game began at the computer's hour. PSDK's scripts never turn on switch 7 (the computer's clock), so an event of the project does it when a new game begins, after the clock window had set the first hour (Claude has not seen the event itself; the test does the same with
RPG Maker's own command, and failed in the same way before the repair). Now only the clock window decides: `World::Clock.keep_choice` turns the switch back before PSDK's clock looks at it, and says so once in the console. An event that sets the hour variables itself is still obeyed.

## Playtest H3.2a
1. Open your project: what does the button above the map say? Look at the clock window. Is anything unclear?
2. Start a **new game** (not "Play from here"): is it 08:00 on Monday, and morning? Open the menu: the hour, top left.
3. Put a bed in a room and sleep. Colours outside, people, the hour, your Pokémon.
4. Make it cost money and try it with too little. Then give it "Only when" and words of your own for "not possible".
5. A bench as a place to wait: at noon, and late in the evening.
6. An innkeeper: "Does" › "Rest or wait here", with her own question and `{price}`.
7. A scene afterwards ("somebody was here in the night"). Then one before.
8. In a scene: "Time stands still", let the player walk about, "Time goes on" later. Does the hour stop, and is the bed refused meanwhile?
9. A line with the Then "It is … now: evening", while somebody with two places (morning, evening) is in view.
10. Load an **old save**: the hour is as it was, and everything else works.
11. A wild group that is active at "Night": sleep until night at a place where you may, then walk through the grass.

**Fix 1 works (owner, 2026-12-30).**

## 15. H3.2b as built (2026-12-30)
One patch, Studio only. The game was not changed: it already asks the same list of places. What differs from section 4, or was decided while building:
- **The time slider is a bar of its own above the map**, always there, with the parts of the day of the clock window in colour and the day of the week beside it. The hour stays when one goes to another map. The stage of a scene keeps its own hour, in "As if".
- **"Everybody's day" opens below it**, so the hours of all strips are below the hour of the map. A click on a part goes to that place, also on another map, at that hour.
- **Exact minutes, not quarters:** the strip asks only at the minutes at which an answer can change. Dragging goes by quarters; the fields at a chosen part take any minute.
- **An edge between two places that both have hours moves both**, so no gap appears. One that is not an hour (time of day, a situation, "any of") has no handle; a click on the part says so. A handle does not go where it would change nothing, because the other place comes first in the list.
- **While one drags, the strip shows what would really become of the day**, also a gap. Esc leaves it as it was.
- **"Somewhere else from … to …"**: a tile clicked on the map, one of their other places (what they do there comes along), or a spot of any map. The new place comes before every place it takes hours from *as things stand in "As if"*, and not before others: a quest's place that does not hold now stays first when it does.
- "Also here, from … to …" on a tile starts at the hour shown on the map, for four hours.
- After a place was added the map goes to its first hour, or one would not see them there.
- **On the character's page it is a tab, "Day"**, with the checkpoint and the day of the week to look at.
- **Hour and time of day are one fact** everywhere ("As if", "Why?", checkpoints). Checkpoints that only say "night" are read as an hour in it.
- **Problems tell only what is certain:** never here (no moment of the story at which the place holds), nowhere from … to … (only when nothing but the clock decides), two people on one tile at the same hours (the same; background people too, without an event graph). What the story decides is marked in "Everybody's day" for the moment shown.
  A day without a gap no longer says "they are nowhere".
- Found and repaired: a door, or a place in the list of a card, that leads to another map could lose what it was to pick there.
- Not built: strips for background people ("Here when" has no list), dragging a whole part to another hour.

**Tested:** `render/day_strip.tsx` (26 checks): 120 made-up people minute by minute, every edge of theirs dragged both ways, 500 days in about 35 ms. The game's own `active_place` was asked 11,889 times about the same people with three clocks: no difference (`world/day_studio.rb`), and who the map view shows at each of 24 hours.
`map/day.mjs`: 33 checks with mouse and keyboard at 1366 x 768. Dragging the time over 300 things: about 22 ms a step on Claude's machine. **Not tested:** the packed Studio, the owner's PC, a real project.

## Playtest H3.2b
1. Drag the time above the map from morning to night. Do people change place where you expect it? Go to another map: is it still that hour?
2. Pick a character with one place. In "Their day", click the strip and put them on another tile from 12:00 to 14:00.
3. Drag the edges of that part. Then drag one until it meets its neighbour.
4. Click an empty tile › Person › a character who already has a place › "Also here, from … to …".
5. Open "Everybody's day". Put two people on one tile at the same hour: is it marked? Click a part of somebody on another map ("Whole game").
6. A character whose place has a quest in its "when": choose a checkpoint in "As if". Does the strip change?
7. Characters › somebody › Day: the same strip. Change it there, then "Open this place".
8. Start the game a few minutes before somebody's edge ("Play from here"). Do they go when the strip says so?

## 16. H3.3 as built (2026-12-31)
Two patches (fork: new file 825 and small changes in 805, 810, 811, 812, 815, 818, 823; no PSDK core file; Studio). Section 5 is in, in one part: the question was small enough to come along. What differs, or was decided while building:
- **The way is searched from room to room, not only from map to map.** Several rooms on one map are common, so the game (and Studio) know which parts of a map one can walk to and fro in, and take the door that really leads there. Two rooms of one map are reached through the town between them, if that is
  the way (H3.1 left people standing there until nobody looked).
- **Who only passes through is seen too:** from their house across the town to the inn, although they have no place in the town. This is what one sees most.
- **Everybody has a clock of their own on the way.** On a map the player is not on only the time counts. Behind the same door one finds them a few steps ahead; who comes in first sees them come in after him. Somebody who would need more than 15 seconds is simply there.
- **They wait for nothing important:** a battle, a dark screen, loading, and a scene that needs them put them where they should be at once. Outside of the picture nobody leaves on foot (as in H3.1); who crosses the map does.
- **Doors:** a door with a picture opens before them and closes behind them, with its sound (softer than the player's). A locked door opens. A door whose own "here when" is false leads nowhere. If the player stands in front of it they wait, outside or inside.
- **Doors made in RPG Maker are found by the game** (the player walks into them, "transfer player" to a fixed tile), Studio does not know them: its note "No door and no border leads here" can then be ignored.
- **"Goes and comes by" a spot** belongs to a place and holds for both directions; there they fade out and in.
- **Without any way** they walk out of the picture and into it; in a closed room without a door they stay until nobody looks. Studio tells it as a note, on the place it leads to.
- **"Comes here: only when nobody looks"** now also holds for places on other maps, and is offered as soon as somebody has two places.
- **Background people** whose "here when" begins or ends in front of the player walk in and out of the picture (not through doors: one could go after them and find nobody). The same for whoever "leaves" once the path is free.
- **The question is called "Where somebody is":** is in the spot or area, is on the map, is on the way, is nowhere. "This person" can be asked as well ("said only on the way": a line with *this person · is on the way*). While they walk they are at no place, and with the player at none of their own.
  In Studio it is answered by what their places ask, so the time above the map, the day strips and "Why?" follow it; only "on the way" and questions about "this person" are ticked by hand in "As if".
- Two people whose places ask about each other: a warning on both; in the game neither of the places holds.
- **"Remove this place"** is in the chosen part of the day strip (owner, 2026-12-31). On the character's page it asks first, as nothing can be undone there.
- A save keeps no tile of somebody who is on the way: after loading they are there.
- Not built: a door drawn as the way on the map view (the card says it in words), several people who wait in a queue in front of a door, "here when" of things (doors, signs) with any movement.

**Tested:** `world_ways_test.rb` (69 checks with Ruby 3.0, PSDK's own characters and player on small maps): among them 40 stories in which places change at any moment while the player goes in and out of four maps: everybody ends where they should be, nobody is there twice or in a wall. 1,200 random ways over six maps and 804 questions
about where people are: Studio and the game answer the same. Looking at the ground of a map of 100 x 100 tiles takes about 25 ms, once, while the screen is dark. `render/ways.tsx`: 21 checks; `map/ways.mjs`: 13 with mouse and keyboard, and the game plays what it saved.
**Not tested:** inside PSDK's game window, on the owner's PC, real door pictures and sounds, stairs and bridges between a door and a place, a real joined border (PSDK's own map linker was only imitated here), doors made in RPG Maker with several pages.

## Playtest H3.3
1. A character with a place in the town and one in a house, from … to … in the strip. The card of the second place: does "from …: door" say the right way? Start the game a few minutes before ("Play from here"), and watch at the door.
2. Go after them, right behind. Then once more, but be in the house before them.
3. Stand in front of the door they want to go through. Talk to them on the way.
4. Somebody who goes from one house to another, while you stand in the town between them.
5. Two maps that lie side by side: a place on each. Watch from this side, then walk over the border with them.
6. A place on a map no door leads to: what does the card say, what do they do? Then give the place "Goes and comes by" a spot.
7. A background person with "Here when: evening": be there when it begins and when it ends.
8. Mira: a line "He's at the pier at this hour." with *Where somebody is · Tomas · is in the spot or area · pier*. Drag the time above the map and press "Talk to Mira". Then a line of Tomas for "this person · is on the way".
9. Save while somebody is on the way, load. Start a scene with somebody who is on the way.
10. "Remove this place" in the day strip.

## 17. H3.4 as built (2026-12-31)
Two patches (fork: new file 826, the F8 check, small changes in 805, 806, 809, 810, 816, 823, 825; no PSDK core file; Studio). Section 6 is in. What differs, or was decided while building:
- **Two ways to make one:** "What goes here?" › Crowd (draw where, and the area with its crowd is there), or "＋ A crowd" on the card of any area. One area has one crowd.
- **The mix is kept at every number.** Dots say how many of each kind; of 12 people with 3, 2 and 1 dots it is always 6, 4 and 2, and the 4 who are left in the evening are the same mix. Who stands where, and in which picture, is drawn anew at each visit.
- **They stroll, stand about, or both** (added: "stand about" and "both"). Who stands about often stands beside another and looks at them.
- **The numbers are a list** with "otherwise" at the end, and the hours are drawn below it. The map view shows an example of who is there, as many as at the hour above the map; in the game they are somewhere else.
- **When the number changes in front of the player** they come and go one after the other, about a second apart, out of the picture and into it. Not through doors: one could go after them and find nobody (as in H3.3). Unseen, or behind a dark screen or a battle: at once.
- **They leave free:** doors and the tiles around them, everybody who is placed and the tile in front of them, passages one tile wide, closed yards inside the area, and the tile the player comes in on.
- **Loading** gives the same people on their tiles. For that the save keeps one number (the spec said "nothing new is saved"). Over a joined border they stay who they are.
- **In scenes** "the nearest sailor" finds them, as the block already could. "Play this scene" offers "one of the crowd in …" for a kind that is only in crowds. On the stage they are shown as an example and are in nobody's way, since they are somewhere else each time.
- **They have no words, jobs or names of their own:** they say what their kind says and count as the kind in Memory. For anyone who should be somebody, place a person.
- At most 100 in one crowd. Studio warns above 100 people on a map and above 30 of crowds in one picture (worked out as if they were spread evenly), when there is no room, and when a number can never count.
- **F8** has rows for people on rounds (25, 50, 100) and for a crowd (100 on the map, 25 and 50 on the screen); the two rows of PSDK's own pathfinding are gone, as nothing uses it. It takes about 2 minutes.
- Found and repaired: the game stopped when somebody was pushed off the last tile of their way (rare, since H3.1; a dense crowd made it happen). Somebody on a round could begin at a stop in a closed room and never come out. The comparison of the two searches for ways had not run since H3.3, because two tests wrote the same file; it passes.
- Not built: crowds in "Everybody's day", people who walk in pairs or groups, doors for crowds, words that only one crowd says.

**Tested:** `world_crowds_test.rb` (35 checks with Ruby 3.0, PSDK's own characters and player on small maps): among them 40 visits, a number that changes in front of the player, saves, a joined border, and 12 times 60 people on 176 tiles with a player who gets everywhere. 40 random maps: Studio and the game know the same 2,022 tiles and give the same
876 numbers. A crowd of 100: about 0.4 ms a frame on average, the map is made in about 8 ms (Claude's machine). `render/crowds.tsx`: 23 checks; `map/crowds.mjs`: 12 with mouse and keyboard, and the game plays what it saved.
**Not tested:** inside PSDK's game window, on the owner's PC, real pictures, a real joined border with a crowd behind it, a packed Studio.

## Playtest H3.4
1. On a town map click a free tile › Crowd, and draw a rectangle over a square or street. Pick who, add a second kind, change the dots and the number. Did you need this text?
2. "＋ Another number, when…": fewer in the evening, nobody at night. Drag the time above the map: does the picture follow?
3. Play from here in the middle of the crowd. Leave the map and come back: are others there? Talk to some. Walk through them where it is tight.
4. "They stand about", and "stroll or stand about".
5. Play from here a few minutes before a number changes, and wait. Do they come and go in a way that looks right?
6. Save in the crowd, load: the same people?
7. A scene with "Walk · the nearest <kind> · to the player" while a crowd of that kind is there.
8. F8 on a map with your biggest crowd: send `speed_check.txt`. If two maps lie side by side, look at the crowd from the other one, then walk over.
