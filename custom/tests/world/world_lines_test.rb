# Headless tests of memory, lines, background types, greetings and "Say a line" (Habitat H1), against the PSDK fork's
# real files (see event_harness.rb).
# Usage: ruby world_lines_test.rb <PSDK scripts folder> <empty work folder> [bench]
HARNESS_DIR = ARGV[0]
require_relative 'event_harness'

Dir.chdir(ARGV[1])
module PFM
  class << self
    attr_accessor :game_state unless respond_to?(:game_state)
  end
end
module Yuki
  module Sw; TJN_DayTime = 11; TJN_NightTime = 12; TJN_MorningTime = 13; TJN_SunsetTime = 14; end
end
class Object
  private

  def data_creature(_id) = Struct.new(:name).new('Pikachu')
  def data_item(_id) = Struct.new(:id, :db_symbol, :socket, :name).new(1, :potion, 1, 'Potion')
end
# Quest stages, as far as owned lines read them
class FakeQuests
  attr_accessor :stages
  def initialize = (@stages = {})
  def verdia_state?(_id, state, word) = state == 'at_stage' ? @stages[:old_rod] == word : @stages[:old_rod] == "end:#{word}"
end
class FakeBag
  attr_reader :items
  def initialize = (@items = Hash.new(0))
  def item_quantity(item) = @items[item]
  def remove_item(item, count) = (@items[item] -= count; true)
end
class FakeEnv
  attr_accessor :weather
  def rain? = @weather == :rain
  def sunny? = @weather == :sun
  def fog? = @weather == :fog
end

# ---- Studio data ----------------------------------------------------------------------------------------------------
%w[Data Data/Studio Data/Studio/worldStates Data/Studio/events Data/Studio/eventPlacements Data/Studio/characters
   Data/Studio/characterTypes Data/Studio/conversations Data/Studio/quests].each { |d| Dir.mkdir(d) unless Dir.exist?(d) }
File.write('Data/Studio/worldStates/verdale.json', JSON.generate(
  klass: 'StateGroup', id: 1, dbSymbol: 'verdale', path: '', description: '', entries: [
    { uid: 1, key: 'bridge_repaired', type: 'flag', scope: 'global', switchId: 101, default: false },
    { uid: 2, key: 'gifts', type: 'number', scope: 'character', default: 0 }
  ]
))
beat_coral = { kind: 'happened', signal: 'battle.won', subject: 'coral' }
File.write('Data/Studio/characters/tomas.json', JSON.generate(
  klass: 'Character', id: 1, dbSymbol: 'tomas', csvFileId: 700_001, sprite: 'npc_tomas', nameColor: 3,
  portraits: [{ emotion: 'neutral', image: 'tomas', side: 'left', mirror: false }],
  lines: [
    { key: 1, kind: 'talk', text: 2 },
    { key: 2, kind: 'talk', text: 3, when: beat_coral, repeat: 'once' },
    { key: 3, kind: 'talk', text: 4, when: { kind: 'happened', signal: 'character.talked', subject: 'tomas', count: 3, window: { days: 0 } } },
    { key: 4, kind: 'talk', text: 5, owner: { quest: 'old_rod', stage: 'ask' },
      scene: { blocks: [{ id: 'q', kind: 'line', speaker: { type: 'character', character: 'tomas' }, text: 10 },
                        { id: 'c', kind: 'choice', options: [{ text: 11, effects: [{ kind: 'add_state', uid: 2, amount: 1 }] }, { text: 12 }] }] } },
    { key: 5, kind: 'talk', text: 6, owner: { quest: 'old_rod', stage: 'find' } },
    { key: 6, kind: 'talk', text: 7, owner: { quest: 'old_rod', ending: 'returned' }, importance: 'normal',
      then: [{ kind: 'take_item', item: 'potion', count: 1 }] },
    { key: 7, kind: 'greeting', text: 8, when: { kind: 'period', periods: ['morning'] } },
    { key: 8, kind: 'talk', text: 9, importance: 'filler', scene: { conversation: 'chat' } },
    { key: 9, kind: 'bark', text: 13, cooldown: 5 },
    { key: 10, kind: 'shout', text: 2 },
    { key: 11, kind: 'talk' }
  ]
))
$file_texts[700_001] = { 0 => 'Tomas', 2 => "Fish aren't biting today.", 3 => 'You beat Coral? Impressive.',
                         4 => 'You again? Must like fishing.', 5 => 'Lost my old rod...', 6 => 'Did you find my rod?',
                         7 => "How's the old rod?", 8 => 'Morning!', 9 => '...', 10 => 'Will you look for it?', 11 => 'Yes',
                         12 => 'No', 13 => 'Nice catch, eh?' }
File.write('Data/Studio/characterTypes/villager.json', JSON.generate(
  klass: 'CharacterType', id: 1, dbSymbol: 'villager', csvFileId: 720_000, sprites: %w[old_a old_b], nameColor: 0,
  lines: [
    { key: 1, kind: 'talk', text: 2, role: 'small' },
    { key: 2, kind: 'talk', text: 3, when: { kind: 'state', uid: 1, op: 'is', value: false }, role: 'small' },
    { key: 3, kind: 'talk', text: 4, when: { kind: 'state', uid: 1, op: 'is', value: true }, role: 'news' },
    { key: 4, kind: 'talk', text: 5, when: { kind: 'happened', signal: 'line.heard', subject: '@villager.3' }, repeat: 'daily', role: 'small' }
  ]
))
$file_texts[720_000] = { 0 => 'Old villager', 2 => 'Nice weather.', 3 => "That bridge has been broken for weeks.\n\nSad, really.",
                         4 => 'Thanks to you the bridge is fixed!', 5 => 'Told you already, eh?' }
File.write('Data/Studio/characterTypes/kid.json', JSON.generate(
  klass: 'CharacterType', id: 2, dbSymbol: 'kid', csvFileId: 720_001, sprites: [], lines: [{ key: 1, kind: 'talk', text: 2 }]
))
$file_texts[720_001] = { 0 => '  ', 2 => 'Tag, you are it!' }
File.write('Data/Studio/conversations/chat.json', JSON.generate(
  klass: 'Conversation', id: 1, dbSymbol: 'chat', csvFileId: 600_000,
  blocks: [{ id: 'l', kind: 'line', speaker: { type: 'narrator' }, text: 0 }]
))
$file_texts[600_000] = { 0 => 'He stares at the sea.' }
link = ->(target, handle = 'Sright_default') { { "c#{target}#{handle}" => { sourceHandle: handle, target: target, targetHandle: 'Tleft_default' } } }
node = ->(type, extra = {}, outs = {}) { { type: type, connections: outs, studioData: { x: 0, y: 0, comments: [] } }.merge(extra) }
event = ->(symbol, id, extra) { File.write("Data/Studio/events/#{symbol}.json", JSON.generate({ klass: 'Event', dbSymbol: symbol, id: id, csvFileId: 500_000 + id, type: 'custom', triggers: [] }.merge(extra))) }
event.('tomas_npc', 1, character: 'tomas', commands: {})
event.('villager_npc', 2, characterType: 'villager', commands: {})
event.('kid_npc', 3, characterType: 'kid', commands: {})
event.('sign', 4, character: 'tomas', commands: {
         a: node.('start', { trigger: 'called', state: 'any' }, link.('b')),
         b: node.('say_line', { kind: 'greeting' }, link.('y', 'Sright_1').merge(link.('n', 'Sright_0'))),
         y: node.('show_message', { message: 0, narrator: 0 }), n: node.('show_message', { message: 1, narrator: 0 })
       })
event.('graph_talker', 5, character: 'tomas', commands: { a: node.('start', { trigger: 'key_press', state: 'any' }, link.('b')),
                                                           b: node.('show_message', { message: 2, narrator: 0 }) })
$file_texts[500_004] = { 0 => 'greeted', 1 => 'no greeting' }
$file_texts[500_005] = { 2 => 'my own graph' }
File.write('Data/Studio/eventPlacements/m3.json', JSON.generate(
  klass: 'EventPlacements', id: 1, dbSymbol: 'm3', mapId: 3, placements: [
    { uid: 1, event: 'tomas_npc', x: 5, y: 5 }, { uid: 2, event: 'villager_npc', x: 8, y: 5 }, { uid: 3, event: 'villager_npc', x: 9, y: 5 },
    { uid: 4, event: 'kid_npc', x: 12, y: 5 }, { uid: 5, event: 'sign', x: 1, y: 1 }, { uid: 6, event: 'graph_talker', x: 2, y: 1 }
  ]
))
File.write('Data/Studio/quests/old_rod.json', JSON.generate(
  klass: 'Quest', id: 1, dbSymbol: 'old_rod', isPrimary: false, resolution: 'default', objectives: [], earnings: [],
  verdia: { stages: [{ key: 'ask', rules: [{ when: { kind: 'happened', signal: 'choice.made', subject: 'tomas.4', detail: '11' } }] }] }
))
Studio2PSDK.instance_variable_set(:@data, { creatures__id: [], items__id: [], moves__id: [], natures__id: [] })
log = capture { Studio2PSDK.convert }
$game_data = Marshal.load(File.binread('Data/Studio/psdk.dat'))
tomas = $game_data[:world_characters][:tomas]
villager = $game_data[:world_character_types][:villager]
reads = $game_data[:memory_reads]

# ---- compiling ------------------------------------------------------------------------------------------------------
check('Studio2PSDK compiles background types and character lines', villager.is_a?(Studio::CharacterType) &&
      villager.lines.size == 4 && tomas.lines.size == 9 && villager.speaker_key == :'@villager' && data_character_type(:kid).name == '')
check('bad lines are reported: unknown kind skipped, a line with no text and no scene',
      log.include?('tomas: line 10: unknown kind "shout"') && log.include?('tomas: line 11: no text and no scene (skipped)'))
l = tomas.lines.to_h { |line| [line.key, line] }
check('a quest stage owner adds its stage to When and counts one fact; with no role it is always first, once per visit',
      l[5].condition == { 'kind' => 'quest', 'quest' => 'old_rod', 'is' => 'at_stage', 'stage' => 'find' } && l[5].specificity == 1 && l[5].priority == :first && l[5].repeat == :visit)
check('lines saved before H1.1: importance normal takes turns, filler is last; no role, no owner: takes turns',
      l[6].condition['is'] == 'ended_with' && l[6].priority == :turns && l[8].priority == :last && l[1].priority == :turns && l[1].repeat == :always)
role = ->(json) { World::LinesCompiler.priority_and_repeat(JSON.parse(JSON.generate(json)), json[:owner] ? {} : nil) }
check('... important: takes turns, or always first once per visit when a quest owns it; roles become priorities (H4.4), a priority wins, repeats are kept',
      role.(importance: 'important') == %i[turns always] && role.(importance: 'important', owner: 1, repeat: 'daily') == %i[first daily] &&
      role.(role: 'must', importance: 'filler') == %i[first always] && role.(role: 'news', repeat: 'visit') == %i[turns visit] &&
      role.(role: 'fallback') == %i[last always] && role.(priority: 'last', role: 'must') == %i[last always])
check('inline scenes compile like conversations, named scenes stay names',
      l[4].scene.is_a?(Studio::Conversation) && l[4].scene.db_symbol == :'tomas.4' && l[4].scene.csv_file_id == 700_001 && l[8].scene == :chat)
spec = ->(json) { World::LinesCompiler.specificity(JSON.parse(JSON.generate(json))) }
check('specificity: questions 1, all = sum, any = smallest branch, not = inner, chance and script 0',
      spec.(nil).zero? && spec.(beat_coral) == 1 && spec.({ all: [beat_coral, beat_coral, { kind: 'chance', percent: 5 }] }) == 2 &&
      spec.({ any: [{ all: [beat_coral, beat_coral] }, beat_coral] }) == 1 && spec.({ not: beat_coral }) == 1 && spec.({ all: [] }).zero?)
check('the reads table lists every memory question (lines, quests) and what "today" and "since" count from',
      reads[:keys].key?('battle.won:coral') && reads[:keys].key?('line.heard:@villager.3') && reads[:keys].key?('choice.made:tomas.4:11') &&
      reads[:since]['time.day'] == ['character.talked:tomas'])

# ---- the game -------------------------------------------------------------------------------------------------------
World::Registry.reset!
World::Events.reset!
World::Memory.reset!
World::Lines.reset!
$data_system = Struct.new(:switches, :variables).new([''], [''])
gs = PFM::GameState.allocate
PFM::GameState::ON_PLAYER_INITIALIZE.each_value { |b| gs.instance_exec(&b) }
PFM::GameState::ON_EXPAND_GLOBAL_VARIABLES.each_value { |b| gs.instance_exec(&b) }
PFM.game_state = Struct.new(:money).new(0)
$trainer = Struct.new(:name).new('Red')
$options = PFM::Options.new
$game_temp = FakeTemp.new
$game_player = FakePlayer.new
$game_player.x = 0
$game_player.y = 0
$game_system = FakeSystem.new
$game_screen = FakeScreen.new
$data_common_events = []
$quests = FakeQuests.new
$bag = FakeBag.new
$env = FakeEnv.new
$scene = Scene_Map.new
$game_map = Game_Map.new
$game_switches[Yuki::Sw::TJN_DayTime] = true
World.trace = true
out = capture { $game_map.setup(3) }
check('map.entered records the time of day as its detail', $world.happened['map.entered:3:day'] == 1 && out.include?('map.entered 3'))
npc = $game_map.events[20_001]
v1 = $game_map.events[20_002]
v2 = $game_map.events[20_003]
check('a background person looks like one of its type\'s sprites, always the same for a placement',
      v1.character_name == 'old_a' && v2.character_name == 'old_b')
def run_interpreter(frames = 60) = frames.times { $game_system.map_interpreter.update; $game_map.events.each_value(&:update) }
def talk(npc, *answers)
  $said.clear
  $answers.push(*answers)
  $last_out = capture do
    npc.start
    run_interpreter
  end
  $said.dup
end
said = talk(npc)
check('a character with no talk start says a talk line, in its name box with its portrait', said == [':[name=Tomas,3;face=64,tomas,255,false]:Fish aren\'t biting today.'] &&
      npc.locked == false)
check('talking records character.talked with the time of day; the trace says what was chosen and why',
      $world.happened['character.talked:tomas:day'] == 1 && $last_out.include?('[Lines] tomas talk -> #1 "Fish aren\'t biting today." (turns, 0 facts)') &&
      $last_out.include?('#2 When false') && $last_out.include?('#8 one never heard comes first'))
said = talk(npc)
check('the only small talk line: its round starts again', said.last.end_with?("Fish aren't biting today.") && $world.rounds[:tomas] == { 1 => true })
capture { World::Signals.emit(:'battle.won', :coral) }
said = talk(npc)
check('a line not said this round comes first (beat Coral)', said.last.end_with?('You beat Coral? Impressive.') && $last_out.include?('#1 one never heard comes first'))
said = talk(npc)
check('"talked 3 times today" (counted before this talk) joins the round; a "once" line is not said again',
      said.last.end_with?('You again? Must like fishing.'))
$quests.stages[:old_rod] = 'ask'
said = talk(npc, 0)
check('a quest-owned line is important: it wins, then plays its inline scene with a choice',
      said[0].end_with?('Lost my old rod...') && said[1] == ':[name=Tomas,3;face=64,tomas,255,false]:Will you look for it? [Yes|No]')
check('the scene\'s choice is "this character" (Tomas) and memory records it because a quest asks',
      state('verdale.gifts', :tomas) == 1 && $world.happened['choice.made:tomas.4:11'] == 1)
check('heard marks: day per line, last said per speaker', $world.heard[:tomas][4] == 0 && $world.last_said[:tomas] == 4)
said = talk(npc)
check('a quest reminder is said once per visit, then small talk (a new round)',
      ["Fish aren't biting today.", 'You again? Must like fishing.'].any? { |text| said.last.end_with?(text) } && $world.rounds[:tomas].size == 1)
World::Lines.map_changed
said = talk(npc, 1)
check('... and again after the player comes back', said[0].end_with?('Lost my old rod...'))
$quests.stages[:old_rod] = 'end:returned'
$bag.items[:potion] = 2
$world.rounds[:tomas].merge!(1 => true, 3 => true) # small talk already said this round
said = talk(npc)
check('an ending-owned line; its Then runs after the text; giving an item records item.given',
      said.last.end_with?("How's the old rod?") && $bag.items[:potion] == 1 && $world.happened['item.given:tomas:potion'] == 1)
check('heard lines are not recorded as memory unless a question asks', !$world.happened.key?('line.heard:tomas.6') && !$world.happened.key?('line.heard'))

# greetings
World::Lines.map_changed
$game_switches[Yuki::Sw::TJN_DayTime] = false
$game_switches[Yuki::Sw::TJN_MorningTime] = true
said = talk(npc)
check('a greeting is the first box of the first talk of a visit', said.size == 2 && said[0].end_with?('Morning!'))
said = talk(npc)
check('no second greeting in the same visit', said.size == 1 && !said[0].end_with?('Morning!'))
check('talks in the morning are recorded as morning', $world.happened['character.talked:tomas:morning'] == 2)

# background types
said = talk(v1) + talk(v1)
check('a background person: type name in the box, a blank line starts the next box; small talk takes turns (When false: out)',
      said.sort == [':[name=Old villager]:Nice weather.', ':[name=Old villager]:That bridge has been broken for weeks.', ':[name=Old villager]:Sad, really.'].sort)
check('type.talked is recorded; a heard line nobody asks about is not', $world.happened['type.talked:villager'] == 2 && !$world.happened.key?('line.heard:@villager.2'))
set_state('verdale.bridge_repaired', true)
said = talk(v2)
check('news comes first; heard marks of a type are shared by its people; a heard line a question reads is recorded',
      said == [':[name=Old villager]:Thanks to you the bridge is fixed!'] && $world.happened['line.heard:@villager.3'] == 1)
said = talk(v1)
check('one villager said the news: the other does not repeat it; a line about a heard line, not said this round, comes first',
      said.last.end_with?('Told you already, eh?'))
said = talk(v1) + talk(v1)
check('a daily line is not said again the same day; heard news takes turns with the small talk',
      said.none? { |text| text.end_with?('Told you already, eh?') } && said.any? { |text| text.end_with?('Nice weather.') } && said.any? { |text| text.end_with?('fixed!') })
$world.day += 1
said = (1..3).flat_map { talk(v1) }
check('... and is said again the next day, in the next round', said.count { |text| text.end_with?('Told you already, eh?') } == 1)

# taking turns
turns = World::DialogueCompiler.compile_character({ 'klass' => 'Character', 'id' => 8, 'dbSymbol' => 'turns', 'csvFileId' => 709_001,
                                                    'lines' => (1..3).map { |k| { 'key' => k, 'kind' => 'talk', 'text' => k } } })
order = []
capture { 30.times { line = World::Lines.choose(turns, :talk, World::Context.new(nil, 3, 1, :turns)); World::Lines.heard!(turns, line); order << line.key } }
check('small talk: every line once per round, never twice in a row', order.each_slice(3).all? { |round| round.sort == [1, 2, 3] } &&
      order.each_cons(2).none? { |a, b| a == b })
said = talk($game_map.events[20_004])
check('a type with a blank name shows no name box', said == ['Tag, you are it!'])

# "Say a line" node and an event's own talk graph
World::Lines.map_changed
$said.clear
capture { $game_system.map_interpreter.call_event(:sign) }
run_interpreter
check('Say a line: says the line, then takes the "said" output', $said == [':[name=Tomas,3;face=64,tomas,255,false]:Morning!', 'greeted'])
$said.clear
$game_switches[Yuki::Sw::TJN_MorningTime] = false
$game_switches[Yuki::Sw::TJN_NightTime] = true
capture { $game_system.map_interpreter.call_event(:sign) }
run_interpreter
check('Say a line: "nothing to say" output when nothing matches', $said.last == 'no greeting')
said = talk($game_map.events[20_006])
check('a state with its own talk start runs its graph, not the lines', said == ['my own graph'])

# barks
class FakeBubble
  attr_reader :text
  def initialize(_viewport, _character, text, _sprite = nil) = (@text = text; @frames = 3)
  def update = (@frames -= 1)
  def done? = @frames <= 0
  def dispose = nil
end
World::Barks.bubble_class = FakeBubble
World::Barks.clear
$game_player.x = 5
$game_player.y = 7
Graphics.frame_count = 10
capture { World::Barks.update(:vp) }
check('barks are bark lines, chosen like every line', World::Barks.bubbles[20_001]&.text == 'Nice catch, eh?' && $world.heard[:tomas].key?(9))

# ---- memory questions -----------------------------------------------------------------------------------------------
C = World::Conditions
ask = ->(json) { C.check(JSON.parse(JSON.generate(json))) }
check('memory: at least / exactly / fewer than / never, with a detail',
      ask.(kind: 'happened', signal: 'character.talked', subject: 'tomas', count: 11, op: 'ge') &&
      !ask.(kind: 'happened', signal: 'character.talked', subject: 'tomas', count: 12, op: 'ge') &&
      ask.(kind: 'happened', signal: 'character.talked', subject: 'tomas', detail: 'morning', count: 2, op: 'eq') &&
      ask.(kind: 'happened', signal: 'battle.won', subject: 'coral', count: 2, op: 'lt') &&
      ask.(kind: 'happened', signal: 'battle.lost', subject: 'coral', op: 'never') &&
      !ask.(kind: 'happened', signal: 'battle.won', subject: 'coral', op: 'never'))
check('"for the first time": never for talks (recorded at the end), exactly once for map visits (recorded on arrival)',
      ask.(kind: 'happened', signal: 'character.talked', subject: 'lyra', op: 'first') &&
      ask.(kind: 'happened', signal: 'map.entered', subject: 3, op: 'first') && !ask.(kind: 'happened', signal: 'character.talked', subject: 'tomas', op: 'first'))
capture { World::Signals.emit(:'custom.storm') }
capture { 2.times { World::Signals.emit(:'battle.won', :coral) } }
since = { since: { signal: 'custom.storm' } }
check('since: at least once after the last time the other thing happened',
      ask.(kind: 'happened', signal: 'battle.won', subject: 'coral', window: since) &&
      !ask.(kind: 'happened', signal: 'character.talked', subject: 'tomas', window: since) &&
      !ask.(kind: 'happened', signal: 'battle.won', subject: 'coral', window: { since: { signal: 'custom.never' } }))
check('since without a note (no question listed it when the other thing happened) counts at most 1',
      ask.(kind: 'happened', signal: 'battle.won', subject: 'coral', window: since, count: 1, op: 'eq'))
World::Memory.instance_variable_set(:@reads, { keys: {}, since: { 'custom.storm' => ['battle.won:coral'] } })
capture { World::Signals.emit(:'custom.storm') }
capture { 3.times { World::Signals.emit(:'battle.won', :coral) } }
check('"how many times since" counts from the note taken when the other thing happened',
      ask.(kind: 'happened', signal: 'battle.won', subject: 'coral', window: since, count: 3, op: 'eq'))
World::Memory.reset!
check('today and the last n days', ask.(kind: 'happened', signal: 'type.talked', subject: 'villager', window: { days: 0 }) &&
      !ask.(kind: 'happened', signal: 'map.entered', subject: 3, window: { days: 0 }) &&
      ask.(kind: 'happened', signal: 'map.entered', subject: 3, window: { days: 2 }) && !ask.(kind: 'happened', signal: 'map.entered', subject: 3, window: { days: 1 }))
check('time of day, weather, current map', ask.(kind: 'period', periods: %w[morning night]) && !ask.(kind: 'period', periods: %w[day]) &&
      ($env.weather = :rain; ask.(kind: 'weather', weathers: %w[rain fog])) && !ask.(kind: 'weather', weathers: %w[sun]) &&
      ask.(kind: 'map', maps: [3, 4]) && !ask.(kind: 'map', maps: [4]))
check('old memory leaves still work', ask.(kind: 'happened', signal: 'battle.won', subject: 'coral', count: 5) &&
      $world.happened?('battle.won', :coral, 6))

# ---- saves ----------------------------------------------------------------------------------------------------------
copy = Marshal.load(Marshal.dump($world))
check('save round trip keeps counts, times, notes and heard marks', copy.times == $world.times && copy.heard == $world.heard && copy.order == $world.order)
old = PFM::World.allocate
old.instance_variable_set(:@version, 2)
old.instance_variable_set(:@happened, { 'battle.won' => 2, 'battle.won:coral' => 2, 'custom.storm' => 1 })
old.instance_variable_set(:@day, 4)
old.migrate!
check('an older save gets empty times and heard marks; its counts stay', old.version == PFM::World::VERSION && old.times == {} && old.heard == {} &&
      old.happened?('battle.won', :coral, 2))
$world = old
check('older records count as long ago: never "today", "since" an older record counts what came after it',
      !ask.(kind: 'happened', signal: 'battle.won', subject: 'coral', window: { days: 0 }) &&
      (capture { World::Signals.emit(:'battle.won', :coral) }; ask.(kind: 'happened', signal: 'battle.won', subject: 'coral', window: since)))
$world = copy

puts "#{$fails} failure(s)"
exit(1) if $fails.positive? && ARGV[2] != 'bench'

if ARGV[2] == 'bench'
  require 'benchmark'
  World.trace = false
  many = { 'klass' => 'Character', 'id' => 9, 'dbSymbol' => 'many', 'csvFileId' => 709_000,
           'lines' => Array.new(60) { |i| { 'key' => i + 1, 'kind' => 'talk', 'text' => 2, 'role' => %w[fallback small news must][i % 4],
                                           'when' => i.even? ? { 'kind' => 'happened', 'signal' => 'battle.won', 'subject' => "t#{i}" } : { 'kind' => 'state', 'uid' => 1, 'op' => 'is', 'value' => true } } } }
  speaker = World::DialogueCompiler.compile_character(many)
  context = World::Context.new(nil, 3, 1, :many)
  World::Lines.choose(speaker, :talk, context)
  n = 2000
  # best of 5: another program on the machine must not decide the result
  t = Array.new(5) { Benchmark.realtime { n.times { World::Lines.choose(speaker, :talk, context) } } }.min
  puts format('INFO choosing a line among 60: %.4f ms (target < 0.05 ms)', t * 1000 / n)
  check('bench: choosing a line < 0.05 ms', t * 1000 / n < 0.05)
  n = 100_000
  t = Array.new(5) { Benchmark.realtime { n.times { |i| World::Signals.emit(:'character.talked', :tomas, detail: 'day') if i } } }.min
  puts format('INFO emit with memory (3 records): %.2f us (target < 2 us)', t * 1_000_000 / n)
  check('bench: emit with memory < 2 us', t * 1_000_000 / n < 2)
  big = PFM::World.new
  before = Marshal.dump(big).bytesize
  20_000.times { |i| big.record(:'battle.won', "trainer_#{i}") }
  2000.times { |c| 5.times { |k| big.heard!(:"character_#{c}", k) } }
  size = Marshal.dump(big).bytesize - before
  per = (size - Marshal.dump(big.heard).bytesize).fdiv(20_000)
  puts format('INFO save: 20,000 records + 10,000 heard lines: %d KB, %.0f bytes per record (target < 64)', size / 1024, per)
  check('bench: memory save size < 64 bytes per record', per < 64)
  types = Array.new(200) { |i| { 'klass' => 'CharacterType', 'id' => i, 'dbSymbol' => "t#{i}", 'csvFileId' => 720_000 + i, 'lines' => many['lines'] } }
  chars = Array.new(2000) { |i| many.merge('id' => i, 'dbSymbol' => "c#{i}") }
  t = Benchmark.realtime { chars.each { |c| World::DialogueCompiler.compile_character(c) }; types.each { |c| World::LinesCompiler.compile_type(c) } }
  puts format('INFO compiling 2,000 characters + 200 types with 60 lines each (132,000 lines): %.0f ms', t * 1000)
  puts "#{$fails} failure(s)"
  exit(1) if $fails.positive?
end
