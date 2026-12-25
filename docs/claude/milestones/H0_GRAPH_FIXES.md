# Habitat H0 — Graph fixes

Status: implemented 2026-12-26, waiting for the owner's playtest. Studio only.

## Goal
Editing a graph feels the same everywhere and nothing is lost by a wrong click. Three graphs: World › Events, the Stages tab
of a quest, and Database › Quest graph.

## What it does
| Action | Result |
|---|---|
| Click an arrow or a block | clearly selected, with a ✕ |
| Delete or Backspace, ✕, right-click › Delete | deletes it |
| Drag from an output to a block | connects, dropping anywhere on the block |
| Drag the head of an arrow to another block | moves it |
| Drag the head of an arrow to empty space | removes it |
| Drag from a connected output (events) | picks its arrow up: move it or drop it on empty space |
| Drag from a connected stage (quests) | adds another way out, because a stage can have several |
| Right-click on a block, an arrow or the canvas | menu |
| Ctrl+Z, Ctrl+Y or Ctrl+Shift+Z, ↶ ↷ buttons | undo, redo (100 steps) |

## Decisions
- One shared set of tools (`src/views/components/graph`), because H1 to H5 bring more graphs and lists on canvases.
- Undo watches the project data, not the canvas: edits made in the node editors and side panels of the page are steps too.
  The event's or quest's dialog file goes with it; otherwise a deleted message could come back with the words of a newer one
  (text numbers are reused). Changes within 250 ms are one step.
- The history belongs to the open page: it starts empty when another event or quest, or another page, is opened. Placements
  on maps are separate files and are not undone.
- An event output holds one arrow; a new one replaces the old one. Loops stay refused.
- Quests: the start arrow is moved (that stage becomes the first), never removed. "If it fails" that leads to a stage can be
  removed (back to Failed); to stop a stage from failing, clear its condition or time limit. The last stage and ending stay.
- An older quest gets stages and keys at its first change, and events that name its objectives are rewritten with it. Undo
  goes back to that upgraded quest, not before it, so those events keep working.
- Clicking an arrow in Stages opens its stage's card without selecting the box, so Delete removes the arrow and not the stage.
- Quest graph: a click on an arrow used to delete it at once; now it selects. Quests are never deleted from this graph.
  The page is folded into Quests in H4; it was rebuilt on the shared tools because they carry over.
- Delete does nothing while a side panel control has the focus or a dialog is open; pressing the mouse on the canvas gives
  the canvas the keyboard again.

## Checked against the nine systems
Quests/events: this milestone. Save/load: saved files keep their format and pass the load validators. The other seven are not
touched; the runtime tests of the fork still pass on what Studio exports.

## Tests
`custom/tests/graph/run.mjs` (53, real Chromium), render tests (126), world tests (284).
Not tested by Claude: Studio itself in Electron on Windows, speed on the target PC with a large event.
