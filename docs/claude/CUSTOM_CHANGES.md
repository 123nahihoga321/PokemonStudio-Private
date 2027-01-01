# Custom changes in this repository (branch claude/development)

Authoritative project source for the Verdia Studio/PSDK work. Keep this file current.

## Base
- Upstream: PokemonWorkshop/PokemonStudio at `a3fcbc55` (PSDK submodule 26.62), plus one commit
  `0d24f256 Import Claude's existing Studio customizations`.
- PSDK Ruby source used for audits: the owner's `scripts.rar` (140 files, re-uploaded 2026-12-25). The game reports
  PSDK 26.63 (the submodule above is 26.62, so scripts and Studio are one version apart; no known conflict).

## PSDK fork (decided 2026-12-25)
- The owner's public PSDK fork: https://gitlab.com/DoranVale/pokemonsdk-verdia (`origin`). The official PSDK is `upstream`.
- Intent: develop PSDK independently when necessary and take upstream improvements selectively, only when the owner likes them.
- The Studio submodule `psdk-binaries/pokemonsdk` points at the fork (`.gitmodules`: branch `verdia/integration`; recorded commit 40ce9b1 before milestone 1).
  After applying a fork patch inside that folder, commit the new submodule pointer in Studio.
- Claude can clone the fork from GitLab (allowed 2026-12-25); audits use the fork directly. It reports PSDK 26.63 (version.txt 6719).
- Engine-level changes are as large as the design needs (owner, 2026-12-25). Official updates are optional and not relied on.
  Reuse PSDK systems by extending them rather than duplicating them. List every core change below. Never merge upstream
  without the owner asking.
- Event direction: one story model (`ARCHITECTURE.md` section 1C). Story events was removed in H4.4 (section U).

### PSDK core changes (fork only)
| File | Change (milestone 1, 2026-12-25) |
|---|---|
| `scripts/4_Systems_805_World.rb` (new) | `Studio::StateGroup` + `::Entry`, `data_state_group`; `World::Registry`, `State`, `Conditions`, `Effects`, `Signals`, `Context`; `PFM::World` saved as `$world` (`on_player_initialize` / `on_expand_global_variables`); `PFM::Quests#verdia_state?`, `verdia_unlocked?`, `objective_done?`, `verdia_complete_objective`, `verdia_apply`; signals by `alias_method` chaining (never `prepend`) on `PFM::Quests#check_up_signal` (quest.started/finished/failed), `PFM::Bag#add_item` (item.obtained), `Game_Map#setup` (map.entered), `Game_Switches#[]=` / `Game_Variables#[]=` (state.changed, watched ids only); helpers `state`, `set_state`, `condition?`, `emit_signal` (global and `Interpreter`, which also has `run_effects`, `world_context`) |
| `scripts/script_index.txt` | loads `4_Systems_805_World.rb` after `4_Systems_800_Quest.rb` (file keeps CRLF) |
| `scripts/tools/Studio2PSDK.rb` | folder `worldStates` -> `:world_states`; empty folder allowed (undef group); `Studio::StateGroup::Entry.try_create` first in `psdk_studio_object_from_hash` (keeps strings) |
| `scripts/4_Systems_806_World_Events.rb` (new, M2) | `Studio::WorldEvent`, `Studio::EventPlacements`, `World::EventCompiler`, `World::StateCondition`, `World::Events` (install, refresh index, save hooks), `World::PlacedEvent < Game_Event`; `Interpreter#command_9300` (code 9300 in `COMMAND_TRANSLATION`), `#call_event`, `#erase_this_event_forever`, `world_*` node methods |
| `scripts/4_Systems_805_World.rb` (M2) | `Game_Map#setup` installs placed events (keeping saved positions) before `map.entered` |
| `scripts/tools/Studio2PSDK.rb` (M2) | folders `events` / `eventPlacements` compiled by `World::EventCompiler` into `:world_events` / `:event_placements` |
| `scripts/script_index.txt` (M2) | loads `4_Systems_806_World_Events.rb` after the 805 file |
| `scripts/4_Systems_807_World_Dialogue.rb` (new, M3) | `Studio::Character`, `Studio::Conversation`, `data_character`, `data_conversation`; `World::DialogueCompiler`, `World::Dialogue` (message prefix, text variables), `World::Voice`, `World::Barks` (+ `Bubble`); `Interpreter#world_context` sets "this character" (alias chain), `#play_conversation`, `#command_9301` (code 9301), conversation ops via `world_extra_node` (alias chain), `#world_show_message`; `PFM::Options#voice_sounds`; `GamePlay::Options::PREDEFINED_OPTIONS[:voice_sounds]` + `#initialize` alias adding it to the options order; `Spriteset_Map#update` alias runs barks |
| `scripts/4_Systems_806_World_Events.rb` (M3) | events have `character` (default sprite); `show_message` compiles every Studio field; `world_message` delegates to the dialogue file; node `play_conversation`; unknown ops go to `world_extra_node` |
| `scripts/4_Systems_004_Message.rb` (M3, **PSDK core**) | `UI::Message#start_text_animation`: the letter-reveal proc also calls `World::Voice.typed(text, count)` when the count changes (guarded by `defined?(World::Voice)`) |
| `scripts/tools/Studio2PSDK.rb` (M3) | `WORLD_FOLDERS` table: `characters` -> `:world_characters`, `conversations` -> `:conversations` (`World::DialogueCompiler`) |
| `scripts/script_index.txt` (M3) | loads `4_Systems_807_World_Dialogue.rb` after the 806 file |
| `scripts/4_Systems_808_World_Quests.rb` (new, M4) | `Studio::Quest#verdia`, `Studio::Quest::Objective#verdia`; `World::Clock` (in-game days), `World::Quests` (plans, stages, listeners, change queue), `World::QuestTexts` (journal); `PFM::Quests#verdia_*` (moved here from 805) and alias chains on `start`, `fail_quest`, `check_quest`, `get_earnings`, `check_up_signal`, the tracking methods (`add_item`, `beat_pokemon`, `catch_pokemon`, `see_pokemon`, `egg_found`, `get_egg`, `hatch_egg`); `Quest#objective?`, `#finished?`, `#objective_text_list`, `objective_verdia`, `text_verdia`; `PFM::Bag#remove_item` (item.lost); `Scene_Map#update_map_logic` (banners wait for a quiet frame); `Yuki::TJN.update_time` (days); `UI::Quest::Composition`, `RewardScreen`, `RewardButton`, `UI::QuestInformer` ("Quest updated"); helpers `quest_stage`, `quest_go`, `quest_complete`, `quest_ending` |
| `scripts/5_Battle_95_World_Signals.rb` (new, M4) | alias on `Battle::Scene#battle_end`: `battle.won` / `battle.lost` with the trainer(s) |
| `scripts/4_Systems_805_World.rb` (M4) | conditions `quest` at_stage / ended_with, `objective` by key; effect `quest` with stage, key, ending, amount; `Signals.moment`; digits in a signal subject are map ids (`normalize_subject`); `PFM::World` version 2 (`day`, `day_mark`); quest helpers moved to 808 |
| `scripts/4_Systems_806_World_Events.rb` (M4) | signal starts have a `detail`; `Events.interaction` emits `character.talked` when a talk ends; states also refresh on quest.stage / objective / rewarded and item.lost |
| `scripts/tools/Studio2PSDK.rb` (M4) | `verdia` of quests and objectives is kept as plain JSON data |
| `scripts/script_index.txt` (M4) | loads the 808 file after 807, and `5_Battle_95_World_Signals.rb` before `5_Battle_99_*` |
| `scripts/4_Systems_809_World_Lines.rb` (new, H1) | `Studio::Line`, `Studio::CharacterType`, `data_character_type`; `World::LinesCompiler` (lines, owners, specificity, inline scenes, old barks), `World::Lines` (speaker of an event, pools, choice, heard marks, greetings, trace); `Interpreter#command_9302` (code 9302: talk with lines), `world_say`, node `say_line` via `world_extra_node` (alias chain), `world_context` alias (this type) |
| `scripts/4_Systems_805_World.rb` (H1) | `World::Memory` (keys, time of day, weather words, speaker key, giver, reads table and its scan); `Context#type`; `emit` records the detail; conditions `happened` with detail / op / window, new `period`, `weather`, `map`; item effects record giver / `item.given`; `PFM::World` v3 (`times`, `notes`, `order`, `heard`, `last_said`, `count_since`, `count_today`, `within_days?`, `heard!`); `map.entered` detail = time of day; `Game_Map#setup` resets greetings |
| `scripts/4_Systems_806_World_Events.rb` (H1) | `WorldEvent#character_type` (`characterType`); type sprite; a state without a talk start talks with lines (9302); `say_line` node; `character.talked` / `type.talked` with the time of day |
| `scripts/4_Systems_807_World_Dialogue.rb` (H1) | `Character#lines`, `#problems`, `#speaker_key`; lines attached when compiling; barks chosen from bark lines (`World::Lines`); `choice.made` |
| `scripts/4_Systems_808_World_Quests.rb` (H1) | `SLOW_KINDS` gains `period`, `weather`, `map` |
| `scripts/tools/Studio2PSDK.rb` (H1) | folder `characterTypes` -> `:world_character_types`; `:memory_reads` built from every memory question (events, conversations, characters, types, quests) |
| `scripts/script_index.txt` (H1) | loads the 809 file after 808 |
| `scripts/4_Systems_810_World_Places.rb` (new, H2.1) | `Studio::PlacedPerson`, `PlaceZone`, `CharacterPlace`; `World::PlacesCompiler` (people and signs made from a card, spots, areas, characters' places); `World::Places` (install of a map and its linked maps, who should be where, changes out of sight, walking over a border, `place.entered`); alias chains on `Game_Map#update` and `Interpreter#world_context` |
| `scripts/4_Systems_805_World.rb` (H2.1) | `Game_Map#setup` notes who is where before a walk onto a linked map; `PFM::World#inside`; `place.entered` counts on arrival |
| `scripts/4_Systems_806_World_Events.rb` (H2.1) | `Placement` gains person / here / own_event / thing / map_key (outside its Struct fields: older psdk.dat still loads); `EventPlacements#zones`; `PlacedEvent` `away`, `go_away`, `come`, `saved_map`; "once" and "erased" by `saved_map` |
| `scripts/4_Systems_807_World_Dialogue.rb` (H2.1) | `Character#places`; people without an active state no longer bark |
| `scripts/4_Systems_809_World_Lines.rb` (H2.1) | a speaker can have two sources of lines (own, then their type's); `candidates` rewritten around groups |
| `scripts/script_index.txt` (H2.1) | loads the 810 file after 809 |
| `scripts/4_Systems_811_World_Jobs.rb` (new, H2.2) | `Studio::Job`, `ShopList`, `data_shop_list`; `World::JobsCompiler` (jobs, shops); `World::Jobs` (who has which job, sight of trainers, guarded areas, where a door leads, goods, room in the bag, `Aside`); `Interpreter#command_9303` (code 9303: thing used, trainer saw, area guarded) and the `world_*` methods of each job; alias on `Game_Map#update` |
| `scripts/4_Systems_805_World.rb` (H2.2) | effect `give_item` with `announce` (PSDK's `give_item` when an event or talk runs); `Interpreter#world_talking?` |
| `scripts/4_Systems_806_World_Events.rb` (H2.2) | `Placement#jobs`, `#hidden?` (name `invisible_…` for the item finder); `thing_page` (door: player touch, item: talk); `PlacedEvent#trigger`, `#invisible_event`, `#stepped_aside`; teleport node to a `spot` |
| `scripts/4_Systems_807_World_Dialogue.rb` (H2.2) | `Character#jobs` |
| `scripts/4_Systems_809_World_Lines.rb` (H2.2) | a talk runs jobs before and after the lines; `Lines.split`, `Interpreter#world_speak`, `#world_speech_prefix`; a gift that does not fit leaves its line unsaid |
| `scripts/4_Systems_810_World_Places.rb` (H2.2) | things (`thing`), jobs of placements and characters; people whose way is free leave or stand beside it (`Jobs::Aside`); `zone`, `zone_here`, `stepped_aside` |
| `scripts/tools/Studio2PSDK.rb`, `scripts/script_index.txt` (H2.2) | folder `shops` -> `:world_shops`; loads the 811 file after 810 |
| `scripts/4_Systems_812_World_Checkpoints.rb` (new, H4.1), `script_index.txt` (after 811) | `World::Checkpoints` (start from `Data/checkpoints/_start.json`, facts set and read back, F9 keeps a moment); `PFM::World#put_count`, `put_since`, `put_within`; aliases on `GamePlay::Save.save_filename` (test plays: `playtest_…`), `Scene_Title#action_play_game`, `Scene_Map#update`. Debug mode only |
| `scripts/4_Systems_816_World_Scene_Play.rb` (new, H4.5b), `script_index.txt` (after 815) | `World::ScenePlay`: a test play that begins beside someone and plays one scene, whole or from a step; interpreter command 9304 (9303 until H5.1: it took the place of 811's). Debug mode only |
| `scripts/4_Systems_812_World_Checkpoints.rb` (H4.5b) | Reads `scene` of the start; `Checkpoints.tell`; `Scene_Map#update` also calls `ScenePlay.frame` |
| `scripts/4_Systems_817_World_Paths.rb` (new, H5.1) | `World::Paths`: the search for a way, with a budget of time per drawn frame; `World::Scout`. Alias on `Scene_Map#update` |
| `scripts/4_Systems_818_World_Stage.rb` (new, H5.1), `script_index.txt` (after 816) | `World::Stage`: people a scene borrows, extras, the camera. Aliases on `Game_Character#update`, `Game_Event#refresh_page`, `Game_Player#update`, `#look_to`, `#update_scroll_map`, `Game_Map#save_events`, `Scene_Map#update_map_logic` |
| `scripts/4_Systems_819_World_Companions.rb` (new, H5.2), `script_index.txt` (after 818) | `World::Companions`: who comes along with the player. Alias on `Scene_Map#update_map_logic`; a task at `on_warp_end` (after PSDK's own followers). Uses PSDK's `set_follower` and works with `Yuki::FollowMe`; no core file changed |
| 805, 806, 807, 810, 811, 812, 815, 816, 818 (H5.2) | Effect `companion`, question `with_player`, save version 7; `PlacedEvent#companion` (talk, depth); fewer barks; their places and jobs rest; checkpoint fact `with:`; blocks `pose` and "everyone"; `Stage::Pose`, `Stage.present`, `Stage.step` |
| 815, 818 (H5.3b) | `via` of a walk (`Stage::Walk`: piece by piece, a tile without a way is left out); "appears" and "is gone" end walking behind somebody; "this person" who left under their own name is not there |
| `scripts/4_Systems_821_World_Together.rb` (new, H5.4), `script_index.txt` (after 820) | `World::Together`: several blocks at once, each in a fiber of its own; `Interpreter#world_scene_together` |
| 818, 821 (H5.4.1) | See "H5.4.1" near the end of this file |
| `scripts/4_Systems_822_World_Skip.rb` (new, H5.4), `script_index.txt` (after 821) | `World::Skip` (key, dark, ring: `Veil`); aliases on `Interpreter#message`, `#world_conversation`, `#world_node`, `#world_line`, `#world_menu`, `#world_scene_battle`, `Scene_Map#update_map_logic`, `#update_graphics` |
| 807, 809, 810, 813, 815, 816, 818, 820 (H5.4) | `Conversation#skip`; `Places.pass_over`, `put_down`; `Scenes.at_once`, `bars_to`, `World::Bars` (aliases on `Spriteset_Map#update`, `Scene_Map#update_map_logic`); black bars of a start from a step; `Stage.hurry`, `bring_along`, `look_again`, `Follow#catch_up`, `Walk#left`; boxes about meters are in front of the bars |
| `scripts/4_Systems_820_World_Elsewhere.rb` (new, H5.3d), `script_index.txt` (after 819) | `World::Elsewhere`: a scene shows another map without the player. `Game_Player#world_keep`, `world_look_on`, `world_be_back`; aliases on `Game_Event#can_parallel_execute?`, `#check_event_trigger_auto`, `Yuki::FollowMe.update`, `.init`; save hooks `:world_elsewhere` (first before, last after) |
| 805, 808, 810, 811, 813, 814 (H5.3d) | `World.map_id`, `World.elsewhere?`, `World.home_map`: questions about the map mean the player's own; no place is entered, no job looks, nobody is missing "under the player" meanwhile |
| 815, 816, 818, 819 (H5.3d) | Block `elsewhere`; music of the scene's own is noted; a start from a step that is somewhere else; the player and who is with them are not found meanwhile; `Companions.catch_up`; "this person appears" on another map; no step over a corner behind somebody |
| 816 (H5.3c) | A test start takes `side` (from which side of somebody the player stands) and `turn: false` (nobody was talked to) |
| 805, 806, 810, 812, 813 (H5.3a) | Question `inside`; signal `place.left`; situations with a scene that ask for a place play when a game begins there, not after a test start |
| 807, 809, 810, 815, 816 (H5.1) | Extras of a scene (`cast`); borrowed people stay where they are in the dark, and over a border; the new blocks and the end of a scene; people and camera of a start from a step |
| `scripts/4_Systems_805_World.rb` (H4.1) | `Signals.quietly`, `quiet?`: nothing is announced or recorded inside |
| `scripts/4_Systems_808_World_Quests.rb` (H4.1) | `Quests.place_of`, `put`, `mark`: read and set where a quest is, without effects |
| `scripts/4_Systems_815_World_Scenes.rb` (new, H4.4), `script_index.txt` (after 814) | `World::SceneCompiler` (blocks wait, sound, screen, bubble, picture, go to, battle, play a scene), `World::Scenes` (scenes waiting for a quiet moment, held tone, picture 48, tidying up); alias chains on `Interpreter#create_fiber`, `#world_conversation`, `#world_extra_node`, `Yuki::TJN.update`, `GamePlay::Menu#init_indexes`; `UI::JournalMenuButton` and the menu action `:open_journal` through PSDK's own `register_button` |
| `scripts/4_Systems_805_World.rb` (H4.4) | effects `badge`, `pokedex`; save version 6 (`wordings`, `scenes`); `next_wording!` |
| `scripts/4_Systems_807_World_Dialogue.rb`, `808`, `812` (H4.4) | the new blocks and what follows a battle; waiting scenes are looked at in the map's frame; what only Story events needed is gone |
| `scripts/4_Systems_809_World_Lines.rb` (H4.4) | `priority` instead of `role` (old lines converted), never heard first, several wordings |
| `scripts/4_Systems_813_World_Meters.rb`, `814` (H4.4) | a situation's `scene`; name of the menu button; `World::Journal.anything?` |
| `scripts/4_Systems_823_World_Routines.rb` (new, H3.1), `script_index.txt` (after 822) | `World::Routines`: strolls, rounds, poses, the way to the next place, making way for the player; `RoutinesCompiler`; `Paths.standable?`. Alias on `Scene_Map#update_map_logic`; adds its part to `Elsewhere::PARTS` |
| 806, 810, 811, 818, 820 (H3.1) | `Placement#activity`; `CharacterPlace#activity`, `#comes`, `#held` (outside the Struct fields); `Places.settle` lets people walk in view, `crossing` keeps a round; nobody blocks while underway; `Stage.borrow` takes over a pose, `place_at` notes which place held; `Game_Character#update` rests PSDK's own walking for them |
| `scripts/4_Systems_824_World_Clock.rb` (new, H3.2a), `script_index.txt` (after 823) | `World::Clock` (settings, first hour, `set`, waiting during scenes), `World::Rest`; `Interpreter#world_rest`; aliases on `Yuki::TJN` (`update`, `one_minute`, `current_time_set`, `change_tone`) and `GamePlay::Menu` (`create_graphics`, `update_graphics`, `visible=`, `fade_out`) |
| 805, 806, 811, 812, 818, `tools/Studio2PSDK.rb` (H3.2a) | effects `time`, `clock`; save version 8 (`clock_started`); job and thing `rest`; checkpoints ask `World::Clock` for the hours; "Play from here" moves the time; `:world_clock` in psdk.dat |
| `scripts/4_Systems_825_World_Ways.rb` (new, H3.3), `script_index.txt` (after 824) | `World::Ways`: from map to map (`Network`, `Ground`), journeys, doors, "… is at …"; alias on `Scene_Map#update_map_logic`. Reads maps that are not shown with PSDK's own `Yuki::MapLinker.load_map_data` |
| 805, 810, 811, 812, 815, 818, 823 (H3.3) | Condition `whereabouts`; `CharacterPlace#by` (outside the Struct fields); `Places.settle` lets journeys go on, also through a warp on the same map; a save keeps no tile of somebody on the way; a scene that asks for somebody who is still coming has them at once; `Routines::Walk` to any goal, `Routine#task` |
| `scripts/4_Systems_826_World_Crowds.rb` (new, H3.4), `script_index.txt` (after 825) | `World::Crowds`: people who fill an area, `CrowdsCompiler`; adds its part to `Elsewhere::PARTS`. No alias, no core file |
| 805, 806, 809, 810, 816, 823, 825, 890 (H3.4) | `$world.crowd_visit` (saved); `PlaceZone#crowd`, `Placement#crowd` (outside the Struct fields); pictures of a kind in turn; `Places.install_people`, `settle_all`, `wanted_now` ask the crowd; "map012.a1#@sailor" in a test start; `Routines::Linger`, two repairs of walks and rounds; `Network.older_events`; rows for rounds and crowds in the F8 check |
| `scripts/4_Systems_827_World_Pokemon.rb` (new, P1.1), `script_index.txt` (after 826) | `World::Life`, `Moment`, `Moments`, `Lives`: what each Pokémon of the player lived through. `PFM::Pokemon#life`; aliases on `PFM::Pokemon#handle_post_evolution_events`, `#egg_finish`, `PFM::GameState#add_pokemon`, `Interpreter#internal_add_pokemon_final`, `#internal_store_pokemon_final`, `#npc_trade_sequence` |
| `scripts/4_Systems_828_World_Life_Page.rb` (new, P1.1), `script_index.txt` (after 827) | The life story page of the summary. `GamePlay::Summary`: `LAST_STATE` is 5, seven more modes of buttons in `KEYS` / `ACTIONS`, aliases on `create_uis`, `load_texts`, `ctrl_id_state`, `ui_available?`, `update_pokemon`, `update_ui_visibility`, `update_inputs_view`, `update_mouse`, `mouse_a`, `mouse_left`, `mouse_right`, `mouse_cancel`; `UI::Summary_Memo#load_text_info`, `#load_egg_text_info` (day of the game instead of the computer's date); `GamePlay::PokemonStorage#main_end` |
| `scripts/5_Battle_96_World_Lives.rb` (new, P1.1), `script_index.txt` (after 95) | `World::Fight`: a battle for the records. `PFM::PokemonBattler#life`; aliases on `Battle::Logic#update_battler_turn_count`, `Battle::Actions::Switch#execute`, `Battle::Scene#battle_end` (reads before PSDK ends the battle), `#give_pokemon_procedure` |
| 805, 808, 811, 815, `tools/Studio2PSDK.rb` (P1.1) | Entry type `moment`, effects `moment`, `give_pokemon` with `nickname` and `past` (whoever is talking gave it); days; `remember` of a trainer job and of a scene's battle; `:pokemon_memory` in psdk.dat |
| `scripts/4_Systems_829_World_Asking.rb` (new, P1.2), `script_index.txt` (after 828) | `World::Asking`: questions about a Pokémon, the other way round for checkpoints. Aliases on `PFM::GameState#heal_party` and `Scene_Map#call_scene` (a menu, box or battle is over: signal `pokemon.changed`) |
| 805, 806, 807, 809, 812, 813, 815, 816, 822, 827, 96 (P1.2) | `Context#chosen`, `found`, `finds`; `Condition#call` hands over the Pokémon it found; scope `pokemon` (`State.write_on`); `Interpreter#world_asks?`, `#world_look`; {chosen}, {chosen:species}; `Lines.choose` keeps whom each line found; `Situations.chosen_for`; checkpoint facts `asked:…`, `story` of a party member and of a kept moment; `Life#values`; what the player sees of them on top of the page (`Moments.now`) |
| `scripts/4_Systems_830_World_Named.rb` (new, P1.3), `script_index.txt` (after 829) | `World::Named`, `PokemonChanges`, `Choosing`; `Interpreter#world_scene_choose`. Alias chains: `GamePlay::Party_Menu#create_team_buttons`, `#init_win_text`, `#on_map_choice` (mode `:world_choose`), `GamePlay::PokemonStorage#release_pokemon`, `#release_selected_pokemon`, `GamePlay::PokemonTradeStorage#trade_pokemon`, `Interpreter#npc_trade_sequence` |
| 805, 807, 812, 815, 816, 821, 829 (P1.3) | Entry type `named` (`named?`, `free?`), effect `change_pokemon`, `name` of `give_pokemon`, `PFM::World#named`, `#away` (version 9); `{named:…}`, `Choosing.finish` after compiling a scene; `named` of a checkpoint's Pokémon, `names` and `others` of a kept moment; block `choose_pokemon`; `before.chosen` of a test start; changes that open a screen take their turn (`Part#announces?`); `who: "named:12"`, row `where`, `Asking.fits`, `make_named` |
| `scripts/4_Systems_831_World_Own_Pokemon.rb` (new, P2), `script_index.txt` (after 830) | `World::Own` (who is meant, one body for each, the tiles of the party, who leaves when the talk is over), `World::Paths.within`, `World::Stage.leftovers`; `Interpreter#world_stage_gather`, `#world_own_cry` and others. Alias chains: `Yuki::FollowMe.player_pokemon_entities`, `.player_pokemon_lets_go_entity` (whoever is in a scene does not follow as well) |
| 807, 810, 815, 816, 818, 821, 824 (P2) | Speaker `pokemon`, `{chosen}` and `{named:…}` also in a typed name; a place to rest keeps `stepAnime`; block `gather`, a cry with `who`, a bubble over the party; who was chosen before "from here"; own ones as people of a scene, every Pokémon extra moves on the spot; `gather` in "at the same time"; "(It costs 1 Oran Berry.)" |
| `scripts/4_Systems_823_World_Routines.rb` (P2 fix 1) | Somebody on a round who goes on from where they were and gets to none of their stops: the game crashed after ten seconds; they stand and try again, and the console says who |
| `scripts/8_World_Picture.rb` (new, test of a larger picture 2026-12-31), `script_index.txt` (before `9_Loaded_Last.rb`); 818 (`Camera#edge`) | `World::Picture`: see `milestones/PICTURE_SIZE.md`. Replaces nothing at 320 × 240 |
| `scripts/4_Systems_890_Speed_Check.rb` (new, speed check 2026-12-27), `script_index.txt` | `SpeedCheck` (F8 in debug mode: walkers in steps, timings, `speed_check.txt`); alias on `Scene_Map#update` (times the game's work) |

## A. Story events and quest graph (removed in H4.4)
Story events (its page, script, tests and debug toolkit; sections D to G of older versions of this file) was removed in Habitat H4.4: see section U and
the Git history. What stays from it: `requires` and `graph` of `src/models/entities/quest.ts` (the "All quests" view of World › Quests).

## B. Native (Studio 3.0 style) event editor additions - from an earlier session, NOT yet audited
New commands: Play sound, Wait, Stop event execution, Call scene (bestiary), Show screen animation
(`src/models/entities/event/**`, `src/views/components/world/event/commands/**`), plus supporting changes in
`EventConvertUtils.ts`, `readRMXPEvents.ts`, `eventCommandCreation.ts`, input components, `path.ts`, `migrateData.ts`,
`selectMigrations.ts`. Status: type-checks. Owner playtest 2026-12-25: all work except that Show screen animation could not be found in the
command list; its menu label (and 20 other editor labels for these commands) was missing from `assets/i18n/*.json` and is now added.
Still to confirm in the game: Show screen animation (flash and shake) running in PSDK.

## C. Housekeeping
- Removed stray `src/main/index.ts.before-window-test.bak`.
- Type check (`npx tsc --noEmit`): only the upstream `@electron-forge/plugin-vite` error remains.

## H. Milestone 1: world state, conditions, effects, signals, saves (2026-12-25)
Spec: `docs/claude/milestones/M1_FOUNDATIONS.md`. Runtime: fork file above.
| File | Purpose |
|---|---|
| `src/models/entities/worldState.ts` | Group/entry/counters zod validators, entry rules, full names, key cleaning, `computeWorldStateIds` |
| `src/models/entities/worldLogic.ts` | Shared condition (`all/any/not` + 12 leaf kinds) and effect (11 kinds) validators and defaults |
| `src/utils/worldState/worldStateUtils.ts` | Rows + search, id allocator (never reuses, skips reserved ids), type/scope changes, problems |
| `src/utils/worldState/importWorldStates.ts` | Pure, idempotent import of `System.rxdata` names and Story events values (same ids) |
| `src/backendTasks/worldStateImportSources.ts`, `saveWorldStateIds.ts` | Read import sources (ts-marshal); write `Data/Studio/worldStateIds.json` |
| `src/hooks/useWorldStates.ts` | Multi-group updates with saving flags and counters |
| `src/views/pages/database/WorldState.page.tsx` (removed in H4.2, see S) | Database › World state: virtualised folder/group list, search over all entries, group editor, import, Condition builder tab |
| `src/views/components/worldLogic/*` | `WorldShell`, `VirtualList`, `CommitInput`, `StatePicker`, `ConditionEditor`, `EffectEditor`, field inputs, `worldLogicData` |
| Wiring | `GlobalStateProvider.tsx` (`worldStates`, `worldStateIds`, `savingWorldStateIds`, `selectedDataIdentifier.worldState`), `readProjectData.ts` (key, empty folder, counters file), `deserializeProjectData.ts`, `useProjectLoadProcessor.ts`, `useProjectLoad/types.ts`, `useProjectSave/*` (step `saveWorldStateIds`), `useProjectData.ts` (`useProjectWorldStates`), `generateSelectedIdentifier.ts`, `preload.ts`, `main/index.ts`, `Database.page.tsx`, `NavigationDatabase.tsx` |
| `src/views/pages/database/StoryEvents.page.tsx` | Save now gives new values a number above every number it used before and skips ids owned by World state (it used `901 + count`, which could repeat a deleted value's number) |
| `custom/tests/world/*` | Ruby tests (97) and 10,000-entry benchmarks against the fork's real files; `world_compat_test.rb` loads the world file with `custom/psdk-scripts` in game order |
| `custom/tests/render/world_entry.tsx`, `world_stub.tsx`, `run.sh` | World state page render test with 10,000 entries |

Decisions taken while implementing (spec deviations): psdk.dat key is `:world_states` (Ruby naming, like `:trainer_classes`);
`state.changed` is not recorded in `happened` (the state itself is the record; keeps saves small); `weekday` days are 0 = Sunday,
PSDK's virtual day 7 counts as Sunday; condition values of a choice are stored as the option name; defaults of global
entries are applied on a new game and, on load, only to entries newer than the save (`PFM::World#default_mark`); changing a
World switch/variable sets `$game_map.need_refresh` so RPG Maker event pages react as after "Control Switches".
Benchmarks on the build machine: registry 8 ms, condition 0.7 µs, emit 0.4-0.7 µs, 10,000 flags +1.25 KB of save.

## I. Milestone 2: Studio events in the game (2026-12-25)
Spec and decisions: `docs/claude/milestones/M2_EVENT_RUNTIME.md` (section 10). Runtime: fork file 806 above.
| File | Purpose |
|---|---|
| `src/models/entities/event/event.ts` | `states` (condition, appearance, movement) on events; `EVENT_STATE_VALIDATOR` |
| `src/models/entities/event/startCommands/start.ts` | start `state`, trigger `signal` with `signal`/`subject`; `RUNTIME_TRIGGERS`, `INTERACTION_TRIGGERS` |
| `src/models/entities/event/worldCommands/worldCommands.ts` | condition, effects, once, emit_signal (new); move_event, teleport_player, teleport_event, change_screen_tone, call_event (typed, defaults keep old files loading); route words |
| `src/models/entities/event/command.ts` | union updated; library `enabled` = what the game runs |
| `src/models/entities/eventPlacements.ts` | `Data/Studio/eventPlacements/<map>.json` validator (`nextUid`, placements) |
| `src/views/components/world/event/world/EventWorldPanel.tsx` | States / Placed / Problems panel left of the graph |
| `src/views/components/world/event/commands/world/*` | `WorldCommandNode`, `WorldCommandEditor`, `StartWorldFields`, summaries |
| `src/utils/events/worldEventProblems.ts` | Problem checker (`RUNTIME_COMMANDS`) |
| `src/hooks/useEventPlacements.ts` | Writes placement files (moves between maps) |
| `src/views/components/world/map/MapPlacedEvents.tsx` | World › Map lists the events placed on the map |
| Wiring | `GlobalStateProvider.tsx` (`eventPlacements`), `readProjectData.ts`, `deserializeProjectData.ts`, `useProjectData.ts`, `CommandToNodes.ts`, `EventIcon.tsx`, `CommandEditorOverlay.tsx`, `eventCommandCreation.ts`, `entityCreation.ts` (new events get a Default state), `EventConvertUtils.ts`, `StartCommand.tsx`, `EventEditor.tsx`, `Event.page.tsx` (developer-mode gate removed), `Map.page.tsx`, `assets/i18n/en.json` |
| `custom/tests/world/world_events_test.rb`, `world_roundtrip_test.rb` | Runtime against PSDK's real interpreter, Game_Event and RPG classes (32 + 3 benchmarks); Studio-saved files compiled by the game (8) |
| `custom/tests/render/event_entry.tsx`, `build_event.mjs`, `i18n_stub.ts` | Event editor render test (16), exports what Studio saves |

## J. Milestone 3: characters and dialogue (2026-12-25)
Spec + decisions: `docs/claude/milestones/M3_CHARACTERS_DIALOGUE.md` (section 10).
| File | Purpose |
|---|---|
| `src/models/entities/character.ts` | Character validator (portraits, voice, barks, nextTextId), `characterPortrait` (emotion -> neutral -> none) |
| `src/models/entities/conversation.ts` | Recursive block validator (line, choice, branch, effects, jump, end), `walkConversationBlocks`, `conversationOutcomes` |
| `src/utils/dialogue/conversationScript.ts` | Script box parser and writer (lossless: JSON for what the short form cannot say) |
| `src/utils/dialogue/blockTree.ts`, `conversationOutputs.ts`, `conversationProblems.ts` | Block edits by id; Conversation node handles and wire remapping; problems |
| `src/hooks/useDialogueData.ts` | Characters/conversations with their dialog files in one state update; safe text read/write |
| `src/views/pages/database/Characters.page.tsx` | Database › Characters (list, name/description texts, sprite, portraits, voice, barks with conditions, used by) |
| `src/views/pages/world/Conversations.page.tsx` | World › Conversations (outline editor with marker buttons, Script tab, Problems) |
| `src/views/components/worldLogic/ProjectFileField.tsx`, `WorldShell.tsx` | Project file picker (stores names without extension); `WorldBoundary`, `TextField` |
| Event side | `event.ts` (`character`), `showMessage.ts` (`character`, `emotion`), `worldCommands.ts` (`play_conversation`), `command.ts` (union + library), `eventCommandCreation.ts` (messages default to the event's character), `entityCreation.ts`, `CommandToNodes.ts`, `EventIcon.tsx`, `CommandEditorOverlay.tsx`, `WorldCommandEditor.tsx`, `WorldCommandNode.tsx` + `worldCommandSummary.ts` (outputs per outcome), `worldEventProblems.ts` (dialogue checks), `EventWorldPanel.tsx` ("This event is"), `ShowMessageEditor.tsx` (Speaker section), `ShowMessageCommand.tsx` (placeholder shows the character) |
| Upstream file touched | `src/views/components/world/event/hooks/useEventFlow.tsx`: after a node editor closes, that node's edges are rebuilt too (outputs can be rewired) |
| Wiring | `GlobalStateProvider.tsx` (`characters`, `conversations`, selected ids), `readProjectData.ts` (keys; `OPTIONAL_DATA_KEYS`), `deserializeProjectData.ts`, `useProjectData.ts` (`NO_SELECT_OPTION_KEYS`), `generateSelectedIdentifier.ts`, `Database.page.tsx`, `NavigationDatabase.tsx`, `World.Router.page.tsx`, `WorldNavigation.tsx`, `assets/i18n/en.json` |
| `custom/tests/world/world_dialogue_test.rb`, `event_harness.rb` | Dialogue runtime against PSDK's real interpreter (31 + 3 benchmarks + 5 Studio-export playthrough checks); the headless game is now shared with `world_events_test.rb` (which takes the best of 3 map loads for its setup benchmark) |
| `custom/tests/render/dialogue_entry.tsx` | Characters, Conversations, script round trip, Conversation node (36); exports what Studio saves (JSON + CSV) |

## K. Milestone 4: Quests 2.0 (2026-12-25)
Spec, decisions and what differs from the spec: `docs/claude/milestones/M4_QUESTS.md` (sections 12-13).
| File | Purpose |
|---|---|
| `src/models/entities/quest.ts` | `verdia` on quests (`QUEST_DESIGN_VALIDATOR`: category, giver, start, rewards, stages, endings, outcomes…) and objectives (`key`, `stage`, `track`…); `objective_verdia` |
| `src/models/entities/worldLogic.ts`, `event/startCommands/start.ts` | quest stage / ending / objective key in conditions and effects; start `detail`; `KNOWN_SIGNALS` |
| `src/utils/quests/questDesign.ts` | New quest, upgrade of an older one, keys (never reused), stages, endings, rules, turn-in stage, graph edges and layout, position -> key references |
| `src/utils/quests/questUsage.ts`, `questProblems.ts` | Who uses each quest (events, conversations, characters, quests, Story events); problem checker |
| `src/utils/quests/importStoryOutcomes.ts` | Story events quest outcomes -> quest effects (a whole quest or not at all) |
| `src/hooks/useQuestDesign.ts` | One state update for quest + texts + converted references; problem context |
| `src/views/components/database/quest/design/*` | Stage graph, stage / ending / setup / fail cards, objective card, used by, problems |
| `src/views/pages/database/Quest.page.tsx`, `QuestGraph.page.tsx` | Tabs; category colours, problem count, double-click to open |
| Event side | `StartWorldFields.tsx` (stage / objective / ending), `EventWorldPanel.tsx` ("Quests of this event"), `worldEventProblems.ts` (deleted quest content), `worldCommandSummary.ts` |
| `src/views/components/worldLogic/*` | `QuestWordSelect`, `ObjectiveSelect`, `EffectRow`; `worldLogicData.questInfo` replaces `objectives` |
| Upstream quest editors | new quests get stages (`entityCreation.ts`); goal editor keeps an objective's key and stage; imports leave story objectives behind; deleting a quest deletes its dialog file |
| `custom/psdk-scripts/00200_story_events.rb` | skips its quest outcomes for a quest with effects of its own; completes story objectives |
| `assets/i18n/*.json` | `objective_verdia` in every language |
| `custom/tests/world/world_quests_test.rb` | Engine against PSDK's real quest, clock, journal and interpreter code (87 checks, Studio play-through, 1,000-quest benchmarks) |
| `custom/tests/render/quest_entry.tsx` | Quest page, older quests, import, problems, event starts, scale; exports the quest the game then plays |

Quest texts: dialog file `800000 + quest id`.

## L. Habitat H0: graph fixes (2026-12-26)
Spec and decisions: `docs/claude/milestones/H0_GRAPH_FIXES.md`. No PSDK change, no change to saved files.
| File | Purpose |
|---|---|
| `src/views/components/graph/useArrowDrag.ts` | Connect by dropping anywhere on a block, move an arrow by its head or from its output, drop on empty space to remove; `ArrowData`, `selectedOnTop` |
| `src/views/components/graph/GraphEdge.tsx`, `RemoveButton.tsx` | The arrow of every graph (selected look, label, ✕, bend for twins), arrow heads, ✕ for blocks |
| `src/views/components/graph/GraphMenu.tsx`, `GraphToolbar.tsx`, `graphKeys.ts` | Right-click menu; undo / redo buttons; Delete + Backspace, Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z, focus rules |
| `src/hooks/useGraphHistory.ts` | Undo / redo from the project data (so node editors and side panels count too), with the dialog file of the event or quest |
| `src/views/components/world/event/hooks/useEventGraphMenu.tsx` | Right-click menu of the event graph |
| Event side (upstream files) | `EventEditor.tsx`, `useEventFlow.tsx` (an output holds one arrow, the newest; history; paste at a point), `CommandNode.tsx` (✕, stronger selection), `CustomHandle.tsx` (connected outputs can be dragged, hints), `EventUtils.ts` (`buildEdges`); `CustomEdge.tsx` removed |
| Quest side | `StageGraph.tsx`, `QuestGraph.page.tsx` (now a ReactFlow graph; a click no longer deletes an arrow), `questDesign.ts` (`removeFromGraph`, `moveArrow`, wider automatic columns), `useQuestDesign.ts` (`source`) |
| `custom/tests/graph/*` | 53 checks with mouse and keyboard in a real Chromium |

## M. Habitat H1: memory and lines, Studio side (2026-12-26)
Spec, decisions, playtest: `docs/claude/milestones/H1_MEMORY_AND_LINES.md` (sections 15-17). Runtime: fork files 805-809.
| File | Purpose |
|---|---|
| `src/models/entities/line.ts`, `characterType.ts`, `emotion.ts` | Line validator (kind, When, Then, scene, repeat, importance, owner); background types (`Data/Studio/characterTypes`, dialog files from 720000), `speakerKey` |
| `src/models/entities/worldLogic.ts` | `happened` with detail / op / window; `period`, `weather`, `map`; new signals |
| `src/models/entities/character.ts`, `event/event.ts`, `event/worldCommands/worldCommands.ts` | `lines`, `nextLineKey`; `characterType`; node `say_line` |
| `src/utils/memory/memoryThings.ts` | The things the game remembers, in words; memory keys; sentences |
| `src/utils/lines/*` | Choice of a line (copy of the game's), made-up situations for Why?, edits, problems, usage |
| `src/hooks/useLineApi.ts`, `useDialogueData.ts` | Edits of one speaker as one change; "Make reusable"; background types |
| `src/hooks/useGraphHistory.ts` | `useCompanions`: undo on the quest page covers lines and their texts |
| `src/views/components/lines/*` | `LinesTab`, `LineCard`, `WhyPanel`, `useSituation`, `OwnedLines` (quest page), `LostLines` (deleted stage or ending) |
| `src/views/components/dialogue/ConversationOutline.tsx` | The outline editor, moved out of `Conversations.page.tsx` and shared |
| `src/views/components/worldLogic/*` | `MemoryFields`, `PickSelect` (list, or search from 40 entries), `worldLogicData` (names of people, maps, quests, lines) |
| Pages | `Characters.page.tsx` (tabs, background types, used by), quest `StagePanel` / `SidePanels` / `QuestReports`, `EventWorldPanel` ("This event is"), `WorldCommandEditor` |
| Wiring | `GlobalStateProvider.tsx`, `readProjectData.ts`, `deserializeProjectData.ts`, `useProjectData.ts`, `useQuestDesign.ts`, `questUsage.ts`, `questProblems.ts`, `worldEventProblems.ts`, event command tables, `assets/i18n/*.json` (`event_command_say_line`) |
| `custom/tests/render/lines_entry.tsx`, `custom/tests/world/lines_studio.rb` | The playtest in a simulated browser (61 checks), then played in the game's code from the saved files, plus 400 random situations compared |

## N. Habitat H1.1: roles and taking turns (2026-12-26)
Spec: `docs/claude/milestones/H1_MEMORY_AND_LINES.md`, section 18. Fork: `4_Systems_809_World_Lines.rb` (`candidates`, roles,
`role_and_repeat`, once per visit), `4_Systems_805_World.rb` (`PFM::World#rounds`, `new_round!`).
| File | Purpose |
|---|---|
| `src/models/entities/line.ts` | `role` replaces `importance` (converted on load), repeat `visit` |
| `src/utils/lines/chooseLine.ts`, `src/views/components/lines/useSituation.ts` | Copy of the game's choice with round, visit and heard marks |
| `src/views/components/lines/LineCard.tsx`, `LinesTab.tsx`, `src/utils/lines/lineEdits.ts`, `lineProblems.ts` | Role menu, quest lines must-say once per visit, new problems |
| `src/utils/memory/memoryThings.ts`, `MemoryFields.tsx`, `ConditionEditor.tsx` | "This is the first time" only for talks and visits |
| `src/views/components/worldLogic/askConfirm.tsx` + every former `window.confirm` | Confirm box inside the window |

## O. Habitat H2.1: map view (2026-12-26)
Spec, decisions, playtest: `docs/claude/milestones/H2_MAP_VIEW.md` (sections 15 and 16).
| File | Purpose |
|---|---|
| `src/views/pages/world/MapView.page.tsx` | World's first page (`/world/view`) and what opens after loading a project; remembers the last map |
| `src/views/components/world/mapView/*` | `MapCanvas` (React Flow: things, areas, keys, menus, area tool), `MapPicture` (small and full picture), `Sprite`, `MapNodes`, `WhatGoesHere`, `ThingCard` + `cardParts`, `MapSidePanel`, `AsIf`, `useMapView`, `useTalk`, `useOldThings` |
| `src/utils/map/*` | `mapDraft` (one change of the project), `mapEdits` (place, move, copy, turn, convert), `mapThings` (what stands there, as-if, walls, neighbours), `mapProblems` (+ who uses a spot or area) |
| `src/hooks/useMapHistory.ts` | Undo and redo over every map, characters, words and events |
| `src/models/entities/eventPlacements.ts`, `characterPlace.ts`, `character.ts` | People, signs, spots, areas (all with defaults: M2 files load unchanged); `StudioPlacedPerson`; `places`, `nextPlace`. Words of a map's people: dialog file 740000 + map id |
| `src/hooks/useDialogueData.ts`, `useEventPlacements.ts` | Speakers placed on maps; `useDeleteMapPeople` (map deletion) |
| `src/utils/lines/chooseLine.ts` | `chooseFrom`: own and shared lines |
| `src/utils/memory/memoryThings.ts`, `worldLogicData.ts`, `MemoryFields.tsx` | "Visited the spot or area", map names, places |
| `StartWorldFields.tsx`, `ObjectiveCard.tsx`, `WorldCommandEditor.tsx`, `Characters.page.tsx` | Start on entering a place, quest goal "Reach a spot or area", characters as move targets, "Maps they stand on" |
| Removed | `Overview.page.tsx`, `world/overview/*`, `MapPlacedEvents.tsx` (replaced by the map view) |
| `custom/tests/map/*`, `custom/tests/world/world_places_test.rb` | 43 checks in Chromium, 66 in the game's code |

## P. Habitat H2.2: jobs (2026-12-26)
Spec, decisions, playtest: `docs/claude/milestones/H2_MAP_VIEW.md` (section 17).
| File | Purpose |
|---|---|
| `src/models/entities/job.ts`, `shop.ts` | Jobs (sign, door, item, trainer, shop, healer, blocks), wares, door targets; named shops (`Data/Studio/shops`) |
| `eventPlacements.ts`, `character.ts` | `behaviours` = jobs of a placement / a character; `thingKind` replaces `isSign` |
| `worldLogic.ts`, `EffectEditor.tsx` | `give_item` with `announce` ("with jingle and message", on for new ones); item picked by name |
| `src/utils/map/mapJobs.ts` | Placing doors, items, trainers; edits of jobs and their words; pairs of doors; where a door leads; tiles a trainer sees |
| `src/utils/map/jobProblems.ts`, `mapGround.ts` | What would not work with jobs and shops; walls and size of a map |
| `src/views/components/world/mapView/JobCards.tsx`, `DoorPicker.tsx`, `WareList.tsx` | "Does" part and the form of each job; "Where does it lead?"; list of things for sale |
| `ThingCard`, `WhatGoesHere`, `MapCanvas`, `MapNodes`, `MapSidePanel`, `cardParts`, `useMapView`, `MapView.page` | Door and item cards, new groups in "What goes here?", badges, door arrows, sight, double-click through a door |
| `src/views/pages/database/Shops.page.tsx` | Database › Shops |
| `Characters.page.tsx`, `QuestReports.tsx`, `questUsage.ts` | What a character does; a quest's Used by lists maps and shops |
| `lineEdits.ts` (`addGift`), `useLineApi.ts` | "Gives an item" as a line |
| `WorldCommandEditor.tsx`, `worldCommands.ts` | Teleport the player to a spot |
| Wiring for `shops` | `GlobalStateProvider.tsx`, `readProjectData.ts`, `deserializeProjectData.ts`, `useProjectData.ts`, `generateSelectedIdentifier.ts`, `useMapHistory.ts`, `mapDraft.ts`, `Database.page.tsx`, `NavigationDatabase.tsx`; `useEventPlacements.ts` (doors to a deleted map) |
| `custom/tests/world/engine_harness.rb`, `world_jobs_test.rb` | A player who really walks PSDK's code (83 checks with the Studio play-through) |
| `custom/tests/map/run.mjs` | The jobs with mouse and keyboard, exported for the game (`…-jobs`) |

## Q. Speed check (2026-12-27)
Spec, playtest: `docs/claude/milestones/SPEED_CHECK.md`. Studio: no change. Test: `custom/tests/world/world_speed_check_test.rb` (in `run.sh`).
Run by the owner 2026-12-27: results in the same file.

## R. Habitat H4.1: Play from here and checkpoints (2026-12-27)
Spec and how it was built: `docs/claude/milestones/H4_MEMORY_AND_CONSOLIDATION.md` (sections 6, 15 and 16). Fork: files 805, 808, 812.
| File | Purpose |
|---|---|
| `src/models/entities/checkpoint.ts` | Checkpoint validator, `CheckpointStart`, new party members |
| `src/utils/checkpoints/checkpointFacts.ts`, `checkpointProblems.ts` | Fact id -> question (`leafOf`), hour and time of day, a checkpoint as a situation, what the game is told; problems |
| `src/backendTasks/checkpoints.ts` | Reads, writes, deletes `Data/checkpoints`; writes the start and runs the game (`startPSDKFromCheckpoint`) |
| `src/hooks/useCheckpoints.ts` | One shared list, read again when Studio gets the focus; the chosen one; saves the project before playing |
| `src/views/pages/world/Checkpoints.page.tsx`, `src/views/components/checkpoints/*` | World › Checkpoints; party editor |
| `mapView/AsIf.tsx`, `useMapView.ts`, `MapCanvas.tsx` | Start from a checkpoint, keep changes; right-click: Play from here, New checkpoint here, Move here |
| `PlayButton.tsx`, `WorldNavigation.tsx`, `World.Router.page.tsx`, `preload.ts`, `main/index.ts`, `startPSDK.ts` | Play menu, route, wiring |
| `src/utils/lines/situation.ts` | Fixed: a choice's starting value is its word, not its position (As if and Why? showed it wrong) |
| `custom/tests/world/world_checkpoints_test.rb`, `custom/tests/map/*` | Game and Studio tests; `…-checkpoints` export |

## S. Habitat H4.2: Memory page, meters, situations (2026-12-27)
Spec, how it was built, playtest: `docs/claude/milestones/H4_MEMORY_AND_CONSOLIDATION.md` (sections 2, 3, 5 and 17).
Fork: `4_Systems_813_World_Meters.rb` (new), 805 (`Entry` with meter and situation, band and situation conditions, `inputs_of`, save version 4),
808 (day change, map frame), 809 (`specificity`), 812, `tools/Studio2PSDK.rb` (memory questions in Memory, `:memory_settings`), `script_index.txt`.
| File | Purpose |
|---|---|
| `src/models/entities/worldState.ts`, `worldLogic.ts` | `label`, `meter`, type `situation`; `band_*` operators, condition `situation`, signal `meter.band`; `nextText`, `daysAway` |
| `src/utils/memory/situations.ts`, `reachable.ts`, `memoryProblems.ts`, `memoryThings.ts` | Looking inside situations, circles, equal Whens; can it ever be true; problems; "saw Debt reach Hunted" |
| `src/hooks/useMemoryEdits.ts`, `useProjectUsage.ts` | Make, change, move, delete entries; one index of who uses what, going to it and arriving |
| `src/views/pages/world/Memory.page.tsx`, `src/views/components/memory/*` | World › Memory: list, detail, meter editor, used by |
| `src/views/components/worldLogic/StatePicker.tsx`, `SituationFields.tsx`, `ConditionEditor.tsx`, `EffectEditor.tsx`, `fields.tsx` | Making things in the picker, situations, "Save as a situation", bands, whose value by name |
| `src/utils/quests/questUsage.ts`, `QuestReports.tsx`, `useQuestDesign.ts` | The index covers Memory; older goals renamed everywhere |
| `src/utils/lines/situation.ts`, `chooseLine.ts`, `lineProblems.ts`, `useSituation.ts`, `useTalk.ts`, `useMapView.ts`, `WhyPanel.tsx` | Bands and situations in Why? and As if |
| `src/views/components/world/WorldNavigation.tsx`, `World.Router.page.tsx`, `Database.page.tsx`, `NavigationDatabase.tsx` | The World menu; redirects |
| `Characters.page.tsx`, `LinesTab.tsx`, `Quest.page.tsx`, `MapView.page.tsx` | Open the line, stage or person asked for |
| `CommandLibraryBlock.tsx` | Blocks that do nothing are never offered |
| Removed | `src/views/pages/database/WorldState.page.tsx` (with the Condition builder) |

## T. Habitat H4.3: facts and the journal's pages (2026-12-27)
Spec, how it was built, playtest: `docs/claude/milestones/H4_MEMORY_AND_CONSOLIDATION.md` (sections 4, 7 and 18).
Fork: `4_Systems_814_World_Facts.rb` (new: `World::Facts`, `World::Journal`, `UI::Journal`, `GamePlay::JournalPages`; aliases on `GamePlay::QuestUI#button_texts`,
`#switch_quest_mode`, `#action_y`), 805 (`Entry` with fact, condition and effect `fact`, save version 5, meters the player sees stay in the save), 806 (`fact.changed` refreshes
people), 812 (facts of checkpoints and F9), 813 (messages about facts, names of the pages in `:memory_settings`), `script_index.txt`. No PSDK core file changed.
| File | Purpose |
|---|---|
| `src/models/entities/worldState.ts`, `worldLogic.ts` | Type `fact`, `journal`; condition and effect `fact`, signals `fact.*`, `NO_ENTRY` |
| `src/views/components/worldLogic/FactFields.tsx`, `StatePicker.tsx`, `ConditionEditor.tsx`, `EffectEditor.tsx`, `MemoryFields.tsx` | Facts in When and Then, made on the spot |
| `src/views/components/memory/FactEditor.tsx`, `MemoryDetail.tsx`, `Memory.page.tsx`, `useMemoryEdits.ts` | World › Memory › Facts; names of the journal's pages |
| `src/views/components/dialogue/ConversationOutline.tsx`, `conversationScript.ts` | "Option: tell a fact"; `hear`, `confirm`, `refute`, `tell` in the script |
| `src/utils/lines/situation.ts`, `checkpointFacts.ts`, `useSituation.ts`, `useMapView.ts`, `Checkpoints.page.tsx` | Why?, As if and checkpoints |
| `src/utils/memory/memoryProblems.ts`, `questUsage.ts`, `memoryThings.ts`, `situations.ts`, `lineProblems.ts`, `worldCommandSummary.ts` | Problems, used by, words |

## U. Habitat H4.4: scenes, line cards, clearing out (2026-12-27)
Spec, how it was built, playtest: `docs/claude/milestones/H4_MEMORY_AND_CONSOLIDATION.md` (sections 8, 8b, 9 and 19). Fork: see the table above. No PSDK core file changed.
| File | Purpose |
|---|---|
| `src/models/entities/conversation.ts`, `line.ts`, `worldLogic.ts`, `worldState.ts` | New blocks, what each is for skipping (`BLOCK_ROLES`); `priority`, `wordings`; effects `badge`, `pokedex`; a situation's `scene`; name of the menu button |
| `src/views/pages/world/Scenes.page.tsx` (was `Conversations.page.tsx`) | World › Scenes: folders, used by |
| `src/views/components/dialogue/SceneBlocks.tsx`, `ScenePick.tsx`, `ConversationOutline.tsx`, `src/utils/dialogue/sceneScript.ts` | The blocks in the outline and in the script view; picking or making a scene |
| `src/views/components/world/mapView/PlaceDialog.tsx` | A place picked on the map (doors and "Go to") |
| `src/views/components/lines/LineCard.tsx`, `src/utils/lines/*`, `WhyPanel.tsx` | Several wordings, three priorities, the same choice as the game |
| `src/views/components/database/quest/QuestOverview.tsx` (was `QuestGraph.page.tsx`) | "All quests" on World › Quests |
| `src/views/components/memory/MemoryDetail.tsx`, `useProjectUsage.ts`, `questUsage.ts`, `UsedBy.tsx` | A situation plays a scene; who plays which scene |
| `src/backendTasks/retireStoryEvents.ts`, `readProjectData.ts` | A project's Story events files go to `backup_story_events/` |
| Removed | `StoryEvents.page.tsx`, `backendTasks/storyEvents.ts`, `storyEventsScript.ts`, `utils/quests/importStoryOutcomes.ts`, `scripts/syncStoryScript.cjs`, `custom/psdk-scripts/`, `custom/tests/runtime/`, the page's render test, `src/main/index.ts.before-window-test.bak` |
| Tests | `custom/tests/world/world_scenes_test.rb`, `scenes_studio.rb`, `custom/tests/render/story_retire.mjs`; `world_compat_test.rb` has its own small project script now |

## V. Habitat H4.5a: one page to write scenes on (2026-12-27)
Spec, how it was built, playtest: `docs/claude/milestones/H4_5_SCENE_PAGE.md` (section 8). Studio only: no fork change, no change to files or existing scenes.
| File | Purpose |
|---|---|
| `src/hooks/useSceneEditing.ts`, `useSceneSource.ts` | Everything the page does to a scene; where it is kept (a file or a line), its problems and undo |
| `src/utils/dialogue/sceneRows.ts`, `stepLabels.ts`, `sceneText.ts`, `blockTree.ts` | Blocks as rows, moving through paths, headings; icons, chips and the "/" menu; steps as text; edits that leave untouched blocks as they are |
| `src/views/components/dialogue/ScenePage.tsx`, `StepList`, `SceneLine`, `StepChip`, `ScenePaths`, `StepMenu`, `SpeakerMenu`, `StepSettings`, `useWords`, `sceneContext`, `ScenePageStyle` | The page and its parts |
| `src/views/components/dialogue/MarkerTextArea.tsx` | Moved out of the outline; its buttons are used by the page too |
| `src/utils/dialogue/conversationScript.ts`, `conversationProblems.ts` | What cannot be read when pasting stays as words and is a problem; words of problems follow the page ("answer", "heading") |
| `Scenes.page.tsx`, `LineCard.tsx` | Write · Used by · Problems; the same page in a line card |
| `useGraphHistory.ts`, `useMapHistory.ts`, `graphKeys.ts` | The undo also for scenes; ids are not handed out twice; one undo per page |
| `useDialogueData.ts` | `changeConversation`, `createCharacter` |
| `questUsage.ts`, `useProjectUsage.ts` | "Used by" knows the step of a scene |
| Removed | `ConversationOutline.tsx`, the Script tab |
| Tests | `custom/tests/scenes/run.mjs`, `custom/tests/map/studio.mjs` (the browser part, shared), `custom/tests/render/scene_rows.tsx`, `tracked_stub.tsx`, `scenes_studio.rb` |

## W. Habitat H4.5b: "Play this scene" (2026-12-28)
Spec, how it was built, playtest: `docs/claude/milestones/H4_5_SCENE_PAGE.md` (sections 3 and 9). Fork: files 812 and 816. No change to files of the project.
| File | Purpose |
|---|---|
| `src/models/entities/checkpoint.ts` | `SceneStart`, `SceneBefore`: what a start says about the scene |
| `src/utils/dialogue/scenePlay.ts` | Who plays a scene, what the steps before one left, battle, party, is someone there |
| `src/hooks/useScenePlay.ts` | Where (remembered on this PC), when, warnings, start; `PlayedOnMap`: the map view's As if and picked person |
| `src/views/components/dialogue/PlayScene.tsx`, `StepSettings.tsx` | ▶ Play with where and when; ▶ Play from here |
| `Scenes.page.tsx`, `LineCard.tsx`, `ScenePage.tsx`, `sceneContext.ts`, `MapView.page.tsx` | Where it is shown |
| Tests | `custom/tests/world/scene_play_checks.rb`, `custom/tests/render/scene_play.tsx`, `custom/tests/scenes/run.mjs` |

## X. Habitat H5.1: people walk, the camera moves (2026-12-28)
Spec, how it was built, playtest: `docs/claude/milestones/H5_CUTSCENES.md` (sections 2 to 5, 10 and 18). Fork: see the table above. No PSDK core file changed. Existing scenes load and are saved unchanged.
| File | Purpose |
|---|---|
| `src/models/entities/conversation.ts`, `line.ts` | Blocks `walk`, `turn`, `person`, `hop`, `camera`; extras (`cast`); role `place`; `peopleIn` |
| `src/utils/map/paths.ts` | The ground as the game asks about it, and the same search as `World::Paths` |
| `src/utils/dialogue/sceneMoments.ts` | Where people are at each step, as far as it is certain; how long a walk is; what cannot work |
| `src/views/components/dialogue/StageBlocks.tsx`, `WhoField.tsx` | The forms; who a step is about; somebody only this scene has |
| `src/views/components/dialogue/SceneBlocks.tsx` | `PlaceWindow`: a place picked on the maps, for "Go to" and the new steps; bubbles over extras |
| `stepLabels.ts`, `StepMenu.tsx`, `sceneScript.ts`, `blockTree.ts`, `conversationProblems.ts`, `StepSettings.tsx`, `ScenePage.tsx`, `ScenePageStyle.ts`, `sceneContext.ts` | Chips, the "/" menu ("vex gate"), steps as text, problems, the page |
| `scenePlay.ts`, `checkpoint.ts` | "Play from here": the steps that moved somebody (`before.stage`) |
| `lineEdits.ts`, `useSceneSource.ts` | Extras of a scene inside a line |
| Tests | `custom/tests/world/world_stage_test.rb`, `paths_checks.rb`, `stage_studio.rb`; `custom/tests/render/scene_ways.tsx`, `scene_stage.tsx`; `custom/tests/scenes/stage.mjs`; `event_harness.rb` loads every file of the World system |

## Y. Habitat H5.2: somebody comes along, poses (2026-12-28)
Spec and how it was built: `milestones/H5_CUTSCENES.md`, sections 4b and 19.
- `src/models/entities/worldLogic.ts`: condition `with_player`, effect `companion`; editors in `ConditionEditor.tsx`, `EffectEditor.tsx`, `CharacterSelect` in `FactFields.tsx`; words in `worldCommandSummary.ts`; fact `with:<character>` in `situation.ts` and `checkpointFacts.ts`.
- `src/utils/memory/companions.ts` (new): who comes along anywhere in the project (each part read once). Used by `mapThings.ts` (`withPlayer`, `activePlace`), `sceneMoments.ts`, `scenePlay.ts`.
- `src/models/entities/conversation.ts`: block `pose`, `EVERYONE`; `PoseForm` in `StageBlocks.tsx`; `Sprite` can show any part of a row; menu, chips and text form (`[pose doran kneeling 2, row left]`).
- `sceneMoments.ts`: the camera on another map is a problem; somebody who leaves the picture while they come along is a hint.
- Tests: `world_companions_test.rb`, `stage_driver.rb` (new, shared with `world_stage_test.rb`), `scene_along.tsx`, `scenes/along.mjs`. The browser tests need `CHROMIUM=/path/to/chrome` here.

## Z. Habitat H5.3a: scenes that start in an area (2026-12-28)
Spec and how it was built: `milestones/H5_CUTSCENES.md`, section 20.
- `src/utils/memory/sceneStarts.ts`, `src/views/components/dialogue/SceneStarts.tsx` (new): starts of a scene, on the card of a spot or area (`ThingCard.tsx`) and on the scene page ("What starts it", `Scenes.page.tsx`). `useMemoryEdits.ts`: `create` takes a scene and a folder.
- `worldLogic.ts`: condition `inside`; editor in `ConditionEditor.tsx`; words, facts (`inside:<place>`) and problems beside the other conditions; `mapProblems.ts` counts it as a use of the area.
- `scenePlay.ts`, `useScenePlay.ts`: ▶ in the area. `sceneMoments.ts`, `StageBlocks.tsx`: the map of the start.
- `ScenePage.tsx`: letters typed while no line has the keyboard begin a new line (they were lost).
- Tests: `world_starts_test.rb`, `scene_starts.tsx`, `scenes/starts.mjs`.

## AA. Habitat H5.3b: the stage (2026-12-28)
Spec and how it was built: `milestones/H5_CUTSCENES.md`, sections 7 and 21.
| File | Purpose |
|---|---|
| `src/utils/dialogue/stageMoments.ts`, `walks.ts` | Who stands where after each step, from one start: the rules of `World::Stage` a second time |
| `src/utils/dialogue/stageStart.ts`, `stageTimeline.ts`, `stageEdits.ts` | Who is there at a moment of the story; when each step is seen; what the mouse writes |
| `src/views/components/world/stage/` | `SceneStage` (steps, menus, keys, the page at the side), `StageCanvas` (the drawing), `StageStyle` |
| `src/hooks/useStage.ts`, `MapView.page.tsx`, `World.Router.page.tsx`, `useMapView.ts` | Opening and closing it; "As if" kept for a scene |
| `Scenes.page.tsx`, `LineCard.tsx`, `ScenePage.tsx`, `useSceneEditing.ts` | ▦ Stage; the page tells which step is chosen |
| `conversation.ts`, `sceneScript.ts`, `sceneMoments.ts`, `StageBlocks.tsx` | `via` of a walk: data, text, times, settings |
| `scenePlay.ts`, `sceneMoments.ts` | "Go to" on the same map leaves everybody where they are |
| Tests | `render/scene_moments.tsx`, `world/moments_checks.rb`, `scenes/arrange.mjs`, `world/arrange_studio.rb` |

## BB. Habitat H5.3c: "Try every start" (2026-12-29)
Spec and how it was built: `milestones/H5_CUTSCENES.md`, sections 7 and 22.
| File | Purpose |
|---|---|
| `src/utils/dialogue/everyStart.ts` | The tiles a scene can begin on; what does not work from each, with every answer; the first step that repairs it |
| `src/hooks/useEveryStart.ts`, `stage/EveryStartPanel.tsx` | Runs it bit by bit, again after each change; the panel |
| `SceneStage.tsx`, `StageCanvas.tsx`, `StageStyle.ts` | The button, the dots |
| `stageMoments.ts`, `stageStart.ts` | `turned`, `fixed`, `standOnSide`; a start from one side |
| `paths.ts` | `reachable`, `Ground.jump`, `Ground.stands` |
| `sceneStarts.ts`, `scenePlay.ts`, `useScenePlay.ts`, `checkpoint.ts` | `tilesOfPlace`, `startsAlone`; `talkersOfScene`; `tryFrom`, `side` and `turn` of a test start |
| Tests | `render/every_start.tsx`, `world/world_every_start_test.rb`, `scenes/every.mjs` |

### BB.1 H5.3c.1: maps side by side (2026-12-29, Studio only)
`milestones/H5_CUTSCENES.md`, section 23. New: `src/utils/map/linkedMaps.ts`; tests `render/linked_maps.tsx`, `world/world_linked_maps_test.rb`. Changed: `paths.ts` (`Ground` with grounds beside it, `index`, `within`), `mapThings.ts` (`neighbours` tells the side), `stageStart.ts` (`peopleAround`, `farFrom`, `strip`), `stageMoments.ts`, `sceneMoments.ts`, `stageEdits.ts`, `SceneStage.tsx`, `StageCanvas.tsx`.

## CC. Habitat H5.3d: "Meanwhile, somewhere else" (2026-12-29)
Spec and how it was built: `milestones/H5_CUTSCENES.md`, sections 5b and 24. Fork: file 820 and the lines marked H5.3d above.
| File | Purpose |
|---|---|
| `conversation.ts`, `blockTree.ts`, `stepLabels.ts`, `sceneScript.ts` | The step `elsewhere` (`do`, `to`, `seconds`, `name`): data, chip, menu, text |
| `StageBlocks.tsx` (`ElsewhereForm`), `StepSettings.tsx` | Its settings; the window for a place begins with the map that is shown at that step |
| `stageMoments.ts`, `stageTimeline.ts`, `SceneStage.tsx` | The stage: maps that are shown, as the scene left them; the note in the bar |
| `sceneMoments.ts`, `conversationProblems.ts` | What is told on the page |
| `scenePlay.ts` | "Play from here" |
| Tests | `render/elsewhere.tsx`, `scenes/elsewhere.mjs`, `world/world_elsewhere_test.rb`, `world/elsewhere_studio.rb`, `world/scene_play_checks.rb` |

## DD. Habitat H5.4: at the same time, skipping, black bars (2026-12-29)
Spec and how it was built: `milestones/H5_CUTSCENES.md`, sections 6, 8 and 25. Fork: files 821, 822 and the line marked H5.4 above.
| File | Purpose |
|---|---|
| `conversation.ts`, `line.ts`, `lineEdits.ts`, `useSceneSource.ts` | Block `together`, `start` of its parts, `bars` / `bars_away` of the screen, `skip: false` of a scene (absent: it can be skipped) |
| `together.ts` (new) | When each part begins and is over; the order in which they change something (also in the game) |
| `TogetherLine.tsx` (new) | The timeline, "begins …", its settings |
| `blockTree.ts` | `joinSteps`, `splitTogether`; a part that goes lets go of those that hang on it |
| `ScenePage.tsx`, `StepList.tsx`, `StepChip.tsx`, `StepMenu.tsx`, `StepSettings.tsx`, `useSceneEditing.ts` | Dropping on a step, the row of the timeline, the button for several, "the player can skip it" |
| `stageMoments.ts`, `stageTimeline.ts`, `SceneStage.tsx`, `StageCanvas.tsx` | The stage: a moment for each part, playing them together, the bars |
| `sceneMoments.ts`, `conversationProblems.ts`, `conversationScript.ts`, `scenePlay.ts`, `checkpoint.ts` | Notes, problems, text, "Play from here" |
| Tests | `render/together.tsx`, `render/yard.tsx`, `scenes/together.mjs`, `world/world_together_test.rb`, `world/together_studio.rb` |

## EE. Habitat H3.1: what people do where they are, walking to the next place (2026-12-30)
Spec and how it was built: `milestones/H3_SCHEDULES.md`, sections 2, 3 and 13. Fork: file 823 and the line marked H3.1 above.
| File | Purpose |
|---|---|
| `src/models/entities/activity.ts` (new), `characterPlace.ts`, `eventPlacements.ts` | Stroll, round, pose; `activity` and `comes` of a place, `activity` of a placement (absent: as before) |
| `src/utils/map/activities.ts` (new), `mapEdits.ts`, `mapProblems.ts`, `mapThings.ts` | Ways of a round, room for a stroll, problems; edits of stops, copies; who uses a spot or area; the pose people are seen in |
| `mapView/WhatTheyDo.tsx`, `PoseParts.tsx` (new), `cardParts.tsx`, `ThingCard.tsx` | The card; the 4 x 4 parts of a pose, shared with scenes (`StageBlocks.tsx`); "Comes here" |
| `mapView/MapCanvas.tsx`, `MapNodes.tsx`, `MapSidePanel.tsx`, `MapView.page.tsx` | Stops and ways on the map, clicking stops one after the other |
| `stageStart.ts` | The stage shows people in the pose of their place |
| Tests | `map/routines.mjs`, `world/world_routines_test.rb`, `world/routines_studio.rb` |

## FF. Habitat H3.2a: the clock and resting (2026-12-30)
Spec and how it was built: `milestones/H3_SCHEDULES.md`, sections 4 and 14. Fork: file 824 and the line marked H3.2a above.
| File | Purpose |
|---|---|
| `src/models/entities/clock.ts` (new), `worldState.ts` | The clock and its usual values, hours of the parts of the day; `clock` of `worldStateIds.json` |
| `src/backendTasks/giveClock.ts` (new), `readProjectData.ts` | A project without a clock is given one when it is opened |
| `src/hooks/useClock.ts`, `src/views/components/world/clock/ClockWindow.tsx` (new), `MapView.page.tsx` | The clock window and its button |
| `job.ts`, `mapJobs.ts`, `jobProblems.ts`, `mapProblems.ts`, `mapThings.ts` | The job and thing `rest`, its two presets, problems |
| `mapView/RestForm.tsx` (new), `JobCards.tsx`, `ThingCard.tsx`, `WhatGoesHere.tsx`, `MapNodes.tsx`, `MapSidePanel.tsx` | Its form, card and entry in the menu of a tile |
| `worldLogic.ts`, `EffectEditor.tsx`, `worldCommandSummary.ts`, `stepLabels.ts`, `scenePlay.ts` | The changes `time` and `clock`, in every Then and as steps of a scene |
| `questUsage.ts`, `checkpointFacts.ts`, `useMapView.ts` | Beds play scenes; "As if" by the clock's hours; the card of something just placed opens |
| Tests | `map/clock.mjs`, `render/clock.mjs`, `world/world_clock_test.rb`, `world/clock_studio.rb` |

## GG. Habitat H3.2b: the day strip, the time above the map, everybody's day (2026-12-30)
Spec and how it was built: `milestones/H3_SCHEDULES.md`, sections 4 and 15. Studio only: the game already asks the same questions.
| File | Purpose |
|---|---|
| `src/utils/map/dayStrip.ts` (new) | Where somebody is at every hour, edges and what dragging them changes, a place for some hours, two on one tile |
| `src/utils/map/dayProblems.ts` (new), `mapProblems.ts`, `mapThings.ts` | Problems: a place nobody is ever at, hours in which somebody is nowhere, two people on one tile at the same hours |
| `src/views/components/world/day/` (new): `DayStrip.tsx`, `TheirDay.tsx`, `TimeBar.tsx` | The strip; the strip with what can be done to it (card, character's page); the time above the map with everybody's day |
| `situation.ts`, `checkpointFacts.ts`, `reachable.ts`, `clock.ts`, `worldLogicData.ts`, `WhyPanel.tsx`, `Checkpoints.page.tsx` | Hour and time of day are one fact (`time`); checkpoints that say `period` are still read |
| `useMapView.ts`, `MapView.page.tsx`, `ThingCard.tsx`, `WhatGoesHere.tsx`, `MapCanvas.tsx`, `AsIf.tsx`, `useProjectUsage.ts` | One hour for all maps, picking one tile, "Also here, from … to …", opening a place on another map |
| `Characters.page.tsx` | The tab Day |
| Tests | `render/day_strip.tsx`, `map/day.mjs`, `world/day_studio.rb`; `map/run.mjs` has a higher window, `lines_studio.rb` works out the time of day |

## HH. Habitat H3.3: through doors and over borders, "… is at …" (2026-12-31)
Spec and how it was built: `milestones/H3_SCHEDULES.md`, sections 5 and 16. Fork: file 825 and the line marked H3.3 above.
| File | Purpose |
|---|---|
| `src/utils/map/ways.ts` (new), `paths.ts` | The way between two places over doors and borders, as the game finds it; its words on the card |
| `characterPlace.ts`, `activities.ts`, `mapProblems.ts` | `by` of a place; notes: no way, a spot that is gone, places that ask about each other |
| `mapView/ThingCard.tsx` (`GoesBy`), `day/TheirDay.tsx`, `Characters.page.tsx` | "Goes and comes by", the way in words; "Remove this place" in the day strip |
| `worldLogic.ts`, `ConditionEditor.tsx`, `worldCommandSummary.ts`, `situations.ts`, `situation.ts`, `checkpointFacts.ts`, `lineProblems.ts`, `worldLogicData.ts` | The question `whereabouts`; `leavesWhen` moved to `job.ts` |
| Tests | `render/ways.tsx`, `map/ways.mjs`, `world/world_ways_test.rb`, `world/ways_studio.rb`; the test maps can be read from "files" (`engine_harness.rb`) |

## II. Habitat H3.4: crowds (2026-12-31)
Spec and how it was built: `milestones/H3_SCHEDULES.md`, sections 6 and 17. Fork: file 826 and the line marked H3.4 above.
| File | Purpose |
|---|---|
| `crowd.ts` (new), `eventPlacements.ts` | `crowd` of an area (optional: files without one are saved as before); the name of one of a crowd, "map012.a1#@sailor" |
| `src/utils/map/crowds.ts` (new), `ways.ts` | How many and when, tiles for them, the example that is drawn, problems, too many for a small PC. **The rules for tiles and mix exist twice** (826) |
| `mapView/CrowdPart.tsx` (new), `ThingCard.tsx`, `WhatGoesHere.tsx`, `MapCanvas.tsx`, `MapNodes.tsx`, `MapSidePanel.tsx`, `useMapView.ts` | The card, "What goes here?" › Crowd, the people on the map, the count at the area and in the list |
| `mapThings.ts`, `mapProblems.ts`, `mapEdits.ts` | "As if" asks what a crowd depends on; problems; a copied area keeps its crowd |
| `questUsage.ts`, `useProjectUsage.ts`, `UsedBy.tsx`, `Characters.page.tsx` | "Used by" knows crowds (`zone` of a use) |
| `scenePlay.ts`, `stageStart.ts` | "Play this scene" and the stage with one of a crowd |
| Tests | `render/crowds.tsx`, `map/crowds.mjs`, `world/world_crowds_test.rb`, `world/crowds_studio.rb`; `render/ways.tsx` writes `worlds.json` (it had overwritten `ways.json` of `scene_ways.tsx`) |

### P1.1: Pokémon memory, Studio (2026-12-31)
How it was built and what differs from the spec: `milestones/P1_POKEMON_MEMORY.md`, section 14.
| File | Purpose |
|---|---|
| `src/utils/memory/pokemonMoments.ts` (new) | What the game notes, its sentences (**exist twice**, fork 827), length of a line |
| `components/memory/MomentEditor.tsx` (new), `Memory.page.tsx`, `MemoryDetail.tsx`, `UsedBy.tsx` | World › Memory › Pokémon: moments of the author's, and "What the game notes by itself" |
| `components/worldLogic/MomentFields.tsx` (new), `EffectEditor.tsx`, `StatePicker.tsx`, `worldLogicData.ts` | The Then "it will remember this"; nickname and past of a given Pokémon |
| `worldState.ts`, `worldLogic.ts`, `worldStateUtils.ts`, `useMemoryEdits.ts` | Entry type `moment`, `moments` in `worldStateIds.json`, effects |
| `job.ts`, `JobCards.tsx`, `conversation.ts`, `SceneBlocks.tsx`, `sceneScript.ts` | Whether, and with whom, a battle is remembered ("remembered as vex" in a scene as text) |
| `questUsage.ts`, `memoryProblems.ts`, `worldCommandSummary.ts` | Used by, problems, in words |
| `src/utils/map/crowds.ts` | Warning about crowds in one picture from 50 people on (was 30; owner's F8 results) |
| Tests | `world/whole_game.rb`, `world/world_lives_test.rb`, `render/moments.tsx` (new) |

### P1.2: asking about a Pokémon, Studio (2026-12-31)
How it was built and what differs from the spec: `milestones/P1_POKEMON_MEMORY.md`, section 15.
| File | Purpose |
|---|---|
| `src/models/entities/pokemonAsk.ts` (new), `worldLogic.ts`, `worldState.ts`, `checkpoint.ts` | The rows of a question; `who` and `asks` of the condition `pokemon` (older ones load unchanged); scope `pokemon`; `chosen` for "it will remember this"; `story` of a checkpoint's Pokémon |
| `src/utils/memory/pokemonQuestions.ts` (new) | In words, as a fact of "As if" (`asked:…`), what is missing or excludes itself, who finds and who needs the chosen one |
| `src/utils/checkpoints/partyAnswers.ts` (new), `checkpointFacts.ts`, `checkpointProblems.ts` | Answers for the party of a checkpoint (**exists twice**, fork 829); `situationFor` takes `data` now |
| `components/worldLogic/PokemonQuestion.tsx`, `ValueQuestion.tsx` (new), `ConditionEditor.tsx`, `StatePicker.tsx`, `fields.tsx`, `MomentFields.tsx` | "A Pokémon…" in every When; comparison and band of a value taken out of the editor, used by both |
| `MemoryDetail.tsx`, `MeterEditor.tsx`, `Memory.page.tsx` | "Kept for each Pokémon", under World › Memory › Pokémon; no change per day there |
| `PartyEditor.tsx`, `Checkpoints.page.tsx`, `MarkerTextArea.tsx` | "Its story"; buttons for {chosen} |
| `worldLogicData.ts`, `situation.ts`, `situations.ts`, `questUsage.ts`, `memoryProblems.ts`, `lineProblems.ts`, `conversationProblems.ts`, `questProblems.ts`, `worldCommandSummary.ts` | Names of Pokémon, moves, types and places; used by; problems |
| Tests | `world/world_asking_test.rb`, `render/asking.tsx`, `map/asking.mjs` (new) |

### P1.3: choosing, changing, naming a Pokémon, Studio (2026-12-31)
How it was built and what differs from the spec: `milestones/P1_POKEMON_MEMORY.md`, section 16.
| File | Purpose |
|---|---|
| `pokemonAsk.ts`, `worldLogic.ts`, `worldState.ts`, `conversation.ts`, `checkpoint.ts` | `named:<uid>` as a "who", row `where`; effect `change_pokemon`; entry type `named`; block `choose_pokemon`, `sendsChosenAway` (**exists twice**, fork 830), `announces`; `named` of a checkpoint's Pokémon |
| `components/worldLogic/WhichPokemon.tsx`, `PokemonChange.tsx`, `components/memory/NamedEditor.tsx` (new) | Who is meant, with names made on the spot; the Then; the page of a name |
| `PokemonQuestion.tsx`, `MomentFields.tsx`, `EffectEditor.tsx`, `fields.tsx`, `StatePicker.tsx`, `MemoryDetail.tsx`, `Memory.page.tsx`, `PartyEditor.tsx`, `UsedBy.tsx`, `MarkerTextArea.tsx` | A named one in every When and Then, in "Give Pokémon" and in a checkpoint; {named:…} |
| `SceneBlocks.tsx` (`ChoosePokemonForm`), `StepSettings.tsx`, `StepMenu.tsx`, `ScenePaths.tsx`, `useSceneEditing.ts` (`writeRefusal`), `stepLabels.ts`, `blockTree.ts`, `sceneRows.ts`, `lineEdits.ts` | The step, its three ways, group "Pokémon" of the "/" menu |
| `conversationScript.ts`, `sceneScript.ts` | `[choose pokemon {…}]` with "has chosen", "changed their mind", "nobody fits" |
| `scenePlay.ts`, `useScenePlay.ts`, `stageMoments.ts`, `stageTimeline.ts`, `SceneStage.tsx` | "Play from here" behind the step, a note when there is no party, the stage |
| `pokemonQuestions.ts`, `partyAnswers.ts`, `situation.ts`, `questUsage.ts`, `memoryProblems.ts`, `lineProblems.ts`, `conversationProblems.ts`, `worldCommandSummary.ts`, `worldLogicData.ts`, `useMemoryEdits.ts`, `worldStateUtils.ts` | In words, answers for a checkpoint, used by, problems, `data.named` |
| `ScenePageStyle.ts` | Long steps and long lists no longer push the side out of the window |
| Tests | `world/world_named_test.rb`, `render/named.tsx`, `scenes/choose.mjs` (new); `world_crowds_test.rb` repaired; `whole_game.rb`: pictures have a size |

### P2: your own Pokémon in a scene, campfires, deleting scenes, Studio (2027-01-01)
How it was built and what differs from the spec: `milestones/P2_FIRST_CAMP.md`, section 12.
| File | Purpose |
|---|---|
| `src/models/entities/ownPokemon.ts` (new), `conversation.ts` | `pokemon:…` as a "who"; speaker `pokemon`; `who` of a cry; block `gather` |
| `src/utils/dialogue/gather.ts` (new) | Which tiles the party takes (**exists twice**, fork 831) |
| `src/utils/dialogue/eveningScene.ts` (new), `ScenePick.tsx` (`useCreateEvening`), `job.ts` (`REST_PRESETS.campfire`), `RestForm.tsx`, `ThingCard.tsx` | "As a campfire", "＋ An evening at the fire", "moves on the spot" |
| `WhoField.tsx`, `StageBlocks.tsx` (`GatherForm`), `SceneBlocks.tsx`, `StepSettings.tsx`, `SpeakerMenu.tsx`, `SceneLine.tsx`, `ScenePage.tsx`, `useSceneEditing.ts`, `stepLabels.ts`, `blockTree.ts` | The lists of who, the step, cry, bubble, who speaks (also typed: "Growlithe: Woof!"); "this person" reads "the place to rest" when only such places play the scene |
| `stageMoments.ts`, `stageStart.ts`, `stageTimeline.ts`, `together.ts`, `soundLengths.ts`, `SceneStage.tsx`, `partyAnswers.ts` | The stage with the party of the checkpoint, or six numbers |
| `scenePlay.ts`, `useScenePlay.ts`, `sceneScript.ts`, `conversationScript.ts` | "Play from here"; `[gather around 12 7 8]`, `[cry pokemon:chosen]`, `{chosen}: Woof.` |
| `sceneMoments.ts`, `conversationProblems.ts`, `pokemonQuestions.ts`, `lineProblems.ts`, `questUsage.ts`, `UsedBy.tsx` | Problems; a name that is shown in a scene; no false warning about {chosen} after a rest |
| `Scenes.page.tsx`, `useDialogueData.ts` (`removeScenes`), `sceneStarts.ts`, `SceneStarts.tsx` | Right-click, Ctrl, Shift, Delete key, "N unused", a folder's scenes; one question that says who still plays them |
| `askConfirm.tsx` | The question was a strip as wide as the window: a box now |
| Tests | `render/own.tsx`, `scenes/own.mjs`, `world/world_own_test.rb`, `world_own_real_test.rb`, `own_studio.rb`, `gather_studio.rb`, `camp_checks.rb` (new); `render/scene_ways.tsx`, `world/world_stage_test.rb`, `world_clock_test.rb`, `event_harness.rb` |

## Known limitations
- P2 waits for the owner's playtest. Scenes with own Pokémon need the fork with file 831: without it the steps are unknown to the game.
- P1.3 playtest passed 2027-01-01 (with fix 1: names in the list of types; types picked before it have to be picked again). A save made with it can still be loaded by a fork without file 830, but names and who is away are ignored there.
- P1.2 playtest passed 2026-12-31. "Play this scene" from a step in the middle does not know whom an "if" before it had found.
- P1.1 playtest passed 2026-12-31. A save made with it cannot be loaded by a fork without file 827 (the records are objects of that file).
- Online trades (PSDK's GTS) take the record along with its days; they are the other game's days.
- H3.3 and H3.4 playtests passed 2026-12-31.
- H3.2b playtest passed 2026-12-31.
- Studio does not know doors made in RPG Maker: its note "No door and no border leads here" can be wrong for them (the game finds them).
- Nothing here has been run inside PSDK by Claude; the owner playtests and reports console output.
- Milestone 1 playtest passed 2026-12-25; benchmarks ran on a faster CPU than the target.
- Fixed after the first playtest (2026-12-25): the fork hooked `Game_Map#setup` and `check_up_signal` with `prepend` while
  `00200_story_events.rb` aliases them; Ruby then loops between the two (SystemStackError at the first map).
- Signal listeners are not cleared between games yet (placed events release theirs on every map setup).
- Milestone 2 playtest passed 2026-12-25; see the M2 spec section 10 for what is
  deliberately left for later (portraits, before-transition; neighbours and visual placement came with H2.1).
- Milestone 3 playtest passed 2026-12-25 except the bark bubble position (PSDK draws characters at screen position x tile
  zoom, anchored bottom centre; the bubble used the unscaled position). Fixed: the bubble follows the character's sprite.
  Deferred items: M3 spec section 10.
- Milestone 4 playtest passed 2026-12-26. Deferred items: M4 spec section 13.
- H5.4 playtest passed 2026-12-30 (with fixes 1 and 2), H5.4.1 the same day. H5.3d playtest passed 2026-12-29. H5.3c and H5.3c.1 playtest passed 2026-12-29. H5.3b playtest passed 2026-12-29. H5.1, H5.2 and H5.3a playtests passed 2026-12-28.
- "Play from here" behind a "Go to" on the same map: known only when the map of the start is certain (a tile, an area, somebody with places on one map).
- H4.5b playtest passed 2026-12-28.
- H4.5a playtest passed 2026-12-28.
- H4.4 playtest passed 2026-12-27.
- H4.3 playtest passed 2026-12-27.
- H4.2 playtest passed 2026-12-27.
- H4.1 playtest passed 2026-12-27.
- H2.2 playtest passed 2026-12-27.
- H2.1 playtest passed 2026-12-26.
- H0 playtest passed 2026-12-26. Undo starts empty each time a graph page is opened and does not cover placements on maps.
- Item/money/party steps use `$bag`, `$pokemon_party`, `$actors` as read from PSDK source.

### H5.4 fix 1 (2026-12-29)
- Fork 821: a part says itself that it is through (`@through`). `Fiber#alive?` is only built in from Ruby 3.1 on; the game runs 3.0 and stopped with NoMethodError at the first "at the same time".
- Tests: `psdk_loader.rb` takes `Fiber#alive?` away on every Ruby and says which Ruby is used; two test files read by Ruby 3.0 again. All 1053 world checks pass with Ruby 3.0.7 and 3.3.6.

### H5.4 fix 2 (2026-12-30)
- Fork 822: the ring and "Hold to skip" stayed for ever when the key was pressed just before the scene ended (nobody counted them down any more). They now go with the scene (`Skip.leave`), when a question comes, and before a battle or any other screen (`Skip.put_away`, new alias on `Scene_Map#visible=`: the map stays visible behind other screens, so what lies above it has to be put away).
- Tests: five cases in `world_together_test.rb`; the harness's `Scene_Map` has `visible=`.

### H5.4.1: "At the same time" repaired (2026-12-30)
Why and how: `milestones/H5_CUTSCENES.md`, section 26.
- Fork 821: `World::Together.leads`, `Order` (was the body of `each_in_order`), `Running#arrived?`; block kind `effects` as a part; `World::SoundLength` (new module: length of ogg, wav, mp3 from the file, found by PSDK's own `Audio.driver#try_load`).
- Fork 818: `Follow` goes along with one walk (`leader_arrived`), `distance`, `left`; `Hop::FRAMES` (14 for everybody); two repairs of skipping while somebody walks behind another (`Follow#go_to`, `Actor#put`). `world_stage_prepare_companions` takes the effects, not the block.

| File | Purpose |
|---|---|
| `soundLength.ts`, `readSoundLengths.ts` (new; `preload.ts`, `main/index.ts`), `soundLengths.ts`, `useSoundLengths.ts` (new) | How long sound files are: read in the main process, known to whoever works out times |
| `together.ts`, `conversation.ts` | `leadsOf`, `spanOf`; sounds, changes, hops; `announces`; `effects` in `TOGETHER_KINDS` |
| `blockTree.ts`, `useSceneEditing.ts`, `ScenePage.tsx`, `sceneScript.ts` | `joinable`, `asParts` (pasting into a timeline), the time of a copied bar (`text/x-scene-part` on the clipboard), no raw data in the text of parts |
| `StepList.tsx`, `StepSettings.tsx`, `StepMenu.tsx`, `TogetherLine.tsx` | Settings of several below the last one, what stays and why, changes in ＋, bars as long as their sound or their leader's walk |
| `stageMoments.ts`, `stageTimeline.ts`, `SceneStage.tsx`, `scenePlay.ts` | The same on the stage; who comes along inside of it for "Play from here" |
| Tests | `render/sound_lengths.mjs` (new), `render/together.tsx`, `scenes/together.mjs`, `world/world_together_test.rb`, `world/together_studio.rb` |

## Next
H5.4 was playtested OK on 2026-12-30: H5 is done. H5.4.1 was playtested OK the same day, and the owner's own test scenes work. H3.1 was playtested OK on 2026-12-30. H3.2a (the clock and resting) was built and playtested the same day; with fix 1 everything works (section 14 of `milestones/H3_SCHEDULES.md`). H3.2b (the day strip) was built the same day and playtested OK on 2026-12-31. H3.3 (through doors and over borders, "… is at …") was built and playtested OK on 2026-12-31 (section 16). H3.4 (crowds) was built and playtested OK the same day (section 17): H3 is done. P1.1 (Pokémon memory: the record and its page) was built and playtested OK the same day (`milestones/P1_POKEMON_MEMORY.md`, section 14). P1.2 (asking about a Pokémon) was built and playtested OK the same day (section 15). P1.3 (choosing, changing, naming) was built the same day and playtested OK on 2027-01-01 with fix 1 (section 16): P1 is done. P2, the first small camp, has its spec (`milestones/P2_FIRST_CAMP.md`, 2027-01-01, answered the same day) and was built the same day; it waits for the owner's playtest (section 12). Order: HANDOFF.md, "Order agreed 2026-12-31".
