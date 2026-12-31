# A larger picture: the test (2026-12-31)

Status: **built and measured by the owner 2026-12-31 (Results); the maps look good to him. Decided the same day: the size stays a setting that can be changed at any time, none is fixed for good. PSDK's screens are not changed now. What is left comes with the screen editor.** Nothing of it is on at 320 × 240.

## Why
The owner showed Pokémon Renaissance (PSDK): much more of the map, longer lines of text. Measured in his screenshot: one drawn pixel is exactly 3 × 3, so the picture is about 480 × 270. He wants to try it, but **prefers performance to resolution**. His screen: 1920 × 1080.
Decided before P1.1, because the life story page, cameras and maps depend on the size.

| | 320 × 240 (now) | 400 × 240 | 480 × 270 |
|---|---|---|---|
| tiles seen | 20 × 15 | 25 × 15 | 30 × 17 |
| drawn | 1 | 1.25 times | 1.69 times |
| window at scale 3 | 960 × 720 | 1200 × 720 | 1440 × 810 |
| fills 1920 × 1080 | no | no (1600 × 960 at 4) | exactly, at 4 |

Smaller widescreen sizes that fill 1080 (384 × 216) are lower than 240 and cut PSDK's menus.

## How it works
- The size is the project's own setting: Studio › Dashboard › Display › Game resolution. Only 320 × 240 or larger.
- Fork: `scripts/8_World_Picture.rb` (new, loaded last but one). At 320 × 240 it replaces nothing. Otherwise it works out the other numbers from the size (camera, tiles drawn and seen, people of joined maps), so nothing else is typed.
- `Viewport.create(:main)` stays 320 × 240 and stands in the middle: menus, bag, battle. Inside `World::Picture.whole { }` it is the whole picture: map, light, messages of the map, skipping, pictures of the map. **Anything new that belongs over the map and makes a viewport of its own has to do so inside `whole`.**
- A picture of the map taken for a menu or a battle is cut to the middle.
- A map without neighbours that is smaller than the picture stands in the middle (PSDK's clamp would stop the game). 818: the camera of a scene does the same.

## Not adapted in the test
Menus and battle keep their size, with black around them. Rain, sandstorm and fog were made for 320 × 240 and leave a strip free. The mining game's background. Studio's stage and its "can be seen" still count 20 × 15 tiles. All of this comes with the screen editor.

## Tests
`custom/tests/world/world_picture_test.rb` with 320 × 240, 400 × 240 and 480 × 270 (35, 36 and 36 checks, Ruby 3.0): every method it takes hold of exists in PSDK; frames; what is cut; PSDK's own player and map in the middle, in corners, in a room smaller than the picture. **Not tested: anything that is really drawn, and speed.**

## Results (owner's PC, 2026-12-31, window scale 3)
Map 20, 48 × 96 tiles, 1 linked map. More events are loaded with a wider picture (28, 36, 41), as more of the joined map is seen. fps · slowest 1 % in ms · game work a frame in ms:

| | 320 × 240 | 400 × 240 | 480 × 270 |
|---|---|---|---|
| the map as it is | 60.0 · 19.2 · 2.05 | 60.0 · 20.4 · 2.21 | 60.0 · 19.0 · 2.87 |
| 50 walking | 60.0 · 20.2 · 3.93 | 60.0 · 19.7 · 4.04 | 60.0 · 20.3 · 4.25 |
| 100 walking | 60.0 · 19.9 · 5.35 | 60.0 · 19.9 · 5.65 | 60.0 · 21.0 · 5.43 |
| 200 walking | 58.3 · 34.1 · 8.74 | 58.2 · 28.8 · 8.03 | 58.8 · 27.3 · 8.34 |
| 25 walking on screen | 52.8 · 22.1 · 5.56 (one hitch of 952 ms) | 60.0 · 19.4 · 6.22 | 60.0 · 18.5 · 6.06 |
| 25 on rounds | 60.0 · 20.9 · 5.92 | 60.0 · 24.6 · 6.54 | 59.9 · 23.4 · 6.92 |
| 50 on rounds | 60.0 · 20.6 · 7.50 | 60.0 · 20.7 · 7.71 | 58.7 · 24.5 · 8.81 |
| 100 on rounds | 59.6 · 23.1 · 10.25 | 59.2 · 28.7 · 10.80 | 58.4 · 30.7 · 11.37 |
| crowd of 100 | 59.4 · 26.8 · 8.91 | 58.1 · 28.1 · 9.32 | 59.9 · 20.7 · 8.81 |
| crowd, 25 on screen | 59.8 · 20.2 · 7.18 | 59.9 · 20.6 · 7.81 | 59.8 · 21.1 · 8.37 |
| crowd, 50 on screen | 59.0 · 27.5 · 9.23 | 59.9 · 27.8 · 8.40 | 59.1 · 28.3 · 8.91 |

The size costs at most about 1.3 ms of game work a frame; 400 × 240 is hardly cheaper than 480 × 270. What costs is the number of people: with 480 × 270, 50 on rounds is the edge (100 before). The frame rate is held at 60 by the screen, so room above it does not show. Not measured: full screen (scale 4), battles, rain.

## Left for the screen editor (earlier only if the owner asks)
Studio: a list "Picture size" instead of two numbers; the stage and "can be seen" use the project's size (`VIEW` in `stageMoments.ts`, `SCREEN` in `crowds.ts`). Game: rain, sandstorm and fog fill the picture; behind menus the darkened map instead of black. The menus themselves. Still to be tried at a larger size: talking with a portrait and a question, a scene, a small room, a battle, full screen at scale 4, rain.

## Playtest
1. Three sizes, the same save, the same map, F8 each time. The results go to `speed_check.txt` one below the other.
2. With each larger size: walk to the edge of a map, into a small room, over a border; talk, with a question and with a portrait; a scene with camera and black bars; open the menu and the bag; a wild and a trainer battle.
3. Back to 320 × 240: everything as before.
