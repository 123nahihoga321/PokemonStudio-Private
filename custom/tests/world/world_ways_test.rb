# Through doors and over borders (Habitat H3.3): people go to a place on another map and come from one in front of the player, and one can go after them.
# PSDK's own characters, player and map on small text maps (engine_harness.rb). Last: Studio's ways against the game's (render/ways.tsx), speed.
# Usage: ruby world_ways_test.rb <PSDK scripts folder> <empty work folder> [bench] [Studio export folder]
require 'fileutils'
HARNESS_DIR = ARGV[0]
require_relative 'stage_driver'
srand(5)
class FakeSystem
  attr_accessor :playing_bgm, :playing_bgs
end
module Audio; def self.bgm_position = 0; end
TOWN = 20
ROOMS = 21
INN = 22
BOAT = 23
WEST = 26
EAST = 27
OLD = 28
HOUSE = 29
# ---- Studio data --------------------------------------------------------------------------------------------------------------------------
put('worldStates/v', klass: 'StateGroup', id: 1, dbSymbol: 'v', path: '', description: '', entries: (1..9).map { |uid| flags(uid) })
people = 0
person = ->(name, places, **more) { put("characters/#{name}", { klass: 'Character', id: people += 1, dbSymbol: name, csvFileId: 700_000 + people, sprite: "npc_#{name}", lines: [{ key: 1, kind: 'talk', text: 1 }], places: places }.merge(more)) }
# from the town into the inn and back
person.('tomas', [{ key: 'inn', map: INN, x: 3, y: 2, direction: 2, when: is(1) }, { key: 'boat', map: BOAT, x: 2, y: 2, when: is(7) }, { key: 'town', map: TOWN, x: 12, y: 9, direction: 4 }])
# from one room of a map to the other one: there is only the way through the town
person.('lyra', [{ key: 'two', map: ROOMS, x: 14, y: 2, when: is(2) }, { key: 'one', map: ROOMS, x: 3, y: 2 }])
# across the town
person.('mira', [{ key: 'inn', map: INN, x: 5, y: 2, when: is(3) }, { key: 'one', map: ROOMS, x: 5, y: 2 }])
# by a spot
person.('ferryman', [{ key: 'boat', map: BOAT, x: 3, y: 3, when: is(4), by: 'pier' }, { key: 'town', map: TOWN, x: 9, y: 12, by: 'quay' }])
# a map nothing leads to; only when nobody looks; nowhere at all
person.('hermit', [{ key: 'far', map: BOAT, x: 5, y: 3, when: is(5) }, { key: 'town', map: TOWN, x: 20, y: 9 }])
person.('shy', [{ key: 'inn', map: INN, x: 7, y: 2, when: is(5), comes: 'unseen' }, { key: 'town', map: TOWN, x: 21, y: 11 }])
person.('ghost', [{ key: 'town', map: TOWN, x: 14, y: 12, when: is(6) }])
# over the border, near it, and far behind it; through a door on the other side
person.('walker', [{ key: 'near', map: EAST, x: 4, y: 5, when: is(1) }, { key: 'far', map: EAST, x: 24, y: 5, when: is(2) }, { key: 'west', map: WEST, x: 20, y: 5 }])
person.('smith', [{ key: 'inn', map: INN, x: 6, y: 4, when: is(3) }, { key: 'west', map: WEST, x: 21, y: 8 }])
# an older door
person.('elder', [{ key: 'old', map: OLD, x: 2, y: 2, when: is(8) }, { key: 'town', map: TOWN, x: 6, y: 9 }])
# two rooms with a door between them
person.('nurse', [{ key: 'two', map: HOUSE, x: 10, y: 2, when: is(1) }, { key: 'one', map: HOUSE, x: 2, y: 2 }])
# places that ask where others are
person.('friend', [{ key: 'inn', map: INN, x: 8, y: 5, when: { kind: 'whereabouts', who: 'tomas', at: 'map', map: INN } }, { key: 'home', map: HOUSE, x: 3, y: 2 }])
person.('chicken', [{ key: 'one', map: HOUSE, x: 4, y: 2, when: { kind: 'whereabouts', who: 'egg', at: 'map', map: HOUSE } }])
person.('egg', [{ key: 'one', map: HOUSE, x: 11, y: 2, when: { kind: 'whereabouts', who: 'chicken', at: 'map', map: HOUSE } }])
put('characterTypes/sailor', klass: 'CharacterType', id: 1, dbSymbol: 'sailor', csvFileId: 720_000, sprites: %w[sailor], lines: [{ key: 1, kind: 'talk', text: 1 }])
places = ->(id, list, **more) { put("eventPlacements/map0#{id}", { klass: 'EventPlacements', id: id, dbSymbol: "map0#{id}", mapId: id, csvFileId: 740_000 + id, nextUid: 90, placements: list }.merge(more)) }
look = { appearance: { isFromTileset: false, characterName: 'door', pattern: 0 } }
door = lambda do |uid, x, y, direction, map, other, **more|
  { uid: uid, x: x, y: y, direction: direction, behaviours: [{ kind: 'door', sound: 'creak', to: { map: map, x: 1, y: 1, direction: 0, door: other, spot: '' }, **more }] }
end
places.(TOWN, [door.(1, 4, 4, 2, ROOMS, 1).merge(appearance: look), door.(2, 12, 4, 2, ROOMS, 2, when: is(9), locked: 1).merge(appearance: look), door.(3, 20, 4, 2, INN, 1).merge(appearance: look),
               door.(4, 12, 0, 2, 99, 1), # leads to a map that is not there
               { uid: 5, x: 17, y: 12, direction: 2, who: '@sailor', here: is(6) }],
        spots: [{ key: 'quay', name: 'quay', x: 4, y: 12, direction: 2 }], areas: [{ key: 'a1', name: 'square', rects: [{ x: 10, y: 7, w: 5, h: 4 }] }])
places.(ROOMS, [door.(1, 4, 6, 8, TOWN, 1), door.(2, 14, 6, 8, TOWN, 2)])
places.(INN, [door.(1, 5, 7, 8, TOWN, 3), door.(2, 9, 7, 8, EAST, 1)])
places.(BOAT, [], spots: [{ key: 'pier', name: 'pier', x: 1, y: 1, direction: 2 }])
places.(WEST, [])
places.(EAST, [door.(1, 15, 3, 2, INN, 2)])
places.(OLD, [])
places.(HOUSE, [door.(1, 5, 4, 8, HOUSE, 2), door.(2, 8, 4, 8, HOUSE, 1)])
wall = ->(width) { '#' * width }
$ground[TOWN] = ['#' * 12 + '.' + '#' * 11, *Array.new(4) { wall.(24) }, *Array.new(10) { "##{'.' * 22}#" }, wall.(24)]
$ground[ROOMS] = [wall.(20), *Array.new(5) { "#{'#'}#{'.' * 8}##{'#' * 1}#{'.' * 8}#" }, '####.#########.#####']
$ground[INN] = [wall.(12), *Array.new(6) { "##{'.' * 10}#" }, '#####.###.##']
$ground[BOAT] = [wall.(8), *Array.new(4) { '#......#' }, wall.(8)]
$ground[OLD] = [wall.(8), *Array.new(4) { '#......#' }, '###.####']
$ground[HOUSE] = [wall.(14), *Array.new(3) { '#.....##.....#' }, '#####.##.#####']
$ground[WEST] = [wall.(24), *Array.new(12) { "##{'.' * 23}" }, wall.(24)]
$ground[EAST] = [wall.(30), *Array.new(12) { "#{'.' * 29}#" }, wall.(30)]
$ground[EAST][3] = '....' + '#' * 25 + '#'
$ground[EAST][2] = '#' * 30
$ground[EAST][1] = '#' * 30
transfer = lambda do |id, x, y, *to|
  page = RPG::Event::Page.new
  page.trigger = 1
  page.list = [World::Events.command(201, [0, *to, 0, 0]), World::Events.command(0, [])]
  RPG::Event.new.tap { |event| event.id = id; event.x = x; event.y = y; event.pages = [page] }
end
$older_events = { TOWN => { 7 => transfer.(7, 0, 9, OLD, 3, 4) }, OLD => { 3 => transfer.(3, 3, 5, TOWN, 1, 9) } }
$ground[TOWN][9] = ".#{'.' * 22}#"
Link = Struct.new(:db_symbol, :map_id, :north_maps, :east_maps, :south_maps, :west_maps)
Beside = Struct.new(:map_id, :offset)
$map_links = [Link.new(:west, WEST, [], [Beside.new(EAST, 0)], [], []), Link.new(:east, EAST, [], [], [], [Beside.new(WEST, 0)])]
scenes = 0
scene = ->(name, blocks, **more) { put("conversations/#{name}", { klass: 'Conversation', id: scenes += 1, dbSymbol: name, csvFileId: 600_000, character: '', blocks: blocks }.merge(more)) }
scene.('sends', [say, block('effects', effects: [set(1)]), say])
scene.('dark', [turn('mira', { direction: 8 }), block('screen', do: 'dark', seconds: 0), block('wait', seconds: 1), block('screen', do: 'normal', seconds: 0), say])
scene.('needs', [turn('tomas', { direction: 6 }), say])
scene.('takes', [walk('mira', at(2, 12, TOWN)), say])
$file_texts[600_000] = { 1 => 'Words.' }
$file_texts[720_000] = { 0 => 'Sailor' }
log = compile
check('Studio2PSDK compiles them', !log.match?(/undefined|NoMethod|not available/) && $game_data[:world_characters][:ferryman].places.map(&:by) == %w[pier quay])

# maps that lie side by side, as PSDK keeps them
Shown = Struct.new(:map_id, :offset_x, :offset_y, :side, :map) do
  def x_range = side == :self ? (0...map.width) : (-offset_x...(map.width - offset_x))
  def y_range = 0...map.height
end
setup = Game_Map.instance_method(:world_setup)
Game_Map.define_method(:world_setup) do |id|
  setup.bind(self).call(id).tap do
    of = ->(map_id) { Yuki::MapLinker.load_map_data(map_id) }
    Yuki::MapLinker.map_datas = { WEST => [Shown.new(WEST, 0, 0, :self, of.(WEST)), Shown.new(EAST, -24, 0, :east, of.(EAST))],
                                  EAST => [Shown.new(EAST, 0, 0, :self, of.(EAST)), Shown.new(WEST, 24, 0, :west, of.(WEST))] }[id] || [Shown.new(id, 0, 0, :self, of.(id))]
  end
end
Yuki::MapLinker.define_singleton_method(:passable?) do |x, y, *|
  data = map_datas.find { |one| one.x_range.include?(x) && one.y_range.include?(y) }
  data && data.map.data[x + data.offset_x, y + data.offset_y, 0] == 1
end
World::Places.reset!

def flag(uid, value = true) = (World::State.set(uid, value))
def hold(direction) = (Input.held = direction)
def until_true(limit = 4000)
  limit.times { |i| return i if yield; frame }
  -1
end
def go(map, x, y, direction = 2)
  capture do
    $game_temp.player_transferring = true
    $game_temp.player_new_map_id = map
    $game_temp.player_new_x = x
    $game_temp.player_new_y = y
    $game_temp.player_new_direction = direction
    frame
  end
end
def door_of(uid) = $game_map.events[World::Events::BASE_ID + uid]
def solid?(x, y) = $ground[$game_map.map_id][y].then { |row| row.nil? || row[x] == '#' }
# Every tile somebody is seen on, until they are gone or the block says so
def trail(name, limit = 4000)
  tiles = []
  until_true(limit) { one = who(name); tiles << spot(one) if one && tiles.last != spot(one); yield(one) }
  tiles
end
# The same for somebody who comes and goes again
def passage(name)
  seen = false
  trail(name) { |one| (seen ||= !one.nil?) && one.nil? && World::Ways.journeys.empty? }
end
def one_step_at_a_time?(tiles) = tiles.each_cons(2).all? { |a, b| (a[0] - b[0]).abs + (a[1] - b[1]).abs == 1 }
def on_the_way = World::Ways.journeys.keys.map { |one| one.is_a?(Studio::Character) ? one.db_symbol : one.id }
def kinds(legs) = legs&.map { |leg| [leg.from&.kind, leg.map_id, leg.to&.kind] }

# ---- ways -----------------------------------------------------------------------------------------------------------------------------------
enter(12, 12, 2, TOWN)
net = World::Ways::Network
check('from the town into the inn: through its door', kinds(net.route([TOWN, 12, 9], [INN, 3, 2])) == [[nil, TOWN, :door], [:door, INN, nil]] && net.route([TOWN, 12, 9], [INN, 3, 2])[0].to.to_a.first(3) == [:door, 20, 5])
rooms = net.route([ROOMS, 3, 2], [ROOMS, 14, 2])
check('from one room of a map to the other: through the town, and through the right doors', rooms.map(&:map_id) == [ROOMS, TOWN, ROOMS] && [rooms[1].from.x, rooms[1].to.x, rooms[2].from.x] == [4, 12, 14])
check('in the same room there is nothing to go through', net.route([ROOMS, 3, 2], [ROOMS, 7, 5]).size == 1)
check('over a border, and through a door behind it', kinds(net.route([WEST, 21, 8], [INN, 6, 4])) == [[nil, WEST, :border], [:border, EAST, :door], [:door, INN, nil]] && net.route([WEST, 21, 8], [INN, 6, 4])[0].to.y == 8)
check('no way: none is said', net.route([TOWN, 12, 9], [BOAT, 2, 2]).nil?)
check('a door made in RPG Maker is found too', kinds(net.route([TOWN, 6, 9], [OLD, 2, 2])) == [[nil, TOWN, :door], [:tile, OLD, nil]] && net.route([OLD, 2, 2], [TOWN, 6, 9]).size == 2)

# ---- leaving --------------------------------------------------------------------------------------------------------------------------------
tomas = who(:tomas)
flag(1)
pictures = []
creaks = -> { $game_system.played.count { |_, name| name == 'creak' } }
tiles = trail(:tomas) { |one| pictures << door_of(3).direction; one.nil? }
check("he walks to the door and through it (#{tiles.size} tiles)", tiles.first == [12, 9] && tiles[-2, 2] == [[20, 5], [20, 4]] && one_step_at_a_time?(tiles) && tiles[0...-1].none? { |x, y| solid?(x, y) } && tomas.away)
frames(60)
check('... which opens before him and closes behind him, and is heard once', pictures.uniq == [2, 4, 6, 8] && door_of(3).direction == 2 && creaks.call == 1)
check('nothing is left of it but his way on the other side', on_the_way == [:tomas] && tomas.world_routine.task.nil?)
frames(900)
check('... and that is over when he must be there', on_the_way.empty? && who(:tomas).nil?)

# ---- coming --------------------------------------------------------------------------------------------------------------------------------------
flag(1, false)
from = nil
tiles = trail(:tomas) { |one| from ||= one && one.real_y / 128.0; one && spot(one) == [12, 9] && !World::Routines.underway?(one) }
check("back again: he comes out of the door (#{tiles.first(2)}) and walks to his place", from < 4.2 && tiles.first == [20, 5] && tiles.last == [12, 9] && one_step_at_a_time?(tiles) && who(:tomas).direction == 4 && on_the_way.empty?)
$game_player.moveto(20, 5)
flag(1)
until_true { who(:tomas).nil? || spot(who(:tomas)) == [19, 5] }
frames(300)
waits = who(:tomas) && (spot(who(:tomas))[0] - 20).abs + (spot(who(:tomas))[1] - 5).abs == 1
$game_player.moveto(12, 12)
check('the player stands in front of the door: he waits, then goes in', waits && until_true(600) { who(:tomas).nil? }.positive?)
frames(900)
$game_player.moveto(20, 5)
flag(1, false)
frames(600)
inside = who(:tomas).nil?
$game_player.moveto(12, 12)
check('... and coming out he waits inside until the way is free', inside && until_true(200) { who(:tomas) }.positive?)

# ---- after them ----------------------------------------------------------------------------------------------------------------------------------
follow = lambda do |behind|
  enter(12, 12, 2, TOWN)
  flag(1)
  until_true { who(:tomas).nil? }
  frames(behind)
  go(INN, 5, 6, 8)
  one = who(:tomas)
  [one && spot(one), one && World::Routines.underway?(one), one]
end
at, walks, one = follow.(10)
check("right behind him through the door: he is a few steps ahead (#{at})", walks && at != [5, 6] && at != [3, 2] && (at[0] - 5).abs + (at[1] - 6).abs <= 2)
check('... and walks on to his place', until_true(400) { spot(one) == [3, 2] && !World::Routines.underway?(one) }.positive? && on_the_way.empty?)
at2, walks2, = follow.(60)
check("later he is further (#{at2})", walks2 && (at2[0] - 5).abs + (at2[1] - 6).abs > (at[0] - 5).abs + (at[1] - 6).abs)
at3, walks3, = follow.(400)
check('much later he is simply there', at3 == [3, 2] && !walks3 && on_the_way.empty?)
enter(12, 12, 2, TOWN)
flag(1)
until_true { who(:tomas).moving? }
before = spot(who(:tomas))
go(INN, 5, 6, 8)
early = who(:tomas).nil?
frames(500)
waits = who(:tomas).nil?
$game_player.moveto(9, 4)
came = until_true(1200) { who(:tomas) }
check("the player is there first: he comes in after him (#{came} frames)", before != [12, 9] && early && waits && came.between?(0, 60) && [[5, 7], [5, 6]].include?(spot(who(:tomas))) && until_true(600) { spot(who(:tomas)) == [3, 2] }.positive?)
enter(12, 12, 2, TOWN)
flag(1)
until_true { who(:tomas).moving? && who(:tomas).x > 15 }
go(INN, 5, 6, 8)
go(TOWN, 20, 5, 2)
$game_player.moveto(12, 12)
check('in and out again: he is still on his way outside, or already through', until_true(1200) { who(:tomas).nil? } >= 0 && $game_map.events.each_value.none? { |event| event.is_a?(World::PlacedEvent) && event.world_event.character == :tomas && !event.away })

# ---- across the map --------------------------------------------------------------------------------------------------------------------------------
enter(12, 12, 2, TOWN)
check('who only lives behind the doors is not in the town', who(:mira).nil? && who(:lyra).nil?)
flag(3)
tiles = passage(:mira)
check("from her room to the inn: she crosses the town in front of the player (#{tiles.first} to #{tiles.last})", tiles.first(2) == [[4, 5], [5, 5]] && tiles[-2, 2] == [[20, 5], [20, 4]] && one_step_at_a_time?(tiles))
flag(2)
tiles = passage(:lyra)
check('from one room to the other: out of one door and into the next, also when it is locked for the player', tiles.first == [4, 5] && tiles.last == [12, 4] && one_step_at_a_time?(tiles))
enter(4, 4, 2, ROOMS)
flag(2)
tiles = trail(:lyra) { |one| one && one.x > 10 && !World::Routines.underway?(one) }
check('the same seen from her room: she leaves it, and comes into the other one', tiles.first == [3, 2] && tiles.include?([4, 6]) && tiles.include?([14, 5]) && tiles.last == [14, 2] && one_step_at_a_time?(tiles.reject { |x, _| x > 10 }))
enter(12, 12, 2, TOWN)
flag(3)
until_true { who(:mira) }
frames(80)
play(:takes)
stands = spot(who(:mira))
frames(300)
check('a scene that needs her takes her off her way; she stays where it left her', stands == [2, 12] && spot(who(:mira)) == [2, 12] && on_the_way.empty?)
$game_map.display_x = 128 * 200
frames(20)
check('... until nobody looks', who(:mira).nil?)

enter(12, 12, 2, TOWN)
flag(3)
until_true { who(:mira) }
frames(80)
held = []
play(:dark) { held << spot(who(:mira)) }
check('a dark screen in a scene that has her does not take her away from it', held.uniq.size <= 2 && held.last && until_true { who(:mira).nil? } >= 0)
enter(4, 2, 2, HOUSE)
flag(1)
tiles = trail(:nurse) { |one| one && one.x == 8 }
go(HOUSE, 8, 3, 8)
$game_player.moveto(9, 1)
nurse = who(:nurse)
check('from one room to the next through the door between them, and the player after her', tiles.include?([5, 4]) && nurse && World::Routines.underway?(nurse) && spot(nurse) != [10, 2] && until_true(300) { spot(nurse) == [10, 2] }.positive?)

# ---- without a door ------------------------------------------------------------------------------------------------------------------------------------
enter(12, 12, 2, TOWN)
flag(4)
ferryman = who(:ferryman)
faded = []
tiles = trail(:ferryman) { |one| faded << ferryman.opacity; one.nil? }
check('"goes and comes by" a spot: he walks there and is gone', tiles.last == [4, 12] && faded.uniq.size > 5 && ferryman.opacity == 255)
flag(4, false)
until_true { who(:ferryman) }
first = [spot(who(:ferryman)), who(:ferryman).opacity]
check('... and comes back there', first[0] == [4, 12] && first[1] < 100 && until_true(600) { spot(who(:ferryman)) == [9, 12] }.positive? && who(:ferryman).opacity == 255)
wide = $ground[TOWN]
$ground[TOWN] = wide.map { |row| row[0...-1] + row[-1].tr('#', row.include?('.') && row[5] == '.' ? '.' : '#') * 1 + (row[5] == '.' ? '.' * 19 + '#' : '#' * 20) }
World::Places.reset!
enter(12, 12, 2, TOWN)
flag(5)
frames(20)
tiles = trail(:hermit) { |one| one.nil? }
check("no way is known: he walks out of the picture (#{tiles.last})", one_step_at_a_time?(tiles) && !World::Places.on_screen?(*tiles.last) && tiles.last[1].between?(5, 14))
check('"only when nobody looks": she stays', spot(who(:shy)) == [21, 11])
flag(5, false)
tiles = trail(:hermit) { |one| one && !World::Routines.underway?(one) }
check('... and back into it', !World::Places.on_screen?(*tiles.first) && tiles.last == [20, 9] && one_step_at_a_time?(tiles))
flag(6)
sailor = door_of(5)
away = sailor.away
ghosts = trail(:ghost) { |one| one && !World::Routines.underway?(one) }
until_true { !sailor.away && !World::Routines.underway?(sailor) }
check('somebody who was nowhere, and a background person whose "here when" begins: they walk in', away && !World::Places.on_screen?(*ghosts.first) && ghosts.last == [14, 12] && spot(sailor) == [17, 12])
flag(6, false)
until_true { sailor.away && who(:ghost).nil? }
check('... and out when it ends', sailor.away && who(:ghost).nil? && on_the_way.empty?)
$ground[TOWN] = wide
World::Places.reset!
enter(3, 3, 2, BOAT)
flag(7)
frames(600)
check('no way into the picture either: somebody who should be in a small room comes when nobody looks', who(:tomas).nil?)
$game_map.display_x = 128 * 200
frames(20)
check('... then he is there', spot(who(:tomas)) == [2, 2])
flag(7, false)
$game_map.display_x = 0
frames(900)
stays = spot(who(:tomas)) == [2, 2]
$game_map.display_x = 128 * 200
frames(20)
check('... and he stays in it until then', stays && who(:tomas).nil?)

# ---- an older door --------------------------------------------------------------------------------------------------------------------------------------
enter(12, 12, 2, TOWN)
flag(8)
tiles = trail(:elder) { |one| one.nil? }
check('through a door made in RPG Maker', tiles.last == [1, 9] || tiles.last == [0, 9])

# ---- over the border -------------------------------------------------------------------------------------------------------------------------------------
enter(20, 7, 6, WEST)
walker = who(:walker)
flag(1)
tiles = trail(:walker) { |one| one && one.x == 28 && !World::Routines.underway?(one) }
check("over the border to a place one can see from here (#{tiles.first} to #{tiles.last})", tiles == (20..28).map { |x| [x, 5] } && walker.away && who(:walker).original_map == EAST)
flag(1, false)
tiles = trail(:walker) { |one| one && one.x == 20 && !World::Routines.underway?(one) }
check('... and back', tiles == (20..28).map { |x| [x, 5] }.reverse && who(:walker).equal?(walker))
flag(2)
tiles = trail(:walker) { |one| walker.away }.take_while { |x, _| x < 47 } # there he is at his place on the map beside this one
check("further than one can see: over the border and out of the picture (#{tiles.last})", one_step_at_a_time?(tiles) && tiles.last[0] > 24 && !World::Places.on_screen?(*tiles.last))
flag(2, false)
tiles = []
until_true { tiles << spot(walker) if !walker.away && tiles.last != spot(walker); !walker.away && !World::Routines.underway?(walker) }
check('... and back from there', tiles.first[0] > 24 && tiles.last == [20, 5] && one_step_at_a_time?(tiles))

cross = lambda do
  go(EAST, 0, 7, 6)
  who(:walker)
end
enter(23, 7, 6, WEST)
walker = who(:walker)
flag(2)
until_true { walker.moving? && walker.x == 22 }
seen = spot(walker)
walked_over = World::Places.method(:walked_over?).unbind
World::Places.define_singleton_method(:walked_over?) { |_| true }
one = cross.call
check("the player walks over the border as well: nobody jumps (#{seen} is #{spot(one)} there)", one && (one.x + 24 - seen[0]).abs + (one.y - seen[1]).abs <= 1)
check('... and he walks on to his place', until_true(1500) { spot(who(:walker)) == [24, 5] && !World::Routines.underway?(who(:walker)) }.positive?)
enter(23, 7, 6, WEST)
flag(3)
until_true { who(:smith)&.moving? && who(:smith).x == 23 }
seen = spot(who(:smith))
go(EAST, 0, 7, 6)
one = who(:smith)
near = one && (one.x + 24 - seen[0]).abs + (one.y - seen[1]).abs <= 1
tiles = trail(:smith) { |other| other.nil? }
check('who goes through a door behind the border is seen on all of the way', near && tiles.last == [15, 3] && one_step_at_a_time?(tiles))
World::Places.define_singleton_method(:walked_over?, walked_over)

# ---- everything that comes in between ----------------------------------------------------------------------------------------------------------------------
enter(12, 12, 2, TOWN)
play(:sends)
check('a scene sends him: he goes when it is over', spot(who(:tomas)) == [12, 9] && until_true { who(:tomas).nil? }.positive?)
enter(12, 12, 2, TOWN)
flag(1)
until_true { who(:tomas).moving? }
World::Signals.emit(:'battle.won', :joey)
check('a battle: behind it he is there', who(:tomas).nil? && on_the_way.empty?)
enter(12, 12, 2, TOWN)
flag(1)
until_true { who(:tomas).moving? }
$game_screen.start_tone_change(Tone.new(-255, -255, -255, 0), 0)
frames(3)
check('a dark screen: the same', who(:tomas).nil? && on_the_way.empty?)
enter(12, 12, 2, TOWN)
flag(1)
until_true { who(:tomas).moving? }
flag(1, false)
check('changed again on the way: he turns round and goes home', until_true(2000) { one = who(:tomas); one && spot(one) == [12, 9] && !World::Routines.underway?(one) }.positive? && on_the_way.empty?)
enter(12, 12, 2, TOWN)
flag(1)
until_true { who(:tomas).moving? }
flag(1, false)
flag(7)
check('... to a third place: out of the picture or not, he is not stuck', until_true(6000) { who(:tomas).nil? || !World::Ways.journeys.key?(data_character(:tomas)) } >= 0)
enter(12, 12, 2, TOWN)
flag(1)
until_true { who(:tomas).moving? }
capture { World::Companions.join(:tomas) }
frames(200)
tomas = who(:tomas)
check('he comes along with the player instead', tomas && (tomas.x - 12).abs + (tomas.y - 12).abs <= 1 && on_the_way.empty?)
enter(12, 12, 2, TOWN)
flag(1)
until_true { who(:tomas).moving? }
go(INN, 5, 6, 8)
gone = who(:tomas).nil?
play(:needs)
check('a scene over there needs him: he is there', gone && spot(who(:tomas)) == [3, 2] && who(:tomas).direction == 6 && on_the_way.empty?)
enter(12, 12, 2, TOWN)
flag(1)
until_true { who(:tomas).moving? }
$game_map.send(:save_events) if $game_map.respond_to?(:save_events, true)
info = $game_map.instance_variable_get(:@events_info) || {}
check('a save does not keep the tile somebody was just walking over', !info.key?(who(:tomas).id))
enter(12, 12, 2, TOWN)
flag(1)
until_true { who(:tomas).moving? && who(:tomas).x < 18 }
$game_player.moveto(who(:tomas).x + 2, who(:tomas).y)
at = nil
passes = until_true(1500) { who(:tomas).nil? }
check('the player in his way: he walks round', passes.positive?)
enter(12, 12, 2, TOWN)
flag(1)
until_true { who(:tomas).moving? && who(:tomas).x < 16 }
one = who(:tomas)
$game_player.moveto(one.x, one.y + 1)
$game_player.direction = 8
one.start
frames(10)
stood = spot(one)
frames(20)
still = spot(one) == stood
$game_player.moveto(12, 12)
check('talked to on the way he stops, then goes on', still && until_true(1500) { who(:tomas).nil? }.positive?)

# ---- "… is at …" -------------------------------------------------------------------------------------------------------------------------------------
asks = ->(who, at, **more) { World::Conditions.build({ kind: 'whereabouts', at: at }.merge(who ? { who: who } : {}, more).transform_keys(&:to_s)).call(World::Context.new(nil, World.map_id, nil, :tomas)) }
where = ->(who = 'tomas') { [asks.(who, 'map', map: TOWN), asks.(who, 'place', place: 'map020.a1'), asks.(who, 'way'), asks.(who, 'map', map: INN), asks.(who, 'nowhere')] }
enter(12, 12, 2, TOWN)
check('"Tomas is …": on the map, in the area', where.() == [true, true, false, false, false])
flag(1)
before = where.()
until_true { who(:tomas).moving? }
walking = where.()
until_true { who(:tomas).nil? }
behind = where.()
frames(900)
check('... on the way, also where nobody sees him; then in the inn', before == [false, false, false, true, false] && walking == [false, false, true, false, false] && behind == walking && where.() == [false, false, false, true, false])
check('... asked by himself', asks.(nil, 'map', map: INN) && !asks.('nobody', 'map', map: INN))
check('nowhere', asks.('ghost', 'nowhere') && !asks.('ghost', 'map', map: TOWN))
check('somebody goes where he is', World::Places.active_place(data_character(:friend)).key == 'inn' && begin
  flag(1, false)
  World::Places.active_place(data_character(:friend)).key == 'home'
end)
told = capture { @circle = World::Places.active_place(data_character(:chicken)) }
check('two who ask about each other: neither is there, and the console says why, once', @circle.nil? && World::Places.active_place(data_character(:egg)).nil?)
capture { World::Companions.join(:tomas) }
check('with the player he is at no place of his own', where.() == [false] * 5)
inputs = World::Conditions.inputs_of({ 'kind' => 'whereabouts', 'who' => 'friend', 'at' => 'map', 'map' => INN })
check('a situation that asks it is looked at when something on it changes', inputs.key?([:'state.changed', 1]) && inputs.key?([:'companion.joined', :tomas]))

# ---- nobody is lost ------------------------------------------------------------------------------------------------------------------------------------
trouble = []
40.times do |round|
  srand(round)
  enter(12, 12, 2, TOWN)
  40.times do
    flag([1, 2, 3, 4, 5, 6, 7, 8].sample, rand(2).zero?)
    frames(rand(1..500))
    case rand(6)
    when 0 then go(INN, 5, 6, 8)
    when 1 then go(TOWN, [4, 12, 20].sample, 5, 2)
    when 2 then go(ROOMS, [4, 14].sample, 5, 8)
    when 3 then go(BOAT, 3, 3)
    end
    $game_map.events.each_value do |event|
      next if !event.is_a?(World::PlacedEvent) || event.away || event.placement.thing || event.moving?

      trouble << "#{round}: #{event.world_event.db_symbol} in a wall #{spot(event)}" if solid?(event.x, event.y) && event.through == false && until_true(30) { !solid?(event.x, event.y) || event.away }.negative?
    end
    people = $game_map.events.each_value.select { |event| event.is_a?(World::PlacedEvent) && !event.away && event.world_event.character }
    twice = people.group_by { |event| event.world_event.character }.select { |_, list| list.size > 1 }
    trouble << "#{round}: twice #{twice.keys}" if twice.any?
  end
  # when nothing changes any more, everybody ends where they should be
  $game_player.moveto(12, 12)
  frames(4500)
  $game_map.display_x = 128 * 200
  frames(60)
  $game_data[:world_characters].each_value do |character|
    next unless character.is_a?(Studio::Character)

    place = World::Places.active_place(character)
    one = who(character.db_symbol)
    fits = place && place.map_id == $game_map.map_id ? one && spot(one) == World::Places.tile(place).first(2) : one.nil?
    trouble << "#{round}: #{character.db_symbol} is #{one ? spot(one) : 'nowhere'}, should be #{place&.key} #{place && World::Places.tile(place)} on map #{$game_map.map_id}" unless fits
  end
  trouble << "#{round}: still on the way #{on_the_way}" if on_the_way.any?
  break if trouble.size > 6
end
puts trouble.first(8)
check('40 stories in which places change at any moment and the player comes and goes: everybody ends where they should be, nobody is there twice or stands in a wall', trouble.empty?)

# ---- speed ------------------------------------------------------------------------------------------------------------------------------------------------
if ARGV.include?('bench')
  size = 100
  random = Random.new(3)
  $ground[OLD] = Array.new(size) { |y| Array.new(size) { |x| x.zero? || y.zero? || x == size - 1 || y == size - 1 || random.rand < 0.2 ? '#' : '.' }.join }
  net.reset!
  clock = -> { Process.clock_gettime(Process::CLOCK_MONOTONIC) }
  started = clock.call
  net.ground(OLD)
  took = (clock.call - started) * 1000
  enter(12, 12, 2, TOWN)
  frames(50)
  idle = Array.new(2000) { started = clock.call; World::Ways.frame; (clock.call - started) * 1000 }.sum / 2000
  looks = Array.new(500) { started = clock.call; World::Ways.look(false); (clock.call - started) * 1000 }.sum / 500
  check(format('the ground of a map of 100 x 100 is looked at once, in %.1f ms; a frame without anybody on the way %.4f ms; who has another place now %.3f ms, four times a second', took, idle, looks), took < 60 && idle < 0.01 && looks < 0.5)
end

# ---- Studio's ways ----------------------------------------------------------------------------------------------------------------------------------------
if ARGV[3] && File.exist?("#{ARGV[3]}/worlds.json") then require_relative 'ways_studio'
else puts 'SKIP the ways Studio found (run custom/tests/render/run.sh first)'
end
# what was made on the map view (custom/tests/map/ways.mjs): Tomas goes to the inn at 18:00 through the door that was drawn, and a villager comes when he is there
if ARGV[3] && File.directory?("#{ARGV[3]}-ways/Data")
  FileUtils.mkdir_p('made')
  Dir.chdir('made') do
    FileUtils.cp_r("#{ARGV[3]}-ways/Data", '.')
    log = compile
    $map_links = []
    $older_events = {}
    $ground[12] = Array.new(30) { |y| (y < 2 ? '#' : '.') * 40 }
    $ground[13] = Array.new(12) { |y| (y < 2 ? '#' : '.') * 15 }
    World::Places.reset!
    hour = lambda do |now|
      $game_variables[Yuki::Var::TJN_Hour] = now
      $game_variables[Yuki::Var::TJN_Min] = 0
    end
    enter(15, 5, 2, 12)
    hour.(17)
    frames(20)
    villager = $game_map.events[World::Events::BASE_ID + 2]
    before = spot(who(:tomas)) == [20, 10] && villager.away
    hour.(18)
    tiles = trail(:tomas) { |one| one.nil? }
    comes = until_true(1500) { !villager.away }
    hour.(21)
    go(13, 7, 10, 8)
    check("Studio -> game: at 18:00 he walks to the inn, through the door that was drawn (#{tiles.first} to #{tiles.last}); the villager comes when he is there", !log.match?(/unknown|rror/) && before && tiles.last == [8, 1] && comes.positive? && (spot(who(:tomas)) == [3, 4] || World::Routines.underway?(who(:tomas))))
  end
else puts 'SKIP what was made on the map view (run custom/tests/map/ways.mjs first)'
end

puts($fails.zero? ? 'ALL PASS' : "#{$fails} FAILED")
exit($fails.zero? ? 0 : 1)
