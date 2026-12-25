# Scale benchmarks of the world system with generated data (ARCHITECTURE.md 1B), against the PSDK fork's real files.
# 10,000 entries in 200 groups, 1,000 conditions. Usage: ruby world_bench.rb <PSDK scripts folder> <empty work folder>
require 'json'
require 'stringio'
require_relative 'psdk_loader'

$fails = 0
def check(label, ok) = (puts "#{ok ? 'PASS' : 'FAIL'} #{label}"; $fails += 1 unless ok)
def ms(seconds) = format('%.1f ms', seconds * 1000)
def us(seconds) = format('%.3f us', seconds * 1_000_000)
def clock = Process.clock_gettime(Process::CLOCK_MONOTONIC)

module Studio
  class Creature; end
  class Trainer; end
  class StatusHealItem; end
  class StatusConstantHealItem; end
  class StatusRateHealItem; end
end
module Yuki; module Var; TJN_Hour = 10; TJN_Min = 11; TJN_WDay = 13; end; end
class Scene_Map; end
class Game_Map; def setup(map_id) = map_id; end
class Interpreter; end
class Object
  private

  def __game_data = $game_data
  def __game_data_by_id(ids, storage, id) = __game_data[ids].find { |a| a.id == id } || __game_data.dig(storage, :__undef__)
end
PsdkLoader.load(ARGV[0])
Dir.chdir(ARGV[1])
srand(1234)

# ---- generate 10,000 entries in 200 groups ------------------------------------------------------------------------
Dir.mkdir('Data')
Dir.mkdir('Data/Studio')
Dir.mkdir('Data/Studio/worldStates')
uid = 0
switch = 201
variable = 101
200.times do |g|
  entries = Array.new(50) do |i|
    uid += 1
    case i % 10
    when 0..5 then { uid: uid, key: "flag_#{i}", type: 'flag', scope: 'global', switchId: (switch += 1) - 1, default: false, tags: ['gen'] }
    when 6, 7 then { uid: uid, key: "count_#{i}", type: 'number', scope: 'global', variableId: (variable += 1) - 1, default: 0, min: 0, max: 100 }
    when 8 then { uid: uid, key: "pick_#{i}", type: 'choice', scope: 'global', variableId: (variable += 1) - 1, choices: %w[a b c], default: 0 }
    else { uid: uid, key: "memory_#{i}", type: 'flag', scope: 'character', default: false }
    end
  end
  group = { klass: 'StateGroup', id: g + 1, dbSymbol: "group_#{g}", path: "region_#{g % 10}/group_#{g}", description: '', entries: entries }
  File.write("Data/Studio/worldStates/group_#{g}.json", JSON.generate(group))
end
t = clock
Studio2PSDK.instance_variable_set(:@data, { creatures__id: [], items__id: [], moves__id: [], natures__id: [] })
out = StringIO.new
old = $stdout
$stdout = out
Studio2PSDK.convert
$stdout = old
puts "INFO Studio2PSDK compile of 10,000 entries: #{ms(clock - t)} (once per Studio save, not at play time)"
t = clock
$game_data = Marshal.load(File.binread('Data/Studio/psdk.dat'))
puts "INFO psdk.dat load of the world state part: #{ms(clock - t)}"

# ---- registry build -----------------------------------------------------------------------------------------------
groups = []
each_data_state_group { |g| groups << g }
best = 5.times.map do
  t = clock
  World::Registry.new(groups)
  clock - t
end.min
registry = World::Registry.reset!(groups)
check("registry build for 10,000 entries < 150 ms (#{ms(best)})", best < 0.150 && registry.entries.size == 10_000)

# ---- game stores ----------------------------------------------------------------------------------------------------
$data_system = Struct.new(:switches, :variables).new([''] * 200, [''] * 100)
gs = PFM::GameState.allocate
PFM::GameState::ON_PLAYER_INITIALIZE.each_value { |b| gs.instance_exec(&b) }
base_switch_bytes = Marshal.dump(Game_Switches.new).bytesize
PFM::GameState::ON_EXPAND_GLOBAL_VARIABLES.each_value { |b| gs.instance_exec(&b) }
$game_switches.size.times { |i| $game_switches[i] = i.odd? if i > 200 }

# ---- 1,000 conditions ---------------------------------------------------------------------------------------------
global_uids = registry.entries.values.select(&:global?).map(&:uid)
scoped_uids = registry.entries.values.reject(&:global?).map(&:uid)
leaf = lambda do
  entry = registry[global_uids.sample]
  case entry.type
  when :flag then { kind: 'state', uid: entry.uid, op: 'is', value: [true, false].sample }
  when :choice then { kind: 'state', uid: entry.uid, op: 'in', value: %w[a c] }
  else { kind: 'state', uid: entry.uid, op: %w[ge lt eq ne].sample, value: rand(100) }
  end
end
conditions = Array.new(1000) do |i|
  case i % 4
  when 0 then leaf.call
  when 1 then { all: Array.new(3) { leaf.call } }
  when 2 then { any: [leaf.call, { not: leaf.call }, { all: [leaf.call, leaf.call] }] }
  else { all: [leaf.call, { kind: 'state', uid: scoped_uids.sample, op: 'is', value: false, owner: 'lyra' }, { kind: 'happened', signal: 'custom.x' }] }
  end
end
$world = gs.world
t = clock
compiled = conditions.map { |c| World::Conditions.compile(c) }
puts "INFO compiling 1,000 conditions: #{ms(clock - t)} (once, at load)"
rounds = 200
t = clock
rounds.times { compiled.each { |c| c.call(nil) } }
avg = (clock - t) / (rounds * compiled.size)
check("condition evaluation average < 2 us (#{us(avg)})", avg < 0.000002)

# ---- signals ------------------------------------------------------------------------------------------------------
n = 200_000
t = clock
n.times { World::Signals.emit(:'custom.tick') }
no_subject = (clock - t) / n
t = clock
n.times { World::Signals.emit(:'item.obtained', :potion) }
with_subject = (clock - t) / n
check("emit with no listener < 1 us (#{us(no_subject)} without subject, #{us(with_subject)} with subject)", no_subject < 0.000001 && with_subject < 0.000002)
1000.times { |i| World::Signals.subscribe(:'quest.finished', :"quest_#{i}") {} }
hits = 0
World::Signals.subscribe(:'quest.finished', :quest_7) { hits += 1 }
t = clock
n.times { World::Signals.emit(:'quest.finished', :quest_7) }
one = (clock - t) / n
check("1,001 listeners on quest.finished: a signal wakes only its subject's listeners (#{us(one)})", hits == n && one < 0.000005)
unwatched = 150
t = clock
n.times { |i| $game_switches[unwatched] = i.odd? }
sw_cost = (clock - t) / n
puts "INFO switch write, unwatched id: #{us(sw_cost)}"

# ---- save size ----------------------------------------------------------------------------------------------------
flags = registry.by_switch.compact.size
growth = (Marshal.dump($game_switches).bytesize - base_switch_bytes) * 10_000 / flags
check("save growth for 10,000 flags < 2 KB (#{growth} bytes, from #{flags} generated flags)", growth < 2048)
check("PFM::World stays small (#{Marshal.dump($world).bytesize} bytes)", Marshal.dump($world).bytesize < 1024)

exit($fails.zero? ? 0 : 1)
