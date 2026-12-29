# Loaded at the end of world_together_test.rb: random scenes with several things at once, as Studio wrote them (custom/tests/render/together.tsx), are watched in the
# game's code; after each of these steps everyone and the camera are where Studio's stage shows them (H5.4).
file = ARGV[3] && File.join(ARGV[3], 'together.json')
unless file && File.exist?(file)
  puts 'SKIP the same as the stage (run custom/tests/render/run.sh first)'
  return
end
studio = JSON.parse(File.read(file))
$ground[12] = studio['ground']
person = ->(id, name, places) { put("characters/#{name}", klass: 'Character', id: id, dbSymbol: name, csvFileId: 700_000 + id, sprite: "npc_#{name}", lines: [], places: places) }
person.(1, 'doran', [{ key: 'home', map: 12, x: 5, y: 5, direction: 2 }])
person.(4, 'mira', [{ key: 'p1', map: 13, x: 4, y: 4, direction: 2 }])
person.(5, 'boxed', [{ key: 'p1', map: 12, x: 26, y: 2, direction: 2 }])
put('eventPlacements/map012', klass: 'EventPlacements', id: 12, dbSymbol: 'map012', mapId: 12, csvFileId: 740_012, nextUid: 9, placements: [
      { uid: 1, x: 10, y: 10, direction: 6, who: '@sailor' }, { uid: 2, x: 28, y: 14, direction: 2, who: '@sailor' }, { uid: 3, x: 14, y: 9, direction: 2, who: '@sailor' }
    ], spots: [])
studio['scenes'].each_with_index { |one, i| put("conversations/#{one['name']}", klass: 'Conversation', id: 1000 + i, dbSymbol: one['name'], csvFileId: 600_000, character: '', blocks: one['blocks'], cast: studio['cast']) }
compile
key_of = lambda do |event|
  extra = World::Stage.extras.key(event)
  next "+#{extra.split('+').last}" if extra
  next (event.world_event.character || "map012##{event.placement.uid}").to_s if event.is_a?(World::PlacedEvent)
end
wrong = []
facing = 0
$reading = 20
studio['scenes'].each_with_index do |one, i|
  enter(12, 12)
  $game_switches[Yuki::Sw::MSG_Noturn] = true
  seen = []
  play(one['name'].to_sym, who(:doran).id, 60_000) do
    next if $said.empty? || seen[$said.size - 1]

    people = $game_map.events.each_value.reject { |e| (e.respond_to?(:away) && e.away) || e.transparent }.map { |e| [key_of.(e), e.x, e.y, e.direction] }
    people << ['player', $game_player.x, $game_player.y, $game_player.direction] unless $game_player.transparent
    seen[$said.size - 1] = { 'camera' => [$game_map.display_x + Game_Player::CENTER_X, $game_map.display_y + Game_Player::CENTER_Y].map { |v| v.fdiv(128) }, 'people' => people.sort_by(&:first) }
  end
  one['seen'].each_with_index do |wanted, step|
    got = seen[step]
    next if got == wanted

    # which way round others somebody goes depends on where those are just then: only how they came may differ
    if got && got['camera'] == wanted['camera'] && got['people'].map { |p| p.first(3) } == wanted['people'].map { |p| p.first(3) }
      facing += 1
      break
    end
    wrong << [i, step, wanted, got]
    break
  end
end
check("#{studio['scenes'].size} random scenes: everyone and the camera are where Studio's stage shows them (#{facing} times somebody came from another side)", wrong.empty? && facing <= studio['scenes'].size / 20)
wrong.first((ENV['SHOW'] || 3).to_i).each do |i, step, wanted, got|
  puts "  scene #{i}, step #{step}: Studio #{(wanted['people'] - (got ? got['people'] : [])).inspect} #{wanted['camera']}, game #{got && (got['people'] - wanted['people']).inspect} #{got && got['camera']}"
  studio['scenes'][i]['blocks'].each { |b| b['kind'] == 'together' ? b['blocks'].each { |x| puts "      #{x.reject { |_, v| v.nil? }}" } : puts('     --') }
end
puts "  different: #{wrong.size}" unless wrong.empty?

# Sound files Studio has read (custom/tests/render/sound_lengths.mjs): the game reads the same
sounds = File.join(ARGV[3], 'sounds')
if File.exist?("#{sounds}/read.json")
  read = JSON.parse(File.read("#{sounds}/read.json"))
  game = read['names'].to_h { |name| [name, World::SoundLength.measure(Dir["#{sounds}/#{name}.*"].first&.then { |one| File.binread(one) }) || 0] }
  check('Studio and the game read the same lengths of sound files', read['names'].size == 9 && game.all? { |name, seconds| (seconds - (read['seconds'][name] || 0)).abs < 0.0005 })
end

# The scene made with the mouse (custom/tests/scenes/together.mjs)
made = "#{ARGV[3]}-together/scene.json"
return puts('SKIP Studio -> game: the scene made on the timeline (run custom/tests/scenes/together.mjs first)') unless File.exist?(made)

made = JSON.parse(File.read(made))
put('conversations/the_arrest', made['scene'].merge('id' => 2000))
person.(1, 'doran', [{ key: 'p1', map: 12, x: 8, y: 10, direction: 2 }])
person.(2, 'vex', [{ key: 'p1', map: 12, x: 20, y: 10, direction: 2 }])
put('eventPlacements/map012', klass: 'EventPlacements', id: 12, dbSymbol: 'map012', mapId: 12, csvFileId: 740_012, nextUid: 9, placements: [], spots: [{ key: 's2', name: 'yard', x: 12, y: 10, direction: 4 }])
$file_texts[made['scene']['csvFileId']] = made['texts'].each_with_index.to_h { |row, i| [i, row[0]] }
$ground[12] = ['.' * 40] * 30
log = compile
$reading = 60
enter(8, 11, 8)
seen = []
play(:the_arrest) { seen << [spot(who(:vex)), who(:vex).moving?, who(:doran).direction, World::Scenes.bars_now, $said.size] }
spoken = seen.index { |now| now[4] == 2 } # "Doran.", half a second before Vex is there
there = seen.index { |at, moving,| at == [12, 10] && !moving }
turned = seen.index { |now| now[2] == 6 }
check("Studio -> game: the scene made on the timeline (Vex there #{there}, words #{spoken}, Doran looks #{turned})", !log.match?(/the_arrest|unknown/) && there && (there - spoken).between?(25, 36) && (turned - there).between?(-1, 3) && seen.any? { |now| now[3] == 1 } && $said.size == 3 && clean?)
