# Loaded at the end of world_stage_test.rb: plays the arrest as it was written in Studio with keyboard and mouse (custom/tests/scenes/stage.mjs)
studio = ARGV[3] && "#{ARGV[3]}-stage"
unless studio && Dir.exist?(studio)
  puts 'SKIP Studio -> game: the arrest (run custom/tests/scenes/stage.mjs first)'
  return
end
FileUtils.rm_rf('studio')
FileUtils.mkdir_p('studio')
Dir.chdir('studio')
FileUtils.cp_r("#{studio}/Data", '.')
log = compile
JSON.parse(File.read("#{studio}/texts.json")).each { |file, rows| $file_texts[file.to_i] = rows.each_with_index.to_h { |text, i| [i, text] } }
$ground[12] = ['#' * 40, '#' * 40] + Array.new(28) { |i| i == 10 ? "....#{'#' * 11}#{'.' * 25}" : '.' * 40 }
enter(18, 20)
seen = []
took = play(:the_arrest) { seen << { camera: centre.map { |v| v.fdiv(128) }, vex: spot(who(:vex)), doran: spot(who(:doran)), guard: spot(extras[0]), look: who(:doran)&.direction, said: $said.size } }
vex = [24, 16]
check('Studio -> game: the arrest compiles and is played to its end', !log.match?(/the_arrest|unknown/) && took.positive? && $said.map { |text| text.sub(/\A:\[.*?\]:/, '') } == ['Doran.', 'Where is he?'] && clean? && at_player? && !$log.include?('[Scene]'))
check('... the camera at the gate, Vex appears there', seen[70][:camera] == vex.map(&:to_f) && seen[70][:vex] == vex)
check('... Doran runs round the wall to where Studio said, and looks at Vex', (there = seen.find { |now| now[:doran] == [8, 14] && now[:guard] }) && there[:look] == 6)
check('... the guard walks behind him; he stops beside Vex', seen.any? { |now| now[:guard] && now[:doran] != [8, 14] && (now[:doran][0] - now[:guard][0]).abs + (now[:doran][1] - now[:guard][1]).abs == 1 } && seen.any? { |now| (now[:doran][0] - vex[0]).abs + (now[:doran][1] - vex[1]).abs == 1 })
check('... Vex leaves; Doran goes too, back to his place when nobody looks', who(:vex).nil? && who(:doran).nil?)
capture { $game_map.display_x = 128 * 200; frames(40) }
check('... as Studio had said: there he is again', spot(who(:doran)) == [8, 10] && who(:vex).nil? && extras.empty?)
Dir.chdir('..')
