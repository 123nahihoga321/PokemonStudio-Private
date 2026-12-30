# Habitat H5 — Cutscenes

Status: **spec answered by the owner 2026-12-28 (section 16). H5.1 done, playtested OK 2026-12-28 (section 18). H5.2 done, playtested OK 2026-12-28 (section 19). H5.3a, scenes that start in an area, done, playtested OK 2026-12-28 (section 20). H5.3b, the stage, done, playtested OK 2026-12-29 (section 21). H5.3c, "Try every start", built 2026-12-29 (section 22); the owner's playtest found that the stage did not know the people of a map beside this one: repaired the same day (H5.3c.1, section 23); both playtested OK 2026-12-29. H5.3d, "Elsewhere" ("Meanwhile, somewhere else"), built 2026-12-29 (section 24), playtested OK the same day. H5.4, at the same time, skipping and black bars, built 2026-12-29 (section 25), playtested OK 2026-12-30 with fixes 1 and 2: H5 is done. H5.4.1, "At the same time" repaired, built 2026-12-30 (section 26), playtested OK the same day**; these sections say how it was built and what differs. Four parts, each with a playtest: H5.1 people walk and the camera moves; H5.2 somebody comes along with the player, and poses; H5.3 the stage (the map view
opened on a scene) and scenes that start in an area; H5.4 things at the same time, and skipping.
Follows H4.4 (`H4_MEMORY_AND_CONSOLIDATION.md`, sections 8 and 19) and H4.5 (`H4_5_SCENE_PAGE.md`, section 4). H3 (schedules) comes next and uses the same walking.

## Goal
A scene can be directed: people arrive, walk, turn and leave, the camera shows what matters, and things happen together. It is written on the page that exists and arranged on the map that exists.
**Rules for this milestone:**
1. **One editor, one map.** No cutscene page, no second map, no second list of steps.
2. **A scene never hangs and never lies.** Someone who cannot get through is taken there anyway; what Studio shows is what the game does (compared by a test).
3. **Watching and skipping end the same.** Every new step knows how it ends before it knows how it looks.

**Verdia, the arrest (used in all playtests):** section 17, step by step.
**Another game, a ranch:** at the fence in the morning a Miltank runs across the meadow, the farmer runs after it, both leave the picture; the camera follows the Miltank. No battle, no quest, no named villain.

## Facts that shape this milestone
Read in the fork (`b550c7d`) and Studio (`7dfed93`) on 2026-12-28. **Tried** = run with PSDK's own `Game_Character`, `Game_Event`, `Game_Player` and `Game_Map` in our test harness, not in a game window.

Walking:
- **Tried: PSDK's forced routes are lost when someone's state changes.** `refresh_page` clears `move_route_forcing`. Told to walk 8 tiles, with a page change on the way, they stopped after 3. In our scenes this is normal: a Then
  changes a quest, and that changes who people are.
- **Tried: PSDK's path slot (`@path`) is no way out.** The same change sets its counter to 0, so the way began again, and again: tile 10 was wanted, tile 25 was reached when the test ended. So a scene needs its own walker with its own counter.
- **Tried: with someone standing in the way the walker stands still** (for all 200 frames of the test). Only PSDK's own search looks for another way, and that one is not usable (below).
- Tried: a tile takes 32 frames at speed 2, 16 at 3 and 8 at 4. The length of a walk is therefore known beforehand, which a timeline needs.
- PSDK's search is not usable (SPEED_CHECK.md): a list scanned at every step, a budget in steps, not in time.
- **Tried: a better search is fast enough.** A* that asks PSDK's `passable?`, on a 100 × 100 map with 22 % walls, corner to corner (194 steps): about 10 ms on Claude's machine. A target that cannot be reached is the slow case: 85 to 95 ms, because
  everything is looked at.
- The player cannot run in a scene: while an event runs, `Game_Player#update` puts them back to walking every frame.
- Every message turns the player towards the person whose event runs (`Interpreter#message`, unless switch 28 `MSG_Noturn` is on). A player who was told to look at the gate would look away at the next line.
- `World::Places` moves people to their place whenever the screen is black, also during a scene (only the one whose event runs, and people on a forced route, are left alone). Someone put in position in the dark would go home again.

Camera:
- PSDK has camera moves (`scroll_to_tiles`, `scroll_map_to_event`) which can start and end softly. They run on real time, walking runs on frames: together they drift apart on a slow PC. They also know no following.
- **Tried: the camera does not stay where it is put.** Four tiles ahead of a player who then walks 8, it moved on 4 more, because the player's own steps push it.
- The view is 20 × 15 tiles. No zoom of the map was found in PSDK's source.

Somebody who comes along (owner, 2026-12-28: Doran does):
- PSDK's human followers are RPG Maker *actors* (number 2, 3, …), not our characters, and talking to one starts one shared common event. Doran would need a second copy of himself and would lose his lines.
- PSDK also lets an *event* follow the player (`set_follower`), and then talking to it starts that event (`check_follower_trigger_there`). Our people are events: Doran himself can follow, with his own lines.
- It lasts for one map: with every map change PSDK drops the followers (`reset_follower`) and all events are made again. So the game must remember who comes along and bring them in again.
- Pictures of other poses can be played from a character picture (`animate_from_charset`).

Another map without the player (owner's question, 2026-12-28):
- The game has one current map, and the player is always on it. "Go to" and back would *look* right with a hidden player (`transparent` exists), but the game would believe the visit: `Game_Map#setup` announces `map.entered`, which counts
  as visited and completes the quest objective "reach a map"; PSDK adds the zone to the places one can fly to (`visited_zone`), shows its name and may take the player off the bicycle.
- "Go to" cannot return to where the player stood: that tile differs each time.

Studio:
- A map's `tileMetadata` has passage, priority and system tag of every tile, bridges included. So Studio can work out the same way as the game. Today's `isWall` looks at whole walls only.
- The map view already knows who stands where at a checkpoint or "As if". Its canvas can carry the stage.

Test walkers added while the game runs, with their pictures, worked on the owner's PC (speed check): people who are on no map can be brought in the same way.

## 1. The first question: what can't scenes do yet?
Move somebody. Turn somebody. Bring in or remove somebody. Look elsewhere than at the player. Do two things at once with exact timing. Start when the player *enters* a place. Be skipped.
Only these are built. Everything else a cutscene needs (words, sounds, colours, pictures, battles, changes) exists since H4.4 and stays as it is.

## 2. The new steps
| Step | On the page | Settings |
|---|---|---|
| **Walk** | `Vex → the gate` | who · where to (below) · slowly / walks / runs · looks at … on arrival · "the scene goes on meanwhile" |
| **Turn** | `player looks at Vex` | who · up, down, left, right, at someone, or away from someone · once, or "keeps looking" until they walk or the scene ends |
| **Comes along / stays behind** (H5.2) | `Doran comes along`, `Doran stays behind` | who. Section 4b. A change of the world, so it is also in every Then |
| **Pose** (H5.2) | `Doran kneels` | who · a character picture and which part of it (kneeling, lying, sitting, holding something), still or moving · until they walk, the pose ends, or the scene does |
| **Come in / leave** | `Vex appears`, `Vex is gone` | who · on which tile, facing · at once or faded |
| **Elsewhere** (H5.3d) | `◫ meanwhile: rebel camp`, `◫ back to the player` | place · through black (seconds) · show the place's name or not. Section 5b |
| **Black bars** (H5.4) | `bars`, `bars away` | seconds. One more choice of "Screen"; gone by themselves at the end |
| **Hop** | `Doran hops` | who · once or twice (joy, fright). Bubbles exist already |
| **Camera** | `🎥 the gate`, `🎥 follows Vex`, `🎥 back` | a place, someone (once or following), back to the player · seconds · soft or even · "the scene goes on meanwhile" |
| **At the same time** (H5.4) | one chip with what is in it: `Vex → gate + 🎥 follows` | the timeline, section 6 |

**Where to:** a tile or a named spot; **next to someone** (in front of them, or the nearest side); **behind someone, for as long as they walk** (guards who lead Doran away; brothers side by side); **some steps** up, down, left or right; **out of the picture** (the nearest way out of what the camera shows; they are gone
when they get there).
**Who:** the player, "this person", a character, a background type (the nearest), or an extra of this scene (section 4). The same list as for bubbles. For *Turn* and bubbles also **everyone in the picture**: a crowd that looks up at once.

- Written with "/": `/walk vex gate`, `/vex runs`, `/camera gate`, `/player looks`. As text: `[walk vex to gate, runs]`, `[camera follows vex, 1.5 s]`.
- By default a step is over when the walk or the camera has arrived, as for the screen and bubbles. "Goes on meanwhile" is for the common case: Vex walks off while Lyra calls after him.
- If the same person gets another walk before the last one is over, the scene waits for the first. Before "Go to", a battle and the end, everyone finishes.
- A tile is picked on the map: until H5.3 in the window that doors and "Go to" use (`PlaceDialog`), afterwards on the stage.

## 3. How people walk
- **The way** is searched when the walk starts, from where the person really is: fewest steps, then fewest turns, round walls and round people who stand still. Jump-down ledges and water count as walls. A way can be bent
  on the stage by dragging it over a tile; it then goes through that tile.
- **Someone in the way:** wait half a second, search again, and if that finds nothing walk through them. In a scene getting there matters more than bumping.
- **No way at all, or far too late** (twice the expected time plus 5 seconds): they are put on their tile and the console says so with `[Scene]`. Studio shows the missing way in orange beforehand.
- The player walks and runs with their own pictures. On a bicycle or while surfing they keep that look (Studio cannot know; see "Untested").
- A scene's walk does not count as steps for eggs or poison and meets no wild Pokémon, trainers or guards. A step onto a door does not open it: use "Go to".
- The player's walks stay on the current map: walking over the border would load the next map in the middle of a step. Others may walk out of sight anywhere.

## 4. Who is in the scene
**A scene borrows people.** From their first step in it until the scene ends it alone moves them: no wandering, no going to their place in the dark, no turning back after a talk. A change of the story during the scene changes their
look and lines, not where they walk. (H3: scene before schedule before idle.)

**Afterwards.** They stay where the scene left them while the player can see them, then they are where their places say. So nobody jumps, and the map is right again when one comes back.
This hides the classic mistake: Vex walks away, but his place still says "here", and he stands there again after the next door. **Studio says so at the step that takes him away:** "Vex leaves, but his place on this map still
holds afterwards: he will be back when the player returns", with the button *Change his place*.

**Someone who is not on the map** can come in. A named character steps in from where the scene says; if their place is elsewhere they are gone again afterwards.
**Extras** are people only this scene has: "guard", "guard 2", a Miltank. An extra has a name on this page and a look: a background type, any character picture, or a Pokémon. They can also be things (a boat, a crate, a letter on the ground). They are kept in the scene (`cast`), are never on
the map view otherwise, cannot be talked to, and disappear once out of sight after the scene.

**The player does not turn by themselves any more** once a step of the scene has moved or turned them; before that, everything is as today.

## 4b. Somebody who comes along (H5.2)
**Verdia:** Doran walks behind his brother through most of Act 1, until the arrest. **Another game:** a lost child is brought home; a ghost follows for one night.
- **"Comes along"** is a Then (line, quest stage, scene). From then on that character walks behind the player on every map; their places do not count meanwhile, so nobody is in two places. **"Stays behind"** ends it: they stay until unseen,
  then they are where their places say.
- **It is the same person:** talking to them gives their lines. New question for every When: **"… is with the player"** ("Doran is with the player" and "the player is in the market": a line only for that). Barks too.
- **In scenes** they are borrowed like everyone else, by name. Whoever wrote "Doran walks to the gate" need not know whether he came along or stood there. After the scene they walk behind the player again, unless they stay behind.
- One person or several, in the order they joined; a Pokémon that follows (PSDK's own) walks behind them. They walk through others and block nothing, also not a narrow path.
- Doors, warps, linked maps: they come too. Bicycle, surfing: they are not shown until the player walks again.
- "Elsewhere" and "Go to" leave it as it is. A checkpoint and "As if" can say who comes along.
- They do not fight: a partner in battles is a battle mechanic for later (PSDK has double battles with a partner).

## 5. The camera
- Moves in frames like everything else, with a soft start and end. **While a scene holds it, the player's steps do not push it.**
- "Follows" keeps someone in the middle, also the player. "Back" goes to the player and lets go. If a scene ends without it, the camera returns by itself in half a second, as a dark screen does today.
- After "Go to" it is at the player. At the edge of a map without neighbours it stops as PSDK's does.
- Shaking exists (Screen). **No zoom:** PSDK has none for the map; it would be a change in its core for a rare effect.

## 5b. Elsewhere: another map without the player (H5.3d, asked for by the owner 2026-12-28)
**Verdia:** while the player sleeps, the informer talks to the rebel leader in the camp. **A mystery game:** a gloved hand takes the key from the museum; the player only learns later that it is gone.
- **"Meanwhile"** shows another map, or another part of this one, with the people who are there at that moment of the story. Everyone can be directed as usual, extras too. The player and whoever follows them are not there: not seen, in nobody's
  way, not in the list of people while it lasts.
- **It is not a visit.** Nothing is recorded, no quest moves on, no place becomes known for flying, no area is entered, no greeting starts again. What the *scene* changes with its own steps counts as always.
- **"Back to the player"** returns to the very tile and facing, with bicycle, followers, weather and music as they were; people of the first map stand where the scene left them. Without that step it happens by itself at the end.
- Several places one after another work without going back between them. Not while elsewhere: battles, and questions (the player isn't there to answer). "Go to" ends it: the player is then really there.
- What the player gets to know is up to the author: seeing a scene records no fact. Add "learns a fact" if the player's character should know it.
- Skipping passes over it and leaves the player where they were. On the stage the map changes with the step.

## 6. At the same time (H5.4)
For most scenes "goes on meanwhile" is enough. This step is for exact timing.
**Making one:** drop a chip on another chip (not between them), or choose several and press *At the same time*. Opening it shows its timeline, on the page or under the stage; nothing else of the scene is on it.
```
 At the same time                                        ▶   3.2 s
            0        1        2        3
 Vex        [ → the gate, walks ████ ][↻]
 guard      ····[ → left of Doran ███████ ]
 🎥         [ follows Vex ██████ ]
 ♪                 [knock]
 ❝                          [ Vex: "Doran." ]
```
- One row per person, plus camera, sound, screen and words. The length of a walk is its real length: it follows from the way and the pace, so only its start is dragged. Camera and screen can be made longer or shorter.
- **A bar can hang on another:** dropped at the end of a bar it starts "when that is over", plus or minus a bit. If the way gets longer later, everything behind it moves along. This is why it isn't only seconds.
- **Words wait for the reader.** They stay until the player presses the key, as always. If the next words are due while a box is still open, the clock stops until it is read. The step is over when everything is over.
- Not inside: questions, battles, "Go to", other scenes, another "At the same time". They go before or after it. (Changes can be inside since H5.4.1, section 26.)

## 7. The stage (H5.3)
**The map view, opened on a scene.** A button *Stage* on the scene page and at scenes in line cards; from the map view the scene of a line opens in place. The side panel holds the ordinary scene page (it already works at that width), the
map shows the moment of the chosen step.
```
┌ The yard · scene "The arrest" · As if: Act 1, evening ▾ · ⏮ ◀ ▶ ▶| · assuming: "I'll come with you" ▾ ┐
│                       ┌─────────────── what the camera shows ┐ │ Doran  You're late.              │
│        🏠             │                                      │ │ [♪ knock] [🎥 the gate]          │
│            🧍Doran····│··(where he was)                      │ │ [Vex → the gate] ◂ chosen       │
│               🙂      │        👤guard   👤Vex ┄┄┄➤ ▣        │ │ Vex    Doran.                    │
│                       └──────────────────────────────────────┘ │ ＋                               │
└────────────────────────────────────────────────────────────────┴──────────────────────────────────┘
```
- **Click a step:** everyone stands where they are at that moment, with colour, picture, bubble and words. The way of the step is drawn with its seconds.
- **Arranging:** choose a person, click a tile: a small menu *Walks here · Runs here · Looks here · Appears here*. The step is written behind the chosen one. Dragging the end of a drawn way changes that walk, dragging its middle
  bends it. The frame is the camera: drag it, or *The camera follows them*.
- **Moving someone while a scene is open never moves their place on the map.** The map is dimmed a little and the title says "scene", so the two cannot be mixed up. Esc or ✕ closes the stage.
- **▶ plays it on the map**: walks, camera, words for a readable time. Changes are not done; they are listed as notes ("gives Potion"). For what it really looks and sounds like there is ▶ Play this scene.
- **Answers and "if":** the chosen step decides; otherwise "assuming" at the top.

**From every side.** A talk can begin from up to four sides, an area can be entered on any of its tiles, so "3 steps left" may end in a wall. *Try every start* walks the scene from each possible tile and lists where someone finds no way.
The usual cure is offered with it: a first step "player → this tile".

**Scenes that start in an area.** The card of a spot or area gets **＋ A scene starts here**: which scene, When, once or each time. It makes an ordinary situation (H4.2) with a scene (H4.4), listed on the card too; no new kind of rule.
Missing for it is one question: **"The player is in …"** (a spot or area; true only while they are). "Visited …", which exists, stays true for ever: a scene for stage 3 would start in the middle of nowhere if the player had been there before.
The scene starts at the end of the step into the area.

## 8. Skipping (H5.4)
- **Hold the menu key** for a second; a small ring in the corner fills. A tap does nothing, so nobody skips by accident. The ring is explained once, the first time the key is tapped in a scene.
- The screen goes dark for a moment, everything until the **next question or battle**, or the end, is done at once, and the screen comes back: changes made once, people, camera, music, colour and picture where they would be.
- Every scene has "can be skipped" (default: yes). A scene without a question or battle and shorter than 5 seconds has nothing to skip.
- The world is the same afterwards as after watching. Not an intention but a test: every scene of the tests is watched, skipped at the start and skipped at each step, and everything saved is compared.

## 9. "Play from here"
Starts with everyone, the camera and the player where the steps before it left them (`leave` in `scenePlay.ts`, `set_stage` in fork 816). Both take it from the list of moments (section 10), not from a second calculation.

## 10. In the code
**Data** (all optional or with defaults: existing scenes load and are saved unchanged). Blocks: `walk` (`who`, `to`, `via`, `pace`, `face`, `wait`), `turn` (`who`, `to`, `keep`), `person` (`do`: `appear` / `disappear`, `at`, `direction`, `seconds`),
`hop`, `pose` (`who`, `picture`, `frames`, `moving`, `until`), `elsewhere` (`do`: `show` / `back`, `at`, `seconds`, `name`), `camera` (`do`: `go` / `follow` / `back`, `to`, `seconds`, `soft`, `wait`), `together` (`blocks`; each with `at` seconds and optionally `after` = the id of another one's end). Scene: `cast` (`key`, `name`, `look`), `skip`.
Roles for skipping (`BLOCK_ROLES`): `walk`, `turn`, `person` are a new role **`place`** (their end is applied, the way there is not); `hop`, `camera`, `elsewhere` are `show`; `pose` is `place`; `together` is `flow`.
Condition `inside` with signals `place.entered` and a new `place.left` (not recorded in memory).

**Game (fork), new files after 816, no PSDK core file changed:**
- `4_Systems_817_World_Paths.rb` — `World::Paths`: A* with a heap; asks PSDK's own `passable?` for every step, so ledges, water and bridges mean what they mean there. A budget of 2 ms per *drawn* frame shared by all
  (reset in `Scene_Map#update`, not in the logic that runs several times to catch up). H3 uses it with "prefer roads" and stored ways.
- `4_Systems_818_World_Stage.rb` — `World::Stage`: who is borrowed, the walker (its own list and counter, one `move_…` at a time; hook on `Game_Character#update` for borrowed ones only), extras (event and sprite), the camera (hook on
  `Game_Player#update_scroll_map`), the clock of "At the same time", skipping. Driven by the map's frame, not by the interpreter, because an open message stops the interpreter and people should walk on.
- Elsewhere: the map change of "Go to", with its setup inside `World::Signals.quietly`, the visited zone and world map put back, and a note of where everything was (map, tile, facing, state, weather, music, borrowed people of the first map).
- `World::Places.settle_all` leaves borrowed people alone, also in the dark. `World::SceneCompiler` gets the blocks.
- Every kind of step has two methods: `play` and `finish`. Skipping, "too late" and "Play from here" all use `finish`; a block without one is an error in the tests.

**Studio:** `src/utils/map/paths.ts` (the same search and the same rules for the ground), `src/utils/dialogue/sceneMoments.ts` (blocks + where everyone starts + choices → a list of moments: people, camera, screen, picture, music, words),
`SceneStage.tsx` (what the map canvas shows of a moment), `TogetherLine.tsx`, new entries in `stepLabels.ts`, `SceneBlocks.tsx`, `sceneScript.ts`, `sceneRows.ts`. `MapView.page.tsx` gets `scene`; `MapCanvas` stays the only map.

**Saves:** version 7: who comes along (`$world.companions`); older saves have nobody. The menu is closed during scenes, extras are never saved, positions after a scene are worked out as today.
H5.2 is `World::Companions` in a third new file (`4_Systems_819_World_Companions.rb`), effect `companion`, condition `with_player`.

## 11. Problems Studio shows
No way to the tile, or from some starts · someone leaves but their place still holds · someone walks who is not there at that point (a "comes in" is missing) · two people end on one tile · the player walks over the map's border · the camera looks beyond
the edge of a map without neighbours · an extra that is never used · an area scene without a When that happens each time.

## 12. Knock-on check
| System | Effect |
|---|---|
| Pokémon data, battles | none in the data; Pokémon as extras (walking pictures). Before a battle everyone finishes; after it people stand where they were |
| Quests, events | stage lines with scenes get everything; old event graphs keep their "move" node |
| NPCs, dialogue | scenes borrow people; no turning by itself after a directed step; barks stay silent as today |
| Factions, world state | new question "the player is in …", also usable in lines, quests, jobs and meters |
| NPC and trainer AI | walkers in a scene are not seen by trainers; H3 inherits walker, search and borrowing |
| Maps, encounters | no encounters on scene walks; linked maps: people near the border can be borrowed |
| Save / load | version 7 (who comes along) |
| Menus, UI editors | the timeline is written so that the screen editor can use it for its animations |
| PSDK | two new fork files, hooks by `alias_method`; no core file |

## 13. Parts
- **H5.1 Walk and look.** Paths, borrowing, extras, walk, turn, come in, leave, hop, camera, in the game and as chips with settings; places picked in the existing window; "Play from here". *The biggest risk (walking) is played first.*
- **H5.2 Coming along, and poses.** Doran walks behind the player on every map, talks, joins and stays behind; pose; "everyone in the picture". Its own part, because a mistake here shows on every map, not only in scenes.
- **H5.3 The stage**, in four parts with a playtest each: **H5.3a** scenes that start in an area; **H5.3b** the stage (the map view on a scene, arranging, ▶); **H5.3c** "Try every start"; **H5.3d** "Elsewhere" (split from H5.3c 2026-12-29: it is mostly work in the game, and a mistake there touches saves and quests).
- **H5.4 Together and skipping.** "At the same time" with its timeline; skipping; black bars at top and bottom as one more "Screen" choice.
- `finish` exists for every step from H5.1 on, so H5.4 adds only the key and the ring, not new rules.
Then the owner builds one or two real Act 1 scenes as a test, before H3.

## 14. Tests and targets
- **Same way twice:** 400 random grounds with people: Studio and game find the same way. **Same moments twice:** for every test scene Studio's list of moments and the game's people agree at each step.
- **Elsewhere is no visit:** everything saved before and after is compared; the only differences are what the scene's own steps changed.
- **Watched = skipped** (section 8). **Never hangs:** the way walled up in mid-walk, the target taken, the person removed by a Then, a state change on every step.
- PSDK's real classes (`engine_harness.rb`): borrowed in the dark, state changes while walking, the player runs, the player does not turn at a message, the camera stays while the player walks, stairs, linked maps.
- In Chromium: the arrest written with the keyboard only, then arranged with the mouse only; the game's code plays what was saved.
- Speed, on Claude's machine at the 2 ms budget: a way across a 100 × 100 map within 10 drawn frames, "there is no way" within a second (the scene waits for it; Studio has warned before); a borrowed walker under 0.02 ms a frame; no cost when no scene runs (one test per frame); the stage shows a clicked step of a 200-step scene in under 50 ms.
- **Untested until the playtests** (Claude cannot run PSDK or Studio): sprites and depth of extras, how smooth the camera is on the target PC, bridges and slopes, the player on a bicycle or surfing, a Pokémon that follows, linked maps on screen, the feel of the timing, weather, music and
  followers after "Elsewhere".

## 15. Decided by Claude, easy to change
1. In a scene people walk through each other rather than stand still for ever.
2. The menu key is held for skipping; the talk and cancel keys are pressed all the time and would skip by accident.
3. After a scene people go to their places only when unseen.
4. "Goes on meanwhile" exists beside "At the same time": it needs no timeline and covers most scenes.
5. No changes inside "At the same time" (the plan had a track for them): nothing in the examples needs one, and it keeps skipping simple.

## 16. Answers of the owner (2026-12-28)
1. **Skipping:** yes, scenes can be skipped unless the author says no for one.
2. **Somebody walks behind the player:** yes, Doran might. So section 4b is new, and H5.2 is a part of its own.
3. **First Act 1 scene:** he asked what a good scene needs. Section 17 is Claude's proposal; the story in it is a suggestion, not a decision.
Also asked for: scenes on another map without the player (section 5b).

## 17. What a good scene needs, and the arrest as the test
**Craft → what the engine must offer.** Checked against section 2; what was missing is now in it (*).
| A good scene … | needs |
|---|---|
| changes one thing for good (else it is a line, not a scene) | Then; people who are really gone afterwards (4) |
| shows before it tells | camera, arrivals, sounds before words |
| has somebody who wants something, and something in the way | words, distance: who steps towards whom, who steps between them |
| lets people react | turn, bubble, step back, hop, **everyone looks up***, silence (wait, music off) |
| lets bodies speak | **poses***: kneeling, lying, handing something over; **leading someone away*** |
| gives the player a part | an answer that is remembered; a start by walking in instead of by a talk |
| ends on a picture | the camera stays for a second after everyone has left |
| leaves a mark | lines, places and quests that know it happened |
| is short | about a minute, a dozen boxes; the scene page counts both |

**The arrest** (proposal):
1. Player and Doran come home; he walks behind as he has all act. Stepping into the yard starts the scene. *(comes along, area)*
2. Doran overtakes and stops at the door. It is open. The music stops; a second of nothing. *(walk, turn, music off, wait)*
3. A knock of boots. The camera goes to the gate: Vex and two guards walk in. *(camera, extras, at the same time)*
4. Doran steps between them and the player. Neighbours on the road all look over. *(walk, everyone looks)*
5. Vex asks the *player* where the crates came from: tell the truth · say nothing · "They're mine". Doran answers before it matters, but the game remembers. It pays off when the player becomes an informant. *(question, fact)*
6. The guards go round both sides; Doran kneels, and looks at his brother, not at Vex. *(at the same time, pose)*
7. They lead him out. The camera stays on the empty gate, then comes back. *(behind someone, camera)*
8. The player can walk again, **and nobody walks behind them.** That is the scene; no line has to say it. Doran's bed is empty, the town talks. *(stays behind, places, lines)*

A smaller one to begin with, for H5.1 and H5.2: **morning at home.** Doran waits at the door, walks over, two lines about money, "come on", comes along. About ten steps, and it makes number 8 work.

## 18. H5.1 as built (2026-12-28)
**The steps:** Walk, Look (Turn), Come in / leave (Appears, Is gone), Hop, Camera; extras; "Play from here" with everybody in place. All of section 13's H5.1.

**Found while building**
- **A bug of H4.5b, fixed here: doors, items on the ground, trainers who see the player and guarded areas did nothing in the game.** `4_Systems_816` used interpreter command 9303, which `4_Systems_811` (jobs) has; the later file won. It is 9304 now.
  No test had loaded both files. The harness loads everything now, and a test compares the command numbers of all files. The next free number is 9305.
- **PSDK's `no_slide` also stops someone from going up and down:** with it a step never looks at the height tags, so nobody could walk onto a bridge. Our walker stops the slide after the step instead.
- PSDK's message turns the player before each line; a camera step alone does not count as "the scene has said where they look".
- In PSDK the scene goes on behind a "Go to" *before* the next frame of the map: the stage asks for the current map before it borrows anybody.

**How it works**
- `World::Paths` (817): A* over PSDK's own `passable?`, asked by a scout, never by the person (the player's own starts surfing). 3 ms per drawn frame for all searches; a search that takes more than 0.25 s is "no way". A wall as the goal is
  told at once. Fewest steps, then a straighter one of equal length. Studio's copy is `src/utils/map/paths.ts`; 1,200 random grounds with stairs, slopes, bridges, half walls and people give the same way, and PSDK's own steps lead along each.
- `World::Stage` (818): `Actor` = somebody borrowed, with one task (`Walk`, `Follow`, `Fade`, `Hop`); `Target` = where to; `Camera`. Driven by the map's frame. A borrowed person's own update does the task, then PSDK's with `@wait_count` set, so PSDK
  moves them but decides nothing. `finish` of each task is used when a way is missing, takes too long or the scene breaks off, and by "Play from here".
- After the scene, whoever was moved gets a place of their own in `World::Places` (`Standing#now`), so the existing "go home when nobody looks" takes over. Saves do not keep such positions.
- Studio: `sceneMoments.ts` (where people are at each step, as far as it is certain: distances, walls, missing ways), `StageBlocks.tsx` and `WhoField.tsx` (forms, extras), `directedEntries` in `stepLabels.ts` ("/vex gate", "/player looks vex").

**Different from the spec**
- **"Play from here"** does not take positions from Studio's list of moments (section 9): Studio sends the earlier steps (`before.stage`) and the game does each at once with `finish`. Only the game knows who stands where, and it is the same code as the
  scene itself. Tested: 80 random scenes, done at once and watched, leave the same.
- `sceneMoments.ts` therefore only says what is certain; the stage (H5.3) will need more of it (camera, screen, words).
- **"Out of the picture" in a room that is all in the picture** goes to a door, else to the edge of the map.
- "Behind someone": if that one leaves the picture, whoever walks behind leaves too (the guards who lead Doran away).
- A tile, spot or door can be picked; in front of a door. "Some steps" go straight and stop at what is in the way.
- "Vex's place still holds" is a hint at the step, not a problem, with a button to the character. Only for a first place without a When; otherwise nobody can know.
- Extras are listed on the scene page ("Only in this scene"). Copying steps into another scene does not copy them: the page says so.
- `via` (bending a way) comes with the stage, which is where it can be drawn. "Everyone in the picture" comes with H5.2.

**Tests:** `custom/tests/world/world_stage_test.rb` with `paths_checks.rb` and `stage_studio.rb` (59 checks: 150 random scenes that must end and leave nobody behind, a state change in mid-walk, a map change, a battle that ends everything), three in
`scene_play_checks.rb`; `custom/tests/render/scene_ways.tsx` and `scene_stage.tsx` (34); `custom/tests/scenes/stage.mjs` (the arrest written with keyboard and mouse, then played by the game's code). Speed: a way across 100 x 100 tiles 7 ms (2 drawn
frames), "no way" there about 110 drawn frames; a borrowed walker 0.01 ms a frame.
**Untested until the playtest:** everything on the screen (extras' pictures and shadows, how smooth the camera is, what is in front of what), linked maps, a Pokémon that follows, a player on a bicycle or surfing, the feel of the pace.

## 19. H5.2 as built (2026-12-28)
**Then:** "Somebody comes along / stays behind" (effect `companion`: `do` join / leave, `who`), in every Then and as a step of a scene (👣). **When:** "Somebody is with the player" (`with_player`: `who`). **Steps:** Pose, and "everyone in the picture" (`*`) for looks and bubbles.

**How it works**
- `World::Companions` (819). `$world.companions` = who, in order (save version 7). It is the character's own event (`World::PlacedEvent#companion`), made on every map by `World::Stage.present`; `World::Places` leaves their places out on the current map and on linked ones.
- They walk in PSDK's own line (`set_follower`): ledges, slopes and stairs are its business, and a Pokémon that follows is behind them. Ours is what PSDK lacks: coming up to the player (`World::Paths`), being there on every map (`on_warp_end`), over the border of linked maps
  without a jump, after a scene, and being left out on a bike, on water, on a rock face or while the player is not shown.
- More than 3 tiles behind = lost: they walk up again; after 15 seconds, or with no way at all, they are put behind the player.
- A scene borrows them as everybody else. "Comes along" in a scene ends the borrowing at once (they set out while the scene goes on); "stays behind" leaves them where the scene has them.
- They keep nobody from passing, but can be talked to, also the second and third. Their own jobs (trainer's sight, blocking a path) rest meanwhile. Barks at most every 30 seconds.
- **Pose** (`Stage::Pose`): a part of any walking picture (4 x 4 parts), picked in Studio by clicking it; the row of the side they look to, or always one row; still, again and again, or once. Until they walk, "ends the pose", or the end. A state change does not end it.
- Studio: `src/utils/memory/companions.ts` finds who comes along anywhere in the project. Nobody can say where such a character is without knowing the moment, so `sceneMoments.ts` claims nothing about them ("no way", "on another map" would be false alarms).
  The map view asks "Doran is with the player" in "As if" only for them; then their tile is empty. Checkpoints: fact `with:doran`.

**Different from the spec**
- The pose is not a picture for one step with an end inside it, but two entries: "takes a pose" and "ends the pose" (as for the screen).
- "Everyone" leaves out the player, signs, doors, items and extras that are things (a picture of their own), and whoever is walking.
- **Also here: Studio warns when the camera is told to look at another map** (missing in H5.1, found by the owner). It says so when it knows which map the scene is on.
- "The player is in …" (playtest 3) came with H5.3a (section 20).

**Tests:** `custom/tests/world/world_companions_test.rb` (PSDK's real followers, characters, player and `Yuki::FollowMe`; 150 random journeys with joining, leaving, doors, bikes, scenes), six in `scene_play_checks.rb`, `custom/tests/render/scene_along.tsx` (23), `custom/tests/scenes/along.mjs`
("Morning at home" written with keyboard and mouse, then played by the game's code). Shared driver of both stage tests: `stage_driver.rb`. Speed: 0.00007 ms a frame with nobody along, 0.002 ms with two.
**Untested until the playtest:** pictures on the screen (who is drawn in front of whom on one tile, shadows, the first moment after a door), real slopes, stairs, ice and bridges, real linked maps, getting on and off a real bike, a battle and what follows a lost one.

## 20. H5.3a as built: scenes that start in an area (2026-12-28)
H5.3 is delivered in two parts, because the owner needed this one first ("how do I make Doran walk up to the player without talking to him?"). **H5.3b** is the stage (section 21), **H5.3c** "Try every start" (section 22), **H5.3d** "Elsewhere".

**In Studio**
- Map view, card of a spot or area: **Scenes that start here › ＋ A scene starts here** (a scene that exists, or a new one), "only when …", only the first time / every time. Scene page, tab **What starts it**: the same from the other side ("It starts by itself", ＋ When the player walks somewhere…).
- **When: "The player is in a spot or area"** (`inside`, `place: "map012.a1"`), everywhere questions are asked. "Visited" stays true for ever; this is true only while they stand there.
- A start is nothing new in the data: an ordinary situation with a scene, in the Memory folder `scene_starts`, which can be opened and changed on World › Memory. `src/utils/memory/sceneStarts.ts` reads and writes them (`readStart`, `startWhen`); a situation written by hand is recognised when its When is the place, or "all of" with exactly one place in it.
- ▶ Play this scene begins in the middle of the area when nobody and nothing else says where. The camera on another map is noticed from the first step, since the map of the start is known.
- Fixed on the way: words typed right after a step was put into an emptied scene were lost; they begin a new line now (`ScenePage.tsx`, `keyDown`).

**In the game**
- `place.left` (810), the opposite of `place.entered`; not remembered. `$world.inside` holds strings. People, looks and lines that ask it are looked at again when the player walks in or out.
- The situation runs when its When *becomes* true: on walking in, or while standing there when the rest becomes true. The scene starts between two steps.
- **An opening scene:** a new game that begins in the area, or on the map, plays it (before, nothing that was true from the start ran). Only for situations with a scene, only when they ask for a place. The same happens on loading a save that is older than the situation while the player stands there.
- A test start (▶, a checkpoint) inside the area does not start it: the player is there, they did not come there. Walk out and in.

**Tests:** `custom/tests/world/world_starts_test.rb`, `custom/tests/render/scene_starts.tsx` (11), `custom/tests/scenes/starts.mjs` (13; "Money is short again" made with mouse and keyboard, then played by the game's code: the player walks into the yard, Doran comes, speaks and comes along).
**Untested until the playtest:** the real game window; an area across the border of two linked maps; walking in on a bicycle or while sliding.

## 21. H5.3b as built: the stage (2026-12-28)
H5.3b as planned was too big for one playtest: "Try every start" is H5.3c, "Elsewhere" H5.3d. Playtested OK by the owner 2026-12-29.

**In Studio**
- **▦ Stage** beside ▶ Play: on the page of a scene, and at scenes in line cards (map view, Characters, Quests). The map view opens on the scene; ✕ or Esc goes back to where one came from, at the same step. The list of maps goes away meanwhile.
- **Looking:** everyone at the chosen step; the frame of the camera (outside of it the map is dimmed); the way of a walk with its seconds; words, bubble, pose, colour, picture; what cannot be seen is told ("gives Potion"). ⏮ ◀ ▶|, or a click on a step at the side.
- **Arranging:** drag somebody onto a tile (walks, runs, looks, appears here) or onto somebody else (to them, in front of them, behind them, looks at them); or click them, then a tile. Drag the end of a way; drag its middle over a tile to bend it (click the dot: straight again); drag the frame of
  the camera. "Not here" lists people of the scene who can come in. Every action is one ordinary step behind the chosen one, or changes the chosen one, and one Ctrl+Z.
- **▶ On the map** plays it from the chosen step (from the beginning when the last one is chosen), 60 pictures a second. Nothing is given or changed.
- **Assuming …** at the top: one list for each question, "if" and battle. A step chosen inside an answer sets it.
- **Where it starts** is where ▶ Play starts: beside somebody, in the area, or a tile. At "start" the player can be dragged. "As if" is one for the whole scene, also over several maps; it begins as the map view's.
- **New in the data:** `via` of a walk (tiles it goes through; absent: the shortest way). As text: `[walk vex to 12 7 8, through 12 3 4]`. In the settings: "through …", "The shortest way again".

**How it works**
- `src/utils/dialogue/stageMoments.ts`: a scene from one start, one moment of the story and one answer to each question, step by step, with the rules of `World::Stage`. **It exists twice: change both.** 300 random scenes are played by the game's code and compared after every step (people, looks, camera).
- `sceneMoments.ts` (the notes at the steps, H5.1) stays: it says what is certain *whenever* the scene is played. On the stage the walks at the side show the stage's times.
- `stageStart.ts` (who is there), `stageTimeline.ts` (when, for ▶), `stageEdits.ts` (what the mouse writes); `src/views/components/world/stage/` (`SceneStage`, `StageCanvas`); `useStage.ts` (opening and closing; the scene is in the address, `state.stage`). The canvas shares the pictures of the
  map view, not its editing: nothing on the stage can change a place.
- Game: `World::Stage::Walk` takes `via`, piece by piece; a tile nobody can get to is left out, with a word in the console.

**Found and fixed on the way (game)**
- Somebody who walked behind another and then "appears" elsewhere, or is gone, went back behind them.
- "This person" counted as there after they had left under their own name.
- "Go to" on the same map: Studio thought everybody was back at their places. They stay; the notes and "Play from here" know that now.

**Different from the spec**
- No second canvas mode in `MapCanvas` but a small canvas of its own.
- The frame of the camera is 20 × 15 tiles and is not stopped at the edge of a map: PSDK does that only with the map linker switched off.
- The player is a blue token: which picture is played is only known in the game.
- A step names "the nearest sailor"; of several background people of a type only that one can be dragged, and the menu says so.
- A way over the border of two linked maps is a real one since H5.3c.1 (section 23). Barks, wandering people and other events do not move on the stage.
- Somebody who walks "meanwhile" is at the end of their way at the next step; ▶ On the map shows them walking.

**Tests:** `custom/tests/render/scene_moments.tsx` (27) with `custom/tests/world/moments_checks.rb` (300 scenes, step by step), `custom/tests/scenes/arrange.mjs` (32, mouse and keyboard) with `custom/tests/world/arrange_studio.rb` (the arranged scene played by the game's code); bent ways in the random scenes of `world_stage_test.rb`.
Speed here: the moments of 200 walks about 15 to 40 ms; the next step of a scene of 200 shown in 15 to 40 ms, a change in about 30 ms.
**Untested until the playtest:** everything in the real Studio window (real map pictures, sprites of other sizes, the speed on the target PC), pictures of `graphics/pictures`, the look of colours beside the game's.

## 22. H5.3c as built: "Try every start" (2026-12-29)
**In Studio**
- **Try every start** in the bar of the stage. The scene is played from each tile it can really begin on, with every answer; a dot on each: green, or orange where a step does not work. A click on a dot begins there. Below the bar: how many tiles, and each step that
  does not work with its reason and **Show** (goes to such a tile, with the answers it needs, at that step; pressed again, the next tile). What fails wherever it starts is told apart ("from everywhere").
- **Put first: the player walks to 8, 11**: only offered when it was tried and then works from everywhere. For a talk the player looks at them there and they turn to the player again. One Ctrl+Z. Without such a step it says so.
- It is tried again by itself after every change, and when "As if" changes, bit by bit (12 ms at a time) while one goes on working.
- **▶ Play begins on the tile that was chosen** ("next to Doran, on the left"), until the stage is left.

**Which tiles**
- *A talk:* the sides of whoever starts it (everybody whose line plays the scene; its main character only when nothing starts it yet), across a counter too. *An area or spot:* every tile one walks in by, with the side one comes from: a step, stairs, down a ledge, over the border of a linked map, out of a door
  that leads there. When its start has another condition also every tile inside, because the rest can become true while the player stands there.
- Tiles nobody can walk to are left out (closed pockets between trees, behind a counter): `reachable` in `paths.ts`, from the doors and borders of the map and all of its largest part. The number left out is told at the name of the start.
- Not tried, but said: somebody who comes along (a talk can be anywhere), "comes to a map" and starts without a place.

**How it works**
- `src/utils/dialogue/everyStart.ts`: `startGroups` (where), `troublesFrom` (one tile, all answers; 40 plays at most, answers nobody gave yet first), `tryStarts` (a generator: whoever asks decides how much at once; last the cure, tried with at most 8 tiles). `useEveryStart.ts` runs it, `EveryStartPanel.tsx` shows it.
- It plays with `stageMoments`: no third copy of the rules.
- Game (816): a test start takes `side` (from which side of them) and `turn: false` (the player walked into a place: nobody looks up).

**Found and fixed on the way**
- **Whoever is talked to turns to the player before the scene begins; the stage did not know that.** "In front of Doran" was the wrong tile there when the player stood at his side. `StageStart.turned`; people who "keep their direction" do not turn.
- ▶ Play on a scene that starts by itself in an area let its main character look at the player, which the real start does not.

**Limits**
- Everybody stands where their place says: who wanders about may be somewhere else. "Go to" of another scene as a way into an area, holes and scripts are not looked at. Ways by surfing are none.
- The answers inside another scene that is played by a step are not varied.
- A person whose looks and movement come from an old event graph is taken to turn to the player.

**Tests:** `custom/tests/render/every_start.tsx` (25), `custom/tests/world/world_every_start_test.rb` (PSDK's own player talks to Doran from every side and walks into the area by every tile with the key held down: 312 starts of 24 random scenes begin on the tile Studio lists and go as Studio says; three more seeds were run once), `custom/tests/scenes/every.mjs` (15, mouse).
**Untested until the playtest:** the real Studio window and its speed on the target PC; ledges, stairs and slopes as ways into an area (read in PSDK's source, tried in Studio's copy of the ground only); linked maps.

## 23. H5.3c.1: maps that lie side by side (2026-12-29)
**Found by the owner:** Tomas stands on the map beside this one and walks over to the player. The game does it; the stage said "Tomas is not here at this moment", from everywhere. The stage only knew the people and the ground of one map.

**Now, as the game has it** (`src/utils/map/linkedMaps.ts`, `peopleAround` in `stageStart.ts`)
- People near the border of a linked map are on this one too, on tiles beyond its edge: within `maplinkerOffset` of the project (10 tiles east and west, 7 north and south, plus one), as `World::Places.near_border?`. Of somebody with several places there one place near the border is enough.
- Everybody but the player can walk over the border, up to 12 tiles beyond it (`World::Paths::BEYOND`), with the walls and water of that map. `groundAround` is the ground for them, `groundOf` that of the player.
- Somebody who is too far from the border: the note says so, with the name of the map. The player told to walk over the border: "use Go to".
- A tile beyond the edge that is clicked or dropped on is written as a tile of that map; bends as well.
- The notes on the page of a scene (`sceneMoments.ts`) called such a walk wrong ("is on another map"). It now has its time instead.
- Found on the way: a goal just outside of the map was taken for the tile at the other end of the row before (`findWay`).

**Not known to Studio:** the old map linker (three shared tiles, "isOldMaplinker"); a linked map that was never converted (nothing is said about ways there). The page of a scene does not say that somebody is too far from the border, the stage does.

**Tests:** `custom/tests/render/linked_maps.tsx` (13), `custom/tests/world/world_linked_maps_test.rb` (PSDK's own map linker: the owner's scene from every tile of its area, and 150 random scenes near two borders, are in the game as on the stage; five more seeds were run once), `custom/tests/scenes/every.mjs` (three more).

## 24. H5.3d as built: "Meanwhile, somewhere else" (2026-12-29)
**In Studio**
- Two steps in the "/" menu: **Meanwhile, somewhere else** (also "/meanwhile gate" for a named spot) and **Back to the player**. Settings: the place, seconds through black each way (0: a cut), with or without the sign of the place's name. As text: `[meanwhile 13 6 6, 0 s, with name]`, `[back]`.
- The stage goes to that map with the step: its people, no player, a note in the bar where the player is. Everything can be arranged there as usual. ▶ On the map, "Try every start" and "Play from here" know it.
- Told: a step, a question or a battle that needs the player while they are not there; a place on another map than the one shown; "back" when nothing is shown.

**Rules** (the same in the game and on the stage)
- *Who is there:* everybody whose place it is at this moment of the story. Not the player, not who comes along with them, on their own map neither (another part of it). "The nearest sailor" is the nearest to the tile that is shown.
- *A map stays as the scene left it* until the scene is over or the player goes somewhere: one can cut back and forth, also over "back to the player".
- *The player's map waits:* nobody on it moves, not a pixel. What the story changed meanwhile has happened when it is seen again. Who joins or stays behind meanwhile does it then.
- *Music:* the place's own, then what was played before, from where it was. Music the scene has put on goes on over all of it.
- The end of the scene, a battle and "Go to" go back by themselves. A question works there too, but Studio says that nobody is there to answer.
- *Nothing starts by itself* on a map that is only shown: no autorun, no parallel process, no trainer who sees somebody.

**How it works (game):** `World::Elsewhere` (820). Not the map change of "Go to" with everything put back, as planned, but a **second `Game_Map`** in place of the first, which is not touched: with it go what the game's modules know about a map (`PARTS`: who is watched, who listens to
signals, jobs, the stage, PSDK's map linker and path requests), the zone and the weather. So the way back is exact by construction, and nothing has to be recognised and undone. The player's own values are kept and given back (`Game_Player#world_keep`).
- `World.map_id` is the map the player is really on, `World.elsewhere?` whether another place is shown. **Every question about "the map" asks `World.map_id`, never `$game_map.map_id`.**
- `PFM::Environment#load_zone_information` is used for light and weather, with a copy of the lists of known places.
- PSDK's events of a warp (`on_warp_start` …) are not called: they are what makes a visit. A save written meanwhile (scripts only, the menu is closed) has the player on their own map.
- Studio: `show`, `comeBack` and `changeTo` in `stageMoments.ts` (`State.away`, `State.others`, `State.company`), `away` in `sceneMoments.ts`, `backFirst` in `scenePlay.ts`, `ElsewhereForm`.

**Found and fixed on the way**
- Somebody told to walk behind another cut the last corner in one diagonal step when they had to go round somebody (game); the stage did not see that they go round people.
- The stage lost somebody who comes along after "Go to" when the scene had had them do something before, and moved them when the player only turned.
- "This person appears" on another map did nothing in the game.

**Limits**
- A map with parallel events for its atmosphere (lights switched by an event, for example) stands still while it is only shown.
- The dark of a cave with lamps (PSDK's DynamicLight) is that of the player's map: it is switched off meanwhile, and a cave that is shown is not dark by itself. "Screen takes a colour" helps.
- Loading a map for the first time takes as long as "Go to" does; coming back is only drawing.

**Tests:** `custom/tests/world/world_elsewhere_test.rb` (57, with PSDK's own environment, weather and followers: everything that is saved is compared before and after) with `elsewhere_studio.rb` (250 random scenes that cut between three maps, two of them side by side: after every step the game shows what the stage
shows; nine more seeds were run once: at most two scenes in 250 differed, none because of this step — somebody whose place is the tile "Go to" puts the player on, somebody still on their way behind another, a companion whose tile is taken), five in `scene_play_checks.rb`; `custom/tests/render/elsewhere.tsx` (25); `custom/tests/scenes/elsewhere.mjs` (17, keyboard and mouse).
**Untested until the playtest:** everything on the real screen (the moment of the cut, fog and panorama of the other map, weather, the sign with the name, a Pokémon that follows after the way back), how long a big map takes on the target PC, music from where it was.

## 25. H5.4 as built: at the same time, skipping, black bars (2026-12-29)
### At the same time
**In Studio**
- **Making one:** drop a step on the *middle* of another (its edges still mean before and behind); choose several (Shift+click) and press **⧉ At the same time**; or "/" › At the same time. Steps that cannot be in it (questions, battles, "Go to", changes, another scene, waits) go beside it as before.
- **Its timeline** opens below the chip while it, or a part of it, is chosen, on the scene page and beside the stage. A row for each person, the camera, sound, the screen and the words. Drag a bar: it begins later. Let it go at the end of another bar (a line shows it): it begins **when that is over**,
  and moves along when that gets longer. Drag it away again: half a second after, or before (below 0). The end of a camera, colour, picture or fade can be dragged. A click on a bar opens its ordinary settings, with "begins … s after …" on top and **Take out**. **Take apart** makes single steps of it again.
- A dashed bar is a walk whose length nobody can know on the page; on the stage every length is known. Words are as long as it takes to read them.
- On the stage it is one step; a chosen bar shows the moment of that part, and what the mouse does then becomes one more part behind it. ▶ On the map plays all of it together. As text: `[at the same time]` with the parts indented below it, `[at 0.5]`, `[after 1, -0.5]`.

**Rules** (the same in the game and on the stage)
- One person, the camera and the words do one thing at a time, in the order they begin. In a circle, or hanging on something that is gone: it begins with the step. A part never begins before the one it hangs on does.
- **Words wait for the reader.** If the next words are due while a box is open, the clock stands still until it is read; whoever walks goes on.
- "The camera looks at Vex" while he walks looks where he is just then; to keep him in the picture there is "follows".

**In the data:** block `together` with `blocks`; each part has `start: { at, after? }` (seconds; `after` = the id of another part). A step taken out loses it.

### Skipping
- **Hold the menu key (X; V on the keyboard) for a second.** After a moment a ring in the top right corner fills; the screen goes dark for a fifth of a second, everything until the next question or battle, or the end, is done at once, and the picture comes back. A tap skips nothing and shows the key and "Hold to skip" for two seconds.
  The key has to be let go before it counts again, so nobody who holds on skips what comes behind a question.
- **"The player can skip it"** below the settings of every scene, also one in a line. Off: neither it nor a scene that plays it can be skipped while it is played; a scene around it is skipped up to there.
- What happens at once: every change; people at the end of their ways (areas they would have crossed were crossed); camera, colour, picture, bars, music and background noise. Not heard or seen: sounds, jingles, cries, bubbles, hops, flashes, shaking, words.

### Black bars
Two more choices of "Screen": **gets black bars**, **loses the black bars** (also "/bars"). 11 % of the height each, above the map and below pictures and words. They stay through "Go to" and are gone at the end by themselves.

**How it works (game)**
- `World::Together` (821): each part runs through the ordinary methods in a fiber of its own, inside the one of the interpreter. PSDK's message stops the interpreter until it is read; here only its part waits (`Running#read`).
- `World::Skip` (822) has only the key, the dark and the ring. While it is on, `World::Scenes.at_once` is true and the steps ask that: `world_wait` waits no frame, `world_stage_node` uses `finish`. **A new kind of step has to know what `at_once` means for it.**
- `World::Stage.hurry` (everyone arrives), `bring_along` (who walks behind somebody goes along at once), `look_again`. `Walk#finish` leaves the trail of the whole way now; before, "Play from here" lost the guards who walk behind somebody. `World::Places.pass_over`, `put_down`: areas on the way, and a jump of the player.
- What is done at once is done in the order in which it would have changed something (`each_in_order`, `Part#late?`), the same as `inOrder` in Studio (`src/utils/dialogue/together.ts`). **It exists twice: change both.**

**Different from the spec**
- The words "hold to skip" come at every tap, not once in a game: who taps wants to know. Nothing has to be saved for it.
- No rule "shorter than 5 seconds: nothing to skip": how long words take is up to the reader, and skipping two lines does no harm.
- The timeline has no ▶ of its own: ▶ On the map (stage) and ▶ Play from here do it.

**Limits**
- After skipping somebody may look another way than after watching (about 1 in 500 random scenes): which side they come from depends on whom they had to go round.
- Somebody told to walk *to* a person who walks at the same time meets them where that one is when it is skipped; watched, that depends on how long the player reads.

**Tests:** `custom/tests/world/world_together_test.rb` (PSDK's own message; 200 random scenes watched and skipped at a random frame, everything compared; 8 more seeds of 300 were run once), `together_studio.rb` (200 random scenes of Studio: the game shows what the stage shows; 7 more seeds were run once without a difference; and the scene made with the mouse, to
the frame), one in `world_elsewhere_test.rb`; `custom/tests/render/together.tsx` (24; `yard.tsx` has the ground and people it shares with `scene_moments.tsx`); `custom/tests/scenes/together.mjs` (21, mouse and keyboard).
**Untested until the playtest:** everything drawn (the ring, the dark, the key's picture, the bars and what is in front of them), closing PSDK's message box in the middle of a word, skipping over a real "Go to" and before a real battle, the feel of holding the key for a second, a gamepad.

## 26. H5.4.1 as built: "At the same time" repaired (2026-12-30)
Found in a review after H5.4; the owner agreed to all of it. Skipping works as before (one hold: up to the next question or battle).

| Was | Is |
|---|---|
| The button for several chosen steps was missing where the settings are not at the side (narrow page, line cards) | Choosing several (Shift+click, Shift+arrows) opens their settings **below the last one**, with the button |
| It was missing, without a word, when the first chosen step cannot be a part | The others are joined; the page says which steps stay beside it, or why nothing can be joined |
| A bar behind "Lyra walks behind Doran": Studio showed it at once, the game waited | Both: it begins when Lyra is there, which is when Doran's walk is over. Her bar is as long as that. Behind somebody who stands: when she is behind him. Only his **first** walk counts, as she goes along only with that one |
| What hangs on a jingle began at once | When it was heard to its end; the same for a sound and a cry. Their bars are as long as their files. **The step itself does not wait for a sound**, as nowhere in a scene. `.mid` and missing files: at once |
| A copied bar lost its time (words) or got it as raw data (all else) | Pasted into the same timeline it begins as the first one did, also when that hung on something; into another one at the second at which it was seen; outside it is an ordinary step |
| Two hops were drawn 0.67 s and took 0.5 s | 14 frames a hop in both, for everybody (PSDK's own is shorter for those told to run) |
| Changes (Then) could not be a part | They can: "/" and ＋ offer them, chips can be dropped, a row "changes". A gift that says so opens a box: it takes its turn among the words |

Also: steps pasted into a timeline begin one after the other behind the chosen bar; what cannot be a part goes behind the whole. Copied parts are short as text (`[walk ...] [at 0.5]`).

**Found while testing, older than this:**
- Skipping crashed the game (`Follow#go_to`) when somebody who walks behind another was just taking their last step; and when the one in front was, the other ended on the same tile. Both repaired.
- Whether somebody went along with a second walk right behind the first depended on who came first on the map. Now never, as the stage shows it.
- Studio took a walk without a way for as long as it is drawn; the game puts them there at once.

**How it works**
- `World::Together.leads` / `leadsOf`: the walks somebody goes along with who is behind another, over several people; never one that waits for them itself, so nobody waits for ever. `Order#span` / `spanOf`: from when to when a part takes.
- `World::SoundLength` (821) and `src/utils/soundLength.ts` read the length from the file (ogg, wav, mp3). PSDK's drivers know it only while it plays, each in its own unit, and a skipped scene plays nothing. Nothing is saved in the scene, so a replaced file is right by itself. Studio reads in Electron's main process (`readSoundLengths`), because a media player gives no length for files that come through `project://`.
- `Part` (821) is kept in `psdk.dat`: another member would make every compiled project unreadable. What is worked out from the parts is kept beside them.

**Limits**
- Whoever is far away when the one in front sets out arrives later than drawn (the game waits for them).
- Somebody who leaves the picture behind another is gone about a quarter of a second after that one; the bar ends with the first.
- Several bars cannot be chosen at once.

**Tests:** `world_together_test.rb` (about 20 new; a quarter of the random scenes now have somebody who walks behind another, a sound and changes, with something hanging on them; of six seeds of 300 scenes 6 scenes differed, those looked at because somebody stood in the way), `together_studio.rb` (the same in Studio's scenes, whose random numbers had come round again after 80 scenes; and the lengths of nine sound files),
`custom/tests/render/together.tsx` (41), `sound_lengths.mjs` (3), `custom/tests/scenes/together.mjs` (33).
**Untested until the playtest:** the length of real jingles against what is heard; Studio reading them in Electron; a gift with its box inside a timeline in the real message window.

## Not in H5
A partner in battles; schedules, crowds, walking between maps (H3); zoom; weather and light as steps (world kit); several pictures at once; recorded voices; scenes during battles; using the timeline for screens (screen editor).

## Playtest H5.1
1. A scene with Doran: he walks to a tile behind a house. Does he find the way round? Then runs back. Is the pace right?
2. A Then that changes a quest, and with it Doran's look or place, *while* he walks ("goes on meanwhile"). Does he arrive?
3. Stand in his way. What happens?
4. Camera to the gate, two lines, back. Is it smooth? Then make the player walk while the camera is away: does it stay?
5. Vex, who is on no map, comes in with two guards, talks and leaves the picture. Go away and return: are they gone?
6. Player looks at the gate, then three lines by Doran: does the player keep looking at the gate?
7. The same in the dark: put people in position between "dark" and "back to normal".
8. ▶ Play from here in the middle: does everyone stand right?
9. Save afterwards, load: is everyone where they should be?

## Playtest H5.2
1. Write "morning at home" (section 17). Does Doran come along?
2. Walk with him through a door, over the border of two linked maps, round corners, through a narrow path, on the bicycle. Does he ever get stuck or jump?
3. Talk to him: are they his lines? Add one with "Doran is with the player" and "the player is on the map …". Does it come?
4. Save, load. Is he still there? Is nobody standing at his usual place?
5. A scene in which he walks away from the player and back. Then one in which he stays behind.
6. A battle, then a Pokémon Center after a loss: is he still with you?
7. Pose: kneel, two lines, get up.

## Playtest H5.3a
1. Draw an area, "＋ A scene starts here", a new scene: Doran walks to the player and says something. Start the game outside, walk in. Does he come?
2. Out and in again: nothing (only the first time). Set "every time": does it come each time?
3. "Only when" a stage of a quest: walk in before that stage, then at it.
4. A line of somebody with "The player is in a spot or area". Is it said only there?

## Playtest H5.3b
1. Without reading anything: open your scene on the stage and make Vex take another way. Where did you stop or look for something?
2. Go through the steps with ◀ ▶. Then ▶ Play this scene: is it the same in the game?
3. Drag someone on the stage, close it: is their place on the map unchanged?
4. Bend a way: drag its middle over a tile. Does he go through there in the game?
5. The same from a line on the map view: open its scene with ▦ Stage, change something, Esc.
6. How quick is it on your PC: ▶ On the map, zooming, ◀ ▶?

## Playtest H5.3c
1. A scene of a line in which somebody walks to a tile right beside the person who is talked to: ▦ Stage, **Try every start**. Is one dot orange? Press **Show**.
2. **▶ Play** at the side. Does the game begin on that side, and does it go wrong as Studio said?
3. **Put first: the player walks to …**. All green? Then talk to them from every side in the game.
4. The scene that starts in your area: are the dots where you can walk in? Click one, ▶ Play.
5. Is the panel in the way, or slow on your PC?

## Playtest H5.3c.1
1. The scene with Tomas on the next map: ▦ Stage, Try every start. Green? Is he seen on the next map, and does his way lead over the border?
2. ▶ On the map, then ▶ Play: the same?
3. Drag him to a tile of the next map: does he walk back there in the game?

## Playtest H5.3d
1. "Meanwhile" on a map you have never visited, with two people talking, then back. Are you on the same tile? Is the place still unknown to the fly map, and does a quest "reach that map" stay open?
2. The same with 0 s: a hard cut. Does anything flicker? How long is the wait the first time on your PC?
3. There, here, there again: do people there stand where they were left?
4. With Doran along, and with a Pokémon that follows: are both behind you afterwards, and nobody seen meanwhile?
5. Another part of the map you are on.
6. Music: does yours go on afterwards? With music of the scene's own over both places?
7. ▦ Stage: go through it with ◀ ▶|, drag somebody on the other map. ▶ Play from here in the middle of it.
8. Save after the scene, load: is all as it should be?

## Playtest H5.4
1. Vex walks and the camera follows while the guards go round Doran. Write it as single steps first, then drop them on each other. Which was easier?
2. Make Vex's way longer: do the steps that hang on it move along?
3. Words in the middle of it: read them slowly. Does anything run away from you?
4. Skip the arrest at the start, in the middle, and with a question in it. Are the items, the quest and all people as after watching?
5. Mash the talk key through a scene: is anything skipped that shouldn't be?
6. Tap the menu key once in a scene: is "Hold to skip" shown with the right key? Is a second the right time?
7. Black bars, two lines, a picture, bars away. Are the words in front of them?
8. Switch "the player can skip it" off for one scene.

## Playtest H5.4.1
1. In a line card (Characters or map view): Shift+click two steps. Is the button "At the same time" below them? Does it still work on the wide page?
2. Choose a wait or a question first, then two walks. Does it say what stays?
3. Vex walks; a guard walks behind him; Doran looks up when "guard behind Vex" is over. Does the bar begin at the end of Vex's walk, and is it so in the game?
4. A jingle, and words that begin when it is over. Do they come when you no longer hear it?
5. Click a bar, Ctrl+C, Ctrl+V: is the copy at the same time as the first?
6. Doran hops twice and somebody looks at him when that is over: the same on the stage and in the game?
7. Add "Give, take or change something" to a timeline, once a flag or money, once an item with its message. Does the item's box wait for the words before it?
8. Skip a scene in which somebody walks behind another, a few times at different moments: no crash, and everybody where they are after watching?
