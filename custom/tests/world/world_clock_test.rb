# The clock and resting (Habitat H3.2a) with PSDK's own clock (Yuki::TJN), berries, characters, player and map (stage_driver.rb), and PSDK's main
# menu for the hour in it. The clock that is set is compared with one that ran minute by minute. Last: what Studio saved (custom/tests/map/clock.mjs).
# Usage: ruby world_clock_test.rb <PSDK scripts folder> <empty work folder> [bench] [Studio export folder]
require 'benchmark'
require 'fileutils'
HARNESS_DIR = ARGV[0]
require_relative 'stage_driver'
srand(11)
class FakeSystem
  def me_play(audio) = (@played << [:me, audio.name])
end
# ---- PSDK's clock and berries ---------------------------------------------------------------------------------------------------------------
engine = PsdkLoader.read(HARNESS_DIR, '4_Systems_003_Map_Engine.rb')
module_source = lambda do |name|
  from = engine.index("  module #{name}\n")
  "module Yuki\n#{engine[from..(from...engine.size).find { |i| engine[i] == "  end\n" }].join}end\n"
end
module Scheduler; def self.add_message(*) = nil; end
module Graphics
  module FPSBalancer; def self.global = @global ||= Object.new.tap { |o| def o.disable_skip_for_next_rendering = nil; def o.skipping? = false }; end
end
class Tone; def set(*values) = values.each_with_index { |value, i| self[i] = value }; end
Yuki::TJN.singleton_class.send(:remove_method, :current_tone)
eval(module_source.('TJN'), TOPLEVEL_BINDING)
eval(module_source.('Berries'), TOPLEVEL_BINDING)
# all files once more, in their order: PSDK's clock is only there now (and hooks are set once, however often a file is read)
Dir[File.join(HARNESS_DIR, '4_Systems_8{08,13,14,15,16,17,18,19,20,21,22,23,24}_World*.rb')].sort.each { |file| Kernel.load(file) }
$hours = 0
Scheduler.add_proc(:on_hour_update, nil, 'test', 0) { $hours += 1; $midnights = $midnights.to_i + 1 if $game_variables[Yuki::Var::TJN_Hour].zero? }
class FakeScreen
  attr_reader :tone_target
  def start_tone_change(tone, _frames) = @tone = @tone_target = tone.clone
end
$env = Object.new.tap { |env| def env.sunny? = false; def env.method_missing(*) = false; def env.respond_to_missing?(*) = true }
module PFM; module Text; NUM7R = 'N' unless const_defined?(:NUM7R); def self.parse(_, _, pairs) = "#{pairs.values.first}$"; end; end
Thing = Struct.new(:db_symbol, :name, :plural_name) { def socket = 1; def id = 1 }
class Object
  private

  def data_item(id) = Thing.new(id, id.to_s.capitalize, "#{id.to_s.capitalize}s")
end
Creature = Struct.new(:hp, :max_hp) { def egg? = true; def life = nil } # an egg: it has no record (P1.1)
$user_data = { tjn_events: {} }
interpreter = PsdkLoader.read(HARNESS_DIR, '2_PSDK_Event_Interpreter.rb')
from = interpreter.index("  def current_time\n")
eval("class Interpreter\n#{interpreter[from..(from...interpreter.size).find { |i| interpreter[i] == "  end\n" }].join}end\n", TOPLEVEL_BINDING)

# ---- Studio data -----------------------------------------------------------------------------------------------------------------------------
def clock(hash) = put('worldStateIds', { nextUid: 99, nextSwitch: 300, nextVariable: 200, clock: hash }.compact)
put('worldStates/v', klass: 'StateGroup', id: 1, dbSymbol: 'v', path: '', description: '', entries: [
      *(1..6).map { |i| flags(i) },
      { uid: 10, key: 'debt', type: 'number', scope: 'global', default: 100, variableId: 101, meter: { bands: [{ key: 'b1', from: 0 }, { key: 'b2', from: 130, then: [set(6)] }], daily: { by: 10, unit: 'number', way: 'up' } } },
      { uid: 11, key: 'loop', type: 'number', scope: 'global', default: 0, variableId: 102, meter: { bands: [{ key: 'b1', from: 0 }, { key: 'b2', from: 5, then: [{ kind: 'time', to: 'night' }] }], daily: { by: 5, unit: 'number', way: 'up', when: is(5) } } },
      { uid: 12, key: 'late', type: 'situation', scope: 'global', default: false, when: { kind: 'period', periods: %w[night] }, then: [set(4)], repeat: 'once' }
    ])
person = ->(id, name, places, **more) { put("characters/#{name}", { klass: 'Character', id: id, dbSymbol: name, csvFileId: 700_000 + id, sprite: "npc_#{name}", lines: [{ key: 1, kind: 'talk', text: 1 }], places: places }.merge(more)) }
bed = { kind: 'rest', until: %w[morning], sameDay: false, price: nil, heals: 'full', before: '', after: '', ask: nil, refused: nil, poor: nil, sound: '', returnHere: false }
person.(1, 'keeper', [{ key: 'p1', map: 12, x: 4, y: 3, direction: 2 }], behaviours: [bed.merge(price: { amount: 50 }, ask: 2, poor: 3, refused: 4, when: is(1, false), sound: 'sleep.ogg', returnHere: true)])
person.(2, 'tomas', [{ key: 'inn', map: 12, x: 9, y: 9, direction: 2, when: { kind: 'time', range: '19:00-07:00' } }, { key: 'pier', map: 12, x: 6, y: 6, direction: 2 }])
$file_texts[700_001] = { 0 => 'Keeper', 1 => 'Welcome.', 2 => "You look tired.\n\nA bed is {price}. Stay?", 3 => 'No money, no bed.', 4 => 'We are full.' }
$file_texts[700_002] = { 0 => 'Tomas', 1 => 'Hm.' }
thing = ->(uid, x, y, **job) { { uid: uid, x: x, y: y, direction: 2, behaviours: [bed.merge(job)] } }
put('eventPlacements/map012', klass: 'EventPlacements', id: 12, dbSymbol: 'map012', mapId: 12, csvFileId: 740_012, nextUid: 90, placements: [
      thing.(1, 12, 3), thing.(2, 14, 3, until: %w[night day evening morning nonsense], sameDay: true, heals: 'half'), thing.(3, 16, 3, before: 'knock', after: 'empty_bed', until: %w[morning night]),
      thing.(4, 12, 8, price: { item: 'berry', count: 2 }, until: %w[morning evening], after: 'dark_start'), thing.(5, 14, 8, until: []), thing.(6, 16, 8, after: 'still_scene')
    ])
$ground[12] = ['####################', *Array.new(14) { "##{'.' * 18}#" }, '####################']
scenes = 0
scene = ->(name, blocks) { put("conversations/#{name}", { klass: 'Conversation', id: scenes += 1, dbSymbol: name, csvFileId: 600_000, character: '', blocks: blocks }) }
to = ->(time) { block('effects', effects: [{ kind: 'time', to: time }]) }
scene.('knock', [say(1)])
scene.('empty_bed', [say(2)])
scene.('dark_start', [block('screen', do: 'dark', seconds: 0), say(3), block('screen', do: 'normal', seconds: 0.5), say(4)])
scene.('still_scene', [block('effects', effects: [{ kind: 'clock', do: 'stop' }])])
scene.('evening', [say(1), to.('evening'), say(2)])
scene.('long', [block('wait', seconds: 30)])
scene.('goes_on', [block('effects', effects: [{ kind: 'clock', do: 'go' }])])
scene.('dark_night', [block('screen', do: 'dark', seconds: 0.5), to.('22:30'), block('wait', seconds: 1), say(1)])
$file_texts[600_000] = { 1 => 'Knock, knock.', 2 => "Doran's bed is empty.", 3 => 'It is dark.', 4 => 'Light.' }
STUDIO = { dayMinutes: 120, computerClock: false, start: '08:00', weekday: 1, morning: 7, day: 11, evening: 19, night: 22, coloured: true, stillInScenes: true, inMenu: true }.freeze
def with(hash)
  clock(hash)
  log = compile
  World::Clock.reset!
  log
end
V = Yuki::Var
S = Yuki::Sw
def var(id) = $game_variables[id]
def time = format('%02d:%02d', var(V::TJN_Hour), var(V::TJN_Min))
def date = [var(V::TJN_Week), var(V::TJN_WDay), var(V::TJN_Month), var(V::TJN_MDay)]
def minute = Yuki::TJN.send(:update_time)
def at_time(text) = ($game_variables[V::TJN_Hour], $game_variables[V::TJN_Min] = text.split(':').map(&:to_i))
alias small_new_game new_game
def new_game
  Yuki::TJN.instance_variable_set(:@timer, 0)
  small_new_game
  $actors = [Creature.new(3, 21), nil, Creature.new(0, 30), Creature.new(30, 31)]
  gs = PFM.game_state
  gs.singleton_class.attr_accessor :tint_time_set, :money, :berries, :actors
  gs.money = 100
  gs.berries = {}
  gs.actors = $actors
  gs.define_singleton_method(:add_money) { |n| self.money = [money + n, 0].max }
  gs.define_singleton_method(:heal_party) { $actors.compact.each { |one| one.hp = one.max_hp } }
  $bag = PFM::Bag.new(gs) rescue $bag = PFM::Bag.allocate.tap { |b| b.send(:initialize) }
  gs.define_singleton_method(:bag) { $bag }
  gs.define_singleton_method(:options) { $options }
  gs.define_singleton_method(:quests) { $quests }
  $game_switches[S::Env_CanFly] = true
end
# before the methods above are there the first hour is asked for: PSDK has them from the start
PFM::GameState.class_eval { attr_accessor :tint_time_set, :money, :berries } unless PFM::GameState.method_defined?(:tint_time_set)
def frame_with_clock
  frame
  Yuki::TJN.update
end
def ends(limit = 4000) = limit.times { $game_system.map_interpreter.running? ? frame_with_clock : break }
def use(x, y, *answers)
  $game_player.moveto(x, y + 1)
  $game_player.direction = 8
  $answers.replace(answers)
  $said.clear
  $asked.clear
  $log = capture do
    Input.pressed = :A
    frame_with_clock
    Input.pressed = nil
    2.times { frame_with_clock }
    ends
  end
  $said.map { |text| text.sub(/ \[[^\]]*\|[^\]]*\]\z/, '')[/\A(?:\\G)?(?::\[.*?\]:)?(.*)\z/m, 1] }
end
$asked = []
class Interpreter
  alias small_message message
  def message(text, cancel = 0, *choices)
    $asked << [choices, cancel] unless choices.empty?
    small_message(text, cancel, *choices)
  end
end

# ---- the clock window ------------------------------------------------------------------------------------------------------------------------
with(nil)
enter(2, 2)
check('without a clock of Studio nothing changes: PSDK\'s 600 frames, midnight, its switch stays off', World::Clock.settings.nil? && Yuki::TJN.send(:one_minute) == 600 && time == '00:00' && !$game_switches[S::TJN_Enabled] && !World::Clock.waits? &&
      Yuki::TJN.send(:current_time_set) == [22, 19, 11, 7])
with(STUDIO)
enter(2, 2)
check('a new game begins at the hour and on the day of the clock window, and it is morning before anything else', time == '08:00' && var(V::TJN_WDay) == 1 && $game_switches[S::TJN_Enabled] && World::Memory.period == 'morning' && $world.clock_started)
capture { 299.times { frame_with_clock } }
almost = time
frame_with_clock
check('a day of two hours: a minute is 300 frames', almost == '08:00' && time == '08:01')
frames_of = [24, 60, 240, 1440].map { |minutes| with(STUDIO.merge(dayMinutes: minutes)); Yuki::TJN.send(:one_minute) }
check('... other lengths', frames_of == [59, 149, 599, 3599])
with(STUDIO.merge(start: '23:15', weekday: 0, night: 24, coloured: false))
enter(2, 2)
check('Sunday is PSDK\'s seventh day; a night that begins at midnight', time == '23:15' && var(V::TJN_WDay) == 7 && World::Memory.period == 'evening')
Yuki::TJN.instance_variable_set(:@timer, 0)
before = $hours
45.times { minute }
check('... it is night then', time == '00:00' && World::Memory.period == 'night' && $hours == before + 1)
check('no colours: the screen stays neutral, the parts of the day work', $game_screen.tone.to_a == [0, 0, 0, 0] && $game_switches[S::TJN_NightTime])
log = with(STUDIO.merge(morning: 12, day: 11))
check('hours that do not follow each other are told and not used', log.include?('have to follow each other') && World::Clock.settings.values_at('morning', 'day') == [7, 11])
with({ dayMinutes: 240 })
check('what the file does not say has its usual value', World::Clock.settings['night'] == 22 && World::Clock.settings['stillInScenes'] && World::Clock.settings['dayMinutes'] == 240)
with(STUDIO)
enter(2, 2)
at_time('17:42')
$world.clock_started = nil # a save from before
$game_switches[S::TJN_Enabled] = false
$world.migrate!
World.on_game_ready($world)
check('a game saved before keeps its hour; the parts of the day work from now on', time == '17:42' && World::Memory.period == 'day' && $game_switches[S::TJN_Enabled])
with(STUDIO.merge(computerClock: true))
enter(2, 2)
check('the computer\'s clock: PSDK\'s own way, nothing waits, nothing can be set', $game_switches[S::TJN_RealTime] && Yuki::TJN.send(:one_minute) == 600 && !World::Clock.set('18:00') && !World::Clock.waits?)
with(STUDIO)
enter(2, 2)
$game_variables[V::TJN_Hour] = 17
PFM.game_state.tint_time_set = :winter
check('a season chosen by a script has its own hours', World::Clock.period_at(17) == 'night' && Yuki::TJN.send(:current_time_set) == [17, 16, 12, 10])
PFM.game_state.tint_time_set = nil

# ---- an opening event that turns on the computer's clock ---------------------------------------------------------------------------------------
# A command of RPG Maker, "Control Switches: [7, 10] = ON", in the first frame of the map, as an opening event of PSDK's may have it
switch_event = lambda do
  $game_system.map_interpreter.setup([World::Events.command(121, [7, 7, 0]), World::Events.command(121, [10, 10, 0]), World::Events.command(0, [])], 0)
  capture { 5.times { frame_with_clock } }
end
PC_HOUR = 3
Time.singleton_class.alias_method(:small_new, :new)
Time.define_singleton_method(:new) { |*args| args.empty? ? small_new(2026, 12, 30, PC_HOUR, 33) : small_new(*args) }
with(STUDIO)
enter(2, 2)
first_date = date
World.trace = true
told = switch_event.()
World.trace = false
check('an event turns on the computer\'s clock: the clock window decides, the new game stays at its hour', time == '08:00' && !$game_switches[S::TJN_RealTime] && World::Memory.period == 'morning' && told.include?('switch 7'))
capture { Yuki::TJN.force_update_tone; Yuki::TJN.update; 310.times { frame_with_clock } }
check('... and goes on from there, also after another map was loaded', time == '08:01' && date == first_date)
check('... the time can be set in between', begin; $game_switches[S::TJN_RealTime] = true; capture { World::Clock.set('18:00') }; time == '18:00'; end)
with(STUDIO.merge(computerClock: true))
enter(2, 2)
$game_switches[S::TJN_RealTime] = false
capture { frame_with_clock; Yuki::TJN.force_update_tone; frame_with_clock }
check('with the computer\'s clock chosen in the window it is the computer\'s hour', $game_switches[S::TJN_RealTime] && time == '03:33')
with(nil)
enter(2, 2)
switch_event.()
capture { Yuki::TJN.force_update_tone; frame_with_clock }
check('without a clock of Studio such an event works as ever', $game_switches[S::TJN_RealTime] && time == '03:33')
Time.singleton_class.alias_method(:new, :small_new)
with(STUDIO)

# ---- scenes -----------------------------------------------------------------------------------------------------------------------------------
enter(2, 2)
Yuki::TJN.instance_variable_set(:@timer, 0)
290.times { frame_with_clock }
kept = Yuki::TJN.instance_variable_get(:@timer)
$game_system.map_interpreter.setup([World::Events.command(9301, [:long]), World::Events.command(0, [])], 0)
capture { ends }
check('time stands still during a scene', time == '08:00' && (Yuki::TJN.instance_variable_get(:@timer) - kept).abs <= 1)
20.times { frame_with_clock }
check('... and the minute goes on where it was', time == '08:01')
with(STUDIO.merge(stillInScenes: false))
enter(2, 2)
$game_system.map_interpreter.setup([World::Events.command(9301, [:long]), World::Events.command(0, [])], 0)
capture { ends }
check('... unless the author wants it to go on', time == '08:06')

# ---- "It is ... now" -------------------------------------------------------------------------------------------------------------------------
with(STUDIO)
enter(2, 2)
at_time('20:30')
table = %w[21:00 20:30 20:00 evening night morning next_morning next_evening nonsense 25:99].map { |target| World::Clock.minutes_to(target) }
check('how long until then', table == [30, 0, 1410, 0, 90, 630, 630, 1350, nil, nil])
at_time('07:00')
check('the next morning is never now', World::Clock.minutes_to('next_morning') == 1440 && World::Clock.minutes_to('morning').zero?)
at_time('02:00')
check('at two in the night the next morning is today', World::Clock.minutes_to('next_morning') == 300)
capture { World::Clock.advance; World::Clock.set('night') }
check('"it is night now" at night changes nothing', time == '02:00' && $world.day.zero?)
wrong = 0
60.times do
  start = format('%02d:%02d', rand(24), rand(60))
  target = ["#{rand(24)}:#{format('%02d', rand(60))}", %w[morning day evening night next_morning next_night].sample].sample
  setup = lambda do
    enter(2, 2)
    at_time(start)
    $game_variables[V::TJN_Week] = 3
    $game_variables[V::TJN_WDay] = 7
    $game_variables[V::TJN_Month] = 13
    $game_variables[V::TJN_MDay] = 28
    PFM.game_state.berries = { 12 => { 5 => [1, 1, 100, 100, 50] }, 13 => { 2 => [1, 1, 40, 400, 0], 3 => [0, 0, 0, 1, 0] } }
    capture { Yuki::Berries.instance_variable_set(:@data, {}); World::Clock.advance }
    World::Clock.show_period(World::Clock.period_at(start.to_i))
    $midnights = 0
  end
  look = -> { [time, date, $world.day, World::State.get('v.debt'), World::Memory.period, PFM.game_state.berries, $world.happened['time.day'], $midnights.positive?] }
  setup.call
  minutes = World::Clock.minutes_to(target)
  capture { World::Clock.set(target) }
  jumped = look.call
  jumped_midnights = $midnights
  setup.call
  capture { minutes.times { minute; Yuki::Berries.update } }
  ran = look.call
  # the hourly update at midnight itself comes once, or not at all when nothing of that hour is seen: PSDK's daily changes run in it
  same = jumped == ran && jumped_midnights == $midnights
  wrong += 1 unless same
  puts "  #{start} -> #{target}: #{jumped.inspect} #{jumped_midnights}, minute by minute #{ran.inspect} #{$midnights}" unless same
end
check('60 times at random: the same date, days, meters, berries, part of the day and daily changes as a clock that ran there', wrong.zero?)
enter(2, 2)
at_time('23:00')
$world.day_mark = nil
capture { World::Clock.set('next_morning') }
check('also in the first minute of a game the night counts as a day', $world.day == 1 && World::State.get('v.debt') == 110)
enter(2, 2)
$game_switches[S::TJN_NoTime] = true
100.times { minute }
stopped = time
capture { World::Clock.set('next_morning') }
check('while time stands still the story can set it all the same; then it stands again', stopped == '08:00' && time == '07:00' && $world.day == 1 && $game_switches[S::TJN_NoTime])
enter(2, 2)
capture { World::State.set(5, true); World::Clock.advance; World::Clock.set('next_morning') }
check('a meter that sets the time when a day ends: after the first change, once', time == '22:00' && $world.day == 1)
enter(2, 2)
capture { frames(2); World::Clock.set('next_morning'); frames(3) }
check('what happens only at night does not happen to someone who sleeps through it', World::State.get(4) == false)
capture { World::Clock.set('night'); World::Situations.update }
check('... and does when it is night', World::State.get(4) == true)
enter(2, 2)
play('evening') { Yuki::TJN.update }
check('as a step of a scene', time == '19:00' && $said.size == 2 && World::Memory.period == 'evening')
enter(6, 9)
tomas = -> { spot(who('tomas')) }
morning_place = tomas.()
play('dark_night') { Yuki::TJN.update }
check('in the dark everybody is where they are at that hour', morning_place == [6, 6] && tomas.() == [9, 9] && time == '22:30')
check('... and the screen stayed dark until the scene ended', $game_screen.tone.to_a.first(3) == [-85, -85, -20])
enter(6, 9)
capture { World::Clock.set('evening'); 700.times { frame_with_clock } }
check('in the light he walks there in front of the player', tomas.() == [9, 9])
enter(6, 9)
capture { Interpreter.new.world_stage_prepare(Object.new.send(:data_conversation, :evening), [{ 'id' => 'b1', 'kind' => 'effects', 'effects' => [{ 'kind' => 'time', 'to' => '22:30' }] }], 0, nil, nil) }
check('"Play from here" behind such a step: it is that late, and everybody is there already', time == '22:30' && tomas.() == [9, 9] && World::Memory.period == 'night')
enter(2, 2)
play('still_scene')
500.times { frame_with_clock }
held = [time, World::Clock.still?]
play('goes_on')
310.times { frame_with_clock }
check('"Time stands still" and "goes on" as changes', held == ['08:00', true] && time == '08:01')
check('an unknown time in a Then is refused when it is read', (World::Effects.compile([{ 'kind' => 'time', 'to' => 'teatime' }]) rescue 'refused') == 'refused')

# ---- rest or wait here ------------------------------------------------------------------------------------------------------------------------
enter(2, 2)
at_time('20:00')
words = use(12, 3, 0)
check('a bed: until tomorrow morning, healed, light again', words == ['Stay here until when?'] && $asked == [[['Until tomorrow morning (07:00)', 'Not now'], 2]] && time == '07:00' && $world.day == 1 && $actors.compact.all? { |one| one.hp == one.max_hp } &&
      $game_screen.tone.red > -250 && World::Scenes.tone.nil? && !$game_system.map_interpreter.running?)
words = use(12, 3, 1)
check('"Not now" changes nothing', time == '07:00' && $world.day == 1)
at_time('01:00')
use(12, 3, 1)
check('in the night the morning is not "tomorrow"', $asked[0][0][0] == 'Until morning (07:00)')
enter(2, 2)
at_time('12:00')
use(14, 3, 0)
check('a café: only later the same day, the nearest first, half of the HP and nobody comes round', $asked == [[['Until evening (19:00)', 'Until night (22:00)', 'Not now'], 3]] && time == '19:00' && $world.day.zero? && $actors.compact.map(&:hp) == [14, 0, 31])
at_time('22:10')
words = use(14, 3)
check('... and nothing is left late in the evening', words == ["It's too late for that today."] && $asked.empty?)
enter(2, 2)
at_time('20:00')
words = use(16, 3, 1)
check('a scene before and one afterwards', words == ['Stay here until when?', 'Knock, knock.', "Doran's bed is empty."] && time == '07:00')
enter(2, 2)
$bag.add_item(:berry, 3)
words = use(12, 8, 0)
check('an item as the price is asked for, taken and remembered', words[0] == 'Stay here until when? (It costs 2 Berrys.)' && $bag.item_quantity(:berry) == 1 && time == '19:00')
check('a scene that begins in the dark: the light does not come back before it', words.last(2) == ['It is dark.', 'Light.'] && World::Scenes.tone.nil?)
words = use(12, 8, 0)
check('... and it is refused without it', words.last == "You don't have what it takes." && time == '19:00' && $bag.item_quantity(:berry) == 1)
check('a place without any time: words, no question', use(14, 8) == ["It's too late for that today."])
use(16, 8, 0)
words = use(12, 3)
check('while time stands still nobody rests', World::Clock.still? && words == ["You can't rest now."])
enter(2, 2)
at_time('21:00')
words = use(4, 3, 0)
check('an innkeeper: her words, the price in them, paid, a jingle, the player wakes up here after losing', words == ['Welcome.', 'You look tired.', 'A bed is 50$. Stay?'] && $said.last.include?('Keeper') && $said.last.start_with?('\\G') && PFM.game_state.money == 50 && time == '07:00' &&
      $game_system.played.include?([:me, 'sleep.ogg']) && $game_variables[V::E_Return_ID] == 12)
use(4, 3, 0)
words = use(4, 3, 0)
check('... without money her own words, and nothing happens', PFM.game_state.money.zero? && words.last == 'No money, no bed.' && $world.day == 2)
World::State.set(1, true)
capture { frames(2) }
words = use(4, 3)
check('... and when it is not possible', words == ['Welcome.', 'We are full.'])
enter(6, 9)
at_time('18:00')
capture { frames(30) }
use(12, 3, 0)
check('people are where they are in the morning', tomas.() == [6, 6] && World::Memory.period == 'morning')
PFM::Options.class_eval { attr_accessor :language }
$options.language = 'fr'
use(12, 3, 1)
check('the engine\'s own words in French', $asked[0][0] == ["Jusqu'à demain matin (07:00)", 'Pas maintenant'])
check('every language has every word', World::Rest::LABELS.values.map(&:keys).uniq.size == 1 && World::Clock::WORDS.values.map(&:keys).uniq.size == 1) if World::Clock.const_defined?(:WORDS)

# ---- the hour in the menu ------------------------------------------------------------------------------------------------------------------------
module UI
  class SpriteStack; def initialize(*) = nil; end
  class SpriteSheetStub; end
  class Window
    attr_accessor :opacity, :visible
    attr_reader :words, :metrics
    def self.from_metrics(*metrics, **) = new.tap { |w| w.instance_variable_set(:@metrics, metrics) }
    def add_text(*args) = (@words ||= []) << args[4]
  end
end
module GamePlay
  class BaseCleanUpdate
    def initialize = nil
    def visible=(value); @shown = value; end
    def add_disposable(*all) = (@object_to_dispose ||= []).concat(all)
  end
  class << self; attr_accessor :menu_mixin, :menu_class; end
end
module Yuki::Animation; end unless Yuki.const_defined?(:Animation)
module PFM::Text; TRNAME = ['[NAME]'].freeze; end unless PFM::Text.const_defined?(:TRNAME)
SpriteSheet = Class.new unless Object.const_defined?(:SpriteSheet)
Kernel.load(File.join(HARNESS_DIR, '4_Systems_100_Menu.rb'))
2.times { Kernel.load(File.join(HARNESS_DIR, '4_Systems_824_World_Clock.rb')) }
menu = lambda do
  GamePlay::Menu.allocate.tap do |m|
    def m.create_viewport = nil
    def m.create_background = @background = Struct.new(:opacity).new(0)
    def m.create_buttons = @buttons = []
    def m.init_entering = nil
    def m.update_entering_animation = @background.opacity = 120
    m.instance_variable_set(:@entering, true)
    m.create_graphics
    m.update_graphics
  end
end
enter(2, 2)
box = menu.().instance_variable_get(:@world_clock)
check('the menu shows the day, the hour and the part of the day, and comes in with it', box.words == ['Monday 08:00', 'Morning'] && box.opacity == 120)
shown = menu.()
shown.instance_variable_set(:@in_save, true)
shown.visible = false
check('... it is not in the picture behind "Save"', shown.instance_variable_get(:@world_clock).visible == false && shown.instance_variable_get(:@shown).nil?)
with(STUDIO.merge(inMenu: false))
enter(2, 2)
check('... or not at all', menu.().instance_variable_get(:@world_clock).nil?)
with(nil)
enter(2, 2)
check('... nor in a game without the clock', menu.().instance_variable_get(:@world_clock).nil?)

if ARGV[2] == 'bench'
  with(STUDIO)
  enter(2, 2)
  PFM.game_state.berries = { 12 => (1..60).to_h { |i| [i, [1, 1, 5000, 5000, 50]] } }
  slowest = 5.times.map { at_time('08:00'); Benchmark.realtime { capture { World::Clock.set('07:00') } } }.max * 1000
  puts format('  a jump of 23 hours with 60 berry trees: %.1f ms', slowest)
  check('a jump over a day takes less than 60 ms', slowest < 60)
  count = 200_000
  extra = (Benchmark.realtime { count.times { World::Clock.waits? } }) / count * 1_000_000
  check(format('the clock costs a frame less than 5 us (%.2f)', extra), extra < 5)
end
require_relative 'clock_studio' if ARGV[3] && File.exist?(File.join(__dir__, 'clock_studio.rb'))
require_relative 'day_studio' if ARGV[3] && File.exist?(File.join(__dir__, 'day_studio.rb'))
load File.join(__dir__, 'camp_checks.rb')
puts $fails.zero? ? 'ALL PASS' : "#{$fails} FAILED"
exit($fails.zero? ? 0 : 1)
