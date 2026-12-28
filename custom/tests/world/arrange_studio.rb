# Loaded at the end of world_stage_test.rb: plays the arrest as it was arranged on Studio's stage with the mouse (custom/tests/scenes/arrange.mjs)
studio = ARGV[3] && "#{ARGV[3]}-arrange"
unless studio && Dir.exist?(studio)
  puts 'SKIP Studio -> game: the arranged arrest (run custom/tests/scenes/arrange.mjs first)'
  return
end
FileUtils.rm_rf('arrange')
FileUtils.mkdir_p('arrange')
Dir.chdir('arrange')
FileUtils.cp_r("#{studio}/Data", '.')
log = compile
JSON.parse(File.read("#{studio}/texts.json")).each { |file, rows| $file_texts[file.to_i] = rows.each_with_index.to_h { |text, i| [i, text] } }
$ground[12] = ['#' * 40, '#' * 40] + Array.new(28) { |i| i == 10 ? "....#{'#' * 11}#{'.' * 25}" : '.' * 40 }
enter(8, 11, 8)
seen = []
took = play(:the_arrest, who(:doran).id) { seen << { camera: centre.map { |v| v.fdiv(128) }, vex: spot(who(:vex)), doran: spot(who(:doran)), guard: spot(extras[0]), said: $said.size } }
check('Studio -> game: the arranged scene compiles and is played to its end', !log.match?(/the_arrest|unknown/) && took.positive? && $said.first.include?('You are very late.') && $said.last.include?('Nobody saw anything.') && clean? && !$log.include?('[Scene]'))
vex = seen.map { |now| now[:vex] }.compact.chunk_while { |a, b| a == b }.map(&:first)
check('... Vex appears at the gate, runs to where he was dragged, then to Doran', vex.first == [24, 16] && vex.include?([20, 18]) && (vex.last[0] - 8).abs + (vex.last[1] - 10).abs == 1)
check('... the guard walks behind him', seen.any? { |now| now[:guard] && now[:vex] && now[:vex] != [20, 18] && (now[:guard][0] - now[:vex][0]).abs + (now[:guard][1] - now[:vex][1]).abs == 1 })
check('... the camera where its frame was dragged', seen.any? { |now| now[:camera] == [19.0, 13.0] })
doran = seen.map { |now| now[:doran] }.compact.chunk_while { |a, b| a == b }.map(&:first)
check('... Doran takes the bent way: through the tile it was pulled over, to where its end was put', doran.index([18, 11]) && doran.last == [12, 15] && doran.index([18, 11]) < doran.size - 1)
Dir.chdir('..')
