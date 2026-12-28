# Scenes that start where the player walks (Habitat H5.3): "the player is in ..." (condition inside, signals place.entered and place.left), situations
# with a scene that ask it, the opening scene of a game. PSDK's own player, map and interpreter (stage_driver.rb).
# Usage: ruby world_starts_test.rb <PSDK scripts folder> <empty work folder> [Studio's export folder]
require 'fileutils'
HARNESS_DIR = ARGV[0]
require_relative 'stage_driver'

INSIDE = ->(key) { { kind: 'inside', place: "map012.#{key}" } }
start = ->(uid, key, scene, condition, often = 'once') { { uid: uid, key: key, type: 'situation', scope: 'global', default: false, when: condition, then: [], repeat: often, scene: scene } }
put('worldStates/v', klass: 'StateGroup', id: 1, dbSymbol: 'v', path: '', description: '', entries: [
      flags(1), flags(2), flags(3),
      start.(10, 'yard', 'meet', { all: [INSIDE.('a1'), is(1)] }),
      start.(11, 'gate', 'short', { all: [INSIDE.('s1'), { all: [is(2)] }] }, 'every'),
      start.(12, 'cellar', 'short', { all: [{ kind: 'map', maps: [13] }, is(3)] }),
      start.(13, 'named', 'gone', { any: [INSIDE.('a9')] })
    ])
put('events/sign', klass: 'Event', id: 1, dbSymbol: 'sign', csvFileId: 500_001, commands: {}, states: [
      { id: 'near', name: 'near', condition: INSIDE.('a1'), appearance: { appearance: { characterName: 'near' } } }, { id: 'far', name: 'far', condition: { all: [] }, appearance: { appearance: { characterName: 'far' } } }
    ])
put('characters/doran', klass: 'Character', id: 1, dbSymbol: 'doran', csvFileId: 700_001, sprite: 'npc_doran', places: [{ key: 'p', map: 12, x: 2, y: 5, direction: 2 }],
                        lines: [{ key: 1, kind: 'talk', text: 1 }, { key: 2, kind: 'talk', text: 2, when: INSIDE.('a1') }])
put('eventPlacements/map012', klass: 'EventPlacements', id: 12, dbSymbol: 'map012', mapId: 12, csvFileId: 740_012, nextUid: 2, placements: [{ uid: 1, x: 15, y: 15, direction: 2, event: 'sign' }],
                              spots: [{ key: 's1', name: 'Gate', x: 4, y: 12, direction: 2 }], areas: [{ key: 'a1', name: 'Yard', rects: [{ x: 8, y: 7, w: 3, h: 3 }] }])
number = 0
scene = ->(name, blocks) { put("conversations/#{name}", klass: 'Conversation', id: number += 1, dbSymbol: name, csvFileId: 600_000, character: '', blocks: blocks) }
scene.('meet', [walk('doran', { kind: 'person', who: 'player', side: 'front' }), say])
scene.('short', [say])
$ground[12] = Array.new(16) { '.' * 20 }
$ground[13] = Array.new(12) { '.' * 12 }
$file_texts[600_000] = { 1 => 'Words.' }
$file_texts[700_001] = { 0 => 'Doran', 1 => 'Hello.', 2 => 'You are in my yard.' }
log = compile
check('Studio2PSDK compiles "the player is in ..."', !log.match?(/unknown|rror/))

# ---- helpers ------------------------------------------------------------------------------------------------------------------------------
$heard = []
def begin_at(x, y, map = 12)
  capture do
    new_game
    $said.clear
    $heard.clear
    yield if block_given?
    $game_player.moveto(x, y)
    $game_map.setup(map)
    $game_player.moveto(x, y)
    %i[place.entered place.left].each { |type| World::Signals.subscribe(type) { |signal| $heard << [type, signal.subject] } }
    frames(30)
  end
end
def hold(direction, count = 120)
  capture do
    Input.held = direction
    count.times { $game_system.map_interpreter.running? ? break : frame }
    Input.held = nil
    frames(300)
  end
end
def flag(number, value = true) = capture { set_state("v.flag#{number}", value) }
def with_place?(key) = World::Conditions.compile({ 'kind' => 'inside', 'place' => "map012.#{key}" }).call(nil)
World.trace = false

# ---- the question --------------------------------------------------------------------------------------------------------------------------
begin_at(5, 8)
before = with_place?('a1')
hold(6, 60)
check('inside is true only while the player is there', !before && (capture { $game_player.moveto(9, 8); frames(3) }; with_place?('a1')) && (capture { $game_player.moveto(12, 8); frames(3) }; !with_place?('a1')))
check('... walking in and out is announced; only the visit is remembered', $heard.include?([:'place.entered', :'map012.a1']) && $heard.last == [:'place.left', :'map012.a1'] && $world.happened.key?('place.entered:map012.a1') && $world.happened.keys.none? { |key| key.start_with?('place.left') })
sign = -> { $game_map.events.each_value.find { |event| event.is_a?(World::PlacedEvent) && event.x == 15 && event.y == 15 }.character_name }
out = sign.call
capture { $game_player.moveto(9, 8); frames(5) }
check('what stands on the map can change with it', out == 'far' && sign.call == 'near')
$said.clear
capture do
  $game_player.moveto(2, 6)
  frames(3)
  $game_player.direction = 8
  $game_player.check_event_trigger_there([0])
  frames(200)
end
outside = $said.dup
$said.clear
capture do
  who(:doran).moveto(9, 7)
  $game_player.moveto(9, 8)
  frames(3)
  $game_player.direction = 8
  $game_player.check_event_trigger_there([0])
  frames(200)
end
check('... and what people say', outside.join.include?('Hello.') && $said.join.include?('You are in my yard.'))
capture do
  $game_temp.player_new_map_id = 13
  $game_temp.player_new_x = $game_temp.player_new_y = 3
  $game_temp.player_new_direction = 2
  $game_temp.player_transferring = true
  frames(10)
end
check('another map: no longer inside', !with_place?('a1') && $heard.last == [:'place.left', :'map012.a1'])

# ---- scenes that start there ---------------------------------------------------------------------------------------------------------------
begin_at(5, 8)
hold(6)
check('without its "only when" nothing starts', $said.empty?)
flag(1)
capture { frames(60) }
check('when that becomes true while the player is elsewhere nothing starts either (with "visited" it did)', $said.empty? && !with_place?('a1'))
hold(4)
check('walking in starts it: Doran comes up to the player, who never pressed a key', $said == ['Words.'] && with_place?("a1") && (gap = (who(:doran).x - $game_player.x).abs + (who(:doran).y - $game_player.y).abs))
check('... at the first tile of the area, between two steps', spot($game_player) == [10, 8] && gap == 1 && clean?)
hold(4)
hold(6)
check('"only the first time"', $said.size == 1)
begin_at(9, 8)
flag(1)
capture { frames(300) }
check('already inside when the rest becomes true: it starts there', $said == ['Words.'])
begin_at(2, 12)
flag(2)
at = []
3.times { hold(6); at << spot($game_player); hold(4) }
check('"every time they walk in", also for a single tile, and on it', $said.size == 3 && at.uniq == [[4, 12]])

# ---- where a game begins ---------------------------------------------------------------------------------------------------------------------
begin_at(9, 8) { set_state('v.flag1', true) }
capture { frames(300) }
check('the opening scene: a new game that begins in the area', $said == ['Words.'])
begin_at(3, 3, 13) { set_state('v.flag3', true) }
capture { frames(300) }
check('... or on the map', $said == ['Words.'])
kept = Marshal.load(Marshal.dump($world))
capture do
  new_game
  $said.clear
  PFM.game_state.world = $world = kept
  World::Situations.on_game_ready
  $game_player.moveto(3, 3)
  $game_map.setup(13)
  frames(300)
end
check('... not again after loading', $said.empty?)
capture do
  new_game
  $said.clear
  set_state('v.flag1', true)
  World::Situations.as_it_is
  $game_player.moveto(9, 8)
  $game_map.setup(12)
  frames(300)
end
check('a test start inside does not start it: a scene from Studio would be played twice', $said.empty?)
hold(6)
hold(4)
check('... walking out and in again does', $said == ['Words.'])

# ---- made in Studio with the mouse (custom/tests/scenes/starts.mjs) ----------------------------------------------------------------------------
studio = ARGV[1] && ARGV[2] && "#{ARGV[2]}-starts"
if studio && Dir.exist?(studio)
  FileUtils.mkdir_p('studio')
  Dir.chdir('studio')
  FileUtils.cp_r("#{studio}/Data", '.')
  log = compile
  JSON.parse(File.read("#{studio}/texts.json")).each { |file, rows| $file_texts[file.to_i] = rows.each_with_index.to_h { |text, i| [i, text] } }
  $ground[12] = Array.new(30) { '.' * 40 }
  begin_at(12, 21)
  hold(6)
  capture { frames(300) } # Doran has far to go
  words = $said.map { |text| text.sub(/\A:\[.*?\]:/, '') }
  check('Studio -> game: the player walks into the yard, Doran comes, speaks and comes along', !log.match?(/unknown|rror/) && words == ['Money is short again.'] && spot($game_player) == [16, 21] && $world.companions == [:doran] && clean?)
  hold(4, 60)
  hold(6, 60)
  check('... once', $said.size == 1)
else
  puts 'SKIP Studio -> game: a scene in an area (run custom/tests/scenes/starts.mjs first)'
end

puts $fails.zero? ? 'All start tests passed' : "#{$fails} failure(s)"
exit($fails.zero? ? 0 : 1)
