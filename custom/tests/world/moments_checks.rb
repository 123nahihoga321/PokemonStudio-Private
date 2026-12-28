# Loaded at the end of world_stage_test.rb: 300 random scenes, one step after the other, are played by the game's code; after each step everyone and the camera are
# where Studio's stage shows them (custom/tests/render/scene_moments.tsx wrote scenes and moments), on the same ground and with the same people (Habitat H5.3).
moments = ARGV[3] && File.join(ARGV[3], 'moments.json')
unless moments && File.exist?(moments)
  puts 'SKIP the same moments as the stage (run custom/tests/render/run.sh first)'
  return
end
studio = JSON.parse(File.read(moments))
studio['scenes'].each_with_index do |one, i|
  put("conversations/#{one['name']}", klass: 'Conversation', id: 1000 + i, dbSymbol: one['name'], csvFileId: 600_000, character: '', blocks: one['blocks'], cast: studio['cast'])
end
compile
$ground[12] = studio['ground']
key_of = lambda do |event|
  extra = World::Stage.extras.key(event)
  next "+#{extra.split('+').last}" if extra
  next (event.world_event.character || "map012##{event.placement.uid}").to_s if event.is_a?(World::PlacedEvent)
end
wrong = []
studio['scenes'].each_with_index do |one, i|
  enter(12, 12)
  $game_switches[Yuki::Sw::MSG_Noturn] = true # the message's own turning is not part of it
  seen = []
  open = Hash.new(0)
  play(one['name'].to_sym, who(:doran).id, 60_000) do
    open[$said.size] += 1
    next if $said.empty? || open[$said.size] > 20 # while the message is open: behind it the next step begins at once

    people = $game_map.events.each_value.reject { |e| (e.respond_to?(:away) && e.away) || e.transparent }.map { |e| [key_of.(e), e.x, e.y, e.direction] }
    people << ['player', $game_player.x, $game_player.y, $game_player.direction] unless $game_player.transparent
    camera = centre.map { |v| v.fdiv(128) }
    seen[$said.size - 1] = { 'camera' => camera, 'people' => people.sort_by(&:first) }
  end
  one['seen'].each_with_index do |wanted, step|
    got = seen[step]
    next if got && got['people'] == wanted['people'] && got['camera'] == wanted['camera']

    wrong << [i, step, wanted, got, $log]
    break
  end
rescue StandardError => e
  wrong << [i, -1, e.message, e.backtrace.first(3)]
end
check("300 random scenes: after every step everyone and the camera are where Studio's stage shows them", wrong.empty?)
unless wrong.empty?
  puts "  different: #{wrong.size}"
  wrong.first((ENV['SHOW'] || 3).to_i).each do |i, step, wanted, got, log|
    next puts("  #{i}: #{wanted} #{got}") unless got.is_a?(Hash) && wanted.is_a?(Hash)

    puts "  scene #{i}, step #{step}: Studio #{(wanted['people'] - got['people']).inspect} #{wanted['camera'].inspect}, game #{(got['people'] - wanted['people']).inspect} #{got['camera'].inspect}"
    puts log.lines.grep(/\[Scene\]/).map { |l| "     #{l}" } if log
    said = -1
    studio['scenes'][i]['blocks'].each { |b| b['kind'] == 'line' ? said += 1 : (puts "     #{b.reject { |_, v| v.nil? }.inspect}" if said < step) }
  end
end
