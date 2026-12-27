# Loaded at the end of world_scenes_test.rb: plays the scene and the situation Studio saved after they were made with the mouse
# (custom/tests/map/run.mjs, "scenes").
studio = "#{ARGV[3]}-scenes"
FileUtils.rm_rf('studio')
FileUtils.mkdir_p('studio')
Dir.chdir('studio')
FileUtils.cp_r("#{studio}/Data", '.')
log = compile
JSON.parse(File.read("#{studio}/texts.json")).each { |file, rows| $file_texts[file.to_i] = rows.each_with_index.to_h { |text, i| [i, text] } }
plan = JSON.parse(File.read("#{studio}/plan.json"))
Object.define_method(:data_trainer) { |name| Struct.new(:id, :db_symbol).new(name.to_s == plan['trainer'] || name == 9 ? 9 : 0, name.is_a?(Symbol) ? name : plan['trainer'].to_sym) }
World::Places.reset! if World::Places.respond_to?(:reset!)
capture { start_game }
tomas = data_character(:tomas)
line = tomas.lines.find { |l| l.key == plan['line'] }
check('Studio -> game: the line compiles without a problem, with its two wordings and its priority', !log.match?(/line #{line.key}|unknown/) && line.others.size == 1 && line.priority == :first && line.scene == :tomas_trip)
capture { $game_map.setup(12) }
frames(3)
npc = $game_map.events.values.find { |event| event.is_a?(World::PlacedEvent) && World::Lines.speaker_of(event).equal?(tomas) }
$trainer.badges.clear
$results = [0]
$said.clear
$moved = nil
capture { npc.start }
frames
check('Studio -> game: the scene: dark, another map, words, a bubble, a battle won, a badge', words == ['Come, I will show you something.', 'Close your eyes.', 'Here it is.'] && $moved == [plan['to']['map'], plan['to']['x'], plan['to']['y'], 8, :cut] &&
      Yuki::Particles.list.map(&:last) == [:exclamation2] && $fight.slice(:trainer, :can_lose) == { trainer: 9, can_lose: true } && $trainer.badges == { [1, 3] => true } && !World::Scenes.untidy?)
capture { $game_map.setup(12) }
npc = $game_map.events.values.find { |event| event.is_a?(World::PlacedEvent) && World::Lines.speaker_of(event).equal?(tomas) }
healed = 0
PFM.game_state.define_singleton_method(:heal_party) { healed += 1 }
$trainer.badges.clear
$results = [2]
$said.clear
capture { npc.start }
frames
check('Studio -> game: the next time in other words; lost: healed, no badge', words.first == 'Ready? Follow me.' && healed == 1 && $trainer.badges.empty? && !$game_system.map_interpreter.running?)
capture { start_game }
PFM.game_state.money = -1
$world.situations.clear
World::Situations.on_game_ready
frames(3)
$said.clear
PFM.game_state.money = 500
capture { World::Signals.emit(:'world.tick') }
frames
check('Studio -> game: the situation plays its scene when it becomes true', words == ['A letter for you.'])

# Scenes written on the scene page with the keyboard and with the mouse (H4.5a, custom/tests/scenes/run.mjs)
written = "#{ARGV[3]}-stranger"
if Dir.exist?(written)
  JSON.parse(File.read("#{written}/scenes.json")).each { |scene| File.write("Data/Studio/conversations/#{scene['dbSymbol']}.json", JSON.generate(scene)) }
  log = compile
  JSON.parse(File.read("#{written}/texts.json")).each { |file, rows| $file_texts[file.to_i] = rows.each_with_index.to_h { |text, i| [i, text] } }
  Object.define_method(:data_trainer) { |name| Struct.new(:id, :db_symbol).new(name.to_s == 'trainer_1' || name == 9 ? 9 : 0, name.is_a?(Symbol) ? name : :trainer_1) }
  play = lambda do |name, answers, results|
    capture { start_game }
    PFM.game_state.define_singleton_method(:heal_party) { nil }
    capture { $game_map.setup(12) }
    frames(3)
    $said.clear
    $answers.replace(answers)
    $results = results
    Yuki::Particles.list.clear
    $game_system.played.clear
    capture { World::Scenes.wait(name) }
    frames
    words
  end
  said = play.(:stranger, [1], [2])
  check('Studio -> game: the scene written with the keyboard: the second answer, a knock, a bubble, a battle that may be lost', !log.match?(/stranger/) && said == ['You came.', "Someone followed you, didn't they? [Yes|No, I'm sure]", 'Look behind you.', 'End of the road.', 'Not today…', 'Come, quickly.'] &&
        Yuki::Particles.list.map(&:last) == [:exclamation2] && $game_system.played.any? { |sound| sound.inspect.include?('knock') })
  said = play.(:stranger, [0], [0])
  check('Studio -> game: the first answer, won', said == ['You came.', "Someone followed you, didn't they? [Yes|No, I'm sure]", 'Then we go now.', 'End of the road.', 'Come, quickly.'])
  $moved = nil
  said = play.(:mouse, [0], [])
  check('Studio -> game: the scene made with the mouse: words while it is dark, then another map', said[1].start_with?('The footsteps fade away.') && said[0].include?('Look') && $moved && $moved.first == 14 && $moved.last == :cut && !World::Scenes.untidy?)
end
