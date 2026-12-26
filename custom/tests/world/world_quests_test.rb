# Milestone 4 (Quests 2.0) against the PSDK fork's real files: PFM::Quests, Studio2PSDK, the clock (Yuki::TJN), the journal
# UI classes, the interpreter and the world files, in a headless game.
# Usage: ruby world_quests_test.rb <PSDK scripts folder> <empty work folder> [bench] [Studio export folder]
require 'benchmark'
HARNESS_DIR = ARGV[0]
TESTS_DIR = __dir__
class Scene_Map
  Informer = Struct.new(:list) { def inform_quest(name, status) = list << [name, status] }
  def spriteset = $banners
  def update_map_logic = $game_system.map_interpreter.update
  private :update_map_logic
end
$banners = Scene_Map::Informer.new([])
module GamePlay; def self.quest_ui_class=(_); end; end
module Graphics; def self.on_start = nil; end

# ---- the drawing classes PSDK's journal is built on (records what it is told to draw) --------------------------------
class Viewport; attr_reader :rect; def initialize = (@rect = Struct.new(:height, :width).new(0, 320)); end
class DrawnText
  attr_accessor :text, :visible, :x, :y, :opacity, :real_width
  def initialize(text = '') = (@text = text; @x = @y = 0; @real_width = 10)
  alias multiline_text= text=
end
Text = Class.new(DrawnText) { def initialize(_a, _vp, _x, _y, _w, _h, text, *) = super(text) }
module UI
  NO = Object.new
  class SpriteStack
    attr_accessor :visible, :x, :y, :opacity
    attr_reader :viewport, :drawn
    def initialize(viewport, x = 0, y = 0) = (@viewport = viewport; @x = x; @y = y; @drawn = [])
    def add_text(_x, _y, _w, _h, text = '', *_rest, **_opt) = (@drawn << (t = DrawnText.new(text.to_s)); t)
    def add_sprite(*) = (@drawn << (s = DrawnText.new('sprite')); s)
    alias add_background add_sprite
    def push_sprite(sprite) = (@drawn << sprite; sprite)
    def dispose = (@disposed = true)
  end
end

require_relative 'event_harness'

# PSDK's journal and banner (the scene itself only reads keys)
quest_file = PsdkLoader.read(HARNESS_DIR, '4_Systems_800_Quest.rb')
from = quest_file.index("module UI\n")
to = quest_file.index { |l| l.start_with?('Graphics.on_start') }
ui = quest_file[from...to].join
# keep the classes the engine extends; the scrolling lists are replaced by a fake
eval(ui, TOPLEVEL_BINDING)
# PSDK's clock
engine = PsdkLoader.read(HARNESS_DIR, '4_Systems_003_Map_Engine.rb')
from = engine.index("  module TJN\n")
to = (from...engine.size).find { |i| engine[i] == "  end\n" }
module Yuki
  module Sw; TJN_NoTime = 8; TJN_RealTime = 7; TJN_Enabled = 10; end
  module Var; TJN_Month = 15; TJN_MDay = 16; TJN_Week = 14; TJN_Tone = 17; Trainer_Battle_ID = 8; Second_Trainer_ID = 35; Third_Trainer_ID = 37; end
end
module Scheduler; def self.start(*) = nil; end
eval("module Yuki\n#{engine[from..to].join}end\n", TOPLEVEL_BINDING)
module Yuki; module TJN; class << self; private; def update_tone = nil; def should_update_tone_each_minute = false; end; end; end
module Yuki; module TJN; def self.update_timed_events(*) = nil; end; end
module Battle
  class Scene
    attr_reader :logic
    def initialize(result) = (@logic = Struct.new(:battle_result).new(result))
    def fight = battle_end
    private
    def battle_end = (@battle_result = @logic.battle_result; $game_variables[8] = $game_variables[35] = 0)
  end
end
Kernel.load(File.join(HARNESS_DIR, '4_Systems_808_World_Quests.rb')) # again, now that the scene, clock and journal exist (load order of the game)
Kernel.load(File.join(HARNESS_DIR, '5_Battle_95_World_Signals.rb'))

# ---- data, as Studio saves it -----------------------------------------------------------------------------------------
Dir.chdir(ARGV[1])
%w[quests worldStates characters events eventPlacements conversations].each { |f| FileUtils.mkdir_p("Data/Studio/#{f}") } if require('fileutils') || true
def write(folder, name, hash) = File.write("Data/Studio/#{folder}/#{name}.json", JSON.generate(hash))
def story(key, stage, track, **extra)
  hidden = extra.delete(:hidden) || false
  { objectiveMethodName: 'objective_verdia', objectiveMethodArgs: [key], textFormatMethodName: 'text_verdia', hiddenByDefault: hidden,
    verdia: { key: key, stage: stage, text: nil, optional: false, group: nil, track: track, effects: [] }.merge(extra) }
end
def psdk(name, args, **verdia) = { objectiveMethodName: "objective_#{name}", objectiveMethodArgs: args, textFormatMethodName: "text_#{name}", hiddenByDefault: false }.merge(verdia.empty? ? {} : { verdia: verdia })
def quest(id, symbol, objectives, verdia = nil, requires: nil, earnings: [])
  hash = { klass: 'Quest', id: id, dbSymbol: symbol, isPrimary: false, resolution: 'default', objectives: objectives, earnings: earnings }
  hash[:requires] = requires if requires
  hash[:verdia] = verdia if verdia
  write('quests', symbol, hash)
end
def stage(key, rules, **extra) = { key: key, name: nil, journal: nil, effects: [], failWhen: nil, timeLimit: nil, failTo: nil, next: rules }.merge(extra)
def set(uid, value) = { kind: 'set_state', uid: uid, value: value }
def add(uid, amount = 1, **extra) = { kind: 'add_state', uid: uid, amount: amount }.merge(extra)
MONEY = { earningMethodName: 'earning_money', earningArgs: [500], textFormatMethodName: 'text_earn_money' }.freeze

entries = [
  { uid: 1, key: 'toll', type: 'number', scope: 'global', variableId: 101 },
  { uid: 2, key: 'log', type: 'number', scope: 'global', variableId: 102 },
  { uid: 3, key: 'storm', type: 'flag', scope: 'global', switchId: 201 },
  { uid: 4, key: 'trust', type: 'number', scope: 'character' },
  { uid: 5, key: 'tries', type: 'number', scope: 'quest' },
  { uid: 6, key: 'open', type: 'flag', scope: 'global', switchId: 202 }
]
write('worldStates', 'v', { klass: 'StateGroup', id: 1, dbSymbol: 'v', entries: entries })
write('characters', 'lyra', { klass: 'Character', id: 1, dbSymbol: 'lyra', csvFileId: 700_001 })
write('events', 'lyra_npc', { klass: 'Event', id: 1, dbSymbol: 'lyra_npc', csvFileId: 500_001, character: 'lyra',
                              states: [{ id: 'after', name: 'After', condition: { kind: 'quest', quest: 'bridge', is: 'ended_with', ending: 'kind' } },
                                       { id: 'deliver', name: 'Deliver', condition: { kind: 'quest', quest: 'bridge', is: 'at_stage', stage: 'deliver' } },
                                       { id: 'plain', name: 'Plain', condition: { all: [] } }],
                              commands: { s1: { type: 'start', trigger: 'key_press', state: 'plain', connections: { a: { sourceHandle: 'Sright_default', target: 'e1' } } },
                                          e1: { type: 'effects', effects: [{ kind: 'quest', quest: 'errand', action: 'start' }], connections: {} },
                                          s2: { type: 'start', trigger: 'key_press', state: 'deliver', connections: { a: { sourceHandle: 'Sright_default', target: 'm1' } } },
                                          m1: { type: 'show_message', message: 3, connections: {} },
                                          s3: { type: 'start', trigger: 'signal', state: 'any', signal: 'quest.stage', subject: 'bridge', detail: 'deliver', connections: { a: { sourceHandle: 'Sright_default', target: 'm2' } } },
                                          m2: { type: 'show_message', message: 4, connections: {} },
                                          s4: { type: 'start', trigger: 'signal', state: 'any', signal: 'quest.stage', subject: 'bridge', detail: 'nowhere', connections: { a: { sourceHandle: 'Sright_default', target: 'm3' } } },
                                          m3: { type: 'show_message', message: 5, connections: {} } } })
write('eventPlacements', 'm5', { klass: 'EventPlacements', id: 1, dbSymbol: 'm5', mapId: 5, placements: [{ uid: 1, event: 'lyra_npc', x: 2, y: 2, direction: 2 }] })

quest(1, 'old', [psdk('custom', [0, 1]), psdk('obtain_item', ['plank', 2])], earnings: [MONEY])
quest(2, 'bridge',
      [story('planks', 'gather', { kind: 'have_item', item: 'plank', count: 5 }, text: 3, effects: [add(2, 1)]),
       story('tell_lyra', 'deliver', { kind: 'talk_to', character: 'lyra' }, text: 4)],
      { category: 'character', giver: 'lyra', turnIn: 'lyra', textFile: 800_002, nextTextId: 20, start: 'by_event', rewards: 'on_finish',
        outcomes: { start: [set(1, 0)], finish: [{ effect: add(4, 5), show: true, label: nil }, { effect: add(2, 100), show: false }], fail: [] },
        endings: [{ key: 'kind', journal: 8, rewards: [{ effect: { kind: 'give_item', item: 'potion', count: 2 }, show: true, label: 9 }] },
                  { key: 'greedy', rewards: [{ effect: { kind: 'money', amount: 50 }, show: false }] }],
        stages: [stage('gather', [{ when: nil, to: 'deliver' }], journal: 2),
                 stage('deliver', [{ when: { kind: 'state', uid: 1, op: 'eq', value: 0 }, end: 'kind' }, { when: nil, end: 'greedy' }],
                       journal: 6, effects: [add(2, 10)])] },
      earnings: [MONEY])
quest(3, 'errand', [story('talk', 'one', { kind: 'talk_to', character: 'lyra' })],
      { giver: 'lyra', stages: [stage('one', [{ when: nil, end: 'done' }])], rewards: 'by_event', endings: [{ key: 'done', rewards: [{ effect: add(2, 7) }] }] }, earnings: [MONEY])
quest(4, 'many',
      [story('beat', 'a', { kind: 'defeat_trainer', trainer: 'rival' }), story('reach', 'a', { kind: 'reach_map', map: 9 }),
       story('cond', 'a', { kind: 'condition', condition: { kind: 'state', uid: 3, op: 'is', value: true } }),
       story('bell', 'a', { kind: 'signal', signal: 'custom.bell', count: 2 }), story('count', 'a', { kind: 'count', count: 3 }),
       story('manual', 'a', { kind: 'manual' }), story('bonus', 'a', { kind: 'manual' }, optional: true, hidden: true),
       story('or_a', 'b', { kind: 'manual' }, group: 'g'), story('or_b', 'b', { kind: 'manual' }, group: 'g')],
      { stages: [stage('a', [{ when: nil, to: 'b' }]), stage('b', [{ when: nil, end: 'finished' }])] })
quest(5, 'timed', [story('x', 'a', { kind: 'manual' }), story('y', 'late', { kind: 'manual' })],
      { timeLimit: { days: 5 }, outcomes: { fail: [add(2, 1000)] },
        stages: [stage('a', [{ when: nil, end: 'finished' }], timeLimit: { days: 2 }, failTo: { to: 'late' }), stage('late', [{ when: nil, end: 'finished' }])] })
quest(6, 'storm_fail', [story('x', 'a', { kind: 'manual' })], { failWhen: { kind: 'state', uid: 3, op: 'is', value: true }, stages: [stage('a', [{ when: nil, end: 'finished' }])] })
quest(7, 'again', [story('x', 'a', { kind: 'manual' })], { repeatable: { max: 2 }, rewards: 'on_finish', stages: [stage('a', [{ when: nil, end: 'finished' }])] }, earnings: [MONEY])
quest(8, 'auto', [story('x', 'a', { kind: 'manual' })], { start: 'when_available', availableWhen: { kind: 'state', uid: 6, op: 'is', value: true }, stages: [stage('a', [{ when: nil, end: 'finished' }])] }, requires: ['again'])
quest(9, 'mixed', [psdk('beat_pokemon', ['eevee', 1], key: 'one', stage: 'a'), psdk('beat_pokemon', ['eevee', 2], key: 'two', stage: 'b')],
      { stages: [stage('a', [{ when: nil, to: 'b' }]), stage('b', [{ when: nil, end: 'finished' }])] })
quest(10, 'waits', [], { stages: [stage('a', [{ when: { kind: 'state', uid: 6, op: 'is', value: true }, to: 'b' }, { when: nil, end: 'wrong' }]), stage('b', [{ when: nil, end: 'finished' }])] })
quest(11, 'loop', [], { stages: [stage('a', [{ when: { kind: 'chance', percent: 100 }, to: 'b' }]), stage('b', [{ when: { kind: 'chance', percent: 100 }, to: 'a' }])] })
quest(12, 'broken', [story('x', 'a', { kind: 'condition', condition: { kind: 'nonsense' } })],
      { stages: [stage('a', [{ when: nil, end: 'finished' }], effects: [{ kind: 'nonsense' }, add(2, 1)])] })
quest(13, 'starter', [psdk('beat_pokemon', ['eevee', 1])], { outcomes: { finish: [{ effect: { kind: 'quest', quest: 'old', action: 'start' } }] } })
quest(14, 'secret', [psdk('beat_pokemon', ['eevee', 1], key: 'a', stage: 's').merge(hiddenByDefault: true)],
      { stages: [stage('s', [{ when: nil, end: 'finished' }])] })

Studio2PSDK.instance_variable_set(:@data, { creatures__id: [], items__id: [], moves__id: [], natures__id: [] })
capture { Studio2PSDK.convert }
$game_data = Marshal.load(File.binread('Data/Studio/psdk.dat'))
NAMES = { 1 => 'Old', 2 => 'Fix the bridge', 7 => 'Again' }.freeze
class Studio::Quest
  def name = NAMES[@id] || @db_symbol.to_s
  def description = "About #{@db_symbol}"
end
Thing = Struct.new(:id, :db_symbol, :name, :socket)
ITEMS = { plank: Thing.new(1, :plank, 'Plank', 1), potion: Thing.new(2, :potion, 'Potion', 1) }.freeze
Zone = Struct.new(:maps, :name)
class Object
  private

  def data_quest(id) = id.is_a?(Integer) ? ($game_data[:quests__id].find { |q| q.id == id } || $game_data[:quests][:__undef__]) : ($game_data[:quests][id] || $game_data[:quests][:__undef__])
  def each_data_quest(&block) = $game_data[:quests__id].each(&block)
  def data_item(id) = id.is_a?(Integer) ? ITEMS.values.find { |i| i.id == id } : ITEMS[id] || Thing.new(0, :__undef__, '', 0)
  def data_trainer(id) = id.is_a?(Integer) ? Thing.new(id, { 4 => :rival, 6 => :guard }[id] || :__undef__) : Thing.new(4, id, 'Rival')
  def data_creature(id) = Thing.new(1, id, id.to_s.capitalize)
  def each_data_zone = [Zone.new([], 'x'), Zone.new([9], 'Verdale')].each
  def parse_text(*) = 'money'
end
$file_texts[9000] = { 52 => 'Get %<amount>d %<item_name>s (%<found>d/%<amount>d)', 53 => 'Speak to %<name>s', 55 => 'Beat %<amount>d %<name>s (%<found>d/%<amount>d)',
                      58 => 'Beat %<name>s', 147 => 'New', 148 => 'Done', 149 => 'Failed' }
$file_texts[700_001] = { 0 => 'Lyra' }
$file_texts[800_002] = { 2 => 'Find planks.', 3 => 'Find planks', 4 => 'Tell Lyra', 6 => "Go back.\nLyra waits.", 8 => 'Lyra is happy.', 9 => 'Two potions' }

module PFM; class << self; attr_accessor :game_state; end; end
class QuestState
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

def new_game
  World::Registry.reset!
  World::Events.reset!
  World::Signals.clear
  World::Quests.reset!
  $quests = PFM::Quests.new
  $game_temp = FakeTemp.new
  $game_screen = FakeScreen.new
  $game_variables = $game_switches = nil # PSDK keeps the previous game's stores otherwise
  gs = PFM::GameState.allocate
  PFM::GameState::ON_PLAYER_INITIALIZE.each_value { |b| gs.instance_exec(&b) }
  PFM.game_state = QuestState.new
  $bag = PFM.game_state.bag = PFM::Bag.new(PFM.game_state)
  $game_system = FakeSystem.new
  $scene = Scene_Map.new
  $game_map = nil
  $banners.list.clear
  PFM::GameState::ON_EXPAND_GLOBAL_VARIABLES.each_value { |b| gs.instance_exec(&b) }
  $game_variables[15] = $game_variables[16] = 1
  $game_map = Game_Map.new
  $game_map.setup(5)
  $said.clear
  frames(2)
  gs
end

def frames(n = 40)
  n.times do
    $scene.send(:update_map_logic)
    $game_map.events.each_value(&:update)
  end
end
def apply(...) = $quests.verdia_apply(...)
def is?(id, state, word = nil) = $quests.verdia_state?(id, state, word)
def day_passes = 1440.times { Yuki::TJN.send(:update_time) }
def banners = $banners.list.dup.tap { $banners.list.clear }

# ---- quests without anything new: PSDK's behaviour ---------------------------------------------------------------------
new_game
check('Studio data reaches the game as plain data, only where Studio wrote it', data_quest(1).verdia.nil? && data_quest(2).verdia['stages'][0]['key'] == 'gather' &&
      data_quest(2).objectives[0].verdia['track']['kind'] == 'have_item' && data_quest(1).objectives[1].objective_method_args == [:plank, 2])
$quests.start(1)
frames(1)
check('old quest: starts with PSDK\'s banner, first objective open', banners == [['Old', :new]] && is?(1, 'active') && !$quests.objective_done?(1, 0))
check('old quest: PSDK\'s own journal list', $quests.active_quest(1).objective_text_list.map(&:last) == [false, false])
$bag.add_item(:plank, 2)
check('old quest: item objective counted by PSDK', $quests.objective_done?(1, 1) && is?(1, 'active'))
$quests.complete_custom_objective(1, 0)
frames(1)
check('old quest: finishes when every objective is done, rewards wait for an event', is?(1, 'unrewarded') && $quests.finished?(1) && banners == [['Old', :completed]] && PFM.game_state.money.zero?)
$quests.get_earnings(1)
check('old quest: rewards given once', is?(1, 'rewarded') && PFM.game_state.money == 500 && !$quests.get_earnings(1) && PFM.game_state.money == 500)
check('old quest: a finished quest cannot restart', $quests.start(1) == false && is?(1, 'finished'))

# ---- the bridge: stages, automatic objectives, talk, two endings, rewards -----------------------------------------------
new_game
heard = []
%w[quest.started quest.stage quest.objective quest.finished quest.rewarded].each { |t| World::Signals.subscribe(t, :bridge) { |e| heard << [t, e.data[:detail]] } }
set_state('v.toll', 9)
apply(2, 'start')
check('starts in its first stage; start effects run', is?(2, 'at_stage', 'gather') && quest_stage(:bridge) == :gather && state('v.toll').zero? && banners == [['Fix the bridge', :new]])
journal = World::QuestTexts.method(:description)
running = $quests.active_quest(2)
check('journal: kind of quest, giver, stage text', journal.call(running) == "Character quest, from Lyra \nFind planks.")
$bag.add_item(:plank, 3)
check('item objective shows its count', running.objective_text_list == [['Find planks (3/5)', false]])
$bag.add_item(:plank, 2)
check('stage changes by itself: objective effect, stage effect', is?(2, 'at_stage', 'deliver') && state('v.log') == 11 && $quests.objective_done?(2, 'planks') && $quests.objective_done?(2, 0))
frames(1)
check('"Quest updated" banner once', banners == [['Fix the bridge', :updated]])
check('journal: current stage first, earlier stages done', running.objective_text_list == [['Tell Lyra', false], ['Find planks (5/5)', true]] && journal.call(running).end_with?("Go back. \nLyra waits."))
frames(40)
check('an event starts "when bridge reaches stage deliver" (not for another stage)', $said.include?('No') && !$said.include?('Pick one'))
lyra = $game_map.events[20_001]
check('an event state can be "while bridge is at stage deliver"', lyra.world_state.id == 'deliver')
$said.clear
lyra.start
frames(40)
check('talking to the character finishes it with the ending its rules choose', $said == ['Yes'] && is?(2, 'ended_with', 'kind') && !is?(2, 'ended_with', 'greedy') && quest_ending(:bridge) == :kind)
check('rewards are automatic: money, shown and hidden changes, ending rewards', PFM.game_state.money == 500 && state('v.trust', :lyra) == 5 && state('v.log') == 111 &&
      $bag.item_quantity(:potion) == 2 && is?(2, 'rewarded') && banners == [['Fix the bridge', :completed]])
check('signals carry the stage, objective and ending', heard == [['quest.stage', :gather], ['quest.started', :gather], ['quest.objective', :planks], ['quest.stage', :deliver], ['quest.objective', :tell_lyra],
                                                                  ['quest.rewarded', nil], ['quest.finished', :kind]])
check('the event follows the ending', lyra.world_state.id == 'after')
ended = $quests.finished_quest(2)
check('finished journal: the ending\'s text and shown rewards only', journal.call(ended) == "Character quest, from Lyra \nLyra is happy." &&
      World::QuestTexts.rewards(ended).map(&:text) == ['Lyra: trust +5', 'Two potions'])
check('nothing listens for a finished quest any more', World::Quests.instance_variable_get(:@handles).empty?)

new_game
apply(2, 'start')
set_state('v.toll', 20)
$bag.add_item(:plank, 5)
apply(2, 'objective', 'tell_lyra')
check('the other ending; an event effect completes an objective by key', quest_ending(:bridge) == :greedy && PFM.game_state.money == 550 && $bag.item_quantity(:potion).zero?)

# ---- the talk that gives a quest does not count ------------------------------------------------------------------------
new_game
$game_map.events[20_001].start
frames(30)
check('the talk that gave the quest does not complete "talk to Lyra"', is?(3, 'active') && !$quests.objective_done?(3, 'talk'))
$game_map.events[20_001].start
frames(30)
check('the next talk does', is?(3, 'finished'))
check('rewards by event: nothing given at the end, ending rewards wait too', is?(3, 'unrewarded') && PFM.game_state.money.zero? && state('v.log').zero?)
apply(3, 'reward')
check('... until the event gives them', PFM.game_state.money == 500 && state('v.log') == 7)
check('automatic objective text uses PSDK\'s translated sentence', $quests.finished_quest(3).objective_text_list == [['Speak to Lyra', true]])

# ---- every tracking kind, optional, hidden, "or" -------------------------------------------------------------------------
new_game
apply(4, 'start')
many = $quests.active_quest(4)
check('hidden optional objective is not shown', many.objective_text_list.size == 6 && many.objective_text_list[0][0] == 'Beat Rival' && many.objective_text_list[1][0] == 'Go to Verdale')
$game_variables[8] = 4
Battle::Scene.new(2).fight
check('a lost battle does not count', !$quests.objective_done?(4, 'beat') && $world.happened?('battle.lost', :rival))
$game_variables[8] = 6
$game_variables[35] = 4
Battle::Scene.new(0).fight
check('defeat trainer (also as second trainer); PSDK\'s variable read before it is cleared', $quests.objective_done?(4, 'beat') && $world.happened?('battle.won', :guard) && $game_variables[8].zero?)
Battle::Scene.new(0).fight
check('a wild battle has no trainer', $world.happened?('battle.won', nil, 3) && !$world.happened?('battle.won', :rival, 2))
$game_map.setup(9)
check('reach map', $quests.objective_done?(4, 'reach'))
$game_switches[201] = true
check('condition', $quests.objective_done?(4, 'cond'))
emit_signal('custom.bell')
one = $quests.objective_done?(4, 'bell')
emit_signal('custom.bell')
check('signal seen twice', !one && $quests.objective_done?(4, 'bell'))
apply(4, 'count', 'count', 2)
apply(4, 'count', 'count')
check('counter fed by events', $quests.objective_done?(4, 'count') && is?(4, 'at_stage', 'a'))
apply(4, 'reveal', 'bonus')
check('hidden objective revealed', many.objective_text_list.any? { |t, _| t == 'Bonus (optional)' })
apply(4, 'objective', 'or_a')
check('an objective of a later stage cannot be completed early', !$quests.objective_done?(4, 'or_a'))
apply(4, 'objective', 'manual')
check('next stage once the needed ones are done, the optional one is not needed', is?(4, 'at_stage', 'b') && !$quests.objective_done?(4, 'bonus'))
check('"or" objectives', many.objective_text_list.first(2) == [['Or a', false], ['or Or b', false]])
apply(4, 'objective', 'or_b')
check('one of them is enough', is?(4, 'finished'))
new_game
$world.record(:'battle.won', :rival)
apply(4, 'start')
check('a trainer beaten before the quest counts', $quests.objective_done?(4, 'beat'))

# ---- time and conditions that fail a quest -------------------------------------------------------------------------------
new_game
day_passes
check('PSDK\'s clock counts days', $world.day == 1)
apply(5, 'start')
frames(1)
banners
check('days left in the journal', journal.call($quests.active_quest(5)).start_with?('Side quest, 2 days left'))
day_passes
check('one day left: last day', is?(5, 'at_stage', 'a') && journal.call($quests.active_quest(5)).include?('last day'))
day_passes
frames(1)
check('a stage out of time goes where its author said', is?(5, 'at_stage', 'late') && banners == [['timed', :updated]])
3.times { day_passes }
frames(1)
check('the whole quest out of time fails, fail effects run once', is?(5, 'failed') && $quests.failed?(5) && state('v.log') == 1000 && banners == [['timed', :failed]])
$game_switches[8] = true
before = $world.day
day_passes
check('no days while the clock is off', $world.day == before)
$game_switches[8] = false
$game_variables[16] += 3
day_passes
check('days an event skips count too; month and year ends', $world.day == before + 4)
$game_variables[15] = 13
$game_variables[16] = 28
Yuki::TJN.send(:update_time)
at = $world.day
day_passes
check('new year is one day', $world.day == at + 1)
$game_switches[7] = true
Yuki::TJN.send(:update_time)
check('changing to the computer\'s clock counts nothing by itself', $world.day == at + 1)
$world.day_mark = [:real, $world.day_mark[1] - 3]
Yuki::TJN.send(:update_time)
check('with the computer\'s clock, days away from the game count', $world.day == at + 4)
new_game
apply(6, 'start')
$game_switches[201] = true
check('fail condition', is?(6, 'failed'))
apply(6, 'restart')
check('a failed quest starts again; its condition still holds so it fails again', is?(6, 'failed'))

# ---- repeatable, automatic start -------------------------------------------------------------------------------------------
new_game
$game_switches[202] = true
check('locked until its required quest is finished', is?(8, 'not_started') && !is?(8, 'available'))
apply(7, 'start')
apply(7, 'objective', 'x')
frames(2)
check('starts by itself once available', is?(8, 'active') && PFM.game_state.money == 500)
apply(7, 'start')
check('a repeatable quest starts again, fresh', is?(7, 'active') && !$quests.objective_done?(7, 'x') && $quests.verdia_finished_once?(7))
apply(7, 'objective', 'x')
check('rewards again', PFM.game_state.money == 1000 && is?(7, 'finished'))
apply(7, 'restart')
check('but not more often than its limit', is?(7, 'finished'))
new_game
apply(7, 'start')
apply(7, 'objective', 'x')
frames(2)
check('... and waits for its own condition', is?(8, 'not_started'))
$game_switches[202] = true
frames(1)
check('... which starts it when it becomes true', is?(8, 'active'))

# ---- PSDK's own objective types inside stages; quests changing inside PSDK's loops ------------------------------------------
new_game
apply(9, 'start')
$quests.beat_pokemon(:eevee)
check('PSDK objective moves the stage; the same objective later starts from zero', is?(9, 'at_stage', 'b') && $quests.active_quest(9).objective_text_list[0] == ['Beat 2 Eevee (0/2)', false])
$quests.beat_pokemon(:eevee)
$quests.beat_pokemon(:eevee)
check('PSDK counts it for its own stage', is?(9, 'finished') && $world.happened?('pokemon.defeated', :eevee, 3))
apply(14, 'start')
$quests.beat_pokemon(:eevee)
hidden = $quests.objective_done?(14, 'a')
apply(14, 'reveal', 'a')
$quests.beat_pokemon(:eevee)
check('a hidden PSDK objective counts only once revealed (PSDK rule)', !hidden && is?(14, 'finished'))
new_game
apply(13, 'start')
crash = begin; $quests.beat_pokemon(:eevee); frames(1); nil; rescue StandardError => e; e; end
check('a quest started while PSDK walks its quests does not crash', crash.nil? && is?(1, 'active') && is?(13, 'finished'))

# ---- stages that wait, loops, broken data ----------------------------------------------------------------------------------
new_game
apply(10, 'start')
check('a stage that asks for nothing waits, even with an "otherwise" rule', is?(10, 'at_stage', 'a'))
$game_switches[202] = true
check('... until a rule with a condition holds', is?(10, 'at_stage', 'b'))
quest_go(:waits, :a)
check('script helper goes back to a stage (its rule holds again)', is?(10, 'at_stage', 'b'))
quest_go(:waits, :nope)
check('an unknown stage is refused', is?(10, 'at_stage', 'b'))
World.trace = true
out = capture { apply(11, 'start') }
check('stages that lead to each other are stopped and reported', out.include?('keeps changing by itself') && is?(11, 'active'))
out = capture { apply(12, 'start'); Yuki::TJN.send(:update_time) }
check('broken conditions and effects are reported, the rest runs', out.include?('broken effect') && out.include?('broken condition') && state('v.log') == 1 && is?(12, 'active'))
new_game
World.trace = true
out = capture { apply(2, 'start'); $bag.add_item(:plank, 5); apply(2, 'objective', 'tell_lyra') }
World.trace = false
check('debug trace tells the story', ['[Quest bridge] starts at stage gather', '[Quest bridge] objective planks done', '[Quest bridge] stage gather -> deliver',
                                     '[Quest bridge] stage deliver -> ending kind: yes', '[Quest bridge] finishes with ending kind'].all? { |line| out.include?(line) })

# ---- banners wait; saves -----------------------------------------------------------------------------------------------------
new_game
apply(2, 'start')
banners
$scene = Object.new
$bag.add_item(:plank, 5)
check('progress outside the map (battle, menu) keeps its banner', is?(2, 'at_stage', 'deliver') && banners.empty?)
$scene = Scene_Map.new
$game_temp.message_window_showing = true
frames(1)
waiting = banners.empty?
$game_temp.message_window_showing = false
frames(1)
check('... for the map, and for the end of a message', waiting && banners == [['Fix the bridge', :updated]])
saved = Marshal.dump([$quests, $world, $bag.instance_variable_get(:@items).to_a])
listeners = World::Signals.listener_count
$quests, $world, = Marshal.load(saved)
World::Quests.on_game_ready
check('loading a save rebuilds the same listeners', World::Signals.listener_count == listeners && listeners.positive?)
World::Quests.on_game_ready
check('... without doubling them', World::Signals.listener_count == listeners)
frames(1)
lyra = $game_map.events[20_001]
lyra.start
frames(40)
check('the quest goes on after loading', quest_ending(:bridge) == :kind)

old_save = PFM::Quests.new
old_save.active_quests[2] = PFM::Quests::Quest.new(2)
old_save.active_quests[9] = PFM::Quests::Quest.new(9)
old_save.active_quests[9].data_set(:pokemon_beaten, :eevee, 1)
old_save.active_quests[1] = PFM::Quests::Quest.new(1)
old_save.active_quests[1].data_set(:obtained_items, :plank, 2)
new_game
$quests = old_save
old_world = PFM::World.allocate
$world = old_world.migrate!
World::Quests.on_game_ready
check('old save: a day counter is added', $world.day.zero? && $world.version == PFM::World::VERSION)
check('old save: quests without a stage begin at the first one, keeping what PSDK counted', is?(2, 'at_stage', 'gather') && $quests.objective_done?(9, 'one') &&
      $quests.objective_done?(1, 1) && !$quests.objective_done?(1, 0))
frames(1)
check('... and move on by themselves', is?(9, 'at_stage', 'b'))
$quests.active_quests[2].data_get(:verdia, nil)[:stage] = :deleted_stage
World::Quests.on_game_ready
check('a stage that no longer exists falls back to the first one', is?(2, 'at_stage', 'gather'))

# ---- PSDK's journal classes ---------------------------------------------------------------------------------------------------
new_game
apply(2, 'start')
$bag.add_item(:plank, 5)
list_type = Struct.new(:buttons)
composition = UI::Quest::Composition.allocate
composition.define_singleton_method(:current_list) { list_type.new([Struct.new(:quest).new($quests.active_quest(2) || $quests.finished_quest(2))]) }
objective_list = Object.new.tap { |o| o.define_singleton_method(:update_text) { |data| @data = data } }
{ description: DrawnText.new, current_objective: DrawnText.new, objective_list: objective_list }.each { |k, v| composition.instance_variable_set(:"@#{k}", v) }
%i[update_quest_description update_quest_current_objective update_quest_objective_list].each { |m| composition.send(m) }
check('journal scene: description, current objective, objectives with "(done)"', composition.instance_variable_get(:@description).text.include?('Go back.') &&
      composition.instance_variable_get(:@current_objective).text == 'Tell Lyra' && objective_list.instance_variable_get(:@data).map(&:first) == ['Tell Lyra ', 'Find planks (5/5) (done) '])
module UI
  ItemSprite = Class.new
  PokemonIconSprite = Class.new
  class SpriteStack; NO_INITIAL_IMAGE = nil; end
  class ::DrawnText; attr_accessor :data; end
end
rewards = UI::Quest::RewardScreen.new(Viewport.new, 0, 0)
rewards.quest = $quests.active_quest(2)
texts = ->(screen) { screen.instance_variable_get(:@rewards).map { |b| b.drawn.map(&:text).reject { |t| t == 'sprite' } } }
check('journal rewards before the end: PSDK\'s and the common shown ones', texts.call(rewards) == [['Money', 'x500'], ['Lyra: trust +5'], [], []])
apply(2, 'objective', 'tell_lyra')
rewards.quest = $quests.finished_quest(2)
check('... and the ending\'s once finished', texts.call(rewards) == [['Money', 'x500'], ['Lyra: trust +5'], ['Two potions'], []])
rewards.scroll_rewards(:right)
check('scrolling with one page does nothing', texts.call(rewards).first == ['Money', 'x500'])
$quests.start(1)
rewards.quest = $quests.active_quest(1)
check('old quests keep PSDK\'s reward screen', texts.call(rewards) == [['Money', 'x500'], [], [], []])
$game_system.define_singleton_method(:me_play) { |_| nil }
Configs.define_singleton_method(:sounds) { Struct.new(:quest_progression_me).new(nil) }
drawn = %i[new updated completed].map { |status| UI::QuestInformer.new(Viewport.new, 'Q', status, 0).drawn.map(&:text)[1] }
check('banner words', drawn == ['New', 'Quest updated:', 'Done'])
$options.language = 'fr'
check('... in the player\'s language', World::Quests.label(:optional, 'x') == 'x (facultatif)')
$options.language = 'en'

# ---- what Studio's quest editor saved, played -----------------------------------------------------------------------------------
if ARGV[3] && Dir.exist?(File.join(ARGV[3], 'Data/Studio/quests'))
  Dir.chdir(ARGV[3])
  Studio2PSDK.instance_variable_set(:@data, { creatures__id: [], items__id: [], moves__id: [], natures__id: [] })
  capture { Studio2PSDK.convert }
  $game_data = Marshal.load(File.binread('Data/Studio/psdk.dat'))
  Dir['Data/Text/Dialogs/*.csv'].each do |file|
    require 'csv'
    rows = CSV.read(file)
    $file_texts[File.basename(file, '.csv').to_i] = rows.drop(1).each_with_index.to_h { |row, i| [i, row[0].to_s] }
  end
  new_game
  id = data_quest(:bridge_repair).id
  set_state('v.open', true) # the condition of its "kind" ending
  apply(id, 'start')
  check('Studio -> game: the quest made in the editor starts at its first stage', id.positive? && quest_stage(:bridge_repair) == :gather)
  check('Studio -> game: its texts', $quests.active_quest(id).objective_text_list == [['Find planks (0/5)', false]])
  $bag.add_item(:plank, 5)
  check('Studio -> game: next stage', quest_stage(:bridge_repair) == :deliver)
  apply(id, 'objective', 'talk_to_lyra')
  check('Studio -> game: ending and rewards', quest_ending(:bridge_repair) == :kind && is?(id, 'rewarded'))
else
  puts 'SKIP Studio -> game quest play-through (run custom/tests/render/run.sh first)'
end

# ---- lines, background types and quest-owned lines as Studio saved them (Habitat H1) -------------------------------------------
Kernel.load(File.join(TESTS_DIR, 'lines_studio.rb'))

# ---- scale ---------------------------------------------------------------------------------------------------------------------
if ARGV[2] == 'bench'
  Dir.chdir(ARGV[1])
  FileUtils.rm_rf('big')
  FileUtils.mkdir_p('big/Data/Studio/quests')
  FileUtils.cp_r('Data/Studio/worldStates', 'big/Data/Studio/')
  Dir.chdir('big')
  1000.times do |i|
    objectives = 6.times.flat_map { |s| 5.times.map { |o| story("o#{s}_#{o}", "s#{s}", o.zero? ? { kind: 'signal', signal: "custom.go_#{i}", count: 1 } : { kind: 'have_item', item: 'plank', count: 9_999 }, optional: !o.zero?) } }
    stages = 6.times.map { |s| stage("s#{s}", [{ when: { kind: 'state', uid: 1, op: 'ge', value: 0 }, **(s == 5 ? { end: 'finished' } : { to: "s#{s + 1}" }) }], effects: [add(2)]) }
    quest(i + 1, "q#{i}", objectives, { start: 'by_event', stages: stages })
  end
  Studio2PSDK.instance_variable_set(:@data, { creatures__id: [], items__id: [], moves__id: [], natures__id: [] })
  time = Benchmark.realtime { capture { Studio2PSDK.convert } }
  puts format('INFO Studio2PSDK compile of 1,000 quests x 6 stages x 5 objectives: %.0f ms (target < 2 s)', time * 1000)
  $fails += 1 if time > 2
  $game_data = Marshal.load(File.binread('Data/Studio/psdk.dat'))
  new_game
  World::Quests.reset!
  by_id = $game_data[:quests__id].to_h { |q| [q.id, q] }
  Object.send(:define_method, :data_quest) { |id| id.is_a?(Integer) ? by_id[id] : ($game_data[:quests][id] || by_id[-1]) }
  time = 3.times.map { World::Quests.reset!; Benchmark.realtime { (1..1000).each { |id| World::Quests.plan(id) } } }.min
  puts format('INFO building every quest plan: %.1f ms (each is built when it is first needed)', time * 1000)
  (1..50).each { |id| $quests.start(id) }
  frames(1)
  time = 3.times.map { World::Quests.instance_variable_set(:@plans, {}); Benchmark.realtime { World::Quests.on_game_ready } }.min
  puts format('INFO loading a save with 50 active quests out of 1,000: %.1f ms (target < 50 ms)', time * 1000)
  $fails += 1 if time > 0.05
  n = 5000
  time = Benchmark.realtime { n.times { World::Signals.emit(:'custom.nobody_cares') } } / n
  puts format('INFO a signal no quest waits for, 50 active quests: %.4f ms (target < 0.05 ms)', time * 1000)
  $fails += 1 if time > 0.00005
  time = 5.times.map { |i| Benchmark.realtime { World::Signals.emit(:"custom.go_#{i}") } }.min
  puts format('INFO a signal that completes an objective and changes the stage: %.3f ms', time * 1000)
  time = Benchmark.realtime { 100_000.times { World::Quests.update } } / 100_000
  puts format('INFO per frame with nothing to do: %.5f ms', time * 1000)
end
puts "#{$fails} failure(s)"
exit($fails.zero? ? 0 : 1)
