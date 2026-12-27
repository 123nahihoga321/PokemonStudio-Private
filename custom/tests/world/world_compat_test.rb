# Loads the world system together with a project script that hooks the same PSDK methods, in game order (PSDK first, project
# scripts after), and checks the hooks stack instead of calling each other forever.
# Usage: ruby world_compat_test.rb <PSDK scripts folder>
require 'json'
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
module Yuki; module Var; TJN_Hour = 10; TJN_Min = 11; TJN_WDay = 13; end; end
class Scene_Map; def spriteset = Struct.new(:x) { def inform_quest(*) = nil }.new(1); end
class Game_Map; attr_accessor :need_refresh; def setup(map_id) = (@map_id = map_id); end
class Interpreter; end
QuestData = Struct.new(:id, :db_symbol, :objectives, :earnings, :name) { def verdia = nil }
class Object
  private

  def data_quest(id) = QuestData.new(id.to_s[/\d+/].to_i, id.is_a?(Symbol) ? id : :"quest_#{id}", [], [], 'Quest')
  def data_item(id) = Struct.new(:id, :db_symbol, :socket).new(1, :potion, 1)
  def __game_data = { world_states__id: [] }
end
PsdkLoader.load(ARGV[0])

# A project script as authors write them: it wraps the same methods with alias (Story events did, until H4.4)
$calls = []
class Game_Map
  alias my_script_setup setup
  def setup(map_id)
    my_script_setup(map_id)
    $calls << [:script_map, map_id]
  end
end
module PFM
  class Quests
    alias my_script_check_up_signal check_up_signal
    def check_up_signal
      my_script_check_up_signal
      $calls << [:script_quests]
    end
  end
end
World::Quests.reset!
calls = $calls
World::Signals.subscribe('map.entered') { |e| calls << [:map, e.subject] }
World::Signals.subscribe('quest.started') { |e| calls << [:quest, e.subject] }
$game_switches = Game_Switches.new rescue nil
$scene = Scene_Map.new
no_loop = begin; Game_Map.new.setup(3); true; rescue SystemStackError; false; end
check('Game_Map#setup runs both hooks once, no endless loop', no_loop && calls.sort_by(&:to_s) == [[:map, 3], [:script_map, 3]])
calls.clear
quests = $quests = PFM::Quests.new # the engine reads the game's own quests
quests.start(1)
check('PFM::Quests#check_up_signal runs both hooks, the quest is announced once, no endless loop', (begin; quests.check_up_signal; true; rescue SystemStackError; false; end) &&
      calls.count { |c| c[0] == :quest } == 1 && calls.include?([:script_quests]))
check('loading the world file twice does not loop either', (begin; load File.join(ARGV[0], '4_Systems_805_World.rb'); Game_Map.new.setup(4); true; rescue SystemStackError; false; end))
exit($fails.zero? ? 0 : 1)
