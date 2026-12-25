# Headless tests of the world system (milestone 1) against the PSDK fork's real files.
# Usage: ruby world_test.rb <PSDK scripts folder> <empty work folder>
require 'json'
require 'stringio'
require_relative 'psdk_loader'

$fails = 0
def check(label, ok) = (puts "#{ok ? 'PASS' : 'FAIL'} #{label}"; $fails += 1 unless ok)

def raises?(klass)
  yield
  false
rescue klass
  true
end

def capture
  old = $stdout
  $stdout = StringIO.new
  yield
  $stdout.string
ensure
  $stdout = old
end

# ---- minimal game around the real PSDK code ----------------------------------------------------------------------
module Studio # classes Studio2PSDK names (defined in 3_Studio.rb in the game)
  class Creature; end
  class Trainer; end
  class StatusHealItem; end
  class StatusConstantHealItem; end
  class StatusRateHealItem; end
end
module Yuki
  module Var
    TJN_Hour = 10 # values checked in 0_Dependencies.rb
    TJN_Min = 11
    TJN_WDay = 13
  end
end
class Scene_Map; def spriteset = Struct.new(:x) { def inform_quest(*) = nil }.new(1); end
class Game_Map; attr_accessor :need_refresh; def setup(map_id) = (@map_id = map_id); end
class Interpreter
  def initialize(map_id = 0, event_id = 0) = (@map_id = map_id; @event_id = event_id)
  def say_hi = 'hi'
end

Objective = Struct.new(:objective_method_name, :objective_method_args, :hidden_by_default) { def verdia = nil }
QuestData = Struct.new(:id, :db_symbol, :objectives, :earnings, :name) { def verdia = nil }
ItemData = Struct.new(:id, :db_symbol, :socket)
QUESTS = {
  3 => QuestData.new(3, :fix_bridge, [Objective.new(:objective_custom, [0, 4], false), Objective.new(:objective_obtain_item, [:plank, 2], false)], [], 'Fix'),
  4 => QuestData.new(4, :side, [Objective.new(:objective_custom, [0, 5], false)], [], 'Side')
}
QUESTS[4].instance_variable_set(:@requires, [:fix_bridge])
ITEMS = { 1 => ItemData.new(1, :plank, 1), 2 => ItemData.new(2, :potion, 1) }
UNDEF = QuestData.new(-1, :__undef__, [], [], '')
class Object
  private

  def data_quest(id) = id.is_a?(Integer) ? QUESTS.fetch(id, UNDEF) : (QUESTS.values.find { |q| q.db_symbol == id } || UNDEF)
  def data_item(id) = id.is_a?(Integer) ? ITEMS.fetch(id, ItemData.new(0, :__undef__, 0)) : (ITEMS.values.find { |i| i.db_symbol == id } || ItemData.new(0, :__undef__, 0))
  def __game_data = $game_data
  def __game_data_by_id(ids, storage, id) = __game_data[ids].find { |a| a.id == id } || __game_data.dig(storage, :__undef__)
end
Pkmn = Struct.new(:db_symbol, :form, :level)
class FakeGameState
  attr_accessor :money, :actors, :healed, :bag
  def quests = $quests
  def initialize = (@money = 100; @actors = []; @healed = 0)
  def add_money(n) = (@money += n)
  def heal_party = (@healed += 1)
  def add_pokemon(pokemon) = (@actors << pokemon; true)
end
class FakeTrainer; def badge_obtained?(n, region = 1) = (n == 2 && region == 1); end
module PFM
  class Pokemon; def self.generate_from_hash(hash) = Pkmn.new(hash[:id], hash[:form] || 0, hash[:level]); end
  class << self; attr_accessor :game_state; end
end

PsdkLoader.load(ARGV[0])
Dir.chdir(ARGV[1])

# ---- Studio data, compiled by the real Studio2PSDK ----------------------------------------------------------------
Dir.mkdir('Data') unless Dir.exist?('Data')
Dir.mkdir('Data/Studio') unless Dir.exist?('Data/Studio')
Dir.mkdir('Data/Studio/worldStates') unless Dir.exist?('Data/Studio/worldStates')
groups = [
  { klass: 'StateGroup', id: 1, dbSymbol: 'test', path: '', description: 'playtest group', entries: [
    { uid: 1, key: 'door_open', type: 'flag', scope: 'global', switchId: 201, default: false, tags: ['door'], description: 'Door' },
    { uid: 2, key: 'coins', type: 'number', scope: 'global', variableId: 101, default: 0, min: 0, max: 10 },
    { uid: 3, key: 'lamp_on', type: 'flag', scope: 'global', switchId: 202, default: true },
    { uid: 4, key: 'start_gold', type: 'number', scope: 'global', variableId: 102, default: 3 }
  ] },
  { klass: 'StateGroup', id: 2, dbSymbol: 'verdale_bridge', path: 'verdale/bridge', description: '', entries: [
    { uid: 10, key: 'repaired', type: 'flag', scope: 'global', switchId: 312, default: false,
      owner: { kind: 'quest', dbSymbol: 'fix_bridge' }, tags: ['main_story'] },
    { uid: 11, key: 'planks', type: 'number', scope: 'global', variableId: 140, default: 0, min: 0, max: 20 },
    { uid: 12, key: 'mood', type: 'choice', scope: 'character', choices: %w[calm angry sad], default: 0 },
    { uid: 13, key: 'nickname', type: 'text', scope: 'global', default: 'Bridgey' },
    { uid: 14, key: 'weather', type: 'choice', scope: 'global', variableId: 141, choices: %w[sun rain], default: 0 },
    { uid: 15, key: 'best_item', type: 'reference', refKind: 'item', scope: 'global', variableId: 142, default: 0 },
    { uid: 16, key: 'talked', type: 'flag', scope: 'event', default: false },
    { uid: 17, key: 'visits', type: 'number', scope: 'map', default: 0, max: 99 }
  ] }
]
groups.each { |g| File.write("Data/Studio/worldStates/#{g[:dbSymbol]}.json", JSON.generate(g)) }
Studio2PSDK.instance_variable_set(:@data, { creatures__id: [], items__id: [], moves__id: [], natures__id: [] })
capture { Studio2PSDK.convert }
$game_data = Marshal.load(File.binread('Data/Studio/psdk.dat'))
check('Studio2PSDK compiles worldStates into :world_states', $game_data[:world_states].keys.sort == %i[__undef__ test verdale_bridge])
group = $game_data[:world_states][:verdale_bridge]
check('entries are Studio::StateGroup::Entry with their strings kept', group.entries.all? { |e| e.is_a?(Studio::StateGroup::Entry) } &&
      group.entries[2].choices == %w[calm angry sad] && group.entries[3].default == 'Bridgey' && group.entries[0].owner == { kind: :quest, db_symbol: :fix_bridge })
check('data_state_group by symbol and id', data_state_group(:test).id == 1 && data_state_group(2).db_symbol == :verdale_bridge)

empty_dir = 'Data/Studio_empty'
Dir.mkdir(empty_dir) unless Dir.exist?(empty_dir)
Dir.mkdir("#{empty_dir}/worldStates") unless Dir.exist?("#{empty_dir}/worldStates")
Studio2PSDK.send(:remove_const, :ROOT)
Studio2PSDK.const_set(:ROOT, empty_dir)
Studio2PSDK.instance_variable_set(:@data, { creatures__id: [], items__id: [], moves__id: [], natures__id: [] })
check('an empty worldStates folder compiles', !raises?(StandardError) { capture { Studio2PSDK.convert } } &&
      Marshal.load(File.binread("#{empty_dir}/psdk.dat"))[:world_states][:__undef__].entries == [])

# ---- registry -----------------------------------------------------------------------------------------------------
SystemData = Struct.new(:switches, :variables)
$data_system = SystemData.new(['', 'Gender', 'Shadow'], ['', 'Player ID'])
registry = World::Registry.reset!
check('full names use the path with dots', registry['verdale.bridge.repaired']&.uid == 10 && registry['test.coins']&.uid == 2)
check('lookup by uid and symbol', registry[13].full_name == 'verdale.bridge.nickname' && registry[:'test.door_open'].uid == 1)
check('arrays indexed by switch and variable id', registry.by_switch[312].uid == 10 && registry.by_variable[142].uid == 15 && registry.by_switch[200].nil?)
check('only global flag/number/choice/reference own an id', registry[12].variable_id.nil? && registry[13].variable_id.nil? && registry[16].switch_id.nil?)

# ---- new game through PSDK's own GameState hooks ------------------------------------------------------------------
def new_game
  gs = PFM::GameState.allocate
  PFM::GameState::ON_PLAYER_INITIALIZE.each_value { |b| gs.instance_exec(&b) }
  PFM::GameState::ON_EXPAND_GLOBAL_VARIABLES.each_value { |b| gs.instance_exec(&b) }
  $quests = PFM::Quests.new
  $scene = Scene_Map.new
  fake = FakeGameState.new
  PFM.game_state = fake
  $actors = fake.actors
  $trainer = FakeTrainer.new
  $bag = fake.bag = PFM::Bag.new(fake)
  gs
end
$game_switches = $game_variables = nil
gs = new_game
check('$world is the saved PFM::World', $world.is_a?(PFM::World) && gs.world.equal?($world))
check('names written into $data_system (debugger)', $data_system.switches[201] == 'test.door_open' && $data_system.variables[140] == 'verdale.bridge.planks' &&
      $data_system.switches[1] == 'Gender')
check('switch / variable arrays grown to the highest id', $game_switches.size > 312 && $game_variables.size > 142 && $game_switches[300] == false)
check('defaults applied on a new game', $game_switches[202] == true && $game_variables[102] == 3 && state('test.lamp_on') == true)

# ---- state get / set ----------------------------------------------------------------------------------------------
check('flag starts false', state('test.door_open') == false)
set_state('test.coins', 15)
check('number clamped to max (15 -> 10)', state('test.coins') == 10 && $game_variables[101] == 10)
set_state('test.coins', -4)
check('number clamped to min', state('test.coins') == 0)
check('number from text "7"', set_state('test.coins', '7') == 7)
check('a flag refuses a number', raises?(World::StateError) { set_state('test.door_open', 1) })
check('a number refuses text', raises?(World::StateError) { set_state('test.coins', 'many') })
set_state('verdale.bridge.weather', 'rain')
check('choice by name stored as index', $game_variables[141] == 1 && state('verdale.bridge.weather') == 1)
check('choice out of range refused', raises?(World::StateError) { set_state('verdale.bridge.weather', 5) })
set_state('verdale.bridge.best_item', :potion)
check('reference by db_symbol stored as id', $game_variables[142] == 2)
check('unknown reference refused', raises?(World::StateError) { set_state('verdale.bridge.best_item', :nope) })
check('global text default', state('verdale.bridge.nickname') == 'Bridgey')
set_state('verdale.bridge.nickname', 'Old Span')
check('global text in $game_self_variables[[:ws, uid]]', $game_self_variables[[:ws, 13]] == 'Old Span')
set_state('verdale.bridge.nickname', 'Bridgey')
check('setting the default back frees the memory', $game_self_variables.instance_variable_get(:@data).key?([:ws, 13]) == false)
check('scoped value: default when unset', state('verdale.bridge.mood', 'lyra') == 0)
set_state('verdale.bridge.mood', 'angry', 'lyra')
check('scoped value per owner', state('verdale.bridge.mood', :lyra) == 1 && state('verdale.bridge.mood', :marek) == 0 &&
      $game_self_variables[[:ws, 12, :lyra]] == 1)
check('scoped value without owner reads its default', state('verdale.bridge.mood') == 0)
World::State.add('verdale.bridge.planks', 25)
check('add clamps', state('verdale.bridge.planks') == 20)
World::State.toggle('test.door_open')
check('toggle', state('test.door_open') == true)
World::State.toggle('test.door_open')
check('unknown name gives nil', state('nothing.here').nil? && set_state('nothing.here', 1).nil?)
interp = Interpreter.new(5, 7)
interp.set_state('verdale.bridge.talked', true)
check('Interpreter: event scope defaults to this event', $game_self_variables[[:ws, 16, [5, 7]]] == true && interp.state('verdale.bridge.talked') == true &&
      Interpreter.new(5, 8).state('verdale.bridge.talked') == false)
interp.set_state('verdale.bridge.visits', 4)
check('Interpreter: map scope defaults to this map', state('verdale.bridge.visits', 5) == 4)
$game_map = Game_Map.new
set_state('verdale.bridge.planks', 2)
check('changing a switch/variable entry refreshes RMXP event pages (need_refresh)', $game_map.need_refresh == true)

# ---- signals ------------------------------------------------------------------------------------------------------
World.trace = true
out = capture { set_state('test.door_open', true) }
check('debug line: [World] state.changed test.door_open = true', out.include?('[World] state.changed test.door_open = true'))
out = capture { $game_switches[201] = true }
check('no state.changed when the value does not change', out.empty?)
out = capture { $game_switches[150] = true }
check('no state.changed for a switch no entry owns', out.empty?)
out = capture { $game_variables[141] = 0 }
check('state.changed from an RMXP-style variable write, choice shown by name', out.include?('state.changed verdale.bridge.weather = 0 (sun)'))
World.trace = false
got = []
h_any = World::Signals.subscribe('quest.finished') { |e| got << [:any, e.subject] }
h_one = World::Signals.subscribe('quest.finished', 'fix_bridge') { |e| got << [:one, e.subject] }
World::Signals.emit('quest.finished', :side)
World::Signals.emit('quest.finished', 'fix_bridge')
check('subject filtering (subject listeners only for their subject)', got == [[:any, :side], [:one, :fix_bridge], [:any, :fix_bridge]])
check('unsubscribe', World::Signals.unsubscribe(h_one) && !World::Signals.unsubscribe(h_one))
got.clear
World::Signals.emit('quest.finished', :fix_bridge)
check('unsubscribed listener no longer called', got == [[:any, :fix_bridge]])
World::Signals.unsubscribe(h_any)
check('index emptied', World::Signals.listener_count.zero?)
changes = []
h = World::Signals.subscribe('state.changed', 2) { |e| changes << [e.data[:old], e.data[:value]] }
set_state('test.coins', 9)
set_state('verdale.bridge.planks', 1)
check('state.changed subject is the uid, with old and new value', changes == [[7, 9]])
World::Signals.unsubscribe(h)
bad = World::Signals.subscribe('custom.boom') { raise 'boom' }
ok = []
World::Signals.subscribe('custom.boom') { ok << 1 }
capture { World::Signals.emit('custom.boom') }
check('a failing listener does not stop the others', ok == [1])
World::Signals.clear
check('happened records type and type:subject, not state.changed', $world.happened?('quest.finished', :fix_bridge, 2) && $world.happened?('quest.finished', nil, 3) &&
      !$world.happened.key?('state.changed'))

# emitters
seen = []
World::Signals.subscribe('item.obtained') { |e| seen << [e.type, e.subject, e.data[:count]] }
World::Signals.subscribe('map.entered') { |e| seen << [e.type, e.subject] }
%w[quest.started quest.finished quest.failed].each { |t| World::Signals.subscribe(t) { |e| seen << [e.type, e.subject] } }
$bag.add_item(:plank, 2)
$bag.add_item(2, 1)
$bag.add_item(:plank, -1)
Game_Map.new.setup(12)
$quests.start(3)
$quests.check_up_signal
check('item.obtained from PFM::Bag#add_item (symbol and id), not on removal', seen[0] == [:'item.obtained', :plank, 2] && seen[1] == [:'item.obtained', :potion, 1] && seen.size == 4)
check('map.entered from Game_Map#setup', seen[2] == [:'map.entered', 12])
check('quest.started from check_up_signal', seen[3] == [:'quest.started', :fix_bridge])
$scene = nil
$quests.fail_quest(3)
$quests.check_up_signal
check('no quest signal outside the map scene (PSDK keeps it)', seen.size == 4)
$scene = Scene_Map.new
$quests.check_up_signal
check('quest.failed once on the map', seen[4] == [:'quest.failed', :fix_bridge] && $quests.failed?(3))
World::Signals.clear

# ---- conditions ---------------------------------------------------------------------------------------------------
$quests = PFM::Quests.new
C = World::Conditions
set_state('test.door_open', true)
set_state('test.coins', 5)
check('state is / eq / ne', C.check({ kind: 'state', uid: 1, op: 'is', value: true }) && C.check({ 'kind' => 'state', 'name' => 'test.coins', 'op' => 'eq', 'value' => 5 }) &&
      C.check({ kind: 'state', uid: 2, op: 'ne', value: 4 }))
check('state gt ge lt le', C.check({ kind: 'state', uid: 2, op: 'gt', value: 4 }) && C.check({ kind: 'state', uid: 2, op: 'ge', value: 5 }) &&
      C.check({ kind: 'state', uid: 2, op: 'lt', value: 6 }) && C.check({ kind: 'state', uid: 2, op: 'le', value: 5 }) && !C.check({ kind: 'state', uid: 2, op: 'gt', value: 5 }))
check('state in (choice names)', C.check({ kind: 'state', uid: 14, op: 'in', value: %w[sun rain] }) && !C.check({ kind: 'state', uid: 14, op: 'in', value: ['rain'] }))
check('scoped state with explicit owner and with "this"', C.check({ kind: 'state', uid: 12, op: 'eq', value: 'angry', owner: 'lyra' }) &&
      C.check({ kind: 'state', uid: 16, op: 'is', value: true }, World::Context.new(nil, 5, 7)) &&
      !C.check({ kind: 'state', uid: 16, op: 'is', value: true }, World::Context.new(nil, 5, 9)))
check('unknown state is false', !C.check({ kind: 'state', uid: 9999, op: 'is', value: true }))
check('quest not_started / available (prerequisite)', C.check({ kind: 'quest', quest: 'fix_bridge', is: 'available' }) && !C.check({ kind: 'quest', quest: 'side', is: 'available' }))
$quests.start(3)
check('quest active', C.check({ kind: 'quest', quest: 'fix_bridge', is: 'active' }) && !C.check({ kind: 'quest', quest: 3, is: 'not_started' }))
check('objective not done', !C.check({ kind: 'objective', quest: 'fix_bridge', index: 0 }))
World::Effects.run([{ kind: 'quest', quest: 'fix_bridge', action: 'objective', index: 0 }])
check('objective done', C.check({ kind: 'objective', quest: 'fix_bridge', index: 0 }))
World::Effects.run([{ kind: 'quest', quest: 'fix_bridge', action: 'objective', index: 1 }])
check('quest finished by its objectives, unrewarded', C.check({ kind: 'quest', quest: 'fix_bridge', is: 'finished' }) && C.check({ kind: 'quest', quest: 'fix_bridge', is: 'unrewarded' }))
World::Effects.run([{ kind: 'quest', quest: 'fix_bridge', action: 'reward' }])
check('quest rewarded; the next quest is now available', C.check({ kind: 'quest', quest: 'fix_bridge', is: 'rewarded' }) && C.check({ kind: 'quest', quest: 'side', is: 'available' }))
World::Effects.run([{ kind: 'quest', quest: 'side', action: 'start' }, { kind: 'quest', quest: 'side', action: 'fail' }])
check('quest failed', C.check({ kind: 'quest', quest: 'side', is: 'failed' }))
check('unknown quest is false', !C.check({ kind: 'quest', quest: 'nope', is: 'not_started' }))
$bag.add_item(:plank, 5)
check('item count', C.check({ kind: 'item', item: 'plank', count: 5 }) && !C.check({ kind: 'item', item: 'potion', count: 5 }) &&
      C.check({ kind: 'item', item: 'potion', count: 2, op: 'lt' }))
$actors << Pkmn.new(:pikachu, 0, 5)
check('pokemon in party (and form)', C.check({ kind: 'pokemon', pokemon: 'pikachu' }) && !C.check({ kind: 'pokemon', pokemon: 'pikachu', form: 1 }))
check('badge', C.check({ kind: 'badge', badge: 2 }) && !C.check({ kind: 'badge', badge: 3 }))
check('money', C.check({ kind: 'money', op: 'ge', value: 100 }) && !C.check({ kind: 'money', op: 'gt', value: 100 }))
$game_variables[10] = 23
$game_variables[11] = 30
check('time window across midnight', C.check({ kind: 'time', range: '18:00-06:00' }) && !C.check({ kind: 'time', range: '06:00-18:00' }))
$game_variables[10] = 6
$game_variables[11] = 0
check('time window end is exclusive', !C.check({ kind: 'time', range: '18:00-06:00' }) && C.check({ kind: 'time', range: '06:00-18:00' }))
$game_variables[13] = 7
check('weekday (virtual 7 = Sunday = 0)', C.check({ kind: 'weekday', days: [0, 6] }) && !C.check({ kind: 'weekday', days: [1] }))
check('chance 0 / 100', !C.check({ kind: 'chance', percent: 0 }) && C.check({ kind: 'chance', percent: 100 }))
World::Signals.emit('custom.bell', 'tower')
check('happened (type, subject, count)', C.check({ kind: 'happened', signal: 'custom.bell' }) && C.check({ kind: 'happened', signal: 'custom.bell', subject: 'tower' }) &&
      !C.check({ kind: 'happened', signal: 'custom.bell', subject: 'tower', count: 2 }) && !C.check({ kind: 'happened', signal: 'custom.other' }))
check('script, run inside the interpreter', C.check({ kind: 'script', code: "say_hi == 'hi'" }, World::Context.new(Interpreter.new)) &&
      C.check({ kind: 'script', code: '1 + 1 == 2' }))
check('groups: all / any / not, empty all is true', C.check({ all: [] }) && C.check({ any: [{ kind: 'chance', percent: 0 }, { kind: 'money', value: 1 }] }) &&
      C.check({ not: { kind: 'chance', percent: 0 } }) && !C.check({ all: [{ kind: 'chance', percent: 100 }, { kind: 'chance', percent: 0 }] }) && !C.check({ any: [] }))
spec = JSON.generate({ all: [{ kind: 'state', uid: 1, op: 'is', value: true },
                             { any: [{ kind: 'quest', quest: 'fix_bridge', is: 'finished' }, { not: { kind: 'item', item: 'plank', count: 50 } }] },
                             { kind: 'happened', signal: 'custom.bell' }] })
cond = C.compile(spec)
check('spec example from JSON text', cond.call && condition?(spec))
check('condition records the state and signals it reads', cond.state_uids == [1] && cond.signal_types == [:'custom.bell'])
check('compiled once (cache by identity)', C.compile(spec).equal?(cond))
sym_form = { all: [{ kind: :state, uid: 1, op: :is, value: true }] } # how Studio2PSDK hands strings over (as symbols)
check('symbol keys and values (Studio2PSDK form)', C.check(sym_form))
check('unknown kind is an error at compile time', raises?(ArgumentError) { C.compile({ kind: 'nope' }) })
check('Interpreter#condition? uses this event', interp.condition?({ kind: 'state', uid: 16, op: 'is', value: true }))

# ---- effects ------------------------------------------------------------------------------------------------------
E = World::Effects
ctx = World::Context.new(interp, 5, 7)
E.run([{ kind: 'set_state', uid: 1, value: false }, { kind: 'add_state', uid: 2, amount: 3 }, { kind: 'toggle_state', uid: 3 }])
check('set / add (clamped) / toggle', state('test.door_open') == false && state('test.coins') == 8 && state('test.lamp_on') == false)
E.run([{ kind: 'set_state', uid: 16, value: false, owner: 'this' }], ctx)
check('scoped effect on "this"', $game_self_variables[[:ws, 16, [5, 7]]].nil? && interp.state('verdale.bridge.talked') == false)
E.run([{ kind: 'set_state', uid: 12, value: 'sad', owner: 'marek' }])
check('scoped effect with explicit owner', state('verdale.bridge.mood', :marek) == 2)
before = $bag.item_quantity(:potion)
E.run([{ kind: 'give_item', item: 'potion', count: 3 }, { kind: 'take_item', item: 'plank', count: 1 }])
check('give_item / take_item', $bag.item_quantity(:potion) == before + 3 && $bag.item_quantity(:plank) == 5)
E.run([{ kind: 'money', amount: -30 }])
check('money', PFM.game_state.money == 70)
E.run([{ kind: 'give_pokemon', pokemon: 'eevee', level: 12 }])
check('give_pokemon', $actors.last.db_symbol == :eevee && $actors.last.level == 12)
E.run([{ kind: 'heal_party' }])
check('heal_party', PFM.game_state.healed == 1)
heard = []
World::Signals.subscribe('custom.gate') { |e| heard << e.subject }
E.run([{ kind: 'emit', signal: 'custom.gate', subject: 'north' }])
check('emit', heard == [:north])
World::Signals.clear
E.run([{ kind: 'script', code: "set_state('test.coins', 2)" }], ctx)
check('script effect inside the interpreter', state('test.coins') == 2)
eff = [{ kind: 'add_state', uid: 2, amount: 1 }]
check('effects compiled once', E.compile(eff).equal?(E.compile(eff)))
check('unknown effect kind is an error', raises?(ArgumentError) { E.compile([{ kind: 'nope' }]) })
check('effect on unknown state is skipped', !raises?(StandardError) { E.run([{ kind: 'set_state', uid: 9999, value: 1 }]) })

# ---- save round-trip (Marshal, as PSDK saves) ---------------------------------------------------------------------
set_state('test.door_open', true)
set_state('test.coins', 6)
set_state('verdale.bridge.nickname', 'Old Span')
blob = Marshal.dump(gs)
loaded = Marshal.load(blob)
$game_switches = $game_variables = $game_self_variables = $world = nil
PFM::GameState::ON_EXPAND_GLOBAL_VARIABLES.each_value { |b| loaded.instance_exec(&b) }
check('save round-trip keeps flags, numbers, text, scoped values', state('test.door_open') == true && state('test.coins') == 6 &&
      state('verdale.bridge.nickname') == 'Old Span' && state('verdale.bridge.mood', :lyra) == 1)
check('save round-trip keeps happened', $world.happened?('custom.bell', :tower))
# an old save without PFM::World, and a newer Studio entry with a default
old_world = PFM::World.allocate # world object saved by an older schema (no default mark, no version)
old_world.instance_variable_set(:@happened, { 'x' => 1 })
loaded2 = Marshal.load(blob)
loaded2.instance_variable_set(:@world, old_world)
PFM::GameState::ON_EXPAND_GLOBAL_VARIABLES.each_value { |b| loaded2.instance_exec(&b) }
check('migration: older world object gets version, graphs, mark', $world.version == PFM::World::VERSION && $world.graphs == [] && $world.default_mark == 17)
set_state('test.lamp_on', false) # the player changed a flag whose default is true
groups[0][:entries] << { uid: 30, key: 'new_flag', type: 'flag', scope: 'global', switchId: 203, default: true }
$game_data[:world_states][:test].entries << Studio::StateGroup::Entry.try_create(JSON.parse(JSON.generate(groups[0][:entries].last)))
World::Registry.reset!
loaded3 = Marshal.load(Marshal.dump(loaded2))
PFM::GameState::ON_EXPAND_GLOBAL_VARIABLES.each_value { |b| loaded3.instance_exec(&b) }
check('an entry added after the save gets its default on load; older ones are untouched', state('test.new_flag') == true && state('test.lamp_on') == false)
check('a save never becomes unloadable when content is deleted', !raises?(StandardError) { World::Registry.reset!([]) } && state('test.coins').nil?)

exit($fails.zero? ? 0 : 1)
