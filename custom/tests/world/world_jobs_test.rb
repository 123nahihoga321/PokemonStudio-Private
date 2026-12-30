# Headless tests of jobs (Habitat H2.2): doors, items, gifts, trainers, shops, healers, people who block the path. The player
# really walks: PSDK's own Game_Character, Game_Player and Game_Map on a small tile map (engine_harness.rb).
# Usage: ruby world_jobs_test.rb <PSDK scripts folder> <empty work folder> [bench] [Studio export folder]
HARNESS_DIR = ARGV[0]
REAL_ENGINE = true
require_relative 'event_harness'

Dir.chdir(ARGV[1])
module Yuki
  module Tilemap; end
end
class FakeScreen
  attr_reader :tones
  def tone = @tone ||= Tone.new(-20, -20, 0, 0)
  def start_tone_change(tone, _frames) = (@tones ||= []) << (@tone = tone)
end
class FakeQuests
  def verdia_state?(*) = false
  def active_quests = {}
  def add_item(*) = nil
end
class FakeSystem
  def me_play(audio) = (@played << [:me, audio.name])
  def temporary_bgm_play(audio, **) = (@played << [:bgm, audio.name])
end
class FakeTemp
  attr_accessor :battle_troop_id, :battle_can_lose, :battle_can_escape, :battle_abort, :battle_proc
end
# PSDK's own item, battle, shop and choice helpers (2_PSDK_Event_Interpreter.rb); what they call is recorded
interpreter = PsdkLoader.read(HARNESS_DIR, '2_PSDK_Event_Interpreter.rb')
method_source = lambda do |name|
  start = interpreter.index { |l| l =~ /\A  def #{Regexp.escape(name)}(\W|\z)/ } or raise "#{name} not found"
  interpreter[start..(start...interpreter.size).find { |i| interpreter[i] == "  end\n" }].join
end
eval("class Interpreter\n  MODE_SWOOSH = true\n  SYSTEM_MESSAGE_HEADER = ''\n  EXCLAMATION_PARTICLE_DURATION = 54\n  MESSAGES = {}\n" +
     %w[add_item pick_item give_item add_item_no_space add_item_show_message_got yes_no_choice start_trainer_battle open_shop emotion
        determine_eye_sequence_bgm convert_trainer_id_to_bgm].map(&method_source).join + "end\n", TOPLEVEL_BINDING)
class Interpreter
  def show_message(name, **options) = message("<#{name} #{options.values.grep(/\\c/).first.to_s.gsub(/\\c\[\d+\]/, '')}#{options['[VAR 1402(0001)]']}>")
  def text_get(_, id) = { 27 => 'Yes', 28 => 'No' }.fetch(id, "t#{id}")
  def set_self_switch(*) = nil
end
module PFM
  module Text; TRNAME = ['[TR]']; MOVE = %w[a b c]; end
end
module GamePlay; class Shop; end; end
class Scene_Map
  attr_reader :shops
  def call_scene(_, items, prices, **) = (@shops ||= []) << [items, prices]
end
module Studio; class TechItem; end; end
ItemData = Struct.new(:db_symbol, :name, :socket, :me) { def plural_name = "#{name}s"; def id = 1 }
Resources = Struct.new(:encounter_bgm)
TrainerData = Struct.new(:id, :db_symbol, :resources)
TRAINERS = { coral: 5, vex: 6, joey: 7 }.freeze
class Object
  private

  def data_item(id) = ItemData.new(id, id.to_s.capitalize, 1, RPG::AudioFile.new('item_get'))
  def data_trainer(id)
    symbol = id.is_a?(Integer) ? TRAINERS.key(id) : id
    TrainerData.new(TRAINERS[symbol] || -1, TRAINERS.key?(symbol) ? symbol : :__undef__, Resources.new(symbol == :coral ? 'gym_eye' : ''))
  end
end
module RPG
  class EventCommand; end
end

# ---- Studio data: harbour (12, 30 x 16) and inn (13, 12 x 10) ---------------------------------------------------------------
%w[Data Data/Studio Data/Studio/worldStates Data/Studio/events Data/Studio/eventPlacements Data/Studio/characters
   Data/Studio/characterTypes Data/Studio/shops].each { |d| Dir.mkdir(d) unless Dir.exist?(d) }
put = ->(path, hash) { File.write("Data/Studio/#{path}.json", JSON.generate(hash)) }
flag = ->(uid, value = true) { { kind: 'state', uid: uid, op: 'is', value: value } }
put.('worldStates/verdale', klass: 'StateGroup', id: 1, dbSymbol: 'verdale', path: '', description: '', entries: [
       { uid: 1, key: 'attack_over', type: 'flag', scope: 'global', switchId: 101, default: false },
       { uid: 2, key: 'has_key', type: 'flag', scope: 'global', switchId: 102, default: false },
       { uid: 3, key: 'story_done', type: 'flag', scope: 'global', switchId: 103, default: false }
     ])
put.('characterTypes/sailor', klass: 'CharacterType', id: 1, dbSymbol: 'sailor', csvFileId: 720_000, sprites: %w[sailor], lines: [{ key: 1, kind: 'talk', text: 2 }])
$file_texts[720_000] = { 0 => 'Sailor', 2 => 'Ahoy' }
put.('shops/poke_mart', klass: 'Shop', id: 1, dbSymbol: 'poke_mart', name: 'Poké Mart', items: [
       { item: 'potion' }, { item: 'poke_ball', price: 150 }, { item: 'great_ball', when: flag.(3) }
     ])
beaten = { kind: 'happened', signal: 'battle.won', subject: 'coral' }
put.('characters/coral', klass: 'Character', id: 1, dbSymbol: 'coral', csvFileId: 700_001, sprite: 'npc_coral',
     lines: [{ key: 1, kind: 'talk', text: 2 }, { key: 2, kind: 'talk', text: 3, role: 'news', when: beaten }],
     places: [{ key: 'p1', map: 12, x: 4, y: 13, direction: 2 }],
     behaviours: [{ kind: 'trainer', trainer: 'coral', sight: 0, before: 4, again: 5, rematch: { when: flag.(3) } }])
$file_texts[700_001] = { 0 => 'Coral', 2 => 'Welcome to my gym.', 3 => 'You beat me fair and square.', 4 => "Let's battle!\n\nNo mercy!", 5 => 'Again!' }
# a named guard: blocks at his gate, then leaves for his other place
put.('characters/guard', klass: 'Character', id: 2, dbSymbol: 'guard', csvFileId: 700_002, sprite: 'npc_guard', lines: [{ key: 1, kind: 'talk', text: 2 }],
     places: [{ key: 'gate', map: 12, x: 27, y: 2, direction: 2 }, { key: 'home', map: 12, x: 2, y: 13, direction: 6 }],
     behaviours: [{ kind: 'blocks', place: 'gate', until: flag.(1), text: 3, after: 'leaves' }])
$file_texts[700_002] = { 0 => 'Guard', 2 => 'Quiet day.', 3 => 'The gym is closed.' }
door = ->(to, more = {}) { { behaviours: [{ kind: 'door', to: to }.merge(more)] } }
put.('eventPlacements/map012', klass: 'EventPlacements', id: 12, dbSymbol: 'map012', mapId: 12, csvFileId: 740_012, nextUid: 40, placements: [
       { uid: 1, x: 6, y: 1, direction: 2, **door.({ map: 13, x: 0, y: 0, door: 1 }, sound: 'door_enter') },
       { uid: 2, x: 9, y: 1, direction: 2, **door.({ map: 13, x: 5, y: 5, direction: 4 }, when: flag.(2), locked: 2) },
       { uid: 3, x: 12, y: 1, direction: 2, **door.({ map: 13, x: 1, y: 1, spot: 's1' }), appearance: { appearance: { isFromTileset: false, characterName: 'door_sheet' } } },
       { uid: 4, x: 3, y: 4, behaviours: [{ kind: 'item', item: 'potion', count: 2 }], appearance: { appearance: { characterName: 'ball' } } },
       { uid: 5, x: 5, y: 4, behaviours: [{ kind: 'item', item: 'ether', hidden: true }] },
       { uid: 6, x: 7, y: 4, direction: 2, who: '@sailor', nextLineKey: 3, lines: [
         { key: 1, kind: 'talk', text: 3, role: 'must', repeat: 'once', then: [{ kind: 'give_item', item: 'super_potion', count: 1, announce: true }, { kind: 'set_state', uid: 2, value: true }] }
       ] },
       { uid: 7, x: 10, y: 8, direction: 6, who: '@sailor', behaviours: [{ kind: 'trainer', trainer: 'vex', sight: 5, before: 4 }] },
       { uid: 8, x: 20, y: 8, direction: 4, who: '@sailor', behaviours: [{ kind: 'trainer', trainer: 'joey', sight: 3, rematch: { days: 2 } }] },
       { uid: 9, x: 14, y: 4, direction: 2, who: '@sailor', behaviours: [{ kind: 'shop', shop: 'poke_mart', extras: [{ item: 'harbour_map', price: 900 }, { item: 'poke_ball', price: 100, when: flag.(1) }] }] },
       { uid: 10, x: 17, y: 4, direction: 2, who: '@sailor', shared: false, behaviours: [{ kind: 'healer', ask: 5, after: 6, returnHere: true, sound: 'heal' }] },
       { uid: 11, x: 22, y: 12, direction: 4, who: '@sailor', behaviours: [{ kind: 'blocks', until: flag.(1), text: 7, area: 'map012.a1', after: 'aside', aside: 'map012.s1' }] },
       { uid: 12, x: 8, y: 13, direction: 2, who: '@sailor', behaviours: [{ kind: 'blocks', until: flag.(1), text: 8, after: 'leaves' }] },
       { uid: 13, x: 28, y: 13, direction: 2, who: '@sailor', behaviours: [{ kind: 'blocks', until: flag.(1), text: 8, after: 'aside' }] },
       { uid: 14, x: 25, y: 4, who: '', behaviours: [{ kind: 'item', item: 'ether', hidden: true }], here: flag.(3) },
       { uid: 15, x: 2, y: 10, who: '@sailor', behaviours: [{ kind: 'juggler' }] }
     ], spots: [{ key: 's1', name: 'beside', x: 22, y: 11, direction: 2 }], areas: [{ key: 'a1', name: 'jetty', rects: [{ x: 21, y: 11, w: 1, h: 3 }] }])
$file_texts[740_012] = { 2 => 'It is locked.', 3 => 'Take this!', 4 => 'Hand it over!', 5 => "You look tired.\n\nShall I heal them?", 6 => 'All better!', 7 => 'No entry!', 8 => 'You cannot pass.' }
put.('eventPlacements/map013', klass: 'EventPlacements', id: 13, dbSymbol: 'map013', mapId: 13, csvFileId: 740_013, nextUid: 5, placements: [
       { uid: 1, x: 5, y: 8, direction: 8, **door.({ map: 12, x: 6, y: 2, direction: 2, door: 1 }) }
     ], spots: [{ key: 's1', name: 'stairs', x: 9, y: 3, direction: 4 }])
$ground[12] = ['#' * 30, '#' * 30, *Array.new(14) { |i| i == 11 ? "#{'.' * 27}#.#" : '.' * 30 }]
$ground[12][8] = '.' * 13 + '.' * 17
$ground[13] = ['#' * 12, *Array.new(9) { '.' * 12 }]
Studio2PSDK.instance_variable_set(:@data, { creatures__id: [], items__id: [], moves__id: [], natures__id: [] })
log = capture { Studio2PSDK.convert }
$game_data = Marshal.load(File.binread('Data/Studio/psdk.dat'))
check('Studio2PSDK compiles shops, things and people with jobs; an unknown job is reported and skipped', $game_data[:world_shops][:poke_mart].wares.size == 3 &&
      $game_data[:event_placements][:map012].placements.size == 15 && log.include?('"juggler" is not available') && !log.include?('line 1:'))
check('questions inside jobs are memory questions too', $game_data[:memory_reads][:keys].key?('battle.won:coral'))

# ---- the game ---------------------------------------------------------------------------------------------------------------
def new_game
  [World::Registry, World::Events, World::Memory, World::Lines, World::Places, World::Jobs].each(&:reset!)
  World::Signals.clear
  Input.held = Input.pressed = nil
  $data_system = Struct.new(:switches, :variables).new([''], [''])
  gs = PFM::GameState.allocate
  PFM::GameState::ON_PLAYER_INITIALIZE.each_value { |b| gs.instance_exec(&b) }
  PFM::GameState::ON_EXPAND_GLOBAL_VARIABLES.each_value { |b| gs.instance_exec(&b) }
  gs.define_singleton_method(:alive?) { $alive }
  gs.define_singleton_method(:heal_party) { $healed += 1 }
  gs.define_singleton_method(:increase_steps) { nil }
  gs.define_singleton_method(:bag) { $bag }
  gs.define_singleton_method(:quests) { $quests }
  PFM.define_singleton_method(:game_state) { gs }
  $alive = true
  $healed = 0
  $bag = PFM::Bag.new(gs) rescue $bag = PFM::Bag.allocate.tap { |b| b.send(:initialize) }
  $trainer = Struct.new(:name).new('Red')
  $options = PFM::Options.new
  $game_temp = FakeTemp.new
  $game_system = FakeSystem.new
  $game_system.define_singleton_method(:battle_bgm) { nil }
  $game_system.define_singleton_method(:battle_bgm=) { |_| nil }
  $game_screen = FakeScreen.new
  $wild_battle = WildBattle.new(0)
  $data_common_events = []
  $quests = FakeQuests.new
  $scene = Scene_Map.new
  $game_map = Game_Map.new
  $game_player = nil
  $game_player = Game_Player.new
  $game_player.set_appearance('red')
  Configs.settings.max_bag_item_count = 0
  $game_switches[Yuki::Sw::TJN_DayTime] = true
  Yuki::Particles.shown&.clear
end

def enter(map_id, x, y, direction = 2)
  $game_map.setup(map_id)
  $game_player.moveto(x, y)
  $game_player.direction = direction
  frames(2)
end

# One frame as Scene_Map#update runs it, with the transfer PSDK does
def frame
  $game_map.update
  $game_system.map_interpreter.update
  $game_player.update
  World::Routines.frame # people who walk to their place, or away (Scene_Map#update_map_logic)
  World::Ways.frame
  $game_temp.transition_processing = false
  return unless $game_temp.player_transferring

  $game_map.setup($game_temp.player_new_map_id)
  $game_player.moveto($game_temp.player_new_x, $game_temp.player_new_y)
  $game_player.direction = $game_temp.player_new_direction if $game_temp.player_new_direction.positive?
  $game_temp.player_transferring = false
end
def frames(count = 60) = count.times { frame }
# Hold an arrow key until the player has made this many steps, or for the time that takes
def walk(direction, steps = 1)
  Input.held = direction
  map = $game_map.map_id
  target = [$game_player.x + World::Jobs::FRONT[direction][0] * steps, $game_player.y + World::Jobs::FRONT[direction][1] * steps]
  (steps * 20 + 14).times do
    frame
    break if [$game_player.x, $game_player.y] == target || $game_map.map_id != map || $game_system.map_interpreter.running?
  end
  Input.held = nil
  40.times { $game_player.moving? ? frame : break }
end
def press_a(count = 200)
  Input.pressed = :A
  frame
  Input.pressed = nil
  frames(count)
end
def quietly
  $said.clear
  $last_out = capture { yield }
  words
end
def words = $said.map { |text| text[/\A(?::\[.*?\]:)?(.*)\z/m, 1] }
def at = [$game_map.map_id, $game_player.x, $game_player.y, $game_player.direction]
def placed(uid) = $game_map.events[20_000 + uid]
def here?(event) = !event.nil? && !event.away && event.activated? && !event.character_name.empty?
def won(trainer) = capture { $game_temp.battle_calling = false; World::Signals.emit(:'battle.won', trainer) }
World.trace = true

# ---- doors -----------------------------------------------------------------------------------------------------------------
new_game
quietly { enter(12, 6, 3, 8); walk(8, 1) }
check('standing before a door does nothing yet', at == [12, 6, 2, 8])
quietly { walk(8, 1); frames(30) }
check('walking into a door on a wall: the player stands in front of its other side, facing into the room', at == [13, 5, 7, 8] && $game_system.played.include?([:se, 'door_enter']))
quietly { frames(60) }
check('... and stays there', at == [13, 5, 7, 8])
quietly { walk(2, 1); frames(30) }
check('stepping on the mat leads back, in front of the first door, facing away from it', at == [12, 6, 2, 2])
quietly { enter(12, 9, 2, 8); walk(8, 1); frames(30) }
check('a locked door says its words and stays shut', words == ['It is locked.'] && at[0] == 12)
quietly { set_state('verdale.has_key', true); walk(8, 1); frames(30) }
check('... until its question is true; it leads to a tile', at == [13, 5, 5, 4])
steps = []
quietly { enter(12, 12, 2, 8); placed(3).define_singleton_method(:direction=) { |d| steps << d; super(d) }; walk(8, 1); frames(60) }
check('a door with a sprite opens in three steps, then the player walks in and arrives on a spot', steps == [4, 6, 8] && at == [13, 9, 3, 4] && !$game_player.through)
$game_data[:event_placements][:map013].placements[0].x = 3
quietly { enter(12, 6, 2, 8); walk(8, 1); frames(30) }
check('moving one door of a pair: the other still leads to it', at == [13, 3, 7, 8])
$game_data[:event_placements][:map013].placements[0].x = 5
quietly { enter(12, 6, 2, 8); press_a(40) }
check('the A button opens a door too', at[0] == 13)

# ---- items ------------------------------------------------------------------------------------------------------------------
new_game
quietly { enter(12, 3, 5, 8); walk(8, 1) }
check('an item on the ground is in the way', at == [12, 3, 5, 8])
quietly { press_a }
check('picking it up: jingle, PSDK\'s message, in the bag, gone', words.size == 1 && words[0].include?('item_got_text Potions') && $bag.item_quantity(:potion) == 2 &&
      $game_system.played.include?([:me, 'item_get']) && placed(4).erased && $world.happened['item.obtained:potion'] == 1)
quietly { enter(13, 5, 5); enter(12, 3, 5, 8) }
check('... for good', placed(4).nil?)
check('a hidden item: no sprite, PSDK\'s item finder knows it', placed(5).character_name.empty? && placed(5).invisible_event && placed(5).through)
check('... not one that is not there now', !placed(14).invisible_event)
quietly { enter(12, 5, 5, 8); press_a }
check('... and it is picked up from the tile next to it', $bag.item_quantity(:ether) == 1 && placed(5).erased)
new_game
Configs.settings.max_bag_item_count = 2
$bag.add_item(:potion, 1)
quietly { enter(12, 3, 5, 8); press_a }
check('no room in the bag: PSDK says so and the item stays', words == ['<bag_full_text Potions>'] && $bag.item_quantity(:potion) == 1 && !placed(4).erased)

# ---- gifts ------------------------------------------------------------------------------------------------------------------
new_game
Configs.settings.max_bag_item_count = 1
$bag.add_item(:super_potion, 1)
quietly { enter(12, 7, 5, 8); press_a }
check('a gift that does not fit: words, then "no room"; nothing else happens', words == ['Take this!', '<bag_full_text Super_potion>'] && $world.heard.empty? && !state('verdale.has_key'))
$bag.remove_item(:super_potion, 1)
quietly { press_a }
check('... and it is still there later: jingle, message, item, the other changes', words[0] == 'Take this!' && words[1].include?('item_got_text Super_potion') && $bag.item_quantity(:super_potion) == 1 &&
      state('verdale.has_key') && $world.happened['item.obtained:super_potion:@sailor'] == 1)
quietly { press_a }
check('only once; then what every sailor says', words == ['Ahoy'] && $bag.item_quantity(:super_potion) == 1)
quietly { World::Effects.run([{ 'kind' => 'give_item', 'item' => 'ether', 'count' => 1, 'announce' => true }], World::Context.new(nil)) }
check('an announced gift outside a talk (a quest\'s change) is given silently', $said.empty? && $bag.item_quantity(:ether) == 1)

# ---- trainers -------------------------------------------------------------------------------------------------------------
new_game
quietly { enter(12, 16, 7); walk(2, 1); frames(30) }
check('a trainer who sees 5 tiles does not see 6', !$game_temp.battle_calling && at == [12, 16, 8, 2])
quietly { walk(4, 1); 300.times { $game_temp.battle_calling ? break : frame } }
check('one step nearer: "!", they walk up, words, the fight', $game_temp.battle_calling && $game_variables[Yuki::Var::Trainer_Battle_ID] == 6 &&
      Yuki::Particles.shown.map(&:first) == [:exclamation] && words == ['Hand it over!'] && [placed(7).x, placed(7).y] == [14, 8] && $game_player.direction == 4)
won(:vex)
quietly { frames(120) }
check('beaten: they leave the player alone', !$game_temp.battle_calling && $said.empty?)
quietly { press_a }
check('... and talk with their lines', words == ['Ahoy'] && !$game_temp.battle_calling)
quietly { enter(12, 14, 7); frames(10); walk(2, 1); frames(60) }
check('also at the next visit', !$game_temp.battle_calling)
new_game
$ground[12][8] = '.' * 12 + '#' + '.' * 17
quietly { enter(12, 13, 7); walk(2, 1); frames(60) }
check('a wall hides the player', !$game_temp.battle_calling && at == [12, 13, 8, 2])
$ground[12][8] = '.' * 30
new_game
quietly { enter(12, 14, 7); placed(1).tap { |e| e.set_appearance('box'); e.through = false; e.moveto(12, 8) }; walk(2, 1); frames(60) }
check('so does somebody in between', !$game_temp.battle_calling)
quietly { placed(1).moveto(0, 0); frames(300) }
check('... until they are gone', $game_temp.battle_calling)
new_game
$alive = false
quietly { enter(12, 14, 7); walk(2, 1); frames(60) }
check('nobody fights a player who has no Pokémon that can', !$game_temp.battle_calling)
$alive = true
$game_switches[Yuki::Sw::Env_Detection] = true
quietly { frames(60) }
check('PSDK\'s "nobody detects the player" switch counts', !$game_temp.battle_calling)
quietly { enter(12, 10, 9, 8); press_a(20) }
check('talking to them starts the fight without a walk', $game_temp.battle_calling && [placed(7).x, placed(7).y] == [10, 8] && words == ['Hand it over!'])
new_game
quietly { enter(12, 10, 9, 2); placed(7).direction = 4; walk(4, 3); frames(20) }
quietly { walk(8, 1); 300.times { $game_temp.battle_calling ? break : frame } }
check('a trainer who turned sees the other way', $game_temp.battle_calling && [placed(7).x, placed(7).y] == [8, 8])
new_game
quietly { enter(12, 4, 14, 8); press_a(20) }
check('a character: two boxes, her own name and music', words == ["Let's battle!", 'No mercy!'] && $said[0].start_with?(':[name=Coral') && $game_system.played.include?([:bgm, 'gym_eye']))
won(:coral)
quietly { frames(5); press_a }
check('... afterwards the news from memory', words == ['You beat me fair and square.'])
quietly { press_a }
check('... then small talk: no rematch yet', words.size == 1 && !$game_temp.battle_calling)
quietly { set_state('verdale.story_done', true); press_a(20) }
check('a rematch, when its question is true, once in a visit', !$game_temp.battle_calling)
quietly { enter(13, 5, 5); enter(12, 4, 14, 8); press_a(20) }
check('... at the next visit, with its own words', $game_temp.battle_calling && words == ['Again!'])
new_game
quietly { enter(12, 18, 7); walk(2, 1); 300.times { $game_temp.battle_calling ? break : frame } }
check('a trainer without words: straight to the fight', $game_temp.battle_calling && $said.empty?)
won(:joey)
quietly { enter(13, 5, 5); enter(12, 20, 9, 8); press_a }
check('rematch after 2 days: not on the same day', !$game_temp.battle_calling && words == ['Ahoy'])
$world.day += 2
quietly { press_a(20) }
check('... two days later', $game_temp.battle_calling)

# ---- shop and healer ---------------------------------------------------------------------------------------------------------
new_game
quietly { enter(12, 14, 5, 8); press_a }
check('a clerk says their line, then the shop opens with its own things and the extras', words == ['Ahoy'] && $scene.shops == [[%i[potion poke_ball harbour_map], { poke_ball: 150, harbour_map: 900 }]])
quietly { set_state('verdale.story_done', true); set_state('verdale.attack_over', true); press_a }
check('things with a "when" come later; an extra replaces the shop\'s own', $scene.shops.last == [%i[potion poke_ball great_ball harbour_map], { poke_ball: 100, harbour_map: 900 }])
new_game
$answers.replace([1])
quietly { enter(12, 17, 5, 8); press_a }
check('a healer asks first; no means no', words == ['You look tired.', 'Shall I heal them? [Yes|No]'] && $healed.zero? && $game_variables[47].to_i.zero?)
$answers.replace([0])
quietly { press_a(400) }
check('yes: black screen, jingle, healed, words', $healed == 1 && words.last == 'All better!' && $game_system.played.include?([:me, 'heal']) && $game_screen.tones.map(&:red) == [-255, -20])
check('... and the player wakes up here after losing', [47, 48, 49].map { |id| $game_variables[id] } == [12, 17, 5])

# ---- blocks the path -----------------------------------------------------------------------------------------------------------
new_game
quietly { enter(12, 19, 12, 6); walk(6, 1) }
check('outside the guarded area nothing happens', at == [12, 20, 12, 6] && $said.empty?)
quietly { walk(6, 1); frames(120) }
check('inside it the guard speaks and the player walks one step back', words == ['No entry!'] && at == [12, 20, 12, 4])
quietly { 3.times { walk(6, 1); frames(120) } }
check('every time', words == ['No entry!'] * 3 && at[0, 3] == [12, 20, 12])
quietly { Input.held = 6; frames(600); Input.held = nil; frames(120) }
check('nobody gets past by holding the key', $game_player.x <= 21 && words.size > 3)
quietly { set_state('verdale.attack_over', true); walk(6, 1); frames(60) }
check('the way is free the moment "until" is true, also in sight', at[0, 3] == [12, 21, 12] && $said.empty? && placed(11).x == 22)
quietly { walk(6, 1); frames(120) }
check('walking into him: his next line, then he steps to his spot', words == ['Ahoy'] && [placed(11).x, placed(11).y] == [22, 11])
quietly { walk(6, 1) }
check('... and the player goes through', at[0, 3] == [12, 22, 12])
quietly { enter(13, 5, 5); enter(12, 19, 12, 6) }
check('he stands on his spot from now on', here?(placed(11)) && [placed(11).x, placed(11).y] == [22, 11])
new_game
quietly { enter(12, 8, 14, 8); press_a(60) }
check('someone in the way without an area says their words', words == ['You cannot pass.'])
quietly { set_state('verdale.attack_over', true); frames(60) }
check('they stay for a moment', here?(placed(12)))
quietly { frames(1200) }
check('... then they walk away, in front of the player (H3.3)', !here?(placed(12)) && !World::Places.on_screen?(placed(12).x, placed(12).y))
quietly { enter(13, 5, 5); enter(12, 8, 14, 8) }
check('... next time they have left', !here?(placed(12)))
new_game
quietly { enter(12, 28, 14, 8); set_state('verdale.attack_over', true); walk(8, 1); frames(120) }
check('no free side: the player can walk through them', words == ['Ahoy'] && placed(13).through && [placed(13).x, placed(13).y] == [28, 13])
quietly { walk(8, 1) }
check('... and does', at[0, 3] == [12, 28, 13])
new_game
quietly { enter(12, 27, 3, 8); press_a(60) }
guard = $game_map.events[40_002]
check('a named guard blocks at one of his places', words == ['The gym is closed.'] && [guard.x, guard.y] == [27, 2])
quietly { set_state('verdale.attack_over', true); enter(13, 5, 5); enter(12, 15, 12) }
guard = $game_map.events[40_002]
check('... then he is at his next one, where he blocks nothing', [guard.x, guard.y] == [2, 13])
quietly { enter(12, 2, 14, 8); press_a(60) }
check('... and has something else to say', words == ['Quiet day.'])
check('a psdk.dat written before H2.2 still loads', Marshal.load(Marshal.dump(Studio::EventPlacements::Placement.new(1, :guard, 2, 3, 0, 2, nil, nil))).jobs.nil? && Studio::Character.allocate.jobs.nil?)
new_game
quietly { enter(12, 14, 7); walk(2, 1); frames(20); World::Events.begin_save; Marshal.dump([$game_system.map_interpreter, $world]); World::Events.end_save }
check('saving while a trainer walks up works', !$last_out.include?('failed'))

# ---- teleport node to a spot ----------------------------------------------------------------------------------------------------
check('a teleport node can name a spot', begin
  _, args = World::EventCompiler.compile_command({ 'type' => 'teleport_player', 'mapId' => 13, 'x' => 0, 'y' => 0, 'spot' => 'map013.s1' }, [], 'a')
  new_game
  quietly do
    enter(12, 15, 12)
    $game_system.map_interpreter.setup([], 0, proc { world_teleport_player(args) })
    frames(10)
  end
  at == [13, 9, 3, 4]
end)

# ---- Studio -> game: the jobs as the map view saved them (custom/tests/map/run.mjs) ---------------------------------------------
if ARGV[3] && Dir.exist?("#{ARGV[3]}-jobs")
  own_data = $game_data
  own_folder = Dir.pwd
  own_texts = $file_texts.dup
  own_ground = $ground.dup
  Dir.chdir("#{ARGV[3]}-jobs")
  Studio2PSDK.instance_variable_set(:@data, { creatures__id: [], items__id: [], moves__id: [], natures__id: [] })
  log = capture { Studio2PSDK.convert }
  $game_data = Marshal.load(File.binread('Data/Studio/psdk.dat'))
  JSON.parse(File.read('texts.json')).each { |id, rows| $file_texts[id.to_i] = rows.each_with_index.to_h { |text, i| [i, text.to_s] } }
  $ground[12] = ['#' * 40, '#' * 40, *Array.new(28) { '.' * 40 }]
  $ground[13] = ['#' * 15, '#' * 15, *Array.new(10) { '.' * 15 }]
  Object.class_eval { def data_trainer(_) = TrainerData.new(6, :trainer_1, Resources.new('')) }
  new_game
  check('Studio -> game: compiles without a problem', !log.include?('[World]'))
  quietly { enter(12, 8, 2, 8); walk(8, 1); frames(20) }
  check('Studio -> game: the inn is locked', words == ['It is locked.'] && at[0] == 12)
  quietly { set_state('verdale.bridge_repaired', true); walk(8, 1); frames(30) }
  check('... then it leads in front of the door on the other side, where that was moved to', at == [13, 6, 10, 8])
  quietly { walk(2, 1); frames(30) }
  check('... and back', at == [12, 8, 2, 2])
  quietly { enter(12, 20, 2, 8); walk(8, 1); frames(30) }
  check('Studio -> game: the one-way door on the same map', at[0, 3] == [12, 35, 5])
  new_game
  quietly { enter(12, 5, 11, 8); press_a }
  check('Studio -> game: two hidden potions', $bag.item_quantity(:potion) == 2)
  quietly { enter(12, 15, 9); walk(2, 1); 300.times { $game_temp.battle_calling ? break : frame } }
  check('Studio -> game: Joey sees five tiles', $game_temp.battle_calling && words == ['Hey, you!'])
  won(:trainer_1)
  $world.day += 2
  quietly { frames(5); press_a(20) }
  check('... his rematch waits for the next visit', !$game_temp.battle_calling)
  quietly { enter(13, 5, 5); enter(12, 10, 11, 8); press_a(20) }
  check('... two days later, with its own words', $game_temp.battle_calling && words == ['Again!'])
  $game_temp.battle_calling = false
  quietly { enter(12, 20, 11, 8); press_a }
  check('Studio -> game: the gift, then the shop with the extra', words[0] == 'Take this!' && words[1].include?('item_got_text') && $bag.item_quantity(:super_potion) == 1 &&
        $scene.shops == [[%i[potion poke_ball old_map], { poke_ball: 150, old_map: 900 }]])
  quietly { enter(12, 25, 11, 8); press_a(400) }
  check('Studio -> game: the healer', words.last(2) == ['Shall I heal them? [Yes|No]', 'All better!'] && $healed == 1)
  quietly { enter(12, 17, 20, 6); walk(6, 2); frames(120) }
  check('Studio -> game: Tomas guards his area', words == ['No entry!'] && at[0, 3] == [12, 18, 20] && $said[0].start_with?(':[name=Tomas'))
  quietly { set_state('verdale.bridge_repaired', true); walk(6, 1); walk(6, 1); frames(120); walk(6, 1) }
  check('... until the bridge is repaired: he steps aside', at[0, 3] == [12, 20, 20] && words == ["Fish aren't biting today."])
  $game_data = own_data
  $file_texts = own_texts
  $ground = own_ground
  Dir.chdir(own_folder)
else
  puts 'SKIP Studio -> game jobs (run custom/tests/map/run.mjs first)'
end

# ---- speed ------------------------------------------------------------------------------------------------------------------------
if ARGV[2] == 'bench'
  World.trace = false
  many = Array.new(300) do |i|
    job = i.even? ? { kind: 'trainer', trainer: 'vex', sight: 7 } : { kind: 'blocks', until: flag.(1), text: 2, area: 'map099.a1', after: 'aside' }
    { uid: i + 1, x: i % 100, y: 2 + i / 100 * 9, direction: 8, who: '@sailor', behaviours: [job] }
  end
  big = World::EventCompiler.compile_placements(JSON.parse(JSON.generate(id: 99, dbSymbol: 'map099', mapId: 99, csvFileId: 740_099, placements: many, areas: [{ key: 'a1', rects: [{ x: 90, y: 40, w: 2, h: 2 }] }])))
  $game_data[:event_placements__id] << big
  $game_data[:event_placements][:map099] = big
  $ground[99] = Array.new(60) { '.' * 100 }
  new_game
  clock = -> { Process.clock_gettime(Process::CLOCK_MONOTONIC) }
  best = Array.new(5) { t = clock.call; $game_map.setup(99); (clock.call - t) * 1000 }.min
  check("a map with 150 trainers and 150 guards is set up in #{best.round(1)} ms (target < 30 ms)", best < 30)
  $game_player.moveto(50, 45)
  t = clock.call
  1000.times { |i| $game_player.moveto(50 + i % 2, 45); World::Jobs.update }
  step = clock.call - t
  check("a step past them costs #{step.round(4)} ms (target < 0.3 ms)", step < 0.3)
  t = clock.call
  6000.times { World::Jobs.update }
  check("a frame costs #{((clock.call - t) / 6).round(4)} ms (target < 0.1 ms)", (clock.call - t) / 6 < 0.1)
end
puts "#{$fails} failure(s)"
exit($fails.zero? ? 0 : 1)
