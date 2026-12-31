# Crowds (Habitat H3.4): PSDK's own characters, player and map on small text maps (engine_harness.rb). Who is there and how many, where they stand, coming and going
# in front of the player, saves, borders, scenes, a player who walks through; last: what Studio saved and drew (custom/tests/map/crowds.mjs), speed.
# Usage: ruby world_crowds_test.rb <PSDK scripts folder> <empty work folder> [bench] [Studio export folder]
require 'fileutils'
HARNESS_DIR = ARGV[0]
require_relative 'stage_driver'
srand(11)
class FakeSystem
  attr_accessor :playing_bgm, :playing_bgs
end
module Audio; def self.bgm_position = 0; end
put('worldStates/v', klass: 'StateGroup', id: 1, dbSymbol: 'v', path: '', description: '', entries: [flags(1), flags(2), flags(3)])
%w[sailor shopper kid].each_with_index do |name, i|
  put("characterTypes/#{name}", klass: 'CharacterType', id: i + 1, dbSymbol: name, csvFileId: 720_000 + i, sprites: ["#{name}_a", "#{name}_b"], lines: [{ key: 1, kind: 'talk', text: 1 }])
  $file_texts[720_000 + i] = { 0 => name.capitalize, 1 => "I am a #{name}." }
end
put('characters/coral', klass: 'Character', id: 1, dbSymbol: 'coral', csvFileId: 700_001, sprite: 'npc_coral', lines: [], places: [{ key: 'p1', map: 12, x: 12, y: 6, direction: 2 }])
mix = [{ type: '@sailor', share: 3 }, { type: '@shopper', share: 2 }, { type: '@kid', share: 1 }]
crowd = ->(numbers, **more) { { people: mix, numbers: numbers, does: 'stroll', pace: 'walk' }.merge(more) }
number = ->(count, condition = nil) { { count: count, when: condition } }
area = ->(key, rect, made) { { key: key, name: key, rects: [%i[x y w h].zip(rect).to_h], crowd: made } }
places = ->(id, areas, list = []) { put("eventPlacements/map0#{id}", { klass: 'EventPlacements', id: id, dbSymbol: "map0#{id}", mapId: id, csvFileId: 740_000 + id, nextUid: 90, placements: list, areas: areas }) }
door = ->(uid, x, y) { { uid: uid, x: x, y: y, direction: 2, behaviours: [{ kind: 'door', to: { map: 13, x: 6, y: 6, direction: 2 } }] } }
places.(12, [area.('a1', [2, 2, 26, 16], crowd.([number.(4, is(1)), number.(0, is(2)), number.(12)]))], [door.(1, 8, 1), { uid: 2, x: 20, y: 9, direction: 4, who: '@kid' }])
places.(13, [area.('a1', [1, 1, 10, 8], crowd.([number.(9)], does: 'stand')), area.('a2', [1, 1, 3, 3], crowd.([number.(40)], people: [{ type: '@kid', share: 1 }])),
             area.('a3', [1, 1, 3, 3], crowd.([number.(5)], people: [{ type: '@nobody', share: 1 }])), area.('a4', [1, 1, 3, 3], { people: [], numbers: [number.(3)] })])
places.(14, [area.('a1', [1, 1, 22, 8], crowd.([number.(10)], does: 'both'))])
places.(18, [area.('a1', [8, 2, 8, 10], crowd.([number.(8)]))])
places.(19, [area.('a7', [0, 2, 9, 10], crowd.([number.(14)]))])
$ground[12] = ['#' * 30, *Array.new(18) { "##{'.' * 28}#" }, '#' * 30]
(3..5).each { |y| $ground[12][y] = "##{'.' * 20}###.#{'.' * 4}#" } # a stall
$ground[12][12] = "#..#####{'.' * 21}#"
$ground[12][13] = "#..#...#{'.' * 21}#" # a closed yard inside the area
$ground[12][14] = $ground[12][12]
$ground[13] = ['############', *Array.new(8) { "##{'.' * 10}#" }, '############']
$ground[14] = ['#' * 24, *Array.new(8) { "##{'.' * 22}#" }, '#' * 24]
$ground[18] = Array.new(14) { |y| y.zero? || y == 13 ? '#' * 16 : "##{'.' * 15}" }
$ground[19] = $ground[18].map(&:reverse)
scenes = 0
scene = ->(name, blocks, **more) { put("conversations/#{name}", { klass: 'Conversation', id: scenes += 1, dbSymbol: name, csvFileId: 600_000, character: '', blocks: blocks }.merge(more)) }
scene.('calls', [walk('@sailor', by('player')), say])
$file_texts[600_000] = { 1 => 'Words.' }
log = compile
check('compiles; a crowd of nobody is none', !log.match?(/undefined|NoMethod/) && $game_data[:event_placements][:map013].zones.map { |zone| zone.crowd.nil? } == [false, false, false, true])

def flag(uid, value = true) = (World::State.set(uid, value))
def members(map = nil) = $game_map.events.each_value.select { |event| event.is_a?(World::PlacedEvent) && event.placement.crowd && (map.nil? || event.original_map == map) }
def here(map = nil) = members(map).reject(&:away)
def solid?(x, y) = $ground[$game_map.map_id][y][x] == '#'
def types(people) = people.map { |one| one.world_event.character_type }.tally
# Where the mix begins is drawn for each visit, so it can be one person off for a type (4 of 6 sailors, 4 shoppers, 2 kids: 1 sailor, 2 shoppers, 1 kid), never more
SHARES = { sailor: 3 / 6.0, shopper: 2 / 6.0, kid: 1 / 6.0 }.freeze
def in_the_mix?(types) = SHARES.all? { |type, share| (types.fetch(type, 0) - types.values.sum * share).abs < 1.001 }
def seen? = here.select { |one| World::Places.on_screen?(one.x, one.y) }
def look_away = $game_map.display_x = 128 * 200
def picture = members.map { |one| [one.id, spot(one), one.direction, one.world_event.character_type, one.away] }

# ---- who is there -------------------------------------------------------------------------------------------------------------------------------
visits = Array.new(40) { enter(3, 17); here.map { |one| [spot(one), one.world_event.character_type] } }
check('as many as the number says', visits.map(&:size).uniq == [12])
check('in the mix that was asked for: 6 sailors, 4 shoppers, 2 kids, now and then one of them another', begin
  mixes = visits.map { |people| people.map(&:last).tally }
  mixes.all? { |types| in_the_mix?(types) } && mixes.count({ sailor: 6, shopper: 4, kid: 2 }) > 30
end)
check('other people at other places on each visit', visits.map(&:sort).uniq.size == 40)
tiles = visits.flat_map { |people| people.map(&:first) }
check('nobody in a wall, two on one tile, or in the closed yard', tiles.none? { |x, y| solid?(x, y) || (y == 13 && x.between?(4, 6)) } && visits.all? { |people| people.map(&:first).uniq.size == 12 })
check('nobody in front of the door, on somebody who is placed there, or right in front of them', (tiles & [[8, 2], [12, 6], [12, 7], [20, 9], [19, 9]]).empty? && tiles.uniq.size > 150)
enter(3, 17)
check('each type in its own pictures', here.map(&:character_name).uniq.sort == %w[kid_a kid_b sailor_a sailor_b shopper_a shopper_b])
start = here.map { |one| spot(one) }
moved = Hash.new { |all, one| all[one] = [] }
2400.times { frame; here.each { |one| moved[one] << spot(one) } }
check('they stroll, inside the area and never through walls', moved.values.count { |way| way.uniq.size > 3 } == 12 && moved.values.flatten(1).uniq.all? { |x, y| x.between?(2, 27) && y.between?(2, 17) && !solid?(x, y) } && start.size == 12)

# ---- another number ----------------------------------------------------------------------------------------------------------------------------------
enter(14, 10)
$game_player.moveto(14, 10)
flag(1)
first = here.size
counts = []
gone_at = []
leaving = here.to_h { |one| [one, spot(one)] }
2400.times do
  frame
  counts << here.size
  leaving.each_key.to_a.each { |one| (gone_at << [leaving[one], World::Places.on_screen?(*leaving[one])]; leaving.delete(one)) if one.away }
  leaving.each_key { |one| leaving[one] = spot(one) }
end
check("fewer: they leave one after the other (#{counts.chunk_while { |a, b| a == b }.map(&:first).join(' ')})", first == 12 && counts.last == 4 && counts.each_cons(2).all? { |a, b| a - b <= 2 && b <= a } && counts.index(4) > 300)
check('... by walking out of the picture, not by being gone before the eyes of the player', gone_at.size == 8 && gone_at.none?(&:last))
check("the four who stay are the same mix (#{types(here)})", in_the_mix?(types(here)))
flag(1, false)
came = []
known = here
2400.times { frame; (here - known).each { |one| came << World::Places.on_screen?(one.x, one.y) }; known = here }
check("more: they walk into the picture (#{here.size})", here.size == 12 && came.size == 8 && came.count(true) <= 1 && known.none? { |one| solid?(one.x, one.y) })
flag(1)
look_away
frames(40)
hidden = here.size
check('nobody looks: they are gone at once, as far as the count goes one by one', hidden >= 4 && begin
  World::Signals.emit(:'battle.won', :joey)
  here.size == 4
end)
flag(2)
flag(1, false)
$game_screen.start_tone_change(Tone.new(-255, -255, -255), 0)
frames(3)
check('behind a dark screen all at once, also down to nobody', here.empty?)
enter(14, 10)
check('a talk: they say what their type says, and count as the type in Memory', begin
  one = here.first
  $game_player.moveto(one.x, one.y + 1)
  $game_player.direction = 8
  one.start
  until_done = 0
  (frame; until_done += 1) until $said.any? || until_done > 200
  200.times { frame }
  type = one.world_event.character_type
  $said.size == 1 && $said[0].end_with?("I am a #{type}.") && $world.happened["type.talked:#{type}"] == 1
end)

# ---- saves --------------------------------------------------------------------------------------------------------------------------------------------
enter(14, 10)
frames(600)
saved = $game_map.events.to_h { |id, event| [id, [event.x, event.y, event.z, event.direction, 0]] }
before = picture
world = Marshal.load(Marshal.dump($world))
seed = $world.crowd_visit
capture { World::Places.reset!; $game_map.events.clear; World::Places.install($game_map, saved, nil) }
check('a loaded game: the same people where they were', picture.map { |one| one.values_at(0, 1, 3, 4) } == before.map { |one| one.values_at(0, 1, 3, 4) } && world.crowd_visit == seed && !seed.nil?)
$world.crowd_visit = nil
capture { World::Places.reset!; $game_map.events.clear; World::Places.install($game_map, {}, nil) }
check('a game saved before there were crowds', here.size == 12 && $world.crowd_visit)

# ---- standing about, too many, both -----------------------------------------------------------------------------------------------------------------------
together = Array.new(20) do
  enter(5, 7, 2, 13)
  people = here.select { |one| one.placement.crowd.crowd.zone.key == 'a1' }
  people.count { |one| people.any? { |other| (one.x - other.x).abs + (one.y - other.y).abs == 1 && World::Paths::STEP[one.direction] == [other.x - one.x, other.y - one.y] } }
end
check("who stands about often stands with another and looks at them (#{together.sum / 20.0} of 9)", together.sum / 20.0 > 2.5)
stands = one = nil
until one # somebody with room on all sides, away from the strollers of a2 (they would take the tile of whoever made way)
  enter(9, 7, 2, 13)
  stands = here.select { |other| other.placement.crowd.crowd.zone.key == 'a1' }
  one = stands.find do |other|
    (other.x > 5 || other.y > 5) && [2, 4, 6, 8].count { |way| !solid?(other.x + World::Paths::STEP[way][0], other.y + World::Paths::STEP[way][1]) } == 4 && members.none? { |m| spot(m) == [other.x, other.y + 1] }
  end
end
from = stands.to_h { |other| [other, spot(other)] }
looks = Hash.new { |all, other| all[other] = [] }
3000.times { frame; stands.each { |other| looks[other] << other.direction } }
# whoever stands beside another looks at them most of the time, so not all of the nine have looked elsewhere by then
check('they stay where they are and look about', stands.all? { |other| spot(other) == from[other] } && stands.count { |other| looks[other].uniq.size > 1 } > 4)
$game_player.moveto(one.x, one.y + 1)
$game_player.direction = 8
hold = ->(direction) { Input.held = direction }
hold.(8)
gone = 200.times.find { frame; spot($game_player) != [from[one][0], from[one][1] + 1] }
hold.(nil)
$game_player.moveto(10, 8)
600.times { frame }
check('one makes way when the player pushes, and goes back', gone && spot(one) == from[one])
packed = here.select { |other| other.placement.crowd.crowd.zone.key == 'a2' }
check("more than there is room for: as many as fit, none on another (#{packed.size})", packed.size.between?(1, 9) && here.map { |other| spot(other) }.then { |all| all.uniq.size >= all.size - packed.size })
check('a type that is gone: no crowd, no crash', members.none? { |other| other.placement.crowd.crowd.zone.key == 'a3' })
enter(12, 8, 2, 14)
check('"both": some stroll, some stand', here.map { |other| other.placement.activity[:kind] }.tally.then { |all| all[:stroll] >= 4 && all[:linger] >= 4 })

# ---- a scene -----------------------------------------------------------------------------------------------------------------------------------------------
enter(14, 10)
nearest = here.select { |other| other.world_event.character_type == :sailor }.min_by { |other| (other.x - 14).abs + (other.y - 10).abs }
play(:calls)
check('"the nearest sailor" of a scene is one of the crowd', (nearest.x - 14).abs + (nearest.y - 10).abs == 1 && !World::Stage.active? && here.none?(&:world_actor))
look_away
frames(400)
check('... who then strolls on', World::Routines.people.any? { |routine| routine.event.equal?(nearest) && routine.moves? })
World::ScenePlay.ask({ 'name' => 'calls', 'who' => 'map012.a1#@kid', 'nextTo' => 'map012.a1#@kid' })
place = World::ScenePlay.place
kid = World::ScenePlay.person_on_map('map012.a1#@kid')
check('"Play this scene" with one of a crowd: beside the middle of it, then beside a kid of it (not the one placed there)', place && place['map'] == 12 && place['x'].between?(6, 24) && place['y'].between?(4, 15) &&
      kid.placement.crowd && kid.world_event.character_type == :kid && World::ScenePlay.identity('map012.a1#@kid') == [nil, :kid])
World::ScenePlay.ask(nil)
seed = $world.crowd_visit
crowds = World::Crowds.crowds
people = here
World::Elsewhere.show({ map: 13, x: 5, y: 5, direction: 0 }, $game_system.map_interpreter)
other_map = here.size
number = World::Crowds.crowds.size
World::Elsewhere.back
World::Elsewhere.close
check('a map a scene shows meanwhile has its crowd, and here it is the same people afterwards', other_map > 9 && number == 3 && $world.crowd_visit == seed && World::Crowds.crowds.equal?(crowds) && here == people)

# ---- side by side: map 19 lies to the east of map 18 ----------------------------------------------------------------------------------------------------------
Beside = Struct.new(:map_id, :offset_x, :offset_y, :side, :map) do
  def x_range = side == :self ? (0...16) : (-offset_x...(16 - offset_x))
  def y_range = 0...14
end
tiles_of = ->(id) { Tiles.new(16, 14, Ground.new($ground[id]), 1, {}) }
west = -> { [Beside.new(18, 0, 0, :self, tiles_of.(18)), Beside.new(19, -16, 0, :east, tiles_of.(19))] }
east = -> { [Beside.new(19, 0, 0, :self, tiles_of.(19)), Beside.new(18, 16, 0, :west, tiles_of.(18))] }
Yuki::MapLinker.map_datas = west.call
Yuki::MapLinker.define_singleton_method(:passable?) { |x, y, *| (rows = $ground[x.between?(0, 15) ? $game_map.map_id : 37 - $game_map.map_id]) && ![nil, '#'].include?(rows[y] && rows[y][x % 16]) }
enter(13, 7, 6, 18)
over = here(19)
check("the crowd behind the border is seen from here (#{over.size})", over.size.between?(6, 14) && over.all? { |one| one.x >= 16 && one.id >= World::Places::LINKED_ID } && here(18).size == 8)
frames(200)
was = here.to_h { |one| [[one.original_map, one.original_id], [one.x, one.world_event.character_type]] }
World::Places.define_singleton_method(:walked_over?) { |_| true }
$game_temp.player_transferring = true
$game_temp.player_new_map_id = 19
$game_temp.player_new_x = 0
$game_temp.player_new_y = 7
$game_temp.player_new_direction = 6
setup = Game_Map.instance_method(:world_setup)
Game_Map.define_method(:world_setup) { |id| setup.bind(self).call(id).tap { Yuki::MapLinker.map_datas = east.call } }
frame
now = here.to_h { |one| [[one.original_map, one.original_id], [one.x, one.world_event.character_type]] }
both = was.keys & now.keys
check("over the border: nobody jumps or becomes another (#{both.size} of #{was.size})", both.size >= was.size * 0.7 && both.all? { |key| (was[key][0] - 16 - now[key][0]).abs <= 1 && was[key][1] == now[key][1] } && here(19).size == 14)
Game_Map.define_method(:world_setup, setup)
World::Places.singleton_class.send(:remove_method, :walked_over?)
Kernel.load(File.join(HARNESS_DIR, '4_Systems_810_World_Places.rb'))
World::Places.reset!
Yuki::MapLinker.map_datas = nil

# ---- the player goes through a dense crowd ----------------------------------------------------------------------------------------------------------------------
stuck = []
12.times do |n|
  random = Random.new(n)
  zone = $game_data[:event_placements][:map014].zones[0]
  zone.crowd = zone.crowd.merge(numbers: [[60, nil]], does: %i[stroll stand both][n % 3])
  enter(1, 1, 2, 14)
  free = (1..22).to_a.product((1..8).to_a)
  goal = way = nil
  waits = 0
  2500.times do
    goal = free.sample(random: random) if goal.nil? || spot($game_player) == goal
    if $game_player.movable?
      events = $game_map.events
      $game_map.instance_variable_set(:@events, {})
      way = World::Paths.now($game_player, World::Paths::Tiles.new([goal])).way
      $game_map.instance_variable_set(:@events, events)
      hold.(way&.first&.last)
      goal = nil if way.nil? || way.empty?
    end
    frame
    waits = $game_player.moving? ? 0 : waits + 1
    stuck << "#{n}: at #{spot($game_player)}" if waits == 400
    here.each { |one| stuck << "#{n}: in a wall #{spot(one)}" if solid?(one.x, one.y) }
  end
  hold.(nil)
end
puts stuck.first(5)
check('60 people on 176 tiles: the player gets through them everywhere', stuck.empty?)

if ARGV.include?('bench')
  zone = $game_data[:event_placements][:map012].zones[0]
  zone.crowd = zone.crowd.merge(numbers: [[100, is(1).transform_keys(&:to_s)], [100, nil]])
  started = Process.clock_gettime(Process::CLOCK_MONOTONIC)
  enter(14, 10)
  made = (Process.clock_gettime(Process::CLOCK_MONOTONIC) - started) * 1000
  frames(100)
  times = Array.new(2000) { World::Paths.new_frame; from = Process.clock_gettime(Process::CLOCK_MONOTONIC); World::Routines.frame; World::Places.update; took = (Process.clock_gettime(Process::CLOCK_MONOTONIC) - from) * 1000; $game_map.update; took }.sort
  check(format('a crowd of 100: map made in %.0f ms; %.2f ms a frame on average, 99 of 100 frames below %.2f ms', made, times.sum / times.size, times[1980]), times.sum / times.size < 1.5 && times[1980] < 5)
end
# ---- what Studio saved ------------------------------------------------------------------------------------------------------------------------------------------------
if ARGV[3] && File.exist?("#{ARGV[3]}-crowds/Data") then require_relative 'crowds_studio'
else puts 'SKIP the crowds Studio saved (run custom/tests/map/crowds.mjs first)'
end

puts($fails.zero? ? 'ALL PASS' : "#{$fails} FAILED")
exit($fails.zero? ? 0 : 1)
