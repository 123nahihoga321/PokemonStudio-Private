# All of PSDK's scripts without a window: every file of script_index.txt, in its order, over the drawing library's own description (LiteRGSS.rb has every class and
# attribute, and draws nothing). For what the small harnesses cannot carry: real battles, real screens. It begins in an empty folder of its own.
# Usage: SCRIPTS = <PSDK scripts folder>; require_relative 'whole_game'. Give SIZE ("480x270") for another picture. Then write_studio and begin_game.
require 'json'
require 'yaml'
require 'zlib'
require 'socket'
require 'fileutils'
require 'tmpdir'
warn "Tested with Ruby #{RUBY_VERSION}; the game runs 3.0" unless RUBY_VERSION.start_with?('3.0')
Fiber.undef_method(:alive?) if Fiber.method_defined?(:alive?)
$fails = 0
def check(label, ok) = (puts "#{ok ? 'PASS' : 'FAIL'} #{label}"; $fails += 1 unless ok)
WORK = Dir.mktmpdir('whole_game')
at_exit { FileUtils.rm_rf(WORK) }
Dir.chdir(WORK)
FileUtils.mkdir_p(%w[Data/configs Data/Studio Saves])
PSDK_PLATFORM = :linux
PSDK_VERSION = 6719
$LOAD_PATH.unshift(File.join(SCRIPTS, 'tools'))
module OpenSSL; module SSL; class SSLSocket; end; class SSLContext; end; end; end # nothing goes online here
module Net; class HTTP; end; end
SIZE = (ENV['SIZE'] || '320x240').split('x').map(&:to_i) unless defined?(SIZE)
File.write('Data/configs/display_config.json', JSON.dump(
  { klass: 'Configs::Project::Display', gameResolution: { x: SIZE[0], y: SIZE[1] }, windowScale: 2, isFullscreen: false, isPlayerAlwaysCentered: false,
    tilemapSettings: { tilemapClass: 'Yuki::Tilemap16px', tilemapSize: { x: 22, y: 17 }, autotileIdleFrameCount: 6, characterTileZoom: 0.5, characterSpriteZoom: 0.5,
                       center: { x: 1216, y: 896 }, maplinkerOffset: { x: 10, y: 7 }, isOldMaplinker: false } }
))
File.write('Data/configs/settings_config.json', JSON.dump({ klass: 'Configs::Project::Settings', pokemonMaxLevel: 100, isAlwaysUseForm0ForEvolution: false, isUseForm0WhenNoEvolutionData: true, maxBagItemCount: 99 }))
%w[PSP_MTAT PSP_MTAU PSP_MAA PSP_AAT].each { |name| File.binwrite("Data/#{name}.dat", Marshal.dump({})) }
def load_data(file) = Marshal.load(File.binread(file))
def save_data(data, file) = File.binwrite(file, Marshal.dump(data))
module Kernel; def _utf8(text) = text.to_s.dup.force_encoding('utf-8'); def _utf8!(text) = text; end
$errors = []
def log_error(*text) = $errors << text.join
%i[log_info log_debug log_data].each { |name| define_method(name) { |*| nil } }
Kernel.load(File.join(SCRIPTS, 'tools/PARGV.rb'))
Kernel.load(File.join(SCRIPTS, 'tools/GameLoader/31_ruby_dependencies.rb'))
# the library's description is a document: some of its lines are no Ruby
library = File.read(File.join(SCRIPTS, 'LiteRGSS.rb'), encoding: 'utf-8').gsub(/^ attribute of the texts.*$/, '').gsub(/^(\s+[A-Z]\w* = ).*sf::.*$/) { "#{$1}0" }
begin
  eval(library, TOPLEVEL_BINDING, 'LiteRGSS.rb')
rescue SyntaxError
  raise
rescue Exception => e # rubocop:disable Lint/RescueException
  lines = library.lines
  lines[e.backtrace.first[/:(\d+)/, 1].to_i - 1] = "\n"
  library = lines.join
  retry
end
%w[Color Tone Rect Viewport Sprite Text Window Shape Shader Bitmap Texture Image Plane Font BlendMode SpriteMap].each { |name| Object.send(:remove_const, name) if Object.const_defined?(name, false) }
$not_loaded = []
File.readlines(File.join(SCRIPTS, 'script_index.txt')).map { |line| line.strip.sub('pokemonsdk/scripts/', '') }.each do |file|
  eval(File.read(File.join(SCRIPTS, file), encoding: 'utf-8').delete("\r"), TOPLEVEL_BINDING, file)
rescue Exception => e # rubocop:disable Lint/RescueException
  $not_loaded << "#{file}: #{e.class} #{e.message[0, 200]} @ #{e.backtrace.first(2).join(' < ')}"
end
check("every script of PSDK loads#{$not_loaded.empty? ? '' : ": #{$not_loaded.first}"}", $not_loaded.empty?)

# ---- what is drawn: nothing, but it keeps what it was told ---------------------------------------------------------------------------------------
module Told
  def set_position(x, y) = (self.x = x; self.y = y; self)
  def set_origin(ox, oy) = (self.ox = ox; self.oy = oy; self)
  def set_size(width, height) = (self.width = width; self.height = height; self)
  def dispose = (@gone = true)
  def disposed? = @gone == true
end
module LiteRGSS
  class Shader; def initialize(*) = nil; def self.load_to_string(*) = ''; end
  class Rect
    attr_accessor :x, :y, :width, :height
    def initialize(x = 0, y = 0, width = 1, height = 1) = set(x, y, width, height)
    def set(x = nil, y = nil, width = nil, height = nil) = (@x = x || @x; @y = y || @y; @width = width || @width; @height = height || @height; self)
  end
  class Color; attr_accessor :red, :green, :blue, :alpha; def initialize(*all) = (@red, @green, @blue, @alpha = all); end
  class Tone; attr_accessor :red, :green, :blue, :gray; def initialize(*all) = (@red, @green, @blue, @gray = all); end
  class Bitmap; def initialize(*) = nil; def width = 32; def height = 32; def rect = Rect.new(0, 0, 32, 32); def dispose = nil; def disposed? = false; end
  class Image; def initialize(*) = nil; def width = 32; def height = 32; def dispose = nil; end
  class Viewport
    prepend Told
    attr_reader :rect
    attr_accessor :ox, :oy, :z, :visible
    def initialize(_window, x = 0, y = 0, width = 320, height = 240) = (@rect = Rect.new(x, y, width, height); @visible = true)
    def sort_z = nil
    def snap_to_bitmap = Bitmap.new
  end
  class Drawable; def initialize(viewport = nil, *) = (@viewport = viewport; @visible = true; @x = @y = @z = @ox = @oy = 0); attr_reader :viewport; end
  class Sprite
    prepend Told
    attr_accessor :bitmap, :src_rect, :width, :height, :visible, :x, :y, :z, :ox, :oy
    def initialize(viewport = nil, *) = (super; @src_rect = Rect.new)
    def width = @width || 32
    def height = @height || 32
    def rect = Rect.new(x, y, 32, 32)
  end
  class Shape
    prepend Told
    attr_accessor :width, :height, :visible, :x, :y, :z, :ox, :oy, :color
    def initialize(viewport, type, *size) = (super(viewport); @type = type; @width, @height = size)
    def set_point(*) = nil
  end
  class Window
    prepend Told
    attr_accessor :width, :height, :visible, :x, :y, :z, :ox, :oy, :windowskin, :window_builder, :cursor_rect, :cursorskin
    def initialize(viewport) = (super; @cursor_rect = Rect.new)
    def lock = nil
    def unlock = nil
    def rect = Rect.new(x, y, width, height)
  end
  class Text
    prepend Told
    LETTER = 6 # pixels of a letter: about what the game's font takes
    attr_accessor :text, :width, :height, :visible, :x, :y, :z, :ox, :oy, :align
    def initialize(_font, viewport, x, y, width, height, text, align = 0, *) = (super(viewport); @x = x; @y = y; @width = width; @height = height; @text = text.to_s; @align = align)
    def text_width(text) = text.to_s.length * LETTER
    def real_width = text_width(@text)
    def load_color(*) = self
    def draw_shadow=(value); end
    def fill_color=(value); end
    def outline_color=(value); end
  end
end
Viewport::CONFIGS[:main] = { x: 0, y: 0, width: 320, height: 240 } # PSDK's own; a larger picture leaves its screens as they are
$texts = {}
class Object
  private

  def text_get(file, id) = $texts.dig(file, id) || "#{file}:#{id}"
  def ext_text(file, id) = $texts.dig(file, id) || "#{file}:#{id}"
  def parse_text(file, id, *) = text_get(file, id)
end
Studio::Text.define_singleton_method(:get) { |file, id| $texts.dig(file, id) || "#{file}:#{id}" }
Studio::Text.define_singleton_method(:load) { |*| nil }
module RPG
  module Cache
    singleton_methods(false).each { |name| define_singleton_method(name) { |*| name.to_s.end_with?('?', 'exist') ? true : Bitmap.new } }
  end
end
%i[se_play me_play bgm_play bgs_play bgm_stop bgs_stop cry_play music_volume= sfx_volume= driver].each { |name| Audio.define_singleton_method(name) { |*, **| nil } }

class UI::PokemonFaceSprite; def data=(_pokemon); end; end # pictures of Pokémon are looked for as files
class GamePlay::Base; private def message_initialize(*) = @message_window = nil; end # screens are read by the tests, nobody talks in them

# ---- a small world -------------------------------------------------------------------------------------------------------------------------------
def put(path, data) = (FileUtils.mkdir_p(File.dirname("Data/Studio/#{path}")); File.write("Data/Studio/#{path}.json", JSON.dump(data)))

# @param stats [Array<Integer>] hp, atk, dfe, spd, ats, dfs
def creature(id, name, stats, evolutions: [], moves: %w[tackle])
  $texts[0] ||= {}
  $texts[0][id] = name.capitalize
  hp, atk, dfe, spd, ats, dfs = stats
  moves = moves.map { |move| { klass: 'LevelLearnableMove', move: move, level: 1 } }
  form = { form: 0, formTextId: { name: 0, description: 0 }, height: 1, weight: 1, type1: 'normal', type2: '__undef__', baseHp: hp, baseAtk: atk, baseDfe: dfe, baseSpd: spd,
           baseAts: ats, baseDfs: dfs, evHp: 0, evAtk: 0, evDfe: 0, evSpd: 0, evAts: 0, evDfs: 0, evolutions: evolutions, experienceType: 0, baseExperience: 10, baseLoyalty: 70,
           catchRate: 255, femaleRate: 50, breedGroups: [1, 1], hatchSteps: 100, babyDbSymbol: name, babyForm: 0, itemHeld: [], abilities: %w[none none none], frontOffsetY: 0,
           moveSet: moves, resources: { icon: '1', front: '1', back: '1', cry: '1', character: '1', hasFemale: false } }
  put("pokemon/#{name}", { klass: 'Specie', id: id, dbSymbol: name, forms: [form] })
end

def move(id, name, power, engine: 's_basic')
  put("moves/#{name}", { klass: 'Move', id: id, dbSymbol: name, mapUse: 0, battleEngineMethod: engine, type: 'normal', power: power, accuracy: 100, pp: 40, category: 'physical',
                         movecriticalRate: 0, priority: 0, isDirect: true, isBlocable: false, battleEngineAimedTarget: 'adjacent_pokemon', battleStageMod: [], moveStatus: [], effectChance: 0 })
end

# What every project has; the tests add their own on top of it
def write_studio
  put('types/normal', { klass: 'Type', id: 1, dbSymbol: 'normal', textId: 0, damageTo: [] })
  put('abilities/none', { klass: 'Ability', id: 1, dbSymbol: 'none', textId: 0 })
  put('natures/hardy', { klass: 'Nature', id: 0, dbSymbol: 'hardy', stats: { atk: 100, dfe: 100, ats: 100, dfs: 100, spd: 100 }, flavors: { liked: 'none', disliked: 'none' } })
  put('items/none', { klass: 'Item', id: 0, dbSymbol: '__undef__', icon: '1', price: 0, socket: 0, position: 0, isBattleUsable: false, isMapUsable: false, isLimited: false, isHoldable: false, flingPower: 0 })
  put('trainerClasses/any', { klass: 'TrainerClass', id: 0, dbSymbol: 'any' })
  %w[poke_ball heal_ball friend_ball].each_with_index do |name, i|
    put("items/#{name}", { klass: 'BallItem', id: i + 1, dbSymbol: name, icon: '1', price: 1, socket: 1, position: 0, isBattleUsable: true, isMapUsable: false, isLimited: true, isHoldable: true,
                           flingPower: 0, spriteFilename: 'ball', catchRate: 255, color: { red: 0, green: 0, blue: 0, alpha: 0 } })
  end
end

def begin_game
  known = Dir['Data/Studio/pokemon/*.json'].map { |file| { dbSymbol: File.basename(file, '.json'), form: 0 } }
  put('dex/national', { klass: 'Dex', id: 0, dbSymbol: 'national', startId: 1, csv: { csvFileId: 63, csvTextIndex: 0 }, creatures: known })
  put('zones/here', { klass: 'Zone', id: 0, dbSymbol: 'zone_0', maps: [1], worldmaps: [], panelId: 1, warp: { x: nil, y: nil }, position: { x: nil, y: nil }, isFlyAllowed: false, isWarpDisallowed: false,
                      forcedWeather: nil, wildGroups: [] })
  %w[quests zones trainers dex groups worldmaps maplinks textInfo worldStates characters conversations events eventPlacements characterTypes shops].each { |name| FileUtils.mkdir_p("Data/Studio/#{name}") }
  ScriptLoader.define_singleton_method(:load_tool) { |name| Kernel.load(File.join(SCRIPTS, 'tools', "#{name}.rb")) }
  ScriptLoader.load_tool('Studio2PSDK')
  $stdout, kept = StringIO.new, $stdout
  begin
    Studio2PSDK.convert
  ensure
    $stdout = kept
  end
  $data_system = Struct.new(:switches, :variables, :party_members, :start_map_id).new([], [], [], 1)
  FileUtils.mkdir_p('Data/PSDK')
  save_data([], 'Data/PSDK/SystemTags.rxdata')
  __game_data
  Graphics.instance_variable_set(:@window, Struct.new(:settings).new([]))
  $tester = true # as the fork's own test starts do: no first map
  PFM.game_state = PFM::GameState.new(false, 'en')
  $tester = nil
  $env = PFM.game_state.env
  $game_system.battle_bgm = RPG::AudioFile.new('music', 100, 100)
end

# ---- PSDK's battle, without its picture ------------------------------------------------------------------------------------------------------------
# Whatever the battle wants to show: it is done at once
class Silent
  attr_reader :shown
  def initialize(answers = {}) = (@answers = answers; @shown = [])
  def method_missing(name, *args)
    return false if name == :locking?
    return true if %i[done? visible].include?(name)
    return (yield; self) if name == :lock && block_given?

    @shown << name if name.to_s.start_with?('show_')
    answer = @answers[name]
    return answer.respond_to?(:call) ? answer.call(*args) : answer if @answers.key?(name)

    return self
  end
  # PSDK's bar of health is what takes the health away
  def show_hp_animations(targets, hps, *) = (targets.zip(hps) { |target, hp| target.hp = (target.hp + hp).clamp(0, target.max_hp) }; yield if block_given?)
  def respond_to_missing?(name, *) = !name.to_s.start_with?('to_')
end

module Battle
  # The turns are given as a list of blocks; each returns what the player does (actions), or nil when it did something itself (caught one, fled)
  class Rehearsal < Scene
    attr_reader :said
    attr_writer :answers
    def self.of(info, *turns, **answers)
      battle = allocate
      battle.answers = answers
      battle.instance_variable_set(:@turns, turns)
      battle.send(:initialize, info)
      return battle
    end

    def play
      $scene = self
      @running = true
      @next_update = :show_enter_event
      1000.times do
        break unless @running

        send(@next_update)
      end
      raise 'the battle does not end' if @running

      $scene = nil
      return self
    end
    def display_message_and_wait(text = '', *) = ((@said ||= []) << text; 0)
    def display_message(text = '', *) = ((@said ||= []) << text; 0)
    def message_window = @message_window

    private

    def message_initialize(*) = @message_window = Silent.new # a battle asks it for its place

    def create_visual = Silent.new(@answers)
    def return_to_last_scene = @running = false
    def player_action_choice
      return @next_update = :battle_end unless can_player_make_another_action_choice?

      turn = @turns.shift or raise 'no turn left'
      actions = turn.call(self)
      return if @next_update == :battle_end

      @player_actions = Array(actions)
      @next_update = :trigger_all_AI
    end
  end
end
