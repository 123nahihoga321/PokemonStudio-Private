# Loaded near the end of world_clock_test.rb: an evening at a campfire (P2), as Studio makes it (custom/tests/render/own.tsx, own.json): a place to rest whose scene before is
# that evening and whose scene afterwards speaks of {chosen}. The Pokémon are small stand-ins (PSDK's: world_own_real_test.rb); the party's screen is answered by $choose.
studio = File.join(ARGV[3].to_s, 'own.json')
return puts('SKIP an evening at the fire (run custom/tests/render/run.sh first)') unless File.exist?(studio)

studio = JSON.parse(File.read(studio))
Camper = Struct.new(:name, :hp, :egg) do
  def egg? = egg == true
  def dead? = hp <= 0 || egg?
  def alive? = !dead?
  def max_hp = 30
  def given_name = name
  def character_name = name.downcase
  def cry = "Audio/SE/Cries/#{name}"
  def status=(value); end
  def cure = nil
  def skills_set = []
  def life = @life ||= Struct.new(:boxed_on) { def add(*) = nil }.new # its record (P1.1) is not what is tested here
end
module Audio; def self.se_play(file, *) = ($heard ||= []) << file; end
class Interpreter
  private

  def world_scene_choose(*) = (chosen = $choose.shift) ? ((@world_chosen = chosen) && 0) : 1
end
FileUtils.mkdir_p('camp')
Dir.chdir('camp')
%w[worldStates events eventPlacements characters characterTypes conversations quests shops].each { |name| FileUtils.mkdir_p("Data/Studio/#{name}") }
put('worldStates/camp', klass: 'StateGroup', id: 1, dbSymbol: 'camp', path: 'camp', description: '', entries: [{ uid: 31, key: 'left_to_do_tonight', type: 'number', scope: 'global', default: 0, variableId: 131 }])
put('conversations/evening_at_the_fire', studio['evening'].merge('csvFileId' => 600_555))
put('conversations/morning', klass: 'Conversation', id: 2, dbSymbol: 'morning', csvFileId: 600_556, character: '', blocks: [say(1)])
$file_texts[600_555] = studio['eveningTexts'].to_h
$file_texts[600_556] = { 1 => '{chosen} is awake.' }
fire = { kind: 'rest', until: %w[morning], sameDay: false, heals: 'half', price: { item: 'oran_berry', count: 1 }, before: 'evening_at_the_fire', after: 'morning', ask: nil, refused: nil, poor: nil, sound: '', returnHere: false }
put('eventPlacements/map012', klass: 'EventPlacements', id: 12, dbSymbol: 'map012', mapId: 12, csvFileId: 740_012, nextUid: 9, placements: [
      { uid: 1, x: 9, y: 7, direction: 2, behaviours: [fire], appearance: { appearance: { characterName: 'campfire' } }, movement: { stepAnime: true } },
      { uid: 2, x: 17, y: 2, direction: 2, behaviours: [fire], appearance: { appearance: { characterName: 'campfire' } } }
    ])
$ground[12] = ['####################', '################.#.#', '################...#', '################.###', '####################', *Array.new(10) { "##{'.' * 18}#" }, '####################']
log = with(STUDIO)
World.trace = true
check('the evening Studio makes is compiled without a word', !log.match?(/unknown|rror/))

own = -> { $game_map.events.each_value.select(&:world_pokemon) }
# @return [Hash] what was said and who was there while it was said
evening = lambda do |party, answers, chosen, x: 9, y: 7, berries: 1, hour: '20:00'|
  enter(2, 12)
  $actors = PFM.game_state.actors = party
  $bag.add_item(:oran_berry, berries) if berries.positive?
  at_time(hour)
  $choose = chosen.dup
  $heard = []
  $most = 0
  $around = nil
  $in_the_dark = []
  watch = Interpreter.instance_method(:message)
  Interpreter.define_method(:message) do |text, *more|
    $most = [$most, own.().size].max
    $around ||= own.().map { |e| [e.world_pokemon.name, e.x, e.y, e.direction] } if text.include?('crackles')
    $in_the_dark << own.().size if text.include?('awake')
    watch.bind(self).call(text, *more)
  end
  words = use(x, y, *answers)
  Interpreter.define_method(:message, watch)
  { words: words, left: World::State.get(31), time: time, hp: party.map(&:hp), berries: $bag.item_quantity(:oran_berry), still: own.().size }
ensure
  Interpreter.define_method(:message, watch) if watch
end
party = -> { [Camper.new('Growlithe', 9), Camper.new('Machop', 0), Camper.new('Ralts', 30), Camper.new('Zubat', 12), Camper.new('Mudkip', 30), Camper.new('Abra', 3)] }

six = party.()
night = evening.(six, [0, 0, 1, 0], [six[3]]) # until morning, tend to one (Zubat), sit, sleep
check('both things, then sleep: the words in their order', night[:words] == ['Stay here until when? (It costs 1 Oran_berry.)', 'The fire crackles.', 'The fire crackles.', 'Nobody says anything for a while.', 'The fire crackles. [Sleep]', 'Good night.', 'Zubat is awake.'])
puts "  #{night.inspect}" if $fails.positive?
check('... nothing is left to do, a berry is gone, it is morning, and the one who was tended to is well', night[:left].zero? && night[:berries].zero? && night[:time] == '07:00' && night[:hp][3] == 30 && night[:hp][0] == 24 && night[:hp][1].zero? && $world.day == 1)
check('... all six sat round the fire and looked at it, the fallen one too', $most == 6 && $around.size == 6 && $around.all? { |_, x, y, _| (x - 9).abs + (y - 7).abs <= 3 && [x, y] != [9, 7] } && $around.map(&:first).sort == six.map(&:name).sort)
check('... and nobody of them is there in the morning', $in_the_dark == [0] && night[:still].zero? && clean?)
night = evening.(party.(), [0, 2], [])
check('only sleep', night[:words] == ['Stay here until when? (It costs 1 Oran_berry.)', 'The fire crackles.', 'Good night.', '{chosen} is awake.'].tap { |list| list[3] = night[:words][3] } && night[:left] == 2 && night[:time] == '07:00' && night[:still].zero?)
six = party.()
night = evening.(six, [0, 0, 1, 2], [nil])
check('"Tend to one of them", and then nobody: it costs nothing', night[:left] == 1 && night[:words].count('The fire crackles.') == 3 && night[:time] == '07:00')
one = [Camper.new('Ralts', 1)]
night = evening.(one, [0, 0, 2], one)
check('one Pokémon', $most == 1 && night[:words].last == 'Ralts is awake.' && night[:hp] == [30] && night[:still].zero?)
fallen = [Camper.new('Growlithe', 5), Camper.new('Machop', 0), Camper.new('Ralts', 0), Camper.new('Egg', 1, true)]
night = evening.(fallen, [0, 0, 2], [fallen[1]])
check('all fallen but one, and an egg: three are there, a fallen one comes to the player and is well again', $most == 3 && night[:hp][1] == 30 && night[:words].last == 'Machop is awake.')
night = evening.(party.(), [0, 2], [], x: 17, y: 2)
check("no room for six: as many as fit, and the log says who stays out (#{$most})", $most.between?(1, 5) && $log.include?('finds no free tile') && night[:time] == '07:00' && night[:still].zero?)
night = evening.(party.(), [0, 2], [], berries: 0)
check('without food there is no evening', night[:words].last == "You don't have what it takes." && $most.zero? && night[:time] == '20:00')
night = evening.(party.(), [1], [])
check('"Not now": no evening', $most.zero? && night[:words].size == 1 && night[:berries] == 1)
enter(2, 12)
$game_switches[S::TJN_NoTime] = true
$actors = party.()
check('while time stands still nobody makes camp', use(9, 7) == ["You can't rest now."] && own.().empty?)

# the same evening skipped (done at once) leaves what watching it leaves
after = lambda do |skipped|
  enter(2, 12)
  $actors = party.()
  $choose = [$actors[3]]
  $answers.replace([0, 1, 0])
  $game_player.moveto(9, 8)
  World::Scenes.at_once = true if skipped && World::Scenes.respond_to?(:at_once=)
  play('evening_at_the_fire', $game_map.events.each_value.find { |e| e.is_a?(World::PlacedEvent) && e.placement.uid == 1 }.id)
  [World::State.get(31), $actors.map(&:hp), own.().size.positive? && (capture { frames(40) }; own.().size), spot($game_player)]
ensure
  World::Scenes.at_once = false if World::Scenes.respond_to?(:at_once=)
end
check('watched and skipped leave the same', after.(false) == after.(true))
fire_event = $game_map.events.each_value.find { |e| e.is_a?(World::PlacedEvent) && e.placement.uid == 1 }
looks = []
capture { 60.times { frame; looks << fire_event.pattern } }
check('the fire moves on the spot, before and after', looks.uniq.size > 1)
World.trace = false
Dir.chdir('..')
