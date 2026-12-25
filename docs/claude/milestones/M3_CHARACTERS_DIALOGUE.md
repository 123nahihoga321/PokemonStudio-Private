# Milestone 3 — Characters and dialogue

Status: done. Implemented and playtested 2026-12-25; the bark bubble floated away from its character and was fixed the same day
(it now sits on the character's drawn sprite).
Implements ARCHITECTURE.md sections 6 (characters database, barks) and 7 (dialogue) on top of milestones 1 (world state,
conditions, effects, signals) and 2 (events in the game). Relationships, factions and schedules come in milestone 6;
this milestone gives them their owners (characters) and their voice (conversations).
Two repositories change: Studio (`claude/development`) and the PSDK fork (`verdia/integration`). One patch per repo.

## Facts that shape this milestone
PSDK fork (`4_Systems_004_Message.rb`):
- A message can start with properties `:[name=Lyra,2;face=120,lyra_happy,255,false;windowskin=…;can_skip;lookto=5;align=right]:`.
  `name` draws a name box (with a colour index), `face` draws a portrait (any number of them) from `graphics/battlers`
  at an x position (negative = from the right), with opacity and mirroring; `city` shows a picture in the box.
- Text markers: `\c[n]` colour, `\s[b|i|r]` bold/italic/reset, `[WAIT n]`, `\spd[n]` speed, `\img[file]`, `\^` no wait.
- Box position: `$game_system.message_position` (0 top, 1 middle, 2 bottom) or a per-window overwrite.
- Dialog text files (`Data/Text/Dialogs/<id>.csv`) load lazily, one file at a time, so a file per conversation costs
  nothing until it is played; translations are columns of the same file.
- Over-the-head visuals: only emotion balloons (`emotion(:type, who)`, particle images). Nothing draws text above a
  character; barks need a small new sprite.
Studio:
- `show_message` already stores a speaker text (`narrator`), `nameColor` (hex), `portraits` (image in graphics/battlers,
  mirrored, x position, opacity), `messageBoxPosition`, `messageBoxAppearance` (windowskin), `allowSkipping`,
  `lookAtThisEvent`, `lookToOtherEvent`, `minimap` (city image). Milestone 2's runtime only uses the text and speaker.
- Texts are edited through `useSetProjectText(fileId, textId, text)` and saved with the project; Studio keeps its own
  database texts in `Data/Text/Studio` (ids 200000–299999, application-reserved), dialog files in `Data/Text/Dialogs`.
- Events use dialog files from 500000 up. Story events writes dialogue as "Name: text" boxes separated by blank lines;
  the owner already writes that way.
- Milestone 1 already has world state scoped per character (`scope: character`) and `World::Context#character`, but
  nothing sets "this character" yet.

## 1. Characters (Database › Characters)
`Data/Studio/characters/<dbSymbol>.json`, klass `Character`:
```json
{ "klass": "Character", "id": 4, "dbSymbol": "lyra", "tags": ["verdale", "main"],
  "sprite": "npc_lyra", "nameColor": 2,
  "portraits": [ { "emotion": "neutral", "image": "lyra_neutral", "side": "left", "mirror": false },
                 { "emotion": "happy", "image": "lyra_happy", "side": "left", "mirror": false } ],
  "voice": { "sound": "blip_soft", "volume": 70, "pitch": 110 },
  "homeMap": 12, "notes": "" }
```
- Name and description are translatable texts in a Studio text file of their own (id chosen in implementation, outside
  upstream's range). Emotions are free words with a suggested list (neutral, happy, sad, angry, surprised, thinking,
  embarrassed, scared). A line asking for an emotion the character lacks falls back to neutral, then to no portrait.
- **An event can be a character** (`"character": "lyra"` on the event): its states default to the character's sprite,
  its messages default to that speaker, and "this character" in conditions and effects means Lyra, so character-scoped
  world state (`lyra.trust`, `lyra.met_player`) works with no owner to type. One character can appear in several events
  (on different maps) until schedules (milestone 6) place them by rules.
- Trainers stay PSDK trainers; a trainer can name its character (`character` on the trainer) for portraits and voice.

## 2. Conversations (World › Conversations)
`Data/Studio/conversations/<dbSymbol>.json`, klass `Conversation`, with its own dialog file (`csvFileId`, from 600000 up):
the JSON holds structure and text ids only, every line lives in the CSV (translatable, fast).
A conversation is an ordered list of blocks; blocks can nest:
| Block | Fields |
|---|---|
| line | speaker (character, "player", a free name, or narrator), emotion, text id, side, condition (skip when false), effects |
| choice | prompt line (optional), options: text id, condition (hidden when false), effects, nested blocks |
| branch | condition, "then" blocks, "else" blocks (an else-if chain is a list of branches) |
| effects | effect list (milestone 1) |
| jump | to a label in the same conversation; `label` on any block |
| end | ends the conversation (optionally with an outcome word the calling event can test) |
- **Variables in text**: `{player}`, `{rival}`, `{state:verdale.bridge.planks}`, `{item:potion}`, `{pokemon:pikachu}`,
  `{money}`; resolved when the line is shown, in the player's language.
- **Text effects** from PSDK markers, inserted with toolbar buttons (colour, bold, italic, pause, speed).
- **Reuse**: an event plays a conversation with a new node "Conversation" (outputs: one per outcome word, plus "ended");
  scripts can call `play_conversation(:lyra_bridge)`. One conversation can be used by many events and, later, cutscenes.
- **Writing fast**: a "script" text box accepts the owner's existing style and turns it into blocks:
  ```
  Lyra (happy): The bridge is fixed!
  Player: Finally.
  Lyra: Want to cross first?
  > Yes [effects: verdale.bridge.crossed = true]
     Lyra: After you!
  > Not yet
     Lyra (sad): Suit yourself.
  ```
- Problems panel like events: unknown speaker or emotion, missing portrait image, empty text, unreachable blocks,
  jump to a missing label, conditions/effects problems.

## 3. Messages in the game (milestone 2's gap)
- `show_message` and conversation lines apply everything Studio stores: speaker name box with the character's colour,
  portraits (character emotion portraits, or the node's own), box position, windowskin, skipping, look-to, city image.
- `show_message` gains `character` and `emotion` (speaker from the Characters database); the free speaker text stays.
- **Voice blips**: see question 3.

## 4. Barks (ambient one-liners)
- Per character (and per event state): a list of short lines, each with a condition, weight and cooldown.
- Shown above the character's head for about 2 seconds, without stopping the player; never during a message, a
  cutscene or a battle. Trigger: player comes within N tiles (default 3), at most one bark on screen per character.
- Lines are translatable texts in the character's file. Presentation: see question 2.

## 5. Runtime (fork, new `scripts/4_Systems_807_World_Dialogue.rb`)
- Compiled conversations reuse milestone 2's graph runner (same node array, same fiber, same trace), with new ops:
  line, choice-with-conditions, label/jump, outcome. Characters compile into `:characters`, conversations into
  `:conversations` (Studio2PSDK, like milestone 2).
- Speaker properties are built into PSDK's `:[name=…;face=…]:` prefix, so the message window is PSDK's own.
- `World::Context#character` is set from the running event's character: character-scoped state needs no owner.
- Barks: a small sprite above `Sprite_Character`, created on demand, one per visible bark; distance checks run a few
  times per second, not every frame.

## 6. Scale targets (generated data)
- 1,000 conversations, 50,000 lines: Studio2PSDK compile < 5 s (once per save); starting a conversation < 5 ms
  (its CSV file is loaded on first use).
- 300 characters with 8 portraits each: Studio list and search stay instant (virtualised list).
- 100 bark-capable characters on a map: bark checks < 0.2 ms per frame on average.

## 7. Tests
- Ruby (real PSDK files): message property prefix building (name, colour, faces, position, windowskin); conversation
  runner (conditions per line, hidden options, effects, branches, jumps, outcomes into the event's outputs); variables
  in text; "this character" in conditions and effects; barks timing and cooldowns.
- Studio: zod for characters and conversations (old files load), script-to-blocks parser round trip, render tests of
  both editors, the Studio -> game round trip of saved files.

## 8. Playtest (owner)
1. Database › Characters: create Lyra with a sprite, a neutral and a happy portrait, a name colour.
2. World › Conversations: paste a short script like the one in section 2; check the blocks it makes.
3. On the milestone 2 sign event (or a new event marked "is Lyra"), add a Conversation node playing it; play the game:
   name box, portraits switching with emotion, the choice, its effect in the console.
4. Add a line with condition `lyra.trust ≥ 5` (a character-scoped number) and an effect `lyra.trust + 5`: the second
   talk shows the extra line.
5. Give Lyra two barks; walk past her.

## 9. Questions for the owner (decide before implementation)
1. **Conversation editor:** a writing-first outline (blocks in order, indented choices, plus the "script" text box;
   recommended — dialogue reads like a script) or a node graph like events (consistent with events, slower to write)?
2. **Barks look:** a small speech bubble above the head (recommended, new but simple) or PSDK's emotion balloons plus
   the text at the bottom of the screen (nothing new to draw, less readable)?
3. **Voice blips:** one sound per line (simple, works today), or a short blip per letter as the text types
   (recommended — the "talking" feel of modern games; needs a small hook in PSDK's message window)?

## 10. Answers and implementation decisions (2026-12-25)
Owner: 1 writing-first outline + script box; 2 speech bubble; 3 per-letter voice, **toggleable in the options menu**.
- **Voice sounds option**: Options › "Voice sounds" Off / Quiet / Normal (default Normal), saved with the player's options
  (`PFM::Options#voice_sounds`, old saves read Normal). Added after "Message speed" to every project's options order at
  runtime (no config file edits). Quiet = 45 % of the character's volume. A blip every other letter, never on spaces or
  punctuation, at most one per 3 frames (fast text does not turn into a buzz).
- Data keys: `Data/Studio/characters` -> `:world_characters`, `Data/Studio/conversations` -> `:conversations` (the name
  `:characters` is avoided so it is never confused with RPG character sprites). Dialog files: conversations 600000+,
  characters 700000+ (text 0 name, 1 description, barks from 2). Text ids are never reused (`nextTextId`).
- Script box: the forms are listed on the Script tab and at the top of `src/utils/dialogue/conversationScript.ts`.
  Anything the short form cannot say (quest conditions, owners other than "this") is written as JSON inside the brackets,
  so outline -> script -> outline loses nothing (tested). Applying a script reuses the text ids of unchanged texts, so
  translations survive re-applying.
- Choices: the line just above a choice is its question (shown in the same box, as in RPG Maker). Options hide when their
  condition is false; "cancel" picks one option; with none marked the player cannot cancel.
- Conversation node outputs: one per outcome word (top first), then "ended" at the bottom (handles numbered from the bottom,
  as every multi-output node). When the conversation's outcomes change, closing the node's editor moves each wire to the
  output with the same word (removed words lose their wire); until then the event's Problems tab says so.
- Event "is" a character: states without a sprite show the character's sprite, new message nodes are spoken by the character,
  and "this character" in conditions/effects means them. Message speaker: the free speaker text replaces the character's
  name; the node's own portraits replace the emotion portrait. Studio's hex "name colour" is not used by the game (PSDK
  colours are indices); the character's name colour is.
- Portraits are drawn at x = 64 (left) and x = -64 (right, from the screen's right edge). Image names are stored without
  extension; the game also strips ".png" that Studio's older fields store.
- Barks: per character only; distance checked every 10 frames; a bark never starts during a message, a running map event,
  a transfer or a battle; one bubble per character, about 2.5 s; a drawing error disables barks for the session (logged once
  in debug) instead of crashing the game.
- `play_conversation(:id)` in a script: inside a graph it returns the outcome word; from an RMXP script command it starts
  right after the script and returns ''.
- Deferred: `{rival}` (no rival data yet), barks per event state, a trainer's `character` (battle milestone), "show message
  box" off, a voice test button in Studio, live text preview.

### Untested (Claude cannot run PSDK or Studio)
The PSDK message window drawing the name box, portraits, windowskin, city image and box position from the prefix; the voice
hook in `UI::Message#start_text_animation`; the Options row; the bark bubble's look and position (zoomed map viewport);
Studio's file pickers on Windows. Everything else is covered by the Ruby and render tests listed in CUSTOM_CHANGES section J.
