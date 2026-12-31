# Headless test of the speed check (F8 in debug mode): steps, walkers, cleanup, the report. Timing on a real PC is what it
# measures; here only that it works. PSDK's own Game_Character, Game_Event and Game_Map (engine_harness.rb).
# Usage: ruby world_speed_check_test.rb <PSDK scripts folder> <empty work folder>
HARNESS_DIR = ARGV[0]
REAL_ENGINE = true
require_relative 'event_harness'

Dir.chdir(ARGV[1])
# What the check touches of PSDK's graphics and input, recorded
module Input
  module Keyboard
    F8 = 8
    class << self
      attr_accessor :down
      def press?(key) = key == F8 && down
    end
  end
end
module Graphics
  def self.width = 320
  def self.height = 240
  def self.frame_rate = 60
end
class Viewport
  attr_reader :disposed
  def initialize(*) = (@disposed = false)
  def dispose = (@disposed = true)
end
class Text
  attr_accessor :text
  attr_reader :disposed
  def initialize(*) = (@disposed = false)
  def dispose = (@disposed = true)
end
class Sprite_Character
  attr_accessor :character
  attr_reader :disposed
  def initialize(_viewport, character) = (@character = character)
  def dispose = (@disposed = true)
end
class Spriteset
  def initialize = (@character_sprites = [Sprite_Character.new(nil, $game_player)])
  def sprites = @character_sprites
end
class Scene_Map
  attr_reader :spriteset
  def initialize = (@spriteset = Spriteset.new)
  def update
    $game_map.update
    World::Paths.new_frame if World::Paths.respond_to?(:new_frame)
    World::Routines.frame
  end
end
module Pathfinding
  def self.add_request(character, target, *) = (@requests ||= []) << [character, target]
  def self.remove_request(*) = nil
  def self.requests = @requests || []
end
$debug = true
class Object
  private

  def debug? = $debug
end
Kernel.load(File.join(HARNESS_DIR, '4_Systems_890_Speed_Check.rb'))

$game_data = { event_placements__id: [], event_placements: {} }
$data_system = Struct.new(:switches, :variables).new([''], [''])
gs = PFM::GameState.allocate
PFM::GameState::ON_PLAYER_INITIALIZE.each_value { |b| gs.instance_exec(&b) }
PFM::GameState::ON_EXPAND_GLOBAL_VARIABLES.each_value { |b| gs.instance_exec(&b) }
PFM.define_singleton_method(:game_state) { gs }
$game_temp = Game_Temp.new rescue $game_temp = Struct.new(:message_window_showing, :player_transferring).new(false, false)
$game_system = Game_System.new rescue nil
$game_system ||= Struct.new(:menu_disabled, :map_interpreter).new(false, Struct.new(:running?).new(false))
$game_screen = Object.new
$wild_battle = WildBattle.new(0)
$ground[20] = Array.new(30) { |y| y == 10 ? "#{'#' * 39}." : '.' * 40 }
$game_map = Game_Map.new
$game_map.setup(20)
$game_player = Game_Player.new
$game_player.set_appearance('hero')
$game_player.moveto(20, 20)
scene = Scene_Map.new
$scene = scene
now = 0.0
SpeedCheck.clock = -> { now }
# One frame: the game's work (scene update, timed by the check itself), then the screen
frame = lambda do |f8: false|
  Input::Keyboard.down = f8
  scene.update
  now += 1.0 / 60
end

frame.call
check('nothing happens without F8', !SpeedCheck.running?)
$debug = false
frame.call(f8: true)
frame.call
check('F8 does nothing outside debug mode', !SpeedCheck.running?)
$debug = true
frame.call(f8: true)
check('F8 starts it: menu off, trainers do not look, the step shows', SpeedCheck.running? && $game_system.menu_disabled && $game_switches[Yuki::Sw::Env_Detection] &&
      SpeedCheck.instance_variable_get(:@text).text.start_with?('Speed check 1/11'))
frame.call(f8: true)
check('holding F8 does not stop it', SpeedCheck.running?)
steps = []
count = []
until !SpeedCheck.running? || steps.size > 20
  frame.call
  index = SpeedCheck.instance_variable_get(:@index)
  if steps.last != index
    steps << index
    count << SpeedCheck.walkers.size
  end
  if index == 3 && !$checked_spread
    $checked_spread = true
    walkers = SpeedCheck.walkers
    check('200 walkers on walkable tiles, never on walls or on each other, with sprites, walking at random', walkers.size == 200 &&
          walkers.none? { |e| e.y == 10 && e.x < 39 } && walkers.map { |e| [e.x, e.y] }.uniq.size == 200 &&
          scene.spriteset.sprites.size == 201 && walkers.all? { |e| e.instance_variable_get(:@move_type) == 1 })
  end
  if index == 4 && !$checked_near
    $checked_near = true
    check('on screen: the others went first, the new ones are around the player', SpeedCheck.walkers.size == 25 && scene.spriteset.sprites.size == 26 &&
          SpeedCheck.walkers.all? { |e| (e.x - 20).abs <= 9 && (e.y - 20).abs <= 6 })
  end
  # people as Studio places them (H3.1, H3.4)
  if index == 7
    $on_rounds ||= SpeedCheck.walkers.to_h { |e| [e, []] }
    $on_rounds.each { |e, way| way << [e.x, e.y] }
  elsif index == 9 then $strolls = ($strolls || []) | SpeedCheck.walkers.map { |e| [e.x, e.y] }
  end
end
check('eleven steps, then it ends by itself', steps == (0..10).to_a && count == [0, 50, 100, 200, 25, 25, 50, 100, 100, 25, 50])
check('a hundred on rounds: their own people of World::Routines, who all go from stop to stop', $on_rounds.size == 100 && $on_rounds.count { |e, way| e.is_a?(World::PlacedEvent) && way.uniq.size > 5 } > 90 && $on_rounds.values.flatten(1).none? { |x, y| y == 10 && x < 39 })
check('in a crowd on the screen: they stroll there', $strolls.size > 40)
check('nobody of them is left in World::Routines', World::Routines.people.empty?)
check('afterwards: walkers and their sprites gone, menu and trainers as before, text gone',
      $game_map.events.keys.none? { |id| id >= SpeedCheck::FIRST_ID } && scene.spriteset.sprites.size == 1 && !$game_system.menu_disabled &&
      !$game_switches[Yuki::Sw::Env_Detection] && SpeedCheck.instance_variable_get(:@text).nil?)
report = File.read('speed_check.txt')
check('the report: map, size, a line per step with fps, slowest frames and game work', report.include?('Map 20: 40 x 30 tiles') &&
      report.lines.grep(/fps \| frame/).size == 11 && report.include?('200 walking, whole map') && report =~ /60\.0 fps \| frame  16\.7 ms/ && report =~ /game work +\d+\.\d\d ms/)
SpeedCheck.results.each { |r| puts "  #{SpeedCheck.send(:line, r)}" }

# a slow frame is seen as stutter
frame.call(f8: true)
frame.call
200.times { frame.call }
5.times { now += 0.2; frame.call }
100.times { frame.call }
frame.call(f8: true)
check('F8 stops it at once; the report says so', !SpeedCheck.running? && File.read('speed_check.txt').include?('stopped with F8, incomplete'))
check('slow frames show in "slowest 1 %"', SpeedCheck.results.first && SpeedCheck.send(:line, SpeedCheck.results.first) =~ /slowest 1% +2\d\d\.\d ms/)

$game_map.setup(20)
frame.call
frame.call(f8: true)
frame.call
$game_map.instance_variable_set(:@map_id, 21)
frame.call
check('leaving the map stops it and cleans up', !SpeedCheck.running? && File.read('speed_check.txt').include?('left the map') && !$game_system.menu_disabled)
puts "#{$fails} failure(s)"
exit($fails.zero? ? 0 : 1)
