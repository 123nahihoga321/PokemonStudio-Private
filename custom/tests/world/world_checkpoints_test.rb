# Headless tests of checkpoints and "Play from here" (Habitat H4.1): a start written by Studio is applied to a new game or to a
# kept moment, nothing is lived through, the game agrees with Studio's facts, test plays never touch real saves, F9 keeps a moment.
# facts of H4.3 too. PSDK's own Save, Trainer, Environment (weather), Quests, Bag, Game_Map (save hooks), Game_Player and GameState code.
# Usage: ruby world_checkpoints_test.rb <PSDK scripts folder> <empty work folder> [bench] [Studio export folder]
require 'benchmark'
require 'fileutils'
HARNESS_DIR = ARGV[0]
REAL_ENGINE = true
class Scene_Map
  Informer = Struct.new(:list) { def inform_quest(name, status) = list << [name, status] }
  attr_reader :said
  def spriteset = $banners
  def update = $game_map.update
  def delay_display_call(*args) = (@said ||= []) << args
  def update_map_logic = nil
  private :update_map_logic
end
$banners = Scene_Map::Informer.new([])
class Scene_Title
  attr_accessor :visible
  attr_reader :usual
  def all_data_loaded? = true
  def play = action_play_game
  private
  def action_play_game = @usual = true
end
module Audio; def self.bgm_stop = nil; def self.method_missing(*) = nil; end
require_relative 'event_harness'

# ---- more of PSDK's real code -----------------------------------------------------------------------------------------------
block = lambda do |file, start_at|
  lines = PsdkLoader.read(HARNESS_DIR, file)
  start = lines.index { |l| l.start_with?(start_at) } or raise "#{start_at} not found"
  indent = lines[start][/\A */]
  lines[start..(start...lines.size).find { |i| lines[i] == "#{indent}end\n" }].join
end
module Configs
  SaveSettings = Struct.new(:save_header, :save_key, :base_filename, :maximum_save_count) { def single_save? = maximum_save_count == 1 }
  def self.save_config = (@save_config ||= SaveSettings.new('PKPRT', 123, 'Saves/Pokemon_Party', 4))
  Infos = Struct.new(:game_title, :game_version)
  def self.infos = (@infos ||= Infos.new('Test', 256))
  Language = Struct.new(:default_language_code, :choosable_language_code)
  def self.language = (@language ||= Language.new('en', %w[en fr]))
end
module PARGV; def self.game_opt(_) = nil; end
PSDK_VERSION = 6719
module Studio; module Text; def self.load = nil; def self.get(*) = 'Red'; end; end
eval("module PFM\n#{block.('4_Systems_104_Trainer.rb', '  class Trainer')}end\n", TOPLEVEL_BINDING)
class PFM::Trainer
  def default_male_name = 'Red'
  def default_female_name = 'Leaf'
end
eval("module PFM\n#{block.('4_Systems_202_Environment.rb', '  class Environment')}end\n", TOPLEVEL_BINDING)
eval("module Studio\n  class Group\n#{block.('3_Studio.rb', '    class Encounter')}  end\nend\n", TOPLEVEL_BINDING)
save_file = PsdkLoader.read(HARNESS_DIR, '4_Systems_106_Save_Load.rb')
from = save_file.rindex("    class << self\n")
GamePlay::Save.const_set(:MULTI_SAVE_FORMAT, '%s-%d')
GamePlay::Save.const_set(:SAVE_ROOT_PATHS, ['.'])
eval("module GamePlay\n  class Save\n#{save_file[from..(from...save_file.size).find { |i| save_file[i] == "    end\n" }].join}  end\nend\n", TOPLEVEL_BINDING)
GamePlay::Save::BEFORE_SAVE_HOOKS[:game_map] = proc do
  Game_Map::IVAR_TO_REMOVE_FROM_SAVE_FILE.each { |name| $game_map.instance_variable_set(name, nil) unless $game_map.instance_variable_defined?(name) } # the small map of the tests has fewer
  $game_map.begin_save
end
GamePlay::Save::AFTER_SAVE_HOOKS[:game_map] = proc { $game_map.end_save }
state = PsdkLoader.read(HARNESS_DIR, '4_Systems_000_General_3_GameState.rb')
part = ->(a, b) { state[state.index("    #{a}\n")...state.index("    #{b}\n")].join }
eval("module PFM\n  class GameState\n#{part.('# Create a new Pokemon Party', '# Update the processing of the repel')}#{part.('# Return the money the player has', '# Load some parameters (audio volume & text)')}" \
     "#{part.('# Add a Pokemon to the party (also update the Pokedex Informations)', '# Remove a pokemon from the party')}  end\nend\n", TOPLEVEL_BINDING)
start = (tjn = PsdkLoader.read(HARNESS_DIR, '4_Systems_003_Map_Engine.rb')).index("    TIME_SETS = " + tjn.find { |l| l.start_with?('    TIME_SETS = ') }.split('TIME_SETS = ', 2)[1])
eval("module Yuki\n  module TJN\n#{tjn[start]}    TIME = TIME_SETS[:default]\n    def self.force_update_tone(*) = nil\n    class << self\n      def update_time = nil\n    end\n  end\nend\n", TOPLEVEL_BINDING)

# ---- the rest of the game, small ----------------------------------------------------------------------------------------------
class FakeSystem
  attr_accessor :save_count, :playing_bgm, :playing_bgs, :magic_number
  def initialize = (@map_interpreter = Interpreter.new(0, true); @played = []; @save_count = 3)
  def bgs_play(_) = nil
  def bgm_play(audio) = (@played << [:bgm, audio&.name])
end
class FakeScreen
  attr_reader :weathers
  def tone = Tone.new(0, 0, 0, 0)
  def weather(type, _power, duration, psdk_weather: nil)
    (@weathers ||= []) << [psdk_weather || type, duration]
    psdk_weather ? $env.apply_weather(psdk_weather) : $env.apply_weather(0, 0)
  end
end
Actor = Struct.new(:name, :character_name, :character_hue)
class FakeParty
  attr_accessor :gold, :actors, :steps
  def initialize = (@gold = 0; @actors = [])
  def setup_starting_members = @actors = [Actor.new('Red', $actor_picture, 0)]
  def refresh = nil
end
Dex = Class.new { def method_missing(*) = nil; def respond_to_missing?(*) = true }
class FakeActors; def [](id) = (@list ||= {})[id] ||= Actor.new; end
class FakeOptions; attr_accessor :language; def initialize = (@language = 'en'); end
module PFM
  class << self; attr_accessor :game_state; end
  class Pokemon
    FORM_GENERATION = {}
    attr_reader :db_symbol, :level, :form, :extra
    def initialize(id, level, _shiny = false, _no_shiny = false, form = -1, extra = {}) = (@db_symbol = id; @level = level; @form = [form, 0].max; @extra = extra)
    def self.generate_from_hash(hash) = new(hash[:id], hash[:level], false, false, hash[:form] || -1, hash)
    def egg? = false
    def zone_id = 0
    def captured_level = @level
    def from_player? = true
    def given_name = @extra[:given_name] || @db_symbol.to_s
    def id = 25
    def hp = 9
    def max_hp = 9
    def loyalty = 70
    def skills_set = []
    def item_hold = 0
  end
  class GameState
    attr_accessor :actors, :trainer, :env, :quests, :game_system, :game_screen, :game_party, :game_map, :game_player, :game_temp, :game_actors,
                  :options, :pathfinding_requests, :tint_time_set
    def full? = @actors.size == 6
    def load_parameters = nil
    on_initialize(:actors) { @actors = [] }
    on_expand_global_variables(:actors) { $actors = @actors }
    { quests: -> { PFM::Quests.new }, bag: ->(s) { PFM::Bag.new(s) }, trainer: ->(s) { PFM::Trainer.new(s) }, env: ->(s) { PFM::Environment.new(s) },
      game_system: -> { FakeSystem.new }, game_screen: -> { FakeScreen.new }, game_party: -> { FakeParty.new }, game_map: -> { Game_Map.new },
      game_player: -> { Game_Player.new }, game_temp: -> { FakeTemp.new }, options: -> { FakeOptions.new }, pokedex: -> { Dex.new } }.then do |parts|
      parts.each do |name, make|
        on_player_initialize(name) { instance_variable_set(:"@#{name}", make.arity.zero? ? make.call : make.call(self)) }
        next if %i[pokedex].include?(name)

        on_expand_global_variables(name) { eval("$#{name} = @#{name}") }
      end
      # PSDK's order: actors' names and screen first, the world last
      ON_PLAYER_INITIALIZE.replace(%i[game_actors game_system game_screen game_party game_temp].to_h { |n| [n, ON_PLAYER_INITIALIZE[n]] }.compact.merge(ON_PLAYER_INITIALIZE))
      on_player_initialize(:game_actors) { @game_actors = FakeActors.new }
      ON_PLAYER_INITIALIZE.replace({ game_actors: ON_PLAYER_INITIALIZE[:game_actors] }.merge(ON_PLAYER_INITIALIZE))
      world = ON_EXPAND_GLOBAL_VARIABLES.delete(:world)
      ON_EXPAND_GLOBAL_VARIABLES[:world] = world
      ON_PLAYER_INITIALIZE[:trainer] = ON_PLAYER_INITIALIZE.delete(:trainer)
    end
  end
end
class PFM::GameState; attr_accessor :bag, :game_switches, :game_variables; end
class PFM::Bag; def game_state=(state); @game_state = state; end; end
module Pathfinding
  class << self
    attr_reader :calls
    def clear = (@calls ||= []) << :clear
    def load = (@calls ||= []) << :load
    def save = nil
  end
end
module Yuki; module MapLinker; def self.reset = nil; end; end
module Input; module Keyboard; F9 = 9; class << self; attr_accessor :down; def press?(key) = key == F9 && down; end; end; end
class FakeTemp; attr_accessor :message_proc, :battle_proc; end
class Game_Player; def enter_in_walking_state = @state = :walking; def set_appearance_set(set) = (@set = set; @character_name = "#{set}_m_walk"); end
class Game_Player; def refresh = @character_name = $game_party.actors[0].character_name; attr_reader :set; attr_accessor :direction; end
class Game_Map; def autoplay = $autoplayed = @map_id; attr_reader :next_setup_followers; end

ITEMS = %i[potion poke_ball old_rod].freeze
Thing = Struct.new(:id, :db_symbol, :socket, :name)
class Object
  private

  def debug? = $debug
  def text_get(file, id) = "t#{file}.#{id}"
  def data_quest(ref) = (ref.is_a?(Integer) ? __game_data[:quests__id].find { |q| q.id == ref } : __game_data[:quests][ref]) || __game_data[:quests][:__undef__]
  def each_data_quest(&block) = __game_data[:quests__id].each(&block)
  def data_item(id) = Thing.new(1, ITEMS.include?(id) ? id : :__undef__, 1, id.to_s)
  def data_creature(id) = Thing.new(1, %i[pikachu eevee].include?(id) ? id : :__undef__)
  def each_data_zone = yield(Struct.new(:id, :maps, :warp, :panel_id, :worldmaps, :is_warp_disallowed, :is_fly_allowed, :forced_weather).new(1, [12, 13], Struct.new(:x, :y).new, 0, [], false, true, nil))
  def ext_text(file, id) = $file_texts.dig(file, id) || "text#{id}"
end
module Yuki; module MapLinker; def self.linked = nil; end; end
Kernel.load(File.join(HARNESS_DIR, '4_Systems_808_World_Quests.rb')) # with the scene
Kernel.load(File.join(HARNESS_DIR, '4_Systems_812_World_Checkpoints.rb'))
Kernel.load(File.join(HARNESS_DIR, '4_Systems_816_World_Scene_Play.rb'))
Kernel.load(File.join(HARNESS_DIR, '4_Systems_818_World_Stage.rb')) # again: 808 was loaded anew behind it
Kernel.load(File.join(HARNESS_DIR, '4_Systems_819_World_Companions.rb'))
Kernel.load(File.join(HARNESS_DIR, '4_Systems_820_World_Elsewhere.rb'))

# ---- Studio data ------------------------------------------------------------------------------------------------------------
Dir.chdir(ARGV[1])
%w[quests worldStates characters conversations events eventPlacements].each { |f| FileUtils.mkdir_p("Data/Studio/#{f}") }
put = ->(path, hash) { File.write("Data/Studio/#{path}.json", JSON.generate(hash)) }
put.('worldStates/verdale', klass: 'StateGroup', id: 1, dbSymbol: 'verdale', path: '', description: '', entries: [
       { uid: 1, key: 'attack_over', type: 'flag', scope: 'global', switchId: 201, default: false },
       { uid: 2, key: 'debt', type: 'number', scope: 'global', variableId: 101, default: 0, min: 0, max: 5000 },
       { uid: 3, key: 'chapter', type: 'choice', scope: 'global', variableId: 102, default: 0, choices: %w[one two three] },
       { uid: 4, key: 'trust', type: 'number', scope: 'character', default: 50, min: 0, max: 100 },
       { uid: 5, key: 'nick', type: 'text', scope: 'global', default: '' },
       { uid: 6, key: 'opened', type: 'flag', scope: 'event', default: false },
       { uid: 7, key: 'reward_seen', type: 'flag', scope: 'global', switchId: 202, default: false }
     ])
flag = ->(uid) { { kind: 'state', uid: uid, op: 'is', value: true } }
goal = lambda do |key, stage, track, effects = []|
  { objectiveMethodName: 'objective_verdia', objectiveMethodArgs: [key], textFormatMethodName: 'text_verdia', hiddenByDefault: false,
    verdia: { key: key, stage: stage, text: nil, optional: false, group: nil, track: track, effects: effects } }
end
money = [{ kind: 'money', amount: 999 }]
stage = ->(key, rules, effects = []) { { key: key, name: nil, journal: nil, effects: effects, failWhen: nil, timeLimit: nil, failTo: nil, next: rules } }
put.('quests/undef', klass: 'Quest', id: -1, dbSymbol: '__undef__', isPrimary: false, resolution: 'default', objectives: [], earnings: [])
put.('quests/rod', klass: 'Quest', id: 0, dbSymbol: 'rod', isPrimary: false, resolution: 'default', earnings: [], objectives: [
       goal.('ask', 'ask', { kind: 'talk_to', character: 'lyra' }, money), goal.('find', 'find', { kind: 'have_item', item: 'old_rod' }, money), goal.('back', 'back', { kind: 'talk_to', character: 'lyra' }, money)
     ], verdia: { start: 'manual', stages: [stage.('ask', [{ when: nil, to: 'find' }]), stage.('find', [{ when: nil, to: 'back' }], money), stage.('back', [{ when: nil, end: 'returned' }], money)],
                  endings: [{ key: 'returned', journal: nil, rewards: [{ effect: money[0], show: true }] }, { key: 'kept', journal: nil, rewards: [] }],
                  outcomes: { start: money, finish: [{ effect: money[0] }], fail: money } })
put.('quests/after', klass: 'Quest', id: 1, dbSymbol: 'after', isPrimary: false, resolution: 'default', earnings: [], objectives: [goal.('look', 'one', { kind: 'manual' })],
     verdia: { start: 'when_available', availableWhen: flag.(1), stages: [stage.('one', [{ when: nil, end: 'done' }])], endings: [{ key: 'done', journal: nil, rewards: [] }], outcomes: {} })
put.('quests/old', klass: 'Quest', id: 2, dbSymbol: 'old', isPrimary: false, resolution: 'default', earnings: [], objectives: [
       { objectiveMethodName: 'objective_obtain_item', objectiveMethodArgs: ['potion', 3], textFormatMethodName: 'text_obtain_item', hiddenByDefault: false }
     ])
night = { kind: 'period', periods: ['night'] }
put.('characters/lyra', klass: 'Character', id: 1, dbSymbol: 'lyra', csvFileId: 700_001, sprite: 'npc_lyra', lines: [{ key: 1, kind: 'talk', text: 2 }],
     places: [{ key: 'p1', map: 12, x: 4, y: 3, direction: 2, when: night }, { key: 'p2', map: 12, x: 20, y: 3, direction: 2 }])
trust = { kind: 'state', uid: 4, op: 'ge', value: 80 }
put.('characters/doran', klass: 'Character', id: 2, dbSymbol: 'doran', csvFileId: 700_002, sprite: 'npc_doran', lines: [{ key: 1, kind: 'talk', text: 2 }],
     places: [{ key: 'p1', map: 12, x: 6, y: 6, direction: 2, when: trust }])
put.('eventPlacements/map012', klass: 'EventPlacements', id: 12, dbSymbol: 'map012', mapId: 12, csvFileId: 740_012, nextUid: 9,
     areas: [{ key: 'a1', name: 'Quay', rects: [{ x: 10, y: 10, w: 3, h: 3 }] }],
     placements: [{ uid: 1, x: 8, y: 3, direction: 2, who: '@sailor', here: { kind: 'quest', quest: 'rod', is: 'at_stage', stage: 'find' } }])
put.('eventPlacements/map013', klass: 'EventPlacements', id: 13, dbSymbol: 'map013', mapId: 13, csvFileId: 740_013, nextUid: 1, placements: [])
FileUtils.mkdir_p('Data/Studio/characterTypes')
put.('characterTypes/sailor', klass: 'CharacterType', id: 1, dbSymbol: 'sailor', csvFileId: 720_000, sprites: %w[sailor], lines: [{ key: 1, kind: 'talk', text: 2 }])
compile = lambda do
  World::Memory.begin_scan
  Studio2PSDK.instance_variable_set(:@data, {})
  %w[quests worldStates characters characterTypes conversations events eventPlacements].each do |folder|
    if Studio2PSDK::WORLD_FOLDERS.key?(folder) then Studio2PSDK.convert_world_folder(folder)
    else
      list = Dir["Data/Studio/#{folder}/*.json"].map { |f| Studio2PSDK.json_to_psdk_studio_object(JSON.parse(File.read(f))) }
      name = folder == 'quests' ? :quests : :world_states
      Studio2PSDK.instance_variable_get(:@data).merge!(name => list.to_h { |e| [e.db_symbol, e] }, :"#{name}__id" => list.sort_by(&:id))
    end
  end
  World::Memory.end_scan
  $game_data = Studio2PSDK.instance_variable_get(:@data)
  World::Registry.reset!
  [World::Memory, World::Events, World::Places, World::Lines, World::Jobs, World::Quests].each(&:reset!)
end
capture { compile.call }
since = 'quest.started:rod'
$game_data[:memory_reads] = { keys: { 'character.talked:lyra' => true, since => true, 'time.day' => true }, since: { since => ['character.talked:lyra'], 'time.day' => ['character.talked:lyra'] } }
World::Registry.reset!
$ground[12] = Array.new(16) { '.' * 30 }
$ground[13] = Array.new(10) { '.' * 12 }
$ground[1] = Array.new(5) { '.' * 5 }
$data_system = Struct.new(:switches, :variables, :start_map_id, :start_x, :start_y, :party_members, :magic_number).new([''], [''], 1, 2, 2, [1], 1)
$wild_battle = WildBattle.new(0)
$actor_picture = 'hero_01_m_walk'
$debug = true
ARGV.replace(%w[debug skip_title play_from])
def money_now = PFM.game_state.money

begin_with = lambda do |start|
  FileUtils.mkdir_p('Data/checkpoints')
  File.write('Data/checkpoints/_start.json', JSON.generate({ klass: 'Checkpoint', name: '', facts: {} }.merge(start)))
  title = Scene_Title.new
  $banners.list.clear
  $log = capture { title.play }
  title
end
# What a running map does each frame, for a while
live = lambda do |frames = 40|
  $scene = $scene.is_a?(Scene_Map) ? $scene : Scene_Map.new
  frames.times do
    $game_map.update
    $scene.send(:update_map_logic)
    $scene.update
  end
end
people = -> { $game_map.events.each_value.reject { |e| e.respond_to?(:away) && e.away }.map { |e| [e.x, e.y] }.sort }

# ---- a new game at a tile ------------------------------------------------------------------------------------------------------
title = begin_with.(place: { map: 12, x: 15, y: 9, direction: 8 }, facts: { 'time' => '12:00' })
check('the title goes straight to the map, no load screen', title.usual.nil? && $scene.is_a?(Scene_Map) && title.instance_variable_get(:@running) == false)
check('on the tile, looking the right way, in daylight', [$game_map.map_id, $game_player.x, $game_player.y, $game_player.direction] == [12, 15, 9, 8] && World::Memory.period == 'day')
check('the first actor gives the player their set of pictures; running and the clock work as after an opening', $game_player.set == 'hero_01' && $game_switches[Yuki::Sw::EV_CanRun] && $game_switches[Yuki::Sw::TJN_Enabled])
check('the visit counts once; the start map of the project was never visited', $world.happened['map.entered:12'] == 1 && !$world.happened.key?('map.entered:1'))
check('who is there follows from the facts: Lyra by day, no sailor, no Doran', people.call == [[20, 3]])
check('nothing is wrong', World::Checkpoints.problems.empty? && $log.include?('1 facts set.'))

# ---- facts of every kind ----------------------------------------------------------------------------------------------------------
facts = {
  'state:1:this' => false, 'state:2:this' => 700, 'state:3:this' => 'two', 'state:4:doran' => 90, 'state:5:this' => 'Ace', 'state:6:12,7' => true,
  'quest:rod' => 'stage:find', 'objective:rod:ask' => true, 'item:potion' => 5, 'item:poke_ball' => 2, 'badge:1:3' => true, 'money' => 3000, 'pokemon:eevee:' => true,
  'time' => '22:30', 'weekday' => '0', 'weather' => 'rain',
  'memory:character.talked:lyra' => 4, "memory:character.talked:lyra|since #{since}" => 2, 'memory:character.talked:lyra|0 days' => 1,
  'memory:battle.won:coral' => 1, 'memory:battle.won:coral|3 days' => false
}
begin_with.(place: { map: 12, x: 15, y: 9, direction: 2 }, facts: facts)
puts $log unless World::Checkpoints.problems.empty?
check('every kind of fact is set and the game reads the same back', World::Checkpoints.problems.empty? && facts.all? { |id, value| World::Checkpoints.read(id) == value })
check('nothing was lived through: no stage effect, no reward, no banner, no message', money_now == 3000 && $banners.list.empty? && $said.empty?)
check('conditions agree', [flag.(1), { not: { kind: 'state', uid: 3, op: 'eq', value: 'one' } }, { kind: 'quest', quest: 'rod', is: 'at_stage', stage: 'find' }, { kind: 'item', item: 'potion', count: 5 },
                           { kind: 'badge', badge: 3 }, { kind: 'money', op: 'eq', value: 3000 }, { kind: 'time', range: '22:00-23:00' }, night, { kind: 'weekday', days: [0] }, { kind: 'weather', weathers: ['rain'] },
                           { kind: 'happened', signal: 'character.talked', subject: 'lyra', count: 4, op: 'eq' }, { kind: 'happened', signal: 'character.talked', subject: 'lyra', count: 2, op: 'eq', window: { since: { signal: 'quest.started', subject: 'rod' } } },
                           { kind: 'happened', signal: 'battle.won', subject: 'coral', op: 'never', window: { days: 3 } }].map { |c| World::Conditions.check(c) } == [false] + [true] * 12)
check('"talked to Lyra 4 times" is also "talked to someone 4 times"', $world.happened['character.talked'] == 4)
check('night, a quest at its stage and trust decide who is there: Lyra at her night place, the sailor, Doran', people.call == [[4, 3], [6, 6], [8, 3]])
check('a stage that was skipped is not in the journal, its goals not done unless said', $quests.active_quests[0].data_get(:goals_visibility, nil) == [false, true, false] && World::Quests.progress($quests.active_quests[0])[:visited] == [:find])
live.call
check('then it is an ordinary game: the quest goes on when its goal is met, effects run', begin
  before = money_now
  $bag.add_item(:old_rod, 1)
  live.call(3)
  $quests.verdia_state?(0, 'at_stage', 'back') && money_now == before + (999 * 2)
end)
check('moving the clock was no day change', $world.day.zero? && begin; $game_variables[Yuki::Var::TJN_Month] = 1; World::Clock.advance; $world.day.zero?; end)

# ---- quests: every place ------------------------------------------------------------------------------------------------------------
places = %w[available stage:ask stage:back ending:returned ending:kept rewarded:returned failed]
results = places.map do |place|
  begin_with.(place: { map: 12, x: 15, y: 9, direction: 2 }, facts: { 'quest:rod' => place, 'time' => '12:00' })
  ok = World::Quests.place_of(0) == place && World::Checkpoints.problems.empty?
  live.call(5)
  ok && World::Quests.place_of(0) == place && money_now.zero? && $banners.list.empty?
end
check("a quest can be put at every place, stays there, and gives nothing (#{places.zip(results).to_h.reject { |_, ok| ok }.keys.join(', ')})", results.all?)
begin_with.(facts: { 'quest:rod' => 'ending:returned' }, place: { map: 12, x: 1, y: 1 })
check('a reward not given yet can still be collected', $quests.get_earnings(0) && money_now == 999 && World::Quests.place_of(0) == 'rewarded:returned')
begin_with.(facts: { 'state:1:this' => true }, place: { map: 12, x: 1, y: 1 })
check('a quest that starts by itself has not started while the state is set', !$quests.active_quests.key?(1))
live.call(5)
check('and starts on the map, as in the game', $quests.active_quests.key?(1))
begin_with.(facts: { 'item:potion' => 3, 'quest:old' => 'stage:' }, place: { map: 12, x: 1, y: 1 })
check('an older quest that counts found items has found nothing: they are simply in the bag', $bag.item_quantity(:potion) == 3 && World::Quests.place_of(2) == 'stage:' && !$quests.objective_done?(2, 0))

# ---- party and player -----------------------------------------------------------------------------------------------------------------
encounter = { specie: 'pikachu', form: 0, shinySetup: { kind: 'automatic', rate: -1 }, levelSetup: { kind: 'fixed', level: 12 }, randomEncounterChance: 1,
              expandPokemonSetup: [{ type: 'givenName', value: 'Zap' }, { type: 'moves', value: %w[tackle growl] }] }
begin_with.(place: { map: 12, x: 1, y: 1 }, party: [encounter, encounter.merge(specie: 'missingno')], player: { name: 'May', gender: 'girl', look: 'hero_02' }, facts: { 'pokemon:eevee:' => true })
check('party in the form trainers have; an unknown Pokémon is reported', $actors.map(&:db_symbol) == %i[pikachu eevee] && $actors[0].level == 12 && $actors[0].extra == { given_name: 'Zap', moves: %i[tackle growl] } && $log.include?('missingno could not be added'))
check('a Pokémon a condition asks for comes at the level of the party', $actors[1].level == 12)
check('name, girl, look', $trainer.name == 'May' && $trainer.playing_girl && $game_switches[Yuki::Sw::Gender] && $game_player.set == 'hero_02')
$actor_picture = ''
begin_with.(place: { map: 12, x: 1, y: 1 })
check('a player without a picture is reported', $log.include?('the player has no picture'))
$actor_picture = 'hero_01_m_walk'
begin_with.({})
check('no tile: the start of the project', [$game_map.map_id, $game_player.x, $game_player.y] == [1, 2, 2])

# ---- what cannot be ---------------------------------------------------------------------------------------------------------------------
begin_with.(place: { map: 12, x: 1, y: 1 }, facts: { 'quest:gone' => 'stage:a', 'quest:rod' => 'stage:gone', 'state:99:this' => true, 'state:4:this' => 3, 'item:nothing' => 2, 'objective:after:look' => true, 'chance:30' => true, 'time' => '12:00', 'period' => 'night' })
check('what does not exist or excludes each other is told, one line each, and the game still starts', World::Checkpoints.problems.size == 8 && $scene.is_a?(Scene_Map))
check('the hour wins over the time of day', World::Memory.period == 'day' && $log.include?('period: Studio asked for "night", the game has "day"'))
begin_with.(place: { map: 12, x: 1, y: 1 }, facts: { 'period' => 'evening' })
check('a time of day alone is the middle of it', World::Memory.period == 'evening' && $game_variables[Yuki::Var::TJN_Hour] == 20 && !$game_switches[Yuki::Sw::TJN_RealTime])
begin_with.(place: { map: 12, x: 11, y: 11 }, facts: {})
check('starting inside an area is not announced while setting up', !$world.happened.key?('place.entered'))
live.call(2)
check('but entering it counts once the game runs', $world.happened['place.entered:map012.a1'] == 1)

# ---- saves ---------------------------------------------------------------------------------------------------------------------------------
FileUtils.mkdir_p('Saves')
File.binwrite('Saves/Pokemon_Party-1', 'the real save')
check('test plays have files of their own', GamePlay::Save.save_filename == './Saves/playtest_Pokemon_Party-1')
$scene = Scene_Map.new
GamePlay::Save.save
check('saving in a test play leaves the real save alone', File.binread('Saves/Pokemon_Party-1') == 'the real save' && File.exist?('Saves/playtest_Pokemon_Party-1') && Dir['Saves/*'].size == 2)
ARGV.replace(%w[debug skip_title])
check('the ordinary game uses the ordinary file and the ordinary title', GamePlay::Save.save_filename == './Saves/Pokemon_Party-1' && begin; t = Scene_Title.new; t.play; t.usual; end)
check('a real save folder is not mistaken for test plays, nor the other way round', Dir['./Saves/Pokemon_Party*'].size == 1)
ARGV.replace(%w[debug skip_title play_from])
$debug = false
check('never outside debug mode', !World::Checkpoints.requested? && GamePlay::Save.save_filename == './Saves/Pokemon_Party-1')
$debug = true

# ---- F9 -------------------------------------------------------------------------------------------------------------------------------------
begin_with.(place: { map: 12, x: 15, y: 9, direction: 4 }, party: [encounter], facts: facts.reject { |id, _| id.start_with?('pokemon') })
live.call(5)
$world.day = 6
World::Signals.emit(:'time.day')
$world.record(:'character.talked', :lyra, 'night')
World::State.set(4, 77, :lyra)
wanted = { 'state:2:this' => 700, 'state:4:lyra' => 77, 'state:6:12,7' => true, 'quest:rod' => 'stage:find', 'objective:rod:ask' => true, 'item:potion' => 5, 'memory:character.talked:lyra' => 5, 'time' => '22:30' }
Input::Keyboard.down = true
$game_temp.message_window_showing = true
$scene.update
Input::Keyboard.down = false
kept = -> { Dir['Data/checkpoints/moment_*.json'] }
check('F9 during a message waits', kept.call.empty?)
$game_temp.message_window_showing = false
3.times { $scene.update }
check('then keeps the moment once, and says so', kept.call.size == 1 && $scene.said.size == 1 && $scene.said[0][1].include?('Moment kept'))
json = JSON.parse(File.read(kept.call[0]))
taken = json['taken']
check('its JSON is in Studio\'s words', json['save'] == json['dbSymbol'] && taken['place'] == { 'map' => 12, 'x' => 15, 'y' => 9, 'direction' => 4 } && taken['party'].map { |one| one.slice('specie', 'form', 'level') } == [{ 'specie' => 'pikachu', 'form' => 0, 'level' => 12 }] && taken['party'][0]['story'].include?({ 'ask' => 'health', 'is' => 'unhurt' }) && wanted.all? { |id, v| taken['facts'][id] == v } && taken['facts']['pokemon:pikachu:'] == true)
check('questions about "since", "today" and "in the last days" are answered too', taken['facts']["memory:character.talked:lyra|since #{since}"] == 3 && taken['facts']['memory:character.talked:lyra|0 days'] == 1 && taken['ago']['character.talked:lyra'].zero?)
check('keeping a moment is not one of the player\'s saves', $game_system.save_count == 3 && !File.exist?('Saves/playtest_Pokemon_Party-2'))
$debug = false
Input::Keyboard.down = true
3.times { $scene.update }
Input::Keyboard.down = false
check('F9 does nothing outside debug mode', kept.call.size == 1)
$debug = true

# ---- starting from a kept moment -------------------------------------------------------------------------------------------------------------
key = json['dbSymbol']
begin_with.(save: key)
check('the kept moment comes back whole: place, party, facts', [$game_map.map_id, $game_player.x, $game_player.y, $game_player.direction] == [12, 15, 9, 4] && $actors.map(&:level) == [12] && taken['facts'].all? { |id, v| World::Checkpoints.read(id) == v } && $world.day == 6)
check('coming back is not a new visit', $world.happened['map.entered:12'] == taken['facts']['memory:map.entered:12'])
check('PSDK\'s own loading steps ran', Pathfinding.calls.last == :load && $game_player.set == 'hero_01')
begin_with.(save: key, place: { map: 13, x: 3, y: 4, direction: 6 }, facts: { 'quest:rod' => 'rewarded:kept', 'item:potion' => 1, 'time' => '08:00' })
check('elsewhere, with changes: they win, the rest is as it was', [$game_map.map_id, $game_player.x, $game_player.y, $game_player.direction] == [13, 3, 4, 6] && World::Quests.place_of(0) == 'rewarded:kept' && $bag.item_quantity(:potion) == 1 && $bag.item_quantity(:poke_ball) == 2 &&
      World::Checkpoints.read('state:4:lyra') == 77 && World::Memory.period == 'morning' && money_now == 3000 && World::Checkpoints.problems.empty?)
check('positions kept for the old map are forgotten', !$game_map.instance_variable_get(:@events_info) && $game_map.next_setup_followers.nil? && Pathfinding.calls.last == :clear && $autoplayed == 13)
begin_with.(save: 'moment_gone', place: { map: 12, x: 2, y: 2 }, facts: { 'money' => 5 })
check('a kept moment that is gone: said, then a new game with the changes', $log.include?('is missing or cannot be read') && money_now == 5 && $game_player.x == 2)

# ---- meters and situations (H4.2) ----------------------------------------------------------------------------------------------------------------
own = JSON.parse(File.read('Data/Studio/worldStates/verdale.json'))
own['entries'].find { |entry| entry['uid'] == 2 }['meter'] = { bands: [{ key: 'b1', from: 0, then: [] }, { key: 'b2', from: 1000, then: [{ kind: 'give_item', item: 'potion', count: 9 }] }] }
before = own['entries'].size
own['entries'] += [{ uid: 90, key: 'chased', type: 'situation', scope: 'global', default: false, when: { kind: 'state', uid: 2, op: 'band_ge', value: 'b2' }, then: [{ kind: 'give_item', item: 'poke_ball', count: 9 }], repeat: 'every' }]
put.('worldStates/verdale', own)
compile.call
World::Registry.reset!
begin_with.(place: { map: 12, x: 15, y: 9 }, facts: { 'state:2:this' => 1500 })
$scene = Scene_Map.new
frames_now = -> { 3.times { World::Situations.update } }
frames_now.call
check('a start in a band, with a situation true: no Then runs', state('verdale.debt') == 1500 && state('verdale.chased') == true && $bag.item_quantity(:potion).zero? && $bag.item_quantity(:poke_ball).zero? && World::Checkpoints.problems.empty?)
set_state('verdale.debt', 10)
frames_now.call
set_state('verdale.debt', 1200)
frames_now.call
check('... from then on they do', $bag.item_quantity(:potion) == 9 && $bag.item_quantity(:poke_ball) == 9)
facts = World::Checkpoints.describe('x')[:taken][:facts]
check('F9: the number and its crossings, not the situation', facts['state:2:this'] == 1200 && facts['memory:meter.band:2:b2'] == 1 && facts.keys.none? { |id| id.start_with?('state:90') })
own['entries'] = own['entries'].first(before)
own['entries'].each { |entry| entry.delete('meter') }
put.('worldStates/verdale', own)
compile.call
World::Registry.reset!

# ---- facts (H4.3) -----------------------------------------------------------------------------------------------------------------------------------
own['entries'] += [{ uid: 91, key: 'camp', type: 'fact', scope: 'global', switchId: 291, default: false, then: [{ kind: 'give_item', item: 'potion', count: 9 }], fact: { knownBy: ['doran'] } },
                   { uid: 92, key: 'lamp', type: 'fact', scope: 'global', switchId: 292, default: false, fact: {} }]
put.('worldStates/verdale', own)
compile.call
World::Registry.reset!
asked = { 'fact:91:told:lyra' => true, 'fact:91:from:@sailor' => true, 'fact:91' => 'confirmed', 'fact:91:knows:doran' => false, 'fact:91:knows:lyra' => true, 'fact:92' => 'unknown', 'fact:92:knows:lyra' => true }
begin_with.(place: { map: 12, x: 15, y: 9 }, facts: asked)
puts $log unless World::Checkpoints.problems.empty?
check('facts: what the player makes of it, who told, who knows, whom they told; no Then', World::Checkpoints.problems.empty? && state('verdale.camp') == true && $bag.item_quantity(:potion).zero?)
kept = World::Checkpoints.describe('x')[:taken][:facts].select { |id, _| id.start_with?('fact:') }
check('F9 writes them in the same words, and not a second time as a yes / no', asked.reject { |id, _| id == 'fact:92' }.all? { |id, value| kept[id] == value } && !kept.key?('fact:92') && World::Checkpoints.describe('x')[:taken][:facts].keys.none? { |id| id.start_with?('state:9') })
begin_with.(place: { map: 12, x: 15, y: 9 }, facts: JSON.parse(JSON.generate(kept)))
check('... and starts from them again', World::Checkpoints.problems.empty? && World::Checkpoints.describe('x')[:taken][:facts].select { |id, _| id.start_with?('fact:') } == kept)
begin_with.(place: { map: 12, x: 15, y: 9 }, facts: { 'fact:92:from:lyra' => true, 'fact:77' => 'heard', 'fact:91:told:this' => true })
check('told by someone is known; a fact that is gone and "this" are reported', World::Checkpoints.read('fact:92') == 'heard' && World::Checkpoints.problems.size == 2)
own['entries'] = own['entries'].first(before)
put.('worldStates/verdale', own)
compile.call
World::Registry.reset!

# ---- the same as by playing --------------------------------------------------------------------------------------------------------------------
begin_with.(place: { map: 12, x: 15, y: 9 }, facts: { 'time' => '12:00' })
$scene = Scene_Map.new
World::Effects.run([{ kind: 'quest', quest: 'rod', action: 'start' }, { kind: 'set_state', uid: 1, value: true }, { kind: 'give_item', item: 'potion', count: 2 }])
World::Signals.emit(:'character.talked', :lyra, began: World::Signals.moment)
live.call(5)
played = World::Checkpoints.describe('x')[:taken][:facts]
begin_with.(place: { map: 12, x: 15, y: 9 }, facts: JSON.parse(JSON.generate(played)))
puts $log unless World::Checkpoints.problems.empty?
again = World::Checkpoints.describe('x')[:taken][:facts]
puts again.to_a - played.to_a, played.to_a - again.to_a unless again == played
check('a state reached by playing, set as facts, is the same state', World::Checkpoints.problems.empty? && again == played && played['quest:rod'] == 'stage:find' && played['quest:after'] == 'stage:one')

eval(File.read(File.join(__dir__, 'scene_play_checks.rb'), encoding: 'utf-8'), binding, 'scene_play_checks.rb') # "Play this scene" (H4.5b), with the helpers above

# ---- what Studio's map view showed (custom/tests/map/run.mjs) ------------------------------------------------------------------------------------
studio = "#{ENV['VERDIA_EXPORT'] || '/tmp/verdia-studio-export'}-checkpoints"
if Dir.exist?(studio)
  # an undefined quest to stand for unknown ones, as Studio2PSDK makes it
  undefined = $game_data[:quests][:__undef__]
  back = Dir.pwd
  Dir.mkdir('played') unless Dir.exist?('played')
  Dir.chdir('played')
  FileUtils.cp_r("#{studio}/Data", '.')
  capture { compile.call }
  $game_data[:quests][:__undef__] = undefined
  $ground[12] = Array.new(30) { '.' * 40 }
  JSON.parse(File.read("#{studio}/starts.json")).each_with_index do |entry, i|
    begin_with.(entry['start'].transform_keys(&:to_sym))
    puts $log unless World::Checkpoints.problems.empty?
    file = JSON.parse(File.read('Data/Studio/eventPlacements/map012.json'))
    wanted = entry['present'].filter_map do |id, here|
      next unless here

      kind, who, key = id.split(':')
      place = kind == 'c' ? JSON.parse(File.read("Data/Studio/characters/#{who}.json"))['places'].find { |p| p['key'] == key } : file['placements'].find { |p| p['uid'] == key.to_i }
      [place['x'], place['y']]
    end
    check("Studio's start #{i + 1}: the game shows the people the map view showed (#{wanted.size})", people.call == wanted.sort && World::Checkpoints.problems.empty? && [$game_player.x, $game_player.y] == entry['start']['place'].values_at('x', 'y'))
    check('... with the party and bag of the checkpoint', $actors.map { |pokemon| [pokemon.db_symbol, pokemon.level] } == [[:eevee, 21]] && $bag.item_quantity(:poke_ball) == 5 && money_now == 3000) if entry['start']['party']
  end
  Dir.chdir(back)
else
  puts 'SKIP Studio -> game checkpoints (run custom/tests/map/run.mjs first)'
end

begin
  many = (1..2000).to_h { |i| ["memory:custom.thing#{i}:x", i % 7 + 1] }
  time = Benchmark.realtime { begin_with.(place: { map: 12, x: 1, y: 1 }, facts: many) }
  check("2,000 facts set and compared in #{(time * 1000).round} ms (< 1000)", time < 1 && World::Checkpoints.problems.empty?)
  size = 20_000
  World::Signals.emit(:'custom.warm', :up)
  quick = Benchmark.realtime { size.times { World::Signals.emit(:'custom.warm', :up) } } / size * 1e6
  puts "  one signal: #{quick.round(2)} us"
end
puts "#{$fails} failure(s)"
exit($fails.zero? ? 0 : 1)
