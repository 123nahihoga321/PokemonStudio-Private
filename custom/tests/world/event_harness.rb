# Headless game for Studio event and dialogue tests (milestones 2-3): PSDK's real RPG classes, RMXP interpreter loop and
# fiber, Game_Event page selection, Studio2PSDK and the world files; small fakes for the rest (screen, audio, message box).
# Usage: HARNESS_DIR = <PSDK scripts folder>; require_relative 'event_harness'
require 'json'
require 'stringio'
require_relative 'psdk_loader'

$file_texts = {}
module Graphics
  @frame_count = 0
  class << self
    attr_accessor :frame_count
  end
end
# Options scene as far as milestone 3 touches it (PREDEFINED_OPTIONS and the order from Configs)
module Configs
  GameOptions = Struct.new(:order)
  def self.game_options = (@game_options ||= GameOptions.new(%i[message_speed message_frame volume]))
end
module PFM
  class Options
    attr_accessor :message_speed, :language
  end
end
module GamePlay
  class Options
    PREDEFINED_OPTIONS = { message_speed: [:message_speed] }
    attr_reader :order
    def initialize = (@order = Configs.game_options.order)
  end
end
class Spriteset_Map
  def update = nil
  def map_viewport = :viewport
end
$fails = 0
def check(label, ok) = (puts "#{ok ? 'PASS' : 'FAIL'} #{label}"; $fails += 1 unless ok)
def capture
  old = $stdout
  $stdout = StringIO.new
  yield
  $stdout.string
ensure
  $stdout = old
end

# ---- the small part of the game the runtime touches (everything else is PSDK's real code) ---------------------------
module Studio
  class Creature; end
  class Trainer; end
  class StatusHealItem; end
  class StatusConstantHealItem; end
  class StatusRateHealItem; end
end
module Yuki
  module Var; TJN_Hour = 10; TJN_Min = 11; TJN_WDay = 13; FM_Sel_Foll = 43; end
  module Sw; MSG_Noturn = 9; end
  module MapLinker
    def self.get_OffsetX = 0
    def self.get_OffsetY = 0
    def self.current_OffsetX = 0
    def self.current_OffsetY = 0
  end
  module EXC
    def self.get_eval_script = nil
    def self.set_eval_script(*) = nil
  end
end
class Sprite; end # RPG::Sprite's parent (not extracted)
Tone = Struct.new(:red, :green, :blue, :gray)
Color = Struct.new(:red, :green, :blue, :alpha)
class Scene_Map; def visible=(value); @seen = value; end; end
module GamePlay
  class Save
    BEFORE_SAVE_HOOKS = {}
    AFTER_SAVE_HOOKS = {}
  end
end
# REAL_ENGINE (world_jobs_test.rb): PSDK's own Game_Character, Game_Player and Game_Map walk on a real tile map instead (engine_harness.rb)
require_relative 'engine_harness' if defined?(REAL_ENGINE)
# Minimal Game_Character: just what Game_Event (real code) calls
unless defined?(REAL_ENGINE)
class Game_Character
  attr_accessor :x, :y, :z, :direction, :character_name, :move_route_forcing, :forced_route, :locked, :id, :opacity
  attr_accessor :through
  attr_reader :tile_id
  def initialize = (@x = @y = @z = 0; @direction = 2; @character_name = '')
  def moveto(x, y) = (@x = x; @y = y)
  def set_appearance(name, _hue = 0) = (@character_name = name)
  attr_writer :move_frequency
  def update = nil
  def jumping? = false
  def moving? = false
  def lock = (@locked = true)
  def unlock = (@locked = false)
  def straighten = nil
  def force_move_route(route) = (@forced_route = route; @move_route_forcing = !route.repeat)
end
end
class FakeTemp
  attr_accessor :message_text, :message_window_showing, :player_transferring, :transition_processing, :common_event_id, :forcing_battler,
                :battle_calling, :shop_calling, :name_calling, :menu_calling, :save_calling, :gameover, :to_title, :in_battle,
                :player_new_map_id, :player_new_x, :player_new_y, :player_new_direction, :transition_name, :choice_proc, :message_proc, :choice_max, :num_input_digits_max, :choices, :choice_cancel_type
  def initialize = (@common_event_id = 0)
end
class FakePlayer
  attr_accessor :x, :y
  def player_update_move_bump_restore_step_anime = nil
  def contact?(*) = false
  def move_route_forcing = false
  def moving? = false
end
class FakeSystem
  attr_reader :map_interpreter, :played
  attr_accessor :save_disabled, :menu_disabled
  def initialize = (@map_interpreter = Interpreter.new(0, true); @played = [])
  def se_play(audio) = (@played << [:se, audio.name])
  def bgm_play(audio) = (@played << [:bgm, audio.name])
end
class FakeScreen
  attr_reader :effects
  def initialize = (@effects = [])
  def start_flash(*args) = (@effects << [:flash, *args])
  def start_shake(*args) = (@effects << [:shake, *args])
  def start_tone_change(*args) = (@effects << [:tone, *args])
end
QuestData = Struct.new(:id, :db_symbol, :objectives, :earnings, :name) { def verdia = nil }
TEXTS = { 0 => 'Hello', 1 => 'Lyra', 2 => 'Rich!', 3 => 'Yes', 4 => 'No', 5 => 'Pick one', 6 => 'Potion!', 7 => 'Called', 8 => 'First time' }
class Object
  private

  def __game_data = $game_data
  def each_data_map_link(&block) = ($map_links || []).each(&block)
  def __game_data_by_id(ids, storage, id) = __game_data[ids].find { |a| a.id == id } || __game_data.dig(storage, :__undef__)
  def data_quest(id) = QuestData.new(id.is_a?(Integer) ? id : 1, id.is_a?(Integer) ? :q : id, [], [], 'Quest')
  def data_item(_id) = Struct.new(:id, :db_symbol, :socket).new(1, :potion, 1)
  def ext_text(file, id) = $file_texts.dig(file, id) || TEXTS.fetch(id, "text#{id}")
end

dir = HARNESS_DIR
unless defined?(REAL_ENGINE)
class Game_Map
  attr_accessor :map_id, :events, :events_sym_to_id, :need_refresh, :event_erased
  def setup(map_id) = (@map_id = map_id; @events = {}; @events_sym_to_id = { player: -1 })
  def refresh = @events.each_value(&:refresh)
  def camera_moving = false
  def update = @events&.each_value(&:update)
end
end
lines = PsdkLoader.read(dir, '0_Dependencies.rb')
rpg = %w[AudioFile Event EventCommand MoveCommand MoveRoute].map do |name|
  start = lines.index { |l| l.start_with?("  class #{name}") }
  stop = (start + 1...lines.size).find { |i| lines[i].start_with?('  end') }
  lines[start..stop].join
end
eval("module RPG\n#{rpg.join}\nend\n", TOPLEVEL_BINDING)
engine = PsdkLoader.read(dir, '4_Systems_003_Map_Engine.rb')
load_real_engine(engine) if defined?(REAL_ENGINE)
eval(PsdkLoader.top_class(engine, 'Game_Event < Game_Character'), TOPLEVEL_BINDING)
rmxp = PsdkLoader.read(dir, '1_RMXP_Scripts.rb')
eval(PsdkLoader.top_class(rmxp, 'Interpreter_RMXP'), TOPLEVEL_BINDING)
eval(PsdkLoader.top_class(rmxp, 'Interpreter <'), TOPLEVEL_BINDING)
PsdkLoader.load(dir)
# PSDK's message helper (2_PSDK_Event_Interpreter.rb) waits inside the fiber; this one records and answers instead
$said = []
$answers = []
class Interpreter
  def message(text, _cancel = 0, *choices)
    $said << (choices.empty? ? text : "#{text} [#{choices.join('|')}]")
    Fiber.yield(false) # one frame, as the message window would take
    choices.empty? ? 0 : ($answers.shift || 0)
  end

  def waiting_animate_charset_event? = false
  def delete_this_event_forever = nil
end
Kernel.load(File.join(dir, '4_Systems_806_World_Events.rb'))
Kernel.load(File.join(dir, '4_Systems_807_World_Dialogue.rb'))
Kernel.load(File.join(dir, '4_Systems_809_World_Lines.rb')) if File.exist?(File.join(dir, '4_Systems_809_World_Lines.rb'))
Kernel.load(File.join(dir, '4_Systems_810_World_Places.rb'))
# Jobs (H2.2) and the little of PSDK's bag settings they ask
module Configs
  Settings = Struct.new(:max_bag_item_count)
  def self.settings = (@settings ||= Settings.new(0))
end
PFM::GameState.class_eval { def alive? = true } unless PFM::GameState.method_defined?(:alive?)
Kernel.load(File.join(dir, '4_Systems_811_World_Jobs.rb'))
Kernel.load(File.join(dir, '4_Systems_813_World_Meters.rb'))
Kernel.load(File.join(dir, '4_Systems_814_World_Facts.rb'))
Kernel.load(File.join(dir, '4_Systems_815_World_Scenes.rb'))
Kernel.load(File.join(dir, '4_Systems_816_World_Scene_Play.rb')) # all files together: one must not take what is another's
Kernel.load(File.join(dir, '4_Systems_817_World_Paths.rb'))
Kernel.load(File.join(dir, '4_Systems_818_World_Stage.rb'))
Kernel.load(File.join(dir, '4_Systems_819_World_Companions.rb'))
Kernel.load(File.join(dir, '4_Systems_820_World_Elsewhere.rb'))
Kernel.load(File.join(dir, '4_Systems_821_World_Together.rb'))
Kernel.load(File.join(dir, '4_Systems_822_World_Skip.rb'))
Kernel.load(File.join(dir, '4_Systems_823_World_Routines.rb')) if File.exist?(File.join(dir, '4_Systems_823_World_Routines.rb'))
Kernel.load(File.join(dir, '4_Systems_824_World_Clock.rb'))
Kernel.load(File.join(dir, '4_Systems_825_World_Ways.rb'))
Kernel.load(File.join(dir, '4_Systems_826_World_Crowds.rb'))
Kernel.load(File.join(dir, '4_Systems_831_World_Own_Pokemon.rb')) # P2; all of it: world_own_test.rb
# Nobody can walk without PSDK's own map: who comes and goes in front of the player is tested in world_ways_test.rb (H3.3)
World::Ways.singleton_class.class_eval { def look(*) = nil; def walks?(*) = false } unless defined?(REAL_ENGINE)
World::Ways::Network.define_singleton_method(:ground) { |*| nil } unless defined?(REAL_ENGINE)
