# Habitat H4.5 — One page to write scenes on

Status: **H4.5a built and tested 2026-12-27, waiting for the owner's playtest** (section 8 says how it was built and what differs). H4.5b not built yet. Agreed with the owner 2026-12-27. Comes before the toolkit. Two parts, each a patch and a playtest: H4.5a the page, H4.5b the picture.
Studio only: no change to the game, to the files or to scenes that exist. Follows H4.4 (`H4_MEMORY_AND_CONSOLIDATION.md`, sections 8 and 19).

## Why (owner, after the playtest of H4.4)
- Script and Outline are two editors of the same thing: each makes the other, and "Apply" replaces what is there.
- The step-by-step outline looks bad, gets too long and is not intuitive. "Intuitiveness is key for creating scenes."

Cause: every block is a full row with a form, four buttons and its own ＋, so half a second of waiting takes as much room as a sentence; and nothing shows what the player will see.

## Goal
Writing a scene feels like writing dialogue. Someone who has never seen the page can write a talk with a question in two minutes without help.
**Rule for this page: one editor, one picture.** Nothing is ever shown as a second editable version of the same scene.

**Verdia:** the arrest: Doran is speaking, a knock, the player looks up, black, the quay, Vex, a battle that may be lost: 8 rows instead of 3 screens.
**A ranch game:** a farmer's morning talk with three answers, a cry, a picture of the sick Miltank: written without opening a form except for the picture.

## 1. The first question: what can't the outline do yet?
Type a line and go on with the next; show small things small; compare two answers; undo; copy steps to another scene; show the moment on screen. Everything else (blocks, checks,
who uses it, how the game runs it) stays as H4.4 made it.

## 2. The page (H4.5a)
```
 test_stranger    folder [verdale/bridge]   main character [Lyra]        Write · Used by 2 · Problems
 ┌───────────────────────────────────────────────┐  ┌──────────────────┐
 │ Lyra   You came. I wasn't sure you would.     │  │   (the picture:  │
 │ Lyra   Someone followed you, didn't they?     │  │      H4.5b)      │
 │   Yes                    │ No, I'm sure       │  │                  │
 │   Lyra  Then we go now.  │ Lyra  Look behind. │  └──────────────────┘
 │ [♪ knock] [‼ player] [→ the quay]             │   knock
 │ Vex    End of the road.                       │   volume 100  pitch 100
 │ [⚔ Vex, may lose]                             │   (settings of the
 │   Won …                  │ Lost …             │    step that is chosen)
 │ Write what is said, or / for anything else    │
 └───────────────────────────────────────────────┘
```
**What is said** is text on the page, not a form: a name and the words. An emotion that isn't neutral, a condition and effects are small chips behind the words.
**Everything else is a chip:** icon and the shortest words that say it ("dark", "wait 1 s", "→ the quay"). Chips that follow each other share a row. A chip with a problem is
orange and says what is wrong in the settings.
**Settings** of the chosen step are at the side, one step at a time. They are H4.4's forms (`SceneBlocks.tsx`), conditions and effects included. Where there is no room at the side
(a line card, the map's panel) they open under the row.
**Paths** (answers, if / else, won / lost / away) stand side by side while each has at least 220 px, up to three; otherwise tabs with their first words. A path can be folded.
**Headings.** A line starting with `#` names the part that follows ("# At the quay"). It is today's label, so "back to" can go there. Parts can be folded: that is how a long
scene stays short.

### Writing
| Key | Does |
|---|---|
| Enter | next line, same speaker; in the middle of the words: splits the line there |
| Tab / Shift+Tab at the start of a line | next / previous speaker of this scene |
| `Lyra:` at the start | that speaker; a name nobody has asks: a new character, or only a name |
| Shift+Enter | a new row in the message box; an empty row starts the next box |
| `/` on an empty line | the menu of steps: type to find ("dark", "knock", "battle vex"), Enter takes it |
| `>` on an empty line | an answer; under a line it makes the question |
| Backspace on an empty line | deletes it |
| Alt+↑ / ↓, or dragging the handle | moves the step, also into and out of a path |
| Shift+click, Ctrl+C / X / V, Delete | several steps at once, also into another scene |
| Ctrl+Z / Ctrl+Y | undo and redo, words included |

Everything has a button too: ＋ appears between two steps under the mouse, and the last empty line says what to do. No key has to be known.

- **The Script tab goes.** Pasted text is read by the same rules as before (`conversationScript.ts`, `sceneScript.ts`), at the place of the cursor, and never replaces the scene. What
  could not be read stays as words, marked. "⋯ > Copy as text" gives the whole scene. Copied steps are this same text, so they also paste into a chat or a document.
- **Go to** already uses the game's own transition. The three steps dark → Go to → back to normal, directly behind each other, are shown as one chip "→ the quay, through black",
  with one setting for the time. Something put in between ("The footsteps fade away.") shows them as three again. The data stays three blocks.
- **Scenes written inside a line** use the same page in the line card, without the picture.

### In the code
- `useSceneEditing` (new): the scene, its words, the chosen steps, all edits, history. Undo through `useGraphHistory` with `conversations`, or for an inline scene with its speaker
  as companion. The page's parts get it instead of `OutlineContext`.
- `src/utils/dialogue/sceneRows.ts` (new, pure): blocks → rows (line, chips, paths, heading, through black). Tested without a browser.
- `ScenePage.tsx`, `SceneLine.tsx`, `StepChip.tsx`, `StepMenu.tsx`, `StepSettings.tsx`, `ScenePaths.tsx` in `src/views/components/dialogue/`. `ConversationOutline.tsx` is removed;
  `MarkerTextArea` moves out of it. `STEP_LABELS` (icon, short words, words to find it by) is the one list for chips and menu: a step of the toolkit or H5 adds one entry.
- Words are saved when the cursor leaves the line or after half a second without typing, not on every key.

## 3. The picture (H4.5b)
The game's screen at the chosen step, in the project's own size (`gameResolution`, tile and character zoom from the project's settings):
- the map from Tiled's overview, the people placed on it, the player, the tone of the screen, picture, bubble and message box with name, words and answers;
- **◀ ▶** a step back and forward, **Play** runs through it: waits take their time, a line as long as reading it takes. An answer is chosen by clicking it; if / else and battles ask
  once ("won or lost?") and remember it until the page is closed;
- a click on someone in the picture chooses them for a bubble; double-click on the map behind a "Go to" sets the tile;
- **where it starts:** where the first person who plays it stands; else the main character's place; else "choose a map". Only a view: nothing of it is saved in the scene;
- sounds and music are played with Studio's own player (`ResourceAudio`) if that works with looped files, else their name is shown. Off until switched on;
- effects never run: they are shown as a small note ("gives Potion").

`src/utils/dialogue/sceneMoments.ts` (new, pure): blocks + choices made → the list of moments (map, tile, tone, picture, bubble, words). The rules are those of `World::Scenes` in the
fork (tone stays, everything put away at the end); a test plays the same scenes in both and compares.

**It says what it is:** under the picture "close to the game, not the same". Battles, animations and the exact time of music are only in the game.

## 4. What it means for H5 (cutscenes)
ARCHITECTURE 1C said three views of one scene: script, timeline, graph. **Changed:** this page is the only editor of a scene. A timeline opens only *inside* one step, "At the same time",
where several things overlap (Lyra walks while the camera follows). On the page it is one chip. The picture here becomes H5's stage. Old event graphs keep their graph.

## 5. Knock-on check
| System | Effect |
|---|---|
| Pokémon data, battles | none; battle paths look different |
| Quests, events | stage lines with inline scenes get the page; "Used by" opens the right step (`useOpenRequest`) |
| NPCs, dialogue | line cards get it; emotions and portraits unchanged |
| Factions, world state | none; conditions and effects use the same editors |
| AI | none |
| Maps, encounters | the picture reads placements and overviews, never changes them |
| Save / load | none |
| Menus, UI editors | the picture is made so that a later UI editor's message box can be shown in it |
| PSDK | none. No fork patch |

## 6. Tests and targets
- Rows and moments: pure tests; every H4.4 scene of the tests looks the same after open → write nothing → save (no change in the files at all).
- In Chromium (`custom/tests/map/run.mjs`): the stranger scene written with the keyboard only, and again with the mouse only; undo back to nothing; paste; copy to another scene; moving
  into a path; a narrow line card. The game's code then plays what was written (`scenes_studio.rb`).
- A scene of 500 steps: opens < 300 ms, a typed letter < 16 ms, a changed step < 50 ms on Claude's machine (the target PC is slower: that is the margin).
- Screenshots of the page at 1366 × 768, the owner's likely window, looked at before delivery.

## 7. Decided by Claude, easy to change at the playtest
1. Enter keeps the speaker (Tab changes it), because one person often says two things.
2. Settings at the side, not in a window over the text.
3. H4.5a ships without the picture, so that writing can be judged by itself. Until H4.5b the side holds the settings only.
4. No "record" of playing, no picture for scenes inside line cards.

## 8. H4.5a as built (2026-12-27)
**How it works inside.**
- `useSceneEditing` does everything to a scene; the page and its parts only show it and call `act`, which never changes. `useSceneSource` says where the scene is kept: a file (`useNamedScene`) or a
  line (`useInlineScene`). Edits always change the scene *as it is now*, so several can follow each other in one go.
- **The empty line one is about to write is not in the scene.** It is a draft: a place and a speaker. It becomes a block with its first words and is gone when it is left empty, so no empty message box gets into
  the game by accident.
- **Words** (`useWords`): what is typed stays in the field and is stored after half a second or on leaving it. Studio's state reaches a page in a second step after the page's own; the field therefore shows what was
  typed until the scene has moved on, otherwise the cursor would jump to the end of the line. `custom/tests/render/tracked_stub.tsx` hands out the state the same way: use it for anything that writes while one types.
- Read the project without react-tracked's proxies where a lot is read (`useSceneSource`): through them one word cost a look at every row of its dialog file.
- Two texts never share an id after an edit: a text that something else in the scene shows too gets a copy (the old Script tab gave equal words one id, so changing one changed the other).
- One undo per page: `pageHistory()` in `graphKeys.ts`. A scene in a line uses the undo of the map view or the quest page; on World › Characters, which has none, it has its own.

**Different from the spec:**
- Paths stand side by side from 180 px each (not 220): otherwise three answers would be tabs at 1366 x 768.
- An empty row in the words (Shift+Enter twice) makes **two lines** when the line is left. In the game only the words of a line card are split at an empty row, not those of a scene; so the page does it.
- Two Enters lead out of a path, behind the question or the battle. `>` in an answer that is still empty makes the next answer.
- Esc chooses the step itself: then the arrows, Delete, Ctrl+C / X / V, Alt+↑ ↓ and "/" work on steps; Enter goes back into the words.
- A heading belongs to the part, not to its first step: it stays when that step is moved or deleted, and "back to" follows when it is renamed. It is kept as a label (lowercase, no accents), so "Act II" is shown as "Act ii".
- "/" also finds sound files, trainers, Pokémon, scenes, headings and who a bubble is over ("/knock", "/battle vex", "/bubble player shocked"). A place is always picked on the map.
- Pasted rows that could not be read are also in Problems, for as long as they are there.
- "Used by" opens the step for scenes of World › Scenes; for a scene in a line it opens the line, as before.

**Tests:** `custom/tests/scenes/run.mjs` (Chromium, keyboard only, mouse only, undo to nothing, clipboard, dragging, line card, map card, 500 steps), `custom/tests/render/scene_rows.tsx` (rows, moving, menu, pasted
text), and what was written there is played by the game's code (`scenes_studio.rb`). On Claude's machine a scene of 500 steps opens in about 80 ms, a letter takes 2 ms, a changed step 20 ms.
**Untested until the playtest:** all of it in the real Studio window on Windows: Ctrl+C / X / V, dragging, the look with Studio's own font, the speed on the target PC, and the list of sound files.

## Not in H4.5
Walking, camera, things at the same time, skipping (H5); real battles in the picture; writing scenes together; translation.

## Playtest H4.5a
1. Without reading anything: make a scene with two people, a question and two answers. Where did you stop or look for something? That is the most useful answer.
2. Put a knock, a bubble and a change of place between two lines. Do they share a row, and can you tell what happens?
3. Open the scene with the battle from the last playtest. Is everything still there? Play it: is it the same as before?
4. Write ten lines quickly. Undo them all.
5. Paste a written dialogue from a text file.
6. The same in a line card on the map.
7. Shift and click over several steps, Ctrl+C, open another scene, Ctrl+V. Drag a chip into an answer and out again.
8. Three answers: can you read them side by side in your window?
9. Save, close Studio, open it again: is the scene as you left it?
