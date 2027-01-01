# P2 — The first small camp: your own Pokémon in a scene

Status: **built and tested 2027-01-01, waiting for the owner's playtest (section 12: as built, what differs, playtest steps).** Spec answered the same day (section 11). One part, one playtest.
Second step of "New order agreed 2026-12-31" (`claude/habitat-plan.md`). Form agreed 2026-12-30: campfires at fixed places, one or two things a night, the party and whoever comes along round the fire. Scope as proposed in the plan, confirmed by the owner 2027-01-01.

## Goal
The player sits down at a fire, their own Pokémon come out, there is time for two things and not for everybody, and then it is morning.

**Rules for this milestone:**
1. **Camp is not a system.** It is a place to rest with a scene. Only what scenes cannot do yet is built.
2. **The Pokémon that is seen is the real one:** its form, its colours, its nickname. Evolve it, and the evolved one sits there.
3. **Whatever is built for the fire works in every other scene.**
4. **No care, trust or trauma yet.** P3 and P4 bring them, and then camp only gets more answers to choose from.

**Verdia** (a suggestion for the playtest, not story): a fire outside Oars-Rest. The party comes out, Doran sits down if he is with the player. One Pokémon can be tended to properly; the others have to do with a night's sleep.
**Another game, a Pokémon contest:** the player picks who performs. That Pokémon walks onto the stage, hops and cries, and the audience looks at it. No fire, no night, the same steps.

## Facts that shape this milestone
Read in the fork (`9a2be43`) and Studio (`42e1240`) on 2027-01-01.

**Tried with the game's own code** (Ruby 3.0, the small text maps of `world_clock_test.rb`, a throwaway script; not in the game's window): an evening at a fire made only of what exists. A place to rest that costs a berry and heals half, with a scene before and one afterwards, and a number in Memory:
- **"Two things a night" works with a number in Memory.** The scene sets it to 2, each answer takes 1 away and goes back to the question, answers with "when: 1 or more are left" disappear at 0. Nothing has to be reset each day, because every night begins by setting it.
- The price is taken first, then comes the scene, then the time moves. One night is one scene, so nobody gets two evenings for one berry.
- **Whoever was chosen in the scene before is still "the chosen one" in the scene afterwards.** "{chosen} is awake." works in the morning.
- Somebody only the scene has stays in the picture after it until the screen is dark, and is gone when it gets light. Just right for a fire.

**What is missing or wrong, from the source:**
- An extra of a scene can be "a Pokémon", but only a species the author picks. Nothing can show the player's own.
- An extra that is a Pokémon stands frozen. PSDK's own followers move on the spot.
- "Cry of a Pokémon" also takes only a fixed species.
- {chosen} works in what is said, not in the name above it.
- **Studio would warn falsely:** a scene played *afterwards* that says {chosen} gets "nothing that plays it asks for one", because that check does not look at places to rest.
- The price of one item reads "(It costs Oran Berry.)", without a number.
- PSDK knows the walking picture of each Pokémon (female, shiny, form), but it gives an egg the picture of its species.
- If a Pokémon already follows the player (PSDK's own followers), it would be seen twice.
- **A place to rest can have a picture, but it stands still:** its card has no "animates standing", and the game switches it off for every thing on purpose (`THING_MOVEMENT`, 810). A fire could not burn. (Corrected the same day; the first version of this spec said it could.)

## 1. The first question: what can't scenes and places to rest do yet?
| Wish | Today | Missing |
|---|---|---|
| Rest at a fixed fire, for food, healing little | place to rest | a preset, so that it is one click |
| A scene before the time moves | works | — |
| One or two things a night | works (tried, above) | — |
| Choose a Pokémon; heal it, let it remember | works (P1.3) | — |
| The fire burns | a still picture | **"moves on the spot" for a place to rest** |
| Doran sits with them, and only if he is there | works (H5.2) | — |
| **See one's own Pokémon** | a fixed species | **one's own as somebody in a scene** |
| **See all of them round the fire** | — | **"the party gathers"** |
| It answers | a fixed cry, a fixed name | **its own cry, its name above the box** |
| A named one that is not with the player (Growlithe beside Doran) | a fixed species | comes with the first one |

Only the last column is built.

## 2. Your own Pokémon in a scene
**They stand in every list of "who"**, below the player. Nothing has to be made first:
```
 Who  [ the chosen Pokémon      ▾ ]
        this person
        the player
        the chosen Pokémon          ☝
        the first in the party
        Growlithe                   ☆  (each name in the story)
        everybody in the party      only: Gathers, Is gone, Look, Hop, Bubble
        …
```
So they can appear, walk, look, hop, have a bubble, be followed by the camera and be part of "at the same time", like anybody else.

- **One Pokémon is one body.** If the chosen one is also the first and is called Growlithe, all three mean the same one in the picture. So everybody gathers, the player chooses, and *that one* walks up to the player.
- **It is not there until a step brings it in** (Appears, or Gathers), as with extras. A step for one who is not there is left out, and the console says so.
- **A named one can be shown wherever it is,** also when it is away: Doran's Growlithe beside him in the rebel camp ("Meanwhile, somewhere else"). Showing it changes nothing about where it is.
- **Nothing happens to the Pokémon itself.** It stays in the party; the scene only shows it. If it is sent away by a Then, it stays in the picture until a step lets it leave, so it can walk off.
- **They move on the spot,** as PSDK's followers do. A fallen one stands still. Extras that are a Pokémon move too from now on, so that two side by side look alike.
- **Eggs are never shown.**
- If it changes during the scene (evolves after a battle, another form, falls), its picture follows.
- **If it already follows the player,** the follower is hidden meanwhile and comes back after the talk.
- **They leave by themselves when the talk is over:** whoever is still in the picture fades out. At a place to rest they stay until it is dark.

## 3. The party gathers
One new step, for a party of any size:
```
 ☝ The party gathers    around [ the fire ▾ ]    [x] also those that have fallen
```
- **Around** a tile, a spot, a thing on the map, or somebody.
- Each stands on a free tile near it and looks at it. They come out one after the other, a moment apart.
- **Which tiles:** the nearest that can be walked to from there, at most three steps away. First those with a free tile between them, because large Pokémon overlap; then the rest. Never the player's, never anybody else's, never in a doorway. The order is fixed, so it looks the same each time.
- Too little room: whoever finds no tile stays out, and the console says who.
- Who already is in the picture stays where they are.
- "Everybody in the party › Is gone" sends them all back at once.

For exact places the author uses Appears for one at a time. There is no step for moving all six.

## 4. It answers
- **Cry of a Pokémon:** besides a species also the chosen one, the first, or a named one.
- **Who says a line:** the chosen Pokémon and each named one are in that list. Above the box stands what the player calls it. {chosen} and {named:…} also work in a name typed by hand.

## 5. The campfire
**A third preset** on a place to rest, beside "As a bed" and "As a place to wait":
```
 [ As a bed ]  [ As a place to wait ]  [ As a campfire ]
```
Until morning, costs one of an item the author picks, heals half, nobody who has fallen, and its picture moves. Everything can be changed afterwards.

**"Moves on the spot"** is a new box below the picture of every place to rest; the campfire has it ticked. Beds and benches stay still, as today.

**An evening to begin with.** While no scene is picked under "Before", a campfire shows `＋ An evening at the fire`. One click makes an ordinary scene and, if there is none yet, the number "Left to do tonight" in Memory. All of it is the author's from then on:
```
 number: Left to do tonight = 2
 ☝ The party gathers around the fire
 ── The fire ──
 The fire crackles.
   ▸ Tend to one of them         when: 1 or more left
        The player chooses a Pokémon   (fallen ones too)
          has chosen            {chosen} → the player · ♥ over {chosen} · it heals · number −1 · back to "The fire"
          changed their mind    back to "The fire"
   ▸ Sit and listen              when: 1 or more left
        "Nobody says anything for a while."   number −1 · back to "The fire"
   ▸ Sleep
        "Good night."
```
- **Why tending to one matters already now:** the night heals half and wakes nobody who has fallen; tending heals one completely. With six Pokémon and two things to do, the player decides who. Nothing new is needed for it, and it is the shape care takes in P4.
- Doran is not in it, because the engine does not know him. Adding him is one answer more: "Talk to Doran", when: Doran is with the player.

Also repaired here: the false warning about {chosen} afterwards, and "(It costs 1 Oran Berry.)".

## 6. Deleting scenes from the list
On World › Scenes, in the list at the left (asked for because the "⋯" menu was not found):
- **Right-click** a scene: Open, Delete. **Ctrl-click and Shift-click** choose several; right-click or the Delete key then means all of them. Right-click a folder: delete the folder's scenes.
- **"5 unused"** beside the number of scenes shows only those nothing plays.
- It asks once, and says how many are still played and by whom. A start of its own (an area, entering a map) goes along with its scene.
- The question also says what is true today: there is no undo for it, but nothing is gone from the disk until the project is saved.

## 7. Problems Studio shows
The chosen Pokémon is meant, but nothing chooses one (as for {chosen}) · one of them walks, looks or hops but was never brought in · a name nobody ever gets · fewer than six tiles free round the place · the party gathers on a map the scene is not on · a campfire without an item, or without a scene · a species in the game without a walking picture (only a note, once).

## 8. In the code
**Game (fork), no PSDK core file changed.** One new file, `4_Systems_831_World_Own_Pokemon.rb`:
- `who` is `pokemon:chosen`, `pokemon:first`, `pokemon:party`, `pokemon:named:12`. The colon keeps them apart from characters, which cannot have one.
- `World::Own`: who is meant → the `PFM::Pokemon` → its event, kept **by the Pokémon object itself**, not by the word. Made the way `Stage.create_extra` makes extras (ids from `EXTRA_ID`, so saves already leave them out), with `pokemon.character_name`.
- 818: `world_scene_person`, `world_stage_bring`, `people_of` ask it; leftovers of this kind fade when the talk's fiber ends. 810: `thing_movement` lets a place to rest keep `stepAnime`. 815: step `gather`, cry with `who`, "everyone in the picture" includes them. 807: names are filled in. 821, 822: as a part of "at the same time"; skipped = there at once.
- PSDK's followers: alias on `Yuki::FollowMe.player_pokemon_entities` and `player_pokemon_lets_go_entity`.
- `Named.where` needs nothing: at camp a Pokémon is still in the party.
- The save version stays 9.

**Studio:** `WhoField.tsx`, `SpeakerMenu.tsx`, the sound form; block `gather` with every place HANDOFF.md lists for a new block; `stageMoments.ts` (people by Pokémon), `stageStart.ts` (pictures); `REST_PRESETS`, `RestForm.tsx`, the picture of a place to rest (`ThingCard.tsx`); `Scenes.page.tsx` with one `removeScenes` for several; `nobodyFindsOne`.
**On the stage** the Pokémon are those of the chosen checkpoint. Without a party there, numbered discs 1 to 6 stand on the tiles.
**As text:** `[gather around 12 7]`, `[appear pokemon:chosen next to player]`, `[cry pokemon:chosen]`.
**Exists twice, so a test compares both sides:** which tiles the party takes.

## 9. Knock-on check
| System | Effect |
|---|---|
| Pokémon data, battles | Read only. A battle in the middle of a scene: pictures are looked at again afterwards |
| Quests, events | A quest's scenes can show the Pokémon it is about |
| NPCs, dialogue, relationships | A Pokémon can "say" a line; whoever comes along is at the fire as today |
| Factions, world state | One ordinary number, only with the example |
| NPC and trainer AI | None. People going about their day walk round the Pokémon, as round extras |
| Maps, encounters | A fire is a place to rest. No new kind of thing on the map |
| Save, load | Nothing new is saved |
| Menus, UI editors | None |
| PSDK | One new file, two aliases on its followers |

## 10. Tests and targets
- **PSDK's real Pokémon** (`whole_game.rb`): female, shiny, form, egg, evolved in between, fallen, sent away while it is seen, named and away.
- **One body:** chosen = first = named, in every order, never two in the picture.
- **The evening as Studio writes it, played by the game:** both things, only sleep, changed their mind, one Pokémon, six, all fallen but one, no room, time standing still, no food. Watched and skipped leave the same.
- **Nobody is left behind:** 150 random scenes with the party, doors, "Go to", battles and "Meanwhile"; afterwards no Pokémon stands on any map, and no follower is missing.
- **Studio and game agree** on the tiles: 1,000 random grounds.
- **Speed, Claude's machine:** six of them in the picture under 0.1 ms a frame; finding their tiles under 2 ms.
- In Chromium: the lists of who, the preset and its example, choosing and deleting several scenes. Everything of H1 to P1 again, with Ruby 3.0.
- **Only the owner's playtest can show:** how large Pokémon look side by side, whether moving on the spot is too restless, how they come and go, and the followers of PSDK.

**Not in P2:** trust, care, trauma, a daily change for each Pokémon (P1 left that to camp; it goes to P4 with care, where it is first needed), cooking, putting up a tent anywhere, Pokémon that lie down or sleep (there are no such pictures), walking about the camp and talking to them.

## 11. Answers of the owner (2027-01-01)
1. **Fallen Pokémon come to the fire too,** standing still. The step keeps its box to leave them out.
2. **The evening is a scene with answers to choose from,** for now. Walking about the camp and talking to each Pokémon is looked at again once temperaments give them something to show (P3, P4).
3. **The picture of the fire is Claude's, for now:** `campfire.png`, drawn and sent to him the same day (128 x 128, 4 x 4 parts of 32 x 32, the four rows alike), for `graphics/characters` of his project.

Decided by Claude, say so if it should be otherwise: two things a night in the example; the night heals half; they fade out when the talk is over; at most three steps from the fire; Pokémon move on the spot; eggs stay hidden.

## 12. As built (2027-01-01)
**Game (fork).** `4_Systems_831_World_Own_Pokemon.rb`; smaller parts in 807, 810, 815, 816, 818, 821, 824. No PSDK core file changed, nothing new in a save (version 9). **Studio:** the files are in CUSTOM_CHANGES.md, "P2".

**What differs from the spec, or was decided while building:**
- **They sit in a ring, not in a row:** on both sides of the fire first, then above and below, never directly next to each other if there is room, and nobody right below the fire or right below a person (the taller one in front would hide them). Never on a door or in front of one.
- **Who is in the picture already stays where they are** when the party gathers; only the others come.
- **"A campfire without a scene" is not a problem but a button:** "＋ An evening at the fire" makes the example scene and its number "Left to do tonight" (Memory, folder camp). A second fire gets a scene of its own and shares the number. To use the same evening at every fire, pick it under Scenes › Before instead.
- **The button "As a campfire" also ticks "moves on the spot"** (card of the place, "More"). For a bed the box is there too.
- **In a scene that only places to rest play, "this person" reads "the place to rest".**
- **A species without a walking picture** is named in the settings of "The party gathers"; no problem is made of it.
- **The cry of one's own counts as one second** in "at the same time": how long the real one is depends on the party.
- **Who speaks can be typed:** "Growlithe: Woof!" is the Pokémon with that name in the story, if nobody in the scene and no character is called so.
- **Every Pokémon a scene brings in moves on the spot now,** also the species of H5.1 ("somebody only this scene has"), so that they do not stand like statues beside the player's own.
- **Until one is chosen, Studio's stage shows the first one for "the chosen Pokémon"; the game leaves such a step out** and says so in the console. Studio has a problem for it.
- **"N unused" and the number of chosen scenes** stay to be seen beside "… is made".
- **The question before deleting** was a strip across the whole window, in every place that asks: a box now.

**Tests.** `world_own_test.rb` (one body, gathering, cries, names, changes meanwhile, doors, "Meanwhile", followers, skipping, 150 random scenes with nobody left behind), `world_own_real_test.rb` (PSDK's real Pokémon: female, shiny, form, egg, evolved, fallen, in a box), `camp_checks.rb` (the evening exactly as Studio writes it, from the question "until when?" to the morning), `gather_studio.rb` (1,000 grounds), `own_studio.rb` (200 random scenes: after every step everybody stands where Studio's stage shows them), `render/own.tsx`, `scenes/own.mjs` (Chromium). Claude's machine: six in the picture 0.001 ms a frame, finding their tiles 0.4 ms.
**Not tested, only the game can show it:** how large Pokémon look side by side, whether moving on the spot is too restless, how they come and go, PSDK's own followers, the picture of the fire.

**Fix 1 (2027-01-01, fork 823 only), found in the owner's playtest:** `undefined method 'positive?' for nil` in `World::Routines`, line 323. Not the fire and not the berries, and older than P2 (H3.1): somebody who goes round stops, went on from a tile that is none of them (a loaded game, a map set up again), and could get to none of them, had never "stayed" anywhere. They now stand where they are, try again about every half minute, and the console names them: "[Places] … gets to none of the stops of the round from x, y". Tested in `world_routines_test.rb`; the same error came without the repair.

### Playtest steps
Debug mode, console open. A save or checkpoint with three Pokémon or more, one of them hurt, and a few Oran Berries in the bag.
1. **The fire.** Map view › a free tile outdoors › "campfire" › Place to rest. "As a campfire". Costs: pick Oran Berry. More › Look › Choose sprite › `campfire`. In the game it burns.
2. **The evening.** "＋ An evening at the fire", then save. Go to the fire and press A: "(It costs 1 Oran Berry.)", until tomorrow morning. The party comes out one after the other. "Tend to one of them", choose the hurt one: it walks to you, a heart, it is well. Once more or "Sit and listen". After two things only "Sleep" is left. Morning; they are gone.
3. **The morning.** On the card of the fire: Scenes › Afterwards › ＋ New. In that scene: "{chosen} is awake." Play the evening again and tend to one. Studio has no warning about {chosen}.
4. **Who comes.** With one that has fallen (it stands still), with an egg (it does not come), with PSDK's follower on, if you use it (it is not there twice).
5. **Elsewhere.** A scene at any person: `/gathers`, `/chosen walks player`, `/cry first`, and a line whose speaker is "the first in the party". Without "The party gathers" Studio says that nobody brought it in.
6. **On the stage.** ▦ Stage in the evening's scene: six numbers, or your party if a checkpoint is chosen under "As if".
7. **Deleting.** World › Scenes: right-click › Delete…; Ctrl and Shift and the Delete key for several; "N unused"; right-click a folder. One that is still played says where.
