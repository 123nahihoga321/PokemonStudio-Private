# Headless tests of what the map view places (Habitat H2.1): people without event files, own words, signs, "here when",
# characters' places, out of sight, linked maps, spots and areas, saves. Against the PSDK fork's real files.
# Usage: ruby world_places_test.rb <PSDK scripts folder> <empty work folder> [bench]
HARNESS_DIR = ARGV[0]
module Configs
  Center = Struct.new(:x, :y)
end
require_relative 'event_harness'

Dir.chdir(ARGV[1])
module Yuki
  module Sw; TJN_DayTime = 11; TJN_NightTime = 12; TJN_MorningTime = 13; TJN_SunsetTime = 14; end
  module Tilemap; end
  # Positions of linked maps: PSDK's real code (Yuki::Tilemap::MapData)
  module MapLinker
    OFFSET_X = 10
    OFFSET_Y = 7
    DELTA_MAKER = 0
    class << self
      attr_accessor :map_datas
    end
  end
end
engine = PsdkLoader.read(HARNESS_DIR, '4_Systems_003_Map_Engine.rb')
start = engine.index { |l| l.strip == 'def load_position_north(map, offset, maker_offset)' }
stop = (start...engine.size).find { |i| engine[i].strip == 'def load_position_self(map, offset, maker_offset)' }
eval("class LinkedMap\n  attr_reader :map, :map_id, :side, :offset_x, :offset_y, :x_range, :y_range\n#{engine[start...stop].join}\n" \
     "  def initialize(map, map_id, side, current, offset)\n    @map = map\n    @map_id = map_id\n    @side = side\n    " \
     "send(:\"load_position_\#{side}\", current, offset, 0) unless side == :self\n  end\nend\n", TOPLEVEL_BINDING)
class Game_Map
  NUM_TILE_VIEW_X = 20
  NUM_TILE_VIEW_Y = 15
  attr_accessor :display_x, :display_y
  def passable?(*) = true
end
# PSDK's Game_Player as far as places look at it: real_x follows x, the camera is centred on the player
class FakePlayer
  attr_writer :real_x, :real_y
  def real_x = @real_x || x * 128
  def real_y = @real_y || y * 128
  def walk_to(x, y)
    self.x = x
    self.y = y
    @real_x = @real_y = nil
    $game_map.display_x = x * 128 - 1216
    $game_map.display_y = y * 128 - 896
  end
end
class FakeScreen
  attr_accessor :tone
end
class FakeQuests
  def verdia_state?(*) = false
  def active_quests = {}
end

# ---- Studio data: harbour (map 12, 60 x 40), inn (13), route 3 north of the harbour (14) -------------------------------
%w[Data Data/Studio Data/Studio/worldStates Data/Studio/events Data/Studio/eventPlacements Data/Studio/characters
   Data/Studio/characterTypes].each { |d| Dir.mkdir(d) unless Dir.exist?(d) }
put = ->(path, hash) { File.write("Data/Studio/#{path}.json", JSON.generate(hash)) }
flag = ->(value = true) { { kind: 'state', uid: 1, op: 'is', value: value } }
night = { kind: 'period', periods: ['night'] }
put.('worldStates/verdale', klass: 'StateGroup', id: 1, dbSymbol: 'verdale', path: '', description: '', entries: [
       { uid: 1, key: 'attack_over', type: 'flag', scope: 'global', switchId: 101, default: false }
     ])
put.('characterTypes/sailor', klass: 'CharacterType', id: 1, dbSymbol: 'sailor', csvFileId: 720_000, sprites: %w[sailor_a sailor_b], nameColor: 2,
     lines: [{ key: 1, kind: 'talk', text: 2 }, { key: 2, kind: 'talk', text: 3 }, { key: 3, kind: 'talk', text: 4, role: 'news', when: flag.() },
             { key: 4, kind: 'bark', text: 5 }])
$file_texts[720_000] = { 0 => 'Sailor', 2 => 'Shared one', 3 => 'Shared two', 4 => 'The attack is over!', 5 => 'Ahoy' }
visited = { kind: 'happened', signal: 'place.entered', subject: 'map012.a1' }
put.('characters/tomas', klass: 'Character', id: 1, dbSymbol: 'tomas', csvFileId: 700_001, sprite: 'npc_tomas',
     lines: [{ key: 1, kind: 'talk', text: 2 }, { key: 2, kind: 'talk', text: 3, role: 'news', when: visited }],
     places: [{ key: 'p1', map: 13, x: 3, y: 4, direction: 4, when: night }, { key: 'p2', map: 12, x: 0, y: 0, direction: 6, spot: 's1' }])
$file_texts[700_001] = { 0 => 'Tomas', 2 => 'No fish today.', 3 => 'So you saw the pier!' }
put.('characters/lyra', klass: 'Character', id: 2, dbSymbol: 'lyra', csvFileId: 700_002, sprite: 'npc_lyra', lines: [{ key: 1, kind: 'talk', text: 2 }],
     places: [{ key: 'a', map: 12, x: 40, y: 30, when: flag.(), event: 'lyra_scene' }, { key: 'b', map: 12, x: 12, y: 12, direction: 8, when: { not: { kind: 'state', uid: 99, op: 'is', value: true } } }])
$file_texts[700_002] = { 0 => 'Lyra', 2 => 'Hi!' }
link = ->(target, handle = 'Sright_default') { { "c#{target}#{handle}" => { sourceHandle: handle, target: target, targetHandle: 'Tleft_default' } } }
put.('events/lyra_scene', klass: 'Event', dbSymbol: 'lyra_scene', id: 1, csvFileId: 500_001, type: 'custom', triggers: [], character: 'lyra', commands: {
       a: { type: 'start', trigger: 'key_press', state: 'any', connections: link.('b') }, b: { type: 'once', connections: link.('c', 'Sright_1').merge(link.('d', 'Sright_0')) },
       c: { type: 'show_message', message: 0, narrator: 0, connections: {} }, d: { type: 'show_message', message: 1, narrator: 0, connections: {} }
     })
put.('events/guard', klass: 'Event', dbSymbol: 'guard', id: 2, csvFileId: 500_002, type: 'custom', triggers: [], characterType: 'sailor', commands: {
       a: { type: 'start', trigger: 'signal', state: 'any', signal: 'place.entered', subject: 'map012.s2', connections: link.('b') },
       b: { type: 'show_message', message: 0, narrator: 0, connections: {} }
     })
$file_texts[500_001] = { 0 => 'First meeting', 1 => 'We met already' }
$file_texts[500_002] = { 0 => 'Halt!' }
put.('eventPlacements/map012', klass: 'EventPlacements', id: 12, dbSymbol: 'map012', mapId: 12, csvFileId: 740_012, nextUid: 20, placements: [
       { uid: 1, x: 10, y: 10, who: '@sailor' },
       { uid: 2, x: 11, y: 10, direction: 8, alias: 'bosun', who: '@sailor', nextLineKey: 3, movement: { moveType: 1, moveSpeed: 2 },
         lines: [{ key: 1, kind: 'talk', text: 2 }, { key: 2, kind: 'greeting', text: 3 }] },
       { uid: 3, x: 13, y: 10, who: '@sailor', shared: false, lines: [{ key: 1, kind: 'talk', text: 4 }] },
       { uid: 4, x: 14, y: 10, who: '@sailor', here: flag.(false) },
       { uid: 5, x: 50, y: 10, who: '@sailor', here: flag.() },
       { uid: 6, x: 9, y: 9, who: '', behaviours: [{ kind: 'sign' }], lines: [{ key: 1, kind: 'talk', text: 5 }] },
       { uid: 7, x: 15, y: 10, event: 'guard', who: '@sailor', lines: [{ key: 1, kind: 'talk', text: 6 }] },
       { uid: 8, x: 16, y: 10, event: 'deleted_event' },
       { uid: 9, x: 17, y: 10, event: '', who: '' },
       { uid: 10, x: 20, y: 0, who: '@sailor', movement: { moveType: 1 } }
     ], spots: [{ key: 's1', name: 'pier end', x: 30, y: 22, direction: 2 }, { key: 's2', name: 'gate', x: 18, y: 18 }],
     areas: [{ key: 'a1', name: 'pier', rects: [{ x: 26, y: 20, w: 8, h: 3 }, { x: 30, y: 23, w: 1, h: 4 }] }])
$file_texts[740_012] = { 2 => 'My own words', 3 => 'Welcome aboard', 4 => 'Only mine', 5 => 'Verdale Harbour', 6 => 'I guard this' }
put.('eventPlacements/map014', klass: 'EventPlacements', id: 14, dbSymbol: 'map014', mapId: 14, csvFileId: 740_014, nextUid: 5, placements: [
       { uid: 1, x: 21, y: 28, who: '@sailor', lines: [{ key: 1, kind: 'talk', text: 2 }] }, { uid: 2, x: 21, y: 5, who: '@sailor' },
       { uid: 3, x: 24, y: 29, who: '@sailor', here: flag.(false) }, { uid: 4, x: 26, y: 29, who: '@sailor', here: flag.() }
     ])
$file_texts[740_014] = { 2 => 'Route 3 is quiet' }
Studio2PSDK.instance_variable_set(:@data, { creatures__id: [], items__id: [], moves__id: [], natures__id: [] })
log = capture { Studio2PSDK.convert }
$game_data = Marshal.load(File.binread('Data/Studio/psdk.dat'))
file = $game_data[:event_placements][:map012]
check('Studio2PSDK compiles people without an event, signs, spots and areas; an empty placement is left out', file.placements.map(&:uid) == [1, 2, 3, 4, 5, 6, 7, 8, 10] &&
      file.zones.map(&:subject) == %w[map012.s1 map012.s2 map012.a1] && !log.include?('line 1:'))
check('memory questions of characters see place.entered', $game_data[:memory_reads][:keys].key?('place.entered:map012.a1'))
check('a placement file of milestone 2 gives the same placement as before', begin
  old = World::EventCompiler.compile_placements('id' => 1, 'dbSymbol' => 'm', 'mapId' => 1, 'placements' => [{ 'uid' => 1, 'event' => 'guard', 'x' => 2, 'y' => 3 }]).placements.first
  old.to_a == [1, :guard, 2, 3, 0, 2, nil, nil] && old.person.nil? && old.here.nil? && old.own_event.nil?
end)
old_dat = Marshal.dump(Studio::EventPlacements::Placement.new(1, :guard, 2, 3, 0, 2, nil, nil))
check('a psdk.dat written before H2 still loads', Marshal.load(old_dat).person.nil?)

# ---- the game ----------------------------------------------------------------------------------------------------------
def new_game
  [World::Registry, World::Events, World::Memory, World::Lines, World::Places].each(&:reset!)
  World::Signals.clear
  $data_system = Struct.new(:switches, :variables).new([''], [''])
  gs = PFM::GameState.allocate
  PFM::GameState::ON_PLAYER_INITIALIZE.each_value { |b| gs.instance_exec(&b) }
  PFM::GameState::ON_EXPAND_GLOBAL_VARIABLES.each_value { |b| gs.instance_exec(&b) }
  $trainer = Struct.new(:name).new('Red')
  $options = PFM::Options.new
  $game_temp = FakeTemp.new
  $game_player = FakePlayer.new
  $game_system = FakeSystem.new
  $game_screen = FakeScreen.new
  $data_common_events = []
  $quests = FakeQuests.new
  $scene = Scene_Map.new
  $game_map = Game_Map.new
  $game_switches[11] = true
end
Size = Struct.new(:width, :height)
SIZES = { 12 => Size.new(60, 40), 13 => Size.new(20, 15), 14 => Size.new(60, 30) }.freeze
# What Yuki::MapLinker.load_map does: the current map first, then its neighbours (route 3 is north of the harbour, 5 tiles to the right)
class Game_Map
  alias_method :bare_setup, :world_setup
  def world_setup(map_id)
    current = SIZES[map_id] || Size.new(20, 15)
    list = [LinkedMap.new(current, map_id, :self, current, 0)]
    list << LinkedMap.new(SIZES[14], 14, :north, current, 5) if map_id == 12
    list << LinkedMap.new(SIZES[12], 12, :south, current, -5) if map_id == 14
    Yuki::MapLinker.map_datas = list
    bare_setup(map_id)
  end
end
def enter(map_id, x, y)
  $game_temp.player_transferring = true
  $game_temp.player_new_x = x
  $game_temp.player_new_y = y
  $game_player.x = x
  $game_player.y = y
  $game_map.setup(map_id)
  $game_temp.player_transferring = false
  $game_player.walk_to(x, y)
  $game_map.update
end
def stroll(x, y) = capture { $game_player.walk_to(x, y); $game_map.update }
def frames(count = 30) = count.times { $game_system.map_interpreter.update; $game_map.update }
def placed(uid) = $game_map.events[20_000 + uid]
def here?(event) = !event.nil? && !event.away && event.activated? && !event.character_name.empty?
def talk(event)
  $said.clear
  $last_out = capture { event.start; 60.times { $game_system.map_interpreter.update; $game_map.events.each_value(&:update) } }
  $said.map { |text| text[/\A(?::\[.*?\]:)?(.*)\z/m, 1] }
end
World.trace = true
new_game
out = capture { enter(12, 5, 5) }
tomas = $game_map.events[40_001]
lyra = $game_map.events[40_002]
check('people without an event file stand where they were placed, with a sprite of their type', placed(1).is_a?(World::PlacedEvent) && [placed(1).x, placed(1).y] == [10, 10] &&
      placed(1).character_name == 'sailor_b' && placed(2).direction == 8 && placed(2).character_name == 'sailor_a')
check('movement of the card, and the name other events use', placed(2).event.pages[0].move_type == 1 && placed(2).event.pages[0].move_speed == 2 && $game_map.events_sym_to_id[:bosun] == 20_002)
check('a placement whose event was deleted is skipped with a warning', placed(8).nil? && out.include?('deleted_event'))
said = talk(placed(1))
check('someone with no words of their own speaks for the type', said.size == 1 && said[0].start_with?('Shared') && $world.heard.keys == [:@sailor])
check('... in the type\'s name box; talking counts for the type', $said[0].start_with?(':[name=Sailor,2]:') && $world.happened['type.talked:sailor'] == 1)
said = talk(placed(2))
check('own words first: greeting and line of their own, in the type\'s name box', said == ['Welcome aboard', 'My own words'] && $said[1].start_with?(':[name=Sailor,2]:') && $world.heard[:'map012#2'] == { 1 => 0, 2 => 0 })
first = $world.heard[:@sailor].keys.first
said = [talk(placed(2)), talk(placed(2)), talk(placed(2))].flatten
check('then what is left of the shared round, then a new round with their own first', said[0] == (first == 1 ? 'Shared two' : 'Shared one') && said[1] == 'My own words' && said[2].start_with?('Shared'))
check('never the same words twice in a row in 40 talks, own words about half the time', begin
  list = Array.new(40) { talk(placed(2)).last }
  list.each_cons(2).none? { |a, b| a == b } && list.count('My own words').between?(12, 20)
end)
check('"also says what every sailor says" off: only their own', Array.new(4) { talk(placed(3)) }.flatten.uniq == ['Only mine'])
check('a sign is read, with no name box, and does not count as a talk to someone', talk(placed(6)) == ['Verdale Harbour'] && $said[0] == 'Verdale Harbour' &&
      placed(6).trigger.zero? && placed(6).character_name.empty? && !placed(6).over_trigger? && placed(6).event.pages[0].direction_fix && $world.happened.keys.none? { |k| k.include?('#6') && k.start_with?('type') })
check('a person with an event graph keeps their own words when the graph has no talk start', talk(placed(7)) == ['I guard this'])

# ---- here when, places, out of sight ------------------------------------------------------------------------------------
check('"here when" at map entry; nobody else is on the map', here?(placed(4)) && !here?(placed(5)) && placed(5).list.nil? && placed(5).through)
check('a character stands at the first place that fits, on its spot, facing as the spot says', here?(tomas) && [tomas.x, tomas.y, tomas.direction] == [30, 22, 2] && $game_map.events_sym_to_id[:tomas] == 40_001)
check('a question that cannot be answered counts as no, once in the log', !here?(lyra) || lyra.x == 12)
stroll(12, 8)
capture { set_state('verdale.attack_over', true); frames(60) }
check('someone in sight stays although they should be gone', here?(placed(4)))
check('someone out of sight comes and goes at once', here?(placed(5)) && placed(5).character_name == 'sailor_b')
capture { $game_player.walk_to(30, 8); frames(30) }
check('... and leaves once the player has gone away', !here?(placed(4)) && placed(4).character_name.empty? && placed(4).list.nil?)
check('they are no obstacle, say nothing and bark nothing', begin
  World::Barks.clear
  stroll(12, 11)
  asked = []
  World::Barks.define_singleton_method(:bark) { |_, event, _| asked << event.id }
  World::Barks.check(nil)
  placed(4).through && !asked.include?(20_004) && asked.include?(20_001)
end)
capture { set_state('verdale.attack_over', false); frames(60) }
check('nobody pops into view', !here?(placed(4)))
capture { $game_player.walk_to(50, 30); frames(30) }
check('back once nobody looks', here?(placed(4)) && [placed(4).x, placed(4).y] == [14, 10])
stroll(12, 8)
capture { set_state('verdale.attack_over', true); $game_screen.tone = Tone.new(-255, -255, -255, 0); frames(2) }
check('a black screen counts as out of sight', !here?(placed(4)))
capture { $game_screen.tone = Tone.new(0, 0, 0, 0); set_state('verdale.attack_over', false); frames(30) }
check('... only while it is black', !here?(placed(4)))
capture { World::Signals.emit(:'battle.won', :x) }
check('behind a battle too', here?(placed(4)))
capture { $game_player.walk_to(45, 30); set_state('verdale.attack_over', true); frames(30) }
stroll(14, 10)
capture { set_state('verdale.attack_over', false) }
capture { World::Signals.emit(:'battle.won', :x) }
check('nobody appears under the player', !here?(placed(4)))
capture { $game_player.walk_to(50, 30); frames(30) }
capture do
  $game_player.walk_to(12, 8)
  $game_switches[11] = false
  $game_switches[12] = true
  frames(30)
end
check('night: Tomas has left the harbour', !here?(tomas))
capture { enter(13, 5, 5) }
check('... and is at the inn', here?($game_map.events[40_001]) && [$game_map.events[40_001].x, $game_map.events[40_001].y, $game_map.events[40_001].direction] == [3, 4, 4])
capture { $game_switches[12] = false; $game_switches[11] = true; frames(60) }
check('morning while the player looks at him: he stays until the player leaves', here?($game_map.events[40_001]))
capture { enter(12, 5, 5) }
check('... then he is at the harbour', here?($game_map.events[40_001]) && $game_map.events[40_001].x == 30)

# ---- a character's places on one map, with an event graph at one of them ----------------------------------------------------
new_game
capture { enter(12, 55, 5); set_state('verdale.attack_over', true); frames(30) }
lyra = $game_map.events[40_002]
check('a character moves to another place on the same map, unseen, and runs the graph of that place', here?(lyra) && [lyra.x, lyra.y] == [40, 30] && lyra.world_event.db_symbol == :lyra_scene && talk(lyra) == ['First meeting'])
capture { set_state('verdale.attack_over', false); frames(30) }
capture { set_state('verdale.attack_over', true); frames(30) }
check('"once" in her graph is remembered for her, not for the map', talk($game_map.events[40_002]) == ['We met already'] && $game_self_variables[[:ev, 0, 20_002, 'b']])

# ---- spots and areas --------------------------------------------------------------------------------------------------------
new_game
capture { enter(12, 25, 20) }
heard = []
World::Signals.subscribe(:'place.entered') { |signal| heard << [signal.subject, signal.data[:detail]] }
capture { [26, 27, 28].each { |x| $game_player.walk_to(x, 21); $game_map.update } }
check('walking into an area is announced once, with the time of day', heard == [[:'map012.a1', 'day']] && $world.happened['place.entered:map012.a1:day'] == 1)
capture { $game_player.walk_to(30, 24); $game_map.update; $game_player.walk_to(30, 22); $game_map.update }
check('its other rectangle is the same area; a spot inside it is announced by itself', heard.map(&:first) == %i[map012.a1 map012.s1])
capture { $game_player.walk_to(20, 21); $game_map.update; $game_player.walk_to(26, 21); $game_map.update }
check('leaving and coming back counts again', $world.happened['place.entered:map012.a1'] == 2)
check('Tomas has something to say about it, through memory', talk($game_map.events[40_001]) == ['So you saw the pier!'])
saved = Marshal.load(Marshal.dump($world))
capture { World::Places.reset!; $game_map.setup(12); $game_map.update }
check('loading a save made inside an area does not enter it again', saved.inside == ['map012.a1'] && $world.happened['place.entered:map012.a1'] == 2)
$said.clear
capture { $game_player.walk_to(18, 18); frames(30) }
check('an event can start when the player walks onto a spot', $said.last.to_s.end_with?('Halt!'))
check('a save made before H2 loads', begin
  old = PFM::World.allocate.migrate!
  old.inside == []
end)

# ---- linked maps -------------------------------------------------------------------------------------------------------------
new_game
capture { enter(12, 25, 3) }
north = $game_map.events.values.select { |e| e.is_a?(World::PlacedEvent) && e.original_map == 14 }
check('people of the linked map stand near the border, not those further away', north.map { |e| [e.original_id, e.x, e.y] }.sort == [[20_001, 26, -2], [20_003, 29, -1], [20_004, 31, -1]] && north.map(&:id).min > 60_000)
check('their own "here when" counts there', here?(north.find { |e| e.original_id == 20_003 }) && !here?(north.find { |e| e.original_id == 20_004 }))
check('they talk with their own words, and signals of their graphs stay quiet', talk(north.find { |e| e.original_id == 20_001 }) == ['Route 3 is quiet'] && $world.heard.key?(:'map014#1') && !north[0].can_parallel_execute?)
walker = north.find { |e| e.original_id == 20_001 }
walker.moveto(27, -1)
home = placed(10)
home.moveto(21, 1)
capture { set_state('verdale.attack_over', true); frames(30) }
check('in sight across the border: they wait too', here?(north.find { |e| e.original_id == 20_003 }) && !here?(north.find { |e| e.original_id == 20_004 }))
capture do # PSDK: MapLinker.warp, then Scene_Map#transfer_player_begin
  $game_player.walk_to(25, 0)
  $game_player.real_y = 0
  $game_player.real_x = 25 * 128
  data = Yuki::MapLinker.map_datas[1]
  $game_player.y = -1
  $game_temp.player_transferring = true
  $game_temp.player_new_x = 25 + data.offset_x
  $game_temp.player_new_y = -1 + data.offset_y
  $game_player.x = $game_temp.player_new_x
  $game_player.y = $game_temp.player_new_y
  $game_map.setup(14)
  $game_temp.player_transferring = false
  $game_player.walk_to($game_temp.player_new_x, $game_temp.player_new_y)
  $game_map.update
end
check('walking over the border: the player is on route 3 and people stand where they were', [$game_player.x, $game_player.y] == [20, 29] && [placed(1).x, placed(1).y] == [22, 29])
south = $game_map.events.values.find { |e| e.is_a?(World::PlacedEvent) && e.original_map == 12 && e.original_id == 20_010 }
check('... also those of the map just left', south && [south.x, south.y] == [16, 31])
check('... and nobody in sight comes or goes because of it', here?(placed(3)) && !here?(placed(4)))
capture { $game_player.walk_to(20, 5); frames(30) }
check('once out of sight they do', !here?(placed(3)) && here?(placed(4)))
capture { enter(13, 5, 5); enter(14, 20, 29) }
check('through a door everyone is where they should be', !here?(placed(3)) && here?(placed(4)) && [placed(1).x, placed(1).y] == [21, 28])

# ---- saves ---------------------------------------------------------------------------------------------------------------------
new_game
capture { enter(12, 5, 5) }
info = { 20_002 => [18, 12, 1, 4, 0, nil], 40_001 => [1, 1, 1, 4, 0, nil] }
$game_map.instance_variable_set(:@events_info, info)
$game_map.events = nil # Game_Map#begin_save
capture { $game_map.setup(12) }
check('loading: people keep their saved position, characters are worked out from their places', [placed(2).x, placed(2).y] == [18, 12] && $game_map.events[40_001].x == 30)
placed(1).erase_forever
capture { enter(13, 5, 5); enter(12, 5, 5) }
check('erased forever stays erased', placed(1).nil? && !placed(2).nil?)

# ---- Studio -> game: the playtest as the map view saved it (custom/tests/map/run.mjs) ----------------------------------------
if ARGV[3] && Dir.exist?("#{ARGV[3]}-map")
  own_data = $game_data
  own_folder = Dir.pwd
  Dir.chdir("#{ARGV[3]}-map")
  Studio2PSDK.instance_variable_set(:@data, { creatures__id: [], items__id: [], moves__id: [], natures__id: [] })
  log = capture { Studio2PSDK.convert }
  $game_data = Marshal.load(File.binread('Data/Studio/psdk.dat'))
  own_texts = $file_texts.dup
  JSON.parse(File.read('texts.json')).each { |id, rows| $file_texts[id.to_i] = rows.each_with_index.to_h { |text, i| [i, text.to_s] } }
  new_game
  capture { enter(12, 5, 20) }
  villager = placed(4)
  tomas = $game_map.events[40_001]
  sign = $game_map.events.values.find { |e| e.is_a?(World::PlacedEvent) && e.placement.thing == :sign }
  check('Studio -> game: the map compiles without a problem', !log.include?('[World]'))
  check('Studio -> game: the villager with an event graph of his own keeps his words', [villager.x, villager.y] == [16, 14] && talk(villager) == ['Mind the third plank.'] && talk(villager).first != 'Mind the third plank.')
  check('Studio -> game: "here when" the bridge is repaired', !here?(placed(3)))
  capture { set_state('verdale.bridge_repaired', true); stroll(38, 28); frames(30) }
  check('... then he is there, wanders and speaks for his type', here?(placed(3)) && placed(3).event.pages[0].move_type == 1 && placed(3).direction == 4 && ['Nice weather.', 'My knees hurt.'].include?(talk(placed(3)).last))
  check('Studio -> game: the event made simple', placed(1).world_event.nodes.empty? && placed(1).direction == 4 && !talk(placed(1)).empty?)
  check('Studio -> game: the sign, two boxes', talk(sign) == ['Verdale Harbour', 'Mind the gulls.'])
  check('Studio -> game: Tomas stands on the spot where it was moved', here?(tomas) && [tomas.x, tomas.y] == [25, 25] && talk(tomas) == ["Fish aren't biting today."])
  capture { $game_player.walk_to(24, 19); $game_map.update }
  check('Studio -> game: ... and saw the player on the pier', talk(tomas) == ['So you saw the pier!'])
  capture { $game_switches[11] = false; $game_switches[12] = true; frames(60) }
  check('Studio -> game: night falls while the player looks at him: he stays', here?(tomas))
  capture { enter(13, 7, 10) }
  check('... and is at the inn at the next visit', here?($game_map.events[40_001]) && [$game_map.events[40_001].x, $game_map.events[40_001].y] == [4, 6])
  capture { enter(12, 5, 20) }
  check('... not at the harbour', !here?($game_map.events[40_001]))
  $game_data = own_data
  $file_texts = own_texts
  Dir.chdir(own_folder)
else
  puts 'SKIP Studio -> game map view (run custom/tests/map/run.mjs first)'
end

# ---- speed ---------------------------------------------------------------------------------------------------------------------
if ARGV[2] == 'bench'
  World.trace = false
  many = Array.new(300) do |i|
    { uid: i + 1, x: i % 100, y: i / 3, who: i % 10 == 9 ? '' : '@sailor', behaviours: i % 10 == 9 ? [{ kind: 'sign' }] : [], here: i.even? ? flag.(false) : nil,
      lines: i % 3 == 0 ? [{ key: 1, kind: 'talk', text: 2 }] : [] }
  end
  areas = Array.new(50) { |i| { key: "a#{i}", name: "area #{i}", rects: [{ x: i, y: i, w: 10, h: 10 }, { x: i + 20, y: i, w: 5, h: 5 }] } }
  big = World::EventCompiler.compile_placements(JSON.parse(JSON.generate(id: 99, dbSymbol: 'map099', mapId: 99, csvFileId: 740_099, placements: many, areas: areas)))
  $game_data[:event_placements__id] << big
  new_game
  clock = -> { Process.clock_gettime(Process::CLOCK_MONOTONIC) }
  best = Array.new(5) { t = clock.call; $game_map.setup(99); (clock.call - t) * 1000 }.min
  check("a map with 300 things is set up in #{best.round(1)} ms (target < 30 ms)", best < 30 && $game_map.events.size >= 300)
  $game_player.walk_to(30, 30)
  t = clock.call
  1000.times { |i| $game_player.walk_to(30 + i % 2, 30); World::Places.follow_player }
  step = (clock.call - t)
  check("a step with 50 areas costs #{step.round(4)} ms (target < 0.1 ms)", step < 0.1)
  t = clock.call
  1500.times { World::Places.update }
  frame = (clock.call - t) / 1.5
  check("per frame with 150 people who can come and go: #{frame.round(4)} ms (target < 0.1 ms)", frame < 0.1)
end
puts "#{$fails} failure(s)"
exit($fails.zero? ? 0 : 1)
