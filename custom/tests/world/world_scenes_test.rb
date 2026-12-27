# Scenes that do more than talk, scenes a situation plays, the Journal button in the menu (Habitat H4.4) against the PSDK fork's real
# files: Studio2PSDK, the world files, PSDK's own start_trainer_battle, Game_Screen, Game_Picture and main menu (GamePlay::Menu).
# Small fakes: windows, sound, the battle itself (it only gives its result), the wild encounter.
# The very last part plays what Studio saved (custom/tests/map/run.mjs writes it).
# Usage: ruby world_scenes_test.rb <PSDK scripts folder> <empty work folder> [bench] [Studio export folder]
require 'benchmark'
require 'fileutils'
HARNESS_DIR = ARGV[0]
class Scene_Map
  RMXP_WILD_BATTLE_GROUPS = [1, 30].freeze
  Informer = Struct.new(:list) { def inform_quest(name, status) = list << [name, status] }
  def spriteset = $banners
  def update_map_logic = $game_system.map_interpreter.update
  private :update_map_logic
end
$banners = Scene_Map::Informer.new([])
module Yuki
  # PSDK's day tone: it sets the screen's tone every hour and with every new map
  module TJN
    class << self
      attr_accessor :hour_passed
      def current_tone = Tone.new(-85, -85, -20, 0)
      def update = @hour_passed && ($game_screen.start_tone_change(current_tone, 0); @hour_passed = false)
      def update_time = nil
    end
  end
  module FollowMe
    def self.set_battle_entry = nil
    def self.save_follower_positions = nil
  end
  module Particles
    class << self
      attr_reader :list
      def add_particle(character, name, _params = {}) = (@list ||= []) << [character, name]
    end
  end
  module Sw; BT_NoEscape = 41; end
  module Var; Trainer_Battle_ID = 50; Second_Trainer_ID = 51; Third_Trainer_ID = 52; Allied_Trainer_ID = 53; Second_Allied_Trainer_ID = 54; end
end
module Graphics; def self.width = 320; def self.height = 240; end
require_relative 'event_harness'
[808, 813, 814, 815].zip(%w[World_Quests World_Meters World_Facts World_Scenes]).each { |n, name| Kernel.load(File.join(HARNESS_DIR, "4_Systems_#{n}_#{name}.rb")) }
engine = PsdkLoader.read(HARNESS_DIR, '4_Systems_003_Map_Engine.rb')
%w[Game_Picture Game_Screen].each { |name| eval(PsdkLoader.top_class(engine, name), TOPLEVEL_BINDING) }
psdk = PsdkLoader.read(HARNESS_DIR, '2_PSDK_Event_Interpreter.rb')
from = psdk.index { |l| l.start_with?('  def start_trainer_battle(') }
eval("class Interpreter\n#{psdk[from..(from...psdk.size).find { |i| psdk[i] == "  end\n" }].join}end\n", TOPLEVEL_BINDING)
class Interpreter
  def set_self_switch(*) = nil
  def cry_pokemon(name) = $game_system.played << [:cry, name]
end
module Configs; def self.sounds = @sounds ||= Struct.new(:base_trainer_battle_bgm).new(['battle', 100, 100]); end

# ---- data, as Studio saves it ---------------------------------------------------------------------------------------------------------
Dir.chdir(ARGV[1])
%w[quests worldStates characters characterTypes conversations events eventPlacements].each { |f| FileUtils.mkdir_p("Data/Studio/#{f}") }
def write(path, hash) = File.write("Data/Studio/#{path}.json", JSON.generate(hash))
def flag(uid, key, switch) = { uid: uid, key: key, type: 'flag', scope: 'global', switchId: switch, default: false }
def is(uid, value = true) = { kind: 'state', uid: uid, op: 'is', value: value }
def set(uid, value = true) = { kind: 'set_state', uid: uid, value: value }
def situation(uid, key, condition, **extra) = { uid: uid, key: key, type: 'situation', scope: 'global', default: false, when: condition, then: [], repeat: 'once' }.merge(extra)
write('worldStates/v', klass: 'StateGroup', id: 1, dbSymbol: 'v', entries: [
        flag(1, 'betrayed', 201), flag(2, 'won', 202), flag(3, 'lost', 203), flag(4, 'fled', 204), flag(5, 'after', 205), flag(6, 'both', 206),
        { uid: 9, key: 'trust', type: 'number', scope: 'character', default: 0 },
        situation(10, 'letter', is(1), scene: 'letter'), situation(11, 'nothing', is(1), scene: 'gone'), situation(12, 'two', is(6), scene: 'letter', then: [set(5)], repeat: 'every')
      ])
write('worldStateIds', nextUid: 99, nextSwitch: 300, nextVariable: 200, journal: { menu: 40 })
$ids = 0
def block(kind, **extra) = { id: "b#{$ids += 1}", kind: kind }.merge(extra)
def say(text) = block('line', speaker: { type: 'narrator' }, text: text)
def scene(name, id, blocks, **extra) = write("conversations/#{name}", { klass: 'Conversation', id: id, dbSymbol: name, csvFileId: 600_000, character: '', blocks: blocks }.merge(extra))
scene('letter', 1, [say(1)])
scene('arrest', 2, [
        say(2), block('sound', do: 'play', channel: 'se', file: 'knock.ogg', volume: 80), block('screen', do: 'dark', seconds: 0.5), block('wait', seconds: 0.25),
        block('go_to', to: { map: 4, x: 7, y: 8, direction: 8, door: 0, spot: '' }), say(3), block('effects', effects: [{ kind: 'add_state', uid: 9, amount: 1 }]), block('screen', do: 'normal', seconds: 0.5), say(4)
      ])
battle = ->(**extra) { block('battle', **{ with: 'trainer', trainer: 'vex', win: [block('effects', effects: [set(2)])], lose: [block('effects', effects: [set(3)])], flee: [block('effects', effects: [set(4)])] }.merge(extra)) }
scene('fight', 3, [say(2), battle.(), block('effects', effects: [set(5)])])
scene('fight_may_lose', 4, [battle.(canLose: true), block('effects', effects: [set(5)])])
scene('fight_wild', 5, [battle.(with: 'wild', creature: 'gastly', level: 12, canLose: true, canFlee: true, trainer: ''), block('effects', effects: [set(5)])])
scene('fight_no_way_out', 6, [battle.(with: 'wild', creature: 'gastly', level: 12, canFlee: false)])
scene('untidy', 7, [block('screen', do: 'tone', color: [10, -20, 30, 255], seconds: 0), block('picture', do: 'show', file: 'letter.png', seconds: 0.5), say(5)])
scene('circle', 8, [block('scene', scene: 'circle')])
scene('outer', 9, [say(1), block('scene', scene: 'inner'), say(2), block('scene', scene: 'missing'), block('end', outcome: 'done')])
scene('inner', 10, [say(3), block('end', outcome: 'inside'), say(4)])
scene('show', 11, [block('bubble', who: 'this', emotion: 'love'), block('bubble', who: 'player', emotion: 'nonsense', wait: false), block('bubble', who: '@guard', emotion: 'angry'), block('bubble', who: 'nobody', emotion: 'sad'),
                   block('screen', do: 'flash', seconds: 0.5, wait: false), block('screen', do: 'shake', power: 40, seconds: 0.5), block('sound', do: 'cry', creature: 'pikachu'), block('sound', do: 'play', channel: 'bgm', file: 'sad'),
                   block('sound', do: 'stop', channel: 'bgm', seconds: 2), block('sound', do: 'map_music'), block('sound', do: 'play', channel: 'se', file: ''), block('go_to'), block('picture', do: 'show', file: 'letter.png', seconds: 0), block('picture', do: 'hide', seconds: 0.5), say(5)])
line = ->(key, condition, effects = [], **extra) { { key: key, kind: 'talk', text: key, emotion: '', when: condition, then: effects, repeat: 'always', priority: 'turns', weight: 1 }.merge(extra) }
write('characters/doran', klass: 'Character', id: 1, dbSymbol: 'doran', csvFileId: 700_001, behaviours: [{ kind: 'shop', shop: '', extras: [{ item: 'potion' }] }], lines: [
        line.(1, is(1), [], priority: 'first', scene: { blocks: [battle.()] }),
        line.(2, is(1, false), [], emotion: 'happy', wordings: [{ text: 3, emotion: 'sad' }, { text: 4, emotion: '' }], then: [{ kind: 'badge', badge: 2 }, { kind: 'pokedex' }])
      ], portraits: [{ emotion: 'neutral', image: 'd' }, { emotion: 'happy', image: 'd_happy' }, { emotion: 'sad', image: 'd_sad' }])
write('characterTypes/guard', klass: 'CharacterType', id: 1, dbSymbol: 'guard', csvFileId: 710_001, sprites: ['guard'], lines: [line.(1, nil, [], scene: { conversation: 'arrest' }), line.(2, nil, [], kind: 'bark', wordings: [{ text: 3 }])])
write('events/doran_npc', klass: 'Event', id: 1, dbSymbol: 'doran_npc', csvFileId: 500_001, character: 'doran', commands: {})
write('events/guard_npc', klass: 'Event', id: 2, dbSymbol: 'guard_npc', csvFileId: 500_002, characterType: 'guard', commands: {})
write('eventPlacements/m3', klass: 'EventPlacements', id: 1, dbSymbol: 'm3', mapId: 3, placements: [
        { uid: 1, event: 'doran_npc', x: 2, y: 2, direction: 2 }, { uid: 2, event: 'guard_npc', x: 9, y: 9, direction: 2 }, { uid: 3, event: 'guard_npc', x: 4, y: 4, direction: 2 }
      ])
write('eventPlacements/m4', klass: 'EventPlacements', id: 2, dbSymbol: 'm4', mapId: 4, placements: [{ uid: 1, event: 'doran_npc', x: 2, y: 2, direction: 2 }])
write('quests/debt', klass: 'Quest', id: 1, dbSymbol: 'debt', isPrimary: false, resolution: 'default', earnings: [], objectives: [])

$compiled = nil
def compile
  Studio2PSDK.instance_variable_set(:@data, { creatures__id: [], items__id: [], moves__id: [], natures__id: [] })
  log = capture { Studio2PSDK.convert }
  $game_data = Marshal.load(File.binread('Data/Studio/psdk.dat'))
  return log
end
log = compile
class Studio::Quest; def name = @db_symbol.to_s; def description = ''; end
class Object
  private

  def data_quest(id) = id.is_a?(Integer) ? ($game_data[:quests__id].find { |q| q.id == id } || $game_data[:quests][:__undef__]) : ($game_data[:quests][id] || $game_data[:quests][:__undef__])
  def each_data_quest(&block) = $game_data[:quests__id].each(&block)
  def each_data_zone = [].each
  def data_trainer(name) = Struct.new(:id, :db_symbol).new({ vex: 7, 7 => 7 }[name] || 0, :vex)
  def data_creature(name) = Struct.new(:id, :db_symbol).new(92, %i[gastly pikachu].include?(name) ? name : :__undef__)
end
$file_texts[600_000] = { 1 => 'A letter for you.', 2 => 'Doran?', 3 => 'You wake up at the quay.', 4 => 'Where is he?', 5 => 'Look.' }
$file_texts[700_001] = { 0 => 'Doran', 1 => 'You again.', 2 => "We'll manage.", 3 => 'We always do.', 4 => "Don't ask." }
$file_texts[710_001] = { 0 => 'Guard', 1 => 'Halt!', 2 => 'Hm.', 3 => 'Hmm.' }
$file_texts[760_000] = { 40 => 'Notebook' }
module PFM; class << self; attr_accessor :game_state; end; end
class SmallState
  attr_accessor :money, :bag, :actors, :dead
  def quests = $quests
  def alive? = !dead
end
$trainer = Struct.new(:name, :badges) { def set_badge(n, region = 1, value = true) = badges[[region, n]] = value }.new('Red', {})
$pokedex = Struct.new(:on) { def enable = self.on = true }.new
$options = PFM::Options.new
$data_common_events = []
$data_system = Struct.new(:switches, :variables).new([''], [''])
$game_player = FakePlayer.new
$game_player.x = $game_player.y = 5
class SmallWild
  attr_reader :asked
  def init_battle(*all) = @asked = all
end
$wild_battle = SmallWild.new
class FakeTemp
  attr_accessor :battle_proc, :battle_can_lose, :battle_can_escape, :battle_troop_id, :battle_abort
end
class FakeSystem
  attr_accessor :battle_bgm
  def bgm_fade(time) = (@played << [:fade, time])
end
class Game_Map; def autoplay = $game_system.played << [:map_music]; end

def start_game(world = nil)
  World::Registry.reset!
  World::Events.reset!
  World::Signals.clear
  World::Quests.reset!
  World::Memory.reset!
  World::Lines.reset!
  World::Journal.reset!
  Yuki::Particles.list&.clear
  $quests = PFM::Quests.new
  $game_temp = FakeTemp.new
  $game_screen = Game_Screen.new
  gs = PFM::GameState.allocate
  if world
    gs.world = world
  else
    $game_variables = $game_switches = nil
    PFM::GameState::ON_PLAYER_INITIALIZE.each_value { |b| gs.instance_exec(&b) }
  end
  PFM.game_state = SmallState.new
  $game_map = nil
  world ? gs.instance_exec(&PFM::GameState::ON_EXPAND_GLOBAL_VARIABLES[:world]) : PFM::GameState::ON_EXPAND_GLOBAL_VARIABLES.each_value { |b| gs.instance_exec(&b) }
  $game_system = FakeSystem.new
  $scene = Scene_Map.new
  $game_map = Game_Map.new
  $game_map.setup(3)
  $said.clear
end
def quietly_start(...) = capture { start_game(...) }

# The fights: Scene_Map calls the battle, which gives this result
$results = []
def frame
  if $game_temp.battle_calling && $game_temp.battle_proc # Scene_Map#call_battle, then Battle::Scene#battle_end
    $game_temp.battle_calling = false
    $fight = { can_lose: $game_temp.battle_can_lose, escape: $game_temp.battle_can_escape, troop: $game_temp.battle_troop_id, trainer: $game_variables[50], no_escape: $game_switches[41] }
    result = $results.shift
    unless result.nil?
      $game_temp.common_event_id = 3 if result == 2 && !$game_temp.battle_can_lose # PSDK: wake up in the last healing place
      over = $game_temp.battle_proc
      over.call(result)
      $game_temp.battle_proc = nil
      Yuki::TJN.hour_passed = true
    end
  end
  Yuki::TJN.update
  $tones << [$game_screen.tone.red.round, $game_screen.tone.green.round, $game_screen.tone.blue.round, $game_screen.tone.gray.round] if $tones
  $scene.send(:update_map_logic)
  $game_screen.update
  $game_map.events.each_value(&:update)
  return unless $game_temp.player_transferring

  $game_map.setup($game_temp.player_new_map_id)
  $moved = [$game_temp.player_new_map_id, $game_temp.player_new_x, $game_temp.player_new_y, $game_temp.player_new_direction, $game_temp.transition_processing ? :fade : :cut]
  $game_temp.player_transferring = $game_temp.transition_processing = false
  Yuki::TJN.hour_passed = true
end
def frames(n = 400) = capture { n.times { frame } }
def words = $said.map { |text| text[/\A(?::\[.*?\]:)?(.*)\z/m, 1] }
def play(name)
  $said.clear
  $game_system.map_interpreter.setup([World::Events.command(9301, [name]), World::Events.command(0, [])], 0)
  frames
end
def talk(uid)
  $said.clear
  capture { $game_map.events.values.find { |e| e.is_a?(World::PlacedEvent) && e.placement.uid == uid }.start }
  frames
end
def v(key) = state("v.#{key}")
module Graphics; def self.freeze = nil; end

# ---- a scene that does more than talk ---------------------------------------------------------------------------------------------------
check('scenes compile without a problem', !log.match?(/unknown|missing label/) && $game_data[:conversations].size == 11)
check('the outcome words of a scene include those after a battle', World::DialogueCompiler.outcomes([{ 'kind' => 'battle', 'win' => [{ 'kind' => 'end', 'outcome' => 'beaten' }], 'lose' => [], 'flee' => [{ 'kind' => 'end', 'outcome' => 'away' }] }]) == %w[beaten away])
quietly_start
World.trace = true
$tones = []
play(:arrest)
check('the arrest: words, a knock, the screen goes dark, the player is at the quay, light again', words == ['Doran?', 'You wake up at the quay.', 'Where is he?'] && $game_system.played.include?([:se, 'knock.ogg']) && $moved == [4, 7, 8, 8, :cut])
dark = $tones.index([-255, -255, -255, 0])
check('... dark the whole time between, also when the new map brings its day tone', dark && $tones[dark..].slice_when { |a, b| (a == [-255, -255, -255, 0]) != (b == [-255, -255, -255, 0]) }.count == 2 && $tones.last == [-85, -85, -20, 0])
check('... the player is free again', !$game_system.map_interpreter.running? && !World::Scenes.untidy?)
quietly_start
talk(3)
check('played by a guard\'s line: still about the guard on the other map, though Doran stands there', words.first == 'Halt!' && words.last == 'Where is he?' && v(:trust).zero? && $game_map.map_id == 4 && $world.happened['type.talked:guard'] == 1)

quietly_start
play(:show)
list = Yuki::Particles.list
check('bubbles: the player, the nearest guard; nobody there, nobody to be "this": none', list.map(&:last) == %i[exclamation angry] && list[0][0].equal?($game_player) && list[1][0].placement.uid == 3)
check('sound: a cry, music, a fade, the map\'s own music; an empty file is nothing', $game_system.played == [[:cry, :pikachu], [:bgm, 'sad'], [:fade, 2.0], [:map_music]])
check('a "Go to" without a place, and a picture that was put away, stop nothing', words == ['Look.'] && $game_screen.pictures[World::Scenes::PICTURE].name.empty?)

quietly_start
$tones = nil
$said.clear
$game_system.map_interpreter.setup([World::Events.command(9301, [:untidy]), World::Events.command(0, [])], 0)
frames(31)
picture = $game_screen.pictures[World::Scenes::PICTURE]
shown = [picture.name, picture.x, picture.y, picture.opacity.round, $game_screen.tone.gray.round]
frames(100)
check('a picture is shown in the middle, over the scene\'s own colours', shown == ['letter', 160, 120, 255, 255])
check('what a scene leaves on the screen is put away when it ends', words == ['Look.'] && picture.name.empty? && $game_screen.tone.gray.round.zero? && $game_screen.tone.red.round == -85)

quietly_start
play(:outer)
check('a scene plays another: its "end" ends only that one; a missing scene is skipped', words == ['A letter for you.', 'You wake up at the quay.', 'Doran?'])
out = play(:circle)
check('a scene that plays itself is stopped', out.include?('plays itself') && !$game_system.map_interpreter.running?)

# ---- battles ------------------------------------------------------------------------------------------------------------------------------
quietly_start
$results = [0]
play(:fight)
check('a trainer battle, won: what follows a win, then the rest', $fight.slice(:trainer, :can_lose) == { trainer: 7, can_lose: false } && v(:won) && !v(:lost) && v(:after))
quietly_start
$results = [2]
$data_common_events = [nil, nil, nil, Struct.new(:list, :trigger, :switch_id).new([World::Events.command(0, [])], 0, 1)]
play(:fight)
check('... lost and that is not allowed: nothing of the scene goes on, PSDK takes over', !v(:lost) && !v(:after) && !$game_system.map_interpreter.running? && $game_temp.common_event_id.zero?)
quietly_start
$results = [2]
play(:fight_may_lose)
check('... lost and that is allowed: what follows a loss, then the rest', $fight[:can_lose] && v(:lost) && v(:after) && $game_temp.battle_can_lose == false && $game_variables[50].zero?)
quietly_start
PFM.game_state.dead = true
play(:fight_may_lose)
check('... with nobody who can fight: it counts as lost, the game does not hang', v(:lost) && v(:after))
quietly_start
$results = [1]
play(:fight_wild)
check('a wild battle: which Pokémon, who may run; getting away has its own blocks', $wild_battle.asked == [:gastly, 12] && $fight[:troop] == 1 && $fight[:escape] && !$fight[:no_escape] && v(:fled) && !v(:won) && v(:after))
quietly_start
$results = [0]
play(:fight_no_way_out)
check('... with no way out; won or caught is one thing', $fight[:no_escape] && !$fight[:escape] && v(:won))
quietly_start
$results = [nil]
out = play(:fight_may_lose)
check('a battle that does not begin is reported and the scene goes on', out.include?('did not begin') && v(:after))
quietly_start
set_state('v.betrayed', true)
$results = [2]
opened = 0
Interpreter.define_method(:open_shop) { |*| opened += 1 }
talk(1)
check('Doran\'s line ends in a battle that is lost: his shop does not open', words == ['You again.'] && opened.zero? && !$game_system.map_interpreter.running?)
$results = [0]
talk(1)
check('... won: the talk goes on as always', opened == 1)

# ---- wordings, badge, Pokédex -----------------------------------------------------------------------------------------------------------
quietly_start
said = Array.new(4) { talk(1); $said.first }
check('a line with three wordings: one each time, in order, then from the first; each with its own face', said.map { |t| t[/\]:(.*)/, 1] } == ["We'll manage.", 'We always do.', "Don't ask.", "We'll manage."] && said.map { |t| t[/face=64,(\w+)/, 1] } == %w[d_happy d_sad d d_happy])
check('... it is one line: heard once, last said, one round', $world.heard[:doran].keys == [2] && $world.last_said[:doran] == 2 && Marshal.load(Marshal.dump($world)).wordings == { doran: { 2 => 1 } })
check('Then: a badge, the Pokédex', $trainer.badges == { [1, 2] => true } && $pokedex.on)
capture { World::Effects.run([{ kind: 'badge', badge: 2, region: 1, take: true }]) }
check('... a badge can be taken again', $trainer.badges == { [1, 2] => false })
guard = data_character_type(:guard)
bark = Array.new(3) { chosen = World::Lines.choose(guard, :bark, nil); text = World::Lines.boxes(guard, chosen, nil).first; World::Lines.heard!(guard, chosen); text }
check('barks have wordings too', bark == ['Hm.', 'Hmm.', 'Hm.'])

# ---- situations play scenes ---------------------------------------------------------------------------------------------------------------
quietly_start
frames(3)
$game_temp.message_window_showing = true
capture { set_state('v.betrayed', true) }
frames(20)
waiting = $world.scenes.dup
saved = Marshal.load(Marshal.dump($world))
$game_temp.message_window_showing = false
frames
check('a situation becomes true during a message: its scene waits, then plays once', waiting == [:letter] && words == ['A letter for you.'] && $world.scenes.empty?)
quietly_start(saved)
frames
check('... a game saved meanwhile plays it after loading', words == ['A letter for you.'])
quietly_start
frames(3)
2.times { |i| capture { set_state('v.both', i.zero?) }; frames }
capture { set_state('v.both', true) }
frames
check('every time it becomes true, with a Then as well', words == ['A letter for you.', 'A letter for you.'] && v(:after))
older = PFM::World.allocate
older.instance_variable_set(:@version, 5)
older.migrate!
check('a save from before H4.4 loads', older.version == PFM::World::VERSION && older.scenes == [] && older.wordings == {})

# ---- the button in the menu -----------------------------------------------------------------------------------------------------------------
module UI
  class SpriteStack
    def initialize(viewport, x = 0, y = 0, **) = (@viewport = viewport; @x = x; @y = y; @stack = [])
    def add_background(*) = nil
    def add_sprite(*, **) = SpriteSheet.new(@viewport, 2, 8)
    def push_sprite(sprite) = (@stack << sprite; sprite)
    def add_text(_x, _y, _w, _h, text, *) = @words = text
    attr_reader :words, :icon, :x, :y
    def move(x, y) = (@x += x; @y += y)
  end
  class GirlBagMenuButton; end if false
end
class SpriteSheet
  attr_reader :x, :y, :ox, :oy, :cell
  attr_accessor :bitmap, :angle
  def initialize(*size) = (@size = size; @x = @y = 0)
  def width = bitmap ? bitmap.width / @size[1] : 20
  def height = bitmap ? bitmap.height / @size[2] : 20
  def select(*cell) = @cell = cell
  def set_origin(x, y) = (@ox = x; @oy = y)
  def set_position(x, y) = (@x = x; @y = y)
end
module RPG; module Cache; def self.interface_exist?(_name) = false; end; end
class Texture
  attr_reader :width, :height
  def initialize(width, height) = (@width = width; @height = height)
  def disposed? = false
end
class Image < Texture
  def fill_rect(x, y, w, h, _color) = (raise "outside: #{[x, y, w, h]}" if x.negative? || y.negative? || x + w > @width || y + h > @height)
  def copy_to_bitmap(_) = nil
  def dispose = nil
end
module Yuki::Sw; Pokedex = 60; end unless Yuki::Sw.const_defined?(:Pokedex)
module Yuki::Animation; end unless Yuki.const_defined?(:Animation)
module PFM::Text; TRNAME = ['[NAME]'].freeze; end unless PFM.const_defined?(:Text) && PFM::Text.const_defined?(:TRNAME)
class Object; private def text_get(file, id) = "#{file}/#{id}"; end
module GamePlay
  class BaseCleanUpdate; def initialize = nil; end unless const_defined?(:BaseCleanUpdate)
  class << self
    attr_accessor :menu_mixin, :menu_class, :opened
    def open_quest_ui = self.opened = true
  end
end
Kernel.load(File.join(HARNESS_DIR, '4_Systems_100_Menu.rb'))
Kernel.load(File.join(HARNESS_DIR, '4_Systems_815_World_Scenes.rb'))
Kernel.load(File.join(HARNESS_DIR, '4_Systems_815_World_Scenes.rb')) # loading twice adds nothing
$actors = [1]
$bag = Struct.new(:locked).new(false)
$game_temp.singleton_class.attr_accessor(:last_menu_index)
$game_temp.last_menu_index = 0
$trainer.singleton_class.define_method(:playing_girl) { false }
menu = -> { GamePlay::Menu.allocate.tap { |m| m.send(:init_conditions); m.send(:init_indexes); m.instance_variable_set(:@viewport, :vp); m.send(:create_buttons) } }
names = ->(m) { m.instance_variable_get(:@image_indexes).map { |i| GamePlay::Menu::ACTION_LIST[i] } }
check('the menu without anything to read: no Journal button', names.(menu.()) == %i[open_party open_bag open_tcard open_option open_save open_quit])
capture { $quests.start(1) }
opened = menu.()
check('with a quest: the button comes after the player\'s card, and the game\'s own quit stays last', names.(opened) == %i[open_party open_bag open_tcard open_journal open_option open_save open_quit])
buttons = opened.instance_variable_get(:@buttons)
check('... with its name (the project\'s own) and an icon like the others', buttons[3].is_a?(UI::JournalMenuButton) && buttons[3].words == 'Notebook' && buttons[3].icon.cell == [0, 0] && buttons[3].icon.x == 192 + 12 + 11 && buttons[4].words == '14/5')
opened.instance_variable_set(:@index, 3)
def opened.play_decision_se = nil
opened.send(:action)
check('... and opens the journal', GamePlay.opened == true)

if ARGV[2] == 'bench'
  quietly_start
  frames(3)
  count = 200_000
  time = Array.new(5) { Benchmark.realtime { count.times { World::Scenes.update } } }.min / count * 1_000_000
  puts format('INFO waiting scenes, each frame with none waiting: %.3f us', time)
  check('bench: nothing waiting costs nothing', time < 0.5)
end
load File.join(__dir__, 'scenes_studio.rb') if ARGV[3] && Dir.exist?("#{ARGV[3]}-scenes")
puts "#{$fails} failure(s)"
exit(1) if $fails.positive?
