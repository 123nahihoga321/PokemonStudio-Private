# "Meanwhile, somewhere else" (Habitat H5.3d: World::Elsewhere): a scene shows another map without the player. PSDK's own characters, player, maps, environment
# (zones, weather) and followers (stage_driver.rb). First of all: it is no visit. Everything that is saved is compared before and after.
# Usage: ruby world_elsewhere_test.rb <PSDK scripts folder> <empty work folder> [bench] [Studio's export folder]
require 'fileutils'
HARNESS_DIR = ARGV[0]
require_relative 'stage_driver'

# ---- a bit more of the game than the stage needs --------------------------------------------------------------------------------------------------------------
block_of = lambda do |file, first|
  lines = PsdkLoader.read(HARNESS_DIR, file)
  start = lines.index { |l| l.start_with?(first) }
  lines[start..(start...lines.size).find { |i| lines[i] == "#{first[/\A */]}end\n" }].join
end
eval("module PFM\n#{block_of.('4_Systems_202_Environment.rb', '  class Environment')}end\n", TOPLEVEL_BINDING)
engine = PsdkLoader.read(HARNESS_DIR, '4_Systems_003_Map_Engine.rb')
class FakeSystem
  attr_accessor :playing_bgm, :playing_bgs
  def bgm_play(audio, position: nil) = (@playing_bgm = audio; @played << [:bgm, audio&.name, position])
  def bgs_play(audio) = (@playing_bgs = audio; @played << [:bgs, audio&.name])
end
module Audio; def self.bgm_position = 1234; end
weather = engine.index { |l| l.strip.start_with?('def weather(type, power, duration') }
FakeScreen.class_eval(engine[weather..(weather...engine.size).find { |i| engine[i] == "  end\n" }].join)
class FakeScreen
  attr_reader :weather_type, :tones
  def initialize = (@effects = []; @weather_type = @weather_type_target = @weather_duration = 0; @weather_max = @weather_max_target = 0.0)
  alias set_tone start_tone_change
  def start_tone_change(tone, frames) = ((@tones ||= []) << [tone.to_a, frames]; set_tone(tone, frames))
  def pictures = @pictures ||= Hash.new { |all, n| all[n] = Object.new.tap { |one| def one.method_missing(*) = nil } }
end
module Graphics; def self.sort_z = nil; def self.frame_reset = nil; def self.width = 320; def self.height = 240; end
Zone = Struct.new(:id, :maps, :warp, :panel_id, :worldmaps, :is_warp_disallowed, :is_fly_allowed, :forced_weather)
Warp = Struct.new(:x, :y)
ZONES = [Zone.new(1, [12, 14], Warp.new(1, 1), 1, [0], false, true, nil), Zone.new(2, [13], Warp.new(3, 3), 2, [1], true, false, 0), Zone.new(3, [15], Warp.new(4, 4), 0, [2], false, true, 1)].freeze
class Object
  private

  def each_data_zone(&block) = ZONES.each(&block)
  def data_zone(id) = ZONES.find { |zone| zone.id == id }
end
MUSIC = { 12 => 'town', 13 => 'cellar', 14 => 'town', 15 => nil }.freeze
class Game_Map
  def autoplay_bgm? = !MUSIC[@map_id].nil?
  def current_bgm = RPG::AudioFile.new(MUSIC[@map_id], 100, 100)
  def autoplay_bgs? = false
  def current_bgs = nil
end
# PSDK's real followers, so that a Pokémon walks along; pictures that only count
start = engine.index { |l| l.start_with?('  module FollowMe') }
Yuki.send(:remove_const, :FollowMe)
class Spriteset_Map; end
PFM.const_set(:Pokemon, Class.new) unless PFM.const_defined?(:Pokemon)
SpriteOf.class_eval { attr_accessor :z; def update = @z = 0; def disposed? = false }
eval("module Yuki\n#{engine[start..(start...engine.size).find { |i| engine[i].start_with?('  end') }].join.gsub(/^.*Graphics\.on_start.*$/, '')}end\n", TOPLEVEL_BINDING)
Yuki::FollowMe.define_singleton_method(:follower_entities) { $follows }
$follows = []
Entity = Struct.new(:character_name)
Kernel.load(File.join(HARNESS_DIR, '4_Systems_820_World_Elsewhere.rb')) # PSDK's module is there now
Kernel.load(File.join(HARNESS_DIR, '4_Systems_823_World_Routines.rb')) # tells it what to keep
class Scene_Map
  alias without_follow_me update_map_logic
  def update_map_logic = (without_follow_me; Yuki::FollowMe.update)
  # what Spriteset_Map does when the map is another one
  def initialize
    @spriteset = Class.new do
      attr_reader :drawn, :panels
      def initialize = (@character_sprites = []; @viewport1 = :viewport; @drawn = []; @panels = [])
      def reload(zone = nil)
        Yuki::FollowMe.init(@viewport1)
        @drawn << $game_map.map_id
        @character_sprites = $game_map.events.each_value.map { |event| SpriteOf.new(@viewport1, event) }
        create_panel(zone)
      end
      private

      def create_panel(zone) = zone && @panels << zone
    end.new
  end
end

# ---- Studio data ------------------------------------------------------------------------------------------------------------------------------------------------
def with(who) = { kind: 'with_player', who: who }
def along(who, what = 'join') = { kind: 'companion', do: what, who: who }
def changes(*effects) = block('effects', effects: effects)
def meanwhile(x, y, map = 13, **more) = block('elsewhere', do: 'show', to: { map: map, x: x, y: y, direction: 0, door: 0, spot: '' }, seconds: 0, **more)
def back(**more) = block('elsewhere', do: 'back', to: nil, seconds: 0, **more)
put('worldStates/v', klass: 'StateGroup', id: 1, dbSymbol: 'v', path: '', description: '', entries: [
      flags(1), flags(2), flags(3),
      { uid: 8, key: 'seen_cellar', type: 'situation', scope: 'global', default: false, when: { all: [{ kind: 'map', maps: [13] }] }, then: [set(3)], repeat: 'once', scene: '' }
    ])
state = ->(id, condition, **more) { { id: id, name: id, condition: condition, movement: { moveSpeed: 2, moveType: 1 }, **more } }
put('events/clock', klass: 'Event', id: 1, dbSymbol: 'clock', csvFileId: 500_001, commands: { a: { commandType: 'start_event', x: 0, y: 0, nextCommandIds: [] } }, states: [state.('free', { all: [] })])
person = lambda do |id, name, places, lines = [{ key: 1, kind: 'talk', text: 1 }], **more|
  put("characters/#{name}", { klass: 'Character', id: id, dbSymbol: name, csvFileId: 700_000 + id, sprite: "npc_#{name}", lines: lines, places: places }.merge(more))
end
wander = { moveType: 1, moveSpeed: 3, moveFrequency: 6 }
person.(1, 'doran', [{ key: 'home', map: 12, x: 5, y: 5, direction: 2 }])
person.(2, 'vex', [])
person.(3, 'lyra', [{ key: 'cellar', map: 13, x: 8, y: 2, direction: 2, when: is(1) }, { key: 'p1', map: 12, x: 20, y: 5, direction: 4 }])
person.(4, 'mira', [{ key: 'p1', map: 13, x: 4, y: 4, direction: 2, movement: wander }], [{ key: 1, kind: 'bark', text: 1 }, { key: 2, kind: 'greeting', text: 1 }])
person.(5, 'guard', [{ key: 'p1', map: 13, x: 9, y: 6, direction: 4 }], behaviours: [{ kind: 'trainer', trainer: 'guard', sight: 8 }])
person.(6, 'baker', [{ key: 'p1', map: 12, x: 16, y: 13, direction: 2, movement: wander }])
person.(7, 'host', [{ key: 'p1', map: 13, x: 6, y: 5, direction: 2 }])
put('characterTypes/sailor', klass: 'CharacterType', id: 1, dbSymbol: 'sailor', csvFileId: 720_000, sprites: %w[sailor], lines: [])
put('eventPlacements/map012', klass: 'EventPlacements', id: 12, dbSymbol: 'map012', mapId: 12, csvFileId: 740_012, nextUid: 9, placements: [{ uid: 1, x: 10, y: 11, direction: 6, who: '@sailor' }, { uid: 2, x: 27, y: 14, direction: 2, who: '@sailor' }],
                               areas: [{ key: 'a1', name: 'Yard', rects: [{ x: 10, y: 10, w: 6, h: 6 }] }])
put('eventPlacements/map013', klass: 'EventPlacements', id: 13, dbSymbol: 'map013', mapId: 13, csvFileId: 740_013, nextUid: 9, placements: [{ uid: 1, x: 2, y: 2, direction: 6, who: '@sailor' }, { uid: 2, x: 9, y: 8, direction: 2, who: '@sailor' }],
                               areas: [{ key: 'a1', name: 'All of it', rects: [{ x: 0, y: 0, w: 12, h: 10 }] }], spots: [{ key: 's1', name: 'Table', x: 6, y: 6, direction: 8 }])
yard = ['..............................'] * 4 + ['...######.....................', '...#....#.....................', '...######.....................'] + ['..............................'] * 9
$ground[12] = yard
$ground[13] = ['############', '#..........#', '#..........#', '#..........#', '#..........#', '#..........#', '#..........#', '#..........#', '#..........#', '#####.######']
$ground[15] = Array.new(16) { '................' }
number = 0
scene = ->(name, blocks, **more) { put("conversations/#{name}", { klass: 'Conversation', id: number += 1, dbSymbol: name, csvFileId: 600_000, character: '', blocks: blocks }.merge(more)) }
cast = [{ key: 'spy', name: 'Spy', look: { type: 'sailor' } }]
scene.('look', [say, meanwhile(6, 6), say, back, say])
scene.('talk_there', [meanwhile(6, 6), appear('vex', at(7, 6, 13)), walk('mira', by('vex')), turn('mira', { who: 'vex' }), say, back, say], cast: cast)
scene.('no_end', [meanwhile(6, 6), say])
scene.('gone_on', [meanwhile(6, 6), block('go_to', to: { map: 13, x: 3, y: 7, direction: 6, door: 0, spot: '' }), say])
scene.('go_home', [walk('doran', at(10, 12)), meanwhile(6, 6), block('go_to', to: { map: 12, x: 18, y: 9, direction: 6, door: 0, spot: '' }), say])
scene.('player_too', [meanwhile(6, 6), walk('player', at(3, 3, 13)), turn('player', { direction: 8 }), appear('player', at(3, 3, 13)), camera('back'), camera('follow', by('player')), say, back, say])
scene.('to_and_fro', [walk('doran', at(9, 12)), meanwhile(6, 6), walk('host', at(3, 7, 13)), appear('+spy', at(10, 1, 13)), say, meanwhile(8, 8, 15), appear('vex', at(8, 8, 15)), say, meanwhile(5, 5), say, back, say, meanwhile(5, 5), say], cast: cast)
scene.('this_map', [meanwhile(26, 13, 12), say, walk('baker', at(26, 12)), say, back, say])
scene.('waits', [walk('doran', { kind: 'behind', who: 'player' }, wait: false), block('wait', seconds: 8), meanwhile(26, 13, 12), block('wait', seconds: 6), say, back, block('wait', seconds: 1), walk('player', { kind: 'steps', direction: 6, count: 3 }), say])
scene.('this_and_that', [walk('baker', at(20, 13)), meanwhile(6, 6), say, meanwhile(20, 12, 12), say, meanwhile(6, 6), say, back, say])
scene.('change', [meanwhile(6, 6), changes(set(1)), say, back, say])
scene.('join', [meanwhile(6, 6), changes(along('doran')), say, back, say, say])
scene.('stay', [meanwhile(6, 6), changes(along('doran', 'leave')), say, back, say])
scene.('music', [meanwhile(6, 6), say, back, say])
scene.('own_music', [block('sound', do: 'play', channel: 'bgm', file: 'sad', volume: 80, pitch: 100), meanwhile(6, 6), say, back, say])
scene.('drama', [meanwhile(6, 6), block('sound', do: 'play', channel: 'bgm', file: 'drama', volume: 80, pitch: 100), say, back, say])
scene.('map_music', [block('sound', do: 'play', channel: 'bgm', file: 'sad', volume: 80, pitch: 100), meanwhile(6, 6), block('sound', do: 'map_music'), say, back, say])
scene.('black', [meanwhile(6, 6, seconds: 0.5, name: true), say, back(seconds: 0.5), say])
scene.('in_the_dark', [block('screen', do: 'dark', seconds: 0.5, wait: true), meanwhile(6, 6, seconds: 0.5), say, block('screen', do: 'normal', seconds: 0.5, wait: true), say, back(seconds: 0.5), say])
scene.('night', [block('screen', do: 'tone', seconds: 0, wait: true, color: [-85, -85, -20, 0]), meanwhile(6, 6, seconds: 0.5), say])
scene.('fight', [meanwhile(6, 6), block('battle', with: 'trainer', trainer: 'guard', canLose: true, win: [say], lose: [], flee: [])])
scene.('lost', [meanwhile(6, 6), say, block('battle', with: 'trainer', trainer: 'guard', canLose: false, win: [], lose: [], flee: [])])
scene.('inner', [meanwhile(6, 6), say])
scene.('outer', [block('scene', scene: 'inner'), turn('host', { direction: 8 }), say, back, say])
scene.('nowhere', [block('elsewhere', do: 'show', to: nil, seconds: 0), say, back, say])
scene.('outside', [meanwhile(8, 8, 15), say, back, say])
scene.('nearest', [meanwhile(9, 7), walk('@sailor', at(9, 5, 13)), say])
scene.('this_one', [turn('this', { direction: 8 }), meanwhile(6, 6), turn('this', { direction: 4 }), appear('this', at(5, 5, 13)), say, back, turn('this', { direction: 6 }), say])
scene.('skipped', [say, walk('doran', at(9, 12)), meanwhile(6, 6, seconds: 0.5), appear('vex', at(7, 6, 13)), changes(set(1)), say, back(seconds: 0.5), say, walk('player', { kind: 'steps', direction: 2, count: 2 })])
scene.('question', [meanwhile(6, 6), block('choice', options: [{ text: 1, effects: [], blocks: [say] }, { text: 1, effects: [], blocks: [] }]), back, say])
$file_texts[600_000] = { 1 => 'Words.' }
$file_texts[720_000] = { 0 => 'Sailor' }
$file_texts[740_012] = {}
log = compile
check('Studio2PSDK compiles the step', !log.match?(/unknown|rror/) && $game_data[:conversations][:look].nodes.map(&:op).count(:stage_elsewhere) == 2)
puts log.lines.grep(/unknown|rror/) if log.match?(/unknown|rror/)

# ---- helpers ------------------------------------------------------------------------------------------------------------------------------------------------------
def dump(*things) = ENV['DUMP'] && puts("  dump: #{things.inspect}")
def centre = [$game_map.display_x + Game_Player::CENTER_X, $game_map.display_y + Game_Player::CENTER_Y]
alias new_game_before new_game
def new_game
  new_game_before
  gs = PFM.game_state
  gs.singleton_class.attr_accessor(:game_map, :game_player, :game_temp, :game_screen, :game_switches)
  gs.game_player = $game_player
  gs.game_map = $game_map
  gs.game_temp = $game_temp
  gs.game_screen = $game_screen
  gs.game_switches = $game_switches
  $env = PFM::Environment.new(gs)
  def $env.weather_switches = [0] * 6
  Yuki::FollowMe.dispose
  Yuki::FollowMe.init(:viewport)
  $game_switches[Yuki::Sw::FM_Enabled] = true
end
def go_in(x = 12, y = 12, direction = 2)
  enter(x, y, direction)
  $env.update_zone
  $game_map.autoplay_bgm? && $game_system.bgm_play($game_map.current_bgm)
  $signals = []
  World::Signals.subscribe(:'map.entered') { |s| $signals << s.type }
  World::Signals.subscribe(:'place.entered') { |s| $signals << s.type }
  World::Signals.subscribe(:'place.left') { |s| $signals << s.type }
end
# as in stage_driver.rb, but the baker may be walking about
def clean? = !World::Stage.active? && !World.elsewhere? && $game_map.events.each_value.none?(&:world_actor) && $game_player.world_actor.nil?
def join(*names) = capture { names.each { |name| World::Effects.run([{ 'kind' => 'companion', 'do' => 'join', 'who' => name.to_s }]) }; frames(400) }
def deep(value, seen = {}.compare_by_identity)
  case value
  when Hash then value.map { |k, v| [deep(k, seen), deep(v, seen)] }
  when Array then value.map { |v| deep(v, seen) }
  when Struct then [value.class.name, *value.to_a.map { |v| deep(v, seen) }]
  when nil, true, false, Numeric, String, Symbol then value.dup
  else
    return value.class.name if seen[value]

    seen[value] = true
    [value.class.name, *value.instance_variables.map { |name| [name, deep(value.instance_variable_get(name), seen)] }]
  end
end
# All that a save would keep, and what the engine knows about the story (not where the clock is)
def saved
  env = $env.instance_variables.reject { |name| name == :@game_state }.to_h { |name| [name, deep($env.instance_variable_get(name))] }
  { world: deep($world), switches: deep($game_switches.instance_variable_get(:@data) || $game_switches), variables: deep($game_variables.instance_variable_get(:@data) || 0), selfs: deep($game_self_switches), self_vars: deep($game_self_variables), env: env }
end
def look_of(one) = [one.id, one.x, one.y, one.z, one.direction, one.opacity, one.transparent, one.through, one.character_name, one.real_x, one.real_y]
def around = { map: $game_map, people: $game_map.events.each_value.map { |one| look_of(one) }, player: look_of($game_player), screen: [$game_map.display_x, $game_map.display_y], follows: Yuki::FollowMe.instance_variable_get(:@followers).map { |one| look_of(one.character) } }
def differences(a, b) = a.keys.reject { |key| a[key] == b[key] }
def here(map = $game_map) = map.events.each_value.reject { |e| (e.respond_to?(:away) && e.away) || e.transparent }.map { |e| e.is_a?(World::PlacedEvent) ? (e.world_event.character || :"#{e.placement.uid}") : :extra }
# Plays a scene; the block gets the number of the message that is open, once for each
def told(name, event = 0, limit = 6000)
  $said.clear
  known = 0
  play(name, event, limit) do
    next if $said.size == known

    known = $said.size
    yield known if block_given?
  end
end
World.trace = true

# ---- it is no visit ------------------------------------------------------------------------------------------------------------------------------------------------
go_in
before = [saved, around, deep($env.instance_variable_get(:@visited_zone))]
seen = nil
frames_taken = told(:look) do |n|
  seen = { map: $game_map.map_id, here: here, centre: centre.map { |v| v.fdiv(128) }, player: $game_player.transparent, known: $env.visited_zone?(2), zone: $env.current_zone, music: $game_system.playing_bgm&.name, asked: World.map_id, inside: $world.inside.dup } if n == 2
end
dump(seen, $log)
check('the other map is shown, with the people who are there at this moment, and the camera on the tile', frames_taken.positive? && seen[:map] == 13 && seen[:here].sort == %i[1 2 guard host mira].sort && seen[:centre] == [6, 6])
check('... the player is not there, and nobody else is missing because of them', seen[:player] && seen[:here].include?(:host))
check('... the light and the music are those of the place', seen[:zone] == 2 && seen[:music] == 'cellar')
check('... the place is not known for flying, the player is still where they are for every question', !seen[:known] && seen[:asked] == 12 && seen[:inside] == ['map012.a1'])
after = [saved, around]
check('nothing that is saved is different afterwards', before[0] == after[0])
differences(before[0], after[0]).each { |key| puts "  #{key}: #{(before[0][key].to_a - after[0][key].to_a).inspect[0, 400]} -> #{(after[0][key].to_a - before[0][key].to_a).inspect[0, 400]}" }
check('... no place was entered or left, no situation came true', $signals.empty? && !World::State.get(World::Registry.instance[3]))
check('the player stands on the same tile, on the same map, with everybody around as before', differences(before[1].reject { |k| k == :people }, after[1].reject { |k| k == :people }).empty? && $game_map.equal?(before[1][:map]) && clean?)
dump(before[1][:player], after[1][:player], before[1][:screen], after[1][:screen])
standing = ->(all) { all.reject { |one| one[0] == World::Places::CHARACTER_ID + 6 } } # the baker walks about, also before and after
check('... nobody has moved a pixel', standing.(before[1][:people]) == standing.(after[1][:people]))

# People of a map that is only waiting do not walk on
go_in
capture { frames(37) }
still = []
baker = who(:baker)
told(:look) { |n| still << [baker.x, baker.y, baker.real_x, baker.real_y] if n == 2 && still.empty? }
moved = []
$said.clear
play(:look) { moved << [baker.x, baker.y, baker.real_x, baker.real_y] if $game_map.map_id == 13 }
check('somebody who walks about stops where they are while the scene is somewhere else, also between two tiles', moved.size > 30 && moved.uniq.size == 1)

# ---- what is done there ----------------------------------------------------------------------------------------------------------------------------------------------
go_in
there = nil
told(:talk_there) { |n| there = [spot(who(:vex)), spot(who(:mira)), who(:mira).direction, $game_map.map_id] if n == 1 }
dump(there)
check('people there are directed as usual, somebody without a place comes in', there[0] == [7, 6] && there[3] == 13 && (there[1][0] - 7).abs + (there[1][1] - 6).abs == 1)
check('... none of them is on the player\'s map afterwards', who(:vex).nil? && who(:mira).nil? && clean? && !World.elsewhere?)
go_in
fine = told(:no_end)
check('without "back to the player" the scene goes back by itself at its end', fine.positive? && $game_map.map_id == 12 && spot($game_player) == [12, 12] && clean? && !World.elsewhere? && !$game_player.transparent)
go_in
met = nil
fine = told(:gone_on) { met = [$game_map.map_id, spot($game_player), $game_player.transparent, $world.happened['memory:map.entered:13'] || $world.happened['map.entered:13']] }
$env.update_zone
dump(fine, met, $signals, clean?)
check('"Go to" ends it: then the player is really there, and it is a visit', fine.positive? && met[0] == 13 && met[1] == [3, 7] && !met[2] && $signals.include?(:'map.entered') && $env.visited_zone?(2) && clean?)
go_in
fine = told(:go_home) { met = [$game_map.map_id, spot($game_player), spot(who(:doran)), $game_player.transparent] }
dump(fine, met, clean?, $signals)
check('... also to a place on the player\'s own map: people stand where the scene left them', fine.positive? && met == [12, [18, 9], [10, 12], false] && clean? && !$signals.include?(:'map.entered'))
go_in
seen = []
fine = told(:player_too) { |n| seen << [$game_player.transparent, centre.map { |v| v.fdiv(128) }, $game_map.map_id] }
check('no step finds the player there; "camera back" is back to the place', fine.positive? && seen[0] == [true, [6, 6], 13] && seen[1][0] == false && spot($game_player) == [12, 12] && $log.scan('player is not here').size == 3 && $log.include?('nothing to look at'))
dump(seen, $log.lines.grep(/Scene/))
go_in
fine = told(:nowhere)
check('without a place the step is left out, and so is the way back', fine.positive? && $said.size == 2 && $log.include?('"meanwhile" has no place') && $log.include?('is here already'))

# ---- to and fro -----------------------------------------------------------------------------------------------------------------------------------------------------
go_in
seen = {}
fine = told(:to_and_fro) { |n| seen[n] = [$game_map.map_id, spot(who(:host)), extras.size, spot(who(:doran)), spot(who(:vex))] }
dump(seen)
check('several places one after another, without going back between them', fine.positive? && seen.values.map(&:first) == [13, 15, 13, 12, 13])
check('... a map that is shown again is as the scene left it, extras too', seen[1][1] == [3, 7] && seen[3][1] == [3, 7] && seen[3][2] == 1)
check('... the player\'s own map as well', seen[4][3] == [9, 12] && seen[4][2].zero?)
check('... after "back to the player" too, until the scene is over', seen[5][1] == [3, 7] && seen[5][2] == 1 && clean?)
handles = World::Events.instance_variable_get(:@handles).size
listening = ->(all) { all.sum { |_, by| by.respond_to?(:values) ? by.values.flatten.size : Array(by).size } }
listeners = -> { World::Signals.instance_variables.sum { |name| (all = World::Signals.instance_variable_get(name)).is_a?(Hash) ? listening.(all) : 0 } }
count = listeners.call
5.times { told(:to_and_fro) }
check('... nobody of those maps listens to anything afterwards', listeners.call == count && World::Events.instance_variable_get(:@handles).size == handles)

# ---- another part of the same map -------------------------------------------------------------------------------------------------------------------------------------
go_in
join(:doran)
ahead = around
seen = {}
fine = told(:this_map) { |n| seen[n] = [here.include?(:doran), $game_player.transparent, centre.map { |v| v.fdiv(128) }, spot(who(:baker))] }
dump(seen)
check('another part of this map: the player and whoever is with them are not to be seen', fine.positive? && seen[1][0] == false && seen[1][1] && seen[1][2] == [26, 13])
check('... what is done there stays', seen[3][3] == [26, 12] && seen[3][0] && !seen[3][1])
check('... and they are back exactly where they were', spot($game_player) == ahead[:player][1, 2] && spot(who(:doran)) == ahead[:people].find { |one| one[0] == who(:doran).id }[1, 2] && who(:doran).companion.joined && $scene.spriteset.drawn.empty?)
go_in
seen = {}
fine = told(:waits) { |n| seen[n] = spot(who(:doran)) }
check('... who walks behind the player waits for them, and then walks on with them', fine.positive? && seen == { 1 => [12, 11], 2 => [14, 12] })
dump(seen)
go_in
fine = told(:this_and_that) { |n| seen[n] = [$game_map.map_id, spot(who(:baker)), $game_player.transparent] }
check('... also in between two looks at another map', fine.positive? && seen[1][0] == 13 && seen[2] == [12, [20, 13], true] && seen[3][0] == 13 && seen[4] == [12, [20, 13], false] && clean?)

# ---- the story goes on ------------------------------------------------------------------------------------------------------------------------------------------------------
go_in
first = saved
seen = {}
fine = told(:change) { |n| seen[n] = here }
check('what the scene changes counts: she is gone from the player\'s map, unseen, and nothing else is different', fine.positive? && World::State.get(World::Registry.instance[1]) && !here.include?(:lyra) && seen[2].exclude?(:lyra)) if [].respond_to?(:exclude?)
check('what the scene changes counts: she is gone from the player\'s map before it is seen again', fine.positive? && World::State.get(World::Registry.instance[1]) && !seen[2].include?(:lyra))
last = saved
check('... and nothing else is different', differences(first, last) - %i[world switches] == [] && last[:env] == first[:env])

go_in
seen = {}
fine = told(:join) { |n| seen[n] = [$world.companions.dup, who(:doran) && [spot(who(:doran)), who(:doran).companion&.joined], here] }
dump(seen)
check('somebody comes along meanwhile: they are behind the player when the player is seen again', fine.positive? && seen[1][0] == [:doran] && !seen[1][2].include?(:doran) && seen[2][1][1] && (seen[2][1][0][0] - 12).abs + (seen[2][1][0][1] - 12).abs == 1)
at_player = spot(who(:doran))
fine = told(:stay) { |n| seen[n] = [$world.companions.dup, spot(who(:doran))] }
dump(seen, at_player, who(:doran).companion)
check('... stays behind meanwhile: they stand where they were', fine.positive? && seen[1][0].empty? && seen[2][1] == at_player && who(:doran).companion.nil?)

# ---- with the player ---------------------------------------------------------------------------------------------------------------------------------------------------------
$follows = [Entity.new('241')]
go_in
join(:doran, :lyra)
capture do
  Input.held = 6
  frames(60)
  Input.held = nil
  frames(60)
end
pokemon = Yuki::FollowMe.get_follower(0)
line = -> { one = $game_player; names = []; names << one while (one = one.follower) && names.size < 9; names }
ahead = [around, line.call]
hidden = nil
fine = told(:look) { |n| hidden = [pokemon.transparent, here.include?(:doran), Yuki::FollowMe.get_follower(0).equal?(pokemon)] if n == 2 }
now = [around, line.call]
check('people and a Pokémon who come along are not seen meanwhile', fine.positive? && ahead[1].size == 3 && hidden == [true, false, true])
check('... and walk behind the player again, on their tiles, in their order', ahead[1].zip(now[1]).all? { |a, b| a.equal?(b) } && ahead[0][:follows] == now[0][:follows] && %i[doran lyra].all? { |name| look_of(who(name)) == ahead[0][:people].find { |one| one[0] == who(name).id } })
$follows = []

go_in
$game_player.instance_variable_set(:@state, :cycling)
$game_player.direction = 4
$game_player.instance_variable_set(:@on_acro_bike, true)
seen = kept = now = nil
told(:look) { |n| n == 1 ? kept = $game_player.world_keep : (n == 2 ? seen = $game_player.cycling? : now = $game_player.world_keep) }
counting = %i[@stop_count @wturn]
check('on a bicycle: still on it, looking the same way', seen == false && kept.except(*counting) == now.except(*counting) && $game_player.cycling?)
(kept.keys | now.keys).each { |k| puts "  #{k}: #{kept[k].inspect} -> #{now[k].inspect}" unless kept[k] == now[k] || counting.include?(k) }

# ---- music, weather, dark ---------------------------------------------------------------------------------------------------------------------------------------------------------
music = lambda do |name|
  go_in
  heard = []
  told(name) { heard << $game_system.playing_bgm&.name }
  heard
end
check('the music of the place, then what was played before, from where it was', music.(:music) == %w[cellar town] && $game_system.played.last == [:bgm, 'town', 1234])
check('... music the scene put on goes on over both', music.(:own_music) == %w[sad sad] && $game_system.played.count { |one| one[0] == :bgm } == 2)
check('... also when it was put on there', music.(:drama) == %w[drama drama])
check('... "the map\'s music" there: of the place, then of the player\'s map', music.(:map_music) == %w[cellar town])
check('the scene is over: what it put on is not its own any more', World::Scenes.music.empty?)
go_in
$game_screen.weather(0, 9, 0, psdk_weather: 4)
before = [$game_screen.weather_type, saved[:env]]
seen = nil
told(:outside) { |n| seen = [$game_screen.weather_type, $env.current_weather, $game_screen.instance_variable_get(:@weather_duration)] if n == 1 }
check('rain where it always rains, at once; then the weather that was', seen == [1, 1, 0] && [$game_screen.weather_type, saved[:env]] == before)
dump(seen, before, $game_screen.weather_type)

go_in
$game_screen.tones&.clear
tone_when_changed = []
dark = []
fine = told(:black) { dark << $game_screen.tone.to_a }
$game_screen.tones.each_cons(2) { |a, b| tone_when_changed << [a, b] }
check('through black: dark, the other map, light again; the same on the way back', fine.positive? && dark == [[0, 0, 0, 0]] * 2 && $game_screen.tones == [[[-255, -255, -255, 0], 30], [[0, 0, 0, 0], 30]] * 2 && $scene.spriteset.drawn == [13, 12])
check('... with the name of the place when that is wanted', $scene.spriteset.panels == [2])
go_in
$game_screen.tones&.clear
seen = []
told(:in_the_dark) { seen << [$game_map.map_id, $game_screen.tone.red] }
check('a screen that is dark already stays dark until the scene makes it light', seen == [[13, -255], [13, 0], [12, 0]])
go_in
told(:night) { seen = $game_screen.tone.to_a }
check('... and a colour the scene has given it comes back', seen == [-85, -85, -20, 0] && $game_screen.tone.to_a == [0, 0, 0, 0])

# ---- battles, scenes inside, breaking off --------------------------------------------------------------------------------------------------------------------------------------------
fight = lambda do |name, result|
  go_in
  seen = nil
  old = Interpreter.instance_method(:start_trainer_battle) if Interpreter.method_defined?(:start_trainer_battle) || Interpreter.private_method_defined?(:start_trainer_battle)
  Interpreter.class_eval { define_method(:start_trainer_battle) { |*| seen = [$game_map.map_id, $game_player.transparent, World.elsewhere?]; $fight = result } }
  $game_temp.singleton_class.attr_accessor(:battle_proc, :battle_can_lose)
  $said.clear
  fine = play(name) { $game_temp.battle_proc&.call($fight) if $fight; $fight = nil }
  Interpreter.define_method(:start_trainer_battle, old) if old
  [fine, seen]
end
class Object; private; def data_trainer(*) = Struct.new(:id).new(5); end
fine, seen = fight.(:fight, 0)
dump(fine, seen, $said, clean?, $log.lines.last(6))
check('a battle: the player is back before it begins', fine.positive? && seen == [12, false, false] && $said.size == 1 && clean?)
fine, seen = fight.(:lost, 2)
dump(fine, seen, clean?, $log.lines.last(6))
check('... lost, which ends everything: nothing is left of the other map', fine.positive? && !World.elsewhere? && $game_map.map_id == 12 && clean? && !$game_player.transparent)
go_in
$interrupt = true
Interpreter.class_eval { alias_method :say_before, :message; def message(*args) = $interrupt && $game_map.map_id == 13 ? raise('broken') : say_before(*args) }
broke = begin
  told(:look)
rescue StandardError => e
  e.message
end
Interpreter.class_eval { alias_method :message, :say_before }
check('something breaks in the middle: the player is back all the same', broke == 'broken' && $game_map.map_id == 12 && !World.elsewhere? && spot($game_player) == [12, 12] && !$game_player.transparent)
go_in
seen = []
fine = told(:outer) { seen << [$game_map.map_id, who(:host)&.direction] }
dump(fine, seen, clean?)
check('shown by a scene inside this one: it goes on there until this one goes back or ends', fine.positive? && seen == [[13, 2], [13, 8], [12, nil]] && clean?)
go_in
$answers = [0]
check('a question there works, though the player is not there', told(:question).positive? && $said.size == 3)

# ---- who is meant ----------------------------------------------------------------------------------------------------------------------------------------------------------------------
go_in
told(:nearest) { seen = $game_map.events.each_value.select { |e| e.is_a?(World::PlacedEvent) && e.world_event.character_type }.map { |e| spot(e) } }
check('"the nearest sailor" is the nearest to the place that is shown', seen == [[2, 2], [9, 5]])
go_in
doran = who(:doran)
seen = {}
fine = told(:this_one, doran.id) { |n| seen[n] = [who(:doran) && [spot(who(:doran)), who(:doran).direction], doran.direction] }
dump(seen, $log.lines.grep(/Scene/))
check('"this person": not there unless they appear there; themselves again on the player\'s map', fine.positive? && seen[1][0][0] == [5, 5] && seen[1][1] == 8 && !who(:doran).nil? && seen[2] == [[[5, 5], 6], 6] && $log.include?('this is not here'))

# ---- nothing starts by itself -----------------------------------------------------------------------------------------------------------------------------------------------------------
go_in
starts = []
auto = Game_Event.instance_method(:start)
Game_Event.define_method(:start) { starts << id; auto.bind_call(self) }
$game_player.moveto(12, 12)
capture { World::Elsewhere.show(World::JobsCompiler.destination({ 'map' => 13, 'x' => 6, 'y' => 6 }), $game_system.map_interpreter); frames(120) } # no scene runs: the wait before "Play from here"
check('on a map that is only shown no trainer sees the player, nobody barks or greets', starts.empty? && $said.empty? && $game_map.map_id == 13 && World::Barks.bubbles.empty?)
own = Game_Event.new(13, World::Stage.send(:extra_event, 5, 'x+auto', 'x', 2, 2, 2).tap { |one| one.pages[0].trigger = 4; one.pages[0].list = [] })
$game_map.events[5] = own
capture { own.refresh; frames(3) }
check('... no parallel process either', own.instance_variable_get(:@interpreter).nil? && starts.empty?)
capture { World::Elsewhere.back; frames(2) }
Game_Event.define_method(:start, auto)
check('... and the player is back', $game_map.map_id == 12 && spot($game_player) == [12, 12])

# ---- a save in the middle -----------------------------------------------------------------------------------------------------------------------------------------------------------------
go_in
check('the save hooks: first before the others, last behind them', GamePlay::Save::BEFORE_SAVE_HOOKS.keys.first == :world_elsewhere && GamePlay::Save::AFTER_SAVE_HOOKS.keys.last == :world_elsewhere)
written = nil
told(:look) do |n|
  next unless n == 2

  GamePlay::Save::BEFORE_SAVE_HOOKS.each_value(&:call)
  written = [$game_map.map_id, PFM.game_state.game_map.map_id, spot($game_player), $game_player.transparent, $env.current_zone]
  GamePlay::Save::AFTER_SAVE_HOOKS.each_value(&:call)
  written << $game_map.map_id << $game_player.transparent
end
dump(written, clean?)
check('a save written meanwhile has the player where they really are; the scene goes on there', written == [12, 12, [12, 12], false, 1, 13, true] && $game_map.map_id == 12 && !$game_player.transparent && clean?)

# ---- a new game ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------
go_in
$game_system.map_interpreter.setup([World::Events.command(9301, [:look]), World::Events.command(0, [])], 0)
capture { frames(60) }
was = World.elsewhere?
World::Scenes.forget
go_in
check('a new game while another map is shown: nothing of it is left', was && !World.elsewhere? && $game_map.map_id == 12 && told(:look).positive? && $said.size == 3)

if ARGV.include?('bench')
  go_in
  go = -> { World::Elsewhere.show(World::JobsCompiler.destination({ 'map' => 13, 'x' => 6, 'y' => 6 }), $game_system.map_interpreter); World::Elsewhere.back }
  World.trace = false
  t = Process.clock_gettime(Process::CLOCK_MONOTONIC)
  200.times { go.call }
  puts "INFO there and back, without files and pictures: #{((Process.clock_gettime(Process::CLOCK_MONOTONIC) - t) * 5).round(2)} ms"
  World.trace = true
end
# ---- skipped (H5.4) --------------------------------------------------------------------------------------------------------------------------------------------
enter(12, 12)
$visits = []
World::Signals.subscribe(:'map.entered') { |s| $visits << s.subject }
took = play(:skipped) do
  Input.define_singleton_method(:press?) { |key| key == :X && !World::Scenes.at_once } if $said.any?
end
Input.define_singleton_method(:press?) { |*| false }
capture { frames(20) }
check('skipped: the player is where they walked to, on their own map, nothing was a visit, what changed has changed', took.positive? && $game_map.map_id == 12 && spot($game_player) == [12, 14] && $visits.empty? && World::State.get(World::Registry.instance[1]) == true && spot(who(:doran)) == [9, 12] && !World.elsewhere? && !$game_player.transparent && $said.size == 1 && clean?)

studio = ARGV[3] && File.join(__dir__, 'elsewhere_studio.rb')
load studio if studio && File.exist?(studio)
puts $fails.zero? ? 'All tests of showing somewhere else passed' : "#{$fails} failure(s)"
exit($fails.zero? ? 0 : 1)
