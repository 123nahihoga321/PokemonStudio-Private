# Headless tests of Studio events in the game (milestone 2), against the PSDK fork's real files: RPG classes, the RMXP
# interpreter loop and fiber, Game_Event page selection, Studio2PSDK, plus the world and event runtime files.
# Usage: ruby world_events_test.rb <PSDK scripts folder> <empty work folder> [bench]
HARNESS_DIR = ARGV[0]
require_relative 'event_harness'

Dir.chdir(ARGV[1])

# ---- Studio data: world state, two events, placements ---------------------------------------------------------------
%w[Data Data/Studio Data/Studio/worldStates Data/Studio/events Data/Studio/eventPlacements].each { |d| Dir.mkdir(d) unless Dir.exist?(d) }
File.write('Data/Studio/worldStates/test.json', JSON.generate(
  klass: 'StateGroup', id: 1, dbSymbol: 'test', path: '', description: '', entries: [
    { uid: 1, key: 'coins', type: 'number', scope: 'global', variableId: 101, default: 0 },
    { uid: 2, key: 'met', type: 'flag', scope: 'event', default: false },
    { uid: 3, key: 'ticks', type: 'number', scope: 'global', variableId: 102, default: 0 }
  ]
))
link = ->(target, handle = 'Sright_default') { { "c#{target}#{handle}" => { sourceHandle: handle, target: target, targetHandle: 'Tleft_default' } } }
node = ->(type, extra = {}, outs = {}) { { type: type, connections: outs, studioData: { x: 0, y: 0, comments: [] } }.merge(extra) }
sign = { klass: 'Event', dbSymbol: 'test_sign', id: 1, csvFileId: 500_000, type: 'custom', triggers: [],
         states: [
           { id: 'rich', name: 'Rich', condition: { kind: 'state', uid: 1, op: 'ge', value: 3 },
             appearance: { appearance: { isFromTileset: false, characterName: 'gold_sign', pattern: 0 }, direction: 2, hue: 0, opacity: 255, blendType: 0 } },
           { id: 'plain', name: 'Plain', condition: { all: [] },
             appearance: { appearance: { isFromTileset: false, characterName: 'sign', pattern: 0 }, direction: 2, hue: 0, opacity: 255, blendType: 0 } }
         ],
         commands: {
           a1: node.('start', { trigger: 'key_press', state: 'any', priority: 1 }, link.('a2')),
           a2: node.('show_message', { message: 0, narrator: 1 }, link.('a3')),
           a3: node.('effects', { effects: [{ kind: 'add_state', uid: 1, amount: 1 }] }),
           b1: node.('start', { trigger: 'key_press', state: 'rich', priority: 1 }, link.('b2')),
           b2: node.('show_message', { message: 2, narrator: 0 }, link.('b3')),
           b3: node.('show_message', { message: 5, narrator: 0 }, link.('b4')),
           b4: node.('show_choice', { choices: [3, 4], resultVariable: 30 }, link.('b5', 'Sright_2').merge(link.('b6', 'Sright_1'))),
           b5: node.('once', {}, link.('b7', 'Sright_1')),
           b6: node.('emit_signal', { signal: 'custom.said_no', subject: '' }),
           b7: node.('show_message', { message: 8, narrator: 0 }),
           c1: node.('start', { trigger: 'signal', state: 'any', signal: 'item.obtained', subject: 'potion', priority: 1 }, link.('c2')),
           c2: node.('show_message', { message: 6, narrator: 0 }, link.('c3')),
           c3: node.('condition', { condition: { kind: 'state', uid: 2, op: 'is', value: true } }, link.('c4', 'Sright_0')),
           c4: node.('effects', { effects: [{ kind: 'set_state', uid: 2, value: true, owner: 'this' }] }),
           d1: node.('start', { trigger: 'called', state: 'any', priority: 1 }, link.('d2')),
           d2: node.('show_message', { message: 7, narrator: 0 }, link.('d3')),
           d3: node.('move_event', { target: 'sign2', route: 'left 2, face_down', repeat: false, wait: false }, link.('d4')),
           d4: node.('teleport_event', { target: 'this', x: 9, y: 9, direction: 8 }, link.('d5')),
           d5: node.('show_screen_animation', { kind: { mode: 'shake', power: 5, speed: 5 }, duration: 0.5, waitForCompletion: false }, link.('d6')),
           d6: node.('manage_access_save_menu', { action: 'disable' }, link.('d7')),
           d7: node.('play_sound', { channel: 'se', filename: 'bell', volume: 80, pitch: 100 }, link.('d8')),
           d8: node.('give_badge')
         } }
ticker = { klass: 'Event', dbSymbol: 'ticker', id: 2, csvFileId: 500_001, type: 'custom', triggers: [],
           commands: {
             t1: node.('start', { trigger: 'parallel', state: 'any', priority: 1 }, link.('t2')),
             t2: node.('effects', { effects: [{ kind: 'add_state', uid: 3, amount: 1 }] }, link.('t3')),
             t3: node.('wait_for_set_time', { waitDuration: 0.05 })
           } }
File.write('Data/Studio/events/test_sign.json', JSON.generate(sign))
greeter = { klass: 'Event', dbSymbol: 'greeter', id: 3, csvFileId: 500_002, type: 'custom', triggers: [],
            commands: { g1: node.('start', { trigger: 'cinematic', state: 'any', priority: 1 }, link.('g2')), g2: node.('show_message', { message: 9, narrator: 0 }) } }
File.write('Data/Studio/events/ticker.json', JSON.generate(ticker))
File.write('Data/Studio/events/greeter.json', JSON.generate(greeter))
File.write('Data/Studio/eventPlacements/test_map.json', JSON.generate(
  klass: 'EventPlacements', id: 1, dbSymbol: 'test_map', mapId: 5,
  placements: [{ uid: 1, event: 'test_sign', x: 3, y: 4, z: 0, direction: 2, alias: 'sign1' },
               { uid: 2, event: 'test_sign', x: 6, y: 4, z: 0, direction: 4, alias: 'sign2' },
               { uid: 3, event: 'ticker', x: 0, y: 0, z: 0, direction: 2 },
               { uid: 4, event: 'missing_event', x: 1, y: 1 },
               { uid: 5, event: 'greeter', x: 2, y: 2 }]
))
Studio2PSDK.instance_variable_set(:@data, { creatures__id: [], items__id: [], moves__id: [], natures__id: [] })
log = capture { Studio2PSDK.convert }
$game_data = Marshal.load(File.binread('Data/Studio/psdk.dat'))
compiled = $game_data[:world_events][:test_sign]
check('Studio2PSDK compiles events and placements', compiled.is_a?(Studio::WorldEvent) && $game_data[:event_placements][:test_map].placements.size == 5)
check('states keep the order of Studio (top first) and their starts', compiled.states.map(&:id) == %w[rich plain] &&
      compiled.states[0].interaction[0] == 0 && compiled.states[1].interaction[0] == 0 &&
      compiled.nodes[compiled.states[0].interaction[1]].id == 'b1' && compiled.nodes[compiled.states[1].interaction[1]].id == 'a1')
check('"any" starts reach every state (signal, called)', compiled.states.all? { |s| s.signals.size == 1 && s.called.size == 1 })
check('an unsupported node is reported and kept as a no-op', compiled.problems.any? { |p| p.include?('give_badge') } && log.include?('give_badge is not available yet'))
check('an event without states gets one default state', $game_data[:world_events][:ticker].states.size == 1 && $game_data[:world_events][:ticker].states[0].parallel.size == 1)

# ---- a new game on map 5 --------------------------------------------------------------------------------------------
World::Registry.reset!
World::Events.reset!
$data_system = Struct.new(:switches, :variables).new([''], [''])
gs = PFM::GameState.allocate
PFM::GameState::ON_PLAYER_INITIALIZE.each_value { |b| gs.instance_exec(&b) }
PFM::GameState::ON_EXPAND_GLOBAL_VARIABLES.each_value { |b| gs.instance_exec(&b) }
$game_temp = FakeTemp.new
$game_player = FakePlayer.new
$game_system = FakeSystem.new
$game_screen = FakeScreen.new
$data_common_events = []
$quests = PFM::Quests.new
$scene = Scene_Map.new
$game_map = Game_Map.new
out = capture { World.trace = true; $game_map.setup(5) ; World.trace = false }
events = $game_map.events
s1 = events[20_001]
s2 = events[20_002]
check('placements become Game_Events with ids 20000 + uid', s1.is_a?(World::PlacedEvent) && s2 && events[20_003] && events[20_005] && events.size == 4)
check('a placement of a missing event is skipped with a warning', out.include?('missing_event') && !events.key?(20_004))
check('aliases are registered', $game_map.events_sym_to_id[:sign1] == 20_001 && $game_map.events_sym_to_id[:sign2] == 20_002)
check('position and direction from the placement', s2.x == 6 && s2.y == 4 && s2.direction == 4)
check('plain state active, its sprite shown (PSDK page selection)', s1.world_state.id == 'plain' && s1.character_name == 'sign' && s1.trigger == 0)
check('debug trace names the state', out.include?("[Event map 5 test_sign#1] state 'Plain'"))

def run_interpreter(frames = 30)
  frames.times { $game_system.map_interpreter.update; $game_map.events.each_value(&:update) }
end

# outputs follow Studio's handles, numbered from the bottom: choice i of n is Sright_(n - i), cancel Sright_0;
# condition true Sright_1 / false Sright_0; once first time Sright_1 / already done Sright_0
run_interpreter(40)
check('an "auto" start runs once when its state becomes active, not every frame', $said.count('text9') == 1)
$said.clear
# talk three times: message + coins, then the rich state takes over
3.times do
  s1.start
  run_interpreter
end
check('talking runs the graph in the fiber: message with speaker, then effects', $said.count(':[name=Lyra]:Hello') == 3 && state('test.coins') == 3)
check('the talked-to event is unlocked when the graph ends', s1.locked == false)
$game_map.refresh
check('the top state wins once its condition holds; sprite changes', s1.world_state.id == 'rich' && s1.character_name == 'gold_sign')
$said.clear
$answers.push(0)
s1.start
run_interpreter
check('message followed by a choice is shown together; branch by answer; once runs the first time', $said == ['Rich!', 'Pick one [Yes|No]', 'First time'] && $game_variables[30] == 1)
$said.clear
$answers.push(0)
s1.start
run_interpreter
check('once does not repeat', $said == ['Rich!', 'Pick one [Yes|No]'])
heard = []
World::Signals.subscribe('custom.said_no') { heard << 1 }
$said.clear
$answers.push(1)
s1.start
run_interpreter
check('second choice takes the second output (custom signal)', heard == [1])
$said.clear
$answers.push(2)
s1.start
run_interpreter
check('cancel takes the last output (nothing connected: graph ends)', $said == ['Rich!', 'Pick one [Yes|No]'])

# signal start, per placement "this" state
$said.clear
$bag = PFM::Bag.new(Struct.new(:quests, :bag).new($quests, nil))
$bag.game_state.bag = $bag
$bag.add_item(:potion, 1)
run_interpreter(60)
check('on-signal start runs for each placement whose state listens', $said.count('Potion!') == 2)
check('scoped event state written for "this" placement only', $game_self_variables[[:ws, 2, [5, 20_001]]] == true && $game_self_variables[[:ws, 2, [5, 20_002]]] == true &&
      $game_self_variables[[:ws, 2, [5, 20_003]]].nil?)

# parallel start
before = state('test.ticks')
run_interpreter(20)
check('parallel start runs by itself and repeats (with its wait)', state('test.ticks') > before + 2)

# called start from a script, with move / teleport / screen / access / sound nodes
$said.clear
caller = Interpreter.new(0, true)
caller.setup([], 20_001)
caller.call_event(:test_sign)
20.times { caller.update }
check('call_event runs the called start', $said == ['Called'])
check('move_event on an alias forces its route', s2.forced_route && s2.forced_route.list.map(&:code) == [2, 2, 16, 0])
check('teleport_event on "this" moves the event', s1.x == 9 && s1.y == 9 && s1.direction == 8)
check('screen shake, save access, sound', $game_screen.effects.first&.first == :shake && $game_system.save_disabled == true && $game_system.played.include?([:se, 'bell']))

# narrowed refresh
check('placed events register the state their conditions read', (World::Events.dependents[1] || []).include?(s1) && (World::Events.dependents[1] || []).include?(s2))
set_state('test.coins', 0)
check('a state change refreshes dependents: back to plain', s1.world_state.id == 'plain' && s2.world_state.id == 'plain')

# saves: a graph waiting in its fiber is detached while saving
s1.start
$game_system.map_interpreter.update # stops inside the message
running = $game_system.map_interpreter.instance_variable_get(:@fiber)
GamePlay::Save::BEFORE_SAVE_HOOKS.each_value(&:call)
dumped = begin
  Marshal.dump($game_system.map_interpreter)
  true
rescue TypeError
  false
end
GamePlay::Save::AFTER_SAVE_HOOKS.each_value(&:call)
check('saving while an event runs: fiber detached for the save and put back', running && dumped && $game_system.map_interpreter.instance_variable_get(:@fiber).equal?(running))
run_interpreter

# erase forever, and old/new maps release their listeners
s2.erase_forever
count = World::Signals.listener_count
$game_map.setup(6)
check('leaving the map releases the placed events\' listeners', World::Signals.listener_count < count && $game_map.events.empty?)
$game_map.setup(5)
check('an event erased forever is not placed again', !$game_map.events.key?(20_002) && $game_map.events.key?(20_001))
check('once data survives (self variables)', $game_self_variables[[:ev, 5, 1, 'b5']] == true)

# compatibility: the project's own scripts still stack on Game_Map#setup
exit($fails.zero? ? 0 : 1) unless ARGV[2] == 'bench'

# ---- scale benchmarks -----------------------------------------------------------------------------------------------
def clock = Process.clock_gettime(Process::CLOCK_MONOTONIC)
Dir.mkdir('bench') unless Dir.exist?('bench')
%w[bench/Data bench/Data/Studio bench/Data/Studio/events bench/Data/Studio/eventPlacements bench/Data/Studio/worldStates].each { |d| Dir.mkdir(d) unless Dir.exist?(d) }
File.write('bench/Data/Studio/worldStates/test.json', File.read('Data/Studio/worldStates/test.json'))
2000.times do |i|
  File.write("bench/Data/Studio/events/e#{i}.json", JSON.generate(sign.merge(dbSymbol: "e#{i}", id: i + 10)))
end
File.write('bench/Data/Studio/eventPlacements/big.json', JSON.generate(
  klass: 'EventPlacements', id: 1, dbSymbol: 'big', mapId: 9,
  placements: Array.new(300) { |i| { uid: i + 1, event: "e#{i}", x: i % 40, y: i / 40, z: 0, direction: 2 } }
))
Studio2PSDK.send(:remove_const, :ROOT)
Studio2PSDK.const_set(:ROOT, 'bench/Data/Studio')
Studio2PSDK.instance_variable_set(:@data, { creatures__id: [], items__id: [], moves__id: [], natures__id: [] })
t = clock
capture { Studio2PSDK.convert }
compile_time = clock - t
check("2,000 event files compile in < 3 s (#{(compile_time * 1000).round} ms)", compile_time < 3)
$game_data = Marshal.load(File.binread('bench/Data/Studio/psdk.dat'))
# best of 3 map loads: a garbage collection right after loading 2,000 events must not count as setup time
setup_time = Array.new(3) do
  World::Registry.reset!
  World::Events.reset!
  GC.start
  t = clock
  $game_map.setup(9)
  clock - t
end.min
check("300 placed events on one map: setup < 30 ms (#{(setup_time * 1000).round(1)} ms)", setup_time < 0.030 && $game_map.events.size == 300)
1000.times { |i| World::Events.dependents[100 + i] = [] }
World::Events.dependents[1] = $game_map.events.values.first(10)
t = clock
100.times { World::Signals.state_changed(World::Registry.instance[1], 0, 1) }
refresh_time = (clock - t) / 100
check("a state change refreshes 10 dependents out of 300 placed in < 1 ms (#{(refresh_time * 1000).round(3)} ms)", refresh_time < 0.001)
exit($fails.zero? ? 0 : 1)
