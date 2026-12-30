# PSDK's own Game_Character, Game_Player and Game_Map on a small tile map: real steps, walls, bumps and triggers.
# Loaded by event_harness.rb when REAL_ENGINE is defined. Maps: $ground[map id] = rows of text, "#" a wall, "=" a counter.
$ground = {}
module Configs
  Display = Struct.new(:tilemap_settings, :is_player_always_centered)
  Center = Struct.new(:x, :y) unless const_defined?(:Center)
  def self.display = (@display ||= Display.new(Struct.new(:center).new(Center.new(1216, 896)), false))
  Sound = Struct.new(:default_exclamation_se, :base_trainer_battle_bgm, :default_eye_bgm, :jump_se, :bump_se)
  def self.sounds = (@sounds ||= Sound.new(*%w[exclamation battle eye jump bump].map { |name| RPG::AudioFile.new(name) }))
end
module Input
  module Keyboard
    LControl = 1
    def self.press?(*) = false
  end
  class << self
    attr_accessor :held, :pressed
    def dir4 = held || 0
    def dir8 = held || 0
    def trigger?(key) = pressed == key
    def press?(*) = false
    def repeat?(*) = !held.nil?
  end
end
module Yuki
  module FollowMe
    def self.is_player_follower?(*) = false
    def self.each_follower = nil
    def self.set_battle_entry(*) = nil
    def self.save_follower_positions = nil
  end
  module MapLinker
    OFFSET_X = 10
    OFFSET_Y = 7
    DELTA_MAKER = 0
    class << self
      attr_accessor :map_datas
      def passable?(*) = false
      def test_warp = nil
      def from_center_map?(*) = true
      # a map's file (World::Ways looks at maps that are not shown): walls and older events
      def load_map_data(map_id) = Tiles.new(($ground[map_id] || ['.'])[0].size, ($ground[map_id] || ['.']).size, Ground.new($ground[map_id] || ['.']), 1, $older_events&.[](map_id) || {})
    end
  end
  module Particles
    class << self
      attr_reader :shown
      def add_particle(character, type, *) = (@shown ||= []) << [type, character]
    end
  end
end
class Game_CommonEvent; end
module Scheduler
  def self.add_proc(reason, _klass, _name, _priority, &block) = ((@procs ||= {})[reason] ||= []) << block
  def self.start(reason, *) = @procs&.[](reason)&.each(&:call)
  module EventTasks
    def self.trigger(*) = nil
    def self.on(*) = nil
  end
end
module Pathfinding
  TRY_COUNT = 5
  def self.update = nil
end
# RMXP's Table as far as the map asks
Ground = Struct.new(:rows) do
  def [](x, y, z) = y.negative? || x.negative? || rows[y].nil? || rows[y][x].nil? ? nil : (z.zero? ? { '#' => 2, '=' => 3 }.fetch(rows[y][x], 1) : 0)
end
Tiles = Struct.new(:width, :height, :data, :tileset_id, :events)
$data_tilesets = { 1 => Struct.new(:passages, :priorities).new([0, 0, 15, 143], [5, 0, 0, 0]) }
$data_system_tags = { 1 => [0, 0, 0, 0] }
def debug? = false
def log_error(*) = nil
def log_debug(*) = nil
WildBattle = Struct.new(:steps) { def update_encounter_count = self.steps += 1 }

def load_real_engine(engine)
  names = PsdkLoader.read(HARNESS_DIR, '0_Dependencies.rb') # PSDK's switch and variable numbers
  %w[Sw Var].each do |name|
    start = names.index { |l| l.start_with?("  module #{name}") }
    Yuki.send(:remove_const, name) if Yuki.const_defined?(name)
    eval("module Yuki\n#{names[start..(start...names.size).find { |i| names[i].start_with?('  end') }].join}end\n", TOPLEVEL_BINDING)
  end
  tags = engine.index { |l| l.start_with?('module GameData') }
  eval(engine[tags..(tags...engine.size).find { |i| engine[i].start_with?('end') }].join, TOPLEVEL_BINDING)
  %w[Game_Character Game_Player Game_Map].each { |name| eval(PsdkLoader.top_class(engine, name), TOPLEVEL_BINDING) }
  # Game_Map#setup reads map files and tilesets: this one reads $ground
  Game_Map.class_eval do
    def setup(map_id)
      rows = $ground.fetch(map_id)
      @map_id = map_id
      @map = Tiles.new(rows[0].size, rows.size, Ground.new(rows), 1)
      @passages = [0, 0, 15, 143]
      @priorities = [5, 0, 0, 0]
      @terrain_tags = [0, 0, 0, 0]
      @events = {}
      @common_events = {}
      @events_sym_to_id = { player: -1 }
      @need_refresh = false
      @fog_ox = @fog_oy = @fog_sx = @fog_sy = @fog_tone_duration = @fog_opacity_duration = @scroll_rest = 0
    end

    # no music on the small maps
    def autoplay_bgm? = false
    def autoplay_bgs? = false
    def system_tag(*, **) = 0
    def system_tag_here?(*) = false
    def get_tile(x, y) = data[x, y, 0]
  end
  # sprites, surfing, cycling and particles are not part of these tests
  Game_Character.class_eval do
    def set_appearance(name, _hue = 0) = (@character_name = name)
    def particle_push = nil
    def moveto_system_tag_manage(*) = nil
  end
end
