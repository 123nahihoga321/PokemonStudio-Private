# Loaded near the end of world_ways_test.rb (Habitat H3.3): ways from map to map and answers to "… is at …" as Studio works them out, in random worlds of six maps
# (custom/tests/render/ways.tsx), against the game's own World::Ways::Network and World::Ways.is_at?
worlds = JSON.parse(File.read("#{ARGV[3]}/worlds.json"))
wrong = []
ways = questions = 0
older = $older_events
$older_events = {}
worlds.each do |world|
  folder = "world_#{world['number']}"
  FileUtils.mkdir_p(folder)
  Dir.chdir(folder) do
    %w[worldStates characters eventPlacements].each { |name| FileUtils.mkdir_p("Data/Studio/#{name}") }
    world['files'].each { |name, files| files.each { |symbol, data| put("#{name}/#{symbol}", data) } }
    world['grounds'].each { |id, rows| $ground[id.to_i] = rows }
    side = ->(list) { list.map { |one| Beside.new(one['mapId'], one['offset']) } }
    $map_links = world['links'].map { |link| Link.new(link['dbSymbol'].to_sym, link['mapId'], *%w[northMaps eastMaps southMaps westMaps].map { |name| side.(link[name]) }) }
    compile
  end
  World::Places.reset!
  enter(0, 0, 2, 12)
  world['routes'].each do |route|
    legs = World::Ways::Network.route(route['from'], route['to'])
    point = ->(one) { one && [one.kind.to_s, one.x, one.y] }
    here = legs&.map { |leg| [leg.map_id, point.(leg.from), point.(leg.to)] }
    ways += 1
    wrong << "world #{world['number']}, #{route['from']} to #{route['to']}: Studio #{route['legs'].inspect}, game #{here.inspect}" unless here == route['legs']
  end
  world['asked'].each do |asked|
    World::State.set(1, asked['alarm'])
    $game_variables[Yuki::Var::TJN_Hour] = asked['hour']
    $game_variables[Yuki::Var::TJN_Min] = 15
    questions += 1
    here = World::Conditions.build(asked['condition']).call(nil)
    wrong << "world #{world['number']}, #{asked['condition']} at #{asked['hour']}:15: Studio #{asked['holds']}, game #{here}" unless here == asked['holds']
  end
end
$older_events = older
puts wrong.first(6)
check("Studio -> game: #{ways} ways and #{questions} questions in #{worlds.size} random worlds (#{wrong.size} differ)", wrong.empty? && ways > 1000 && questions > 200)
