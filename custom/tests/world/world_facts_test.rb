# Facts and the journal's two pages (Habitat H4.3) against the PSDK fork's real files: Studio2PSDK, PFM::Quests, the world files and
# PSDK's own journal scene (GamePlay::QuestUI). Hearing, confirming, telling, who knows, switches, saves, checkpoints' facts, situations,
# quests and people on the map that depend on them, messages, both pages with keys and mouse. Windows and texts are small fakes that
# keep their place and size: the last part checks that everything fits the screen of 320 x 240.
# The very last part plays what Studio saved (custom/tests/map/run.mjs writes it).
# Usage: ruby world_facts_test.rb <PSDK scripts folder> <empty work folder> [bench] [Studio export folder]
require 'benchmark'
require 'fileutils'
HARNESS_DIR = ARGV[0]
class Scene_Map
  Informer = Struct.new(:list) { def inform_quest(name, status) = list << [name, status] }
  def spriteset = $banners
  def update_map_logic = $game_system.map_interpreter.update
  private :update_map_logic
end
$banners = Scene_Map::Informer.new([])
require_relative 'event_harness'

# ---- the interface, small -----------------------------------------------------------------------------------------------------------
$keys = []
$drawn = []
module Input
  def self.trigger?(key) = $keys.first == key
  def self.repeat?(key) = $keys.first == key
  def self.press?(key) = $keys.first == key
end
module Mouse; class << self; attr_accessor :wheel; def moved = false; end; self.wheel = 0; end
module Graphics; def self.sort_z = nil; end
class Shape
  attr_accessor :x, :y, :z, :color, :visible, :width, :height
  def initialize(_viewport, _type, width, height) = (@width = width; @height = height; @visible = true; $drawn << self)
  def set_position(x, y) = (@x = x; @y = y)
  def dispose = $drawn.delete(self)
end
SmallRect = Struct.new(:x, :y, :width, :height) { def set(*all) = all.each_with_index { |v, i| self[i] = v } }
# As LiteRGSS::Text, with PSDK's own line breaking
class SmallText
  attr_accessor :text, :visible
  attr_reader :x, :y, :width, :align
  def initialize(x, y, width, text, align) = (@x = x; @y = y; @width = width; @text = text; @align = align; @visible = true)
  def text_width(text) = text.size * 6
end
wrap = PsdkLoader.read(HARNESS_DIR, '0_Dependencies.rb')
from = wrap.index { |l| l.start_with?('    def multiline_text=') }
SmallText.class_eval(wrap[from..(from...wrap.size).find { |i| wrap[i] == "    end\n" }].join)
module UI
  class SpriteStack
    attr_reader :texts
    def initialize(_viewport, x = 0, y = 0) = (@x = x; @y = y; @texts = []; $drawn << self)
    def add_sprite(*) = nil
    def add_text(x, y, width, _height, text, align = 0, color: nil) = SmallText.new(@x + x, @y + y, width, text, align).tap { |t| @texts << t }
  end
  class Window
    DEFAULT_SKIN = 'message'
    attr_accessor :z
    attr_reader :x, :y, :width, :height, :texts, :cursor_rect
    # Studio's default for this skin
    def self.window_builder(_skin) = [16, 16, 8, 8, 16, 8]
    def self.from_metrics(_viewport, x, y, width, height, **) = new(x, y, width, height)
    def initialize(x, y, width, height) = (@x = x; @y = y; @width = width + 32; @height = height + 16; @texts = []; @cursor_rect = SmallRect.new(0, 0, 0, 0); $drawn << self)
    def add_text(x, y, width, _height, text, align = 0) = SmallText.new(@x + 16 + x, @y + 8 + y, width, text, align).tap { |t| @texts << t }
    def load_cursor = nil
    def dispose = $drawn.delete(self)
  end
  Button = Struct.new(:text)
  class GenericBase
    attr_reader :ctrl
    def initialize(_viewport, texts) = @ctrl = texts.map { |text| Button.new(text) }
    def update_background_animation = nil
  end
end
class Viewport; def self.create(*) = new; end
base = PsdkLoader.read(HARNESS_DIR, '4_Systems_000_General_2_GamePlay__Base.rb')
method = ->(name) { at = base.index { |l| l.start_with?("    def #{name}") }; base[at..(at...base.size).find { |i| base[i] == "    end\n" }].join }
module GamePlay
  class << self; attr_accessor :quest_ui_class; end
  class BaseCleanUpdate
    AIU_KEY2METHOD = {}.freeze
    attr_reader :running, :called
    def initialize = (@running = true)
    def create_viewport = @viewport = Viewport.new
    def create_graphics = create_viewport
    def play_cursor_se = nil
    def play_decision_se = nil
    def play_cancel_se = nil
    def call_scene(name) = $scenes << name.new.tap { |scene| scene.send(:create_graphics) }
    def update_mouse_ctrl_buttons(_, actions) = $clicked && send(actions[$clicked])
    class FrameBalanced < self; end
    # one frame with one key
    def key(key) = ($keys = [key]; update_inputs; $keys = []; self)
  end
end
GamePlay::BaseCleanUpdate.class_eval(method.('index_changed(') + method.('automatic_input_update('))
quests = PsdkLoader.read(HARNESS_DIR, '4_Systems_800_Quest.rb')
from = quests.index("  class QuestUI < BaseCleanUpdate::FrameBalanced\n")
eval("module GamePlay\n#{quests[from..(from...quests.size).find { |i| quests[i] == "  end\n" }].join}end\n", TOPLEVEL_BINDING)
%w[808_World_Quests 813_World_Meters 814_World_Facts].each { |name| Kernel.load(File.join(HARNESS_DIR, "4_Systems_#{name}.rb")) }
module UI
  module Quest
    class Composition
      attr_reader :mode
      def initialize(*) = nil
      def update = nil
      def done? = true
      def current_list = @list ||= Struct.new(:number_of_buttons).new(1)
      def change_mode_quest(mode) = @mode = mode
      def change_deployed_mode(_) = nil
      def update_category(_) = nil
      def index = 0
    end
  end
end

# ---- data, as Studio saves it ---------------------------------------------------------------------------------------------------------
Dir.chdir(ARGV[1])
%w[quests worldStates characters characterTypes conversations events eventPlacements].each { |f| FileUtils.mkdir_p("Data/Studio/#{f}") }
def write(path, hash) = File.write("Data/Studio/#{path}.json", JSON.generate(hash))
def ask(uid, question = 'known', who = nil) = { kind: 'fact', uid: uid, ask: question, who: who }.compact
def act(uid, action, who = nil) = { kind: 'fact', uid: uid, do: action, who: who }.compact
def flag(uid, key, switch) = { uid: uid, key: key, type: 'flag', scope: 'global', switchId: switch, default: false }
def fact(uid, key, switch, effects = [], label: '', **fact) = { uid: uid, key: key, label: label, type: 'fact', scope: 'global', switchId: switch, default: false, then: effects, fact: fact }
def add(uid, amount, **extra) = { kind: 'add_state', uid: uid, amount: amount }.merge(extra)
def is(uid, value = true) = { kind: 'state', uid: uid, op: 'is', value: value }
def meter(uid, key, show, bands = [], **extra) = { uid: uid, key: key, label: key.capitalize, type: 'number', scope: 'global', default: 0, meter: { bands: bands, show: show } }.merge(extra)
bands = [{ key: 'b1', from: 0, name: 20, then: [] }, { key: 'b2', from: 50, name: 21, then: [] }]
entries = [
  fact(1, 'camp', 201, [add(9, 1), add(8, 5), act(2, 'hear')], label: 'The rebel camp', title: 10, heard: 11, confirmed: 12, refuted: nil, knownBy: ['doran', '@guard']),
  fact(2, 'lamp', 202, [act(1, 'hear'), add(9, 100)], label: 'The lamp', heard: 13, show: { see: 'always', message: false }),
  fact(3, 'secret', 203, label: 'Only the game knows', show: { see: 'never', message: true }),
  fact(4, 'later', 204, label: 'Seen at night', heard: 13, show: { see: 'when', when: is(30), message: true }),
  fact(5, 'bare', 205),
  { uid: 6, key: 'was_flag', type: 'fact', scope: 'global', switchId: 206, default: false },
  { uid: 7, key: 'dark', type: 'situation', scope: 'global', default: false, when: ask(1, 'told', 'doran'), then: [add(9, 1000)], repeat: 'once' },
  meter(8, 'trust', { see: 'always', as: 'word' }, bands, scope: 'character', default: 60, min: 0, max: 100),
  { uid: 9, key: 'log', type: 'number', scope: 'global', variableId: 109, default: 0 },
  flag(30, 'night', 230),
  meter(40, 'debt', { see: 'always', as: 'number' }, variableId: 140),
  meter(41, 'supply', { see: 'always', as: 'bar' }, variableId: 141, min: 0, max: 200),
  meter(42, 'heat', { see: 'never' }, variableId: 142),
  meter(43, 'fame', { see: 'when', when: is(30), as: 'bar' }, variableId: 143),
  meter(44, 'fond', { see: 'always', as: 'number', who: %w[lyra] }, scope: 'character', default: 5)
]
write('worldStates/v', klass: 'StateGroup', id: 1, dbSymbol: 'v', entries: entries)
write('worldStateIds', nextUid: 99, nextSwitch: 300, nextVariable: 200, journal: { facts: nil, standing: 30 })
line = ->(key, condition, effects = [], **extra) { { key: key, kind: 'talk', text: key, emotion: '', when: condition, then: effects, repeat: 'always', role: 'must', weight: 1 }.merge(extra) }
write('characters/doran', klass: 'Character', id: 1, dbSymbol: 'doran', csvFileId: 700_001,
                          lines: [line.(1, { not: ask(1) }, [act(1, 'hear')]), line.(2, { all: [ask(1, 'from', 'this'), { not: ask(1, 'told') }] }, [act(1, 'tell')]), line.(3, { all: [ask(1, 'told'), ask(1, 'knows', 'lyra')] })])
write('characters/lyra', klass: 'Character', id: 2, dbSymbol: 'lyra', csvFileId: 700_002, lines: [])
write('characterTypes/guard', klass: 'CharacterType', id: 1, dbSymbol: 'guard', csvFileId: 710_001, sprites: ['guard'], lines: [])
write('events/doran_npc', klass: 'Event', id: 1, dbSymbol: 'doran_npc', csvFileId: 500_001, character: 'doran',
                          states: [{ id: 'told', name: 'told', condition: ask(1, 'told', 'doran') }, { id: 'plain', name: 'plain', condition: { all: [] } }], commands: {})
write('eventPlacements/m5', klass: 'EventPlacements', id: 1, dbSymbol: 'm5', mapId: 5, placements: [{ uid: 1, event: 'doran_npc', x: 2, y: 2, direction: 2 }])
write('quests/find_out', klass: 'Quest', id: 1, dbSymbol: 'find_out', isPrimary: false, resolution: 'default', earnings: [],
                         objectives: [{ objectiveMethodName: 'objective_verdia', objectiveMethodArgs: ['x'], textFormatMethodName: 'text_verdia', hiddenByDefault: false, verdia: { key: 'x', stage: 'a', text: nil, optional: false, group: nil, track: { kind: 'condition', condition: ask(2, 'confirmed') }, effects: [] } }],
                         verdia: { stages: [{ key: 'a', name: nil, journal: nil, effects: [], failWhen: nil, timeLimit: nil, failTo: nil, next: [{ when: nil, end: 'done' }] }] })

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
  def each_data_zone = [].each
end
$file_texts[9000] = { 115 => 'Quit' }
$file_texts[9006] = {}
$file_texts[700_001] = { 0 => 'Doran', 1 => 'There is a camp.', 2 => 'You know.', 3 => 'So she knows too.' }
$file_texts[700_002] = { 0 => 'Lyra' }
$file_texts[710_001] = { 0 => 'Guard' }
long = 'They meet at the old mill, after dark, when the river is low and nobody walks the road. ' * 3
$file_texts[760_000] = { 10 => 'Where {player} should not go', 11 => long, 12 => 'It is true.', 13 => 'Still warm.', 20 => 'Cold', 21 => 'Close', 30 => 'Who thinks what' }
module PFM; class << self; attr_accessor :game_state; end; end
class SmallState
  attr_accessor :money, :bag, :actors
  def quests = $quests
  def initialize = (@money = 0)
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
  gs = PFM::GameState.allocate
  if world
    gs.world = world
  else
    $game_variables = $game_switches = nil
    PFM::GameState::ON_PLAYER_INITIALIZE.each_value { |b| gs.instance_exec(&b) }
  end
  PFM.game_state = SmallState.new
  $bag = PFM.game_state.bag = PFM::Bag.new(PFM.game_state)
  $game_system = FakeSystem.new
  $scene = Scene_Map.new
  $game_map = nil
  $boxes.clear
  $scenes = []
  world ? gs.instance_exec(&PFM::GameState::ON_EXPAND_GLOBAL_VARIABLES[:world]) : PFM::GameState::ON_EXPAND_GLOBAL_VARIABLES.each_value { |b| gs.instance_exec(&b) }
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
def plain(json) = JSON.parse(JSON.generate(json))
def true?(json, context = nil) = World::Conditions.compile(plain(json)).call(context)
def run(effect, who = nil) = World::Effects.compile([plain(effect)]).call(who && World::Facts.context(who))
def happened(key) = $world.happened[key] || 0
def entry(uid) = World::Registry.instance[uid]
def talk
  $said.clear
  $game_map.events[20_001].start
  20.times { frames(1) }
  $said.map { |text| text[/\A(?::\[.*?\]:)?(.*)\z/m, 1] }
end

# ---- hearing, confirming, telling ---------------------------------------------------------------------------------------------------
start_game
check('a fact owns its switch, and starts unknown', entry(1).switch_id == 201 && !true?(ask(1)) && World::Facts.status(entry(1)).nil?)
check('who knows it from the start', true?(ask(1, 'knows', 'doran')) && true?(ask(1, 'knows', '@guard')) && !true?(ask(1, 'knows', 'lyra')))
$world.day = 2
run(act(1, 'hear'), :lyra)
check('heard: from whom, and whoever says it knows it', true?(ask(1)) && true?(ask(1, 'heard')) && !true?(ask(1, 'confirmed')) && true?(ask(1, 'from', 'lyra')) && !true?(ask(1, 'from', 'doran')) && true?(ask(1, 'knows', 'lyra')))
check('its switch is on: encounters and old events can depend on it', $game_switches[201] == true && state('v.camp') == true)
check('its Then ran once; "this character" in it is who told; two facts that teach each other stop', state('v.log') == 101 && state('v.trust', :lyra) == 65 && true?(ask(2, 'from', 'lyra')))
check('recorded like everything that happens', happened('fact.learned:1:lyra') == 1 && happened('fact.learned:2:lyra') == 1 && happened('fact.changed').zero?)
run(act(1, 'hear'), :doran)
check('hearing it again changes nothing', state('v.log') == 101 && true?(ask(1, 'from', 'lyra')) && happened('fact.learned:1') == 1)
run(act(1, 'confirm'), :doran)
check('confirmed: still known, from the first who told', true?(ask(1)) && true?(ask(1, 'confirmed')) && !true?(ask(1, 'heard')) && true?(ask(1, 'from', 'lyra')) && state('v.log') == 101)
run(act(1, 'refute'))
check('... and it can turn out false after all', true?(ask(1, 'false')) && true?(ask(1)))
run(act(3, 'confirm'))
check('seen with one\'s own eyes: learned and confirmed at once, from nobody', true?(ask(3, 'confirmed')) && happened('fact.learned:3') == 1 && happened('fact.confirmed:3') == 1 && $world.facts[3][:from].nil?)
run(act(4, 'learn', 'lyra'))
check('someone else learns it; the player does not', true?(ask(4, 'knows', 'lyra')) && !true?(ask(4)))
run(act(1, 'tell', '@guard'))
check('the player tells a kind of person', true?(ask(1, 'told', '@guard')) && !true?(ask(1, 'told', 'doran')) && happened('fact.told:1:@guard') == 1)
out = capture { World.trace = true; run(act(1, 'tell')); World.trace = false }
check('telling nobody is reported', out.include?('to nobody'))
check('"this" is the one who is asked, a type too', true?(ask(1, 'knows'), World::Facts.context(:lyra)) && true?(ask(1, 'told', 'this'), World::Facts.context(:'@guard')) && !true?(ask(1, 'told'), nil))
out = capture { World.trace = true; @gone = true?(ask(77)); run(act(77, 'hear')); World.trace = false }
check('a fact that is gone is false, and changing it does nothing', @gone == false && out.scan('unknown fact').size == 2)
check('a broken question or change is refused', [-> { true?(ask(1, 'what')) }, -> { run(act(1, 'eat')) }].all? { |b| b.call && false rescue true })

# ---- switches ------------------------------------------------------------------------------------------------------------------------
start_game
$game_switches[202] = true
check('an old event turns the switch on: heard, from nobody, and its Then runs', true?(ask(2, 'heard')) && state('v.log') == 101 && happened('fact.learned:2') == 1)
$game_switches[202] = false
check('... and off: no longer known', !true?(ask(2)) && state('v.lamp') == false && $world.facts[2][:order].nil?)
set_state('v.lamp', true)
check('a script can do the same', true?(ask(2, 'heard')))
check('... with yes or no, not by adding', (World::State.add('v.lamp', 1) rescue true) == true && (set_state('v.lamp', 'x') rescue true) == true)
Array.instance_method(:[]=).bind_call($game_switches, 206, true)
check('a yes / no made into a fact later: who had it on knows it', true?(ask(6, 'heard')) && World::Journal.facts.size == 3)

# ---- what depends on it --------------------------------------------------------------------------------------------------------------
start_game
$quests.start(1)
frames
check('people: Doran tells it, once', talk == ['There is a camp.'] && true?(ask(1, 'from', 'doran')))
check('... then the player can tell him that they know', talk == ['You know.'] && true?(ask(1, 'told', 'doran')))
frames
check('a state of an event follows it', $game_map.events[20_001].world_state&.name == 'told')
check('a situation with a fact runs its Then', state('v.log') == 1101 && state('v.dark') == true)
check('... and he waits until someone else knows', talk == [] && (run(act(1, 'learn', 'lyra')); talk == ['So she knows too.']))
check('a goal waits for the confirmation', !$quests.finished?(1))
run(act(2, 'confirm'))
frames
check('... and is done by it', $quests.finished?(1))

# ---- messages --------------------------------------------------------------------------------------------------------------------------
start_game
run(act(1, 'hear'), :lyra)
frames(1)
check('"New in your journal", with its title and the player\'s name; the second fact is quiet', $boxes == ['New in your journal: Where Red should not go'])
run(act(1, 'confirm'))
frames(1)
check('confirmed later: told too', $boxes.last == 'In your journal: Where Red should not go, confirmed' && $boxes.size == 2)
run(act(3, 'hear'))
run(act(4, 'hear'))
frames(1)
check('what the player may not see is not mentioned', $boxes.size == 2)
run(act(5, 'hear'))
run(act(5, 'refute'))
frames(1)
check('heard and refuted before it shows is one message; without a title its key', $boxes.last == 'New in your journal: Bare' && $boxes.size == 3)
$options.language = 'fr'
run(act(5, 'confirm'))
frames(1)
check('in French', $boxes.last == 'Dans votre journal : Bare, confirmé')
$options.language = 'en'

# ---- what the pages show -------------------------------------------------------------------------------------------------------------
start_game
check('meters that are always shown are there from the start', World::Journal.pages == [:standing])
check('... in the order of Memory, each in its form; hidden ones and "for each" without a change stay away',
      World::Journal.standing.map { |r| [r.title, r.right, r.rate] } == [['Debt', '0', nil], ['Supply', '', 0.0], ['Fond (Lyra)', '5', nil]])
$world.day = 4
run(act(2, 'hear'), :lyra)
run(act(4, 'hear'))
rows = World::Journal.facts
check('the latest news first, with who and when; one that waits for its When is hidden', rows.map(&:title) == ['The lamp', 'Where Red should not go'].sort_by { |t| rows.index { |r| r.title == t } } && rows.map(&:source).uniq == ['Lyra, day 5'] && rows.none? { |r| r.title == 'Seen at night' })
set_state('v.night', true)
check('... and there while it holds', World::Journal.facts.first.title == 'Seen at night' && World::Journal.facts.first.source == 'day 5')
run(act(1, 'confirm'))
top = World::Journal.facts.first
check('news about an old fact brings it to the top, with its own words', top.title == 'Where Red should not go' && top.right == 'confirmed' && top.text == 'It is true.' && top.source == 'Lyra, day 5')
run(act(1, 'refute'))
check('no words for that: those it was first told with', World::Journal.facts.first.text == long.strip && World::Journal.facts.first.right == 'not true')
set_state('v.supply', 50)
set_state('v.trust', 40, :doran)
set_state('v.trust', 60, :doran)
check('a bar, a word; one whose value came back to its start stays; a bar without an end is a number',
      World::Journal.standing.map { |r| [r.title, r.right, r.rate] } == [['Debt', '0', nil], ['Supply', '', 0.25], ['Fame', '0', nil], ['Trust (Doran)', 'Close', nil], ['Trust (Lyra)', 'Close', nil], ['Fond (Lyra)', '5', nil]])
check('titles: the engine\'s, or the project\'s', World::Journal.title(:facts) == 'What I know' && World::Journal.title(:standing) == 'Who thinks what' && World::Journal.button(:standing) == 'More')

# ---- saves and checkpoints ----------------------------------------------------------------------------------------------------------
saved = Marshal.load(Marshal.dump($world))
start_game(saved)
check('a save keeps all of it', true?(ask(1, 'false')) && true?(ask(1, 'from', 'lyra')) && World::Journal.facts.size == 3)
old = Marshal.load(Marshal.dump($world))
old.remove_instance_variable(:@facts)
old.instance_variable_set(:@version, 4)
start_game(old)
check('a save from before H4.3 loads', $world.facts == {} && $world.version == PFM::World::VERSION)
start_game
World::Signals.quietly do
  World::Facts.put(entry(1), :confirmed)
  World::Facts.put_about(entry(1), 'from', :lyra, true)
  World::Facts.put_about(entry(1), 'knows', :doran, false)
  World::Facts.put_about(entry(2), 'told', :doran, true)
end
frames(1)
check('a checkpoint sets it: no Then, no memory, no message', true?(ask(1, 'confirmed')) && $game_switches[201] == true && state('v.log').zero? && $boxes.empty? && happened('fact.learned').zero?)
check('... who told, who does not know after all, whom the player told', true?(ask(1, 'from', 'lyra')) && !true?(ask(1, 'knows', 'doran')) && true?(ask(2, 'told', 'doran')) && true?(ask(2, 'knows', 'doran')) && !true?(ask(2)))
World::Signals.quietly { World::Facts.put(entry(1), :unknown) }
check('... and takes it away again', !true?(ask(1)) && $game_switches[201] == false)

# ---- the journal ----------------------------------------------------------------------------------------------------------------------
journal = -> { GamePlay::QuestUI.new($quests).tap { |scene| scene.send(:create_graphics) } }
buttons = ->(scene) { scene.instance_variable_get(:@base_ui).ctrl.map(&:text) }
write('worldStates/v', klass: 'StateGroup', id: 1, dbSymbol: 'v', entries: entries.reject { |e| e[:meter] })
compile
start_game
scene = journal.()
check('nothing to show: the journal is PSDK\'s own, Y does nothing', buttons.(scene)[2].nil? && scene.key(:Y) && $scenes.empty?)
write('worldStates/v', klass: 'StateGroup', id: 1, dbSymbol: 'v', entries: entries)
compile
start_game
9.times { |i| run(act([1, 5, 6][i % 3], 'hear'), :lyra) }
scene = journal.()
check('its Y button names the first page', buttons.(scene)[2] == 'What I know')
scene.key(:A)
check('... not while a quest is open', buttons.(scene)[2].nil? && scene.key(:Y) && $scenes.empty?)
scene.key(:B)
$drawn.clear
scene.key(:Y)
page = $scenes.last
all = -> { $drawn.flat_map { |d| d.respond_to?(:texts) ? d.texts : [] }.map(&:text) }
check('Y opens what the player knows: title, rows, words and source of the first', page.is_a?(GamePlay::JournalPages) && all.().first == 'What I know' && all.().include?('Was flag') && all.().include?('Lyra, day 1') && buttons.(page) == [nil, nil, 'More', 'Quit'])
3.times { page.key(:DOWN) }
check('down to the long one', all.().any? { |t| t.start_with?('They meet at the old mill') } && all.().include?('1/2'))
first = all.().find { |t| t.start_with?('They meet') }
page.key(:RIGHT)
check('... its second part, and back', all.().include?('2/2') && !all.().include?(first) && page.key(:RIGHT) && page.key(:LEFT) && all.().include?(first))
page.key(:DOWN)
Mouse.wheel = -1
page.update_mouse(false)
check('down from the last to the first, and the wheel', page.instance_variable_get(:@index) == 1)

# everything on the screen, nothing over anything else
fits = lambda do |label|
  windows = $drawn.grep(UI::Window)
  inside = windows.all? { |w| w.x >= 0 && w.y >= 30 && w.x + w.width <= 320 && w.y + w.height <= 214 }
  apart = windows.combination(2).none? { |a, b| a.y < b.y + b.height && b.y < a.y + a.height }
  lines = windows.all? { |w| w.texts.all? { |t| t.y + 16 * [t.text.lines.size, 1].max <= w.y + w.height - 8 && t.x + t.width <= w.x + w.width - 16 && t.text.lines.all? { |l| l.strip.size * 6 <= t.width } } }
  bars = $drawn.grep(Shape).all? { |s| windows.any? { |w| s.x >= w.x + 16 && s.x + s.width <= w.x + w.width - 16 && s.y >= w.y + 8 && s.y + s.height <= w.y + w.height - 8 } }
  check("#{label} fits the screen, nothing covers anything else", inside && apart && lines && bars)
end
fits.('what I know')
page.key(:Y)
check('Y again: standing; its own rows, and the words are gone', all.().first == 'Who thinks what' && all.().include?('Supply') && $drawn.grep(UI::Window).size == 1 && buttons.(page)[2] == 'Quests')
bars = $drawn.grep(Shape).select(&:visible)
check('bars only where a bar is asked for', bars.size == 2 && bars.map(&:width).max == 100)
fits.('standing')
page.key(:Y)
check('... and Y goes back to the quests', page.running == false)
scene.key(:Y)
$scenes.last.key(:B)
check('B too', $scenes.last.running == false)
scene.key(:Y)
$clicked = 3
$scenes.last.update_mouse(false)
$clicked = nil
check('... and a click on it', $scenes.last.running == false)

many = (1..60).map { |i| fact(1000 + i, "f#{i}", 2000 + i, label: "Fact #{i}", heard: 13) }
write('worldStates/many', klass: 'StateGroup', id: 2, dbSymbol: 'many', entries: many)
compile
start_game
(1..60).each { |i| run(act(1000 + i, 'hear')) }
$drawn.clear
page = GamePlay::JournalPages.new.tap { |s| s.send(:create_graphics) }
20.times { page.key(:DOWN) }
window = $drawn.grep(UI::Window).max_by { |w| w.texts.size }
check('60 facts: the list scrolls with the cursor, and says where it is', window.texts.any? { |t| t.text == 'Fact 40' } && window.cursor_rect.y.between?(0, window.height - 32) && all.().include?('21/60'))
page.key(:UP) while page.instance_variable_get(:@index).positive?
page.key(:UP)
check('... from the first to the last', window.texts.any? { |t| t.text == 'Fact 1' } && all.().include?('60/60'))
fits.('a long list')

# ---- speed ------------------------------------------------------------------------------------------------------------------------------
if ARGV[2] == 'bench'
  lots = (1..2000).map { |i| fact(5000 + i, "g#{i}", 5000 + i, heard: 13) }
  write('worldStates/many', klass: 'StateGroup', id: 2, dbSymbol: 'many', entries: lots)
  compile
  start_game
  lots.each { |f| World::Signals.quietly { World::Facts.put(entry(f[:uid]), :heard) } }
  time = Benchmark.realtime { World::Journal.pages } * 1000
  puts format('%s 2,000 known facts: the journal opens in %.1f ms (< 50)', time < 50 ? 'PASS' : 'FAIL', time)
  $fails += 1 unless time < 50
  asked = World::Conditions.compile(plain(ask(5001, 'knows', 'lyra')))
  per = Benchmark.realtime { 100_000.times { asked.call } } * 10
  puts format('%s one question: %.2f us (< 2)', per < 2 ? 'PASS' : 'FAIL', per)
  $fails += 1 unless per < 2
  puts "INFO a save with 2,000 known facts: #{Marshal.dump($world.facts).size / 2000} bytes for each"
end
File.delete('Data/Studio/worldStates/many.json')

# ---- what Studio saved after the mouse made it (custom/tests/map/run.mjs) ------------------------------------------------------------
studio = "#{ARGV[3] || '/tmp/verdia-studio-export'}-facts"
if Dir.exist?(studio)
  FileUtils.rm_rf('studio')
  FileUtils.mkdir_p('studio')
  Dir.chdir('studio')
  FileUtils.cp_r("#{studio}/Data", '.')
  compile
  JSON.parse(File.read("#{studio}/texts.json")).each { |file, rows| $file_texts[file.to_i] = rows.drop(1).each_with_index.to_h { |row, i| [i, row[0]] } }
  $keep = JSON.parse(File.read("#{studio}/plan.json"))
  start_game
  camp = World::Registry.instance['oars_rest.the_rebel_camp']
  check('Studio -> game: the fact with its words, who knows it and its Then', camp.fact? && World::Meters.text(camp.fact.texts[:heard]) == 'They meet at the old mill.' && camp.fact.known_by == [:lyra] && camp.effects.size == 1)
  teller = data_character($keep['teller'].to_sym)
  context = World::Facts.context(teller.db_symbol)
  told = teller.lines.find { |l| l.key == $keep['tells'] }
  World::Effects.compile(told.effects).call(context)
  frames(1)
  check('Studio -> game: the line teaches it, the player is told', World::Facts.about?(camp, 'from', teller.db_symbol) && $boxes.sort == ['New in your journal: The rebel camp', 'What you owe: Owing'] && World::Journal.facts.first.text == 'They meet at the old mill.')
  # talking to him on the map, until his scene with the choice comes up
  [World::Places, World::Lines].each(&:reset!) # another project's people
  $game_map.setup(12)
  frames(2)
  npc = $game_map.events.values.find { |event| event.is_a?(World::PlacedEvent) && World::Lines.speaker_of(event) == teller }
  menus = -> { $said.filter_map { |said| said[/\[(Yes\|.*)\]\z/, 1] } }
  chat = lambda do |answer|
    $said.clear
    60.times do
      $answers.replace([answer])
      npc.start
      12.times { frames(1) }
      break unless menus.().empty?
    end
    menus.().first
  end
  before = chat.(2)
  check('Studio -> game: "Option: tell a fact" is offered, and telling it tells him', before == 'Yes|No|The rebel camp' && World::Facts.about?(camp, 'told', teller.db_symbol) && happened("fact.told:#{camp.uid}:#{teller.db_symbol}") == 1)
  gone = chat.(0)
  10.times { chat.(0) }
  check('Studio -> game: ... then it is gone, and he has a line about it', gone == 'Yes|No' && $world.heard[teller.db_symbol].key?($keep['after']))
  check('Studio -> game: the pages have the project\'s titles', World::Journal.title(:facts) == 'Notes')
else
  puts 'SKIP Studio -> game facts (run custom/tests/map/run.mjs first)'
end
puts "#{$fails} failure(s)"
exit($fails.zero? ? 0 : 1)
