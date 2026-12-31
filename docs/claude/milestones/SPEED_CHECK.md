# Speed check (before H4 and H3), 2026-12-27

Status: **done 2026-12-27.** Two runs on the owner's PC; results and what follows from them are in the section "Results".

## Why
H3 (schedules and walking) and everything after it put many more people on a map. The target PC (Intel HD 4400, 8 GB RAM)
decides how many. Nothing can be measured from Claude's side: the check runs on the owner's PC.

Found while building it: **PSDK updates every event of the map every frame, on screen or not** (`Game_Map#update`,
`@events.each_value(&:update)`). Off-screen walkers therefore cost as much logic time as visible ones; only drawing differs.

## What it does
Fork `scripts/4_Systems_890_Speed_Check.rb`, loaded after the World files. Debug mode only (`Game.exe debug`).
F8 on a map starts it, F8 again stops it. A line at the top of the screen shows the step, the seconds left and the frame rate.

Nine steps, each 3 s to settle and 8 s measured (about 1 min 40 s):

| Step | Walkers | Where |
|---|---|---|
| 1 | 0 | the map as it is |
| 2-5 | 25, 50, 100, 200 | anywhere on the map, walking at random |
| 6-7 | 25, 50 | on screen around the player, walking at random |
| 8-9 | 25, 50 | anywhere, each finding a path (PSDK's pathfinding) to a new far tile every 4 s |

Walkers look like the player. While it runs: the menu is off (nothing can be saved with walkers in it) and trainers don't look
(PSDK's detection switch). Afterwards everything is as before. Leaving the map stops it.

Per step it records each frame's time and the time of the game's own work in it (`Scene_Map#update`: events, World systems,
sprites; not the drawing). Results go to the console and are added to `speed_check.txt` in the game folder:
- **fps** and the average **frame** time (16.7 ms = 60 fps),
- **slowest 1 %**: the stutter players feel,
- **worst** frame,
- **game work**: Ruby's share of a frame; the rest is drawing and waiting for the screen,
- **GC**: how often Ruby cleaned its memory during the step (each one can be a small stutter).

## How Claude reads the results
- Frame near 16.7 ms and slowest 1 % below about 33 ms: smooth.
- Low fps with small game work: drawing is the limit (sprites, map size, linked maps). Then H3 limits people on screen.
- Game work growing with walkers anywhere on the map: logic is the limit. Then H3 stops updating people far from the player
  (PSDK doesn't today) and moves off-screen people by schedule only, as the Habitat plan already says.
- Pathfinding steps much slower than random walking: H3 spreads path requests over frames more strictly and plans fewer paths.

## Playtest steps (owner)
1. Apply the PSDK patch (and the Studio patch: notes and a test only).
2. Start the game in debug mode from Studio. Go to your **largest map**, stand still in the middle, press **F8**, don't touch
   anything until the line at the top disappears (about 1 min 40 s).
3. Go to a place **where another map shows at the edge** (a linked map), press **F8** again and wait.
4. If you have a big town with many events, run it there too.
5. Send the whole `speed_check.txt` (in the game's folder), and say whether it looked smooth or stuttered at some step.

## Results (owner's PC, 2026-12-27)
Game work = Ruby's share of a frame; a frame lasts 16.7 ms at 60 fps.

| | Run 1: empty 50 × 50 map, no linked maps | Run 2: 48 × 96 map, 28 events, 1 linked map with people |
|---|---|---|
| the map alone | 0.64 ms | 1.31 ms |
| 25 on screen, walking at random | not noted | 4.6 ms (25 spread over the map: 2.0 ms) |
| 50 on screen, walking at random | 1.3 ms | not noted |
| 200 anywhere, walking at random | 3.6 ms, 60 fps | 6.8 ms, 60 fps |
| slowest 1 % of frames | at most 20 ms | 22.5 ms (200 walkers) |
| 25 finding paths | **6.2 fps**, 158 ms | **17.6 fps** |
| 50 finding paths | **1.3 fps** | **1.5 fps** |

**Walking is cheap.** People on screen cost more than people off screen on the real map (their sprites update). The linked map made
no visible difference. Off-screen people need no culling for speed at these numbers.

**PSDK's pathfinding collapses.** Its budget is 150 search steps a frame, not a time. On this PC that is longer than a frame once several
people search, and PSDK's FPS balancer then runs the game logic several times per drawn frame to catch up, so each slow frame makes
the next one slower. The search itself is slow too: no distance estimate, and a list scanned on every step. In a benchmark, A* with a
heap and a table of best costs found 20 of 25 paths in the time PSDK's search found 13.

**What follows**, for the first milestone that makes people walk somewhere (H5 cutscene moves, or H3):
- a pathfinder in the fork: A* with a heap, a budget in time (about 2 ms a frame, measured), run once per drawn frame;
- schedules walk known routes between named spots, searched once and reused, with only local detours around blockers;
- working limit: about 100 to 200 walking people per map, a few dozen of them on screen.

## After H3.1 (owner's PC, 2026-12-30)
Map 19, 48 × 96 tiles, 44 events, 1 linked map: 60 fps in every walking test. Game work a frame: the map as it is 2.29 ms; walkers over the whole map 25: 2.44, 50: 2.85, 100: 3.80, 200: 5.49 ms; on screen 25: 2.44, 50: 2.92 ms; slowest 1 % at most 21.9 ms.
The two rows "finding paths" (25: 32.3 fps, 50: 26.0 fps) use PSDK's own pathfinding, which rounds, strolls and ways to the next place do not (`World::Paths`). (A row for people on rounds came with H3.4, below.)

## Changed with H3.4 (2026-12-31)
Eleven steps, about 2 minutes: the map as it is; 50, 100 and 200 walking at random; 25 of them on the screen; 25, 50 and 100 on rounds of four stops up to 20 tiles apart, with hardly a rest (harder than any real town); 100, 25 and 50 people as a crowd strolls, the last two on the screen. The rows "finding paths" are gone: they measured PSDK's own search, which nothing uses any more.
People on rounds share 3 ms of search a frame (`World::Paths`), so "game work" may stand near that number while the frame rate stays: what counts is fps and the slowest 1 %.

## After H3.4 (owner's PC, 2026-12-31)
Map 19, 48 × 96 tiles, 54 events, 1 linked map: 59.3 to 60 fps in every row. Game work a frame:

| | ms |
|---|---|
| the map as it is | 2.70 |
| at random 50 / 100 / 200 | 3.18 / 4.24 / 5.24 |
| at random, 25 on screen | 2.82 |
| on rounds 25 / 50 / 100 | 3.24 / 4.28 / 7.67 |
| crowd, 100 on the map | 4.73 |
| crowd, on screen 25 / 50 | 3.23 / 3.75 |

100 on rounds: 59.3 fps, slowest 1 % 23.5 ms, worst frame 36.2 ms. So crowds of 100 are fine, 50 people on rounds are comfortable, 100 on rounds is the edge (the test's rounds hardly rest). Studio's warning above 30 people of crowds in one picture is too strict: 50 (`MANY_ON_SCREEN` in `crowds.ts`), with the next commit that changes code.

## Tests (Claude)
`custom/tests/world/world_speed_check_test.rb`: PSDK's own Game_Character, Game_Event and Game_Map with stubbed sprites:
F8 only in debug mode, the eleven steps and their walker counts, walkers only on walkable free tiles, on-screen walkers around
the player, people on rounds and in a crowd who really walk, cleanup (walkers, sprites, menu, detection switch), the report, stopping with F8 or by leaving the map.

**Could not be tested by Claude, run by the owner since:** the real timings; sprites of walkers in the real spriteset (added and disposed by hand
in `@character_sprites`); the text line; F8 on the owner's keyboard.
