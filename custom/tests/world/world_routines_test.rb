# What people do where they are, and walking to the next place (Habitat H3.1). PSDK's own characters, player and map on small text maps
# (engine_harness.rb). Last: what Studio saved on the map view (custom/tests/map/routines.mjs), random grounds with a player who walks about, speed.
# Usage: ruby world_routines_test.rb <PSDK scripts folder> <empty work folder> [bench] [Studio export folder]
require 'fileutils'
HARNESS_DIR = ARGV[0]
require_relative 'stage_driver'
srand(7)
class FakeSystem
  attr_accessor :playing_bgm, :playing_bgs
end
module Audio; def self.bgm_position = 0; end
# ---- Studio data --------------------------------------------------------------------------------------------------------------------------
put('worldStates/v', klass: 'StateGroup', id: 1, dbSymbol: 'v', path: '', description: '', entries: [flags(1), flags(2), flags(3), flags(4)])
person = ->(id, name, places, **more) { put("characters/#{name}", { klass: 'Character', id: id, dbSymbol: name, csvFileId: 700_000 + id, sprite: "npc_#{name}", lines: [{ key: 1, kind: 'talk', text: 1 }], places: places }.merge(more)) }
sits = { picture: 'sits.png', direction: 8, column: 2, motion: 'still' }
mends = { picture: 'mends.png', direction: 0, column: 1, motion: 'loop', seconds: 1 }
stop = ->(key, x, y, **more) { { key: key, x: x, y: y, direction: 0, stay: [1, 1] }.merge(more) }
home = ->(**more) { { key: 'home', home: true, x: 0, y: 0, direction: 0, stay: [1, 1] }.merge(more) }
round = [home.(pose: mends), stop.('b', 12, 3, direction: 8, stay: [2, 2]), stop.('c', 12, 8, spot: 'bench', pose: sits, direction: 4)]
person.(1, 'hemlock', [{ key: 'p1', map: 12, x: 4, y: 3, direction: 2, activity: { kind: 'round', stops: round, order: 'again', pace: 'walk' } }])
person.(2, 'tomas', [{ key: 'far', map: 13, x: 2, y: 2, when: is(4) }, { key: 'pier', map: 12, x: 16, y: 10, direction: 6, when: is(1) }, { key: 'inn', map: 12, x: 16, y: 12, direction: 8, when: is(2), comes: 'unseen' },
                     { key: 'home', map: 12, x: 10, y: 12, direction: 2 }])
person.(3, 'mira', [{ key: 'p1', map: 13, x: 5, y: 5, direction: 2, when: is(1), activity: { kind: 'stroll', within: 2 } }, { key: 'p2', map: 13, x: 1, y: 8, direction: 2, activity: { kind: 'pose', pose: sits } }])
put('characterTypes/sailor', klass: 'CharacterType', id: 1, dbSymbol: 'sailor', csvFileId: 720_000, sprites: %w[sailor], lines: [{ key: 1, kind: 'talk', text: 1 }])
sailor = ->(uid, x, y, **more) { { uid: uid, x: x, y: y, direction: 2, who: '@sailor' }.merge(more) }
places = ->(id, list, **more) { put("eventPlacements/map0#{id}", { klass: 'EventPlacements', id: id, dbSymbol: "map0#{id}", mapId: id, csvFileId: 740_000 + id, nextUid: 90, placements: list }.merge(more)) }
door = ->(uid, x, y, direction = 2) { { uid: uid, x: x, y: y, direction: direction, behaviours: [{ kind: 'door', to: { map: 13, x: 6, y: 6, direction: 2 } }] } }
places.(12, [], spots: [{ key: 'bench', name: 'bench', x: 14, y: 8, direction: 2 }])
places.(13, [])
# a yard with an area beside a door
places.(14, [sailor.(1, 5, 4, activity: { kind: 'stroll', area: 'a1', pace: 'walk' }), door.(2, 6, 2)], areas: [{ key: 'a1', name: 'yard', rects: [{ x: 4, y: 3, w: 5, h: 3 }] }])
# a corridor one tile wide, somebody who goes up and down in it, and somebody who stands in it
places.(15, [sailor.(1, 1, 1, activity: { kind: 'round', stops: [home.(stay: [0, 0]), stop.('b', 12, 1, stay: [0, 0])], order: 'back', pace: 'walk' })])
places.(16, [sailor.(1, 1, 1, activity: { kind: 'round', stops: [home.(stay: [0, 0]), stop.('b', 12, 1, stay: [0, 0])], order: 'back', pace: 'walk' }), sailor.(2, 6, 1)])
# an open field; trainers, stops nobody gets to, orders
places.(17, [sailor.(1, 3, 3, activity: { kind: 'round', stops: [home.(stay: [0, 0]), stop.('b', 9, 3), stop.('wall', 13, 1), stop.('c', 9, 7)], order: 'back', pace: 'run' }),
             sailor.(2, 3, 10, activity: { kind: 'round', stops: [home.(stay: [0, 0]), stop.('b', 9, 10, stay: [0, 0])], order: 'again', pace: 'slow' }, behaviours: [{ kind: 'trainer', trainer: 'joey', sight: 3 }]),
             sailor.(3, 14, 10, activity: { kind: 'round', stops: [home.(stay: [0, 0]), *(0..3).map { |i| stop.("s#{i}", 10 + i, 12, stay: [0, 0]) }], order: 'any', pace: 'run' }),
             sailor.(4, 1, 12, activity: { kind: 'dance' }), sailor.(5, 2, 12, activity: { kind: 'round', stops: [] })])
# side by side
places.(18, [])
places.(19, [sailor.(1, 3, 4, activity: { kind: 'round', stops: [home.(stay: [0.3, 0.3]), stop.('b', 9, 4, stay: [0.3, 0.3]), stop.('c', 9, 9, stay: [0.3, 0.3])], order: 'again', pace: 'walk' })])

$ground[12] = ['####################', *Array.new(14) { "#{'#'}#{'.' * 18}#" }, '####################']
$ground[12][5] = '#.....########.....#'
$ground[13] = ['############', *Array.new(8) { "##{'.' * 10}#" }, '############']
$ground[14] = ['##########', '##########', '####.#.###', '#........#', '#........#', '#........#', '#........#', '##########']
$ground[15] = ['##############', '#............#', '##############']
$ground[16] = $ground[15]
$ground[17] = ['################', '#...........#.##', '#...........####', *Array.new(10) { "##{'.' * 14}#" }, '################']
$ground[18] = Array.new(14) { |y| y.zero? || y == 13 ? '#' * 16 : "##{'.' * 15}" }
$ground[19] = $ground[18].map(&:reverse)
scenes = 0
scene = ->(name, blocks, **more) { put("conversations/#{name}", { klass: 'Conversation', id: scenes += 1, dbSymbol: name, csvFileId: 600_000, character: '', blocks: blocks }.merge(more)) }
scene.('talk', [say, say])
scene.('sends', [say, block('effects', effects: [set(1)]), say])
scene.('takes', [walk('tomas', at(4, 13)), say])
scene.('takes_and_sends', [walk('tomas', at(4, 13)), block('effects', effects: [set(1)]), say])
scene.('borrows', [turn('hemlock', { direction: 6 }), block('wait', seconds: 3), say])
scene.('elsewhere', [block('elsewhere', do: 'show', to: { map: 13, x: 5, y: 5, direction: 0, door: 0, spot: '' }, seconds: 0), block('wait', seconds: 5), block('elsewhere', do: 'back', seconds: 0), say])
$file_texts[600_000] = { 1 => 'Words.' }
$file_texts[720_000] = { 0 => 'Sailor' }
log = compile
check('Studio2PSDK compiles what they do; what it does not know is told and left out', log.include?('dance') && !log.match?(/undefined|NoMethod/) && $game_data[:event_placements][:map017].placements.last(2).none?(&:activity) &&
      $game_data[:world_characters][:hemlock].places[0].activity[:stops].size == 3)

def flag(uid, value = true) = (World::State.set(uid, value))
def sailor(uid) = $game_map.events[World::Events::BASE_ID + uid]
def solid?(x, y) = $ground[$game_map.map_id][y][x] == '#'
def hold(direction) = (Input.held = direction)
def until_true(limit = 6000)
  limit.times { |i| return i if yield; frame }
  -1
end
# ---- a round -------------------------------------------------------------------------------------------------------------------------------
stops = { [4, 3] => :home, [12, 3] => :b, [14, 8] => :c }
starts = Array.new(40) { enter(10, 13); spot(who(:hemlock)) }
check('when the player comes they are at any one of the stops', starts.uniq.sort == stops.keys.sort)
enter(10, 13)
hemlock = who(:hemlock)
seen = []
looks = Hash.new { |all, key| all[key] = [] }
2400.times { frame; at = spot(hemlock); seen << at; looks[at] << [hemlock.character_name, hemlock.direction, hemlock.pattern] if stops[at] && !hemlock.moving? }
order = seen.chunk_while { |a, b| a == b }.select { |part| part.size > 30 }.map { |part| stops[part.first] }
check("they go from stop to stop, in order, again and again (#{order.first(5).join(' ')})", order.size > 4 && order.each_cons(2).all? { |a, b| { home: :b, b: :c, c: :home }[a] == b })
check('one step at a time, only on free ground', seen.uniq.none? { |x, y| solid?(x, y) } && seen.each_cons(2).all? { |a, b| (a[0] - b[0]).abs + (a[1] - b[1]).abs <= 1 })
check('a stop on a spot is where the spot is; they sit there, in the picture they were given', looks[[14, 8]].count(['sits', 8, 1]) > 55)
check('at home they look as the place says and mend nets, which moves', looks[[4, 3]].map { |one| one[0] }.include?('mends') && looks[[4, 3]].select { |one| one[0] == 'mends' }.map(&:last).uniq.sort == [0, 1, 2, 3] && looks[[4, 3]].select { |one| one[0] == 'mends' }.all? { |one| one[1] == 2 })
check('they walk in their own picture', seen.size == 2400 && looks[[12, 3]].all? { |one| one[0] == 'npc_hemlock' } && looks[[12, 3]].last[1] == 8)

# a talk
until_true { hemlock.moving? }
$game_player.moveto(hemlock.x, hemlock.y + 1)
$game_player.direction = 8
hemlock.start
frames(3)
stood = spot(hemlock)
told = capture { frames(30) }
still = spot(hemlock) == stood && hemlock.direction == 2
until_true { !$game_system.map_interpreter.running? }
$game_player.moveto(10, 13)
check('talked to in mid-walk they stop, turn, talk, and go on', $said.last == 'Text' || (still && until_true(200) { spot(hemlock) != stood } >= 0))
# a scene with them that does not move them
until_true { spot(hemlock) == [14, 8] && hemlock.character_name == 'sits' }
turned = []
play(:borrows) { turned << [spot(hemlock), hemlock.character_name] }
check('a scene that turns somebody who sits: they keep sitting and nothing else moves them', turned.uniq == [[[14, 8], 'sits']] && clean?)
check('... afterwards the round goes on, in their own picture', until_true(400) { spot(hemlock) == [13, 8] || spot(hemlock) == [14, 7] } >= 0 && hemlock.character_name == 'npc_hemlock')
enter(10, 13)
capture { $game_map.setup(12) }
check('a map set up again makes them anew', who(:hemlock) && World::Routines.people.size >= 1 && World::Routines.people.none? { |one| !$game_map.events.value?(one.event) })

# ---- orders, stops nobody gets to, trainers --------------------------------------------------------------------------------------------
enter(7, 13, 2, 17)
one, trainer, any = [1, 2, 3].map { |uid| sailor(uid) }
visits = { one => [], any => [] }
facing = []
last = {}
3600.times do
  frame
  visits.each_key { |event| (visits[event] << spot(event); last[event] = spot(event)) if !event.moving? && spot(event) != last[event] }
  facing << trainer.direction if trainer.moving?
end
targets = visits[one].select { |tile| [[3, 3], [9, 3], [9, 7]].include?(tile) }.chunk_while { |a, b| a == b }.map(&:first)
check("back the same way, and a stop in a walled room is left out (#{targets.first(6)})", targets.size > 8 && targets.each_cons(3).all? { |a, b, c| b != [9, 3] ? a == c : a != c })
check('any stop next: all of them are visited, never twice the same', visits[any].uniq.count { |x, y| y == 12 && x.between?(10, 13) } == 4 && visits[any].include?([14, 10]))
check('a trainer who goes round looks along his way: he sees the player there', facing.uniq.sort == [4, 6] && begin
  until_true { !trainer.moving? && trainer.direction == 6 && trainer.x < 6 }
  $game_player.moveto(trainer.x + 2, 10)
  World::Jobs.sees?(trainer, 3)
end)

saved = { sailor(1).id => [6, 3, 1, 6, 0] }
capture { World::Places.reset!; $game_map.events.clear; World::Places.install($game_map, saved, nil) }
one = sailor(1)
check('a loaded game: they are where they were, and go on from the nearest stop', spot(one) == [6, 3] && until_true(200) { spot(one) == [3, 3] || spot(one) == [9, 3] }.positive?)

# going on from where they were, and no stop can be got to from there (P2 fix 1: the game crashed when they had never stayed anywhere yet)
enter(7, 13, 2, 17)
shut_in = sailor(2)
shut_in.moveto(13, 1)
World.trace = true
told = capture do
  shut_in.world_routine.begin_here(World::Routines.shown(shut_in), :here)
  frames(2400)
end
World.trace = false
check('somebody who gets to none of their stops stays where they are, and the console says who', spot(shut_in) == [13, 1] && told.scan(/gets to none of the stops/).size == 1)
shut_in.moveto(6, 8)
check('... and goes on once there is a way', until_true(3000) { [[3, 10], [9, 10]].include?(spot(shut_in)) } >= 0)

# ---- a stroll --------------------------------------------------------------------------------------------------------------------------------
enter(1, 6, 2, 14)
strolls = []
12_000.times { frame; strolls << [spot(sailor(1)), sailor(1).moving?] }
rests = strolls.reject(&:last).map(&:first).tally.select { |_, count| count > 40 }.keys
check("who strolls in an area stays in it (#{rests.size} tiles)", strolls.all? { |(x, y), _| x.between?(4, 8) && y.between?(3, 5) } && rests.size > 5)
check('... and never stops in front of the door', !rests.include?([6, 3]) && strolls.any? { |tile, _| tile == [6, 3] })

# ---- the player in the way -----------------------------------------------------------------------------------------------------------------
enter(6, 1, 2, 15)
stand = []
600.times { frame; stand << spot(sailor(1)) }
check('the player stands in a passage: they wait in front, never on the player', stand.none? { |tile| tile == [6, 1] } && stand.last(100).uniq.size == 1 && (stand.last[0] - 6).abs == 1)
from_left = sailor(1).x < 6
hold(from_left ? 4 : 6)
passed = until_true(400) { $game_player.x == (from_left ? 2 : 11) }
hold(nil)
check("the player walks on against them: after a moment they let the player through (#{passed} frames)", passed.between?(20, 200) && !sailor(1).through && spot(sailor(1)) != spot($game_player))
check('... and get to their stop behind the player', until_true(800) { sailor(1).x == (from_left ? 12 : 1) } >= 0)
enter(8, 5, 2, 17)
one = sailor(1)
until_true { !one.moving? && spot(one) == [9, 3] }
$game_player.moveto(8, 3)
hold(6)
frames(12)
early = spot(one) == [9, 3]
gone = until_true(60) { $game_player.x == 9 }
hold(nil)
check('with room beside them they step aside; a short bump, as before a talk, does not move them', early && gone >= 0 && !one.through && spot(one) != [9, 3])
enter(13, 1, 2, 16)
$game_player.moveto(12, 1)
wait = []
1500.times { frame; wait << [spot(sailor(1)), sailor(1).moving?] }
check('somebody else stands in a passage: they wait a moment, then go through, never to stay there', wait.any? { |tile, _| tile == [6, 1] } && wait.reject(&:last).count { |tile, _| tile == [6, 1] } < 30)

# ---- to the next place ---------------------------------------------------------------------------------------------------------------------
enter(13, 13)
tomas = who(:tomas)
check('home first', spot(tomas) == [10, 12])
flag(1)
steps = []
arrived = until_true(1500) { steps << spot(tomas); spot(tomas) == [16, 10] && !tomas.moving? }
check("another place holds while the player looks: he walks there (#{arrived} frames)", arrived.positive? && steps.uniq.size > 6 && steps.each_cons(2).all? { |a, b| (a[0] - b[0]).abs + (a[1] - b[1]).abs <= 1 })
frames(2)
check('... and looks as the place says', tomas.direction == 6 && !World::Routines.underway?(tomas))
pauses = Array.new(12) { enter(13, 13); flag(1); t = who(:tomas); until_true(600) { spot(t) != [10, 12] } }
check("they do not all go in the same moment (#{pauses.minmax.join(' to ')} frames)", pauses.uniq.size > 6 && pauses.max < World::Routines::SET_OUT + 60)
flag(1, false)
until_true(600) { World::Routines.underway?(tomas = who(:tomas)) && tomas.moving? }
middle = spot(tomas)
flag(1)
check('changed again on the way: back to the other one', middle != [16, 10] && until_true(1500) { spot(tomas) == [16, 10] && !World::Routines.underway?(tomas) } >= 0)

enter(13, 13)
tomas = who(:tomas)
flag(2)
frames(400)
stays = spot(tomas) == [10, 12]
$game_map.display_x = 128 * 200
frames(20)
check('"only when nobody looks": he stays while the player looks, then he is there', stays && spot(tomas) == [16, 12])
enter(13, 13)
tomas = who(:tomas)
flag(1)
until_true { tomas.moving? }
$game_map.display_x = 128 * 200
frames(20)
check('on the way and out of sight: he is there', spot(tomas) == [16, 10] && tomas.direction == 6 && !World::Routines.underway?(tomas))
enter(13, 13)
tomas = who(:tomas)
flag(4)
check('a place on another map, and nothing leads there: he walks out of the picture (H3.3)', until_true(900) { who(:tomas).nil? }.positive? && !World::Places.on_screen?(*spot(tomas)))

enter(13, 13)
play(:sends)
check('the story sends him in a scene: he goes when it is over', spot(who(:tomas)) == [10, 12] && until_true(1500) { spot(who(:tomas)) == [16, 10] } >= 0)
enter(13, 13)
play(:takes)
frames(600)
check('a scene took him somewhere: he stays there while the player looks', spot(who(:tomas)) == [4, 13])
flag(1)
check('... until another place holds: then he walks', until_true(2000) { spot(who(:tomas)) == [16, 10] } >= 0)
enter(13, 13)
play(:takes_and_sends)
check('a scene took him somewhere and changed his place: he walks there from where he is', spot(who(:tomas)) == [4, 13] && until_true(2000) { spot(who(:tomas)) == [16, 10] } >= 0)
enter(13, 13)
flag(1)
until_true { who(:tomas).moving? }
play(:talk)
check('a scene of somebody else in the middle of it: he arrives', until_true(1500) { spot(who(:tomas)) == [16, 10] } >= 0 && !World::Stage.active?)
enter(13, 13)
flag(1)
until_true { who(:tomas).moving? }
play(:takes)
frames(300)
check('a scene that needs him takes him off his way; he stays where it left him', spot(who(:tomas)) == [4, 13] && !World::Routines.underway?(who(:tomas)))
$game_map.display_x = 128 * 200
frames(20)
check('... and is at his place once nobody looks', spot(who(:tomas)) == [16, 10])
enter(13, 13)
flag(1)
until_true { who(:tomas).moving? }
World::Signals.emit(:'battle.won', :joey)
check('a battle: behind it he arrives', spot(who(:tomas)) == [16, 10])

# ---- poses, somewhere else, coming along ----------------------------------------------------------------------------------------------------
enter(9, 7, 2, 13)
mira = who(:mira)
frames(10)
check('a pose for as long as they are here', mira.character_name == 'sits' && mira.pattern == 1 && mira.direction == 8)
flag(1)
until_true { World::Routines.underway?(mira) }
walking = []
until_true(1200) { walking << mira.character_name if mira.moving?; !World::Routines.underway?(mira) }
check('they get up to walk to the next place, and stroll there', walking.uniq == ['npc_mira'] && 1200.times.map { frame; spot(mira) }.uniq.then { |tiles| tiles.size > 3 && tiles.all? { |x, y| (x - 5).abs <= 2 && (y - 5).abs <= 2 } })
enter(10, 13)
hemlock = who(:hemlock)
other = []
play(:elsewhere) { other << who(:mira)&.character_name if World.elsewhere? }
check('a map a scene shows meanwhile: its people do what they do, and here everybody goes on', other.compact.uniq.include?('sits') && who(:hemlock).equal?(hemlock) && until_true(1500) { hemlock.moving? } >= 0)
World::Companions.join(:hemlock)
frames(120)
near = (hemlock.x - $game_player.x).abs + (hemlock.y - $game_player.y).abs
World::Companions.leave(:hemlock)
frames(200)
check('who comes along with the player goes no round, and stays behind until nobody looks', near <= 1 && World::Routines.people.none? { |one| one.event.equal?(hemlock) && one.moves? })
$game_map.display_x = 128 * 200
frames(30)
check('... then it goes on', World::Routines.people.any? { |one| one.event.equal?(who(:hemlock)) && one.moves? })

# ---- maps side by side: map 19 lies to the east of map 18 ---------------------------------------------------------------------------------------
Beside = Struct.new(:map_id, :offset_x, :offset_y, :side, :map)
wide = Tiles.new(16, 14)
Yuki::MapLinker.map_datas = [Beside.new(18, 0, 0, :self, wide), Beside.new(19, -16, 0, :east, wide)]
Yuki::MapLinker.define_singleton_method(:passable?) { |x, y, *| (rows = $ground[x.between?(0, 15) ? $game_map.map_id : 37 - $game_map.map_id]) && ![nil, '#'].include?(rows[y] && rows[y][x % 16]) }
enter(13, 7, 6, 18)
walker = $game_map.events.each_value.find { |event| event.original_map == 19 }
seen = 700.times.map { frame; spot(walker) }.uniq
check('somebody of the map beside this one goes round there, seen from here', [[19, 4], [25, 4], [25, 9]].all? { |tile| seen.include?(tile) } && seen.all? { |x, y| x.between?(19, 25) && y.between?(4, 9) })
until_true { walker.moving? && walker.y == 4 && walker.x.between?(21, 23) }
before = [walker.x - 16, walker.y, walker.world_routine.stop]
World::Places.define_singleton_method(:walked_over?) { |_| true }
$game_temp.player_transferring = true
$game_temp.player_new_map_id = 19
$game_temp.player_new_x = 0
$game_temp.player_new_y = 7
$game_temp.player_new_direction = 6
setup = Game_Map.instance_method(:world_setup)
Game_Map.define_method(:world_setup) { |id| setup.bind(self).call(id).tap { Yuki::MapLinker.map_datas = [Beside.new(19, 0, 0, :self, wide), Beside.new(18, 16, 0, :west, wide)] } }
frame
again = $game_map.events.each_value.find { |event| event.original_map == 19 }
near = (again.x - before[0]).abs + (again.y - before[1]).abs
check('over the border: nobody jumps, and the round goes on to the same stop', $game_map.map_id == 19 && near <= 1 && again.world_routine.stop == before[2] && until_true(1500) { spot(again) == [3, 4] } >= 0)
Game_Map.define_method(:world_setup, setup)
World::Places.singleton_class.send(:remove_method, :walked_over?)
Kernel.load(File.join(HARNESS_DIR, '4_Systems_810_World_Places.rb'))
Yuki::MapLinker.map_datas = nil

# ---- never stuck, never in the way --------------------------------------------------------------------------------------------------------
def random_ground(size, random)
  rows = Array.new(size) { |y| Array.new(size) { |x| x.zero? || y.zero? || x == size - 1 || y == size - 1 || random.rand < 0.22 ? '#' : '.' }.join }
  # the largest part of it
  open = {}
  size.times { |y| size.times { |x| open[[x, y]] = true if rows[y][x] == '.' } }
  parts = []
  until open.empty?
    part = [open.first[0]]
    open.delete(part[0])
    part.each { |x, y| [[1, 0], [-1, 0], [0, 1], [0, -1]].each { |a, b| part << [x + a, y + b] if open.delete([x + a, y + b]) } }
    parts << part
  end
  [rows, parts.max_by(&:size)]
end
grounds = ARGV.include?('bench') ? 60 : 15
trouble = []
visited = 0
(1..grounds).each do |number|
  random = Random.new(number)
  srand(number)
  rows, free = random_ground(22, random)
  $ground[17] = rows
  tiles = free.shuffle(random: random)
  player = tiles.pop
  placements = (1..30).map do |uid|
    x, y = tiles.pop
    round = { kind: :round, order: %i[again back any].sample(random: random), pace: %i[slow walk run].sample(random: random),
              stops: [{ home: true, stay: [0, 60] }, *Array.new(2) { to = free.sample(random: random); { x: to[0], y: to[1], stay: [0, 60] } }] }
    Studio::EventPlacements::Placement.new(uid, nil, x, y, 0, 2, nil, nil).tap do |one|
      one.person = Studio::PlacedPerson.new(:"map017##{uid}", 740_017, :sailor, true)
      one.own_event = World::PlacesCompiler.event("map017##{uid}", 740_017, {}).tap { |event| event.character_type = :sailor }
      one.activity = uid % 3 == 0 ? { kind: :stroll, within: 4, pace: :walk } : round
    end
  end
  $game_data[:event_placements][:map017].placements.replace(placements)
  enter(*player, 2, 17)
  people = World::Routines.people.map(&:event)
  reached = Hash.new(0)
  goal = way = nil
  frustrated = 0
  $trouble = trouble
  4000.times do |i|
    # the player goes somewhere, by the shortest way, whoever stands there
    goal, way = free.sample(random: random), nil if goal.nil? || spot($game_player) == goal
    if $game_player.movable?
      before = $game_map.events
      $game_map.instance_variable_set(:@events, {})
      way = World::Paths.now($game_player, World::Paths::Tiles.new([goal])).way
      $game_map.instance_variable_set(:@events, before)
      hold(way&.first&.last)
      goal = nil if way.nil? || way.empty?
    end
    frame
    frustrated = $game_player.moving? ? 0 : frustrated + 1
    trouble << "#{number}: the player cannot get on at #{spot($game_player)}, before #{people.select { |one| (one.x - $game_player.x).abs + (one.y - $game_player.y).abs == 1 }.map { |one| [spot(one), one.through, one.world_routine.moves?] }}, wants #{$game_player.world_wants_to_go}, #{$game_player.direction}" if frustrated == 400
    people.each do |one|
      trouble << "#{number}: in a wall #{spot(one)}" if solid?(one.x, one.y)
      trouble << "#{number}: on the player #{spot(one)}" if spot(one) == spot($game_player) && !one.through && !$game_player.moving?
      reached[one] = [reached[one], i].max if one.moving?
    end
    break if trouble.size > 5
  end
  hold(nil)
  lazy = people.select { |one| reached[one] < (one.placement.activity[:kind] == :stroll ? 1 : 2800) } # a stroll needs room
  visited += people.size - lazy.size
  trouble << "#{number}: #{lazy.size} people stand still for good: #{lazy.map { |one| [spot(one), one.placement.activity[:kind], reached[one]] }}" if lazy.any?
end
puts trouble.first(8)
check("#{grounds} random grounds, 30 people on each, a player who goes everywhere: nobody is stuck, in a wall or on the player, and the player gets through", trouble.empty? && visited == grounds * 30)

# ---- speed ------------------------------------------------------------------------------------------------------------------------------------------
if ARGV.include?('bench')
  size = 64
  random = Random.new(3)
  rows = Array.new(size) { |y| Array.new(size) { |x| x.zero? || y.zero? || x == size - 1 || y == size - 1 || (x % 9 > 4 && y % 9 > 5) ? '#' : '.' }.join }
  $ground[17] = rows
  free = (0...size).to_a.product((0...size).to_a).select { |x, y| rows[y][x] == '.' }.shuffle(random: random)
  tiles = free.dup
  $game_data[:event_placements][:map017].placements.replace((1..40).map do |uid|
    x, y = tiles.pop
    near = free.select { |a, b| (a - x).abs + (b - y).abs < 14 }
    Studio::EventPlacements::Placement.new(uid, nil, x, y, 0, 2, nil, nil).tap do |one|
      one.person = Studio::PlacedPerson.new(:"map017##{uid}", 740_017, :sailor, true)
      one.own_event = World::PlacesCompiler.event("map017##{uid}", 740_017, {}).tap { |event| event.character_type = :sailor }
      one.activity = { kind: :round, order: :again, pace: :walk, stops: [{ home: true, stay: [60, 180] }, *Array.new(3) { to = near.sample(random: random); { x: to[0], y: to[1], stay: [60, 180] } }] }
    end
  end)
  enter(*tiles.pop, 2, 17)
  frames(200)
  times = Array.new(3000) { World::Paths.new_frame; started = Process.clock_gettime(Process::CLOCK_MONOTONIC); World::Routines.frame; took = (Process.clock_gettime(Process::CLOCK_MONOTONIC) - started) * 1000; $game_map.update; took }.sort
  check(format('40 people on rounds: %.3f ms a frame on average, 99 of 100 frames below %.2f ms, the longest %.2f ms', times.sum / times.size, times[(times.size * 0.99).to_i], times.last), times.sum / times.size < 1 && times[(times.size * 0.99).to_i] < 4)
end
# ---- what Studio saved --------------------------------------------------------------------------------------------------------------------------------
if ARGV[3] && File.exist?(File.join(ARGV[3] + '-routines', 'Data')) then require_relative 'routines_studio'
else puts 'SKIP the activities Studio saved (run custom/tests/map/routines.mjs first)'
end

puts($fails.zero? ? 'ALL PASS' : "#{$fails} FAILED")
exit($fails.zero? ? 0 : 1)
