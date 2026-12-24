# Runs the story-events runtime against PSDK's real PFM::Quests code (lines 1-731 of 4_Systems_800_Quest.rb)
require 'json'
Dir.chdir(ARGV[1])
$fails = 0
def check(label, ok) = (puts "#{ok ? 'PASS' : 'FAIL'} #{label}"; $fails += 1 unless ok)
Objective = Struct.new(:objective_method_name, :objective_method_args, :hidden_by_default)
QuestData = Struct.new(:id, :db_symbol, :objectives, :earnings, :name)
DB = {
  3 => QuestData.new(3, :q_one, [Objective.new(:objective_speak_to, [0, 'Marek'], false), Objective.new(:objective_obtain_item, [:potion, 2], false),
                                 Objective.new(:objective_custom, [0, 4], true), Objective.new(:objective_beat_npc, [1, 'Doran', 2], false)], [], 'One'),
  4 => QuestData.new(4, :q_two, [Objective.new(:objective_custom, [0, 5], false)], [], 'Two'),
  5 => QuestData.new(5, :q_three, [Objective.new(:objective_custom, [0, 6], false)], [], 'Three'),
  6 => QuestData.new(6, :q_locked, [Objective.new(:objective_custom, [0, 7], false)], [], 'Locked')
}
class Object
  def data_quest(id) = DB.fetch(id) { DB.values.find { |q| q.db_symbol == id } || QuestData.new(-1, :__undef__, [], [], '') }
end
class Scene_Map; def spriteset = (Struct.new(:x) { def inform_quest(*) = nil }).new(1); end
class Game_Map; def setup(_id); end; end
psdk = File.read(ARGV[0], encoding: 'utf-8').delete("\r").lines
eval(psdk[0...psdk.index { |l| l.start_with?('  class GameState') }].join + "end\n") # module PFM, without its GameState hook
File.write('Data/story_events.json', JSON.generate({ 'values' => {}, 'events' => {} }))
DB.each_value { |q| File.write("Data/Studio/quests/#{q.db_symbol}.json", JSON.generate({ 'id' => q.id, 'requires' => q.id == 6 ? ['q_one'] : [] })) }
load File.expand_path('../../psdk-scripts/00200_story_events.rb', __dir__)
$quests = PFM::Quests.new
$scene = Scene_Map.new
S = StoryEvents
interp = Interpreter.allocate

check('not started at first', S.quest_state?(3, 'not_started') && S.quest_state?(3, 'available'))
check('locked quest is not available', S.quest_state?(6, 'not_started') && !S.quest_state?(6, 'available'))
check('completing an objective of a quest not started does nothing', S.complete_objective(3, 0) == false)
interp.quest_step(3, 'start')
check('started: in progress', S.quest_state?(3, 'active') && !S.quest_state?(3, 'not_started'))
check('objective 1 not done yet', !S.objective_done?(3, 0))
interp.quest_step(3, 'objective', 0)
check('talk-to objective done', S.objective_done?(3, 0))
check('PSDK agrees (speak_to data)', $quests.active_quest(3).send(:objective_speak_to, 0, 'Marek'))
check('hidden custom objective hidden at start', !$quests.goal_shown?(3, 2))
interp.quest_step(3, 'objective', 2)
check('hidden custom objective done and revealed', S.objective_done?(3, 2) && $quests.goal_shown?(3, 2))
interp.quest_step(3, 'objective', 3)
check('beat-npc objective done at its required count', S.objective_done?(3, 3))
check('still in progress while an objective is left', S.quest_state?(3, 'active'))
interp.quest_step(3, 'objective', 1)
check('item objective done -> quest finishes by itself', S.quest_state?(3, 'finished') && S.quest_state?(3, 'unrewarded'))
check('every objective reads as done once finished', S.objective_done?(3, 1))
interp.quest_step(3, 'reward')
check('rewarded after giving rewards', S.quest_state?(3, 'rewarded') && !S.quest_state?(3, 'unrewarded'))
check('the prerequisite is met, so the locked quest is now available', S.quest_state?(6, 'available'))

interp.quest_step(4, 'start')
interp.quest_step(4, 'finish')
check('finish now skips remaining objectives', S.quest_state?(4, 'finished') && S.objective_done?(4, 0))
interp.quest_step(5, 'start')
interp.quest_step(5, 'fail')
check('failed', S.quest_state?(5, 'failed') && !S.quest_state?(5, 'active'))
interp.quest_step(5, 'start')
check('a failed quest can be started again', S.quest_state?(5, 'active'))

File.write('Data/story_events.json', JSON.generate({ 'values' => {}, 'events' => { 'e' => [
  { 't' => 'dialogue', 'text' => "Marek: Late again.\n\nYou should go.\n\nNarrator: The bell rings.\n\nDoran: Wait!" },
  { 't' => 'quest', 'action' => 'objective', 'id' => 'q_one', 'n' => '2' },
  { 't' => 'if', 'kind' => 'quest', 'name' => 'q_one', 'state' => 'available', 'then' => [], 'else' => [] },
  { 't' => 'if', 'kind' => 'objective', 'name' => 'q_one', 'n' => '1', 'then' => [], 'else' => [] }] } }))
list = S.compile('e')
says = list.select { |c| c.code == 101 }.map { |c| c.parameters[0] }
check('conversation: 4 boxes, speaker carried over, narrator has no name', says == ['Marek: Late again.', 'Marek: You should go.', 'The bell rings.', 'Doran: Wait!'])
scripts = list.select { |c| [355, 111].include?(c.code) }.map { |c| c.parameters.last }
check('quest step compiles with objective index', scripts.include?("quest_step(3, 'objective', 2)"))
check('quest state condition compiles', scripts.include?("StoryEvents.quest_state?(3, 'available')"))
check('objective condition compiles', scripts.include?('StoryEvents.objective_done?(3, 1)'))
exit($fails.zero? ? 0 : 1)
