# Pokémon memory (P1.1) with all of PSDK's scripts (whole_game.rb): real battles, evolution, eggs, boxes, the save, and PSDK's own summary with the page.
# Usage: ruby -W0 world_lives_test.rb <PSDK scripts folder> [Studio export folder]
require 'benchmark'
SCRIPTS = ARGV[0]
require_relative 'whole_game'
srand(5)
write_studio
creature(129, 'magikarp', [20, 10, 55, 80, 15, 20], evolutions: [{ dbSymbol: 'gyarados', form: 0, conditions: [{ type: 'minLevel', value: 20 }] }], moves: %w[tackle splash])
creature(130, 'gyarados', [95, 125, 79, 81, 60, 100])
creature(66, 'machop', [70, 80, 50, 35, 35, 35])
creature(278, 'wingull', [40, 30, 30, 85, 55, 30])
creature(58, 'growlithe', [55, 70, 45, 60, 70, 50])
creature(149, 'dragonite', [91, 134, 95, 80, 100, 100])
move(1, 'tackle', 40)
move(2, 'splash', 0, engine: 's_splash')
move(3, 'smash', 250)
entry = ->(symbol, level) { { specie: symbol, form: 0, shinySetup: { kind: 'rate', rate: 0 }, levelSetup: { kind: 'fixed', level: level }, randomEncounterChance: 1, expandPokemonSetup: [] } }
trainer = lambda do |id, name, *party|
  resources = { sprite: 'a', artworkFull: 'a', artworkSmall: 'a', character: 'a', musics: { encounter: '', victory: '', defeat: '', bgm: 'music' } }
  put("trainers/#{name}", { klass: 'TrainerBattleSetup', id: id, dbSymbol: name, classSymbol: 'any', vsType: 1, isCouple: false, baseMoney: 1, battleId: 0, ai: 1, bagEntries: [], party: party, resources: resources })
end
trainer.(0, 'nobody', entry.('wingull', 1))
trainer.(1, 'vex_weak', entry.('wingull', 3), entry.('wingull', 3))
trainer.(2, 'vex_strong', entry.('dragonite', 90))
trainer.(3, 'bob', entry.('wingull', 3))
trainer.(4, 'hidden', entry.('wingull', 3))
trainer.(5, 'maren', entry.('wingull', 3))
job = ->(name, **more) { { kind: 'trainer', trainer: name, sight: 0 }.merge(more) }
person = lambda do |id, name, *jobs|
  put("characters/#{name}", { klass: 'Character', id: id, dbSymbol: name, csvFileId: 700_000 + id, lines: [], places: [], behaviours: jobs })
  $texts[700_000 + id] = { 0 => name.capitalize }
end
person.(1, 'vex', job.('vex_weak'), job.('vex_strong'))
person.(2, 'maren', job.('maren'))
person.(3, 'shy', job.('hidden', remember: false))
(1..60).each { |i| person.(10 + i, "person#{i}") }
put('worldStates/m', { klass: 'StateGroup', id: 1, dbSymbol: 'm', path: '', description: '', entries: [
      { uid: 1, key: 'burned', type: 'moment', scope: 'global', default: false, label: 'The night', moment: { text: 5, see: true } },
      { uid: 2, key: 'secret', type: 'moment', scope: 'global', default: false, label: 'Secret', moment: { text: nil, see: false } },
      { uid: 3, key: 'pup', type: 'moment', scope: 'global', default: false, label: 'Doran found it as a starving pup', moment: { text: nil } },
      { uid: 4, key: 'flag', type: 'flag', scope: 'global', default: false, switchId: 300 }
    ] })
$texts[760_000] = { 5 => 'Was there the night the camp burned', 6 => '{it} drove {who} off' }
begin_game
$texts[10] = { 0 => 'Oars-Rest' }
data_zone(0).define_singleton_method(:name) { 'Oars-Rest' }
STATE = PFM.game_state
NO_SCREEN = Class.new { def self.new(*) = allocate; def main = nil }

# PSDK's evolution screen (GamePlay::Evolve): a copy evolves first, then the real one, unless the player stops it
$stop_evolution = false
GamePlay.define_singleton_method(:make_pokemon_evolve) do |pokemon, id, form = nil, *|
  pokemon.clone.evolve(id, form)
  pokemon.evolve(id, form) unless $stop_evolution
end
Battle::Logic::BattleInfo.define_method(:player_basic_info) { [$actors, 'Me', 'Trainer', 'back', $bag] }
def fresh(*party)
  $actors.clear
  party.each { |pokemon| STATE.add_pokemon(pokemon) }
  party.first
end
def make(name, level, **more) = PFM::Pokemon.generate_from_hash({ id: name, level: level, no_shiny: true, stats: [0] * 6, nature: 0 }.merge(more))
def info(*foes, trainers: nil, friend: 0)
  %i[Trainer_Battle_ID Second_Trainer_ID].each_with_index { |name, i| $game_variables[Yuki::Var.const_get(name)] = trainers ? trainers[i].to_i : 0 }
  $game_temp.battle_can_lose = true
  return Battle::Logic::BattleInfo.from_old_psdk_settings(trainers[0], trainers[1].to_i, friend) if trainers

  music = RPG::AudioFile.new('music', 100, 100)
  info = Battle::Logic::BattleInfo.new(battle_bgm: music, victory_bgm: music, defeat_bgm: music)
  info.add_party(0, *info.player_basic_info)
  info.add_party(1, foes, nil, nil, nil, nil, nil, 1)
  return info
end
def hit(position = 0, name = :tackle, target: 0)
  lambda do |scene|
    user = scene.logic.battler(0, position)
    Battle::Actions::Attack.new(scene, user.moveset.find { |one| one.db_symbol == name } || user.moveset.first, user, 1, target)
  end
end
def kinds(pokemon) = pokemon.life.moments.sort_by(&:order).map(&:kind)
def told(pokemon) = World::Moments.lines(pokemon).map { |line| [line.day, line.text].reject(&:empty?).join(' ') }
def fight(battle_info, *turns, **answers) = Battle::Rehearsal.of(battle_info, *turns, **answers).play

# ---- how it joins ----------------------------------------------------------------------------------------------------------------------------------
$world.day = 2
karp = fresh(make(:magikarp, 5))
check('who joins gets a record: where, which day, which level', karp.life.met.values_at(:how, :zone, :day, :level) == [:joined, 0, 2, 5] && told(karp) == ['Day 3 Joined you at Oars-Rest'])
before = karp.life
STATE.add_pokemon(karp)
check('coming back does not begin it again', karp.life.equal?(before))
wild = make(:wingull, 3)
check('a wild one has none', wild.life.nil?)

# ---- a wild one beaten ------------------------------------------------------------------------------------------------------------------------------
karp = fresh(make(:magikarp, 60))
fight(info(make(:wingull, 3)), hit)
check('battles, turns and the one it beat are counted', karp.life.counts == { battles: 1, turns: 1, beat: 1 })
check('its first win is a moment', told(karp).last == 'Day 3 First win, against a Wingull')
fight(info(make(:machop, 3)), hit)
check('the second win is only counted', karp.life.count(:beat) == 2 && kinds(karp) == %i[first_win])
check('the beaten wild one still has none', wild.life.nil?)

# ---- it falls ------------------------------------------------------------------------------------------------------------------------------------
$world.day = 5
karp = fresh(make(:magikarp, 5))
fight(info(make(:dragonite, 90)), hit)
check('it fell: counted, to a stronger one, and to whom', karp.life.counts.values_at(:battles, :fell, :fell_stronger, :beat) == [1, 1, 1, nil] && karp.life.falls == [{ day: 5, foe: :dragonite, who: nil, stronger: true }])
check('its first fall is told', told(karp).last == 'Day 6 Fell for the first time, to a Dragonite')
check('a single Pokémon is not "the last one standing"', kinds(karp) == %i[first_fall])

# ---- the last one standing --------------------------------------------------------------------------------------------------------------------------
karp, drag = make(:magikarp, 5), make(:dragonite, 60)
fresh(karp, drag)
send_out = ->(name) { { show_pokemon_choice: -> (*) { $battle.logic.all_battlers.find { |one| one.bank == 0 && one.original.db_symbol == name } } } }
def run(battle_info, *turns, **answers) = ($battle = Battle::Rehearsal.of(battle_info, *turns, **answers)).play
run(info(make(:dragonite, 30)), hit, hit, hit, **send_out.(:dragonite))
check('the other one won alone: told', told(drag).last(2) == ['Day 6 First win, against a Dragonite', 'Day 6 Won as the last one standing'])
check('the one who fell is not the last', kinds(karp) == %i[first_fall] && karp.life.count(:battles) == 1 && drag.life.count(:battles) == 1)
karp, wing = make(:magikarp, 5), make(:wingull, 5)
fresh(karp, wing)
run(info(make(:dragonite, 90)), hit, hit, **send_out.(:wingull))
check('everybody fell: the last one to fall is told', told(wing).last(2) == ['Day 6 Fell for the first time, to a Dragonite', 'Day 6 Fell, the last one standing'] && kinds(karp) == %i[first_fall])

# ---- a named character ----------------------------------------------------------------------------------------------------------------------------
$world.day = 9
drag = fresh(make(:dragonite, 60))
fight(info(trainers: [1]), hit, hit)
check('against Vex: one line for the person, both of the beaten ones counted', told(drag).last == 'Day 10 Beat Vex' && drag.life.moment(:person).data.values_at(:who, :beat, :fell) == [:vex, 2, 0] && drag.life.count(:beat) == 2)
$world.day = 19
drag.hp = 1
fight(info(trainers: [2]), hit)
check('it falls to Vex later: the same line is brought up to date', told(drag) == ['Day 10 Joined you at Oars-Rest', 'Day 10 First win, against a Wingull', 'Day 20 Fell to Vex'])
check('what was before stays in the numbers', drag.life.moment(:person).data.values_at(:beat, :fell) == [2, 1] && drag.life.falls.last[:who] == :vex)
$world.day = 30
drag.hp = drag.max_hp
fight(info(trainers: [1]), hit, hit)
check('beaten again: "Beat Vex", and only now the first fall has a line of its own', told(drag).last(2) == ['Day 20 Fell for the first time, to Vex', 'Day 31 Beat Vex'])
fight(info(trainers: [3]), hit)
check('a trainer who is nobody in the World makes no line', kinds(drag).count(:person) == 1)
fight(info(trainers: [4]), hit)
check('somebody whose job says "not remembered" makes none', kinds(drag).count(:person) == 1)
World::Lives.face(:bob, :'trainer:bob')
$texts[100_029] = nil
fight(info(trainers: [3]), hit)
check('a trainer who is to be remembered has a line', drag.life.moment(:person).data[:who] == :'trainer:bob')
fight(info(trainers: [3]), hit)
check('that was for one battle', drag.life.moments.find { |one| one.data[:who] == :'trainer:bob' }.data[:beat] == 1)
karp, wing = make(:magikarp, 5), make(:wingull, 5)
fresh(karp, wing)
run(info(trainers: [2]), hit, hit, **send_out.(:wingull))
check('the last one standing is added to the person\'s line, and told once', told(wing).last == 'Day 31 Fell to Vex, the last one standing' && told(wing).size == 2 && told(karp).last == 'Day 31 Fell to Vex')
check('for questions both moments are kept', kinds(wing).sort == %i[first_fall last person])

# ---- much stronger ones --------------------------------------------------------------------------------------------------------------------------------
check('stronger is about the six numbers, not the level', World::Lives.ratio(make(:dragonite, 25), make(:magikarp, 30)) > 1.3 && World::Lives.ratio(make(:magikarp, 30), make(:magikarp, 30)) == 1)
karp = fresh(make(:magikarp, 12))
smash = lambda do |scene|
  scene.logic.battler(1, 0).hp = 1
  hit.(scene)
end
[20, 30, 25, 40, 22].each { |level| karp.hp = karp.max_hp; fight(info(make(:machop, level).tap { |foe| foe.status = 0; foe.ev_spd = 0 }), smash) }
great = karp.life.moments.select { |one| one.kind == :stronger }.map { |one| one.data[:ratio] }.sort
check('the three greatest of the much stronger ones', great.size == 3 && great == karp.life.moments.select { |one| one.kind == :stronger }.map { |one| one.data[:ratio] }.max(3).sort && told(karp).any? { |line| line.end_with?('Beat a much stronger Machop') })

# ---- pulled back, held on ------------------------------------------------------------------------------------------------------------------------------
drag, wing = make(:dragonite, 60), make(:wingull, 60)
fresh(drag, wing)
swap = lambda do |scene|
  who, with = scene.logic.battler(0, 0), scene.logic.all_battlers.find { |one| one.bank == 0 && one.position == -1 }
  Battle::Actions::Switch.new(scene, who, with)
end
hurt = ->(rate, action) { ->(scene) { one = scene.logic.battler(0, 0); one.hp = (one.max_hp * rate).to_i; action.(scene) } }
fight(info(make(:wingull, 2)), swap, hurt.(0.2, swap), hit)
check('pulled back while badly hurt: only then', drag.life.count(:pulled_back) == 0 && wing.life.count(:pulled_back) == 1)
check('turns are those it was on the field', drag.life.count(:turns) == 2 && wing.life.count(:turns) == 1)
fight(info(make(:wingull, 2)), hurt.(0.2, hit))
check('stood to the end badly hurt', drag.life.count(:held_on) == 1 && wing.life.count(:held_on) == 0 && wing.life.count(:battles) == 1)

# ---- fled, caught ----------------------------------------------------------------------------------------------------------------------------------------
before = Marshal.dump(drag.life.moments)
fight(info(make(:wingull, 2)), ->(scene) { scene.logic.battle_result = 1; scene.instance_variable_set(:@next_update, :battle_end) })
check('got away: a battle, nothing to tell', Marshal.dump(drag.life.moments) == before && drag.life.count(:held_on) == 1)
Battle::Logic::CatchHandler.define_method(:try_to_catch_pokemon) { |*| true }
$options.catch_rename = false
wild = make(:machop, 10)
fight(info(wild), ->(scene) { scene.logic.battler(1, 0).hp = 1; scene.send(:caught, PFM::ItemDescriptor.actions(:heal_ball)); nil })
check('caught: barely alive, although the ball healed it', $actors.include?(wild) && wild.life.met.values_at(:how, :state) == %i[caught barely] && told(wild) == ['Day 31 Caught at Oars-Rest, barely alive'])
check('it does not remember a fight on the player\'s side', wild.life.counts == {})
wild = make(:machop, 10)
fight(info(wild), ->(scene) { scene.send(:caught, PFM::ItemDescriptor.actions(:poke_ball)); nil })
check('caught unhurt', told(wild) == ['Day 31 Caught at Oars-Rest'])

# ---- evolution -------------------------------------------------------------------------------------------------------------------------------------------
karp = fresh(make(:magikarp, 19))
grown = lambda do |scene| # PSDK's screen for the experience does this: the next level, and a request to evolve
  one = scene.logic.battler(0, 0)
  one.original.level = one.level = 20
  scene.logic.evolve_request << one
  smash.(scene)
end
fight(info(make(:wingull, 15)), grown)
check('it evolved after the battle: once, and after its first win', karp.db_symbol == :gyarados && kinds(karp).last(1) == %i[evolved] && kinds(karp).first == :first_win && told(karp).last == 'Day 31 Evolved into Gyarados')
karp = fresh(make(:magikarp, 25))
$stop_evolution = true
GamePlay.make_pokemon_evolve(karp, 130, 0)
check('stopped by the player: the copy wrote nothing', karp.db_symbol == :magikarp && kinds(karp) == [])
$stop_evolution = false

# ---- two against two, with a friend ----------------------------------------------------------------------------------------------------------------------
drag, wing = make(:dragonite, 60), make(:dragonite, 60)
fresh(drag, wing)
battle = run(info(trainers: [1, 5]), ->(scene) { [hit(0, target: 0).(scene), hit(1, target: 1).(scene)] }, ->(scene) { [hit(0, target: 0).(scene), hit(1, target: 0).(scene)] })
check('two trainers: each beaten one belongs to its own', drag.life.moment(:person).data[:who] == :vex && wing.life.moments.any? { |one| one.data[:who] == :maren })
drag = fresh(make(:dragonite, 60))
battle = run(info(trainers: [1, 5], friend: 3), *([->(scene) { [hit(0, target: scene.logic.alive_battlers(1).first.position).(scene)] }] * 5))
friend = battle.logic.all_battlers.find { |one| one.bank == 0 && one.party_id == 1 }
check('a friend\'s Pokémon gets no record', friend && friend.original.life.nil? && drag.life.count(:battles) == 1)

# ---- the AI thinks -------------------------------------------------------------------------------------------------------------------------------------------
fresh(*Array.new(6) { make(:dragonite, 50) })
$actors.each { |pokemon| 24.times { |i| pokemon.life.moments << World::Moment.new(:evolved, i, i, { foe: :gyarados }) } }
battle = Battle::Rehearsal.of(info(make(:wingull, 5)), hit)
$scene = battle
dump = Marshal.dump($actors.map(&:life))
copies = nil
1000.times { copies = battle.clone.extend(Battle::SceneMock) }
copies.logic.damage_handler.damage_change(999, copies.logic.battler(1, 0), copies.logic.battler(0, 0), nil)
copies.logic.update_battler_turn_count
check('the AI thinks 1,000 times: nothing is noted', Marshal.dump($actors.map(&:life)) == dump && copies.world_fight.nil? && battle.world_fight.instance_variable_get(:@turns).empty?)
battle.play

# ---- eggs, gifts, trades, boxes ---------------------------------------------------------------------------------------------------------------------------
$world.day = 40
egg = make(:magikarp, 1)
egg.egg_init
fresh(egg)
check('an egg has no record', egg.egg? && egg.life.nil?)
egg.step_remaining = 0
egg.egg_finish
check('it begins when it hatches', told(egg) == ['Day 41 Hatched at Oars-Rest'])
$actors.clear
World::Effects.run([{ kind: 'give_pokemon', pokemon: 'growlithe', level: 12, nickname: 'Ember', past: [3, 2, 99] }], World::Context.new(nil, 1, nil, :vex))
dog = $actors.first
check('given in a talk: from whom; with a nickname and what was before', dog.given_name == 'Ember' && told(dog) == ['Doran found it as a starving pup', 'Day 41 From Vex, at Oars-Rest'])
check('a hidden one from before is there for questions', dog.life.moment(:author, 2) && dog.life.moment(:author, 99).nil?)
World::Effects.run([{ kind: 'give_pokemon', pokemon: 'wingull', level: 3 }])
check('given by nobody: joined', told($actors.last) == ['Day 41 Joined you at Oars-Rest'])
other = make(:machop, 9, trainer_id: 77, trainer_name: 'Ann')
STATE.add_pokemon(other)
check('somebody else\'s: by trade', told(other) == ['Day 41 Came by trade at Oars-Rest'])
swapped = make(:machop, 9)
$game_system.map_interpreter.instance_exec { def self.message(*) = nil; npc_trade_sequence(0, swapped) }
check('a trade with somebody', $actors[0].equal?(swapped) && swapped.life.met[:how] == :traded)

World::Effects.run([{ kind: 'moment', uid: 1, who: 'party' }, { kind: 'moment', uid: 2, who: 'first' }, { kind: 'moment', uid: 4, who: 'party' }, { kind: 'moment', uid: 1, who: 'party' }])
check('"everybody will remember this": once each', $actors.all? { |one| told(one).last == 'Day 41 Was there the night the camp burned' && one.life.moments.count { |m| m.data[:uid] == 1 } == 1 })
check('a hidden one is not on the page', swapped.life.moment(:author, 2) && told(swapped).size == 2 && !$actors.last.life.moment(:author, 2))

long, short = $actors[1], $actors[2]
[long, short].each { |one| $actors.delete(one); $storage.store(one) }
World::Lives.settle
$world.day += 5
[$storage.boxes[0].content].each { |box| box[box.index(short)] = nil }
$actors << short
World::Lives.settle
$world.day += 25
World::Lives.settle
[$storage.boxes[0].content].each { |box| box[box.index(long)] = nil }
$actors << long
World::Lives.settle
check('back after 30 days in a box, not after 5', told(long).last == 'Day 71 Back with you after 30 days' && kinds(short).none?(:back) && long.life.boxed_on.nil?)
many = Array.new(8) { make(:wingull, 2) }.each { |one| STATE.add_pokemon(one) }
check('with a full party one joins into a box', !$actors.include?(many.last) && many.last.life.boxed_on == 70)
days = $actors.first.life.count(:party_days)
World::Lives.new_days(3)
check('days in the party', $actors.first.life.count(:party_days) == days + 3 && many.last.life.count(:party_days).zero?)

# ---- limits ------------------------------------------------------------------------------------------------------------------------------------------------
one = fresh(make(:gyarados, 50))
foes = %i[wingull machop dragonite growlithe]
people = (1..60).map { |i| :"person#{i}" }
seconds = Benchmark.realtime do
  10_000.times do |i|
    $world.day = i / 10
    World::Moments.note(one, :first_win, foe: foes.sample)
    World::Moments.note(one, :stronger, foe: foes.sample, ratio: 1.3 + rand)
    World::Moments.note(one, :first_fall, foe: foes.sample, battle: i)
    World::Moments.note(one, :last, won: rand(2) == 0, battle: i) if i % 7 == 0
    World::Moments.note(one, :person, who: people.sample, beat: 1, fell: 0, last: :beat, battle: i) if i % 3 == 0
    World::Moments.note(one, :evolved, foe: :gyarados) if i % 1000 == 0
    World::Moments.note(one, :back, days: 20 + i) if i % 100 == 0
    one.life.fell_to(:machop, nil, false)
  end
end
check("10,000 battles: at most 24 moments, eight people, three greatest, two of the last (#{one.life.moments.size})", one.life.moments.size <= 24 && kinds(one).count(:person) == 8 && kinds(one).count(:stronger) <= 3 && kinds(one).count(:last) <= 2 && one.life.falls.size == 5)
size = Marshal.dump(one.life).size
check("such a record is small (#{size} bytes)", size < 2000)
check('how you met is always there', told(one).first.include?('Joined you'))
20.times { World::Moments.note(one, :evolved, foe: :gyarados) }
check('meeting, evolving and what an author wrote stay, the least important goes', kinds(one).count(:evolved) == 30 && (kinds(one) - %i[evolved]).empty?)

# ---- the save ----------------------------------------------------------------------------------------------------------------------------------------------
older = make(:machop, 8)
$actors << older
older.life = nil
loaded = Marshal.load(Marshal.dump([STATE.actors, STATE.storage.boxes, $world]))
check('the record comes back from a save', loaded[0][0].life.moments.map(&:kind) == one.life.moments.map(&:kind) && loaded[0][0].life.met == one.life.met)
boxes = $storage.boxes.drop(1)
boxes.push(PFM::Storage::Box.new(30, 'more', 1)) while boxes.size < 20
$storage.boxes.replace([$storage.boxes[0], *boxes])
600.times { |i| ($storage.boxes[1 + i / 30].content[i % 30] = make(:wingull, 2)).life = nil }
seconds = Benchmark.realtime { World::Lives.on_game_ready }
check('a Pokémon from before there were records: place, no day, nothing made up', told(older) == ['Met at Oars-Rest'] && older.life.moments.empty?)
check("600 older ones when a save is loaded: #{(seconds * 1000).round(1)} ms", seconds < 0.05)
seconds = Benchmark.realtime { 100.times { World::Lives.settle } } / 100
check("looking after 600 in boxes: #{(seconds * 1000).round(2)} ms", seconds < 0.005)
battle = Battle::Rehearsal.of(info(make(:wingull, 5)), hit)
seconds = Benchmark.realtime { 100.times { battle.world_fight.read(battle) } } / 100
check("reading a battle: #{(seconds * 1000).round(3)} ms", seconds < 0.001)

# ---- settings, sentences ------------------------------------------------------------------------------------------------------------------------------------
File.write('Data/Studio/worldStateIds.json', JSON.dump({ nextUid: 9, moments: { off: %w[first_win nonsense], texts: { beat: 6, fell: nil }, long: 7 } }))
settings = World::Moments.read_settings('Data/Studio')
check('Studio\'s settings are read', settings == { off: [:first_win], texts: { beat: 6 }, long: 7 })
__game_data[:pokemon_memory] = settings
World::Moments.reset!
drag = fresh(make(:dragonite, 60, given_name: 'Bolt'))
fight(info(trainers: [1]), hit, hit)
check('a kind that is off is not noted; a sentence of the project\'s own', told(drag).last == "Day #{$world.day + 1} Bolt drove Vex off" && kinds(drag) == %i[person])
__game_data[:pokemon_memory] = nil
World::Moments.reset!
$options.instance_variable_set(:@language, 'fr')
check('French', told(drag).last == "Jour #{$world.day + 1} A battu Vex")
$options.instance_variable_set(:@language, 'de')
check('a language without sentences of its own takes the English ones', told(drag).last == "Day #{$world.day + 1} Beat Vex")
$options.instance_variable_set(:@language, 'en')
data_zone(0).define_singleton_method(:name) { '' }
check('a place without a name is left out', told(drag).first == "Day #{$world.day + 1} Joined you")
data_zone(0).define_singleton_method(:name) { 'Oars-Rest' }
every = World::Moments::SENTENCES.transform_values { |sentences| sentences.transform_values(&:length) }
check('English and French tell the same moments', every['en'].keys == every['fr'].keys)

# ---- PSDK's summary with the page --------------------------------------------------------------------------------------------------------------------------------
$keys = []
Input.define_singleton_method(:trigger?) { |key| $keys.include?(key) }
Input.define_singleton_method(:repeat?) { |key| $keys.include?(key) }
Input.define_singleton_method(:press?) { |key| $keys.include?(key) }
class Object
  private

  %i[play_decision_se play_cancel_se play_cursor_se play_buzzer_se].each { |name| define_method(name) { nil } }
end
PAGE = GamePlay::Summary::WORLD_LIFE_PAGE
class GamePlay::Summary
  attr_reader :index, :uis, :top, :base_ui, :running
  def open = (@running = true; create_graphics; self)
  def key(*names) = ($keys = names; update_inputs; $keys = []; self)
  def buttons = @base_ui.instance_variable_get(:@texts_array)[ctrl_id_state]
end
def page_of(scene) = scene.uis[PAGE]
def seen(page) = page.instance_variable_get(:@lines).map { |line| line.map(&:text).reject(&:empty?).join(' ') }.reject(&:empty?)
few = fresh(make(:magikarp, 60), make(:gyarados, 60))
fight(info(make(:wingull, 3)), hit)
scene = GamePlay::Summary.new(few, :view, $actors).open
check('the summary opens on PSDK\'s first page; the button to the left leads to the life', scene.index == 0 && scene.buttons[1] == 'Life' && !page_of(scene).visible)
info_text = scene.uis[0].instance_variable_get(:@text_info).text
check("the first page tells the day of the game, not the computer's (#{info_text.strip.inspect})", info_text.include?("Day #{$world.day + 1}") && info_text.include?('Joined you at Oars-Rest') && !info_text.include?(Time.now.year.to_s))
scene.key(:LEFT)
check('one press to the left opens the page', scene.index == PAGE && page_of(scene).visible && scene.top.stack.none?(&:visible))
check('it lists what is told', seen(page_of(scene)) == told(few) && scene.buttons[0] == '9000:112')
scene.key(:A)
check('nothing left over: there is no list to enter', !scene.instance_variable_get(:@world_reading))
scene.key(:DOWN)
check('up and down show the next Pokémon, still on this page', scene.instance_variable_get(:@pokemon).equal?($actors[1]) && scene.index == PAGE && scene.top.stack.none?(&:visible))
scene.key(:RIGHT)
check('one to the right is the first page again, with its left side', scene.index == 0 && !page_of(scene).visible && scene.top.stack.any?(&:visible))
scene.key(:RIGHT).key(:RIGHT)
check('from the moves it is the next one (contest and ribbons are switched off)', scene.index == 2 && scene.buttons[2] == 'Life' && scene.key(:RIGHT).index == PAGE)
scene.send(:mouse_left)
check('the mouse passes over pages that are not there', scene.index == 2)
scene.send(:mouse_right)
check('and comes back', scene.index == PAGE)
scene.key(:B)
check('B leaves', !scene.running)

full = $actors[0]
18.times { |i| $world.day = 80 + i; World::Moments.note(full, :evolved, foe: :gyarados) }
World::Moments.note(full, :author, uid: 1)
scene = GamePlay::Summary.new(full, :view, $actors).open.key(:LEFT)
page = page_of(scene)
check("more than fits: #{page.size} rows of #{told(full).size}, a bar, and \"Read\"", page.more? && scene.buttons[0] == 'Read' && page.instance_variable_get(:@bars).all?(&:visible))
scene.key(:A).key(:DOWN)
check('in the list down scrolls and does not change the Pokémon', seen(page) == told(full)[1, page.size] && scene.instance_variable_get(:@pokemon).equal?(full))
40.times { scene.key(:DOWN) }
bar = page.instance_variable_get(:@bars)
check('the last moment can be reached; the bar is at its end', seen(page).last == told(full).last && bar.last.y + bar.last.height == bar.first.y + bar.first.height)
scene.key(:LEFT)
check('left and right wait', scene.index == PAGE)
scene.key(:B)
check('B leaves the list, not the summary', scene.running && !scene.instance_variable_get(:@world_reading) && scene.buttons[0] == 'Read')
Mouse.wheel = 3
scene.update_mouse(false)
check('the wheel scrolls', seen(page) == told(full)[page.instance_variable_get(:@rows).first, page.size] && Mouse.wheel == 0)

egg = make(:magikarp, 1)
egg.egg_init
$actors << egg
scene.key(:UP)
check('an egg has no such page', scene.instance_variable_get(:@pokemon).equal?(egg) && scene.index == 0 && scene.buttons[1] != 'Life')
check('and no date of the computer', !scene.uis[0].instance_variable_get(:@text_info).text.include?(Time.now.year.to_s))
battle = Battle::Rehearsal.of(info(make(:wingull, 5)), hit)
$scene = battle
scene = GamePlay::Summary.new(battle.logic.battler(0, 0), :view, battle.logic.all_battlers.select { |one| one.bank == 0 }).open
check('not in a battle', scene.buttons[1] != 'Life' && scene.key(:LEFT).index == 2)
scene.send(:mouse_right)
check('also not with the mouse', scene.index == 0)
skill = GamePlay::Summary.new(full, :skill, $actors).open
check('choosing a move is as it was', skill.index == 2 && skill.buttons[2].nil?)
$scene = nil

[[320, 240], [400, 240], [480, 270]].each do |width, height|
  page = UI::LifePage.new(Viewport.new(0, 0, width, height))
  page.data = full
  all = []
  30.times { all |= seen(page); break unless page.scroll(1) }
  texts = page.instance_variable_get(:@lines).map(&:last)
  window = page.instance_variable_get(:@window)
  inside = texts.all? { |text| text.x + text.real_width <= window.width - 32 && text.y + 16 <= window.height }
  check("a frame of #{width} × #{height}: #{page.size} rows, all can be read, nothing is cut off", inside && window.y + window.height <= height - 28 && window.x + window.width <= width && all.last == told(full).last)
end
long = 'Was carried through the whole of the burning camp by somebody it had never seen before that night and never forgot'
rows = UI::LifeRows.new([World::Moments::Line.new('Day 3', long)], 200, 10) { |text| text.length * 6 }
check('a sentence that is too long goes on below its line', rows.rows.size > 2 && rows.rows.map(&:last).join(' ') == long && rows.rows.all? { |_, words| words.length * 6 <= 200 - rows.day_width } && rows.rows[1][0] == '')

# ---- battles that begin in the World: jobs and scenes ----------------------------------------------------------------------------------------------------------------
$scene = nil
of_job = ->(remember, who) { World::Lives.person_of_job(World::JobsCompiler.compile([{ 'kind' => 'trainer', 'trainer' => 'bob', 'remember' => remember }.compact], 'bob', []).first, who) }
check('a job: named characters are remembered, background trainers when the author says so', of_job.(nil, :vex) == :vex && of_job.(false, :vex).nil? && of_job.(nil, nil).nil? && of_job.(true, nil) == :'trainer:bob')
of_scene = ->(remember, who = nil) { World::Lives.person_of_scene(:vex_weak, remember, who) }
check('a scene\'s battle: whoever has the trainer as a job, else who talks, or as the author says',
      of_scene.(nil, :maren) == :vex && World::Lives.person_of_scene(:bob, nil, :maren) == :maren && of_scene.('nobody').nil? && of_scene.('trainer') == :'trainer:vex_weak' && of_scene.('maren') == :maren)
started = []
interpreter = $game_system.map_interpreter
interpreter.define_singleton_method(:start_trainer_battle) { |id, **| started << id }
interpreter.send(:world_scene_trainer, { trainer: :bob, remember: 'maren' })
check('the scene says so before its battle begins', started == [3] && World::Lives.person_behind(:bob) == :maren)
drag = fresh(make(:dragonite, 60))
fight(info(trainers: [3]), hit)
check('and it is told so, for this battle only', told(drag).last == "Day #{$world.day + 1} Beat Maren" && World::Lives.person_behind(:bob).nil?)

# ---- what Studio made (custom/tests/render/moments.tsx) ------------------------------------------------------------------------------------------------------------------
folder = ARGV[1] && File.join(ARGV[1], 'moments')
if folder && File.directory?(folder)
  read = ->(name) { JSON.parse(File.read(File.join(folder, "#{name}.json"))) }
  studio = read.('sentences')
  check('Studio and the game tell the same sentences', studio['sentences'] == JSON.parse(JSON.dump(World::Moments::SENTENCES)))
  check('... note the same kinds, and call the same time long', studio['kinds'].map(&:to_sym) == World::Moments::KINDS && studio['long'] == World::Moments::LONG)
  FileUtils.cp(File.join(folder, 'worldStateIds.json'), 'Data/Studio/worldStateIds.json')
  read.('groups').each { |group| put("worldStates/#{group['dbSymbol']}", group) }
  put('characters/vex', read.('vex'))
  Kernel.load(File.join(SCRIPTS, 'tools/Studio2PSDK.rb'))
  $stdout, kept = StringIO.new, $stdout
  Studio2PSDK.convert
  $stdout = kept
  data = load_data('Data/Studio/psdk.dat')
  %i[world_states world_states__id world_characters world_characters__id pokemon_memory].each { |key| __game_data[key] = data[key] }
  World::Registry.reset!
  World::Lives.reset!
  $texts[760_000] = read.('texts').each_with_index.to_h { |words, id| [id, words] }
  check('its settings arrive in the game', World::Moments.settings.values_at(:off, :long) == [[:last], 7])
  fresh(make(:magikarp, 5))
  World::Effects.run(read.('effects'), World::Context.new(nil, 1, nil, :vex))
  check('"it will remember this", as Studio saved it', told($actors[0]).last == "Day #{$world.day + 1} Was there the night the camp burned" && told($actors[1]) == ['Doran found it as a starving pup', "Day #{$world.day + 1} From Vex, at Oars-Rest"] && $actors[1].given_name == 'Ember')
  drag = fresh(make(:dragonite, 60))
  World::Moments.note(drag, :person, who: World::Lives.person_behind(:vex_1), beat: 1, fell: 0, last: :beat, battle: 1)
  check('the sentence of its own, and who has the job', told(drag).last == "Day #{$world.day + 1} Dragonite drove Vex off" && World::Lives.person_behind(:vex_2).nil?)
  check('the battle of a scene', World::SceneCompiler.send(:battle, read.('battle'))[:remember] == 'doran')
else
  puts 'SKIP what Studio made (run custom/tests/render/run.sh first)'
end
check("nothing PSDK complains about (#{$errors.uniq.first(3)})", ($errors.uniq - ['Please stop using Bitmap!', "Text file 27 doesn't exist."]).empty?)
exit($fails.zero? ? 0 : 1)
