# What the tests of scenes and of people who come along share (H5.1, H5.2): PSDK's own characters, player and map on small text maps
# (engine_harness.rb), the real interpreter, blocks of scenes, a new game, frames, maps that change as Scene_Map changes them.
# The message only takes time and turns the player as PSDK's does. Expects HARNESS_DIR and ARGV[1], an empty work folder.
REAL_ENGINE = true
SpriteOf = Struct.new(:viewport, :character) { def dispose = $disposed = $disposed.to_i + 1; def update = @seen = [character.x, character.y]; attr_reader :seen }
Sprite_Character = SpriteOf
class Scene_Map
  RMXP_WILD_BATTLE_GROUPS = [1, 30].freeze
  attr_reader :spriteset
  def initialize = (@spriteset = Struct.new(:x).new; @spriteset.instance_variable_set(:@character_sprites, []); @spriteset.instance_variable_set(:@viewport1, :viewport))
  def sprites = @spriteset.instance_variable_get(:@character_sprites)
  def update = update_map_logic
  private

  def update_map_logic
    $game_map.update
    $game_system.map_interpreter.update
    $game_player.update
  end
end
require_relative 'event_harness'
Dir.chdir(ARGV[1])
class FakeScreen
  def tone = @tone ||= Tone.new(0, 0, 0, 0)
  def start_tone_change(tone, _frames) = @tone = tone
end
module Yuki; module TJN; def self.current_tone = Tone.new(0, 0, 0, 0); end; end
class FakeQuests; def verdia_state?(*) = false; def active_quests = {}; def add_item(*) = nil; end
module Game_Map_Sizes; end
Game_Map.const_set(:NUM_TILE_VIEW_X, 20) unless Game_Map.const_defined?(:NUM_TILE_VIEW_X)
Game_Map.const_set(:NUM_TILE_VIEW_Y, 15) unless Game_Map.const_defined?(:NUM_TILE_VIEW_Y)
module Studio2PSDK; class << self; def each_data_quest = [].each; end; end
class Interpreter
  LINE = 40 # frames a box is open
  def message(text, _cancel = 0, *choices)
    $game_player.look_to(@event_id) unless $game_switches[Yuki::Sw::MSG_Noturn]
    $said << text
    $facing << $game_player.direction
    LINE.times { Fiber.yield(false) }
    choices.empty? ? 0 : ($answers.shift || 0)
  end
end
$facing = []

%w[worldStates events eventPlacements characters characterTypes conversations].each { |d| FileUtils.mkdir_p("Data/Studio/#{d}") }
def put(path, hash) = File.write("Data/Studio/#{path}.json", JSON.generate(hash))
def is(uid, value = true) = { kind: 'state', uid: uid, op: 'is', value: value }
def set(uid, value = true) = { kind: 'set_state', uid: uid, value: value }
$id = 0
def block(kind, **more) = { id: "b#{$id += 1}", kind: kind }.merge(more)
def say(text = 1) = block('line', speaker: { type: 'narrator' }, text: text)
def at(x, y, map = 12, **more) = { kind: 'place', at: { map: map, x: x, y: y, direction: 0, door: 0, spot: '' }.merge(more) }
def by(who, side = 'any') = { kind: 'person', who: who, side: side }
def walk(who, to, **more) = block('walk', who: who, to: to, pace: 'walk', wait: true, **more)
def turn(who, look, **more) = block('turn', who: who, look: look, **more)
def appear(who, to, **more) = block('person', do: 'appear', who: who, to: to, direction: 0, seconds: 0, **more)
def leave(who, **more) = block('person', do: 'disappear', who: who, seconds: 0, **more)
def camera(what, to = nil, **more) = block('camera', do: what, to: to, seconds: 1, soft: true, wait: true, **more)
def flags(uid) = { uid: uid, key: "flag#{uid}", type: 'flag', scope: 'global', switchId: 100 + uid, default: false }
OUT = { kind: 'out' }.freeze

def compile
  Studio2PSDK.instance_variable_set(:@data, { creatures__id: [], items__id: [], moves__id: [], natures__id: [] })
  log = capture { Studio2PSDK.convert }
  $game_data = Marshal.load(File.binread('Data/Studio/psdk.dat'))
  log
end
class Object
  private

  def data_creature_form(*) = Struct.new(:resources).new(Struct.new(:character, :character_shiny).new('241', '241s'))
end

def new_game
  [World::Registry, World::Events, World::Memory, World::Lines, World::Places, World::Jobs].each(&:reset!)
  World::Signals.clear
  $data_system = Struct.new(:switches, :variables).new([''], [''])
  gs = PFM::GameState.allocate
  PFM::GameState::ON_PLAYER_INITIALIZE.each_value { |b| gs.instance_exec(&b) }
  PFM::GameState::ON_EXPAND_GLOBAL_VARIABLES.each_value { |b| gs.instance_exec(&b) }
  gs.define_singleton_method(:alive?) { true }
  gs.define_singleton_method(:increase_steps) { $steps = $steps.to_i + 1 }
  PFM.define_singleton_method(:game_state) { gs }
  $options = PFM::Options.new
  $game_temp = FakeTemp.new
  $game_system = FakeSystem.new
  $game_screen = FakeScreen.new
  $wild_battle = WildBattle.new(0)
  $data_common_events = []
  $quests = FakeQuests.new
  $scene = Scene_Map.new
  $game_map = Game_Map.new
  $game_player = nil
  $game_player = Game_Player.new
  $game_player.set_appearance('red')
  $game_player.instance_variable_set(:@state, :walking)
end
def frame
  $scene.update
  $game_temp.transition_processing = false
  return unless $game_temp.player_transferring

  # as Scene_Map#transfer_player does
  Scheduler.start(:on_warp_start)
  $game_player.reset_follower
  if $game_map.map_id != $game_temp.player_new_map_id
    $game_player.x = $game_temp.player_new_x
    $game_player.y = $game_temp.player_new_y
    $game_map.setup($game_temp.player_new_map_id)
  end
  $game_temp.player_transferring = false
  $game_player.moveto($game_temp.player_new_x, $game_temp.player_new_y)
  $game_player.direction = $game_temp.player_new_direction if $game_temp.player_new_direction.positive?
  $game_map.update
  Scheduler.start(:on_warp_end)
end
def frames(count) = count.times { frame }
def enter(x, y, direction = 2, map = 12)
  capture do
    new_game
    $game_player.x = x # PSDK knows the tile before the map is there
    $game_player.y = y
    $game_map.setup(map)
    $game_player.moveto(x, y)
  end
  $game_player.direction = direction
  $said.clear
  $facing.clear
  capture { frames(3) }
end
# Plays a scene to its end; the block is asked every frame
# @return [Integer] frames it took (-1: it did not end)
def play(name, event = 0, limit = 6000)
  $game_system.map_interpreter.setup([World::Events.command(9301, [name]), World::Events.command(0, [])], event)
  count = 0
  $log = capture do
    while $game_system.map_interpreter.running? && count < limit
      frame
      yield if block_given?
      count += 1
    end
  end
  count >= limit ? -1 : count
end
def who(name) = $game_map.events.each_value.find { |e| e.is_a?(World::PlacedEvent) && e.world_event.character == name.to_sym && !e.away }
def spot(one) = one && [one.x, one.y]
def extras = $game_map.events.each_value.select { |e| e.id >= World::Stage::EXTRA_ID }
def clean? = !World::Stage.active? && $game_map.events.each_value.none?(&:world_actor) && $game_player.world_actor.nil? && $game_map.events.each_value.none?(&:moving?)

