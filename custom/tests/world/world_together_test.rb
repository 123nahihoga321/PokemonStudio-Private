# At the same time, skipping, black bars (Habitat H5.4). PSDK's own characters, player and map (stage_driver.rb), PSDK's own Interpreter#message; the message box
# only counts frames. Last: random scenes are watched, and skipped at a random frame: everyone, the camera, what the scene changed and the screen end the same;
# and scenes Studio wrote (together_studio.rb).
# Usage: ruby world_together_test.rb <PSDK scripts folder> <empty work folder> [bench] [Studio export folder]
require 'fileutils'
HARNESS_DIR = ARGV[0]
require_relative 'stage_driver'

# ---- PSDK's message, and a box that is read after some frames ----------------------------------------------------------------------------------------
source = PsdkLoader.read(HARNESS_DIR, '2_PSDK_Event_Interpreter.rb')
from = source.index { |l| l.start_with?('  def message(string, cancel_type = 0, *choices)') }
message = source[from..(from...source.size).find { |i| source[i] == "  end\n" }].join
skip = File.read(File.join(HARNESS_DIR, '4_Systems_822_World_Skip.rb'))[/^  def message\(string.*?^  end$/m]
Interpreter.class_eval("#{message.sub('def message', 'def world_skip_message')}\n#{skip}")
class Box
  attr_accessor :open, :left
  def terminate_message
    $game_temp.message_proc&.call
    $game_temp.message_text = $game_temp.message_proc = nil
    $game_temp.choice_max = 0
    @open = false
  end

  def update
    return unless $game_temp.message_text

    unless @open
      @open = $game_temp.message_window_showing = true
      @left = $reading
      $said << $game_temp.message_text
    end
    return if (@left -= 1).positive?

    $game_temp.choice_proc.call($answers.shift || 0) if $game_temp.choice_max.to_i.positive?
    terminate_message
    finalize_fade_out
  end

  private

  def finalize_fade_out = $game_temp.message_window_showing = false
end
$reading = 40
class Scene_Map
  def message_window = @message_window ||= Box.new
  alias bare_update update
  def update
    bare_update
    message_window.update
    World::Skip.draw
  end
end
class FakeVeil
  attr_reader :seen
  def initialize = (@seen = []; $veils = [*$veils, self])
  def show(*what) = @seen << what
  def dispose = $gone = $gone.to_i + 1
end
World::Skip.veil_class = FakeVeil
module Input
  class << self
    attr_accessor :down
    def press?(key) = down == key
  end
end

# Sound files of a known length: a wav of so many seconds (H5.4.1)
FILES = { 'Audio/ME/fanfare' => 2.0, 'Audio/SE/knock' => 0.5, 'audio/se/cries/094cry' => 0.75 }.freeze
def wav(seconds) = ['RIFF', 0, 'WAVE', 'fmt ', 16, 1, 1, 8000, 8000, 1, 8, 'data', (seconds * 8000).to_i].pack('a4Va4a4VvvVVvva4V') + "\x80".b * (seconds * 8000).to_i
module Audio
  class Driver
    private

    def try_load(name) = FILES[name] && wav(FILES[name])
  end
  def self.driver = @driver ||= Driver.new
end
class Object
  private

  def data_creature(id) = id == :gastly ? Struct.new(:forms).new([Struct.new(:form, :resources).new(0, Struct.new(:cry).new('094cry'))]) : nil
end
class Interpreter
  def give_item(item, count) = (message("got #{count} #{item}"); nil)
  def cry_pokemon(*) = $game_system.played << [:cry]
end

put('worldStates/v', klass: 'StateGroup', id: 1, dbSymbol: 'v', path: '', description: '', entries: [flags(1), flags(2), flags(3), { uid: 4, key: 'n', type: 'number', scope: 'global', variableId: 104, default: 0 }])
person = ->(id, name, places) { put("characters/#{name}", klass: 'Character', id: id, dbSymbol: name, csvFileId: 700_000 + id, sprite: "npc_#{name}", lines: [{ key: 1, kind: 'talk', text: 1 }], places: places) }
person.(1, 'doran', [{ key: 'home', map: 12, x: 5, y: 5, direction: 2 }])
person.(2, 'vex', [])
person.(3, 'lyra', [{ key: 'p1', map: 12, x: 20, y: 5, direction: 4 }])
person.(4, 'mira', [{ key: 'cell', map: 13, x: 4, y: 4, direction: 2, when: is(1) }, { key: 'p1', map: 12, x: 9, y: 12, direction: 2 }])
put('characterTypes/sailor', klass: 'CharacterType', id: 1, dbSymbol: 'sailor', csvFileId: 720_000, sprites: %w[sailor], lines: [])
put('eventPlacements/map012', klass: 'EventPlacements', id: 12, dbSymbol: 'map012', mapId: 12, csvFileId: 740_012, nextUid: 9, placements: [{ uid: 1, x: 10, y: 10, direction: 6, who: '@sailor' }], spots: [], areas: [{ key: 'a1', name: 'Path', rects: [{ x: 12, y: 13, w: 1, h: 1 }] }])
put('eventPlacements/map013', klass: 'EventPlacements', id: 13, dbSymbol: 'map013', mapId: 13, csvFileId: 740_013, nextUid: 3, placements: [])
$ground[12] = ['.' * 30] * 16
$ground[12] = $ground[12].each_with_index.map { |row, y| y == 8 ? "...#{'#' * 8}#{'.' * 19}" : row }
$ground[13] = ['.' * 20] * 15
$count = 0
scene = ->(name, blocks, **more) { put("conversations/#{name}", { klass: 'Conversation', id: ($count += 1), dbSymbol: name, csvFileId: 600_000, character: '', blocks: blocks }.merge(more)) }
def go(block, at = 0, after = nil) = block.merge(start: { at: at, after: after }.compact)
def together(*blocks) = block('together', blocks: blocks)
def screen(what, seconds = 0.5, **more) = block('screen', do: what, seconds: seconds, wait: true, **more)
def change(*effects) = block('effects', effects: effects)
def add(uid = 4, amount = 1) = { kind: 'add_state', uid: uid, amount: amount }
def id(block, name) = block.merge(id: name)
def north(who, count, **more) = walk(who, { kind: 'steps', direction: 8, count: count }, **more)

scene.('timed', [together(go(id(walk('doran', at(9, 5)), 'w')), go(camera('follow', by('doran'), seconds: 0.5), 0), go(turn('lyra', { direction: 8 }), 0.5), go(turn('mira', { direction: 8 }), 0, 'w'), go(block('bubble', who: 'mira', emotion: 'joy'), 0.5, 'w')), say])
scene.('longer', [together(go(id(walk('doran', at(15, 5)), 'w')), go(turn('mira', { direction: 8 }), 0, 'w')), say])
scene.('before', [together(go(id(walk('doran', at(9, 5)), 'w')), go(turn('mira', { direction: 8 }), -0.5, 'w'), go(id(camera('go', at(20, 5), seconds: 1), 'c')), go(turn('lyra', { direction: 8 }), -0.25, 'c')), say])
scene.('words', [together(go(say, 0), go(say, 0.2), go(walk('doran', at(9, 5)), 0.1), go(turn('lyra', { direction: 8 }), 0.3), go(turn('mira', { direction: 8 }), 0.1)), say])
scene.('circle', [together(go(id(walk('doran', at(9, 5)), 'a'), 0, 'b'), go(id(walk('lyra', at(18, 5)), 'b'), 0, 'a'), go(turn('mira', { direction: 8 }), 0, 'nobody'), go(block('wait', seconds: 5))), say])
scene.('behind', [together(go(walk('lyra', { kind: 'behind', who: 'doran' })), go(walk('doran', at(9, 5)), 1), go(walk('mira', { kind: 'behind', who: 'nobody' }))), say])
scene.('same_person', [together(go(walk('doran', at(9, 5))), go(walk('doran', at(9, 7)), 0.2)), say])
scene.('empty', [together, say])
sound = ->(file, channel = 'se', **more) { block('sound', do: 'play', channel: channel, file: file, volume: 100, pitch: 100, **more) }
up = ->(who) { turn(who, { direction: 8 }) }
# H5.4.1: what hangs on somebody who walks behind another, on a sound, on hops; changes as a part
near_him = appear('lyra', at(5, 4))
scene.('hangs_behind', [near_him, together(go(id(walk('lyra', { kind: 'behind', who: 'doran' }), 'f')), go(walk('doran', at(9, 5)), 1), go(up.('mira'), 0, 'f'), go(block('bubble', who: 'mira', emotion: 'joy'), -0.5, 'f')), say])
scene.('hangs_two', [near_him, together(go(id(walk('lyra', { kind: 'behind', who: 'doran' }), 'f')), go(id(walk('doran', at(9, 5)), 'w')), go(walk('doran', at(9, 7)), 0, 'w'), go(up.('mira'), 0, 'f')), say])
scene.('hangs_gap', [near_him, together(go(id(walk('lyra', { kind: 'behind', who: 'doran' }), 'f')), go(id(walk('doran', at(9, 5)), 'w')), go(walk('doran', at(9, 7)), 2, 'w'), go(up.('mira'), 0, 'f')), say])
scene.('hangs_stands', [together(go(id(walk('lyra', { kind: 'behind', who: 'doran' }), 'f')), go(up.('mira'), 0, 'f')), say])
scene.('hangs_chain', [together(go(id(walk('+guard', { kind: 'behind', who: 'lyra' }), 'g')), go(walk('lyra', { kind: 'behind', who: 'doran' })), go(walk('doran', at(9, 5)), 0.5), go(up.('mira'), 0, 'g')), say].unshift(appear('+guard', at(9, 9))), cast: [{ key: 'guard', name: 'Guard', look: { type: 'sailor' } }])
# each waits for the other: she walks behind him, he sets out when she is there
scene.('hangs_circle', [together(go(id(walk('lyra', { kind: 'behind', who: 'doran' }), 'f')), go(id(walk('doran', at(9, 5)), 'w'), 0.2, 'f'), go(up.('mira'), 0, 'f')), say])
scene.('hangs_skip', [near_him, together(go(id(walk('lyra', { kind: 'behind', who: 'doran' }), 'f')), go(walk('doran', at(9, 5)), 5), go(up.('lyra'), 0.2, 'f')), say])
scene.('jingle', [together(go(id(sound.('fanfare', 'me'), 'j')), go(up.('mira'), 0, 'j'), go(up.('lyra'), -0.5, 'j'), go(id(sound.('knock', pitch: 50), 'k')), go(up.('doran'), 0, 'k')), say])
scene.('cry', [together(go(id(block('sound', do: 'cry', creature: 'gastly'), 'c')), go(up.('mira'), 0, 'c')), say])
scene.('rings_on', [together(go(sound.('fanfare', 'me')), go(up.('mira'), 0.2)), say])
scene.('no_file', [together(go(id(sound.('gone', 'me'), 'j')), go(up.('mira'), 0, 'j')), say])
scene.('hops', [together(go(id(block('hop', who: 'doran', times: 2), 'h')), go(up.('mira'), 0, 'h')), say])
scene.('hops_fast', [walk('doran', at(7, 5), pace: 'run'), together(go(id(block('hop', who: 'doran', times: 2), 'h')), go(up.('mira'), 0, 'h')), say])
gift = { kind: 'give_item', item: 'potion', count: 1, announce: true }
scene.('changes', [together(go(id(walk('doran', at(9, 5)), 'w')), go(change(add), 0.5), go(change(add(4, 10)), 0, 'w'), go(id(change(set(1)), 's'), 0.2), go(up.('mira'), 0, 's')), say])
scene.('gift', [together(go(say), go(change(gift), 0.2), go(up.('mira'), 0.3), go(say, 0.4)), say])
scene.('joins', [together(go(id(walk('doran', at(9, 5)), 'w')), go(change({ kind: 'companion', do: 'join', who: 'doran' }), 0, 'w')), walk('player', { kind: 'steps', direction: 2, count: 2 }), say])
log = compile
check('Studio2PSDK compiles "at the same time"', !log.match?(/unknown kind|rror/) && $game_data[:conversations][:timed].nodes.any? { |n| n.op == :scene_together && n.args[:parts].size == 5 })
World.trace = true

# When something was first so, in frames
def firsts(name, event = 0, **asked)
  found = {}
  count = 0
  took = play(name, event) do
    count += 1
    asked.each { |key, test| found[key] ||= count if test.call }
    yield if block_given?
  end
  [found, took]
end
near = ->(value, wanted, by = 3) { value && (value - wanted).abs <= by }

enter(12, 12)
bubbles = -> { (Yuki::Particles.shown || []).any? { |type,| type == :joy } }
found, = firsts(:timed, 0, lyra: -> { who(:lyra).direction == 8 }, there: -> { spot(who(:doran)) == [9, 5] && !who(:doran).moving? }, mira: -> { who(:mira).direction == 8 }, joy: bubbles, words: -> { $said.any? })
check("each at its time: half a second in; when a walk is over; half a second after that (#{found})", near.(found[:lyra], 30) && near.(found[:there], 64) && near.(found[:mira], found[:there]) && near.(found[:joy], found[:there] + 30))
check('... the step is over when everything is over', near.(found[:words], found[:joy] + 34) && clean?)
enter(12, 12)
found, = firsts(:longer, 0, there: -> { spot(who(:doran)) == [15, 5] && !who(:doran).moving? }, mira: -> { who(:mira).direction == 8 })
check('a longer way: what hangs on it moves along', near.(found[:there], 160) && near.(found[:mira], found[:there]))
enter(12, 12)
found, = firsts(:before, 0, there: -> { spot(who(:doran)) == [9, 5] && !who(:doran).moving? }, mira: -> { who(:mira).direction == 8 }, lyra: -> { who(:lyra).direction == 8 })
check("a bit before something is over: a walk, the camera (#{found})", near.(found[:mira], found[:there] - 30) && near.(found[:lyra], 45))

$reading = 200
enter(12, 12)
open = []
found, = firsts(:words, 0, mira: -> { who(:mira).direction == 8 }, there: -> { spot(who(:doran)) == [9, 5] && !who(:doran).moving? }, lyra: -> { who(:lyra).direction == 8 }) { open << [$said.size, $game_temp.message_text] }
second = open.index { |n,| n == 2 }
check("words stay until they are read: the next ones, and what comes after them, wait (#{found}, the next words at #{second})", second >= 199 && $said.size == 3 && near.(found[:mira], 6) && near.(found[:there], 6 + 64) && found[:lyra] > second && near.(found[:lyra], second + 6))
$reading = 40
enter(12, 12)
play(:circle)
check('hanging on each other in a circle, or on nothing: it begins with the step; what cannot be a part is left out', spot(who(:doran)) == [9, 5] && who(:mira).direction == 8 && $said.size == 1)
enter(12, 12)
play(:behind)
check('walking behind somebody who sets out later; the step waits for both', spot(who(:doran)) == [9, 5] && spot(who(:lyra)) == [8, 5] && clean?)
enter(12, 12)
path = []
play(:same_person) { path << spot(who(:doran)) }
check('one person does one thing at a time', path.uniq.include?([9, 5]) && spot(who(:doran)) == [9, 7])
enter(12, 12)
check('nothing in it: the scene goes on', play(:empty) < 60 && $said.size == 1)

# ---- H5.4.1 ---------------------------------------------------------------------------------------------------------------------------------------------
looks_up = ->(one) { -> { who(one).direction == 8 } }
arrives = ->(one, x, y) { -> { spot(who(one)) == [x, y] && !who(one).moving? } }
enter(12, 12)
Yuki::Particles.shown.clear
found, = firsts(:hangs_behind, 0, led: arrives.(:lyra, 8, 5), there: arrives.(:doran, 9, 5), mira: looks_up.(:mira), joy: bubbles)
check("what hangs on somebody who walks behind another waits until that one is there (#{found})", near.(found[:there], 60 + 64) && near.(found[:mira], found[:there] + 1) && near.(found[:joy], found[:there] - 30, 4))
enter(12, 12)
found, = firsts(:hangs_two, 0, there: arrives.(:doran, 9, 5), end: arrives.(:doran, 9, 7), mira: looks_up.(:mira))
check("... they go along with one walk, as the stage shows it, not with the next right behind it (#{found})", near.(found[:mira], found[:there] + 1, 4) && spot(who(:lyra)) == [8, 5] && spot(who(:doran)) == [9, 7])
enter(12, 12)
found, = firsts(:hangs_gap, 0, there: arrives.(:doran, 9, 5), end: arrives.(:doran, 9, 7), mira: looks_up.(:mira))
check("... after a rest is not (#{found})", near.(found[:mira], found[:there] + 1, 4) && spot(who(:lyra)) == [8, 5])
enter(12, 12)
found, = firsts(:hangs_stands, 0, led: arrives.(:lyra, 5, 4), mira: looks_up.(:mira))
check("... behind somebody who stands: when they are behind them (#{found})", found[:led].to_i > 100 && near.(found[:mira], found[:led]))
enter(12, 12)
found, = firsts(:hangs_chain, 0, there: arrives.(:doran, 9, 5), mira: looks_up.(:mira))
check("... the last of a line (#{found})", near.(found[:there], 30 + 64) && found[:mira] >= found[:there] && who(:mira).direction == 8)
enter(12, 12)
found, took = firsts(:hangs_circle, 0, there: arrives.(:doran, 9, 5), mira: looks_up.(:mira))
check("who waits for the one behind them: nobody waits for ever (#{found})", took.positive? && found[:there] && found[:mira] && clean?)
enter(12, 12)
found, = firsts(:jingle, 0, mira: looks_up.(:mira), lyra: looks_up.(:lyra), doran: looks_up.(:doran))
check("what hangs on a jingle begins when it is over, or a bit before; a sound at half its speed takes twice as long (#{found})", near.(found[:mira], 121) && near.(found[:lyra], 91) && near.(found[:doran], 61))
enter(12, 12)
found, = firsts(:cry, 0, mira: looks_up.(:mira))
check("... or on a cry (#{found})", near.(found[:mira], 46))
enter(12, 12)
found, = firsts(:rings_on, 0, words: -> { $said.any? })
check("the step does not wait for what is only still heard (#{found})", near.(found[:words], 14))
enter(12, 12)
found, = firsts(:no_file, 0, mira: looks_up.(:mira))
check('a jingle without a file holds nothing up', near.(found[:mira], 2))
%i[hops hops_fast].each do |name|
  enter(12, 12)
  begun = nil
  found, = firsts(name, 0, begun: -> { who(:doran).jumping? }, mira: looks_up.(:mira))
  check("two hops take the same time for everybody (#{name}: #{found})", near.(found[:mira] - found[:begun], 2 * World::Stage::Hop::FRAMES, 2))
end
enter(12, 12)
counted = []
found, = firsts(:changes, 0, there: arrives.(:doran, 9, 5), one: -> { World::State.get(World::Registry.instance[4]) == 1 }, eleven: -> { World::State.get(World::Registry.instance[4]) == 11 })
check("changes as a part, each at its time and once (#{found})", near.(found[:one], 31) && near.(found[:eleven], found[:there]) && World::State.get(World::Registry.instance[4]) == 11 && $game_switches[101])
enter(12, 12)
open = []
found, = firsts(:gift, 0, mira: looks_up.(:mira)) { open << [$said.size, $game_temp.message_text] }
check("a gift that says so waits until the words before it are read, and the next words for it (#{$said})", $said.size == 4 && $said[1].include?('got 1 potion') && open.none? { |_, text| text.nil? && false } && found[:mira] > 40)
enter(12, 12)
play(:joins)
capture { frames(120) }
check('somebody comes along in the middle of it', $world.companions == [:doran] && clean?)

# ---- black bars ----------------------------------------------------------------------------------------------------------------------------------------
scene.('bars', [screen('bars', 0.5), say, screen('bars_away', 0.5), say])
scene.('bars_left', [screen('bars', 0), say])
compile
enter(12, 12)
bars = []
play(:bars) { bars << World::Scenes.bars_now }
check('black bars come in, stay, and leave', bars[15].between?(0.3, 0.7) && bars[40] == 1 && bars.last.zero? && bars.each_cons(2).all? { |a, b| (a - b).abs < 0.05 })
enter(12, 12)
bars = []
play(:bars_left) { bars << World::Scenes.bars_now }
capture { frames(3) }
check('... at the end of the scene by themselves', bars[10] == 1 && World::Scenes.bars_now.zero? && !World::Scenes.untidy?)

# ---- skipping --------------------------------------------------------------------------------------------------------------------------------------------
$log = nil
# Plays a scene; the key is held from a frame on, for some frames
def skip_at(name, frame_no, held: 200, event: 0)
  count = 0
  Input.down = nil
  took = play(name, event) do
    count += 1
    Input.down = :X if count == frame_no
    Input.down = nil if count == frame_no + held || World::Scenes.at_once
    yield count if block_given?
  end
  Input.down = nil
  $log += capture { frames(World::Skip::FADE + 2) }
  took
end
number = -> { World::State.get(World::Registry.instance[4]) }
long = ->(inner = []) { [north('doran', 3), say, change(add), camera('go', at(20, 5)), *inner, walk('lyra', at(12, 2), wait: false), say, block('wait', seconds: 5), say.merge(effects: [add]), screen('tone', color: [0, 0, 0, 200]), block('sound', do: 'play', channel: 'se', file: 'knock'), block('sound', do: 'play', channel: 'bgm', file: 'sad'), say, walk('player', { kind: 'steps', direction: 2, count: 2 })] }
scene.('long', long.call)
scene.('asks', long.call([block('choice', options: [{ text: 1, effects: [add(4, 10)], blocks: [] }, { text: 1, effects: [add(4, 100)], blocks: [] }])]))
scene.('fight', long.call([block('battle', with: 'wild', creature: 'gastly', level: 5, canLose: true, win: [], lose: [], flee: [])]))
scene.('soon', [say, block('battle', with: 'wild', creature: 'gastly', level: 5, canLose: true, win: [], lose: [], flee: []), say])
scene.('seen', long.call, skip: false)
scene.('plays_seen', [say, change(add), block('scene', scene: 'seen'), say, change(add)])
scene.('dark_change', [screen('dark', 0.5), say, change(set(1)), block('wait', seconds: 1), screen('normal', 0.5), say])
scene.('led', [say, walk('lyra', { kind: 'behind', who: 'doran' }, wait: false), walk('+guard', { kind: 'behind', who: 'lyra' }, wait: false), walk('doran', at(9, 7)), walk('player', at(12, 15)), say, walk('+guard', at(3, 3))].unshift(appear('+guard', at(9, 9))), cast: [{ key: 'guard', name: 'Guard', look: { type: 'sailor' } }])
scene.('led_away', [say, walk('lyra', { kind: 'behind', who: 'doran' }, wait: false), walk('doran', { kind: 'out' }), say])
scene.('travels', [say, block('go_to', to: { map: 13, x: 5, y: 5, direction: 4 }), walk('player', at(8, 5, 13)), say, change(add)])
compile
enter(12, 12)
full = play(:long)
capture { frames(World::Skip::FADE + 2) }
after = [spot(who(:doran)), spot(who(:lyra)), spot($game_player), number.call]
enter(12, 12)
$veils = nil
took = skip_at(:long, 70)
check("skipped: over at once (#{took} of #{full} frames), everybody and everything as after watching", took < 70 + 60 + World::Skip::FADE + 4 && [spot(who(:doran)), spot(who(:lyra)), spot($game_player), number.call] == after && clean? && at_player = [$game_map.display_x + Game_Player::CENTER_X, $game_map.display_y + Game_Player::CENTER_Y] == [$game_player.real_x, $game_player.real_y])
check('... the music plays, the knock is not heard', $game_system.played.include?([:bgm, 'sad']) && !$game_system.played.include?([:se, 'knock']))
dark = $veils.last.seen.map(&:first)
check('... the screen goes dark and comes back, the ring fills', dark.max == 1 && dark.last < 1 && $veils.last.seen.map { |s| s[1] }.max == 1 && $gone.positive? && !World::Scenes.at_once)
enter(12, 12)
play(:long) { |*| nil }
plain = $said.dup
enter(12, 12)
$veils = nil
took = skip_at(:long, 70, held: 8)
check('a tap skips nothing and says what holding does', took == full && $said == plain && $veils.last.seen.any? { |_, _, words| words })
enter(12, 12)
took = skip_at(:long, 70, held: 50)
check('... nor does letting go too early', took == full && $said == plain)
# What the key shows never outlives what it belongs to (owner's playtest 2026-12-30)
shown = -> { ($veils || []).size > $gone.to_i }
[['tapped', 8], ['held half way', 60]].each do |how, held|
  enter(12, 12)
  $veils = $gone = nil
  skip_at(:long, full - 25, held: held)
  seen = shown.call
  capture { frames(3) }
  check("#{how} just before the end: what the key showed is gone with the scene (#{$veils.to_a.size} shown)", $veils && !shown.call)
  puts "  (it was #{seen ? 'still' : 'not'} there in the last frame)" if ENV['LOG']
end
enter(12, 12)
$veils = $gone = nil
over = []
$answers = [1]
skip_at(:asks, 10, held: 8) { over << shown.call if $game_temp.choice_max.to_i.positive? }
$answers.clear
check('a question comes: the words of the key go, it cannot be skipped', $veils && over.size > 5 && over.drop(1).none?)
enter(12, 12)
$veils = $gone = nil
over = []
skip_at(:long, 70, held: 8) do |n|
  over << shown.call if n.between?(100, 110)
  $scene.visible = false if n == 100
end
check('another screen opens: they are not on top of it and do not come back', over.size == 11 && over.first && over.drop(1).none?)
enter(12, 12)
$answers = [1]
skip_at(:asks, 10) { |n| $asked ||= n if $game_temp.choice_max.to_i.positive? }
check('it stops at a question, which is asked and answered', number.call == 102 && $asked && $said.size >= 3)
$answers.clear
enter(12, 12)
$at_once = nil
Interpreter.class_eval do
  alias_method :kept_wild, :world_scene_wild
  define_method(:world_scene_wild) { |_| $at_once = World::Scenes.at_once; $over_battle = ($veils || []).size > $gone.to_i; $game_temp.battle_proc = nil; true }
  alias_method :kept_result, :world_scene_battle_result
  define_method(:world_scene_battle_result) { |_| 0 }
end
class FakeTemp; attr_accessor :battle_proc, :battle_can_lose; end
skip_at(:fight, 10)
check('it stops before a battle; what comes after it is seen', $at_once == false && number.call == 2 && $said.size == 4)
enter(12, 12)
$veils = $gone = $over_battle = nil
skip_at(:soon, 10, held: 8)
check('a tap just before a battle: nothing of the key is on top of it', $veils && $over_battle == false && !shown.call)
enter(12, 12)
took = skip_at(:seen, 70)
check('a scene the author wants to be seen cannot be skipped', took == full && $said == plain)
enter(12, 12)
skip_at(:plays_seen, 5)
check('... nor when another scene plays it: that one is skipped up to there', $said.size == plain.size + 2 && number.call == 4)
enter(9, 9)
skip_at(:dark_change, 60) { |n| nil }
check('who goes home in the dark while the scene plays is gone after skipping as well', who(:mira).nil?)
enter(12, 12)
visits = 0
World::Signals.subscribe(:'place.entered') { visits += 1 }
play(:led)
watched = [spot(who(:doran)), spot(who(:lyra)), visits]
enter(12, 12)
visits = 0
World::Signals.subscribe(:'place.entered') { visits += 1 }
skip_at(:led, 20)
check("those who walk behind somebody are led there as well, and an area the player crosses was crossed (#{watched})", [spot(who(:doran)), spot(who(:lyra)), visits] == watched && visits == 1 && clean?)
enter(12, 12)
skip_at(:led_away, 5)
check('... or out of the picture', who(:doran).nil? && who(:lyra).nil? && clean?)
enter(12, 12)
skip_at(:travels, 5)
check('over a "Go to"', $game_map.map_id == 13 && spot($game_player) == [8, 5] && number.call == 1 && $said.size == 1 && clean?)
enter(12, 12)
capture { Input.down = :X; frames(200); Input.down = nil }
check('without a scene the key is the menu key', World::Skip.held.zero? && !World::Scenes.at_once)
enter(12, 12)
play(:long, 0, 80)
capture { $game_system.map_interpreter.setup([World::Events.command(0, [])], 0); frames(3); Input.down = :X; frames(100); Input.down = nil; frames(20) }
check('a scene that was broken off from outside leaves nothing behind', !World::Scenes.at_once && World::Skip.instance_variable_get(:@scenes).empty?)

# skipped while she waits behind somebody who has not set out yet: what hangs on that comes after his walk
enter(12, 12)
play(:hangs_skip)
watched = [spot(who(:lyra)), who(:lyra).direction]
enter(12, 12)
skip_at(:hangs_skip, 170)
check("skipped before the one in front sets out: what hangs on who is behind still comes last (#{watched})", [spot(who(:lyra)), who(:lyra).direction] == watched && watched.last == 8)
enter(12, 12)
skip_at(:changes, 10)
check('skipped: the changes in it are made once', World::State.get(World::Registry.instance[4]) == 11 && $game_switches[101])

# ---- from a later step ("Play this scene") ------------------------------------------------------------------------------------------------------------------------
%i[timed behind same_person hangs_behind hangs_two].each do |name|
  enter(12, 12)
  $game_switches[Yuki::Sw::MSG_Noturn] = true
  seen = nil
  who_is = -> { %i[doran lyra mira].map { |one| spot(who(one)) } } # which way they look depends on whom they met
  play(name) { seen ||= who_is.call if $said.any? }
  enter(12, 12)
  blocks = JSON.parse(File.read("Data/Studio/conversations/#{name}.json"))['blocks'][0...-1]
  capture { Interpreter.new.world_stage_prepare(data_conversation(name), blocks, 0, nil, nil); frame }
  check("from behind it (#{name}): everybody is where it leaves them", who_is.call == seen)
end

# ---- watched = skipped -------------------------------------------------------------------------------------------------------------------------------------
srand((ENV['SEED'] || 11).to_i)
def any(list) = list[rand(list.size)]
GUARDS = [{ key: 'guard', name: 'Guard', look: { type: 'sailor' } }].freeze
WHO = ['doran', 'lyra', 'player', '+guard', 'vex', 'mira'].freeze
# Nobody walks to somebody who walks at the same time: where they meet depends on how long the player reads
def step(free = WHO)
  one = any(free)
  case rand(11)
  when 0..3 then walk(one, any([at(rand(0..29), rand(0..15)), at(rand(0..29), rand(0..15)), { kind: 'steps', direction: any([2, 4, 6, 8]), count: rand(1..5) }, *(one == 'player' ? [] : [{ kind: 'out' }])]), pace: any(%w[slow walk run]), look: any([nil, { direction: 8 }]), wait: rand(3).positive?)
  when 4 then turn(one, { direction: any([2, 4, 6, 8]) }, keep: false)
  when 5 then appear(one, at(rand(0..29), rand(0..15)), seconds: any([0, 0.2]))
  when 6 then camera(any(%w[go follow back]), any([at(rand(0..29), rand(0..15)), by(any(WHO))]), wait: rand(2).zero?, seconds: 0.5)
  when 7 then block('pose', do: 'take', who: one, picture: 'kneeling', direction: 0, column: 2, motion: any(%w[still once]), seconds: 0.5, wait: true)
  when 8 then block('hop', who: one, times: 2, wait: true)
  when 9 then screen(any(%w[tone normal bars bars_away dark flash]), any([0, 0.5]), color: [10, 10, 10, 100])
  else say
  end
end
def parts
  free = WHO.shuffle(random: Random.new(rand(10_000)))
  all = []
  rand(2..5).times do
    one = step([free.pop || 'doran'])
    one = one.merge(wait: true)
    after = rand(2).zero? && all.any? ? any(all)[:id] : nil
    all << go(one, after ? any([-0.3, 0, 0.5]) : any([0, 0.2, 1]), after)
  end
  together(*all)
end
# Walking behind somebody, sounds and changes in it as well (H5.4.1). What hangs on them waits
def more_parts
  leader, one, other, third = WHO.reject { |who| who == '+guard' }.shuffle(random: Random.new(rand(10_000)))
  leader = 'doran' if leader == 'player'
  one, other = [one, other].map { |who| who == leader ? 'lyra' : who }
  third = 'vex' if third == other || third == leader
  # straight on, away from who comes up behind: which way round others somebody goes, and with it who stands behind them, depends on where those are just then
  way = any([2, 4, 6, 8])
  behind = go(walk(one, { kind: 'behind', who: leader }), any([0.1, 0.2]))
  lead = go(walk(leader, { kind: 'steps', direction: way, count: rand(1..6) }, pace: any(%w[walk run])), any([0.1, 0.5, 1.5]))
  heard = go(block('sound', do: 'play', channel: any(%w[me se]), file: any(%w[fanfare knock]), volume: 100, pitch: 100), any([0, 0.3]))
  hangs = -> { any([behind, lead, heard])[:id] }
  all = [go(turn(leader, { direction: way })), behind, lead, heard, go(change(add), any([0, 0.4]), any([nil, hangs.call])), go(turn(third, { direction: any([2, 4, 6, 8]) }), any([0, 0.3]), hangs.call), go(turn(one, { direction: any([2, 4, 6, 8]) }), any([0.1, 0.3]), behind[:id])]
  together(*all.shuffle(random: Random.new(rand(10_000))))
end
runs = (ENV['RUNS'] || 200).to_i
runs.times do |i|
  blocks = Array.new(rand(3..8)) { rand(4).zero? ? parts : rand(5).zero? ? change(add) : step }
  # in these everybody has arrived before the next begins
  blocks = Array.new(rand(2..4)) { [more_parts, say] }.flatten(1) if i % 4 == 3
  scene.(:"r#{i}", blocks, cast: GUARDS)
end
compile
as_it_is = lambda do
  people = $game_map.events.each_value.reject { |e| e.respond_to?(:away) && e.away }.map { |e| [e.id, e.x, e.y, e.direction, e.opacity, e.character_name] }.sort
  tone = $game_screen.tone
  { people: people, player: [spot($game_player), $game_player.direction, $game_player.transparent], number: World::State.get(World::Registry.instance[4]), camera: [$game_map.display_x, $game_map.display_y], tone: [tone.red, tone.gray], bars: World::Scenes.bars_now }
end
different = []
hung = []
runs.times do |i|
  $reading = 20
  $game_switches[Yuki::Sw::MSG_Noturn] = true
  enter(12, 12)
  $game_switches[Yuki::Sw::MSG_Noturn] = true # the message's own turning is not part of it
  full = play(:"r#{i}", who(:doran).id, 40_000)
  hung << i if full.negative? || !clean?
  capture { frames(40) }
  watched = as_it_is.call
  enter(12, 12)
  $game_switches[Yuki::Sw::MSG_Noturn] = true
  at = rand(1..[full, 2].max)
  took = skip_at(:"r#{i}", at, event: who(:doran).id)
  hung << [i, at, took] if took.negative? || !clean? || World::Scenes.at_once
  capture { frames(40) }
  skipped = as_it_is.call
  $logs = (($logs || {})[i] = $log; $logs) if ENV['LOG']
  different << [i, at, watched, skipped] unless skipped == watched
rescue StandardError => e
  hung << [i, e.message, e.backtrace.first(4)]
end
check("#{runs} random scenes with several things at once: each ends", hung.empty?)
p hung.first(4) unless hung.empty?
check('... skipped at any moment they leave the same as watched', different.empty?)
puts "  different: #{different.size} #{different.map(&:first)}" unless different.empty?
different.first((ENV['SHOW'] || 2).to_i).each do |i, at, watched, skipped|
  puts "  scene #{i}, skipped at #{at}:"
  watched.each { |key, value| puts "    #{key}: watched #{key == :people ? (value - skipped[key]).inspect : value.inspect} | skipped #{key == :people ? (skipped[key] - value).inspect : skipped[key].inspect}" unless value == skipped[key] }
  puts $logs[i] if ENV['LOG']
  JSON.parse(File.read("Data/Studio/conversations/r#{i}.json"))['blocks'].each { |b| puts "     #{b.reject { |_, v| v.nil? }}" }
end
load File.join(__dir__, 'together_studio.rb')
puts $fails.zero? ? 'All tests of "at the same time" and skipping passed' : "#{$fails} failure(s)"
exit($fails.zero? ? 0 : 1)
