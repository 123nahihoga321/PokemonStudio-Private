# Choosing, changing and naming a Pokémon (P1.3) with all of PSDK's scripts (whole_game.rb): names through boxes, daycare, evolution and a save; what the player cannot do
# with a named one; every change; the step of a scene on PSDK's real party screen; checkpoints; what Studio saved.
# Usage: ruby -W0 world_named_test.rb <PSDK scripts folder> [Studio export folder]
SCRIPTS = ARGV[0]
require_relative 'whole_game'
srand(5)
write_studio
evolves = ->(into, level) { [{ dbSymbol: into, form: 0, conditions: [{ type: 'minLevel', value: level }] }] }
creature(129, 'magikarp', [20, 10, 55, 80, 15, 20], evolutions: evolves.('gyarados', 20), moves: %w[tackle splash])
creature(130, 'gyarados', [95, 125, 79, 81, 60, 100])
creature(66, 'machop', [70, 80, 50, 35, 35, 35])
creature(58, 'growlithe', [55, 70, 45, 60, 70, 50])
file = 'Data/Studio/pokemon/growlithe.json'
data = JSON.parse(File.read(file))
data['forms'][0]['moveSet'].push({ klass: 'LevelLearnableMove', move: 'strength', level: 12 }, { klass: 'LevelLearnableMove', move: 'splash', level: 14 })
File.write(file, JSON.dump(data))
%w[tackle splash strength cut fly].each_with_index { |name, i| move(i + 1, name, 40) }
%w[oran_berry amulet].each_with_index { |name, i| put("items/#{name}", { klass: 'Item', id: 9 + i, dbSymbol: name, icon: '1', price: 1, socket: 1, position: 0, isBattleUsable: false, isMapUsable: false, isLimited: true, isHoldable: true, flingPower: 0 }) }
entry = ->(uid, key, type, **more) { { uid: uid, key: key, type: type, scope: 'global', default: false }.merge(more) }
one = ->(*asks, who: 'one') { { 'kind' => 'pokemon', 'who' => who, 'asks' => asks.map { |ask| ask.transform_keys(&:to_s) } } }
KARP = { ask: 'species', pokemon: 'magikarp' }.freeze
at = ->(place, **more) { one.({ ask: 'where', is: place, **more }, who: 'named:1') }
change = ->(what, who = 'chosen', **more) { { kind: 'change_pokemon', who: who, do: what }.merge(more) }
put('worldStates/m', { klass: 'StateGroup', id: 1, dbSymbol: 'm', path: 'camp', description: '', entries: [
      entry.(1, 'growlithe', 'named', label: 'Growlithe', named: { free: false }), entry.(2, 'carrier', 'named', label: 'The carrier', named: { free: true }), entry.(3, 'burned', 'moment', label: 'The night', moment: { text: nil, see: true }),
      entry.(4, 'wary', 'number', default: 0, scope: 'pokemon'), entry.(5, 'alone', 'situation', when: { all: [at.('away')] }, then: [{ kind: 'set_state', uid: 6, value: true }], repeat: 'every'), entry.(6, 'lonely', 'flag', switchId: 300)
    ] })
said = ->(id, text) { { id: id, kind: 'line', speaker: { type: 'narrator' }, text: text, effects: [] } }
scene = ->(name, id, blocks) { put("conversations/#{name}", { klass: 'Conversation', id: id, dbSymbol: name, csvFileId: 700_001, blocks: blocks }) }
choose = ->(**more) { { id: 'c', kind: 'choose_pokemon', asks: [], refuse: nil, canCancel: true, fallen: false, chosen: [said.('1', 1)], cancelled: [said.('2', 2)], nobody: [said.('3', 3)] }.merge(more) }
does = ->(*effects) { { id: 'e', kind: 'effects', effects: effects } }
scene.('strong', 1, [choose.(asks: [{ ask: 'move', move: 'strength' }], refuse: 4), said.('4', 5)])
scene.('sent', 2, [choose.(chosen: [does.(change.('name', name: 2), change.('away')), said.('1', 1)])])
scene.('must', 3, [choose.(canCancel: false, fallen: true), does.(change.('learn', move: 'fly'), change.('nickname'), { kind: 'moment', uid: 3, who: 'chosen' })])
scene.('carried', 5, [choose.(chosen: [does.(change.('name', name: 2), change.('away', 'named:2'))])])
scene.('open', 4, [choose.(notLast: false, chosen: [does.(change.('leave'))])])
$texts[700_001] = { 0 => 'x', 1 => '{chosen} it is.', 2 => 'Another time, then.', 3 => 'Nobody can do it.', 4 => '{chosen} is not strong enough.', 5 => 'Goodbye, {named:growlithe} and {named:carrier}.' }
$texts[18] = { 62 => 'grew!' }
begin_game
STATE = PFM.game_state
NAMED = World::Named
def make(name, level, **more) = PFM::Pokemon.generate_from_hash({ id: name, level: level, no_shiny: true, stats: [0] * 6, nature: 0 }.merge(more))
def fresh(*party)
  $actors.clear
  $storage.boxes.each { |box| box.content.fill(nil) }
  $world.away.clear
  $world.named.clear
  party.each { |pokemon| STATE.add_pokemon(pokemon) }
  party.first
end
def nobody(chosen = nil) = World::Context.new(nil, 1).tap { |context| context.chosen = chosen }
def ask?(json, context = nil) = World::Conditions.build(JSON.parse(JSON.dump(json))).call(context)
def run(*effects, chosen: nil) = World::Effects.build(JSON.parse(JSON.dump(effects))).call(nobody(chosen))
$warned = []
World.define_singleton_method(:warn_once) { |text| $warned << text; nil }

# ---- a name -------------------------------------------------------------------------------------------------------------------------------------------
check('nobody has the name yet', ask?(at.('nobody')) && !ask?(at.('party')) && !ask?(at.('gone', no: true).tap { |json| json['asks'] << KARP.transform_keys(&:to_s) }) && ask?(at.('party', no: true)))
check('nothing else is true of nobody, also not turned round', !ask?(one.({ ask: 'move', move: 'fly', no: true }, who: 'named:1')) && !ask?(one.(who: 'named:1')))
fresh(chop = make(:machop, 20))
run({ kind: 'give_pokemon', pokemon: 'growlithe', level: 11, nickname: 'Ember', name: 1 })
dog = $actors.last
check('given with a name', NAMED.pokemon(1).equal?(dog) && ask?(at.('party')) && ask?(one.({ ask: 'species', pokemon: 'growlithe' }, { ask: 'level', op: 'eq', value: 11 }, who: 'named:1')))
check('a question about a named one chooses nobody', nobody.tap { |context| ask?(at.('party'), context) }.chosen.nil?)
check('{named:…}: by its key or its full name; the name itself while nobody has it', World::Dialogue.fill('{named:growlithe} {named:camp.growlithe} {named:carrier} {named:x}', nobody) == 'Ember Ember The carrier {named:x}')
$actors.delete(dog)
$storage.store(dog)
check('in a box', NAMED.where(dog) == 'box' && ask?(at.('box')))
NAMED.take_out(dog)
$storage.battle_boxes[0].content[2] = dog
check('in a battle box', NAMED.where(dog) == 'box' && NAMED.take_out(dog) && NAMED.where(dog) == 'gone')
$daycare = STATE.daycare
$daycare.store(3, make(:machop, 5))
$daycare.store(3, dog)
check('at the daycare, and out of it', NAMED.where(dog) == 'daycare' && NAMED.take_out(dog) && NAMED.where(dog) == 'gone' && $daycare.get_pokemon(3, 0, :db_symbol) == :machop && !$daycare.full?(3))
$actors << dog
Interpreter.new.steal_pokemon([1])
check('taken from the player by PSDK\'s own command: away', NAMED.where(dog) == 'away')
Interpreter.new.retrieve_stolen_pokemon
$storage.other_party = []
check('... and back', NAMED.where(dog) == 'party')
karp = make(:magikarp, 21)
STATE.add_pokemon(karp)
run(change.('name', name: 2), chosen: karp)
karp.evolve(130, 0)
check('evolved and with another nickname it is still the same one', karp.db_symbol == :gyarados && NAMED.pokemon(2).equal?(karp) && ask?(one.({ ask: 'species', pokemon: 'gyarados' }, who: 'named:2')))
$storage.store($actors.delete(karp))
saved = Marshal.load(Marshal.dump(STATE))
check('after a save and a load it is one and the same', saved.world.named[1].equal?(saved.actors[1]) && saved.world.named[2].equal?(saved.storage.boxes.flat_map(&:content).compact.first))
old = Marshal.load(Marshal.dump($world))
%i[@named @away].each { |name| old.remove_instance_variable(name) }
old.instance_variable_set(:@version, 8)
check('a save of before', old.migrate!.named == {} && old.away == [] && old.version == 9)
run(change.('name', name: 2), chosen: chop)
check('the name goes to another one', NAMED.pokemon(2).equal?(chop) && NAMED.names_of(karp).empty?)

# ---- what the player cannot do ------------------------------------------------------------------------------------------------------------------------------
check('a named one is kept, one whose name allows it is not', NAMED.kept?(dog) && !NAMED.kept?(chop) && !NAMED.kept?(karp))
class GamePlay::PokemonStorage
  attr_writer :current_pokemon, :current_pokemons
  attr_reader :told
  def display_message(text) = (@told = text)
  def world_named_release_pokemon = (@told = :released)
  def world_named_release_selected = (@told = :released)
end
box = GamePlay::PokemonStorage.allocate
box.current_pokemon = dog
check('releasing it', box.send(:release_pokemon) == 'Ember cannot be released.')
box.current_pokemon = chop
check('... another one as before', box.send(:release_pokemon) == :released)
box.current_pokemons = [chop, nil, dog]
check('several, with it among them: nobody goes', box.send(:release_selected_pokemon) == 'Ember cannot be released: nobody was.')
online = GamePlay::PokemonTradeStorage.allocate
online.instance_variable_set(:@party, $actors)
online.current_pokemon = dog
online.send(:trade_pokemon)
refused = [online.told, online.instance_variable_get(:@return_data)]
online.current_pokemon = chop
online.send(:trade_pokemon)
check('the box for trades', refused == ['Ember cannot be traded.', nil] && online.instance_variable_get(:@return_data) == 31 + $actors.index(chop))
trader = Interpreter.new
trader.define_singleton_method(:message) { |text, *| @told = text }
trader.npc_trade_sequence($actors.index(dog), make(:magikarp, 5))
check('a trade: it stays', trader.instance_variable_get(:@told) == 'Ember cannot be traded.' && NAMED.where(dog) == 'party')

# ---- going and coming back --------------------------------------------------------------------------------------------------------------------------------------
World::Situations.on_game_ready
World::Situations.update
$world.day = 3
run(change.('away', 'named:1'))
World::Situations.update
check('goes away: not lost; a situation sees it', NAMED.where(dog) == 'away' && $actors == [chop] && World::State.get('camp.lonely') == true)
check('what is said and changed of it goes on', (run(change.('friendship', 'named:1', amount: 500), { kind: 'moment', uid: 3, who: 'named:1' }, { kind: 'add_state', uid: 4, amount: 5, owner: 'named:1' }); dog.loyalty == 255 && dog.life.moment(:author, 3) && dog.life.values[4] == 5))
$world.day = 40
run(change.('back', 'named:1'))
check('comes back, with its story: 37 days', $actors.last.equal?(dog) && $world.away.empty? && dog.life.moment(:back).data[:days] == 37)
run(change.('back', 'named:1'))
check('back when it is there already: nothing', $actors.count { |pokemon| pokemon.equal?(dog) } == 1)
run(change.('leave', 'named:1'))
gone = NAMED.where(dog)
run(change.('back', 'named:1'))
check('even from "gone"', gone == 'gone' && NAMED.where(dog) == 'party')
run(change.('away', 'named:1'))
4.times { STATE.add_pokemon(make(:magikarp, 5)) }
STATE.add_pokemon(make(:magikarp, 5)) while $actors.size < 6
run(change.('back', 'named:1'))
check('a full party: into a box', NAMED.where(dog) == 'box')
fresh(chop)
NAMED.call(1, chop)
run(change.('away', 'named:1'), change.('leave', 'named:1'))
check('the last one that can fight stays', NAMED.where(chop) == 'party' && $warned.last.include?('last one'))
STATE.add_pokemon(weak = make(:magikarp, 5))
weak.hp = 0
egg = make(:growlithe, 1)
egg.egg_init
$actors << egg
run(change.('leave', 'named:1'))
check('fallen ones and eggs do not count', NAMED.where(chop) == 'party')
run(change.('leave'), chosen: weak)
check('one that has fallen can go; without a name it is gone', $actors == [chop, egg] && NAMED.where(weak) == 'gone')
STATE.add_pokemon(make(:magikarp, 5))
run(change.('away'), chosen: $actors.last)
check('who has no name does not go "away"', $actors.size == 3 && $warned.last.include?('no name'))
check('nobody was given the name: nothing, and the console says so', (run(change.('heal', 'named:2')); $warned.last.include?('nobody was given it')))

# ---- the changes ---------------------------------------------------------------------------------------------------------------------------------------------------
fresh(chop = make(:machop, 20), dog = make(:growlithe, 11))
all = [chop, dog]
run(change.('hurt', 'party', percent: 40))
check('everybody is hurt by a part of their full health', all.all? { |one| one.hp == one.max_hp - (one.max_hp * 0.4).round })
run(change.('hurt', 'party', percent: 90))
check('nobody falls', all.map(&:hp) == [1, 1])
run(change.('hurt', 'party', percent: 90, fall: true))
check('they may fall, but not the last one that can fight', all.map(&:hp) == [0, 1])
run(change.('hurt', 'party', percent: 10))
check('one that has fallen is not hurt', chop.hp.zero?)
dog.skills_set[0].pp = 1
dog.status = 1 if dog.respond_to?(:status=)
run(change.('heal', 'party'))
check('healed: health, state, moves', all.all? { |one| one.hp == one.max_hp && !one.status? } && dog.skills_set[0].pp == dog.skills_set[0].ppmax)
dog.loyalty = 10
run(change.('friendship', amount: -30), chosen: dog)
check('friendship stays between 0 and 255', dog.loyalty.zero?)
dog.hp = 5
missing = dog.max_hp - 5
run(change.('exp', amount: 1), chosen: dog)
check('a little experience', dog.level == 11 && dog.exp == dog.exp_list[11] + 1)
run(change.('exp', amount: 2, unit: 'level'), chosen: dog)
check('two levels, with the move of the first; it stays as hurt as it was', dog.level == 13 && dog.exp == dog.exp_list[13] && dog.skills_set.map(&:db_symbol) == %i[tackle strength] && dog.max_hp - dog.hp == missing)
run(change.('exp', amount: 10_000_000), chosen: dog)
check('never above the highest level', dog.level == 100 && dog.exp == dog.exp_list[100])
STATE.level_max_limit = 30
run(change.('exp', amount: 50, unit: 'level'), chosen: chop)
STATE.level_max_limit = 100
check('... nor above a limit of the game', chop.level == 30)
run(change.('learn', move: 'cut'), change.('learn', move: 'cut'), chosen: dog)
check('learns a move once', dog.skills_set.map(&:db_symbol) == %i[tackle strength splash cut])
run(change.('learn', move: 'fly'), chosen: dog)
check('a fifth where nobody can ask: it can be reminded of it', dog.skills_set.size == 4 && dog.remindable_skills.include?(:fly))
run(change.('forget', move: 'cut'), change.('forget', move: 'fly'), chosen: dog)
check('forgets one', dog.skills_set.map(&:db_symbol) == %i[tackle strength splash])
%w[tackle splash strength].each { |name| run(change.('forget', move: name), chosen: dog) }
check('never its only one', dog.skills_set.size == 1)
run(change.('get_item', item: 'oran_berry'), change.('get_item', item: 'amulet'), chosen: dog)
check('gets an item, what it held goes to the bag', dog.item_db_symbol == :amulet && $bag.item_quantity(:oran_berry) == 1)
run(change.('give_item'), change.('give_item'), chosen: dog)
check('gives it to the player', dog.item_hold.to_i.zero? && $bag.item_quantity(:amulet) == 1)
run(change.('nickname', text: ' Ash '), chosen: dog)
check('a nickname of the author', dog.given_name == 'Ash')
run(change.('nickname'), change.('learn', move: 'gone'), change.('name', name: 3), chosen: dog)
check('what cannot be done is told', $warned.last(3).size == 3 && dog.given_name == 'Ash')
check('an unknown change is a broken one', begin
  run(change.('dance'), chosen: dog)
  false
rescue ArgumentError
  true
end)
seen = 0
World::Signals.subscribe(:'pokemon.changed') { seen += 1 }
run(change.('heal', 'party'))
check('whoever asks about Pokémon looks again', seen == 1)

# ---- in a scene, on PSDK's party screen ----------------------------------------------------------------------------------------------------------------------------------
class Interpreter
  attr_reader :spoken
  def play(scene)
    @spoken = []
    create_fiber(proc { @result = world_conversation(data_conversation(scene)) ; @kept = @world_chosen })
    @fiber.resume
    @spoken
  end
  attr_reader :kept
  def message(text, *) = (@spoken << text.sub(/\A:\[.*?\]:/, ''); 0)
end
$game_map.instance_variable_set(:@events, {}) unless $game_map.events
$keys = []
Input.define_singleton_method(:trigger?) { |key| $keys.first == key }
Input.define_singleton_method(:repeat?) { |key| $keys.first == key }
Input.define_singleton_method(:press?) { |_| false }
Mouse.define_singleton_method(:moved) { false } if defined?(Mouse)
Mouse.define_singleton_method(:trigger?) { |_| false } if defined?(Mouse)
%i[play_decision_se play_cancel_se play_cursor_se play_buzzer_se].each { |name| Object.define_method(name) { nil } }
$screens = []
class GamePlay::Party_Menu
  attr_reader :team_buttons, :told, :dark, :title
  def display_message(text, *) = (@told ||= []) << text
  def show_black_frame = nil
  def hide_black_frame = nil
  # the player, a key at a time; the little menu beside a Pokémon always answers with its first line
  def drive(keys)
    @running = true
    create_graphics
    @dark = @team_buttons.map { |button| button.stack.first.opacity == World::Choosing::DARK }
    keys.each { |key| break unless @running; $keys = [key]; update_inputs }
    $keys = []
    raise 'the screen is still open' if @running
  end
end
class PFM::Choice_Helper; def display_choice(*, **) = (@choices.first[:on_validate].call; 0); end
Graphics.define_singleton_method(:sort_z) { nil }
Door = Struct.new(:keys) do
  def call_scene(kind, *args, **options)
    screen = kind.new(*args, **options)
    $screens << screen
    screen.drive(keys)
    yield(screen)
  end
  def window_message_close(_) = ($closed = true)
end
class PFM::Pokemon; def level_pokemon_number = level.to_s; end # needs the project's fonts
def at_the_door(*keys) = GamePlay.define_singleton_method(:current_scene) { $scene = Door.new(keys) }
talker = Interpreter.new
fresh(chop = make(:machop, 20), dog = make(:growlithe, 12), egg = make(:growlithe, 1).tap(&:egg_init))
dog.learn_skill(:strength)
at_the_door(:A, :RIGHT, :A)
words = talker.play(:strong)
screen = $screens.last
check("one that does not fit says why, with its own name (#{screen.told})", screen.told == ['Machop is not strong enough.'])
check('those who cannot be chosen are darker', screen.dark == [true, false, true])
check("the one that fits is chosen (#{words})", words == ['Growlithe it is.', 'Goodbye, Growlithe and The carrier.'] && talker.kept.equal?(dog))
check('it is over with the talk', talker.instance_variable_get(:@world_chosen).nil?)
at_the_door(:B)
check('the player changes their mind', talker.play(:strong).first == 'Another time, then.' && talker.kept.nil?)
dog.forget_skill(:strength)
$screens.clear
check('nobody fits: no screen is opened', talker.play(:strong).first == 'Nobody can do it.' && $screens.empty?)
dog.learn_skill(:strength)
dog.hp = 0
check('one that has fallen cannot be chosen', talker.play(:strong).first == 'Nobody can do it.')
check('somebody who is sent away later must not be the last: the step knows it by itself', data_conversation(:sent).nodes.find { |node| node.op == :scene_choose }.args[:not_last] == true && data_conversation(:strong).nodes.find { |node| node.op == :scene_choose }.args[:not_last] == false)
check('... also when it leaves by the name it got', data_conversation(:carried).nodes.find { |node| node.op == :scene_choose }.args[:not_last] == true)
check('... so nobody fits here', talker.play(:sent) == ['Nobody can do it.'])
dog.hp = dog.max_hp
$keys = []
at_the_door(:RIGHT, :RIGHT, :A, :LEFT, :A)
check('named and sent away by the scene', talker.play(:sent) == ['Growlithe it is.'] && NAMED.where(dog) == 'away' && NAMED.pokemon(2).equal?(dog) && $screens.last.told == ['It has not hatched yet.'])
at_the_door(:A)
check('switched off by the author: chosen, but it still stays', talker.play(:open) == [] && NAMED.where(chop) == 'party')
asked = []
talker.define_singleton_method(:skill_learn) { |pokemon, move| asked << [pokemon, move] }
talker.define_singleton_method(:rename_pokemon) { |pokemon, *| asked << [pokemon, :name] }
at_the_door(:B, :A)
chop.hp = 0
talker.play(:must)
check('no way back without choosing; fallen ones where the author says so; PSDK\'s screens for a move and a name', asked == [[chop, :fly], [chop, :name]] && $closed && chop.life.moment(:author, 3))
chop.hp = chop.max_hp
fresh(chop, make(:growlithe, 11))
World::Effects.build([{ 'kind' => 'change_pokemon', 'who' => 'party', 'do' => 'exp', 'amount' => 1, 'unit' => 'level' }]).then { |effects| talker.instance_exec { create_fiber(proc { @spoken = []; effects.call(world_context) }); @fiber.resume } }
check("a level is told in a box, a move is learned on PSDK's screen (#{talker.spoken})", talker.spoken.size == 2 && asked.last == [$actors[1], :strength])
World::Scenes.at_once = true
at_the_door(:A)
talker.play(:strong)
check('a skipped scene stops at the choice', World::Scenes.at_once == false)
together = World::Together.compile([{ 'id' => 'a', 'kind' => 'effects', 'effects' => [{ 'kind' => 'change_pokemon', 'do' => 'learn', 'move' => 'fly' }] }, { 'id' => 'b', 'kind' => 'effects', 'effects' => [{ 'kind' => 'change_pokemon', 'do' => 'heal' }] }])
check('"at the same time": what opens a screen takes its turn among the words', together.map(&:announces?) == [true, false])

# ---- checkpoints and test starts --------------------------------------------------------------------------------------------------------------------------------------------
points = World::Checkpoints
asked_id = ->(json) { "asked:#{JSON.dump(json)}" }
start = ->(json, value = true) { World::Signals.quietly { points.send(:put, asked_id.(json), value) }; points.read(asked_id.(json)) }
fresh(make(:machop, 20), make(:magikarp, 9))
check('a name nobody has: whoever of the party fits gets it', start.(one.({ ask: 'where', is: 'party' }, KARP, who: 'named:1')) && NAMED.pokemon(1).equal?($actors[1]))
NAMED::WHERE.each { |place| check("a start with it #{place}", start.(at.(place))) }
check('a new one when the party has none of that kind', start.(one.({ ask: 'species', pokemon: 'growlithe' }, { ask: 'health', is: 'badly' }, who: 'named:1')) && NAMED.pokemon(1).db_symbol == :growlithe)
check('"it is not away": where it was', start.(at.('away', no: true)))
World::Signals.quietly { points.send(:party, [{ 'specie' => 'machop', 'form' => 0, 'shinySetup' => { 'kind' => 'rate', 'rate' => 0 }, 'levelSetup' => { 'kind' => 'fixed', 'level' => 9 }, 'randomEncounterChance' => 1, 'expandPokemonSetup' => [], 'named' => 2 }]) }
check('a checkpoint\'s party with a name; a moment that is kept says it', NAMED.pokemon(2).equal?($actors[0]) && points.describe('x')[:taken][:party].first[:names] == [2])
NAMED.call(1, gone = make(:magikarp, 7))
World::Signals.quietly { NAMED.put(1, gone, 'away') }
check('... and who is away', points.describe('x')[:taken][:others].map { |one| one.values_at(:specie, :names, :where) } == [[:magikarp, [1], 'away']])
talker.instance_exec { create_fiber(proc { world_play_chosen({ 'before' => { 'chosen' => { 'asks' => [{ 'ask' => 'species', 'pokemon' => 'machop' }] } } }); @kept = @world_chosen }); @fiber.resume }
check('"Play this scene" from behind the choice', talker.kept.equal?($actors[0]))

# ---- what Studio saved (custom/tests/render/named.tsx) ---------------------------------------------------------------------------------------------------------------------------
file = ARGV[1] && File.join(ARGV[1], 'named.json')
if file && File.exist?(file)
  studio = JSON.parse(File.read(file))
  put('worldStates/m', studio['group'])
  put('conversations/made', studio['scene'].merge('id' => 9, 'dbSymbol' => 'made', 'csvFileId' => 700_009))
  $texts[700_009] = studio['texts'].each_with_index.to_h { |words, id| [id, words] }
  $stdout, kept = StringIO.new, $stdout
  Studio2PSDK.convert
  $stdout = kept
  data = load_data('Data/Studio/psdk.dat')
  %i[world_states world_states__id conversations conversations__id].each { |key| __game_data[key] = data[key] if data.key?(key) }
  World::Registry.reset!
  fresh(make(:machop, 20), dog = make(:growlithe, 12))
  dog.learn_skill(:strength)
  at_the_door(:A, :RIGHT, :A)
  words = talker.play(:made)
  check("the scene made in Studio: #{words}", words == studio['said'] && $screens.last.told == [studio['refused']])
  check('... did what it says', NAMED.where(dog) == 'away' && dog.given_name == 'Rusty' && dog.hp == dog.max_hp - (dog.max_hp * 0.2).round)
  wrong = []
  studio['cases'].each do |test|
    $world.named.clear
    World::Signals.quietly { points.send(:party, test['party']) }
    test['questions'].each { |json, answer| wrong << [json, answer] if points.read("asked:#{JSON.dump(json)}") != answer }
  end
  check("Studio and the game answer #{studio['cases'].sum { |test| test['questions'].size }} questions about names the same way#{wrong.empty? ? '' : ": #{wrong.first(2)}"}", wrong.empty?)
else
  puts 'SKIP what Studio saved (run custom/tests/render/run.sh first)'
end
check("nothing PSDK complains about (#{$errors.uniq.first(3)})", ($errors.uniq - ['Please stop using Bitmap!', "Text file 27 doesn't exist."]).empty?)
exit($fails.zero? ? 0 : 1)
