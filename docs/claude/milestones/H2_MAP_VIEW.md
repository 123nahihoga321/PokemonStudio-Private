# Habitat H2 — Map view

Status: spec answered by the owner 2026-12-26 (section 15 has the answers and overrides the rest). **H2.1 done, playtested
OK 2026-12-26** (section 16). **H2.2 built and tested 2026-12-26, waiting for the owner's playtest** (section 17).
Implements parts 3, 4, 5 (spots and areas) and 7 of Habitat (`claude/habitat-plan.md`) on top of M1 to M4 and H1.
Two repositories change: Studio (`claude/development`) and the PSDK fork (`verdia/integration`). One patch per repo.

## Goal
Open a map, see everyone and everything on it, click a tile, choose what goes there, write what it says, done. Most NPCs,
every door, item, sign, shop, healer and trainer are made without opening an event graph or typing a coordinate.

## Facts that shape this milestone (read in Studio and the fork, 2026-12-26)
Studio:
- Each map already has a picture made by Tiled: `Data/Tiled/Overviews/<map>.png` (refreshed by "Update maps", tag layers
  hidden). World › Map › Map shows it in a React Flow canvas with nothing on it. Studio cannot draw tiles itself.
- `map.tileMetadata` holds each tile's `passage` and `priority`, so Studio can know which tiles are walls.
- M2 placements: `Data/Studio/eventPlacements/<map>.json` (`uid`, `event`, `x`, `y`, `direction`, `alias`, `appearance`).
  They need an event file and typed coordinates: an old villager with two lines is three records on three pages.
- `readRMXPEvents` reads a map's RPG Maker events; Story events keeps its NPC placements in `story_events.json`.
- H1's Situation panel lists the facts a set of conditions reads and answers "what if"; it can serve a whole map.
Game:
- A placement becomes a `Game_Event` whose pages are the event's states. States change at once, even in front of the player.
- Map links: PSDK shows the RPG Maker events of neighbouring maps near the border. Our placements are not among them (M2
  left this open), so our people pop in when the player crosses.
- `detect_player` (trainer sight) is a straight line that ignores walls. `trainer_eye_sequence`, `start_trainer_battle`,
  `open_shop` (list + prices), `heal_party` and `pick_item` exist and are reused.
- `battle.won` / `battle.lost` carry the trainer (M4), so "beaten" is already in the game's memory.
- The effect "give item" puts the item in the bag silently: no jingle, no message, no check for a full bag.
- After losing, PSDK sends the player to the place in its variables 47 to 49. Nothing in Studio sets them.
- PSDK finds hidden items by the event name `invisible_`; its item finder searches for those.

## 1. The screen
```
┌ Maps ─────────┐┌ Verdale Harbour   [🔍 find on map]  As if: Morning · Old Rod: Find the rod ▾   ⚠ 2   ↶ ↷  ⟳ Tiled ┐
│ ▾ Verdale     ││                                                                          ┌ Old villager ───────┐│
│   Harbour  14 ││        (map picture, neighbours dimmed at the edges)                     │ [sprite] background ││
│   Gym       3 ││     🚪        👤 Tomas                                                   │ Says    5 lines  ＋  ││
│   Anchor Inn 6││                       ┌───────────────┐                                  │ Does    nothing  ＋  ││
│ ▸ Route 3     ││           🔴          │ ＋ Person      │   ▒▒▒ pier ▒▒▒                   │ Here    always      ││
│               ││                       │ ＋ Door        │                                  │ Moves   stands      ││
│ On this map   ││                       │ ＋ Item        │                                  │                     ││
│  👤 Tomas     ││                       │ ＋ Sign        │                                  │ [Open full editor]  ││
│  🚪 Inn door  ││                       │ ＋ Spot · Area │                                  │ x 14 y 9 · Delete   ││
└───────────────┘└───────────────────────┴───────────────┴──────────────────────────────────┴─────────────────────┘
```
- **It is World's first page and what Studio opens after loading a project** (on the last map used). The Data page of a map
  (music, name, Tiled file, deletion) stays one click away, as does the dashboard.
- **Click an empty tile**: a small menu, "What goes here?": Person, Door, Item, Sign, Trainer, Event, Spot. Drag on empty
  ground with the Area tool to draw an area. Typing in the menu searches everything ("tom" → Tomas, "pot" → Item: Potion).
- **Click a thing**: its card on the right. The map stays usable; the card is never a window on top.
- **Move** by dragging (snaps to tiles) or with the arrow keys. Several at once: Shift+click or a selection box.
  Copy, paste (also to another map), duplicate, Delete/Backspace, right-click menu, undo/redo: H0's keys and menu everywhere.
- **Walls**: hovering says "wall" or "walkable". A person placed on a wall gets a warning, not a refusal (shop counters).
- **As if**: Studio lists only what the things on this map depend on (time of day, quest stages, flags, weather, memory),
  starting at a new game's values. Change one and the map shows who is there; absent people turn into outlines.
- **Older things** are drawn in grey with a switch to hide them: RPG Maker events and Story events NPCs. Click to see what
  they are; they are changed in their own editors.
- **Neighbour maps** are drawn dimmed where they connect; double-click one to go there.
- **No picture yet / map changed in Tiled**: a banner with the button that already exists for it.

## 2. What can stand on a map
| Thing | What it is | Where it is saved |
|---|---|---|
| Named character (Tomas) | One person in the world. He has an ordered list of **places**; he is at the first whose "when" holds | His own file |
| Background person | A type (sailor) standing here, with optional words and jobs of their own | The map's placement file |
| Thing | Door, item, sign: a behaviour with a look and no person | The map's placement file |
| Event | A Studio event (M2), new or existing, for one-off graphs | As today |
| Spot, Area | A named tile, a named zone (one or more rectangles) | The map's placement file |

- **A named character is never in two places.** Tomas: "at night → Anchor Inn, table 2", then "otherwise → Harbour, pier".
  Putting him on a second tile asks: *Move him here* or *Also here, when…*. This list **is** the start of his schedule: H3 adds
  activities and walking to the same list, so nothing is redone.
- **A background person needs no event file.** Two clicks: Person › Old villager.
- **Events of M2 keep working** and are fully editable here (move, copy, delete, open). An event that is only "a person with
  lines" (one state, no graph) shows **Make this a simple person**, which converts it and removes the empty event.
- **Open full editor** goes the other way: the person keeps their words and jobs and gets an event graph for what the card
  cannot do. As in H1, a talk start in the graph takes over from the lines; without one the card still decides.

## 3. The card
Same order for everyone, each part folded into one line until opened:
1. **Who**: sprite, name, facing (click the arrows around the person on the map).
2. **Says**: H1's line cards. A named character shows his own lines. A background person shows *Only this one says* and,
   below, *Every sailor says* (changing those says so).
3. **Does**: jobs (section 4), "＋" adds one.
4. **Here when**: always, or a condition (the shared editor). Places list for a named character.
5. **Moves**: stands, looks around, wanders, walks a route (M2's movement).
6. **Open full editor**, position, name for scripts (alias), Used by, Delete.

## 4. Jobs (behaviours)
A job is a small form. Each can have a "when". Written in words, compiled by the game to the same nodes as an event graph,
so there is still one runner. A person has any number of jobs; of Trainer, Shop and Healer the first whose "when" holds counts.

| Job | Form | In the game |
|---|---|---|
| **Gives an item** | item, amount, words, only once / again each day / whenever "when" holds | It *is* a line (Must say, Then: give item), so quests, memory and Why? see it. New: jingle and "obtained" message; a full bag says so and the gift stays available |
| **Trainer** | trainer from Database › Trainers, sees how far (0 = only when talked to), words before, rematch: never / after n days / when… | Sight checked when someone takes a step, never every frame; stops at walls and people. Beaten = the game's memory of `battle.won`. Afterwards they say their lines ("You beat me fair and square": Memory, beaten this trainer) |
| **Shop** | a named shop from Database › Shops, plus local extras (section 15) | Says their line, then the shop opens. Items can have a "when" (Great Ball after 2 badges) and a price |
| **Healer** | ask first?, words after, "wake up here after losing" | Fade, jingle, `heal_party`; sets PSDK's return place |
| **Blocks the path** | until (condition), words, optional area to guard, then: leaves / steps aside to a tile / stays and talks | Stands in the way. With an area: stepping into it makes them speak and the player walks one step back |
| **Door / warp** | destination picked on that map's picture, door or passage, sound, locked until… and the words when locked, *Make the way back* | On a wall tile it opens when walked into, on a walkable tile when stepped on (found from the map, can be changed). A pair stays a pair: move one door and the other still leads to it |
| **Item on the ground** | item, amount, visible or hidden | PSDK's pick-up message and jingle, gone forever. Hidden items answer PSDK's item finder |
| **Sign** | words, look (or none, for a sign that is part of the map picture) | A talk with lines, so a sign can change with the story |

**What happens when the player talks** (one order, shown on the card): talk start of an event graph → blocks the path →
trainer not beaten yet (or rematch due) → greeting and best line (H1) → shop or healer.

## 5. Spots and areas
- **Spot**: a named tile with a facing ("pier end"). Used by doors, places of characters, teleport nodes; H3's schedules.
  Moving the spot moves everything that uses it.
- **Area**: a named zone. The game announces `place.entered` when the player walks into a spot or area: new memory question
  "Visited the pier", quest objective "reach a place", event start "when the player enters". H3 uses areas for wandering
  and crowds.
- Checked only when the player changes tile, through a table built once per map.

## 6. When someone appears or disappears
"Here when", places and "Blocks the path › leaves" can change while the player is looking. They then change once out of sight
(owner's answer; exact rules in section 15). Exception: scenes and event graphs can move or remove someone at once, because the author asked for it.

## 7. Data
```json
{ "klass": "EventPlacements", "mapId": 12, "nextUid": 9, "csvFileId": 740012, "nextTextId": 4,
  "placements": [
    { "uid": 7, "x": 14, "y": 9, "direction": 2, "alias": "", "event": "", "who": "@old_villager", "look": null,
      "here": null, "movement": {}, "behaviours": [], "lines": [], "nextLineKey": 1 },
    { "uid": 8, "x": 20, "y": 4, "event": "", "who": "", "behaviours": [
      { "kind": "door", "to": { "map": 15, "uid": 2 }, "style": "door", "when": null, "lockedText": null } ] } ],
  "spots": [ { "key": "s1", "name": "pier end", "x": 30, "y": 22, "direction": 2 } ],
  "areas": [ { "key": "a1", "name": "pier", "rects": [ { "x": 26, "y": 20, "w": 8, "h": 3 } ] } ] }
```
- Every new field has a default: M2 files load unchanged. `uid` keeps its meaning (saved data), keys are never reused.
- Character file: `behaviours`, `places: [{ key, map, x, y, direction, spot, when, event }]`.
- Words of placed people and things: one dialog file per map, 740000 + map id, written only when needed.
- Own lines speak as `verdale_harbour#7` in heard marks; talks still count for the type (`type.talked`).
- Effect `give_item` gains `announce` (on for new gifts, off for existing effects: nothing changes in old content).

## 8. Runtime (fork)
- New file `scripts/4_Systems_810_World_Places.rb`, loaded after 809: compiles placed people, things and jobs into the
  `Studio::WorldEvent` form M2 already runs; characters' places; spots, areas and `place.entered`; trainer sight; doors.
- `World::Events.install` also creates the characters whose active place is on this map (ids 40000 + character id;
  placements stay at 20000 + uid) and the people of **linked neighbour maps** near the border, as PSDK does for its own.
  Their saved data keeps the original map and uid.
- `4_Systems_809`: a pool can be two pools (own + type); each line keeps the heard marks of its owner, so crowd news is
  still said by one person only.
- Hooks by `alias_method` chaining only; Ruby 3.0-compatible.

## 9. Saves and old data
Saves of today load: positions, "once" and erased marks keep their ids. Characters' positions are worked out from their
places, not saved. A removed place, spot or person leaves nothing broken: unknown targets are skipped and logged.

## 10. Knock-on check (every major system)
| System | Effect |
|---|---|
| Pokémon data and battles | Trainers are chosen from Studio's database, battles unchanged; nothing new in battle code |
| Quests and events | Objective "reach a place"; quest pages list people and things on maps in Used by; events placed and moved here |
| NPCs, dialogue, relationships | Lines edited on the map; own lines for one background person; friendship later (H7) |
| Factions, world state | "Here when", shop items and jobs read world state; faction prices wait for H7 |
| NPC and trainer AI | Sight that respects walls, rematches; battle AI untouched. Walking is H3 |
| Maps and encounters | Map files and Tiled untouched; neighbour maps show our people; encounters untouched |
| Save/load | Section 9 |
| Menus and UI editors | Shop uses PSDK's scene; no menu changes |
| PSDK integration | Extends placements of M2; RPG Maker events run beside it. No change to PSDK core files planned |

## 11. Problems (shown on the map and in the list)
Door to nowhere or into a wall; door without a way back (hint); same trainer placed twice (both count as beaten); person on
a wall with no counter in front; two things on one tile; someone who can never be here; a character with no place for some
situation (hint); item, trainer, shop or character that was deleted; blocker whose "until" can never come true; map picture
older than the map.

## 12. Tests and targets
- Ruby against the fork's real files: every job, talk order, places, neighbours, saves of M2/H1 loading, full bag, sight with
  walls. Target: 300 things on a map add under 30 ms to entering it; a step costs under 0.1 ms.
- Studio: old files unchanged after load and save; Playwright on the real page (place, drag, copy to another map, undo);
  round trip Studio → game as in H1.
- **Measured first:** a 200 × 200 map with 300 things. Its picture is up to 6400 pixels wide (about 160 MB once unpacked),
  heavy for 8 GB and an HD 4400. If it is too slow: a half-size picture when zoomed out, only the visible part at full size.
- Cannot be tested by Claude: Studio and the game themselves, speed on the target PC. Both are in the playtest.

## 13. Questions for the owner (answered: section 15)
1. **Someone's situation changes while the player is looking at them** (Coral's guard is no longer needed; night falls and
   Tomas should be at the inn): a) they change once out of sight or when the map is entered again; b) they fade out at once;
   c) they vanish at once, as today. *Recommended: a.*
2. **One sailor gets lines of his own.** Does he still say what every sailor says? a) both, mixed, his own come first in each
   round; b) only his own. *Recommended: a, with a switch per person.*
3. **Shops.** a) Named shops in the Database, used by any number of clerks ("Poké Mart" everywhere, plus local extras on the
   card); b) each clerk has their own list. *Recommended: a.*
4. **Delivery.** a) Two parts, each with a playtest: H2.1 the map, people, places, lines, signs, events, spots and areas;
   H2.2 the other jobs (door, item, gift, trainer, shop, healer, blocks); b) all at once. *Recommended: a.*

## 14. Not in H2
Walking between places, activities, crowds, wandering inside an area (H3); drawing tiles or editing the map itself (Tiled);
cutscene zones and the timeline (H5); a live link to the running game (H6); Pokémon visible on the map; converting Story
events and RPG Maker events (H4).

## 15. Answers and decisions (2026-12-26)
Owner: **1** people change when out of sight. **2** a person with own lines says both, his own first. **3** named, reusable
shops. **4** two parts with a playtest after each.

**Out of sight.** A change waits while the person is on screen. It is applied when they are off screen, when the map is
entered, and behind anything that covers the screen (battle, fade, warp). A map smaller than the screen therefore changes on
the next entry. The rule covers "here when", characters' places and blockers that leave. It does not cover the looks and
states of M2 events, which keep changing at once.
**A blocker never blocks once his "until" is true**, even while still on screen: his area stops turning the player back, and
when the player talks to him or walks into him he says his next line and steps aside (to the chosen tile, else the nearest
free one; if there is none the player can walk through him). Without this the first answer could leave a player stuck.
**Appearing** follows the same rule: nobody pops into view, and nobody appears on the tile where the player stands (they wait).

**Own and shared lines.** The role order of H1.1 stays (must say, news, small talk, fallback). Inside a role his own lines
come first: small talk plays his unsaid lines of the round, then the shared ones, then a new round. Switch per person:
"also says what every sailor says" (on). Shared news stays said by one person only.

**Shops.** New database, Database › Shops (`Data/Studio/shops/<symbol>.json`): name, items in order, each with an optional
price and an optional "when". The clerk's card picks a shop and can add local extras (same item form). The game builds the
list when the shop opens and passes it to PSDK's `open_shop`. Limited stock (PSDK has it) and Pokémon shops are not in H2.

**Two parts.**
- **H2.1 Map, people, words.** The screen, moving/copying/undo, As if, older things in grey, neighbour maps (Studio and
  game), named characters' places, background people without event files, own lines, here when, events, signs, spots and
  areas with `place.entered`. Order of work: picture speed measurement → data and conversions → game side and its tests →
  screen and card → As if and problems.
- **H2.2 Jobs.** Door, item on the ground, gift (with `announce` and the full-bag rule), trainer, shop + Shops page, healer,
  blocks the path. The "What goes here?" menu shows only what the installed part can do.

### Playtest H2.1
1. Open the project: the map view opens. Pick the harbour. Is moving and zooming smooth? (Largest map too.)
2. Click a tile › Person › Old villager. Do it twice. Give one of them a line of his own.
3. Click a tile › Person › Tomas. On another map put Tomas again: *Also here, when…* › night.
4. As if › night: Tomas is an outline at the harbour and solid at the inn.
5. Drag, copy one villager to another map, delete, Ctrl+Z several times.
6. Draw an area "pier"; give Tomas a line with Memory: visited the pier. Put a sign.
7. Save, start in debug: talk to everyone, walk over the pier, talk to Tomas, wait for night while looking at him (he stays),
   leave and come back (he is at the inn), cross a map border with someone standing near it. Save, reload, look again.

## 16. H2.1 as built (2026-12-26)
Fork: `4_Systems_810_World_Places.rb` (new) and changes in 805, 806, 807, 809. Studio: `src/views/pages/world/MapView.page.tsx`,
`src/views/components/world/mapView/*`, `src/utils/map/*`, `src/hooks/useMapHistory.ts`. File list: CUSTOM_CHANGES.md section O.

**Measured first (200 x 200 tiles, 300 people, Chromium without a graphics card).** Panning and zooming stay at about 60 frames a
second. Memory is the limit, so the map keeps a small copy of its picture (longest side 2048) and unpacks the full one only when
zoomed in to 50% or more; neighbours always use a quarter of that. Pictures are unpacked one after another.

**Decisions taken while building**
- *One shared base.* Everyone is still a `World::PlacedEvent`; someone without an event file gets a one-state event when the project
  is compiled. A person **away** has no page at all, like an RPG Maker event with no valid page: no sprite, no talk, no obstacle.
- *Own and shared lines are two sources.* `World::Lines.candidates` and Studio's `chooseFrom` take a list of sources, own first,
  each with its own marks. A person with no words of their own speaks as the type itself. One rule changed for everyone: small talk
  looks at "not the line said last" before "not said this round", so nothing is said twice in a row at the start of a new round.
- *Out of sight.* Checked 4 times a second, only for people who can come and go. On screen = the camera plus one tile (two below).
  Applied at once behind a battle, a black screen, a warp, and when the map is entered. Nobody moves while a scene plays, unless
  the screen is black; the person whose event is running stays. Nobody appears under the player.
- *Linked maps.* People of a neighbouring map stand in the same strip PSDK shows. When the player **walks** over the border everyone
  keeps their tile, facing and presence; through a door everyone is where they should be. Seen from next door they talk with their
  lines, and their graphs' parallel and signal starts do not run (as PSDK does for its own events).
- *Named characters* have ids 40000 + id, are found by events under their own name ("tomas"), and "once" and "erased" are remembered
  for the character, not per map. Their position is worked out, never loaded from a save.
- *Spots and areas* are named in memory by map and key (`map012.a1`), so renaming never breaks a question. `place.entered` is
  announced once when the player walks in; the save knows where the player stands, so loading inside an area does not count again.
- *Undo* has its own hook (`useMapHistory`): it covers every map, characters, words and events made or removed from a card. Numbers
  (uids, keys, text ids) are never handed out twice, also after an undo.
- *A named character is not copied* (one person); paste and duplicate say so.
- *Signs* are read from the tile in front of them, also on a wall or without a sprite.
- *Deleting a map* now deletes who stands there and the places of characters on it, since a new map can get its number.
- *The old World > Map picture page is gone*; the map view replaces it. Studio opens on it after loading a project, on the map used
  last. On a window under 1500 pixels wide the list of maps starts hidden ("Maps" button).

**Not built (small, or belongs later)**: people of neighbouring maps are not drawn in Studio (only the picture); teleport nodes
cannot pick a spot yet (with the door, H2.2); "map picture older than the map" is still told by the existing "Update maps" box;
"Make this a simple person" is only offered for events with one state that is always on and no graph.

**Checks.** `world_places_test.rb` (66 checks: every rule above, saves, speed: 300 things 5 ms to set up, a step 0.013 ms, a frame
0.006 ms, on the build machine), `lines_studio.rb` (400 random situations, half of them with own and shared lines),
`custom/tests/map/run.mjs` (43 checks: the playtest below with mouse and keyboard in Chromium; what it saves is then played by the
game's code). The whole Studio window was built with Vite and starts.

**Untested (Claude cannot run them).** Studio in Electron with a real project; the game itself: real camera and sprites when someone
leaves or arrives, linked maps on screen, walking over a border; speed and memory on the target PC.

### Playtest H2.1 (replaces the one in section 15)
Before: apply both patches, start Studio, open the project, **save once** (this rebuilds the game's data).
1. The map view opens. Pick a map with people. Move and zoom; do the same on the largest map. Smooth?
2. Click a tile > Person > Old villager, twice. On the second: ＋ next to "Only this one says", write a line. Press "Talk to them" four times.
3. Click a tile > Person > Tomas. On another map place Tomas again: "Also here, when..." > Add condition > Time of day > night.
4. "As if" > time of day > night: Tomas is an outline on the first map and solid on the second.
5. Drag someone; copy a villager (Ctrl+C), open another map, Ctrl+V; Delete; Ctrl+Z several times.
6. "Area" > drag over the pier > name it "pier". Tomas: a line with When > Memory > Visited the spot or area > pier, role News. Put a sign.
7. An event of yours that is only someone with lines: "Make this a simple person", then Ctrl+Z.
8. Save, start in debug. Talk to everyone and read the sign; walk over the pier, talk to Tomas; make it night while looking at him (he
   stays), leave and come back (he is gone, and at the other map); walk over a map border with someone near it; save, load, look again.
9. Send: anything that looked wrong, and the console lines starting with `[World]`, `[Lines]`, `[Places]` or an error.

## 17. H2.2 as built (2026-12-26)
Fork: `4_Systems_811_World_Jobs.rb` (new) and changes in 805, 806, 807, 809, 810. Studio: `job.ts`, `shop.ts`, `mapJobs.ts`,
`jobProblems.ts`, `JobCards.tsx`, `DoorPicker.tsx`, `WareList.tsx`, `Shops.page.tsx`. File list: CUSTOM_CHANGES.md section P.

**Decisions taken while building**
- *A gift is a line and nothing else.* "Gives an item" adds a Must say line, once, with Then: give item "with jingle and message".
  The card lists it under Does as well. When it does not fit in the bag, PSDK says so, the line counts as not said and nothing else
  in its Then happens. In a quest's own changes the gift is silent (no talk is running there).
- *A door has one meaning of "facing": the way someone comes out of it.* The player always arrives on the tile in front of the
  other door, so nobody lands on the trigger. Studio picks the facing from the walls; a small arrow on the map shows it.
- *Walk into it or step on it* is PSDK's own rule: on a wall tile, or with a sprite, the player walks into the door; on open ground
  they step on it. With a sprite the sheet's rows are the steps of opening (RPG Maker's doors) and the player walks in.
- *Pairs.* A door stores the number of the door on the other side and the tile where it was. Deleting one (or its map) leaves the
  other leading to that tile (or nowhere).
- *Trainers.* They look when the player has finished a step, and ten times a second for trainers who turn; walls, closed tiles and
  people in between hide the player; PSDK's switch "nobody detects the player" counts. Seeing starts only the first fight. A rematch
  is asked for by talking, once in a visit of the map: otherwise a trainer who still sees the player would fight for ever.
  "Trainer" in "What goes here?" makes a background person of the trainer's class with the trainer's own sprite.
- *Blocks the path.* A guarded area works on the step from outside to inside; if the way back is taken by someone the player is put
  back after a second, so nobody gets past. "Leaves" and "steps aside" happen out of sight, or in front of the player when talked to
  or walked into. For a named character the job belongs to one of their places: when the way is free that place no longer counts and
  they go to their next one.
- *Of shop and healer the first whose "when" holds is used*, after the greeting and the line. A shop opens without words when they have none.
- *An event graph with its own talk start takes over* from all jobs of that person, sight included (as it does from lines).
- *New things look like the last one*: item sprite, door sound, healing jingle. Studio does not know which files a project has for them.

**Not built**: double battles from the card; limited stock and Pokémon shops (section 15); jobs of a background type ("every nurse
heals"): copy and paste does it for now. A guarded area still counts as visited when the player is turned back: use another area
for "Visited" questions.

**Checks.** `world_jobs_test.rb` (83 checks: a player who walks PSDK's real movement code; 150 trainers and 150 guards: 10 ms to set
up the map, 0.1 ms a step, 0.01 ms a frame), `custom/tests/map/run.mjs` (the playtest below in Chromium; what it saves is then played in the
game's code), all earlier suites. The full Studio window was built with Vite and starts.

**Untested (Claude cannot run them).** Studio in Electron with a real project; in the game: how doors, "!", walking up, the black
screen and PSDK's shop and battle scenes look and sound, a battle started from a sight, what happens after losing.

### Playtest H2.2
Before: apply both patches, start Studio, open the project, **save once**. PSDK sends the player to the last healer after a lost
battle: talk to one before you lose a battle, or have an event that sets the return place.
1. Click a tile on a house wall > Door > pick the inside map > click the mat. "Go there", turn its arrow if needed, go back.
2. That door: Open when > a flag; words when it is locked.
3. Click a tile > type "pot" > Potion; choose its look. Another one: hidden.
4. Click a tile > Trainer > one of yours. Turn them: the yellow tiles are what they see. Words, rematch after 1 day.
5. A villager > Does > Add > Gives an item. Another: Shop > name a new one > Open: add things, one with "Sold when".
   Another: Healer, with a question.
6. Someone in a narrow place > Blocks the path > Until a flag; words; Draw the area; "steps aside".
7. Save, start in debug. Doors both ways, the locked one before and after the flag; pick up both items; the gift; walk past the
   trainer (from the side, behind a wall, in front); talk to them after winning; shop; healer; try to pass the guard, set the flag, walk into them.
8. Save and load in the game next to the guard and after the gift; look again.
9. Send: anything that looked wrong, and the console lines starting with `[World]`, `[Jobs]`, `[Places]`, `[Lines]` or an error.
