# Somebody comes along with the player (Habitat H5.2: World::Companions), poses, and "everyone in the picture". PSDK's own followers, characters
# and maps (stage_driver.rb); last with PSDK's real Yuki::FollowMe, so that a Pokémon walks behind them.
# Usage: ruby world_companions_test.rb <PSDK scripts folder> <empty work folder> [bench]
require 'fileutils'
HARNESS_DIR = ARGV[0]
require_relative 'stage_driver'

# ---- Studio data --------------------------------------------------------------------------------------------------------------------------
def with(who, yes = true) = yes ? { kind: 'with_player', who: who } : { not: { kind: 'with_player', who: who } }
def along(who, what = 'join') = { kind: 'companion', do: what, who: who }
def changes(*effects) = block('effects', effects: effects)
def pose(who, picture = 'kneeling.png', **more) = block('pose', who: who, do: 'take', picture: picture, column: 2, motion: 'still', seconds: 1, wait: true, **more)
put('worldStates/v', klass: 'StateGroup', id: 1, dbSymbol: 'v', path: '', description: '', entries: [flags(1), flags(2)])
state = ->(id, condition, look = nil) { { id: id, name: id, condition: condition, movement: { moveSpeed: 2, moveType: 1 }, **(look ? { appearance: { appearance: { characterName: look } } } : {}) } }
put('events/lyra_npc', klass: 'Event', id: 1, dbSymbol: 'lyra_npc', csvFileId: 500_001, character: 'lyra', commands: {}, states: [
      state.('sad', is(1), 'lyra_sad'), state.('proud', with('doran'), 'lyra_proud'), state.('free', { all: [] })
    ])
person = lambda do |id, name, places, lines = [{ key: 1, kind: 'talk', text: 1 }], **more|
  put("characters/#{name}", { klass: 'Character', id: id, dbSymbol: name, csvFileId: 700_000 + id, sprite: "npc_#{name}", lines: lines, places: places }.merge(more))
end
person.(1, 'doran', [{ key: 'cell', map: 13, x: 1, y: 1, direction: 2, when: is(2) }, { key: 'home', map: 12, x: 5, y: 5, direction: 2 }],
        [{ key: 1, kind: 'talk', text: 1 }, { key: 2, kind: 'talk', text: 2, when: with('this') }, { key: 3, kind: 'talk', text: 3, when: { all: [with('doran'), { kind: 'map', maps: [13] }] } }])
person.(2, 'vex', [])
person.(3, 'lyra', [{ key: 'p1', map: 12, x: 20, y: 5, direction: 4, event: 'lyra_npc' }])
person.(4, 'mira', [{ key: 'p1', map: 13, x: 4, y: 4, direction: 2 }])
person.(5, 'guard', [{ key: 'p1', map: 12, x: 9, y: 9, direction: 6 }], behaviours: [{ kind: 'trainer', trainer: 'guard', sight: 8 }])
put('characterTypes/sailor', klass: 'CharacterType', id: 1, dbSymbol: 'sailor', csvFileId: 720_000, sprites: %w[sailor], lines: [])
put('eventPlacements/map012', klass: 'EventPlacements', id: 12, dbSymbol: 'map012', mapId: 12, csvFileId: 740_012, nextUid: 9, placements: [
      { uid: 1, x: 10, y: 11, direction: 6, who: '@sailor' }, { uid: 2, x: 28, y: 14, direction: 2, who: '@sailor' },
      { uid: 3, x: 14, y: 12, direction: 2, behaviours: [{ kind: 'sign', text: 4 }] }
    ])
$ground[12] = ['..............................',
               '.........................###..',
               '.........................#.#..',
               '.........................###..',
               '...######.....................',
               '...#.....................#####', #
               '...######................#....', #
               '.........................#.###',
               '...........#######.......#.#..', # a narrow passage at x 26, y 6 to 10
               '...........#.....#.......#.#..',
               '...........#######.......#.#..',
               '..............................',
               '..............................',
               '..............................',
               '..............................',
               '..............................']
$ground[13] = ['############', '#..........#', '#..........#', '#..........#', '#..........#', '#..........#', '#..........#', '#..........#', '#..........#', '#####.######']
$ground[14] = Array.new(16) { '..........' } # lies east of map 12
number = 0
scene = ->(name, blocks, **more) { put("conversations/#{name}", { klass: 'Conversation', id: number += 1, dbSymbol: name, csvFileId: 600_000, character: '', blocks: blocks }.merge(more)) }
GO = { map: 13, x: 5, y: 5, direction: 8 }.freeze
cast = [{ key: 'other', name: 'Other', look: { type: 'sailor' } }, { key: 'boat', name: 'Boat', look: { picture: 'boat' } }]
scene.('off', [walk('doran', at(16, 12)), say])
scene.('gone', [walk('doran', OUT), say])
scene.('come_on', [say, changes(along('doran')), walk('player', { kind: 'steps', direction: 4, count: 6 }), say])
scene.('arrest', [walk('doran', { kind: 'steps', direction: 6, count: 3 }), changes(along('doran', 'leave')), say, walk('player', { kind: 'steps', direction: 4, count: 3 }), say])
scene.('led_away', [walk('doran', OUT), changes(along('doran', 'leave')), say])
scene.('travel', [walk('doran', at(9, 12)), block('go_to', to: GO), say, turn('doran', { who: 'player' }), say])
scene.('turns', [turn('doran', { direction: 8 }), say])
scene.('kneel', [pose('doran', wait: false), say, turn('doran', { direction: 4 }), say, block('effects', effects: [set(1)]), say, block('pose', who: 'doran', do: 'end'), say])
scene.('fixed', [pose('doran', direction: 6, column: 4), turn('doran', { direction: 8 }), say, walk('doran', { kind: 'steps', direction: 2, count: 1 }), say])
scene.('falls', [pose('doran', motion: 'once', direction: 2, seconds: 0.5), say, pose('doran', motion: 'loop', seconds: 0.5, wait: false), say])
scene.('hero', [pose('player', 'sitting'), say])
scene.('nothing', [pose('doran', ''), say])
scene.('crowd', [appear('+other', at(12, 13)), appear('+boat', at(13, 13)), turn('*', { who: 'player' }), block('bubble', who: '*', emotion: 'exclamation', wait: true), say], cast: cast)
$file_texts[600_000] = { 1 => 'Words.' }
$file_texts[700_001] = { 0 => 'Doran', 1 => 'At home.', 2 => 'With you.', 3 => 'With you in the cellar.' }
$file_texts[720_000] = { 0 => 'Sailor' }
$file_texts[740_012] = { 4 => 'A sign.' }
log = compile
check('Studio2PSDK compiles the new question, change and steps', !log.match?(/unknown|rror/) && $game_data[:conversations][:kneel].nodes.map(&:op).count(:stage_pose) == 2)

def dump(*things) = ENV['DUMP'] && puts("  dump: #{things.inspect}")
# ---- helpers ------------------------------------------------------------------------------------------------------------------------------
def join(*names) = capture { names.each { |name| World::Effects.run([{ 'kind' => 'companion', 'do' => 'join', 'who' => name.to_s }]) } }
def stay(name) = capture { World::Effects.run([{ 'kind' => 'companion', 'do' => 'leave', 'who' => name.to_s }]) }
def gap(one, other) = (one.x - other.x).abs + (one.y - other.y).abs
# Walks the player some tiles; the block is asked every frame
def go(direction, tiles = 1, limit = 2000)
  capture do
    tiles.times do
      from = spot($game_player)
      Input.held = direction
      count = 0
      until spot($game_player) != from || (count += 1) > 40
        frame
        yield if block_given?
      end
      Input.held = nil
      while $game_player.moving? && (limit -= 1).positive?
        frame
        yield if block_given?
      end
    end
  end
end
def behind?(name) = who(name) && who(name).companion&.joined && gap(who(name), $game_player) <= 1
def rest = capture { frames(40) }
def line_order
  one = $game_player
  names = []
  names << (one.is_a?(World::PlacedEvent) ? one.world_event.character : :pokemon) while (one = one.follower) && names.size < 9
  names
end
def talk
  capture { frames(2) } # everybody has arrived
  $game_player.check_event_trigger_there([0])
  count = 0
  capture { frames(2); frame while $game_system.map_interpreter.running? && (count += 1) < 400 }
end
World.trace = true

# ---- joining and walking -------------------------------------------------------------------------------------------------------------------
enter(12, 12)
check('nobody comes along in a new game', $world.companions == [] && line_order == [])
join(:doran)
paces = []
ways = []
capture { 200.times { frame; ways << spot(who(:doran)); paces << who(:doran).move_speed } }
check('he walks up to the player, round the house, one step at a time, quickly', behind?(:doran) && ways.uniq.all? { |x, y| $ground[12][y][x] == '.' } && ways.uniq.each_cons(2).all? { |a, b| (a[0] - b[0]).abs + (a[1] - b[1]).abs == 1 } && paces.max > 3 && who(:doran).move_speed <= 4)
check('... looks as his event says for that', who(:doran).character_name == 'npc_doran' && !who(:doran).nil?)
trail = []
places = []
[[6, 5], [2, 2], [4, 7], [8, 1], [6, 2]].each { |direction, tiles| tiles.times { trail << spot($game_player); go(direction); places << spot(who(:doran)) } }
check('from then on he stands on the tile the player just left', places[1..] == trail[1..] && behind?(:doran))
dump(places, trail)
back = spot(who(:doran))
go(4, 1)
check('he blocks nothing: the player walks back through him', gap(who(:doran), $game_player) <= 1 && spot($game_player) == back)
paces = []
$game_player.instance_variable_set(:@move_speed, 4)
go(4, 5) { paces << who(:doran).move_speed }
check('he keeps the pace of the player', paces.last == 4 && behind?(:doran))
$game_player.instance_variable_set(:@move_speed, 3)
rest
check('while the player stands still he does too, although his event says "walks around"', spot(who(:doran)).then { |now| rest; spot(who(:doran)) == now })

rest
2.times { go(6, 1) }
$game_player.direction = 2
$game_player.jump(0, 2) # as down a ledge
rest
apart = gap(who(:doran), $game_player)
jumped = false
go(6, 1) { jumped ||= who(:doran).jumping? }
rest
check('down a ledge: he jumps behind the player', apart == 2 && jumped && behind?(:doran) && line_order == [:doran])

enter(26, 12, 8)
join(:lyra)
capture { frames(260) }
go(8, 5)
go(2, 4)
check('into a narrow passage and out again', behind?(:lyra) && spot($game_player) == [26, 11])
check('a look that asks "is with the player" is taken on at once', who(:lyra).character_name == 'npc_lyra' && (join(:doran); rest; who(:lyra).character_name == 'lyra_proud'))
who(:lyra).then { |lyra| go(4, 1); $game_map.need_refresh = false; go(4, 1) { capture { set_state('v.flag1', true) } if lyra.moving? } }
check('the story changes her look in mid-walk: she walks on', who(:lyra).character_name == 'lyra_sad' && behind?(:lyra) && who(:lyra).through)

# ---- lines ---------------------------------------------------------------------------------------------------------------------------------
enter(6, 7, 6)
$game_player.moveto(5, 7)
join(:doran)
capture { frames(200) }
go(6, 2)
go(2, 1)
$said.clear
$game_player.direction = { [0, -1] => 8, [0, 1] => 2, [-1, 0] => 4, [1, 0] => 6 }[[who(:doran).x - $game_player.x, who(:doran).y - $game_player.y]]
talk
check('talking to him: his own lines, also those for "is with the player"', $said.join.end_with?('With you.'))
dump($said, spot($game_player), spot(who(:doran)), $game_player.direction, $game_player.follower.class)
check('... and he turned to the player', gap(who(:doran), $game_player) == 1)
join(:lyra)
capture { frames(260) }
check('two walk one behind the other, in the order they joined', line_order == %i[doran lyra] && gap(who(:lyra), who(:doran)) <= 1)
2.times { go(6, 1) }
$game_player.direction = 6
$game_player.instance_variable_set(:@x, who(:lyra).x - 1) # as if the player had walked round to her
$game_player.instance_variable_set(:@y, who(:lyra).y)
$file_texts[700_003] = { 0 => 'Lyra', 1 => 'I am Lyra.' }
$said.clear
$game_player.check_event_trigger_there([0])
capture { 100.times { $game_system.map_interpreter.update } }
check('... one can talk to the second as well', $said.join.include?('I am Lyra.'))
dump($said, spot($game_player), spot(who(:lyra)), $game_player.direction)

# ---- his places, trainers ------------------------------------------------------------------------------------------------------------------
enter(12, 12)
join(:doran)
capture { frames(200) }
check('nobody is in two places', $game_map.events.each_value.count { |e| e.is_a?(World::PlacedEvent) && e.world_event.character == :doran } == 1)
capture { $game_screen.start_tone_change(Tone.new(-255, -255, -255, 0), 0); frames(20); $game_screen.start_tone_change(Tone.new(0, 0, 0, 0), 0) }
check('a black screen does not send him home', behind?(:doran))
stay(:doran)
rest
here = spot(who(:doran))
check('"stays behind": he stands there while the player sees him, in the way as before', line_order == [] && who(:doran).companion.nil? && !who(:doran).through && gap(who(:doran), $game_player) <= 1)
go(4, 3)
check('... and follows nobody', spot(who(:doran)) == here)
capture { $game_map.display_x = 128 * 200; frames(40) }
check('... then he is where his place says', spot(who(:doran)) == [5, 5])
enter(12, 11)
join(:guard)
capture { frames(200) }
check('a trainer who comes along does not challenge the player', World::Jobs.instance_variable_get(:@lookers).keys.none? { |looker| World::Jobs.wants_fight?(looker) } && $game_system.map_interpreter.running? == false && !World::Jobs.at_work?(who(:guard)))

# ---- other maps --------------------------------------------------------------------------------------------------------------------------
def warp(map, x, y, direction = 2)
  $game_temp.player_new_map_id = map
  $game_temp.player_new_x = x
  $game_temp.player_new_y = y
  $game_temp.player_new_direction = direction
  $game_temp.player_transferring = true
  capture { frame }
end
enter(12, 12)
join(:doran, :lyra)
capture { frames(300) }
warp(13, 5, 5, 8)
check('through a door: both are there before anything is drawn, behind the player', [who(:doran), who(:lyra)].map { |one| spot(one) } == [[5, 6], [5, 7]] && line_order == %i[doran lyra] && $game_map.events.size == 3)
dump(spot($game_player), spot(who(:doran)), spot(who(:lyra)), line_order, $game_map.events.keys)
go(8, 3)
check('... and walk on', spot(who(:doran)) == [5, 3] && spot(who(:lyra)) == [5, 4])
$said.clear
$game_player.direction = 2
talk
check('... with their lines for this map', $said.join.end_with?('With you in the cellar.'))
dump($said, spot($game_player), spot(who(:doran)))
warp(13, 5, 9, 2)
check('nobody stands in a wall: on the tile of the player, drawn behind', [who(:doran), who(:lyra)].all? { |one| $ground[13][one.y][one.x] == '.' } && (gap(who(:doran), $game_player).positive? || who(:doran).screen_z < $game_player.screen_z))
warp(13, 1, 1, 2)
check('in a corner (no tile behind): on the tile of the player, drawn behind', spot(who(:doran)) == [1, 1] && who(:doran).screen_z < $game_player.screen_z)
go(6, 2)
check('... and they step out as the player walks', spot(who(:doran)) == [2, 1] && gap(who(:lyra), who(:doran)) <= 1)
warp(12, 20, 12)
check('back on the map of his home: still nobody twice', $game_map.events.each_value.count { |e| e.is_a?(World::PlacedEvent) && %i[doran lyra].include?(e.world_event.character) } == 2 && behind?(:doran))
warp(12, 2, 13, 6)
check('a warp on the same map', spot(who(:doran)) == [1, 13] && line_order == %i[doran lyra])

# over the border of two maps that lie side by side
Data = Struct.new(:map_id, :offset_x, :offset_y, :side, :map)
def link(*maps) = Yuki::MapLinker.map_datas = maps.map { |id, x, side| Data.new(id, x, 0, side, Tiles.new($ground[id][0].size, 16)) }
link([12, 0, :self], [14, -30, :east])
enter(27, 12, 6)
join(:doran)
capture { frames(400) }
go(6, 2)
before = [who(:doran).x - $game_player.x, who(:doran).y - $game_player.y]
Yuki::MapLinker.map_datas = [Data.new(12, 0, 0, :self, Tiles.new(30, 16)), Data.new(14, -30, 0, :east, Tiles.new(10, 16))]
World::Places.define_singleton_method(:walked_over?) { |_| true }
warp(14, $game_player.x - 30 + 1, 12, 6) # one tile on: PSDK moves the player over when the step is done
check('over the border: he is as far behind as before, nobody jumps', before == [-1, 0] && [who(:doran).x - $game_player.x, who(:doran).y - $game_player.y] == before && line_order == [:doran])
dump(before, spot($game_player), spot(who(:doran)), line_order)
World::Places.singleton_class.send(:remove_method, :walked_over?)
Kernel.load(File.join(HARNESS_DIR, '4_Systems_810_World_Places.rb'))
Yuki::MapLinker.map_datas = nil
go(6, 2)
check('... and walks on over there', behind?(:doran) && who(:doran).x == $game_player.x - 1)

# ---- bike and water -----------------------------------------------------------------------------------------------------------------------
enter(12, 12)
join(:doran, :lyra)
capture { frames(300) }
$game_player.instance_variable_set(:@state, :cycling)
go(6, 4)
check('on a bike nobody sees them and nobody stands in the way', [who(:doran), who(:lyra)].all? { |one| one.transparent && one.over_trigger? && one.through } && line_order == [])
$game_player.instance_variable_set(:@state, :walking)
go(6, 3)
check('... off the bike they step out behind the player', [who(:doran), who(:lyra)].none?(&:transparent) && behind?(:doran) && line_order == %i[doran lyra])
$game_player.instance_variable_set(:@surfing, true)
capture { frames(3) }
hidden = who(:doran).transparent
play(:turns)
check('a scene that needs him shows him, on the water too; then he is hidden again', hidden && (capture { frames(3) }; who(:doran).transparent) && clean?)
$game_player.instance_variable_set(:@surfing, false)

# ---- scenes ------------------------------------------------------------------------------------------------------------------------------
enter(12, 12)
join(:doran, :lyra)
capture { frames(300) }
order = []
play(:off) { order << line_order }
check('a scene has him to itself, the others stay with the player', order.last(20).first == [:lyra] && spot(who(:doran)) == [16, 12])
capture { frames(120) }
check('... afterwards he comes back to the player, in his old place', behind?(:doran) && line_order == %i[doran lyra] && clean?)
was = who(:doran)
play(:gone) { was = nil if who(:doran).nil? }
capture { frames(3) }
check('a scene that forgets to let him go: he is back afterwards', was.nil? && behind?(:doran))
dump(was, spot($game_player), spot(who(:doran)), $log[-600..])
enter(12, 12)
feet = []
play(:come_on) { feet << [spot($game_player), spot(who(:doran))] }
capture { frames(120) }
check('"comes along" in a scene: he sets out at once, while the scene goes on', feet.map(&:last).uniq.size > 5 && behind?(:doran) && spot($game_player) == [6, 12] && $world.companions == [:doran] && clean?)
play(:arrest)
stood = spot(who(:doran))
check('"stays behind" in a scene: he stays where the scene has him while the player walks away', stood == [stood[0], 12] && spot($game_player) == [3, 12] && gap(who(:doran), $game_player) >= 5 && $world.companions == [] && !who(:doran).through)
rest
capture { $game_map.display_x = 128 * 200; frames(40) }
check('... and is home once nobody looks', spot(who(:doran)) == [5, 5])
enter(12, 12)
join(:doran)
capture { frames(200) }
play(:led_away)
capture { frames(60) }
check('led away and left behind: gone for good', who(:doran).nil? && line_order == [])
enter(12, 12)
join(:doran)
capture { frames(200) }
play(:travel)
check('"Go to" in a scene: he is there too, and can be directed', $game_map.map_id == 13 && gap(who(:doran), $game_player) <= 1 && $said.size == 2 && clean?)
capture { frames(5) }
check('... and is with the player afterwards', line_order == [:doran])

# ---- saves, checkpoints, deleted people -----------------------------------------------------------------------------------------------------
enter(12, 12)
join(:doran, :lyra)
capture { frames(300) }
go(6, 3)
spots = [spot(who(:doran)), spot(who(:lyra))]
kept = Marshal.load(Marshal.dump($world))
capture { $game_map.send(:save_events) }
saved = $game_map.world_saved_positions
here = spot($game_player)
capture do
  new_game
  PFM.game_state.world = $world = kept
  $game_player.moveto(*here)
  $game_map.instance_variable_set(:@events_info, saved)
  $game_map.setup(12)
end
check('saved and loaded: both where they were', [spot(who(:doran)), spot(who(:lyra))] == spots && (capture { frames(2) }; line_order == %i[doran lyra]))
old = PFM::World.allocate
old.instance_variable_set(:@version, 6)
old.migrate!
check('a save from before H5.2: nobody comes along', old.companions == [] && old.version == PFM::World::VERSION)
$world.companions << :deleted_person
capture { frames(5) }
check('somebody who was deleted in Studio is left out', line_order == %i[doran lyra])
check('only named characters can come along', (World::Companions.join('@sailor'.to_sym); World::Companions.join(nil); $world.companions.size == 3))

# ---- poses ------------------------------------------------------------------------------------------------------------------------------
def looks_of(name)
  seen = []
  play(name) { (d = who(:doran)) && $said.size.positive? && (seen[$said.size - 1] ||= [d.character_name, d.direction, d.pattern]) }
  seen
end
enter(7, 7)
seen = looks_of(:kneel)
check('a pose: another picture, one part of it, the row he looks to', seen[0] == ['kneeling', 2, 1] && seen[1] == ['kneeling', 4, 1])
dump(seen)
check('... also when the story changes his look; then he is himself again, as he looks now', seen[2] == ['kneeling', 4, 1] && seen[3][0] != 'kneeling' && who(:doran).character_name == 'npc_doran' && clean?)
enter(7, 7)
seen = looks_of(:fixed)
check('a fixed row: turning shows only afterwards; walking ends the pose', seen[0] == ['kneeling', 6, 3] && seen[1][0] == 'npc_doran' && spot(who(:doran)) == [5, 6].then { spot(who(:doran)) })
enter(7, 7)
parts = []
took = play(:falls) { (d = who(:doran)) && parts << [$said.size, d.pattern] }
check('a movement that is played once stays at its last part; one that goes on begins again', parts.select { |n, _| n.zero? }.map(&:last).uniq.last(4) == [0, 1, 2, 3] && parts.select { |n, _| n == 1 }.map(&:last).uniq.first == 3 && (parts.select { |n, _| n == 2 }.map(&:last).uniq.size == 4 || took < 80))
dump(parts.uniq, took)
check('... and he has his own picture after the scene', who(:doran).character_name == 'npc_doran')
enter(7, 7)
$game_player.instance_variable_set(:@charset_base, 'red')
$game_player.define_singleton_method(:update_appearance) { |pattern = 0| set_appearance('red_walk') && @pattern = pattern }
during = nil
play(:hero) { during ||= $game_player.character_name if $said.any? }
check('the player too', during == 'sitting' && $game_player.character_name == 'red_walk')
play(:nothing)
check('a pose without a picture is left out, and the console says so', $log.include?('without a picture') && $said.last == 'Words.')

# ---- everyone -------------------------------------------------------------------------------------------------------------------------------
enter(12, 12)
Yuki::Particles.shown&.clear
play(:crowd)
people = [who(:doran), who(:lyra), who(:guard), $game_map.events[World::Events::BASE_ID + 1]].compact.select { |one| World::Places.on_screen?(one.x, one.y) }
bubbles = Yuki::Particles.shown.map(&:last)
other = extras.find { |one| one.character_name == 'sailor' }
boat = extras.find { |one| one.character_name == 'boat' }
check('everyone in the picture looks and has a bubble: people and extras, no signs, no things, not the player', people.size >= 3 && (people - bubbles).empty? && bubbles.include?(other) && !bubbles.include?(boat) && !bubbles.include?($game_player) && bubbles.none? { |one| one.is_a?(World::PlacedEvent) && one.placement.thing } && bubbles.uniq.size == bubbles.size)
check('... towards the player', $game_map.events[World::Events::BASE_ID + 1].direction == 6 && other.direction == 8 && boat.direction == 2)

# ---- a Pokémon that follows: PSDK's real Yuki::FollowMe --------------------------------------------------------------------------------------
engine = PsdkLoader.read(HARNESS_DIR, '4_Systems_003_Map_Engine.rb')
start = engine.index { |l| l.start_with?('  module FollowMe') }
stop = (start...engine.size).find { |i| engine[i].start_with?('  end') }
Yuki.send(:remove_const, :FollowMe)
class Spriteset_Map; end
PFM.const_set(:Pokemon, Class.new) unless PFM.const_defined?(:Pokemon)
SpriteOf.class_eval { attr_accessor :z; def update = @z = 0; def disposed? = false } # a picture of a follower
eval("module Yuki\n#{engine[start..stop].join.gsub(/^.*Graphics\.on_start.*$/, '')}end\n", TOPLEVEL_BINDING)
Yuki::FollowMe.define_singleton_method(:follower_entities) { $follows }
class Scene_Map
  alias without_follow_me update_map_logic
  def update_map_logic = (without_follow_me; Yuki::FollowMe.update)
end
Entity = Struct.new(:character_name)
$follows = [Entity.new('241')]
enter(12, 12)
Yuki::FollowMe.init(:viewport)
$game_switches[Yuki::Sw::FM_Enabled] = true
capture { frames(3) }
pokemon = -> { Yuki::FollowMe.get_follower(0) }
check('a Pokémon follows alone as always', line_order == [:pokemon])
join(:doran, :lyra)
capture { frames(300) }
check('with people along it walks behind them', line_order == %i[doran lyra pokemon])
[[6, 4], [2, 2], [4, 5], [2, 1], [6, 3]].each { |direction, tiles| go(direction, tiles) }
check('... all four in a line, each on the tile the one before left', gap($game_player, who(:doran)) == 1 && gap(who(:doran), who(:lyra)) == 1 && gap(who(:lyra), pokemon.call) == 1 && [$game_player, who(:doran), who(:lyra), pokemon.call].map { |one| spot(one) }.uniq.size == 4)
play(:off)
check('... during a scene the rest stay together', line_order.first(2) == %i[lyra pokemon])
capture { frames(150) }
check('... and afterwards the line is whole again', line_order == %i[doran lyra pokemon])
stay(:doran)
stay(:lyra)
capture { frames(60) }
near = gap($game_player, pokemon.call) == 1
go(4, 3)
check('they stay behind: the Pokémon comes up to the player again', near && line_order == [:pokemon] && gap($game_player, pokemon.call) == 1)

# ---- many things in any order -----------------------------------------------------------------------------------------------------------------
random = Random.new(5)
bad = []
(ARGV[2] == 'bench' ? 150 : 60).times do |round|
  enter(random.rand(9..22), 12)
  $game_switches[Yuki::Sw::FM_Enabled] = true
  Yuki::FollowMe.init(:viewport)
  $follows = random.rand(2).zero? ? [] : [Entity.new('241')]
  25.times do
    case random.rand(12)
    when 0 then join(%i[doran lyra guard][random.rand(3)])
    when 1 then stay(%i[doran lyra guard][random.rand(3)])
    when 2 then warp(*[[13, random.rand(1..10), random.rand(1..8)], [12, random.rand(0..29), random.rand(11..15)]][random.rand(2)], [2, 4, 6, 8][random.rand(4)])
    when 3 then play(%i[off gone turns kneel arrest crowd][random.rand(6)])
    when 4 then $game_player.instance_variable_set(:@state, %i[cycling walking][random.rand(2)])
    when 5 then capture { set_state('v.flag1', random.rand(2).zero?) }
    else go([2, 4, 6, 8][random.rand(4)], random.rand(1..6))
    end
  end
  $game_player.instance_variable_set(:@state, :walking)
  capture { frames(500) }
  with = $world.companions
  bad << [round, :line, with, line_order] unless line_order == with + ($follows.empty? ? [] : [:pokemon])
  chain = [$game_player, *with.map { |name| who(name) }]
  bad << [round, :apart, chain.map { |one| spot(one) }] unless chain.none?(&:nil?) && chain.each_cons(2).all? { |a, b| gap(a, b) <= World::Companions::LOST }
  bad << [round, :twice] unless %i[doran lyra guard].all? { |name| $game_map.events.each_value.count { |e| e.is_a?(World::PlacedEvent) && !e.away && e.world_event.character == name } <= 1 }
  bad << [round, :unclean] if World::Stage.active? || $game_map.events.each_value.any?(&:world_actor)
  bad << [round, :leftover] if $game_map.events.each_value.any? { |e| e.is_a?(World::PlacedEvent) && e.companion && !with.include?(e.world_event.character) }
end
check("random journeys (joining, leaving, doors, bikes, scenes): everybody is in line at the end#{bad.empty? ? '' : " #{bad.first(4).inspect}"}", bad.empty?)

# ---- "Morning at home" as it was written in Studio with keyboard and mouse (custom/tests/scenes/along.mjs) ------------------------------------------
studio = ARGV[3] && "#{ARGV[3]}-along"
if studio && Dir.exist?(studio)
  $follows = []
  back_to = Dir.pwd
  FileUtils.rm_rf('studio')
  FileUtils.mkdir_p('studio')
  Dir.chdir('studio')
  FileUtils.cp_r("#{studio}/Data", '.')
  log = compile
  JSON.parse(File.read("#{studio}/texts.json")).each { |file, rows| $file_texts[file.to_i] = rows.each_with_index.to_h { |text, i| [i, text] } }
  $ground[12] = ['#' * 40, '#' * 40] + Array.new(28) { |i| i == 10 ? "....#{'#' * 11}#{'.' * 25}" : '.' * 40 }
  enter(18, 20)
  shown = []
  took = play(:morning) { (d = who(:doran)) && $said.any? && (shown[$said.size - 1] ||= [d.character_name, d.direction, d.pattern, gap(d, $game_player)]) }
  words = $said.map { |text| text.sub(/\A:\[.*?\]:/, '') }
  check('Studio -> game: "Morning at home" compiles and is played to its end', !log.match?(/morning|unknown/) && took.positive? && words == ['Money is short again.', 'Come on.', 'To the market.'] && clean? && !$log.include?('[Scene]'))
  check('... he walks over; the part of the picture that was clicked; himself again', shown[0][3] == 1 && shown[1][0, 3] == ['npc_b', 8, 1] && shown[2][0] != 'npc_b')
  capture { frames(60) }
  go(6, 3)
  $said.clear
  $game_player.direction = 4
  talk
  check('... and comes along, with his line for that', behind?(:doran) && $said.join.end_with?('Stay close.'))
  Dir.chdir(back_to)
else
  puts 'SKIP Studio -> game: Morning at home (run custom/tests/scenes/along.mjs first)'
end

if ARGV[2] == 'bench'
  enter(12, 12)
  time = ->(count, &work) { from = Process.clock_gettime(Process::CLOCK_MONOTONIC); count.times(&work); (Process.clock_gettime(Process::CLOCK_MONOTONIC) - from) * 1000 / count }
  none = time.(20_000) { World::Companions.frame }
  join(:doran, :lyra)
  capture { frames(300) }
  two = time.(20_000) { World::Companions.frame }
  puts "INFO nobody along: #{none.round(5)} ms a frame; two along: #{two.round(4)} ms"
  check('bench: no cost without them, under 0.05 ms with two', none < 0.002 && two < 0.05)
end
puts $fails.zero? ? 'All companion tests passed' : "#{$fails} failure(s)"
exit($fails.zero? ? 0 : 1)
