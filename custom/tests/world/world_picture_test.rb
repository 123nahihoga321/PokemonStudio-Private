# Headless test of a larger picture (docs/claude/milestones/PICTURE_SIZE.md): the numbers, where the frames stand, what is cut, and PSDK's own player and
# map walking with it. Nothing is drawn here: how it looks and how fast it is only shows in the game.
# Usage: ruby world_picture_test.rb <PSDK scripts folder> <empty work folder> <width> <height>
HARNESS_DIR = ARGV[0]
REAL_ENGINE = true
WIDE, HIGH = ARGV[2].to_i, ARGV[3].to_i
STANDARD_SIZE = [WIDE, HIGH] == [320, 240]
require_relative 'event_harness'
Dir.chdir(ARGV[1])

def source(name) = File.read(File.join(HARNESS_DIR, name), encoding: 'utf-8').delete("\r")

# ---- every method the file takes hold of has to be there in PSDK ---------------------------------------------------------------------------------
# [file, where, method]
HOLDS = [
  ['0_Dependencies.rb', 'module Graphics', 'def snap_to_bitmap'], ['0_Dependencies.rb', '  module FPSAndMouse', 'def reset_mouse_viewport'],
  ['0_Dependencies.rb', 'class Plane < Sprite', 'def texture'], ['4_Systems_003_Map_Engine.rb', 'class Spriteset_Map', 'def init_viewports(viewport_type)'],
  ['4_Systems_003_Map_Engine.rb', 'class Scene_Map < GamePlay::Base', 'def snap_to_bitmap'], ['4_Systems_004_Message.rb', '  module DisplayMessage', 'def message_initialize('],
  ['4_Systems_951_DynamicLight.rb', '  module DynamicLight', 'def create_viewport'], ['4_Systems_822_World_Skip.rb', '    class Veil', 'def initialize'],
  ['4_Systems_000_General_4_UI_Generics.rb', '  class BlurScreenshot', 'def create_snapshot'], ['5_Battle_02_Visual.rb', '  class Visual', 'def take_snapshot'],
  ['4_Systems_952_MapOverlay.rb', '    class PresetBase', 'def initialize']
].freeze
HOLDS.each do |file, owner, method|
  text = source(file)
  from = text.index("\n#{owner}") || (text.start_with?(owner) ? 0 : nil)
  check("PSDK has #{owner.strip} › #{method}", from && text.index(method, from))
end
index = source('script_index.txt').lines.map(&:strip)
check('loaded after everything it takes hold of', index.index('pokemonsdk/scripts/8_World_Picture.rb') > index.index('pokemonsdk/scripts/5_Battle_02_Visual.rb') &&
                                                  index.index('pokemonsdk/scripts/8_World_Picture.rb') < index.index('pokemonsdk/scripts/9_Loaded_Last.rb'))

# ---- PSDK's frame maker (real code), everything that draws as a stand-in ---------------------------------------------------------------------------
module Configs
  module Project
    class Display
      Point = Struct.new(:x, :y)
    end
  end
  Settings = Class.new do
    attr_reader :tilemap_size, :center
    def initialize = (@tilemap_size = Project::Display::Point.new(22, 17); @center = Project::Display::Point.new(1216, 896))
  end
  Shown = Struct.new(:tilemap_settings, :is_player_always_centered, :game_resolution)
  def self.display = (@shown ||= Shown.new(Settings.new, false, Project::Display::Point.new(WIDE, HIGH)))
end
Config = Class.new do
  attr_reader :viewport_offset_x, :viewport_offset_y
  def initialize = (@viewport_offset_x = @viewport_offset_y = 0)
end
PSDK_CONFIG = Config.new
Rectangle = Struct.new(:x, :y, :width, :height)
Picture = Struct.new(:width, :height, :gone, :from) { def dispose = self.gone = true }
class Viewport
  CONFIGS = { main: { x: 0, y: 0, width: 320, height: 240 } }
  attr_reader :rect, :z, :sprites
  def initialize(x, y, width, height, z = 0) = (@rect = Rectangle.new(x, y, width, height); @z = z; @sprites = [])
  def snap_to_bitmap = Picture.new(rect.width, rect.height, false, sprites.map { |sprite| [sprite.x, sprite.y] })
  def dispose = nil
  text = source('0_Dependencies.rb')
  from = text.index('    def create(x, y = 0, width = 1, height = 1, z = 0)')
  eval("class << self\n@global_offset_x = nil\n#{text[from...text.index('    # Load the viewport configs', from)]}end")
end
class Sprite
  attr_accessor :bitmap, :x, :y
  def initialize(view) = view.sprites << self
  def set_position(x, y) = (@x = x; @y = y)
  def dispose = nil
end
class Plane < Sprite
  def self.texture = [Graphics.width, Graphics.height]
end
module Graphics
  module FPSAndMouse
    def reset_mouse_viewport = [width, height]
  end
  class << self
    prepend FPSAndMouse
    def width = WIDE
    def height = HIGH
    def snap_to_bitmap = [width, height]
  end
end
module GamePlay
  class Base
    def initialize = message_initialize(false, 20_000, [])
    attr_reader :message_view
    private def message_initialize(_no, z, args) = (@message_view = Viewport.create(*(args.empty? ? [:main, z] : args)))
  end
end
Object.send(:remove_const, :Scene_Map) if defined?(Scene_Map)
class Scene_Map < GamePlay::Base
  def snap_to_bitmap = Viewport.create(:main).snap_to_bitmap
end
class Menu < GamePlay::Base; end
class Spriteset_Map
  attr_reader :view
  def initialize = init_viewports(:main)
  private def init_viewports(type) = (@view = Viewport.create(type, 0))
end
module NuriYuri
  module DynamicLight
    module_function def create_viewport = Viewport.create(:main, 1)
  end
end
module UI
  class BlurScreenshot
    def initialize(last) = @last = last
    private def create_snapshot = @last.snap_to_bitmap
  end
end
module Battle
  class Visual
    private def take_snapshot = $scene.snap_to_bitmap
  end
end
module PFM
  class MapOverlay
    class PresetBase
      attr_reader :resolution
      private def initialize = (@resolution = [Viewport::CONFIGS[:main][:width], Viewport::CONFIGS[:main][:height]])
    end
    class Rays < PresetBase; end
  end
end
before = { camera: [Game_Player::CENTER_X, Game_Player::CENTER_Y], seen: [Game_Map::NUM_TILE_VIEW_X, Game_Map::NUM_TILE_VIEW_Y] }
load File.join(HARNESS_DIR, '8_World_Picture.rb')

$scene = nil
map = Scene_Map.new
menu = Menu.new
sheet = Spriteset_Map.new
left, top = (WIDE - 320) / 2, (HIGH - 240) / 2
if STANDARD_SIZE
  check('320 x 240: no number is changed', before == { camera: [Game_Player::CENTER_X, Game_Player::CENTER_Y], seen: [Game_Map::NUM_TILE_VIEW_X, Game_Map::NUM_TILE_VIEW_Y] } &&
                                           Configs.display.tilemap_settings.tilemap_size.to_a == [22, 17])
  check('320 x 240: no method is replaced', !Viewport.respond_to?(:world_picture_create) && !Scene_Map.private_method_defined?(:world_picture_message_initialize) &&
                                            !Graphics.respond_to?(:world_picture_width))
end
check('the map fills the picture', sheet.view.rect.to_a == [0, 0, WIDE, HIGH])
check('messages of the map too', map.message_view.rect.to_a == [0, 0, WIDE, HIGH] && map.message_view.z == 20_000)
check('its light too', NuriYuri::DynamicLight.create_viewport.rect.to_a == [0, 0, WIDE, HIGH])
check('a menu stands in the middle', menu.message_view.rect.to_a == [left, top, 320, 240])
check('what a screen places with numbers moves along', Viewport.create(27, 62, 272, 64, 5).rect.to_a == [27 + left, 62 + top, 272, 64])
check('a preset over the map knows the size', PFM::MapOverlay::Rays.new.resolution == [WIDE, HIGH])
$scene = map
check('on the map the edge is the edge of the picture', [Graphics.width, Graphics.height] == [WIDE, HIGH])
shot = map.snap_to_bitmap
check('a picture of the map is whole', [shot.width, shot.height] == [WIDE, HIGH])
[UI::BlurScreenshot.new(map).send(:create_snapshot), Battle::Visual.new.send(:take_snapshot)].each_with_index do |cut, i|
  check("#{%w[menu battle][i]}: the middle of the map", [cut.width, cut.height] == [320, 240] && (STANDARD_SIZE || cut.from == [[-left, -top]]))
end
$scene = menu
check('in a menu the edge is its own', [Graphics.width, Graphics.height] == [320, 240])
check('a freeze takes everything', Graphics.snap_to_bitmap == [WIDE, HIGH] && Graphics.reset_mouse_viewport == [WIDE, HIGH] && Plane.texture == [WIDE, HIGH])
begin
  World::Picture.whole { raise 'x' }
rescue RuntimeError
  check('an error inside leaves nothing behind', !World::Picture.whole?)
end

# ---- PSDK's own player and map --------------------------------------------------------------------------------------------------------------------
$scene = map
tile = 128
pixels = tile / 16
tiles_x = (WIDE / 16.0).ceil
tiles_y = (HIGH / 16.0).ceil
$ground[1] = Array.new(60) { '.' * 80 }
$game_data = { event_placements__id: [], event_placements: {} }
$data_system = Struct.new(:switches, :variables).new([''], [''])
gs = PFM::GameState.allocate
[PFM::GameState::ON_PLAYER_INITIALIZE, PFM::GameState::ON_EXPAND_GLOBAL_VARIABLES].each { |list| list.each_value { |block| gs.instance_exec(&block) } }
PFM.define_singleton_method(:game_state) { gs }
$game_temp = Struct.new(:message_window_showing, :player_transferring).new(false, false)
$game_system = Struct.new(:menu_disabled, :map_interpreter).new(false, Struct.new(:running?).new(false))
$game_screen = Object.new
$wild_battle = WildBattle.new(0)
$game_map = Game_Map.new
$game_map.setup(1)
$game_player = Game_Player.new
$game_player.set_appearance('hero')
$game_player.moveto(40, 30)
x = ($game_player.real_x - $game_map.display_x) / pixels + 8
y = ($game_player.real_y - $game_map.display_y) / pixels + 8
check("the player stands in the middle (#{x}, #{y})", x == WIDE / 2 && (y - HIGH / 2).abs <= 1)
drawn = Configs.display.tilemap_settings.tilemap_size
check('tiles are drawn to every edge, also between two steps', (drawn.x - 1) * 16 >= WIDE + 16 - 1 && (drawn.y - 1) * 16 >= HIGH + 16 - 1)
check('"can be seen" goes to the edge', (0...tiles_x).all? { |i| World::Places.on_screen?($game_map.display_x / tile + i, 30) } &&
                                        (0...tiles_y).all? { |i| World::Places.on_screen?(40, $game_map.display_y / tile + i) })
$game_map.instance_variable_set(:@maplinker_disabled, true)
[[0, 0], [79, 0], [0, 59], [79, 59]].each do |corner|
  $game_player.moveto(*corner)
  sx = $game_map.display_x / pixels
  sy = $game_map.display_y / pixels
  check("in the corner #{corner} the map ends at the edge (#{sx}, #{sy})", sx >= 0 && sy >= 0 && sx + WIDE <= 80 * 16 && sy + HIGH <= 60 * 16)
end
unless STANDARD_SIZE
  $ground[2] = Array.new(10) { '.' * 12 }
  $game_switches[Yuki::Sw::MapLinkerDisabled] = true
  $game_map.setup(2)
  $game_player.moveto(3, 4)
  at = [$game_map.display_x / pixels, $game_map.display_y / pixels]
  wanted = [(12 * 16 - tiles_x * 16) / 2, (10 * 16 - tiles_y * 16) / 2]
  check("a room smaller than the picture stands in the middle (#{at})", at == wanted)
  %i[scroll_down scroll_right scroll_up scroll_left].each { |way| $game_map.send(way, 16) }
  check('and stays there while one walks', [$game_map.display_x / pixels, $game_map.display_y / pixels] == wanted)
  $game_map.scroll_to_tiles(1, 1, 1)
  camera = World::Stage.const_get(:Camera) rescue nil
  scene_view = camera && (camera.respond_to?(:center, true) ? camera : camera.allocate).send(:center, 3 * tile, 4 * tile)
  check('a scene looks at it in the same way', scene_view == [$game_map.display_x, $game_map.display_y])
end
half = (WIDE / 32.0).ceil
check('people of a joined map are there before they are seen', Yuki::MapLinker::OFFSET_X >= half && Yuki::MapLinker::OFFSET_Y >= (HIGH / 32.0).floor - 1)
puts "#{$fails} failed"
exit($fails.zero? ? 0 : 1)
