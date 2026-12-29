# Headless tests of characters, conversations, speakers, voice sounds and barks (milestone 3), against the PSDK fork's
# real files (see event_harness.rb).
# Usage: ruby world_dialogue_test.rb <PSDK scripts folder> <empty work folder> [bench]
HARNESS_DIR = ARGV[0]
require_relative 'event_harness'

Dir.chdir(ARGV[1])
class FakeSystem
  attr_accessor :message_position
end
module PFM
  class << self
    attr_accessor :game_state unless respond_to?(:game_state)
  end
end
class Object
  private

  def data_creature(_id) = Struct.new(:name).new('Pikachu')
  def data_item(_id) = Struct.new(:id, :db_symbol, :socket, :name).new(1, :potion, 1, 'Potion')
end

# ---- Studio data ----------------------------------------------------------------------------------------------------
%w[Data Data/Studio Data/Studio/worldStates Data/Studio/events Data/Studio/eventPlacements Data/Studio/characters
   Data/Studio/conversations].each { |d| Dir.mkdir(d) unless Dir.exist?(d) }
File.write('Data/Studio/worldStates/dlg.json', JSON.generate(
  klass: 'StateGroup', id: 1, dbSymbol: 'dlg', path: '', description: '', entries: [
    { uid: 1, key: 'coins', type: 'number', scope: 'global', variableId: 101, default: 0 },
    { uid: 2, key: 'trust', type: 'number', scope: 'character', default: 0 }
  ]
))
File.write('Data/Studio/characters/lyra.json', JSON.generate(
  klass: 'Character', id: 1, dbSymbol: 'lyra', csvFileId: 700_000, sprite: 'npc_lyra', nameColor: 2,
  portraits: [{ emotion: 'neutral', image: 'lyra_neutral', side: 'left', mirror: false },
              { emotion: 'happy', image: 'lyra_happy', side: 'right', mirror: true }],
  voice: { sound: 'blip_soft', volume: 80, pitch: 110 },
  barks: [{ text: 2, weight: 1, cooldown: 5 },
          { text: 3, weight: 1, cooldown: 5, condition: { kind: 'state', uid: 2, op: 'ge', value: 100 } }],
  barkDistance: 3
))
$file_texts[700_000] = { 0 => 'Lyra', 1 => 'Mayor', 2 => 'Nice day!', 3 => 'Best friends!' }
line = ->(id, text, speaker = { type: 'character', character: 'lyra' }, extra = {}) { { id: id, kind: 'line', speaker: speaker, text: text }.merge(extra) }
File.write('Data/Studio/conversations/lyra_bridge.json', JSON.generate(
  klass: 'Conversation', id: 1, dbSymbol: 'lyra_bridge', csvFileId: 600_000, character: 'lyra',
  blocks: [
    line.('l1', 0, { type: 'character', character: 'lyra' }, emotion: 'happy'),
    line.('l2', 1, { type: 'player' }),
    line.('l3', 2),
    { id: 'c1', kind: 'choice', options: [
      { text: 3, effects: [{ kind: 'add_state', uid: 2, amount: 5 }],
        blocks: [line.('l4', 4), { id: 'e1', kind: 'end', outcome: 'crossed' }] },
      { text: 5, blocks: [line.('l5', 6, { type: 'character', character: 'lyra' }, emotion: 'sad')] },
      { text: 7, condition: { kind: 'state', uid: 2, op: 'ge', value: 5 }, blocks: [{ id: 'e2', kind: 'end', outcome: 'secret' }] }
    ] },
    { id: 'b1', kind: 'branch', condition: { kind: 'state', uid: 2, op: 'ge', value: 5 },
      then: [line.('l6', 8)], else: [line.('l7', 9)] },
    line.('l8', 10, { type: 'narrator' }, condition: { kind: 'state', uid: 1, op: 'ge', value: 99 }),
    { id: 'f1', kind: 'effects', effects: [{ kind: 'add_state', uid: 1, amount: 1 }] }
  ]
))
$file_texts[600_000] = { 0 => 'The bridge is fixed, {player}!', 1 => 'Finally.', 2 => 'Want to cross first?', 3 => 'Yes',
                         4 => 'After you!', 5 => 'Not yet', 6 => 'Suit yourself.', 7 => 'Secret', 8 => 'Friends now.',
                         9 => 'Strangers.', 10 => 'Never shown.' }
File.write('Data/Studio/conversations/jumps.json', JSON.generate(
  klass: 'Conversation', id: 2, dbSymbol: 'jumps', csvFileId: 600_001,
  blocks: [{ id: 'j1', kind: 'jump', target: 'skip' }, line.('n1', 0, { type: 'narrator' }),
           line.('n2', 1, { type: 'name', nameText: 2 }, label: 'skip'), { id: 'j2', kind: 'jump', target: 'nowhere' },
           { id: 'x', kind: 'dance' }]
))
$file_texts[600_001] = { 0 => 'skipped', 1 => 'landed', 2 => 'Guard' }
link = ->(target, handle = 'Sright_default') { { "c#{target}#{handle}" => { sourceHandle: handle, target: target, targetHandle: 'Tleft_default' } } }
node = ->(type, extra = {}, outs = {}) { { type: type, connections: outs, studioData: { x: 0, y: 0, comments: [] } }.merge(extra) }
File.write('Data/Studio/events/lyra_npc.json', JSON.generate(
  klass: 'Event', dbSymbol: 'lyra_npc', id: 1, csvFileId: 500_010, type: 'custom', triggers: [], character: 'lyra',
  commands: {
    a1: node.('start', { trigger: 'key_press', state: 'any', priority: 1 }, link.('a2')),
    a2: node.('play_conversation', { conversation: 'lyra_bridge', outcomes: %w[crossed secret] },
              link.('a3', 'Sright_2').merge(link.('a4', 'Sright_1')).merge(link.('a5', 'Sright_0'))),
    a3: node.('show_message', { message: 0, narrator: 0 }),
    a4: node.('show_message', { message: 1, narrator: 0 }),
    a5: node.('show_message', { message: 2, narrator: 0 }),
    s1: node.('start', { trigger: 'called', state: 'any', priority: 1 }, link.('s2')),
    s2: node.('show_message', { message: 3, narrator: 0, character: 'lyra', emotion: 'happy', messageBoxPosition: 'top',
                                allowSkipping: true, messageBoxAppearance: 'm_2', lookAtThisEvent: true }, link.('s3')),
    s3: node.('show_message', { message: 4, narrator: 5, character: 'lyra', emotion: 'angry',
                                portraits: [{ image: 'custom_face', isMirrored: false, position: -40, opacity: 50 }] })
  }
))
$file_texts[500_010] = { 0 => 'went crossed', 1 => 'went secret', 2 => 'went ended', 3 => 'Hi', 4 => 'Hm', 5 => 'Stranger' }
File.write('Data/Studio/eventPlacements/m7.json', JSON.generate(
  klass: 'EventPlacements', id: 1, dbSymbol: 'm7', mapId: 7, placements: [{ uid: 1, event: 'lyra_npc', x: 5, y: 5, alias: 'lyra' }]
))
Studio2PSDK.instance_variable_set(:@data, { creatures__id: [], items__id: [], moves__id: [], natures__id: [] })
log = capture { Studio2PSDK.convert }
$game_data = Marshal.load(File.binread('Data/Studio/psdk.dat'))
lyra = $game_data[:world_characters][:lyra]
convo = $game_data[:conversations][:lyra_bridge]
check('Studio2PSDK compiles characters and conversations', lyra.is_a?(Studio::Character) && convo.is_a?(Studio::Conversation) &&
      lyra.portraits.size == 2 && lyra.voice == { sound: 'blip_soft', volume: 80, pitch: 110 } && lyra.barks.size == 2)
check('conversation outcomes are listed', convo.outcomes == %w[crossed secret] && convo.problems.empty?)
check('missing jump labels and unknown blocks are reported', $game_data[:conversations][:jumps].problems.size == 2 &&
      log.include?("jump to a missing label 'nowhere'") && log.include?('unknown kind "dance"'))
check('portrait for an emotion falls back to neutral, then none', lyra.portrait('happy').image == 'lyra_happy' &&
      lyra.portrait('sad').image == 'lyra_neutral' && lyra.portrait('').image == 'lyra_neutral' &&
      Studio::Character.new(2, :x, 0, '', 0, [], nil, [], 3).portrait('happy').nil?)

# ---- message properties and text variables --------------------------------------------------------------------------
check('prefix: name with colour, faces, skin, skipping, look-to, city', World::Dialogue.prefix(
  name: 'Lyra', color: 2, faces: [[64, 'lyra', 255, false]], windowskin: 'm_2', can_skip: true, look_to: 3, city: 'verdale'
) == ':[name=Lyra,2;face=64,lyra,255,false;windowskin=m_2;can_skip;lookto=3;city=verdale]:')
check('prefix: image extensions are removed (Studio stores file names with .png)',
      World::Dialogue.prefix(faces: [[1, 'a.png', 255, false]], windowskin: 'm_2.png', city: 'c.PNG') == ':[face=1,a,255,false;windowskin=m_2;city=c]:')
check('prefix: nothing to say gives no prefix; separators in names are removed',
      World::Dialogue.prefix == '' && World::Dialogue.prefix(name: 'A;B]') == ':[name=A B]:')
World::Registry.reset!
World::Events.reset!
$data_system = Struct.new(:switches, :variables).new([''], [''])
gs = PFM::GameState.allocate
PFM::GameState::ON_PLAYER_INITIALIZE.each_value { |b| gs.instance_exec(&b) }
PFM::GameState::ON_EXPAND_GLOBAL_VARIABLES.each_value { |b| gs.instance_exec(&b) }
PFM.game_state = Struct.new(:money).new(1234)
$trainer = Struct.new(:name).new('Red')
$options = PFM::Options.new
$game_temp = FakeTemp.new
$game_player = FakePlayer.new
$game_player.x = 5
$game_player.y = 9
$game_system = FakeSystem.new
$game_system.message_position = 2
$game_screen = FakeScreen.new
$data_common_events = []
$quests = PFM::Quests.new
$scene = Scene_Map.new
$game_map = Game_Map.new
set_state('dlg.coins', 7)
filled = World::Dialogue.fill('{player} has {money}$, {state:dlg.coins} coins, a {item:potion}, met {pokemon:pikachu} and {character:lyra}; {nope} {state:no.such}')
check('text variables: player, money, state, item, pokemon, character; unknown ones stay', filled ==
      'Red has 1234$, 7 coins, a Potion, met Pikachu and Lyra; {nope} {state:no.such}')
check('a character-scoped state reads "this character" from the context',
      World::Dialogue.fill('{state:dlg.trust}', World::Context.new(nil, 7, 1, :lyra)) == '0')

# ---- a conversation played by an event that is Lyra -----------------------------------------------------------------
capture { $game_map.setup(7) }
npc = $game_map.events[20_001]
check('an event that is a character looks like the character', npc.character_name == 'npc_lyra')
def run_interpreter(frames = 40) = frames.times { $game_system.map_interpreter.update; $game_map.events.each_value(&:update) }
def talk(npc, *answers)
  $said.clear
  $answers.push(*answers)
  npc.start
  run_interpreter
  $said.dup
end
said = talk(npc, 0)
check('lines: speaker name box and colour, emotion portrait on its side, player name, variables', said[0..1] ==
      [':[name=Lyra,2;face=-64,lyra_happy,255,true]:The bridge is fixed, Red!', ':[name=Red]:Finally.'])
check('a line followed by a choice shows them together; hidden option not offered',
      said[2] == ':[name=Lyra,2;face=64,lyra_neutral,255,false]:Want to cross first? [Yes|Not yet]')
check('option effects use "this character" (the event is Lyra); its blocks run; "end" gives the outcome to the event',
      state('dlg.trust', :lyra) == 5 && said[3].end_with?('After you!') && said[4] == 'went crossed' && said.size == 5)
said = talk(npc, 2)
check('an option appears once its condition holds; its outcome takes the matching output',
      said[2].end_with?('[Yes|Not yet|Secret]') && said.last == 'went secret')
said = talk(npc, 1)
check('missing emotion falls back to neutral portrait', said[3] == ':[name=Lyra,2;face=64,lyra_neutral,255,false]:Suit yourself.')
check('branch takes "then" when its condition holds; skipped lines stay hidden; effects run; "ended" output at the end',
      said[4].end_with?('Friends now.') && !said.any? { |s| s.include?('Never') } && state('dlg.coins') == 8 && said.last == 'went ended')
check('the event is unlocked after the conversation', npc.locked == false)
def play_in_fiber(interp, conversation)
  interp.instance_variable_set(:@event_id, 20_001)
  interp.send(:create_fiber, proc { interp.send(:world_conversation, conversation) })
  fiber = interp.instance_variable_get(:@fiber)
  loop { fiber.resume }
rescue FiberError
  nil # it is over
end
$said.clear
interp = Interpreter.new(1)
play_in_fiber(interp, $game_data[:conversations][:jumps])
check('jump skips to its label; a free speaker name; a jump to a missing label ends the conversation',
      $said == [':[name=Guard]:landed'])

# ---- show_message with a character ----------------------------------------------------------------------------------
$said.clear
positions = []
class Interpreter
  alias test_message message
  def message(text, *args) = ($positions << $game_system.message_position; test_message(text, *args))
end
$positions = positions
capture { $game_system.map_interpreter.call_event(:lyra_npc) }
run_interpreter
check('show_message: character name and emotion portrait, box position, skin, skipping, look at this event',
      $said[0] == ':[name=Lyra,2;face=-64,lyra_happy,255,true;windowskin=m_2;can_skip;lookto=20001]:Hi' && positions[0] == 0)
check('show_message: the free speaker text wins over the name; its own portraits win over the emotion',
      $said[1] == ':[name=Stranger,2;face=-40,custom_face,127,false]:Hm' && positions[1] == 2 && $game_system.message_position == 2)

# ---- voice sounds ---------------------------------------------------------------------------------------------------
def voice_run(level, text = 'Hello there, friend')
  $options.voice_sounds = level
  $game_system.played.clear
  World::Voice.current = { sound: 'blip', volume: 80, pitch: 100 }
  World::Voice.instance_variable_set(:@last_frame, -10)
  (1..text.size).each do |n|
    Graphics.frame_count += 1
    World::Voice.typed(text, n)
  end
  World::Voice.current = nil
  $game_system.played.size
end
class FakeSystem
  def se_play(audio) = (@played << [:se, audio.name, audio.volume])
end
normal = voice_run(2)
check('voice: a blip every other letter, never on spaces or punctuation, at most one per 3 frames', normal.between?(3, 6))
check('voice: "Quiet" plays softer, "Off" plays nothing', voice_run(1).positive? && $game_system.played.all? { |p| p[2] == 36 } && voice_run(0).zero?)
$options.voice_sounds = nil
check('voice option: old saves default to Normal', $options.voice_sounds == 2)
World::Voice.current = nil
check('voice: no speaker voice, no sound', ($game_system.played.clear; World::Voice.typed('Hello', 2); $game_system.played.empty?))
2.times { GamePlay::Options.new }
check('options: "Voice sounds" is added once, right after message speed', Configs.game_options.order == %i[message_speed voice_sounds message_frame volume] &&
      GamePlay::Options::PREDEFINED_OPTIONS[:voice_sounds][2] == [0, 1, 2])
check('options: texts in the player\'s language, English otherwise',
      GamePlay::Options.new.world_voice_text(3) == 'Quiet' && ($options.language = 'fr'; GamePlay::Options.new.world_voice_text(0)) == 'Voix')
$options.language = 'en'

# ---- barks ----------------------------------------------------------------------------------------------------------
class FakeBubble
  attr_reader :text
  attr_reader :sprite
  def initialize(_viewport, _character, text, sprite = nil) = (@text = text; @frames = 3; @sprite = sprite)
  def update = (@frames -= 1)
  def done? = @frames <= 0
  def dispose = nil
end
World::Barks.bubble_class = FakeBubble
World::Barks.clear
tick = -> { Graphics.frame_count = (Graphics.frame_count / 10 + 1) * 10; World::Barks.update(:vp) }
$game_player.y = 9
tick.call
check('barks: nothing when the player is farther than the bark distance', World::Barks.bubbles.empty?)
$game_player.y = 7
$game_temp.message_window_showing = true
tick.call
check('barks: never during a message', World::Barks.bubbles.empty?)
$game_temp.message_window_showing = false
tick.call
check('barks: a bubble with a line whose condition holds', World::Barks.bubbles[20_001]&.text == 'Nice day!')
3.times { World::Barks.update(:vp) }
tick.call
check('barks: the bubble goes away and the cooldown holds the next one', World::Barks.bubbles.empty?)
Graphics.frame_count += 6 * 60
tick.call
check('barks: after the cooldown it speaks again', World::Barks.bubbles.size == 1)
# the bubble sits on the character's sprite as drawn (PSDK scales positions by the tile zoom, sprites anchor bottom centre)
FakeSprite = Struct.new(:character, :x, :y, :src_rect, :zoom_y) do
  def disposed? = false
end
lyra_sprite = FakeSprite.new($game_map.events[20_001], 80, 120, Struct.new(:height).new(32), 0.5)
spriteset = Spriteset_Map.new
spriteset.instance_variable_set(:@character_sprites, [FakeSprite.new($game_player, 0, 0, nil, 1), lyra_sprite])
World::Barks.clear
Graphics.frame_count += 600
Graphics.frame_count = (Graphics.frame_count / 10 + 1) * 10
World::Barks.update(:vp, spriteset)
check('barks: the bubble gets the sprite that draws the character', World::Barks.bubbles[20_001]&.sprite.equal?(lyra_sprite))
bubble = World::Barks::Bubble.allocate
bubble.instance_variable_set(:@sprite, lyra_sprite)
check('barks: bubble anchor is the top centre of the drawn sprite (zoom applied)', bubble.send(:anchor) == [80, 104.0])
module Configs
  def self.display = Struct.new(:tilemap_settings).new(Struct.new(:character_tile_zoom).new(0.5))
end
bubble.instance_variable_set(:@sprite, nil)
bubble.instance_variable_set(:@character, Struct.new(:screen_x, :screen_y).new(100, 200))
check('barks: without a sprite, the character position is scaled by the tile zoom like PSDK does', bubble.send(:anchor) == [50.0, 84.0])
World::Barks.bubble_class = Class.new { def initialize(*) = raise('no window') }
World::Barks.clear
out = capture { World.trace = true; Graphics.frame_count += 600; tick.call; tick.call; World.trace = false }
check('barks: a drawing error disables barks once instead of crashing the game', out.include?('barks disabled') && out.scan('barks disabled').size == 1)
World::Barks.bubble_class = FakeBubble
World::Barks.clear

# ---- what Studio saved, played in the game (export of custom/tests/render/dialogue_entry.tsx) ------------------------
export = ARGV[3]
if export && File.exist?(File.join(export, 'Data/Studio/conversations/lyra_bridge.json'))
  require 'csv'
  require 'fileutils'
  play = File.join(ARGV[1], 'studio_export')
  FileUtils.cp_r(export, play)
  Dir.chdir(play) do
    FileUtils.mkdir_p('Data/Studio/eventPlacements')
    File.write('Data/Studio/eventPlacements/m8.json', JSON.generate(klass: 'EventPlacements', id: 9, dbSymbol: 'm8', mapId: 8,
                                                                    placements: [{ uid: 1, event: 'lyra_npc', x: 2, y: 2 }]))
    Studio2PSDK.instance_variable_set(:@data, { creatures__id: [], items__id: [], moves__id: [], natures__id: [] })
    capture { Studio2PSDK.convert }
    $game_data = Marshal.load(File.binread('Data/Studio/psdk.dat'))
    Dir['Data/Text/Dialogs/*.csv'].each do |path|
      rows = CSV.read(path)
      $file_texts[File.basename(path, '.csv').to_i] = rows.drop(1).each_with_index.to_h { |row, i| [i, row[0]] }
    end
  end
  World::Registry.reset!
  World::Events.reset!
  $quests = PFM::Quests.new
  capture { $game_map.setup(8) }
  studio_npc = $game_map.events[20_001]
  check('Studio export: the event that is Lyra uses her saved character', studio_npc&.world_event&.character == :lyra)
  first = talk(studio_npc, 0)
  check('Studio export: lines written in the script box play with the name typed in Characters',
        first.include?(':[name=Red]:Finally.') && first.include?(':[name=Lyra Vale;face=64,lyra_happy,255,false]:Fixed!\\s[b]\\s[r]') &&
        first.include?(':[name=Lyra Vale]:Want to cross first? [Yes]')) # the neutral portrait has no image yet: none shown
  check('Studio export: hidden option, then "end crossed" (no wire on crossed: the event stops)',
        first.any? { |l| l.end_with?('Want to cross first? [Yes]') } && first.last.end_with?('After you!'))
  second = talk(studio_npc, 1)
  check('Studio export: option effects on "this character" opened the second option; branch, cancel option and end',
        second.any? { |l| l.end_with?('[Yes|Not yet]') } && second.any? { |l| l.end_with?('Friends now.') } &&
        !second.any? { |l| l.include?('Line with a break') })
  check('Studio export: the event continues on "ended" with the message spoken by Lyra (emotion portrait)',
        second.last == ':[name=Lyra;face=64,lyra_happy,255,false]:Hello')
else
  puts 'SKIP Studio -> game dialogue round trip (run custom/tests/render/run.sh first)'
end

puts "#{$fails} failure(s)"
exit(1) if $fails.positive? && ARGV[2] != 'bench'

if ARGV[2] == 'bench'
  require 'benchmark'
  convos = Array.new(1000) do |i|
    { 'klass' => 'Conversation', 'id' => i, 'dbSymbol' => "c#{i}", 'csvFileId' => 600_000 + i,
      'blocks' => Array.new(50) { |j| { 'id' => "l#{j}", 'kind' => 'line', 'speaker' => { 'type' => 'character', 'character' => 'lyra' }, 'text' => j } } }
  end
  t = Benchmark.realtime { convos.each { |c| World::DialogueCompiler.compile_conversation(c) } }
  puts format('INFO compiling 1,000 conversations / 50,000 lines: %.1f ms (target < 5 s)', t * 1000)
  check('bench: conversation compile < 5 s', t < 5)
  big = World::DialogueCompiler.compile_conversation(convos[0])
  $said.clear
  interp.send(:create_fiber, proc { interp.send(:world_conversation, big) })
  t = Benchmark.realtime { interp.instance_variable_get(:@fiber).resume }
  puts format('INFO starting a conversation (first line on screen): %.3f ms (target < 5 ms)', t * 1000)
  check('bench: starting a conversation < 5 ms', t < 0.005)
  events = $game_map.events
  extra = (1..100).to_h do |i|
    e = events[20_001].dup
    e.instance_variable_set(:@id, 30_000 + i)
    e.instance_variable_set(:@x, i % 20)
    e.instance_variable_set(:@y, 30 + i / 20)
    [30_000 + i, e]
  end
  events.merge!(extra)
  frames = 6000
  t = Benchmark.realtime { frames.times { Graphics.frame_count += 1; World::Barks.update(:vp) } }
  puts format('INFO bark checks, 100 characters: %.4f ms per frame on average (target < 0.2 ms)', t * 1000 / frames)
  check('bench: bark checks < 0.2 ms per frame', t * 1000 / frames < 0.2)
  puts "#{$fails} failure(s)"
  exit(1) if $fails.positive?
end
