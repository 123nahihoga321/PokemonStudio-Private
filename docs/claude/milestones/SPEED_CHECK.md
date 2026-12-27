# Speed check (before H4 and H3), 2026-12-27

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

## Tests (Claude)
`custom/tests/world/world_speed_check_test.rb`: PSDK's own Game_Character, Game_Event and Game_Map with stubbed sprites:
F8 only in debug mode, the nine steps and their walker counts, walkers only on walkable free tiles, on-screen walkers around
the player, path requests, cleanup (walkers, sprites, menu, detection switch), the report, stopping with F8 or by leaving the map.

**Untested (Claude cannot run them):** the real timings; sprites of walkers in the real spriteset (added and disposed by hand
in `@character_sprites`); the text line; F8 on the owner's keyboard.
