# Meters and situations (Habitat H4.2) against the PSDK fork's real files: Studio2PSDK, the clock (Yuki::TJN), PFM::Quests, the
# world files. Bands (jumps, loops, limits), change per day over 1, 7 and 400 days, messages, situations inside situations, saves
# from before H4.2. The last part plays what Studio saved (custom/tests/map/run.mjs writes it).
# Usage: ruby world_meters_test.rb <PSDK scripts folder> <empty work folder> [bench] [Studio export folder]
require 'benchmark'
require 'fileutils'
HARNESS_DIR = ARGV[0]
TESTS_DIR = __dir__
class Scene_Map
  Informer = Struct.new(:list) { def inform_quest(name, status) = list << [name, status] }
  def spriteset = $banners
  def update_map_logic = $game_system.map_interpreter.update
  private :update_map_logic
end
$banners = Scene_Map::Informer.new([])
require_relative 'event_harness'

# PSDK's clock
engine = PsdkLoader.read(HARNESS_DIR, '4_Systems_003_Map_Engine.rb')
from = engine.index("  module TJN\n")
to = (from...engine.size).find { |i| engine[i] == "  end\n" }
module Yuki
  module Sw; TJN_NoTime = 8; TJN_RealTime = 7; TJN_Enabled = 10; TJN_NightTime = 12; TJN_DayTime = 11; TJN_MorningTime = 13; TJN_SunsetTime = 14; end
  module Var; TJN_Month = 15; TJN_MDay = 16; TJN_Week = 14; TJN_Tone = 17; end
end
module Scheduler; def self.start(*) = nil; end
eval("module Yuki\n#{engine[from..to].join}end\n", TOPLEVEL_BINDING)
module Yuki; module TJN; class << self; private; def update_tone = nil; def should_update_tone_each_minute = false; end; end; end
module Yuki; module TJN; def self.update_timed_events(*) = nil; end; end
Kernel.load(File.join(HARNESS_DIR, '4_Systems_808_World_Quests.rb')) # with the scene and the clock
Kernel.load(File.join(HARNESS_DIR, '4_Systems_813_World_Meters.rb')) # with the spriteset

# ---- data, as Studio saves it ---------------------------------------------------------------------------------------------------
Dir.chdir(ARGV[1])
%w[quests worldStates characters events eventPlacements].each { |f| FileUtils.mkdir_p("Data/Studio/#{f}") }
def write(path, hash) = File.write("Data/Studio/#{path}.json", JSON.generate(hash))
def add(uid, amount, **extra) = { kind: 'add_state', uid: uid, amount: amount }.merge(extra)
def set(uid, value, **extra) = { kind: 'set_state', uid: uid, value: value }.merge(extra)
def is(uid, value = true) = { kind: 'state', uid: uid, op: 'is', value: value }
def at(uid, op, key, **extra) = { kind: 'state', uid: uid, op: op, value: key }.merge(extra)
def band(key, from, name = nil, effects = []) = { key: key, from: from, name: name, then: effects }
def number(uid, key, meter = nil, **extra) = { uid: uid, key: key, type: 'number', scope: 'global', default: 0, meter: meter }.merge(extra).compact
def situation(uid, key, condition, effects = [], **extra) = { uid: uid, key: key, type: 'situation', scope: 'global', default: false, when: condition, then: effects, repeat: 'once' }.merge(extra)
def named(uid) = { kind: 'situation', uid: uid }

entries = [
  # out of order on purpose: the game sorts by the beginning
  number(1, 'debt', { bands: [band('b2', 1, 12), band('b1', 0, 11), band('b3', 500, 13, [add(2, 1), set(10, true)]), band('b4', 1500, 14, [add(2, 100)])],
                      daily: { by: 2, unit: 'percent', way: 'up', when: { not: is(11) } }, show: { see: 'always', as: 'number', message: true, title: 10 } }, variableId: 101, min: 0, max: 5000),
  number(2, 'log', nil, variableId: 102),
  number(3, 'trust', { bands: [band('b1', 0, 15), band('b2', 25, 16), band('b3', 50, 17, [add(3, 7), add(2, 10)]), band('b4', 85, 18)],
                       show: { see: 'when', when: is(12), who: ['lyra'], as: 'word', message: true } }, scope: 'character', default: 60, min: 0, max: 100),
  number(4, 'fond', { bands: [band('b1', 0), band('b2', 10)], daily: { by: 1, unit: 'number', way: 'toward', to: 0,
                                                                     when: { kind: 'happened', signal: 'character.talked', subject: 'lyra', op: 'never', window: { days: 0 } } } },
         scope: 'character', default: 5, min: -100, max: 100),
  number(5, 'loop', { bands: [band('b1', 0, nil, [set(5, 10)]), band('b2', 10, nil, [set(5, 0)])] }, variableId: 105),
  number(6, 'calm', { bands: [], daily: { by: 10, unit: 'percent', way: 'toward', to: -50 } }, variableId: 106),
  number(7, 'food', { bands: [band('b1', 0), band('b2', 5)], daily: { by: 3, unit: 'number', way: 'down' } }, variableId: 107, default: 9, min: 0),
  number(8, 'heat', { bands: [band('b1', 0), band('b2', 5)] }, scope: 'map'),
  { uid: 10, key: 'pressed', type: 'flag', scope: 'global', switchId: 201, default: false },
  { uid: 11, key: 'paid', type: 'flag', scope: 'global', switchId: 202, default: false },
  { uid: 12, key: 'close', type: 'flag', scope: 'global', switchId: 203, default: false },
  { uid: 13, key: 'fight', type: 'flag', scope: 'global', switchId: 204, default: false },
  situation(20, 'attack', { all: [is(13), { not: is(12) }] }, [add(2, 1000)]),
  situation(21, 'attack_again', { all: [named(20), { kind: 'state', uid: 1, op: 'band_ge', value: 'b2' }] }, [add(2, 10_000)], repeat: 'every', label: 'Attack while owing'),
  situation(22, 'ring_a', { any: [named(23), is(13)] }),
  situation(23, 'ring_b', { any: [named(22), is(13)] }),
  situation(25, 'plain', { kind: 'state', uid: 11, op: 'is', value: true }),
  situation(26, 'today', { kind: 'happened', signal: 'character.talked', subject: 'lyra', op: 'never', window: { days: 0 } }, [add(2, 100_000)], repeat: 'every'),
  situation(27, 'broken', { kind: 'nonsense' }, [add(2, 1)]),
  situation(28, 'poor_effects', is(10), [{ kind: 'nonsense' }, set(11, true)])
]
write('worldStates/v', klass: 'StateGroup', id: 1, dbSymbol: 'v', entries: entries)
write('worldStateIds', nextUid: 99, nextSwitch: 300, nextVariable: 200)
line = ->(key, condition, **extra) { { key: key, kind: 'talk', text: key, emotion: '', when: condition, then: [], repeat: 'always', role: 'must', weight: 1 }.merge(extra) }
write('characters/lyra', klass: 'Character', id: 1, dbSymbol: 'lyra', csvFileId: 700_001, lines: [line.(1, is(13)), line.(2, named(20)), line.(3, { kind: 'state', uid: 3, op: 'band_ge', value: 'b4' })])
write('events/lyra_npc', klass: 'Event', id: 1, dbSymbol: 'lyra_npc', csvFileId: 500_001, character: 'lyra',
                         states: [{ id: 'gone', name: 'x', condition: named(20) }, { id: 'plain', name: 'Plain', condition: { all: [] } }],
                         commands: { s1: { type: 'start', trigger: 'key_press', state: 'plain', connections: {} } })
write('eventPlacements/m5', klass: 'EventPlacements', id: 1, dbSymbol: 'm5', mapId: 5, placements: [{ uid: 1, event: 'lyra_npc', x: 2, y: 2, direction: 2 }])
goal = ->(key, condition) { { objectiveMethodName: 'objective_verdia', objectiveMethodArgs: [key], textFormatMethodName: 'text_verdia', hiddenByDefault: false, verdia: { key: key, stage: 'a', text: nil, optional: false, group: nil, track: { kind: 'condition', condition: condition }, effects: [] } } }
quest = lambda do |id, symbol, condition|
  write("quests/#{symbol}", klass: 'Quest', id: id, dbSymbol: symbol, isPrimary: false, resolution: 'default', earnings: [], objectives: [goal.('x', condition)],
                            verdia: { stages: [{ key: 'a', name: nil, journal: nil, effects: [], failWhen: nil, timeLimit: nil, failTo: nil, next: [{ when: nil, end: 'done' }] }] })
end
quest.(1, 'owe', at(1, 'band_ge', 'b3'))
quest.(2, 'siege', named(20))

def compile
  Studio2PSDK.instance_variable_set(:@data, { creatures__id: [], items__id: [], moves__id: [], natures__id: [] })
  capture { Studio2PSDK.convert }
  $game_data = Marshal.load(File.binread('Data/Studio/psdk.dat'))
end
compile
class Studio::Quest; def name = @db_symbol.to_s; def description = ''; end
class Object
  private

  def data_quest(id) = id.is_a?(Integer) ? ($game_data[:quests__id].find { |q| q.id == id } || $game_data[:quests][:__undef__]) : ($game_data[:quests][id] || $game_data[:quests][:__undef__])
  def each_data_quest(&block) = $game_data[:quests__id].each(&block)
  def data_item(_id) = Struct.new(:id, :db_symbol, :name, :socket).new(1, :potion, 'Potion', 1)
  def each_data_zone = [Struct.new(:maps, :name).new([5], 'Verdale')].each
end
$file_texts[9000] = {}
$file_texts[700_001] = { 0 => 'Lyra' }
$file_texts[760_000] = { 10 => 'What you owe', 11 => 'Clear', 12 => 'Owing', 13 => 'Pressed', 14 => 'Hunted', 15 => 'Broken', 16 => 'Cold', 17 => 'Friends', 18 => '' }
module PFM; class << self; attr_accessor :game_state; end; end
class SmallState
  attr_accessor :money, :bag, :actors
  attr_reader :party
  def quests = $quests
  def initialize = (@money = 0; @party = [])
  def add_money(n) = (@money += n)
end
$trainer = Struct.new(:name).new('Red')
$options = PFM::Options.new
$data_common_events = []
$data_system = Struct.new(:switches, :variables).new([''], [''])
$game_player = FakePlayer.new
class SmallBox
  attr_reader :text, :place, :viewport
  def initialize(viewport, text, place) = (@viewport = viewport; @text = text; @place = place; @frames = 3; $boxes << text)
  def update = @frames -= 1
  def done? = @frames <= 0
  def dispose = nil
end
$boxes = []
World::Notes.box_class = SmallBox

def start_game(world = nil)
  World::Registry.reset!
  World::Events.reset!
  World::Signals.clear
  World::Quests.reset!
  World::Memory.reset!
  $quests = PFM::Quests.new
  $game_temp = FakeTemp.new
  $game_screen = FakeScreen.new
  $game_variables = $game_switches = nil unless world
  gs = PFM::GameState.allocate
  PFM::GameState::ON_PLAYER_INITIALIZE.each_value { |b| gs.instance_exec(&b) } unless world
  if world
    gs.world = world
    gs.game_switches, gs.game_variables, gs.game_self_variables = $game_switches, $game_variables, $game_self_variables rescue nil
  end
  PFM.game_state = SmallState.new
  $bag = PFM.game_state.bag = PFM::Bag.new(PFM.game_state)
  $game_system = FakeSystem.new
  $scene = Scene_Map.new
  $game_map = nil
  $boxes.clear
  world ? PFM::GameState::ON_EXPAND_GLOBAL_VARIABLES[:world].then { |b| gs.instance_exec(&b) } : PFM::GameState::ON_EXPAND_GLOBAL_VARIABLES.each_value { |b| gs.instance_exec(&b) }
  $game_variables[15] = $game_variables[16] = 1 unless world
  $game_map = Game_Map.new
  $game_map.setup(5)
  frames(2)
end
def frames(n = 5)
  n.times do
    $scene.send(:update_map_logic)
    $game_map.events.each_value(&:update)
    ($spriteset ||= Spriteset_Map.new).update
  end
end
def day_passes = 1440.times { Yuki::TJN.send(:update_time) }
def days_later(count)
  Yuki::TJN.send(:update_time)
  $world.day_mark = [:virtual, World::Clock.date_mark[1] - count]
  Yuki::TJN.send(:update_time)
end
def true?(json) = condition?(JSON.parse(JSON.generate(json)))
def happened(key) = $world.happened[key] || 0

# ---- bands ------------------------------------------------------------------------------------------------------------------------
start_game
debt = World::Registry.instance[1]
check('bands are sorted, with their names and Then', debt.meter.bands.map(&:key) == %w[b1 b2 b3 b4] && debt.meter.bands[2].effects.size == 2)
check('a plain number stays what it is', World::Registry.instance[2].meter.nil?)
check('starts in the first band', true?(at(1, 'band_is', 'b1')) && !true?(at(1, 'band_ge', 'b2')) && true?(at(1, 'band_le', 'b1')))
set_state('v.debt', 1)
check('entering a band: is, at least, at most', true?(at(1, 'band_is', 'b2')) && true?(at(1, 'band_ge', 'b2')) && true?(at(1, 'band_le', 'b3')) && !true?(at(1, 'band_le', 'b1')))
check('a crossing is remembered', happened('meter.band:1:b2') == 1 && happened('meter.band:1') == 1)
set_state('v.debt', 400)
check('moving inside a band is no crossing', happened('meter.band:1') == 1 && state('v.log').zero?)
set_state('v.debt', 600)
check('its Then runs once on entering', state('v.log') == 1 && state('v.pressed') == true)
set_state('v.debt', 0)
set_state('v.debt', 2000)
check('a jump announces only the band it lands in', state('v.log') == 101 && happened('meter.band:1:b3') == 1 && happened('meter.band:1:b4') == 1)
$game_variables[101] = 700
check('an old event writing the variable counts too', state('v.log') == 102)
out = capture { World.trace = true; set_state('v.loop', 10); World.trace = false }
check('a band that changes its own meter for ever is stopped after 8 times', out.include?('keeps changing itself') && [0, 10].include?(state('v.loop')))
set_state('v.trust', 30, :lyra)
set_state('v.trust', 50, :lyra)
check('kept for each: "this character" in the Then is whose meter it is', state('v.trust', :lyra) == 57 && state('v.trust', :tomas) == 60 && happened('meter.band:3.lyra:b3') == 1 && happened('meter.band:3.tomas').zero?)
check('kept for each map', (set_state('v.heat', 6, 5); happened('meter.band:8.5:b2') == 1))
check('a band that does not exist is false', !true?(at(1, 'band_is', 'b9')) && !true?(at(2, 'band_is', 'b1')))
low = World::Registry.instance[4]
check('below the first band is the first band', World::Meters.band(low, -40).key == 'b1')

# ---- quests ------------------------------------------------------------------------------------------------------------------------
start_game
$quests.start(1)
$quests.start(2)
frames
set_state('v.debt', 499)
frames
check('a goal "reach a band" waits', $quests.active_quest(1) && !$quests.finished?(1))
set_state('v.debt', 1600)
frames
check('... and is done by any band above', $quests.finished?(1))
set_state('v.fight', true)
frames
check('a goal can be a situation, which has inputs of its own', $quests.finished?(2))

# ---- each day ---------------------------------------------------------------------------------------------------------------------
start_game
set_state('v.debt', 100)
day_passes
check('2 % a day', state('v.debt') == 102 && $world.day == 1)
set_state('v.debt', 1)
day_passes
check('a percentage is rounded up: a debt always grows', state('v.debt') == 2)
set_state('v.paid', true)
day_passes
check('only while its When holds', state('v.debt') == 2)
set_state('v.paid', false)
set_state('v.debt', 1000)
days_later(7)
check('7 days at once are 7 days in a row', state('v.debt') == [1000].then { |(v)| 7.times { v += (v * 2 + 99) / 100 }; v } && $world.day == 10)
check('... with one message', (frames; $boxes.grep(/What you owe/).size == 1 && $boxes.last.start_with?('What you owe: 1152')))
set_state('v.debt', 0)
days_later(1)
check('nothing owed stays nothing', state('v.debt').zero?)
check('down, to its lowest value', state('v.food').zero? && happened('meter.band:7:b1') == 1)
set_state('v.calm', 100)
day_passes
check('towards a value: a part of the distance', state('v.calm') == 85)
days_later(100)
check('... and it arrives', state('v.calm') == -50)
start_game
set_state('v.fond', 6, :lyra)
World::Signals.emit(:'character.talked', :lyra)
day_passes
check('"unless talked to today" is about the day that ends', state('v.fond', :lyra) == 6)
day_passes
check('... the next day nobody talked', state('v.fond', :lyra) == 5)
check('nobody else changes', state('v.fond', :tomas) == 5)
day_passes
check('passing its starting value on the way changes nothing', state('v.fond', :lyra) == 4)
World::Signals.emit(:'character.talked', :lyra)
days_later(3)
check('several days: the first is the day of the talk, on the others nobody came', state('v.fond', :lyra) == 2)
set_state('v.fond', -3, :tomas)
day_passes
check('towards a value from below', state('v.fond', :tomas) == -2)
# the computer's clock: at most 7 days
real = lambda do |days|
  $game_switches[7] = true
  Yuki::TJN.send(:update_time)
  $world.day_mark = [:real, $world.day_mark[1] - days]
  set_state('v.debt', 1000)
  Yuki::TJN.send(:update_time)
  state('v.debt')
end
day = $world.day
check('back after 400 days with the computer\'s clock: 7 days of debt', real.(400) == 1152 && $world.day == day + 400)
write('worldStateIds', nextUid: 99, nextSwitch: 300, nextVariable: 200, daysAway: 2)
compile
start_game
check('... or as many as the project says', real.(400) == 1041)

# ---- messages --------------------------------------------------------------------------------------------------------------------
start_game
set_state('v.debt', 20)
set_state('v.debt', 50)
frames(1)
check('several changes before it shows are one message', $boxes == ['What you owe: 50 (+50)'])
set_state('v.debt', 60)
set_state('v.debt', 50)
frames(1)
check('there and back is no message', $boxes.size == 1)
set_state('v.trust', 20, :lyra)
frames(1)
check('hidden until its When holds', $boxes.size == 1)
set_state('v.close', true)
set_state('v.trust', 30, :lyra)
set_state('v.trust', 10, :tomas)
frames(1)
check('a word, with whose it is; others stay hidden', $boxes.last == 'Trust (Lyra): Cold' && $boxes.size == 2)
set_state('v.trust', 31, :lyra)
frames(1)
check('a word only speaks when the band changes', $boxes.size == 2)
set_state('v.trust', 90, :lyra)
frames(1)
check('a band without a name shows its key', $boxes.last == 'Trust (Lyra): b4')
World::Signals.quietly { set_state('v.debt', 1500) }
frames(1)
check('a checkpoint sets a value without Then, memory or message', state('v.log').zero? && happened('meter.band:1:b4').zero? && $boxes.size == 3)

# ---- situations -----------------------------------------------------------------------------------------------------------------
start_game
frames
check('nothing is true, nothing runs', state('v.log').zero? && state('v.attack') == false)
set_state('v.fight', true)
check('a situation is asked like a question', state('v.attack') == true && true?(named(20)) && !true?(named(21)))
frames(1)
check('its Then runs when it becomes true', state('v.log') == 1000)
check('a person\'s state follows it', $game_map.events[20_001].world_state&.name == 'x')
set_state('v.debt', 5)
frames(1)
check('a situation inside a situation, with a band', state('v.log') == 11_000)
set_state('v.fight', false)
frames(1)
set_state('v.fight', true)
frames(1)
check('once stays once, every time runs again', state('v.log') == 21_000)
set_state('v.fight', false)
set_state('v.fight', true)
frames(1)
check('off and on again within one frame is nothing', state('v.log') == 21_000)
out = capture { World.trace = true; @ring = true?(named(22)); World.trace = false }
check('a circle is refused, the rest still counts', @ring == true && out.include?('leads back to itself'))
check('a situation cannot be set', (set_state('v.attack', true) rescue $!.message.include?('follows from its When')))
check('... or stored', !World::Registry.instance[20].switch_id && $game_self_variables.instance_variable_get(:@data).keys.none? { |key| key.is_a?(Array) && key[1] == 20 })
World::Signals.emit(:'character.talked', :lyra)
frames(1)
before = state('v.log')
day_passes
frames(1)
check('"not today" becomes true with a new day', state('v.log') == before + 100_000)
set_state('v.pressed', true)
frames(1)
check('a broken effect is skipped, the next one runs', state('v.paid') == true)

# ---- saves -----------------------------------------------------------------------------------------------------------------------
start_game
set_state('v.fight', true)
saved = Marshal.load(Marshal.dump($world)) # saved in the very frame in which it became true
start_game(saved)
check('saved before its Then ran: it runs after loading', state('v.log') == 1000)
again = Marshal.load(Marshal.dump($world))
start_game(again)
check('... and only once', state('v.log') == 1000)
old = Marshal.load(Marshal.dump($world))
%i[@situations @situations_done].each { |name| old.remove_instance_variable(name) }
old.instance_variable_set(:@version, 3)
set_state('v.log', 0)
start_game(old)
check('a save from before H4.2: situations take their present value, no Then runs', state('v.log').zero? && $world.situations[20] == true && $world.version == PFM::World::VERSION)
log = ->(value) { { kind: 'state', uid: 2, op: 'eq', value: value } }
write('worldStates/w', klass: 'StateGroup', id: 2, dbSymbol: 'w', entries: [3, 2, 1].map { |i| situation(30 + i, "turn_#{i}", log.(i), [set(2, i % 3 + 1)], repeat: 'every') })
compile
start_game
out = capture { World.trace = true; set_state('v.log', 1); frames(1); World.trace = false }
check('situations that chase each other for ever are stopped', out.include?('keep changing each other'))
File.delete('Data/Studio/worldStates/w.json')
compile

# ---- lines ----------------------------------------------------------------------------------------------------------------------
lines = data_character(:lyra).lines
check('a situation counts as precisely as its own When', lines.map(&:specificity) == [1, 2, 1])

# ---- speed ------------------------------------------------------------------------------------------------------------------------
if ARGV[2] == 'bench'
  start_game
  GC.start
  per = ->(uid, a, b) { 5.times.map { Benchmark.realtime { 20_000.times { |i| $game_variables[uid] = i.even? ? a : b } } }.min / 20_000 * 1_000_000 }
  plain = per.(102, 1, 2)
  with = per.(107, 6, 7)
  crossing = per.(107, 1, 7)
  puts format('%s changing a meter inside a band costs %.2f us more than a plain number (< 2)', with - plain < 2 ? 'PASS' : 'FAIL', with - plain)
  $fails += 1 unless with - plain < 2
  puts format('INFO a crossing, with its memory: %.2f us', crossing)
  many = (1..500).map { |i| situation(1000 + i, "s#{i}", { all: [is(13), { kind: 'state', uid: 2, op: 'ge', value: i }] }, [add(1, 1)]) } +
         (1..200).map { |i| number(2000 + i, "m#{i}", { bands: [band('b1', 0), band('b2', 500)], daily: { by: 1, unit: 'percent', way: 'up' } }, variableId: 1000 + i, default: 100) }
  write('worldStates/many', klass: 'StateGroup', id: 3, dbSymbol: 'many', entries: many)
  compile
  start_game
  idle = 5.times.map { Benchmark.realtime { 10_000.times { World::Situations.update } } }.min / 10_000 * 1_000_000
  puts format('%s 500 watched situations in a frame without news: %.2f us (< 1)', idle < 1 ? 'PASS' : 'FAIL', idle)
  $fails += 1 unless idle < 1
  time = Benchmark.realtime { World::Meters.new_days(World::Meters.day_ends, 1, :virtual) } * 1000
  puts format('%s a day change with 200 drifting meters: %.2f ms (< 5)', time < 5 ? 'PASS' : 'FAIL', time)
  $fails += 1 unless time < 5
  set_state('v.fight', true)
  time = Benchmark.realtime { World::Situations.update } * 1000
  puts format('INFO looking at 500 situations at once: %.2f ms', time)
end
# ---- what Studio saved after the mouse made it (custom/tests/map/run.mjs) ----------------------------------------------------------
studio = "#{ARGV[3] || '/tmp/verdia-studio-export'}-memory"
if Dir.exist?(studio)
  FileUtils.rm_rf('studio')
  FileUtils.mkdir_p('studio')
  Dir.chdir('studio')
  FileUtils.cp_r("#{studio}/Data", '.')
  compile
  $file_texts[760_000] = JSON.parse(File.read("#{studio}/texts.json")).drop(1).each_with_index.to_h { |row, i| [i, row[0]] }
  start_game
  debt = World::Registry.instance['oars_rest.debt']
  check('Studio -> game: the meter with its bands, limits and texts', debt.meter.bands.map { |band| [band.from, World::Meters.text(band.name)] } == [[0, 'Clear'], [1, 'Owing'], [500, 'Pressed'], [1500, 'Hunted']] && debt.max == 5000)
  had = $bag.item_quantity(:old_map)
  set_state('oars_rest.debt', 499)
  day_passes
  frames
  check('Studio -> game: 2 % over night reaches Pressed: its Then gives the map, the player is told', state('oars_rest.debt') == 509 && $bag.item_quantity(:old_map) == had + 1 && $boxes == ['What you owe: Pressed'])
  period = ->(name) { { TJN_DayTime: name == :day, TJN_NightTime: name == :night }.each { |sw, on| $game_switches[Yuki::Sw.const_get(sw)] = on } }
  period.(:day)
  World::Signals.emit(:'world.tick')
  frames
  check('Studio -> game: by day the collector does not come', state('oars_rest.the_collector_is_after_you') == false && state('oars_rest.collector_was_sent') == false)
  period.(:night)
  World::Signals.emit(:'world.tick') # PSDK's clock, each game minute
  frames
  check('Studio -> game: at night he does, and the Then of the situation ran', state('oars_rest.the_collector_is_after_you') == true && state('oars_rest.collector_was_sent') == true)
  here = JSON.parse(File.read('Data/Studio/eventPlacements/map012.json'))['placements'].find { |placement| placement['uid'] == 2 }['here']
  check('Studio -> game: "Here when" with the situation holds', World::Conditions.compile(here).call(nil))
else
  puts 'SKIP Studio -> game meters (run custom/tests/map/run.mjs first)'
end
puts "#{$fails} failure(s)"
exit($fails.zero? ? 0 : 1)
