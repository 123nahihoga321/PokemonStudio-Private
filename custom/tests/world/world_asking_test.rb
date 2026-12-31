# Asking about a Pokémon (P1.2) with all of PSDK's scripts (whole_game.rb): every row of the question, the chosen one in talks, scenes and situations, values kept for
# each Pokémon, the page, checkpoints, and 400 random questions that Studio answered as well.
# Usage: ruby -W0 world_asking_test.rb <PSDK scripts folder> [Studio export folder]
require 'benchmark'
SCRIPTS = ARGV[0]
require_relative 'whole_game'
srand(7)
write_studio
put('types/fire', { klass: 'Type', id: 2, dbSymbol: 'fire', textId: 1, damageTo: [] })
put('types/water', { klass: 'Type', id: 3, dbSymbol: 'water', textId: 2, damageTo: [] })
evolves = ->(into, level) { [{ dbSymbol: into, form: 0, conditions: [{ type: 'minLevel', value: level }] }] }
creature(129, 'magikarp', [20, 10, 55, 80, 15, 20], evolutions: evolves.('gyarados', 20), moves: %w[tackle splash])
creature(130, 'gyarados', [95, 125, 79, 81, 60, 100])
creature(66, 'machop', [70, 80, 50, 35, 35, 35], evolutions: evolves.('machoke', 28))
creature(67, 'machoke', [80, 100, 70, 45, 50, 60], evolutions: evolves.('machamp', 40))
creature(68, 'machamp', [90, 130, 80, 55, 65, 85])
creature(58, 'growlithe', [55, 70, 45, 60, 70, 50])
%w[magikarp gyarados growlithe].zip(%w[water water fire]).each do |name, type|
  file = "Data/Studio/pokemon/#{name}.json"
  data = JSON.parse(File.read(file))
  data['forms'][0]['type1'] = type
  File.write(file, JSON.dump(data))
end
move(1, 'tackle', 40)
move(2, 'splash', 0, engine: 's_splash')
move(3, 'strength', 80)
put('items/oran_berry', { klass: 'Item', id: 9, dbSymbol: 'oran_berry', icon: '1', price: 1, socket: 1, position: 0, isBattleUsable: false, isMapUsable: false, isLimited: true, isHoldable: true, flingPower: 0 })
put('zones/there', { klass: 'Zone', id: 1, dbSymbol: 'zone_1', maps: [2], worldmaps: [], panelId: 1, warp: { x: nil, y: nil }, position: { x: nil, y: nil }, isFlyAllowed: false, isWarpDisallowed: false,
                     forcedWeather: nil, wildGroups: [] })
band = ->(key, from, name, effects = []) { { key: key, from: from, name: name, then: effects } }
one = ->(*asks, who: 'one') { { 'kind' => 'pokemon', 'who' => who, 'asks' => asks.map { |ask| ask.transform_keys(&:to_s) } } }
KARP = { ask: 'species', pokemon: 'magikarp', family: true }.freeze
FALLEN = { ask: 'health', is: 'fallen' }.freeze
put('worldStates/m', { klass: 'StateGroup', id: 1, dbSymbol: 'm', path: '', description: '', entries: [
      { uid: 1, key: 'burned', type: 'moment', scope: 'global', default: false, label: 'The night', moment: { text: 5, see: true } },
      { uid: 2, key: 'wary', type: 'number', scope: 'pokemon', default: 0, min: 0, max: 100, label: 'Wary',
        meter: { bands: [band.('b1', 0, 10), band.('b2', 50, 11, [{ kind: 'moment', uid: 1, who: 'chosen' }])], daily: { by: 1, unit: 'number', way: 'up', to: 0, when: nil }, show: { see: 'always', who: [], as: 'word', message: false } } },
      { uid: 3, key: 'fed', type: 'flag', scope: 'pokemon', default: false },
      { uid: 4, key: 'mood', type: 'choice', scope: 'pokemon', default: 0, choices: %w[calm angry sad] },
      { uid: 5, key: 'bond', type: 'number', scope: 'pokemon', default: 1, label: 'Bond', meter: { bands: [], show: { see: 'always', who: [], as: 'number', message: false } } },
      { uid: 6, key: 'someone_fell', type: 'situation', scope: 'global', default: false, when: { all: [one.(FALLEN)] }, then: [{ kind: 'moment', uid: 1, who: 'chosen' }], repeat: 'every', scene: 'mourning' },
      { uid: 7, key: 'global_flag', type: 'flag', scope: 'global', default: false, switchId: 300 },
      { uid: 8, key: 'named', type: 'situation', scope: 'global', default: false, when: { all: [one.(KARP)] } }
    ] })
$texts[760_000] = { 5 => 'Was there the night the camp burned', 10 => 'Trusts people', 11 => 'Wary of people' }
line = ->(key, text, w, **more) { { key: key, kind: 'talk', text: text, emotion: '', when: w, then: [], scene: nil, repeat: 'always', priority: 'first' }.merge(more) }
said = ->(id, text, **more) { { id: id, kind: 'line', speaker: { type: 'narrator' }, text: text, effects: [] }.merge(more) }
scene = [said.('a', 20), { id: 'b', kind: 'branch', condition: one.(FALLEN), then: [said.('c', 21)], else: [said.('d', 22)] }, { id: 'e', kind: 'effects', effects: [{ kind: 'moment', uid: 1, who: 'chosen' }, { kind: 'add_state', uid: 2, amount: 7 }] },
         { id: 'f', kind: 'choice', options: [{ text: 23, condition: one.({ ask: 'species', pokemon: 'machop' }), effects: [], blocks: [said.('g', 24)] }, { text: 25, condition: nil, effects: [], blocks: [said.('h', 24)] }] }]
put('characters/hemlock', { klass: 'Character', id: 1, dbSymbol: 'hemlock', csvFileId: 700_001, places: [], behaviours: [], lines: [
      line.(1, 10, one.(KARP, { ask: 'met_state', is: 'barely' }), scene: { blocks: scene }),
      line.(2, 11, one.({ ask: 'species', pokemon: 'machop' }), priority: 'turns'),
      line.(3, 12, nil, priority: 'last')
    ] })
$texts[700_001] = { 0 => 'Hemlock', 10 => 'That {chosen} of yours. I heard you carried it home half dead.', 11 => 'A {chosen:species}!', 12 => 'Hello.', 20 => '{chosen} again', 21 => 'fallen: {chosen}', 22 => 'nobody fell, {chosen}',
                    23 => 'About {chosen}', 24 => 'So it is {chosen}.', 25 => 'Nothing' }
put('conversations/mourning', { klass: 'Conversation', id: 1, dbSymbol: 'mourning', csvFileId: 700_001, blocks: [said.('a', 24)] })
begin_game
$texts[10] = { 0 => 'Oars-Rest', 1 => 'The camp' }
data_zone(0).define_singleton_method(:name) { 'Oars-Rest' }
STATE = PFM.game_state
def make(name, level, **more) = PFM::Pokemon.generate_from_hash({ id: name, level: level, no_shiny: true, stats: [0] * 6, nature: 0 }.merge(more))
def fresh(*party)
  $actors.clear
  party.each { |pokemon| STATE.add_pokemon(pokemon) }
  party.first
end
def nobody = World::Context.new(nil, 1)
def ask?(json, context = nil) = World::Conditions.build(JSON.parse(JSON.dump(json))).call(context)
def who_is(json, context = nobody) = (ask?(json, context) ? context.chosen : false)

# ---- each row ---------------------------------------------------------------------------------------------------------------------------------------
$world.day = 10
karp = World::Lives.with_way({ how: :caught, state: :barely }) { fresh(make(:magikarp, 12)) }
chop = World::Lives.with_way({ how: :given, from: :doran }) { STATE.add_pokemon(make(:machop, 30)); $actors.last }
egg = make(:growlithe, 1)
egg.egg_init
$actors << egg
check('a question of before: this species is in the party, with a form', ask?({ kind: 'pokemon', pokemon: 'magikarp' }) && !ask?({ kind: 'pokemon', pokemon: 'magikarp', form: 1 }) && !ask?({ kind: 'pokemon', pokemon: 'gyarados' }))
check('an egg is never meant', !ask?({ kind: 'pokemon', pokemon: 'growlithe' }) && !ask?(one.({ ask: 'type', type: 'fire' })))
check('without a row: anybody', who_is(one.()) == karp)
row = lambda do |label, pokemon, yes, *no|
  wrong = [yes].flatten.reject { |ask| who_is(one.(ask, { ask: 'species', pokemon: pokemon.db_symbol.to_s })).equal?(pokemon) } + no.select { |ask| ask?(one.(ask, { ask: 'species', pokemon: pokemon.db_symbol.to_s })) }
  check("#{label}#{wrong.empty? ? '' : ": #{wrong}"}", wrong.empty?)
end
check('a family: also what it becomes, not what it was', World::Asking.family_of(:machop) == %i[machop machoke machamp] && World::Asking.family_of(:machamp) == %i[machamp] && ask?(one.({ ask: 'species', pokemon: 'machop', family: true })) && !ask?(one.({ ask: 'species', pokemon: 'machoke', family: true })))
row.('type', karp, { ask: 'type', type: 'water' }, { ask: 'type', type: 'normal' }, { ask: 'type', type: 'gone' })
row.('level', karp, [{ ask: 'level', op: 'ge', value: 12 }, { ask: 'level', op: 'lt', value: 13 }], { ask: 'level', op: 'gt', value: 12 })
row.('move', karp, { ask: 'move', move: 'splash' }, { ask: 'move', move: 'strength' })
row.('holds nothing', karp, { ask: 'item', item: '', no: true }, { ask: 'item', item: '' })
karp.item_holding = 9
row.('holds an item, or anything', karp, [{ ask: 'item', item: 'oran_berry' }, { ask: 'item', item: '' }], { ask: 'item', item: 'poke_ball' }, { ask: 'item', item: '', no: true })
health = lambda do |rate|
  karp.hp = (karp.max_hp * rate).to_i
  %w[unhurt hurt badly fallen].select { |word| ask?(one.({ ask: 'health', is: word }, KARP)) }
end
check('health: badly hurt is hurt as well', [1, 0.5, 0.4, 0.2, 0].map(&health) == [%w[unhurt], karp.max_hp.odd? ? %w[hurt] : %w[unhurt], %w[hurt], %w[hurt badly], %w[fallen]])
karp.hp = karp.max_hp
karp.loyalty = 120
row.('friendship', karp, { ask: 'friendship', op: 'ge', value: 120 }, { ask: 'friendship', op: 'gt', value: 120 })
row.('how you met', karp, [{ ask: 'met', how: 'caught' }, { ask: 'met_at', place: 'zone_0' }, { ask: 'met_state', is: 'barely' }, { ask: 'met_state', is: 'hurt' }], { ask: 'met', how: 'given' }, { ask: 'met_at', place: 'zone_1' }, { ask: 'met_state', is: 'unhurt' }, { ask: 'met_from', who: 'doran' })
row.('from whom', chop, [{ ask: 'met', how: 'given' }, { ask: 'met_from', who: 'doran' }], { ask: 'met_from', who: 'vex' }, { ask: 'met_state', is: 'hurt' })
World::Moments.note(karp, :first_win, foe: :machop)
World::Moments.note(karp, :person, who: :vex, beat: 1, fell: 0, last: :beat, battle: 1)
World::Moments.note(karp, :person, who: :vex, beat: 0, fell: 1, last: :fell, battle: 2)
World::Moments.note(chop, :person, who: :maren, beat: 0, fell: 1, last: :fell, battle: 2)
row.('lived through: of the game', karp, { ask: 'lived', moment: 'first_win' }, { ask: 'lived', moment: 'evolved' })
row.('beat, fell to: also what was before the latest time', karp, [{ ask: 'lived', moment: 'beat', who: 'vex' }, { ask: 'lived', moment: 'fell', who: 'vex' }, { ask: 'lived', moment: 'fell' }], { ask: 'lived', moment: 'fell', who: 'maren' })
row.('it never beat Maren', chop, { ask: 'lived', moment: 'beat', no: true }, { ask: 'lived', moment: 'beat' })
World::Lives.remember('first', 1)
row.('lived through: the author\'s', karp, { ask: 'lived', moment: 1 }, { ask: 'lived', moment: 99 })
karp.life.add(:pulled_back, 6)
row.('how it was used', karp, [{ ask: 'used', count: 'pulled_back', op: 'ge', value: 6 }, { ask: 'used', count: 'fell', op: 'eq', value: 0 }], { ask: 'used', count: 'pulled_back', op: 'ge', value: 7 })
$world.day = 15
row.('days with the player', karp, { ask: 'days', op: 'eq', value: 5 }, { ask: 'days', op: 'gt', value: 5 })
older = make(:gyarados, 40)
$actors << older
World::Lives.begin_older(older)
row.('from before there were records: nobody knows the days', older, { ask: 'met', how: 'older' }, { ask: 'days', op: 'ge', value: 0 }, { ask: 'days', op: 'lt', value: 99 })
$actors.delete(older)

# ---- whose ----------------------------------------------------------------------------------------------------------------------------------------------
check('all rows are about the same one', !ask?(one.({ ask: 'species', pokemon: 'machop' }, { ask: 'met', how: 'caught' })) && ask?({ all: [one.({ ask: 'species', pokemon: 'machop' }), one.({ ask: 'met', how: 'caught' })] }))
check('the first in the party', who_is(one.(KARP, who: 'first')) == karp && !ask?(one.({ ask: 'species', pokemon: 'machop' }, who: 'first')))
check('everybody: eggs do not count, nobody is chosen', ask?(one.({ ask: 'level', op: 'ge', value: 12 }, who: 'all')) && !ask?(one.(KARP, who: 'all')) && nobody.tap { |context| ask?(one.(who: 'all'), context) }.chosen.nil?)
check('with an empty party nothing is true of everybody', ($actors, kept = [], $actors; result = ask?(one.(who: 'all')); $actors = kept; !result))
check('the chosen one: only where there is one', !ask?(one.(KARP, who: 'chosen')) && !ask?(one.(KARP, who: 'chosen'), nobody) && ask?(one.(KARP, who: 'chosen'), nobody.tap { |context| context.chosen = karp }))
two = { all: [one.({ ask: 'species', pokemon: 'machop' }), one.(KARP)] }
check('two questions: the one of the first', who_is(two) == chop)
check('"the chosen one" of the same When is the one just found', who_is({ all: [one.({ ask: 'species', pokemon: 'machop' }), one.({ ask: 'level', op: 'eq', value: 30 }, who: 'chosen')] }) == chop)
check('found on a way that led nowhere: not the one', who_is({ any: [{ all: [one.(KARP), { kind: 'state', uid: 7, op: 'is', value: true }] }, one.({ ask: 'species', pokemon: 'machop' })] }) == chop)
check('NOT chooses nobody', who_is({ all: [{ not: one.({ ask: 'species', pokemon: 'gyarados' }) }] }).nil? && who_is({ not: { not: one.(KARP) } }).nil?)
context = nobody.tap { |known| known.chosen = chop }
ask?({ all: [one.(KARP), { kind: 'state', uid: 7, op: 'is', value: true }] }, context)
check('a When that is false leaves who was chosen', context.chosen == chop && context.found.nil?)
check('a When with a name finds the same one', who_is({ kind: 'situation', uid: 8 }) == karp)
check('an unknown row or Pokémon is a broken condition', [one.({ ask: 'colour' }), one.(who: 'nobody')].all? { |json| (ask?(json); false) rescue $!.is_a?(ArgumentError) }) # rubocop:disable Style/RescueModifier

# ---- values kept for each Pokémon -------------------------------------------------------------------------------------------------------------------------
heard = []
handle = World::Signals.subscribe(:'state.changed') { |event| heard << [event.subject, event.data[:owner]] }
World::Effects.run([{ kind: 'set_state', uid: 3, value: true, owner: 'first' }, { kind: 'add_state', uid: 2, amount: 30, owner: 'party' }, { kind: 'set_state', uid: 4, value: 'angry' }], nobody.tap { |known| known.chosen = chop })
World::Signals.unsubscribe(handle)
check('kept on each: the first, everybody, the chosen one', [karp, chop].map { |pokemon| pokemon.life.values } == [{ 3 => true, 2 => 30 }, { 2 => 30, 4 => 1 }] && heard == [[3, karp], [2, karp], [2, chop], [4, chop]])
row.('asked: yes / no, choice, number, band', chop, [{ ask: 'state', uid: 4, op: 'eq', value: 'angry' }, { ask: 'state', uid: 3, op: 'is', value: false }, { ask: 'state', uid: 2, op: 'ge', value: 30 }, { ask: 'state', uid: 2, op: 'band_is', value: 'b1' }],
     { ask: 'state', uid: 2, op: 'band_ge', value: 'b2' }, { ask: 'state', uid: 7, op: 'is', value: false }, { ask: 'state', uid: 99, op: 'is', value: false })
World::Effects.run([{ kind: 'add_state', uid: 2, amount: 30 }], nobody.tap { |known| known.chosen = chop })
check('the Then of a band is about whose value it is', chop.life.moment(:author, 1) && $world.happened['meter.band:2:b2'] == 1)
World::Effects.run([{ kind: 'add_state', uid: 2, amount: 30 }], nobody)
check('nobody chosen: nothing happens', chop.life.values[2] == 60 && karp.life.values[2] == 30)
World::State.set(3, false, karp)
check('back to how it starts: nothing is kept', karp.life.values == { 2 => 30 })
check('an egg has no values', World::State.set(3, true, egg) == true && World::State.get(3, egg) == false)
check('a script names it', World::State.get('m.wary', chop) == 60)
lines = ->(pokemon) { World::Moments.lines(pokemon).map { |l| [l.day, l.text].reject(&:empty?).join(' ') } }
check('what the player sees stands on top of the page', lines.(chop).first == 'Now Wary of people' && lines.(karp).first == 'Now Trusts people' && lines.(karp)[1].include?('Caught at Oars-Rest'))
World::State.set(5, 3, karp)
check('a number has its name in front', lines.(karp).first(2) == ['Now Bond: 3', 'Trusts people'])
World::Meters.new_days(World::Meters.day_ends || [], 1, :virtual)
check('no change per day in P1', World::Meters.daily.empty? && chop.life.values[2] == 60)
copy = Marshal.load(Marshal.dump([karp, make(:machop, 3).tap { |pokemon| World::Lives.begin_older(pokemon); pokemon.life.remove_instance_variable(:@values) if pokemon.life.instance_variable_defined?(:@values) }]))
check('values come back from a save; a record of before has none', copy[0].life.values == karp.life.values && copy[1].life.values == {} && copy[1].life.value(2).nil?)

# ---- a talk ----------------------------------------------------------------------------------------------------------------------------------------------------
class Interpreter
  def play(&block)
    @spoken = []
    create_fiber(proc { instance_exec(&block) })
    @fiber.resume
    return @spoken
  end
  attr_accessor :answer, :spoken
  def message(text, _cancel = 0, *choices)
    @spoken << text.sub(/\A:\[.*?\]:/, '')
    @spoken << choices unless choices.empty?
    return choices.empty? ? 0 : @answer
  end
end
$game_map.instance_variable_set(:@events, {}) unless $game_map.events
talker = Interpreter.new
hemlock = data_character(:hemlock)
$actors.reverse! # Machop is in front of Magikarp
karp.given_name = 'Splash'
talker.answer = 0
wary = karp.life.values[2]
words = talker.play { world_say_kind(hemlock, :talk) }
check("the line says who: #{words.first}", words.first == 'That Splash of yours. I heard you carried it home half dead.')
check('its scene goes on about the same one', words[1..2] == ['Splash again', 'nobody fell, Splash'])
check('what the scene changes is about it', karp.life.values[2] == wary + 7)
check('an answer names the one it is about, and choosing it chooses that one', words[3..] == ['', ['About Machop', 'Nothing'], 'So it is Machop.'] || words[3..] == [['About Machop', 'Nothing'], 'So it is Machop.'])
check('over with the talk', talker.instance_variable_get(:@world_chosen).nil?)
talker.answer = 1
check('another answer leaves who was chosen', talker.play { world_say_kind(hemlock, :talk) }.last == 'So it is Splash.')
chop.hp = 0
check('a branch that finds somebody else goes on about them', talker.play { world_say_kind(hemlock, :talk) }[2] == 'fallen: Machop')
chop.hp = chop.max_hp
$actors.delete(karp)
check('without Splash: the other line, by its species', talker.play { world_say_kind(hemlock, :talk) } == ['A Machop!'])
context = World::Context.new(nil, 1, nil, :hemlock)
chosen = World::Lines.choose(hemlock, :talk, context)
check('a bark is about the one it found', World::Lines.boxes(hemlock, chosen, context) == ['A Machop!'] && context.chosen == chop)
$actors.unshift(karp)
check('{chosen} without one stays as it is written', World::Dialogue.fill('{chosen} {chosen:species}', nobody) == '{chosen} {chosen:species}')

# ---- when rules look again -----------------------------------------------------------------------------------------------------------------------------------------
World::Situations.on_game_ready
World::Situations.update
$world.scenes.clear
[karp, chop].each { |pokemon| pokemon.life.moments.delete_if { |moment| moment.kind == :author } }
looks = 0
World::Conditions.singleton_class.alias_method(:counted, :situation?)
World::Conditions.define_singleton_method(:situation?) { |entry| looks += 1; counted(entry) }
60.times { World::Situations.update }
check('nothing is asked while nothing happens', looks.zero?)
chop.hp = 0
World::Situations.update
check('a change nobody announced is not seen at once', $world.scenes.empty?)
map = Scene_Map.allocate
map.define_singleton_method(:world_asking_call_scene) { |*, **| true }
map.call_scene(Object)
World::Situations.update
check('a menu, a box or a battle is over: the situation holds, its Then is about the one it found', chop.life.moment(:author, 1) && karp.life.moment(:author, 1).nil? && $world.scenes == [:mourning])
check('its scene too', talker.play { @world_chosen = World::Situations.chosen_for(:mourning); world_conversation(data_conversation(:mourning)) } == ['So it is Machop.'])
$game_system.map_interpreter.instance_exec { @list = nil }
World::Scenes.update
command = $game_system.map_interpreter.instance_variable_get(:@list)&.first
check('the game plays it that way', command.nil? || command.parameters == [:mourning, true])
STATE.heal_party
World::Situations.update
check('healing is seen', $world.situations[6] == false)
inputs = World::Conditions.inputs_of(JSON.parse(JSON.dump(one.({ ask: 'state', uid: 2, op: 'ge', value: 3 }))))
check('what announces a change', inputs.keys.sort_by(&:to_s) == [[:'map.entered', nil], [:'pokemon.changed', nil], [:'state.changed', 2], [:'world.tick', nil]])

# ---- checkpoints ----------------------------------------------------------------------------------------------------------------------------------------------------
points = World::Checkpoints
fresh(make(:machop, 20))
asked = ->(json) { "asked:#{JSON.dump(json)}" }
put_it = ->(json) { World::Signals.quietly { points.send(:put, asked.(json), true) }; points.read(asked.(json)) }
story = [KARP, { ask: 'met', how: 'caught' }, { ask: 'met_state', is: 'barely' }, { ask: 'level', op: 'gt', value: 20 }, { ask: 'move', move: 'strength' }, { ask: 'item', item: 'oran_berry' }, { ask: 'health', is: 'badly' }, { ask: 'friendship', op: 'lt', value: 30 },
         { ask: 'met_at', place: 'zone_1' }, { ask: 'met_from', who: 'doran' }, { ask: 'lived', moment: 'fell', who: 'vex' }, { ask: 'lived', moment: 1 }, { ask: 'lived', moment: 'evolved' }, { ask: 'used', count: 'fell', op: 'ne', value: 5 }, { ask: 'days', op: 'ge', value: 40 },
         { ask: 'state', uid: 2, op: 'band_is', value: 'b2' }, { ask: 'state', uid: 4, op: 'eq', value: 'sad' }, { ask: 'state', uid: 3, op: 'is', value: true }]
check('a question that is to be true: somebody new, of whom all of it is', put_it.(one.(*story)) && $actors.size == 2 && $actors[1].db_symbol == :magikarp)
check('it was not lived through', !$world.happened.key?('meter.band:2:b2') || $world.happened['meter.band:2:b2'] == 1)
check('somebody of the party when one fits', put_it.(one.({ ask: 'species', pokemon: 'machop' }, { ask: 'health', is: 'hurt' })) && $actors.size == 2)
check('the first: a new one goes in front', put_it.(one.({ ask: 'species', pokemon: 'growlithe' }, who: 'first')) && $actors.first.db_symbol == :growlithe)
check('everybody', put_it.(one.({ ask: 'friendship', op: 'ge', value: 200 }, who: 'all')))
problem = ->(json, wanted) { World::Signals.quietly { points.send(:put, asked.(json), wanted) }; points.problems.last.to_s }
check('what cannot be made is told', problem.(one.({ ask: 'type', type: 'gone' }), true).include?('can be made') && problem.(one.({ ask: 'species', pokemon: 'growlithe' }), false).include?('change it in the checkpoint'))
World::Signals.quietly do
  points.send(:party, [{ 'specie' => 'machop', 'form' => 0, 'shinySetup' => { 'kind' => 'rate', 'rate' => 0 }, 'levelSetup' => { 'kind' => 'fixed', 'level' => 9 }, 'randomEncounterChance' => 1, 'expandPokemonSetup' => [],
                         'story' => [{ 'ask' => 'met', 'how' => 'hatched' }, { 'ask' => 'used', 'count' => 'battles', 'op' => 'eq', 'value' => 12 }, { 'ask' => 'lived', 'moment' => 'last' }] }])
end
check('a party with a story', $actors.size == 1 && ask?(one.({ ask: 'met', how: 'hatched' }, { ask: 'used', count: 'battles', op: 'eq', value: 12 }, { ask: 'lived', moment: 'last' })))
before = make(:magikarp, 22)
fresh(before)
World::Signals.quietly { story.drop(1).each { |ask| World::Asking.make(before, JSON.parse(JSON.dump(ask))) } }
rows = JSON.parse(JSON.dump(World::Asking.describe(before)))
check('F9: every row it writes is true', rows.size > 14 && rows.all? { |ask| ask?({ kind: 'pokemon', who: 'one', asks: [ask] }) })
other = make(:magikarp, before.level)
fresh(other)
World::Signals.quietly { rows.each { |ask| World::Asking.make(other, ask) } }
again = JSON.parse(JSON.dump(World::Asking.describe(other)))
differ = (rows - again) + (again - rows)
check("and makes the same Pokémon again#{differ.empty? ? '' : ": #{differ}"}", differ.empty?)
check('the moment that is kept says it', points.describe('x')[:taken][:party].first[:story].any? { |ask| ask[:ask] == 'met_state' })

# ---- speed -----------------------------------------------------------------------------------------------------------------------------------------------------------
fresh(*Array.new(6) { make(:machop, 30) })
$actors.each { |pokemon| 24.times { |i| pokemon.life.moments << World::Moment.new(:evolved, i, i, { foe: :gyarados }) } }
heavy = World::Conditions.build(JSON.parse(JSON.dump(one.({ ask: 'species', pokemon: 'machop' }, { ask: 'lived', moment: 'first_win' }, { ask: 'used', count: 'fell', op: 'ge', value: 3 }))))
context = nobody
seconds = Array.new(5) { Benchmark.realtime { 1000.times { heavy.call(context) } } }.min / 1000
check("a line's question about six Pokémon: #{(seconds * 1000).round(4)} ms", seconds < 0.00005)
seconds = Array.new(5) { Benchmark.realtime { 1000.times { World::Lines.choose(hemlock, :talk, World::Context.new(nil, 1, nil, :hemlock)) } } }.min / 1000
check("choosing a line that asks: #{(seconds * 1000).round(4)} ms", seconds < 0.00005)

# ---- what Studio answered (custom/tests/render/asking.tsx) -------------------------------------------------------------------------------------------------------------------
file = ARGV[1] && File.join(ARGV[1], 'asking.json')
if file && File.exist?(file)
  studio = JSON.parse(File.read(file))
  studio['groups'].each { |group| put("worldStates/#{group['dbSymbol']}", group) }
  put('characters/hemlock', studio['hemlock'])
  $stdout, kept = StringIO.new, $stdout
  Studio2PSDK.convert
  $stdout = kept
  data = load_data('Data/Studio/psdk.dat')
  %i[world_states world_states__id world_characters world_characters__id].each { |key| __game_data[key] = data[key] }
  World::Registry.reset!
  World::Lines.reset!
  wrong = []
  asked_of = Hash.new(0)
  studio['cases'].each do |test|
    World::Signals.quietly { points.send(:party, test['party']) }
    test['questions'].each do |json, answer|
      asked_of[answer] += 1
      wrong << [json, answer] if points.read("asked:#{JSON.dump(json)}") != answer
    end
  end
  check("Studio and the game answer #{asked_of.values.sum} questions the same way (#{asked_of[true]} yes)#{wrong.empty? ? '' : ": #{wrong.first(3)}"}", wrong.empty? && asked_of[true] > 40 && asked_of[false] > 40)
  World::Signals.quietly { points.send(:party, studio['party']) }
  studio['facts'].each { |id, value| World::Signals.quietly { points.send(:put, id, value) } }
  check('facts of "As if" about Pokémon can be started with', studio['facts'].all? { |id, value| points.read(id) == value })
  $texts[700_001] = studio['texts'].each_with_index.to_h { |words, id| [id, words] }
  words = talker.play { world_say_kind(data_character(:hemlock), :talk) }
  check("the line made in Studio is said about the one it asks for: #{words.first.inspect}", words.first == studio['said'])
  check('... its Then is about it', $actors.any? { |pokemon| pokemon.given_name == studio['about'] && pokemon.life.values[studio['wary']] == 5 && pokemon.life.moment(:author, studio['moment']) })
else
  puts 'SKIP what Studio answered (run custom/tests/render/run.sh first)'
end
check("nothing PSDK complains about (#{$errors.uniq.first(3)})", ($errors.uniq - ['Please stop using Bitmap!', "Text file 27 doesn't exist."]).empty?)
exit($fails.zero? ? 0 : 1)
