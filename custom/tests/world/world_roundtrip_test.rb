# Compiles what Studio's event editor saved (exported by custom/tests/render/event_entry.tsx) with the game's compiler,
# so the two sides cannot drift apart. Usage: ruby world_roundtrip_test.rb <PSDK scripts folder> <export folder>
require 'json'
require 'stringio'
require_relative 'psdk_loader'

$fails = 0
def check(label, ok) = (puts "#{ok ? 'PASS' : 'FAIL'} #{label}"; $fails += 1 unless ok)
module Studio
  class Creature; end
  class Trainer; end
  class StatusHealItem; end
  class StatusConstantHealItem; end
  class StatusRateHealItem; end
end
module RPG # what the event file needs at load time (the runtime is tested in world_events_test.rb)
  class Event
    class Page
      class Condition; end
    end
  end
end
class Game_Event; def initialize(*) = nil; end
class Interpreter; COMMAND_TRANSLATION = {}; end
class Game_Map; def setup(id) = id; end
PsdkLoader.load(ARGV[0])
Kernel.load(File.join(ARGV[0], '4_Systems_806_World_Events.rb'))
Dir.chdir(ARGV[1])
Studio2PSDK.instance_variable_set(:@data, { creatures__id: [], items__id: [], moves__id: [], natures__id: [] })
old = $stdout
$stdout = StringIO.new
Studio2PSDK.convert
$stdout = old
data = Marshal.load(File.binread('Data/Studio/psdk.dat'))
event = data[:world_events][:test_sign]
ops = event.nodes.to_h { |node| [node.id, node] }
check('Studio event compiles in the game', event.is_a?(Studio::WorldEvent))
check('states from the editor (top first, renamed, reordered)', event.states.map(&:name) == %w[Rich Night Plain])
check('start moved to the Plain state by the editor', event.states[2].interaction && ops['s1'].args[:state] == 'plain')
check('condition node keeps its condition; outputs as Studio numbers them (true = 1)', ops['n1'].op == :condition && ops['n1'].args['kind'] == 'state' &&
      ops['n1'].outs[1] == event.nodes.index(ops['n2']) && ops['n1'].outs[0] == event.nodes.index(ops['n3']))
check('effects node with the effect added in the editor', ops['n2'].op == :effects && ops['n2'].args.map { |e| e['kind'] } == %w[add_state give_item])
check('once, emit and move nodes', ops['n3'].op == :once && ops['n5'].op == :emit && ops['n5'].args[:signal] == :'custom.lonely' && ops['n6'].args[:target] == 'sign2')
check('unsupported node reported', ops['n4'].op == :unsupported && event.problems.any? { |p| p.include?('give_badge') })
placements = data[:event_placements]
check('placement saved by the editor reaches the game', placements[:map_b].map_id == 2 && placements[:map_b].placements.first.x == 14 &&
      placements[:map_b].placements.first.alias_name == :old_sign && placements[:map_b].placements.first.event == :test_sign)
exit($fails.zero? ? 0 : 1)
