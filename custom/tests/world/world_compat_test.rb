# Loads the world system together with the game's own scripts that hook the same PSDK methods (custom/psdk-scripts),
# in game order (PSDK first, project scripts after), and checks the hooks stack instead of calling each other forever.
# Usage: ruby world_compat_test.rb <PSDK scripts folder> <custom/psdk-scripts folder>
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
Dir[File.join(ARGV[1], '*.rb')].sort.each { |script| load script } # project scripts load after PSDK, as in the game

# quest effects set in Database > Quests replace the older Story events ones, never both
applied = []
StoryEvents.define_singleton_method(:data) { { 'quests' => { 'quest_1' => { 'start' => [1] }, 'quest_2' => { 'start' => [1] } } } }
StoryEvents.define_singleton_method(:apply_effects) { |_steps, label| applied << label }
QuestData.define_method(:verdia) { id == 2 ? { 'outcomes' => { 'start' => [{ 'kind' => 'heal_party' }] } } : nil }
StoryEvents.quest_outcomes(:quest_1, 'start')
StoryEvents.quest_outcomes(:quest_2, 'start')
check('Story events outcomes are skipped for a quest with effects of its own', applied == ['quest quest_1 start'])
QuestData.define_method(:verdia) { nil }
World::Quests.reset!

calls = []
StoryEvents.define_singleton_method(:spawn_npcs) { |_map| calls << :story_setup }
StoryEvents.define_singleton_method(:apply_debug_state) {}
StoryEvents.define_singleton_method(:quest_outcomes) { |symbol, phase| calls << [:story_quest, symbol, phase] }
World::Signals.subscribe('map.entered') { |e| calls << [:map, e.subject] }
World::Signals.subscribe('quest.started') { |e| calls << [:quest, e.subject] }
$game_switches = Game_Switches.new rescue nil
$scene = Scene_Map.new
no_loop = begin; Game_Map.new.setup(3); true; rescue SystemStackError; false; end
p calls if ENV['DEBUG']
check('Game_Map#setup runs both hooks once, no endless loop', no_loop && calls.sort_by(&:to_s) == [:story_setup, [:map, 3]].sort_by(&:to_s))
calls.clear
quests = $quests = PFM::Quests.new # the engine reads the game's own quests
quests.start(1)
check('PFM::Quests#check_up_signal runs both hooks once, no endless loop', (begin; quests.check_up_signal; true; rescue SystemStackError; false; end) &&
      calls.count { |c| c[0] == :quest } == 1 && calls.count { |c| c[0] == :story_quest } == 1)
check('loading the world file twice does not loop either', (begin; load File.join(ARGV[0], '4_Systems_805_World.rb'); Game_Map.new.setup(4); true; rescue SystemStackError; false; end))
exit($fails.zero? ? 0 : 1)
