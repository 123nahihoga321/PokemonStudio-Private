# The player's own Pokémon in a scene (P2) with all of PSDK's scripts (whole_game.rb): which one is meant, its walking picture, its name and its cry, with PSDK's real Pokémon.
# In a scene: world_own_test.rb. Usage: ruby -W0 world_own_real_test.rb <PSDK scripts folder>
SCRIPTS = ARGV[0]
require_relative 'whole_game'
srand(5)
write_studio
move(1, 'tackle', 40)
creature(133, 'eevee', [55, 55, 50, 55, 45, 65], evolutions: [{ dbSymbol: 'umbreon', form: 0, conditions: [{ type: 'minLevel', value: 20 }] }])
creature(197, 'umbreon', [95, 65, 110, 65, 60, 130])
file = 'Data/Studio/pokemon/eevee.json'
data = JSON.parse(File.read(file))
pictures = ->(name) { { hasFemale: true, character: name, characterF: "#{name}f", characterShiny: "#{name}s", characterShinyF: "#{name}fs", cry: "#{name}.ogg" } }
data['forms'][0]['resources'].merge!(pictures.('133'))
data['forms'] << JSON.parse(JSON.dump(data['forms'][0])).merge('form' => 1).tap { |form| form['resources'].merge!(pictures.('133_01')) }
File.write(file, JSON.dump(data))
file = 'Data/Studio/pokemon/umbreon.json'
data = JSON.parse(File.read(file))
data['forms'][0]['resources'].merge!(character: '197', cry: '')
File.write(file, JSON.dump(data))
put('worldStates/m', { klass: 'StateGroup', id: 1, dbSymbol: 'm', path: 'camp', description: '', entries: [{ uid: 1, key: 'star', type: 'named', scope: 'global', default: false, label: 'Star', named: { free: false } }] })
begin_game
OWN = World::Own
def make(name, level = 10, **more) = PFM::Pokemon.generate_from_hash({ id: name, level: level, no_shiny: true, gender: 1, stats: [0] * 6, nature: 0 }.merge(more))
def context(chosen = nil) = World::Context.new(nil, 1).tap { |one| one.chosen = chosen }
def meant(who, chosen = nil) = OWN.meant("pokemon:#{who}", context(chosen))

male, female, shiny, both, form = [make(:eevee), make(:eevee, gender: 2), make(:eevee, no_shiny: false, shiny: true), make(:eevee, gender: 2, no_shiny: false, shiny: true), make(:eevee, form: 1)]
check('the walking picture of a male, a female, a shiny one, both, and another form', [male, female, shiny, both, form].map { |one| OWN.picture(one) } == %w[133 133f 133s 133fs 133_01])
check('... and their own cries', [male, form].map(&:cry) == ['Audio/SE/Cries/133.ogg', 'Audio/SE/Cries/133_01.ogg'])
$actors.clear
egg = make(:eevee).tap(&:egg_init)
$actors.push(egg, male, female)
check('an egg is nobody: not the first, not of the party, not chosen', meant('first') == [male] && meant('party') == [male, female] && meant('chosen', egg) == [] && egg.cry == '')
male.hp = 0
check('a fallen one is there', meant('party') == [male, female] && meant('first') == [male] && !male.alive?)
male.hp = male.max_hp
male.given_name = 'Rex'
check('its name above the box', OWN.name('chosen', context(female)) == 'Eevee' && OWN.name('first', context) == 'Rex')
check('a name nobody has: what the author called it', OWN.name('named:1', context) == 'Star' && meant('named:1') == [])
$world.named[1] = female
check('the named one', meant('named:1') == [female] && OWN.name('named:1', context) == 'Eevee')
key = OWN.key(female)
OWN.picture(female)
female.evolve(197, 0)
check('it evolves: another picture, the same body', OWN.picture(female) == '197' && OWN.key(female) == key && meant('named:1') == [female])
check('a species without a cry in Studio: the one PSDK takes', female.cry == 'Audio/SE/Cries/197Cry')
form.form_calibrate(:none) if form.respond_to?(:form_calibrate)
$actors.delete(female)
$storage.store(female)
check('in a box it can still be shown, and is not of the party', meant('named:1') == [female] && meant('party') == [male])
$actors.clear
check('no Pokémon at all: nobody, no error', meant('first') == [] && meant('party') == [] && meant('chosen') == [] && OWN.name('first', context).nil?)
known = []
Audio.define_singleton_method(:se_play) { |name, *| known << name }
teller = Interpreter.new
$actors.push(male)
teller.send(:world_own_cry, 'pokemon:first')
teller.send(:world_own_cry, 'pokemon:named:1')
teller.send(:world_own_cry, 'pokemon:chosen')
check('the cry that is heard', known == ['Audio/SE/Cries/133.ogg', 'Audio/SE/Cries/197Cry'])
check("nothing was reported as an error#{$errors.empty? ? '' : ": #{$errors.first}"}", $errors.empty?)
puts $fails.zero? ? 'all passed' : "#{$fails} failure(s)"
exit($fails.zero? ? 0 : 1)
