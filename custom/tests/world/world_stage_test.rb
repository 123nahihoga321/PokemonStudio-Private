# Directing a scene (Habitat H5.1): people walk, turn, come in and leave, the camera looks elsewhere. PSDK's own Game_Character, Game_Event,
# Game_Player and Game_Map on small text maps (engine_harness.rb), the real interpreter; the message only takes time and turns the player as
# PSDK's does. Last: a scene Studio wrote (stage_studio.rb), the same way as Studio finds (custom/tests/render/run.sh exports the grounds), speed.
# Usage: ruby world_stage_test.rb <PSDK scripts folder> <empty work folder> [bench] [Studio export folder]
require 'fileutils'
HARNESS_DIR = ARGV[0]
REAL_ENGINE = true
SpriteOf = Struct.new(:viewport, :character) { def dispose = $disposed = $disposed.to_i + 1 }
Sprite_Character = SpriteOf
class Scene_Map
  RMXP_WILD_BATTLE_GROUPS = [1, 30].freeze
  attr_reader :spriteset
  def initialize = (@spriteset = Struct.new(:x).new; @spriteset.instance_variable_set(:@character_sprites, []); @spriteset.instance_variable_set(:@viewport1, :viewport))
  def sprites = @spriteset.instance_variable_get(:@character_sprites)
  def update = update_map_logic
  private

  def update_map_logic
    $game_map.update
    $game_system.map_interpreter.update
    $game_player.update
  end
end
require_relative 'event_harness'
Dir.chdir(ARGV[1])
class FakeScreen
  def tone = @tone ||= Tone.new(0, 0, 0, 0)
  def start_tone_change(tone, _frames) = @tone = tone
end
module Yuki; module TJN; def self.current_tone = Tone.new(0, 0, 0, 0); end; end
class FakeQuests; def verdia_state?(*) = false; def active_quests = {}; def add_item(*) = nil; end
module Game_Map_Sizes; end
Game_Map.const_set(:NUM_TILE_VIEW_X, 20) unless Game_Map.const_defined?(:NUM_TILE_VIEW_X)
Game_Map.const_set(:NUM_TILE_VIEW_Y, 15) unless Game_Map.const_defined?(:NUM_TILE_VIEW_Y)
module Studio2PSDK; class << self; def each_data_quest = [].each; end; end
class Interpreter
  LINE = 40 # frames a box is open
  def message(text, _cancel = 0, *choices)
    $game_player.look_to(@event_id) unless $game_switches[Yuki::Sw::MSG_Noturn]
    $said << text
    $facing << $game_player.direction
    LINE.times { Fiber.yield(false) }
    choices.empty? ? 0 : ($answers.shift || 0)
  end
end
$facing = []

# ---- Studio data --------------------------------------------------------------------------------------------------------------------------
%w[worldStates events eventPlacements characters characterTypes conversations].each { |d| FileUtils.mkdir_p("Data/Studio/#{d}") }
def put(path, hash) = File.write("Data/Studio/#{path}.json", JSON.generate(hash))
def is(uid, value = true) = { kind: 'state', uid: uid, op: 'is', value: value }
def set(uid, value = true) = { kind: 'set_state', uid: uid, value: value }
$id = 0
def block(kind, **more) = { id: "b#{$id += 1}", kind: kind }.merge(more)
def say(text = 1) = block('line', speaker: { type: 'narrator' }, text: text)
def at(x, y, map = 12, **more) = { kind: 'place', at: { map: map, x: x, y: y, direction: 0, door: 0, spot: '' }.merge(more) }
def by(who, side = 'any') = { kind: 'person', who: who, side: side }
def walk(who, to, **more) = block('walk', who: who, to: to, pace: 'walk', wait: true, **more)
def turn(who, look, **more) = block('turn', who: who, look: look, **more)
def appear(who, to, **more) = block('person', do: 'appear', who: who, to: to, direction: 0, seconds: 0, **more)
def leave(who, **more) = block('person', do: 'disappear', who: who, seconds: 0, **more)
def camera(what, to = nil, **more) = block('camera', do: what, to: to, seconds: 1, soft: true, wait: true, **more)
def flags(uid) = { uid: uid, key: "flag#{uid}", type: 'flag', scope: 'global', switchId: 100 + uid, default: false }
OUT = { kind: 'out' }.freeze
put('worldStates/v', klass: 'StateGroup', id: 1, dbSymbol: 'v', path: '', description: '', entries: [flags(1), flags(2), flags(3)])
state = ->(id, condition, **more) { { id: id, name: id, condition: condition, movement: { moveSpeed: 2 }.merge(more) } }
put('events/doran_npc', klass: 'Event', id: 1, dbSymbol: 'doran_npc', csvFileId: 500_001, character: 'doran', commands: {}, states: [
      { **state.('arrested', is(1)), appearance: { appearance: { characterName: 'doran_sad' } } }, state.('free', { all: [] })
    ])
person = ->(id, name, places) { put("characters/#{name}", klass: 'Character', id: id, dbSymbol: name, csvFileId: 700_000 + id, sprite: "npc_#{name}", lines: [{ key: 1, kind: 'talk', text: 1 }], places: places) }
person.(1, 'doran', [{ key: 'cell', map: 13, x: 1, y: 1, direction: 2, when: is(1) }, { key: 'home', map: 12, x: 5, y: 5, direction: 2, event: 'doran_npc' }])
person.(2, 'vex', [])
person.(3, 'lyra', [{ key: 'p1', map: 12, x: 20, y: 5, direction: 4 }, { key: 'p2', map: 12, x: 3, y: 12, direction: 2 }])
person.(4, 'mira', [{ key: 'p1', map: 13, x: 4, y: 4, direction: 2 }])
person.(5, 'boxed', [{ key: 'p1', map: 12, x: 26, y: 2, direction: 2 }])
put('characterTypes/sailor', klass: 'CharacterType', id: 1, dbSymbol: 'sailor', csvFileId: 720_000, sprites: %w[sailor], lines: [])
put('eventPlacements/map012', klass: 'EventPlacements', id: 12, dbSymbol: 'map012', mapId: 12, csvFileId: 740_012, nextUid: 9, placements: [
      { uid: 1, x: 10, y: 10, direction: 6, who: '@sailor' }, { uid: 2, x: 28, y: 14, direction: 2, who: '@sailor' }, { uid: 3, x: 14, y: 9, direction: 2, who: '@sailor' },
      { uid: 4, x: 17, y: 13, direction: 2, who: '@sailor', here: is(3) }
    ], spots: [{ key: 's1', name: 'gate', x: 12, y: 3, direction: 8 }])
put('eventPlacements/map013', klass: 'EventPlacements', id: 13, dbSymbol: 'map013', mapId: 13, csvFileId: 740_013, nextUid: 3, placements: [
      { uid: 1, x: 5, y: 9, direction: 8, behaviours: [{ kind: 'door', to: { map: 12, x: 6, y: 2, direction: 2 } }] }
    ])
#           0         1         2         3
#           0123456789012345678901234567890
$ground[12] = ['..............................',
               '.........................###..',
               '.........................#.#..',
               '.........................###..',
               '...######.....................', # a house: x 3 to 8, y 4 (its front), Doran stands below it
               '...#.....................#####', #
               '...######................#....', #
               '.........................#.###',
               '...........#######.......#.#..',
               '...........#.....#.......#.#..', # a narrow passage at x 26, y 6 to 10
               '...........#######.......#.#..',
               '..............................',
               '..............................',
               '..............................',
               '..............................',
               '..............................']
$ground[13] = ['############', '#..........#', '#..........#', '#..........#', '#..........#', '#..........#', '#..........#', '#..........#', '#..........#', '#####.######']
scenes = {}
scene = ->(name, blocks, **more) { scenes[name] = put("conversations/#{name}", { klass: 'Conversation', id: scenes.size + 1, dbSymbol: name, csvFileId: 600_000, character: '', blocks: blocks }.merge(more)) }
scene.('round', [walk('doran', at(1, 5)), say])
scene.('runs', [walk('doran', at(9, 5), pace: 'run')])
scene.('slowly', [walk('doran', at(9, 5), pace: 'slow')])
scene.('change', [walk('doran', at(16, 5), wait: false, look: { direction: 8 }), block('wait', seconds: 0.5), block('effects', effects: [set(1)]), say, say])
scene.('passage', [walk('lyra', at(26, 6))])
scene.('walled', [walk('lyra', at(26, 2)), walk('boxed', at(1, 1))])
scene.('nowhere', [walk('lyra', nil), walk('nobody', at(1, 1)), walk('mira', at(2, 2)), walk('lyra', at(3, 3, 99)), walk('player', OUT), turn('ghost', { direction: 2 }), camera('go'), camera('back'), appear('+none', at(1, 1)), appear('@pirate', at(1, 1)), leave('vex'), walk('lyra', { kind: 'behind', who: 'lyra' }), appear('vex', nil), say])
scene.('looks', [say, turn('player', { direction: 6 }), say, say, walk('player', { kind: 'steps', direction: 2, count: 2 }), say], character: 'doran')
scene.('camera', [camera('go', at(20, 5)), walk('player', { kind: 'steps', direction: 2, count: 6 }), say, camera('back', nil, seconds: 0.5), say])
scene.('camera_left', [camera('go', at(20, 5), seconds: 0), say])
scene.('follows', [camera('follow', by('lyra')), walk('lyra', at(9, 5)), say])
guards = [{ key: 'guard', name: 'Guard', look: { type: 'sailor' } }, { key: 'miltank', name: 'Miltank', look: { creature: 'miltank' } }, { key: 'crate', name: 'a crate', look: { picture: 'crate.png' } }]
scene.('arrest', [appear('vex', at(14, 3)), appear('+guard', at(15, 3)), appear('+miltank', by('+guard')), walk('vex', by('doran', 'front')), say,
                  walk('+guard', { kind: 'behind', who: 'vex' }, wait: false), walk('+miltank', { kind: 'behind', who: 'vex' }, wait: false), walk('vex', OUT), say], cast: guards)
scene.('led', [walk('+guard', { kind: 'behind', who: 'doran' }), walk('+guard', { kind: 'behind', who: 'doran' }, wait: false), walk('doran', at(16, 5)), say, walk('+guard', at(10, 12))].unshift(appear('+guard', at(9, 9))), cast: guards)
scene.('dark', [block('screen', do: 'dark', seconds: 0), walk('doran', at(9, 12)), appear('lyra', at(8, 12), direction: 6), block('wait', seconds: 1), block('screen', do: 'normal', seconds: 0), block('wait', seconds: 1), say])
scene.('talks', [walk('this', { kind: 'steps', direction: 6, count: 3 }), turn('this', { who: 'player', away: true }), say])
scene.('small', [block('hop', who: 'lyra', times: 2, wait: true), turn('lyra', { who: 'doran' }, keep: true), walk('doran', at(22, 12)), leave('lyra', seconds: 0.5), appear('lyra', at(3, 3), seconds: 0.5), say])
scene.('go', [walk('lyra', at(15, 5), wait: false), walk('player', at(4, 13)), block('go_to', to: { map: 13, x: 5, y: 5, direction: 4 }), walk('mira', by('player')), appear('lyra', at(8, 5, 13)), say])
scene.('leave_room', [walk('mira', OUT), say])
scene.('sailors', [walk('@sailor', at(9, 9)), walk('@sailor', at(9, 13)), appear('@sailor', at(9, 9)), say])
scene.('outer', [appear('+guard', at(15, 3)), block('scene', scene: 'inner'), turn('+guard', { direction: 4 }), say], cast: guards)
scene.('inner', [appear('+guard', at(16, 12)), walk('lyra', at(18, 5))], cast: [{ key: 'guard', name: 'other', look: { picture: 'other' } }])
scene.('gate', [walk('lyra', at(1, 1, spot: 's1')), say])
scene.('twice', [walk('lyra', at(18, 5), wait: false), walk('lyra', at(18, 7), wait: false), say])
scene.('player_away', [leave('player'), say])

$file_texts[600_000] = { 1 => 'Words.' }
$file_texts[720_000] = { 0 => 'Sailor' }
def compile
  Studio2PSDK.instance_variable_set(:@data, { creatures__id: [], items__id: [], moves__id: [], natures__id: [] })
  log = capture { Studio2PSDK.convert }
  $game_data = Marshal.load(File.binread('Data/Studio/psdk.dat'))
  log
end
class Object
  private

  def data_creature_form(*) = Struct.new(:resources).new(Struct.new(:character, :character_shiny).new('241', '241s'))
end
log = compile
check('Studio2PSDK compiles the new steps and the extras', !log.match?(/unknown kind|rror/) && $game_data[:conversations][:arrest].cast.keys == %w[guard miltank crate] && $game_data[:conversations][:round].cast.nil?)

def new_game
  [World::Registry, World::Events, World::Memory, World::Lines, World::Places, World::Jobs].each(&:reset!)
  World::Signals.clear
  $data_system = Struct.new(:switches, :variables).new([''], [''])
  gs = PFM::GameState.allocate
  PFM::GameState::ON_PLAYER_INITIALIZE.each_value { |b| gs.instance_exec(&b) }
  PFM::GameState::ON_EXPAND_GLOBAL_VARIABLES.each_value { |b| gs.instance_exec(&b) }
  gs.define_singleton_method(:alive?) { true }
  gs.define_singleton_method(:increase_steps) { $steps = $steps.to_i + 1 }
  PFM.define_singleton_method(:game_state) { gs }
  $options = PFM::Options.new
  $game_temp = FakeTemp.new
  $game_system = FakeSystem.new
  $game_screen = FakeScreen.new
  $wild_battle = WildBattle.new(0)
  $data_common_events = []
  $quests = FakeQuests.new
  $scene = Scene_Map.new
  $game_map = Game_Map.new
  $game_player = nil
  $game_player = Game_Player.new
  $game_player.set_appearance('red')
  $game_player.instance_variable_set(:@state, :walking)
end
def frame
  $scene.update
  $game_temp.transition_processing = false
  return unless $game_temp.player_transferring

  $game_map.setup($game_temp.player_new_map_id)
  $game_player.moveto($game_temp.player_new_x, $game_temp.player_new_y)
  $game_player.direction = $game_temp.player_new_direction if $game_temp.player_new_direction.positive?
  $game_temp.player_transferring = false
end
def frames(count) = count.times { frame }
def enter(x, y, direction = 2, map = 12)
  capture do
    new_game
    $game_map.setup(map)
    $game_player.moveto(x, y)
  end
  $game_player.direction = direction
  $said.clear
  $facing.clear
  capture { frames(3) }
end
# Plays a scene to its end; the block is asked every frame
# @return [Integer] frames it took (-1: it did not end)
def play(name, event = 0, limit = 6000)
  $game_system.map_interpreter.setup([World::Events.command(9301, [name]), World::Events.command(0, [])], event)
  count = 0
  $log = capture do
    while $game_system.map_interpreter.running? && count < limit
      frame
      yield if block_given?
      count += 1
    end
  end
  count >= limit ? -1 : count
end
def who(name) = $game_map.events.each_value.find { |e| e.is_a?(World::PlacedEvent) && e.world_event.character == name.to_sym && !e.away }
def spot(one) = one && [one.x, one.y]
def extras = $game_map.events.each_value.select { |e| e.id >= World::Stage::EXTRA_ID }
def clean? = !World::Stage.active? && $game_map.events.each_value.none?(&:world_actor) && $game_player.world_actor.nil? && $game_map.events.each_value.none?(&:moving?)

World.trace = true
# ---- walking -------------------------------------------------------------------------------------------------------------------------------
enter(12, 12)
ways = []
took = play(:round) { ways << spot(who(:doran)) }
check('round the house: only tiles one can walk on, one step at a time', spot(who(:doran)) == [1, 5] && ways.uniq.all? { |x, y| $ground[12][y][x] == '.' } && ways.uniq.each_cons(2).all? { |a, b| (a[0] - b[0]).abs + (a[1] - b[1]).abs == 1 } && $said == ['Words.'])
check('... with as few steps and corners as there can be', ways.uniq.size - 1 == 16 && ways.uniq.each_cons(2).map { |a, b| [b[0] - a[0], b[1] - a[1]] }.chunk_while { |a, b| a == b }.to_a.size == 4)
check("... at a walk: 16 frames a tile (#{took} in all), and nothing is left of it", (took - Interpreter::LINE - 16 * 16).between?(0, 12) && clean? && !$log.include?('[Scene]'))
times = %i[slowly round runs].map { |name| enter(12, 12); play(name) }
check('slowly 32 frames a tile, running 8', (times[0] - 4 * 32).between?(0, 10) && (times[2] - 4 * 8).between?(0, 10))
enter(12, 12)
pictures = []
play(:change) { pictures << [who(:doran)&.character_name, who(:doran)&.move_speed] }
doran = who(:doran)
check('the story changes his look in mid-walk: he walks on, at the same pace, and looks where he was told to', pictures.map(&:first).uniq == %w[npc_doran doran_sad] && pictures.last(20).first[0] == 'doran_sad' && spot(doran) == [16, 5] && doran.direction == 8)
$game_player.moveto(12, 13)
capture { frames(40) }
check('afterwards he stays while the player sees him', spot(who(:doran)) == [16, 5])
$game_map.display_x = 128 * 200
capture { frames(40) }
check('... and is where his place says once nobody looks: on another map now', who(:doran).nil?)

enter(12, 12)
took = play(:passage)
check('through a narrow passage', spot(who(:lyra)) == [26, 6] && took < 26 * 16 + 60)
enter(26, 9)
$game_player.direction = 8
seen = []
took = play(:passage) { seen << spot(who(:lyra)) }
check('the player stands in it: they wait a moment, then walk through', spot(who(:lyra)) == [26, 6] && seen.include?([26, 9]) && seen.count([26, 10]) >= World::Stage::PATIENCE && !$log.include?('put there') && spot($game_player) == [26, 9])
enter(12, 12)
play(:sailors)
one, other = [1, 3].map { |uid| $game_map.events[World::Events::BASE_ID + uid] }
check('"@sailor" is the same sailor all through a scene, however far they walk, and can be put on a tile', spot(one) == [9, 9] && spot(other) == [14, 9])
enter(12, 12)
crossed = []
play(:walled) { crossed << spot(who(:lyra)) }
check('no way to a tile, and no way out of a cell: they are put there and the console says so', $log.scan('finds no way to').size == 2 && spot(who(:boxed)) == [1, 1] && spot(who(:lyra)) == [26, 2] && clean?)
enter(12, 12)
took = play(:nowhere)
check('steps without a place, with someone who is not here or does not exist: left out, the scene goes on', $said == ['Words.'] && took < 60 && $log.scan('left out').size >= 9 && spot(who(:lyra)) == [20, 5] && clean?)
enter(12, 12)
play(:passage, 0, 30)
$game_map.events.delete(who(:lyra).id)
count = 0
$log = capture { frame while $game_system.map_interpreter.running? && (count += 1) < 2000 }
check('someone is taken off the map in mid-walk: the scene does not hang', count < 600 && $log.include?('not moved by the map') && clean?)
enter(12, 12)
play(:twice)
check('another walk for the same person waits for the first', spot(who(:lyra)) == [18, 7] && $said.size == 1)
enter(12, 12)
play(:gate)
check('a spot of the map is where it is now, not where it was picked', spot(who(:lyra)) == [12, 3])

# ---- the player ----------------------------------------------------------------------------------------------------------------------------
enter(5, 12, 4)
play(:looks, who(:doran).id)
check('the player looks at whoever speaks, until the scene says where to look', $facing == [8, 6, 6, 2] && spot($game_player) == [5, 14] && $game_player.direction == 2)
check('... walking in a scene is no step for eggs, and meets nothing', $steps.nil? && $wild_battle.steps.zero? && clean?)
enter(5, 12)
play(:player_away) { $gone ||= $game_player.transparent && $said.any? }
check('a player who was taken away is back when the scene ends', $gone && !$game_player.transparent)

# ---- the camera ----------------------------------------------------------------------------------------------------------------------------
def centre = [$game_map.display_x + Game_Player::CENTER_X, $game_map.display_y + Game_Player::CENTER_Y]
def at_player? = centre == [$game_player.real_x, $game_player.real_y]
enter(22, 8)
places = []
play(:camera) { places << centre }
first = places.index([20 * 128, 5 * 128])
check('the camera goes there in a second, softly, and stays while the player walks', (first - 60).abs <= 3 && places[first, 100].uniq.size == 1 && (places[1][0] - places[0][0]).abs < (places[30][0] - places[29][0]).abs)
check('... in whole pixels, then back to the player, and the player has it again', places.flatten.all? { |v| (v % 4).zero? } && at_player? && clean? && !World::Stage::Camera.held?)
enter(12, 6)
places = []
took = play(:camera_left) { places << centre }
check('a scene that forgets it: the camera comes back by itself in half a second', places.first == [20 * 128, 5 * 128] && at_player? && (took - Interpreter::LINE - 30).between?(0, 6))
enter(12, 6)
off = []
play(:follows) { off << [centre[0] - who(:lyra).real_x, centre[1] - who(:lyra).real_y] if World::Stage::Camera.held? && !World::Stage::Camera.busy? }
check('it follows somebody without a pixel of delay', off.size > 100 && off.uniq == [[0, 0]] && at_player?)
enter(12, 6)
Input.held = 6
capture { 60.times { frame } }
Input.held = nil
capture { 30.times { frame } }
check('outside of scenes the camera is with the player as always', $game_player.x > 12 && at_player?)

# ---- coming and going ----------------------------------------------------------------------------------------------------------------------
enter(5, 7)
trail = []
took = play(:arrest) { trail << [spot(who(:vex)), *extras.map { |e| spot(e) }] if who(:vex) }
near = trail.select { |all| all.size == 3 && all.none?(&:nil?) }
check('somebody who is on no map comes in, with a guard and a Pokémon who exist only here', trail.any? { |all| all[0] == [14, 3] } && $game_map.events.each_value.none? { |e| e.id >= World::Stage::EXTRA_ID && e.list&.any? } && $said.size == 2)
check('... stops in front of Doran, face to face', trail.any? { |all| all[0] == [5, 6] || all[0] == [6, 5] } )
check('... and all three leave the picture, one behind the other', who(:vex).nil? && extras.empty? && took.positive? && clean? && near.last(200).map { |a| a.map { |x, y| [x, y] } }.any? { |a, b, c| (a[0] - b[0]).abs + (a[1] - b[1]).abs == 1 && (b[0] - c[0]).abs + (b[1] - c[1]).abs == 1 && a != c })
check('... their pictures were made and thrown away', $scene.sprites.none? { |s| s.character.id >= World::Stage::EXTRA_ID } && $scene.sprites.size == 1 && $disposed.to_i >= 2)
capture { $game_map.display_x = 128 * 200; frames(40) }
check('... Vex is nowhere afterwards', who(:vex).nil? && World::Places.watched.none? { |e| e.world_event.character == :vex && !e.away })

enter(5, 12)
line = []
play(:led) { line << [spot(who(:doran)), spot(extras[0])] if extras[0] }
walking = line.select { |a, _| a[0].between?(10, 15) }
check('walking behind someone: on the tile he just left, as far as he goes', walking.map(&:uniq).size > 60 && walking.all? { |a, b| (a[0] - b[0]).abs + (a[1] - b[1]).abs <= 1 } && spot(who(:doran)) == [16, 5] && spot(extras[0]) == [10, 12])
check('... an extra stays while the player sees it', extras.size == 1 && clean?)
capture { $game_map.display_x = 128 * 200; frames(40) }
check('... and is gone when nobody does', extras.empty? && $scene.sprites.empty?)

enter(5, 12)
during = []
play(:dark) { during << [spot(who(:doran)), spot(who(:lyra)), who(:lyra)&.direction] }
check('put in position in the dark: nobody goes home before the scene is over', during.last == [[9, 12], [8, 12], 6] && during.count([[9, 12], [8, 12], 6]) > 100)
capture { $game_screen.start_tone_change(Tone.new(-255, -255, -255, 0), 0); frames(20) }
check('... the next black screen brings them home', spot(who(:doran)) == [5, 5] && spot(who(:lyra)) == [20, 5])

enter(5, 6, 8)
doran = who(:doran)
doran.direction = 6
doran.lock
play(:talks, doran.id)
doran.unlock
check('after the talk he does not turn back to where he looked before', spot(doran) == [8, 5] && doran.direction == 6)

enter(12, 12)
jumps = 0
looks = []
faded = []
before = false
play(:small) do
  lyra = who(:lyra)
  jumps += 1 if lyra&.jumping? && !before
  before = lyra&.jumping?
  looks << lyra.direction if lyra && $said.empty? && !lyra.world_actor&.busy?
  faded << lyra&.opacity
end
check('two hops; she keeps looking at him while he walks by', jumps == 2 && looks.uniq.size >= 2 && looks.last == 2)
check('she fades out, and in again somewhere else', faded.compact.min < 30 && faded.last == 255 && spot(who(:lyra)) == [3, 3] && !who(:lyra).through && clean?)

enter(5, 12)
play(:outer)
check('a scene inside the scene has its own extras', extras.map { |e| [e.character_name, *spot(e)] }.sort == [['other', 16, 12], ['sailor', 15, 3]] && extras.find { |e| e.y == 3 }.direction == 4 && spot(who(:lyra)) == [18, 5])

# ---- other maps, saves, a battle -------------------------------------------------------------------------------------------------------------
enter(5, 12)
play(:go)
check('"Go to" waits for everyone; on the other map people are borrowed anew, others come in', $game_map.map_id == 13 && (who(:mira).x - 5).abs + (who(:mira).y - 5).abs == 1 && spot(who(:lyra)) == [8, 5] && at_player? && clean?)
enter(3, 3, 2, 13)
seen = []
play(:leave_room) { seen << spot(who(:mira)) if who(:mira) }
check('out of a room that is all in the picture: through its door', who(:mira).nil? && seen.last == [5, 9])
enter(12, 12)
sailor = $game_map.events[World::Events::BASE_ID + 1]
capture do
  World::Stage.borrow(sailor).put(12, 14)
  World::Stage.close
end
crossing = { [12, sailor.id] => { x: 12, y: 14, z: 1, direction: 4, index: 0, now: World::Stage::MOVED } }
kept = $game_map.events
$game_map.instance_variable_set(:@events, {})
capture { World::Places.install_people($game_map, 12, 0, 0, nil, crossing) }
again = $game_map.events[sailor.id]
check('walking over the border of linked maps: whoever a scene moved stays while they are seen', [*spot(again), again.direction] == [12, 14, 4] && again.standing.now == World::Stage::MOVED)
$game_map.instance_variable_set(:@events, kept)
World::Places.watched.replace(kept.values.select { |one| one.is_a?(World::PlacedEvent) && one.standing })
info = { sailor.id => [12, 14], World::Stage::EXTRA_ID => [1, 1], (World::Events::BASE_ID + 2) => [28, 14] }
World::Stage.forget_positions(info)
check('a save does not keep where a scene left someone', spot(sailor) == [12, 14] && info.keys == [World::Events::BASE_ID + 2])
capture { $game_map.display_x = 128 * 200; frames(40) }
check('... someone who is always there goes back to their tile as well', spot(sailor) == [10, 10] && sailor.standing.now == World::Places::HERE)
$waited = nil
Interpreter.class_eval do
  alias_method :kept_battle, :world_stage_battle
  define_method(:world_stage_battle) { |_| $waited = !World::Stage.busy?; throw :world_over }
end
put('conversations/fight', klass: 'Conversation', id: 90, dbSymbol: 'fight', csvFileId: 600_000, character: '', blocks: [walk('lyra', at(12, 5), wait: false), camera('go', at(1, 1), wait: false), { id: 'x', kind: 'battle', with: 'trainer', trainer: 'joe', win: [], lose: [], flee: [] }, say])
compile
enter(12, 12)
play(:fight)
check('a battle waits until everyone has arrived; one that ends everything leaves nobody borrowed', $waited && $said.empty? && clean? && spot(who(:lyra)) == [12, 5])

# ---- never hangs; the end is the same without watching ----------------------------------------------------------------------------------------
srand(7)
def any(list) = list[rand(list.size)]
PEOPLE = ['doran', 'lyra', 'player', '@sailor', '+guard', 'vex', 'boxed', 'this'].freeze
def anywhere = at(rand(-1..30), rand(-1..16))
def whereto = any([anywhere, anywhere, by(any(PEOPLE), any(%w[any front])), { kind: 'steps', direction: any([2, 4, 6, 8]), count: rand(1..5) }, OUT, { kind: 'behind', who: any(PEOPLE) }])
def look = any([nil, { direction: any([2, 4, 6, 8]) }, { who: any(PEOPLE), away: rand(2).zero? }])
def anything
  case rand(10)
  when 0..4 then walk(any(PEOPLE), whereto, pace: any(%w[slow walk run]), wait: rand(3).positive?, look: look)
  when 5 then turn(any(PEOPLE), look, keep: rand(2).zero?)
  when 6 then appear(any(PEOPLE), any([anywhere, by(any(PEOPLE))]), seconds: any([0, 0.2]))
  when 7 then leave(any(PEOPLE), seconds: any([0, 0.2]))
  when 8 then block('hop', who: any(PEOPLE), times: 1, wait: rand(2).zero?)
  else camera(any(%w[go follow back]), any([anywhere, by(any(PEOPLE))]), wait: rand(2).zero?, seconds: 0.3)
  end
end
random = 150.times.map { |i| scene.(:"random#{i}", Array.new(rand(2..9)) { anything }, cast: guards) && i }
compile
hung = []
dirty = []
random.each do |i|
  enter(12, 12)
  hung << i if play(:"random#{i}", who(:doran).id, 20_000).negative?
  dirty << i unless clean?
  $game_player.moveto(29, 15)
  capture { $game_map.display_x = 128 * 300; frames(40) }
  dirty << [i, spot(who(:doran)), spot(who(:lyra)), extras.size] unless spot(who(:doran)) == [5, 5] && spot(who(:lyra)) == [20, 5] && extras.empty? && who(:vex).nil?
rescue StandardError => e
  hung << [i, e.message, e.backtrace.first(3)]
end
check('150 random scenes: every one ends, nobody stays borrowed, everyone is home afterwards', hung.empty? && dirty.empty?)
p hung.first(5), dirty.first(5) unless hung.empty? && dirty.empty?

# From a step: what the steps before it left is worked out at once (World::Stage and "Play this scene"), not watched
def steady = [walk(any(PEOPLE - ['@sailor']), any([anywhere, anywhere, { kind: 'steps', direction: any([2, 4, 6, 8]), count: rand(1..5) }, by(any(PEOPLE - ['@sailor']), 'front')])), turn(any(PEOPLE), look), appear(any(PEOPLE), anywhere), leave(any(PEOPLE)), camera(any(%w[go follow back]), any([anywhere, by(any(PEOPLE))]), seconds: 0)][[rand(8) - 3, 0].max]
same = []
80.times do |i|
  blocks = Array.new(rand(2..7)) { steady }
  scene.(:"same#{i}", [*blocks, { id: 'last', kind: 'line', speaker: { type: 'narrator' }, text: 1 }], cast: guards)
end
compile
picture = lambda do
  people = $game_map.events.each_value.reject { |e| e.respond_to?(:away) && e.away }.map { |e| [e.id, e.x, e.y, e.direction, e.opacity] }.sort
  [people, spot($game_player), $game_player.direction, $game_player.transparent, centre]
end
80.times do |i|
  blocks = JSON.parse(File.read("Data/Studio/conversations/same#{i}.json"))['blocks'][0..-2]
  enter(12, 12)
  watched = nil
  $game_switches[Yuki::Sw::MSG_Noturn] = true # the message's own turning is not part of it
  play(:"same#{i}", who(:doran).id) { watched ||= picture.call if $said.any? }
  enter(12, 12)
  $log = capture { Interpreter.new.world_stage_prepare(data_conversation(:"same#{i}"), blocks, who(:doran).id, :doran, nil); frame }
  same << [i, watched, picture.call] unless picture.call == watched
end
check('80 random scenes: the steps done at once leave the same as watching them', same.empty?)
same.first(2).each { |i, a, b| puts "  #{i}: #{(a[0] - b[0]).inspect} | #{(b[0] - a[0]).inspect} | #{a[1..].inspect} | #{b[1..].inspect}"; JSON.parse(File.read("Data/Studio/conversations/same#{i}.json"))['blocks'].each { |b| puts "     #{b.inspect}" } }

# ---- every command of the game has a number of its own ---------------------------------------------------------------------------------------------
numbers = Dir[File.join(HARNESS_DIR, '*.rb')].flat_map { |f| File.read(f, encoding: 'utf-8').scan(/COMMAND_TRANSLATION\[(\d+)\] = /).flatten }
check('no two files use the same event command number', numbers.size >= 5 && numbers.uniq.size == numbers.size)

load File.join(__dir__, 'stage_studio.rb')
load File.join(__dir__, 'paths_checks.rb')
puts $fails.zero? ? 'All stage tests passed' : "#{$fails} failure(s)"
exit($fails.zero? ? 0 : 1)
