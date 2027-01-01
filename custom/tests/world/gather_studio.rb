# Loaded by world_stage_test.rb after paths_checks.rb: on 1000 random grounds (walls, half walls, ledges, water, stairs, slopes, bridges) with people, doors and Pokémon that
# are there already, the player's party takes the same tiles round a place in the game (World::Own.tiles) as on Studio's stage (src/utils/dialogue/gather.ts), P2.
# custom/tests/render/scene_ways.tsx wrote them.
gathers = ARGV[3] && File.join(ARGV[3], 'gathers.json')
if gathers && File.exist?(gathers)
  studio = JSON.parse(File.read(gathers))
  capture { new_game; $game_map.setup(12) }
  TiledGround.tables(studio['tileByTileId'])
  Own = Class.new(Standing) { def world_pokemon = self }
  doorways = World::Own.method(:doorways)
  different = []
  slowest = 0
  studio['grounds'].each_with_index do |ground, i|
    TiledGround.use(*ground['meta'].values_at('width', 'height', 'layerData'))
    $game_player.instance_variable_set(:@x, -50)
    ground['taken'].each_with_index { |(x, y), n| $game_map.events[n + 1] = Standing.new(x, y, 1, n + 1) }
    World::Stage.extras.clear
    ground['own'].each_with_index { |(x, y), n| $game_map.events[n + 50] = World::Stage.extras["pokemon+#{n}"] = Own.new(x, y, 1, n + 50) }
    World::Own.define_singleton_method(:doorways) { ground['doors'] }
    started = Process.clock_gettime(Process::CLOCK_MONOTONIC)
    tiles = World::Own.tiles(*ground['at'])
    slowest = [slowest, Process.clock_gettime(Process::CLOCK_MONOTONIC) - started].max
    next if tiles == ground['tiles']

    different << i
    puts "DIFF #{i} #{ground.slice('at', 'taken', 'own', 'doors')}", ground['rows'], "Studio #{ground['tiles'].inspect}", "game   #{tiles.inspect}" if ENV['SHOW'] && different.size < 5
  end
  World::Stage.extras.clear
  World::Own.define_singleton_method(:doorways, doorways)
  check("the party takes the same tiles as on Studio's stage, 1000 random grounds#{different.empty? ? '' : ": #{different.size} different, first #{different.first}"}", different.empty?)
  puts format('  the slowest of them took %.2f ms', slowest * 1000)
else
  puts 'SKIP the tiles of the party (run custom/tests/render/run.sh first)'
end
