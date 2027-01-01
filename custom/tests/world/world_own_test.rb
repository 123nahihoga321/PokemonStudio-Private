# The player's own Pokémon in a scene (P2, World::Own in fork file 831): one body for each, whatever it is called; the party gathers; cries, names, bubbles; what happens
# to them meanwhile; skipping; other maps; who leaves when the talk is over. PSDK's own characters, player and map (stage_driver.rb), small stand-ins for the Pokémon;
# PSDK's real Pokémon: world_own_real_test.rb. The evening at a fire: camp_checks.rb (world_clock_test.rb). Studio's tiles: gather_studio.rb (world_stage_test.rb).
# Usage: ruby -W0 world_own_test.rb <PSDK scripts folder> <empty work folder> [bench]
require 'benchmark'
require 'fileutils'
HARNESS_DIR = ARGV[0]
require_relative 'stage_driver'
srand(21)
Mon = Struct.new(:name, :hp, :picture, :egg, :nick) do
  def egg? = egg == true
  def dead? = hp <= 0 || egg?
  def alive? = !dead?
  def max_hp = 30
  def given_name = nick || name
  def character_name = picture || name.downcase
  def cry = egg? ? '' : "Audio/SE/Cries/#{name}"
  def life = nil
  def equal_to?(other) = equal?(other)
end
module Audio; def self.se_play(file, *) = ($heard ||= []) << file; def self.bgm_position = 0; end
class FakeSystem
  attr_accessor :playing_bgm, :playing_bgs
  def bgm_play(audio, **) = @playing_bgm = audio
  def bgs_play(audio) = @playing_bgs = audio
end
class FakeScreen; def start_fade(*) = nil; end
# PSDK's followers as far as 831 asks them
module Yuki
  module FollowMe
    class << self
      def player_pokemon_entities = $actors.first(1)
      def player_pokemon_lets_go_entity = $actors.last(1)
    end
  end
end
Kernel.load(File.join(HARNESS_DIR, '4_Systems_831_World_Own_Pokemon.rb')) # its aliases find them now
2.times { Kernel.load(File.join(HARNESS_DIR, '4_Systems_831_World_Own_Pokemon.rb')) } # a second time changes nothing
class Interpreter
  private

  # PSDK's party screen is not here: $choose says who (world_named_test.rb has the real one)
  def world_scene_choose(*)
    chosen = $choose.shift or return 1
    @world_chosen = chosen
    return 0
  end
end
$choose = []

# ---- Studio data --------------------------------------------------------------------------------------------------------------------------
put('worldStates/v', klass: 'StateGroup', id: 1, dbSymbol: 'v', path: '', description: '', entries: [
      flags(1), { uid: 7, key: 'growlithe', type: 'named', scope: 'global', default: false, label: 'Growlithe', named: { free: false } }, { uid: 8, key: 'nobody', type: 'named', scope: 'global', default: false, label: 'Nobody yet', named: { free: false } }
    ])
put('characters/doran', klass: 'Character', id: 1, dbSymbol: 'doran', csvFileId: 700_001, sprite: 'npc_doran', lines: [], places: [{ key: 'p', map: 12, x: 20, y: 12, direction: 2 }])
put('characterTypes/sailor', klass: 'CharacterType', id: 1, dbSymbol: 'sailor', csvFileId: 720_000, sprites: %w[sailor], lines: [])
rest = { kind: 'rest', until: %w[morning], sameDay: false, price: nil, heals: 'half', before: '', after: '', ask: nil, refused: nil, poor: nil, sound: '', returnHere: false }
put('eventPlacements/map012', klass: 'EventPlacements', id: 12, dbSymbol: 'map012', mapId: 12, csvFileId: 740_012, nextUid: 9, placements: [
      { uid: 1, x: 10, y: 7, direction: 2, behaviours: [rest], appearance: { appearance: { characterName: 'campfire' } }, movement: { stepAnime: true } },
      { uid: 2, x: 25, y: 7, direction: 2, behaviours: [rest], appearance: { appearance: { characterName: 'bed' } } },
      { uid: 3, x: 4, y: 12, direction: 2, behaviours: [{ kind: 'door', to: { map: 13, x: 2, y: 2, direction: 2, door: 0, spot: '' } }] },
      { uid: 4, x: 20, y: 3, direction: 2, behaviours: [{ kind: 'sign', text: 4 }], appearance: { appearance: { characterName: 'sign' } }, movement: { stepAnime: true } }
    ])
$ground[12] = ['##############################', *Array.new(14) { "##{'.' * 28}#" }, '##############################']
$ground[12][11] = '#..###.......................#'
$ground[13] = ['############', *Array.new(10) { '#..........#' }, '############']
number = 0
scene = lambda do |name, blocks, **more|
  put("conversations/#{name}", { klass: 'Conversation', id: number += 1, dbSymbol: name, csvFileId: 600_000, character: '', blocks: blocks }.merge(more))
end
C = 'pokemon:chosen'
F = 'pokemon:first'
N = 'pokemon:named:7'
ALL = 'pokemon:party'
def gather(around = at(10, 7), **more) = block('gather', around: around, fallen: true, **more)
def choose(*then_) = block('choose_pokemon', asks: [], refuse: nil, canCancel: true, fallen: true, chosen: then_, cancelled: [], nobody: [])
def bubble(who, wait = true) = block('bubble', who: who, emotion: 'love', wait: wait)
def together(*parts) = block('together', blocks: parts)
GO = { map: 13, x: 5, y: 5, direction: 8 }.freeze
scene.('shown', [choose(appear(C, at(5, 5)), say, walk(C, at(8, 5)), turn(C, { direction: 8 }), block('hop', who: C, times: 1, wait: true), say, camera('follow', by(C)), say)])
scene.('one_body', [appear(F, at(5, 5)), say, choose, appear(C, at(6, 5)), say, appear(N, at(7, 5)), say, walk(F, at(7, 8)), say])
scene.('absent', [walk(F, at(5, 5)), turn(C, { direction: 2 }), appear('pokemon:named:8', at(5, 5)), appear(ALL, at(5, 5)), block('hop', who: ALL, times: 1, wait: true), say])
scene.('fire', [gather, say])
scene.('fire_awake', [gather(fallen: false), say])
scene.('fire_twice', [appear(F, at(13, 9)), gather, say, gather, say])
scene.('fire_choose', [gather, choose(walk(C, by('player')), say, bubble(C)), leave(ALL, seconds: 0.5), say])
scene.('fire_all', [gather, turn(ALL, { who: 'player' }), say, block('hop', who: ALL, times: 2, wait: true), bubble(ALL), turn('*', { direction: 8 }), bubble('*'), say])
scene.('fire_person', [gather(by('doran')), say])
scene.('fire_nowhere', [gather(at(3, 3, 13)), say])
scene.('fire_gone', [gather, block('go_to', to: GO), say, gather(at(5, 5, 13)), say])
scene.('fire_together', [together(gather, block('wait', seconds: 1), appear('doran', at(12, 9)).merge(start: { at: 0.5 })), say])
scene.('cries', [block('sound', do: 'cry', creature: '', who: F), choose(block('sound', do: 'cry', creature: '', who: C)), block('sound', do: 'cry', creature: '', who: 'pokemon:named:8'), say])
line = ->(speaker, text = 2) { block('line', speaker: speaker, text: text) }
scene.('speaks', [choose, line.({ type: 'pokemon', pokemon: 'chosen' }), line.({ type: 'pokemon', pokemon: 'named:7' }), line.({ type: 'pokemon', pokemon: 'named:8' }), line.({ type: 'name', nameText: 3 })])
scene.('there', [block('elsewhere', do: 'show', to: { map: 13, x: 5, y: 5, direction: 0, door: 0, spot: '' }, seconds: 0, name: false), appear(N, at(4, 5, 13)), say, block('elsewhere', do: 'back', to: nil, seconds: 0, name: false), say])
scene.('inner', [appear(F, by('player')), say])
scene.('outer', [block('scene', scene: 'inner'), walk(F, at(9, 9)), say])
scene.('changes', [appear(F, at(5, 5)), say, block('wait', seconds: 1), say])
scene.('leaves', [appear(F, at(5, 5)), say, walk(F, { kind: 'out' }), say])
scene.('posed', [appear(F, at(5, 5)), block('pose', who: F, do: 'take', picture: 'asleep', column: 1, motion: 'still', seconds: 1, wait: true, direction: 0), say, block('pose', who: F, do: 'end'), say])
scene.('extra', [appear('+rat', at(5, 5)), appear('+crate', at(6, 5)), say], cast: [{ key: 'rat', name: 'Rat', look: { creature: 'rattata', shiny: false } }, { key: 'crate', name: 'Crate', look: { picture: 'crate' } }])
scene.('behind', [gather, block('walk', who: F, to: { kind: 'behind', who: 'player' }, wait: false), walk('player', at(16, 9)), say])
$file_texts[600_000] = { 1 => 'Words.', 2 => 'Woof.', 3 => "{chosen}'s friend" }
$file_texts[700_001] = { 0 => 'Doran' }
$file_texts[720_000] = { 0 => 'Sailor' }
$file_texts[740_012] = { 4 => 'A sign.' }
log = compile
check('Studio2PSDK compiles the new step, the cry and the speaker', !log.match?(/unknown|rror/) && $game_data[:conversations][:fire].nodes.map(&:op).include?(:stage_gather))
Marshal.load(Marshal.dump($game_data))

# ---- helpers --------------------------------------------------------------------------------------------------------------------------------
DOG = ->(hp = 30) { Mon.new('Growlithe', hp, nil, nil, 'Ember') }
def party(*names) = names.map { |name| name.is_a?(Mon) ? name : Mon.new(name, 30) }
def begin_at(x, y, *team, named: nil, direction: 2)
  enter(x, y, direction)
  $actors = team
  $world.named[7] = named if named
  World.trace = true
  $heard = []
  $choose.clear
  Yuki::Particles.shown&.clear
end
def own = $game_map.events.each_value.select(&:world_pokemon)
def at_of(pokemon) = own.find { |event| event.world_pokemon.equal?(pokemon) }&.then { |event| [event.x, event.y] }
def sprites_of(event) = $scene.sprites.count { |sprite| sprite.character.equal?(event) }
# What is to be seen while each box is open
def watch(name, event = 0)
  seen = []
  open = Hash.new(0)
  took = play(name, event) do
    open[$said.size] += 1
    seen[$said.size - 1] = yield if $said.any? && open[$said.size] == 20
  end
  [seen, took]
end
def settle(count = 60) = capture { frames(count) }
# the pictures of a map that was left are PSDK's to throw away, which this harness does not play
def nobody_left?(pictures: true) = own.empty? && World::Stage.leftovers.empty? && World::Stage.extras.empty? && (!pictures || $scene.sprites.none? { |sprite| sprite.character.respond_to?(:world_pokemon) && sprite.character.world_pokemon })

# ---- one of them ------------------------------------------------------------------------------------------------------------------------------
karp, dog, chop = party('Magikarp', DOG.call, 'Machop')
begin_at(3, 3, karp, dog, chop)
$choose = [dog]
seen, = watch(:shown) { own.map { |event| [event.world_pokemon.name, event.x, event.y, event.direction, event.character_name, event.step_anime, event.is_pokemon, event.opacity, sprites_of(event)] } }
check('the chosen one appears, with its own picture, and moves on the spot', seen[0] == [['Growlithe', 5, 5, 2, 'growlithe', true, true, 255, 1]])
check('... walks, looks, hops, and the camera follows it', seen[1] == [['Growlithe', 8, 5, 8, 'growlithe', true, true, 255, 1]] && seen.size == 3)
check('nothing happened to it: still in the party, nothing of a scene is kept', $actors == [karp, dog, chop] && clean?)
leaving = own.map { |event| [event.through, event.opacity] }
capture { frames(8) }
half = own.map(&:opacity).first
settle
check('when the talk is over it fades out, and nobody has to walk round it', leaving.size == 1 && leaving[0][0] && half.between?(100, 200) && nobody_left?)

begin_at(3, 3, dog, karp, named: dog)
$choose = [dog]
seen, = watch(:one_body) { own.map { |event| [event.x, event.y] } }
check('first, chosen and named: one body', seen == [[[5, 5]], [[6, 5]], [[7, 5]], [[7, 8]]])
settle

begin_at(3, 3, karp, dog)
seen, = watch(:absent) { own.size }
check('a step for one that is not there is left out, and the console says so', seen == [0] && $log.scan(/is left out|gathers"|no such Pok/).size >= 4)
begin_at(3, 3, Mon.new('Egg', 1, 'pichu', true), karp, dog)
watch(:inner) { own.map { |event| event.world_pokemon.name } }.then { |seen_, _| check('eggs are never shown: the first is the first that has hatched', seen_ == [['Magikarp']]) }
settle

# ---- the party gathers ----------------------------------------------------------------------------------------------------------------------------
six = party(*%w[One Two Three Four Five Six])
begin_at(10, 8, *six, direction: 8)
ROUND = [[9, 7], [11, 7], [10, 5], [9, 9], [11, 9], [7, 7]].freeze
opacities = []
took = play(:fire) { opacities << own.map(&:opacity) }
check('six round the fire: a ring, a free tile between two, none in front of the fire or the player', six.map { |one| at_of(one) } == ROUND && took.positive?)
check('... each looks at the fire', own.map(&:direction) == [6, 4, 2, 8, 8, 6])
check('... they come out one after the other', opacities.map(&:size).uniq == [1, 2, 3, 4, 5, 6] && opacities.any? { |list| list.size == 2 && list[0] > list[1] })
settle
check('... and all leave again', nobody_left?)
begin_at(10, 8, *six.first(2))
play(:fire)
check('two: left and right of it', six.first(2).map { |one| at_of(one) } == ROUND.first(2))
fallen = Mon.new('Fallen', 0)
begin_at(10, 8, six[0], fallen)
seen, = watch(:fire) { own.map { |event| [event.world_pokemon.name, event.step_anime] } }
check('a fallen one comes too, and stands still', seen[0] == [['One', true], ['Fallen', false]])
begin_at(10, 8, six[0], fallen)
seen, = watch(:fire_awake) { own.map { |event| event.world_pokemon.name } }
check('... unless the step says no', seen[0] == ['One'])
begin_at(10, 8, *six.first(3))
seen, = watch(:fire_twice) { own.size.then { |count| [count, at_of(six[0]), at_of(six[1])] } }
check('who is there already stays where they are; a second time nobody comes', seen == [[3, [13, 9], [9, 7]], [3, [13, 9], [9, 7]]])
begin_at(10, 8, *six)
$choose = [six[3]]
seen, = watch(:fire_choose) { [own.size, at_of(six[3])] }
check('everybody gathers, one is chosen, that one walks to the player', seen[0][0] == 6 && (seen[0][1][0] - 10).abs + (seen[0][1][1] - 8).abs == 1)
check('"everybody in the party is gone": all at once', seen[1] == [0, nil] && nobody_left?)
begin_at(10, 8, *six.first(3))
seen, = watch(:fire_all) { own.map { |event| [event.direction, event.world_actor.nil?] } }
check('all of them look at the player', seen[0].map(&:first) == [2, 2, 2])
check('... hop, have a bubble; "everyone in the picture" means them too', seen[1].map(&:first) == [8, 8, 8] && Yuki::Particles.shown.count { |_, one| one.respond_to?(:world_pokemon) && one.world_pokemon } == 6)
begin_at(10, 8, *six)
play(:fire_person)
check('round somebody', six.map { |one| at_of(one) }.first(2) == [[19, 12], [21, 12]] && six.all? { |one| (at_of(one)[0] - 20).abs + (at_of(one)[1] - 12).abs <= 3 })
begin_at(10, 8, *six)
play(:fire_nowhere)
check('a place on another map: left out', own.empty? && $log.include?('gathers round nothing'))

$ground[14] = ['######', '#....#', '######', '######']
begin_at(1, 1, *six, direction: 6)
capture { $game_map.setup(14); $game_player.moveto(1, 1) }
scene.('narrow', [gather(at(2, 1, 14)), say])
compile
begin_at(3, 3, *six)
enter(1, 1, 6, 14)
$actors = six
World.trace = true
play(:narrow)
check('too little room: who finds no tile stays out, and the console says who', six.map { |one| at_of(one) } == [[3, 1], [4, 1], nil, nil, nil, nil] && $log.scan('finds no free tile').size == 4)
$ground[15] = ['############', '#..........#', '#.########.#', '#..........#', '#..........#', '############']
door_at = { uid: 1, x: 5, y: 3, direction: 2, behaviours: [{ kind: 'door', to: { map: 13, x: 2, y: 2, direction: 2, door: 0, spot: '' } }] }
put('eventPlacements/map015', klass: 'EventPlacements', id: 15, dbSymbol: 'map015', mapId: 15, csvFileId: 740_015, nextUid: 9, placements: [door_at])
compile
enter(9, 4, 2, 15)
tiles = World::Own.tiles(5, 2)
check('round a stove in a wall: only where one gets to, not behind it; never in a doorway', tiles.all? { |_, y| y >= 3 } && !tiles.include?([5, 3]) && !tiles.include?([5, 4]) && tiles.include?([4, 3]))
enter(5, 1, 2, 15)
check('not behind a wall, however near', World::Own.tiles(5, 1).none? { |_, y| y > 2 })

# ---- cries and names ------------------------------------------------------------------------------------------------------------------------------
begin_at(3, 3, karp, dog)
$choose = [dog]
play(:cries)
check('their own cries', $heard == ['Audio/SE/Cries/Magikarp', 'Audio/SE/Cries/Growlithe'] && $log.include?('no cry is heard'))
begin_at(3, 3, karp, dog, named: karp)
$choose = [dog]
play(:speaks)
check('above the box stands what the player calls it, also in a name typed by hand', $said.map { |text| text[/name=([^;\]]*)/, 1] } == ['Ember', 'Magikarp', 'Nobody yet', "Ember's friend"])

# ---- what happens meanwhile --------------------------------------------------------------------------------------------------------------------------
begin_at(3, 3, karp = Mon.new('Magikarp', 30), dog)
seen, = watch(:changes) { own.map { |event| [event.character_name, event.step_anime] }.tap { karp.picture = 'gyarados'; karp.hp = 0 } }
check('it evolves and falls in the middle of a scene: its picture follows', seen == [[['magikarp', true]], [['gyarados', false]]])
settle
begin_at(3, 3, karp = Mon.new('Magikarp', 30), dog)
seen, = watch(:posed) { own.map(&:character_name).tap { karp.picture = 'gyarados' } }
check('... not over a pose, but after it', seen == [['asleep'], ['gyarados']])
settle
begin_at(3, 3, karp, dog)
seen, = watch(:leaves) { own.size.tap { $actors.delete(karp) } }
check('sent away while it is seen: it stays until a step lets it leave (who is meant is somebody else then)', seen == [1, 1])
settle
check('... and is gone with the talk', nobody_left?)
begin_at(3, 3, karp, dog, named: gone = Mon.new('Ember', 30))
seen, = watch(:there) { [World.elsewhere?, own.map { |event| event.world_pokemon.name }] }
check('a named one is shown also when it is away, on another map without the player', seen == [[true, ['Ember']], [false, []]] && !$actors.include?(gone))
settle
check('... nobody is left behind there', nobody_left?(pictures: false))
begin_at(10, 8, *six)
seen, = watch(:fire_gone) { [$game_map.map_id, own.size, $scene.sprites.size] }
check('"Go to": they stay behind, and can gather again there', seen.map { |one| one.first(2) } == [[13, 0], [13, 6]])
settle
check('... nobody is left', nobody_left?(pictures: false))
begin_at(3, 3, karp, dog)
seen, = watch(:outer) { own.map { |event| [event.x, event.y] } }
check('a scene inside another has the same one', seen.map(&:size) == [1, 1] && seen[1] == [[9, 9]])
settle
begin_at(10, 8, *six.first(2))
play(:behind)
check('one of them walks behind the player', at_of(six[0]) == [15, 9])
settle

# two scenes of one talk: as the lines of somebody, or what comes before and after a night
twice = lambda do |*names|
  $game_system.map_interpreter.setup([World::Events.command(355, ['']), World::Events.command(0, [])], 0)
  block_ = proc { names.each { |name| world_conversation(data_conversation(name)); bodies = own.map(&:object_id); ($between ||= []) << bodies; 30.times { Fiber.yield(false) } } }
  $between = []
  interpreter = $game_system.map_interpreter
  interpreter.send(:create_fiber, block_)
  capture { 3000.times { interpreter.instance_variable_get(:@fiber) ? (frame if interpreter.instance_variable_get(:@fiber)) : break } }
end
begin_at(10, 8, *six.first(3))
twice.(:fire, :fire_twice)
check('two scenes of one talk: still the same bodies, never two of one', $between[0].size == 3 && $between[0].sort == $between[1].sort)
settle
check('... they leave when the talk is over', nobody_left?)
other = Interpreter.new
begin_at(10, 8, *six.first(3))
play(:fire)
World::Stage.leftovers.each { |event| event.world_teller = 1 }
World::Own.forget
World::Own.talk_over(other)
settle
check('the end of another talk sends nobody away', own.size == 3)
World::Stage.leftovers.each { |event| event.world_teller = nil }
World::Own.talk_over(other)
settle
check('... who belongs to no talk goes with any', nobody_left?)

# ---- extras that are a Pokémon, PSDK's followers, the fire ------------------------------------------------------------------------------------------
begin_at(3, 3, karp)
seen, = watch(:extra) { extras.map(&:step_anime) }
check('an extra that is a Pokémon moves on the spot as well, a crate does not', seen[0] == [true, false])
begin_at(10, 8, karp, dog)
followers = []
play(:fire) { followers << Yuki::FollowMe.player_pokemon_entities.size + Yuki::FollowMe.player_pokemon_lets_go_entity.size }
settle
check('one that follows the player is not seen twice, and is back after the talk', followers.first == 1 && followers.last.zero? && Yuki::FollowMe.player_pokemon_entities == [karp] && Yuki::FollowMe.player_pokemon_lets_go_entity == [dog])
things = [1, 2, 4].map { |uid| $game_map.events.each_value.find { |event| event.is_a?(World::PlacedEvent) && event.placement.uid == uid } }
check('the fire moves; a bed and a sign do not', things.map(&:step_anime) == [true, false, false] && things.all? { |event| !event.instance_variable_get(:@walk_anime) })
patterns = []
capture { 120.times { frame; patterns << things.map(&:pattern) } }
check('... four pictures one after the other, the others none', patterns.map(&:first).uniq.sort == [0, 1, 2, 3] && patterns.map { |all| all.drop(1) }.uniq == [[0, 0]])

# ---- skipped --------------------------------------------------------------------------------------------------------------------------------------------
skip_at = lambda do |name, frame_|
  count = 0
  play(name) { World::Skip.start if (count += 1) == frame_ }
  own.map { |event| [event.world_pokemon.name, event.x, event.y, event.direction, event.character_name] }.sort
end
%i[fire fire_all behind fire_together].each do |name|
  results = [nil, 1, 9, 25, 70].map do |frame_|
    begin_at(10, 8, *six)
    skip_at.(name, frame_)
  end
  check("#{name}: skipped at any time leaves the same as watched", results.uniq.size == 1 && results[0].size == 6)
end
begin_at(10, 8, *six)
took = play(:fire_together)
check('"at the same time" with the party: it waits until all are out', took.positive? && own.size == 6)

# ---- "Play from here" ----------------------------------------------------------------------------------------------------------------------------------------
begin_at(10, 8, *six)
blocks = [gather, appear(C, at(13, 9)), appear(N, at(5, 5))].map { |one| JSON.parse(JSON.dump(one)) }
capture { Interpreter.new.world_stage_prepare(data_conversation(:fire), blocks, 0, nil, nil, six[2]) }
check('from a later step: they are where the steps before left them, at once', own.size == 6 && at_of(six[2]) == [13, 9] && own.all? { |event| event.opacity == 255 })

# ---- nobody is left behind ------------------------------------------------------------------------------------------------------------------------------------
pick = ->(*list) { list[rand(list.size)] }
random_step = lambda do |map|
  place = -> { at(1 + rand(9), 1 + rand(9), map) }
  who_ = -> { pick.(C, F, N, ALL, 'player', 'doran') }
  one_ = -> { pick.(C, F, N) }
  case rand(12)
  when 0, 1 then gather(place.call, fallen: pick.(true, false))
  when 2 then appear(one_.call, place.call, seconds: pick.(0, 0.3))
  when 3 then leave(pick.(C, F, N, ALL), seconds: pick.(0, 0.3))
  when 4 then walk(one_.call, pick.(place.call, OUT, by('player'), { kind: 'behind', who: 'player' }), wait: pick.(true, false)).then { |step| step[:to][:kind] == 'behind' ? step.merge(wait: false) : step }
  when 5 then turn(who_.call, { direction: pick.(2, 4, 6, 8) }, keep: pick.(true, false))
  when 6 then choose(say)
  when 7 then together(appear(one_.call, place.call), walk('player', place.call), bubble(ALL), gather(place.call))
  when 8 then walk('player', place.call)
  when 9 then block('hop', who: who_.call, times: 1, wait: pick.(true, false))
  when 10 then bubble(who_.call, false)
  else say
  end
end
RANDOM = 150
RANDOM.times do |i|
  map = 12
  blocks = Array.new(6 + rand(8)) do
    case rand(9)
    when 0
      map = pick.(12, 13)
      block('go_to', to: { map: map, x: 1 + rand(8), y: 1 + rand(8), direction: 2 })
    when 1 then [block('elsewhere', do: 'show', to: { map: 25 - map, x: 4, y: 4, direction: 0, door: 0, spot: '' }, seconds: 0, name: false), random_step.(25 - map), random_step.(25 - map), pick.(block('elsewhere', do: 'back', to: nil, seconds: 0, name: false), say)]
    else random_step.(map)
    end
  end
  scene.("random#{i}", blocks.flatten)
end
compile
bad = []
twins = []
RANDOM.times do |i|
  team = Array.new(1 + rand(6)) { |n| Mon.new("P#{n}", pick.(0, 30, 30), nil, rand(8).zero?) }
  team[0].hp = 30
  begin_at(10, 8, *team, named: pick.(team.last, Mon.new('Away', 30)))
  $choose = Array.new(9) { pick.(nil, *team.reject(&:egg?)) }
  stop = rand(3).zero? ? rand(200) : nil
  count = 0
  took = play(:"random#{i}", 0, 20_000) do
    World::Skip.start if (count += 1) == stop
    bodies = own
    twins << i if bodies.map { |event| event.world_pokemon.object_id }.uniq.size != bodies.size || bodies.any? { |event| event.world_pokemon.egg? }
  end
  settle
  ids = team.map(&:object_id)
  bad << [i, took, own.size] unless took.positive? && nobody_left?(pictures: false) && clean? && $actors.map(&:object_id) == ids && !World.elsewhere? && team.reject(&:egg?).none? { |one| World::Own.seen?(one) }
rescue StandardError => e
  bad << [i, e.class, e.message, e.backtrace.first(3)]
end
puts bad.first(3).map(&:inspect) unless bad.empty?
check("#{RANDOM} random scenes with the party, 'Go to' and 'meanwhile': nobody is left behind", bad.empty?)
check('... and nobody is ever there twice, and no egg', twins.empty?)

# ---- how long it takes ----------------------------------------------------------------------------------------------------------------------------------------------
if ARGV[2] == 'bench'
  begin_at(10, 8, *six)
  base = Array.new(5) { Benchmark.realtime { capture { frames(600) } } }.min
  count = 0
  play(:fire) { break if (count += 1) > 120 }
  with = Array.new(5) { Benchmark.realtime { capture { 600.times { World::Stage.frame; own.each(&:update) } } } }.min
  puts format('  a frame of the map %.3f ms; what six of them in the picture take %.3f ms', base * 1000 / 600, with * 1000 / 600)
  check('six in the picture: under 0.1 ms a frame', with / 600 < 0.0001)
  time = Array.new(20) { Benchmark.realtime { World::Own.tiles(10, 7) } }.min * 1000
  puts format('  finding their tiles %.2f ms', time)
  check('finding their tiles: under 2 ms', time < 2)
end
puts $fails.zero? ? 'All tests of the own Pokémon passed' : "#{$fails} FAILED"
exit($fails.zero? ? 0 : 1)
