# The search for a way (Habitat H5.1), loaded by world_stage_test.rb: the same ways as Studio finds on 1200 random grounds (written by
# custom/tests/render/scene_ways.tsx), with PSDK's own passable?, system tags, stairs, slopes and bridges; and how long it takes.
module TiledGround
  # As Tiled2Rxdata builds a map: layers of tile ids, with passage, priority and tag of each
  Cells = Struct.new(:width, :height, :layers) do
    def [](x, y, z) = x.negative? || y.negative? || x >= width || y >= height ? nil : (layers[y * width + x][z] || -1) + 1
  end

  module_function

  def tables(tiles)
    part = ->(name) { [0, *tiles.map { |parts| parts.filter_map { |one| one[name] }.last || 0 }] }
    @passages, @priorities, @tags = part.('passage'), [5, *part.('priority').drop(1)], part.('systemTag')
  end

  def use(width, height, layers)
    map = $game_map
    data = Cells.new(width, height, layers)
    map.instance_variable_set(:@map, Tiles.new(width, height, data, 1))
    map.instance_variable_set(:@passages, @passages)
    map.instance_variable_set(:@priorities, @priorities)
    map.instance_variable_set(:@system_tags, @tags)
    map.instance_variable_set(:@events, {})
  end
end
psdk = PsdkLoader.read(HARNESS_DIR, '4_Systems_003_Map_Engine.rb')
game_map = PsdkLoader.top_class(psdk, 'Game_Map').lines
%w[system_tag( system_tag_here?( get_tile(].each do |name|
  from = game_map.index { |l| l.start_with?("  def #{name}") }
  Game_Map.class_eval(game_map[from..(from...game_map.size).find { |i| game_map[i] == "  end\n" }].join)
end
module Yuki; module MapLinker; def self.system_tag(*) = 0; def self.system_tag_here?(*) = false; end; end
Standing = Struct.new(:x, :y, :z, :id) do
  def through = false
  def contact?(to_x, to_y, _) = x == to_x && y == to_y
  def erased = false
  def transparent = false
  def character_name = 'npc'
  def tile_id = 0
  def moving? = false
  def world_actor = nil
end

export = ARGV[3] && File.join(ARGV[3], 'ways.json')
if export && File.exist?(export)
  studio = JSON.parse(File.read(export))
  capture { new_game; $game_map.setup(12) }
  TiledGround.tables(studio['tileByTileId'])
  walker = nil
  different = []
  other_steps = []
  walked = []
  studio['grounds'].each_with_index do |ground, i|
    TiledGround.use(*ground['meta'].values_at('width', 'height', 'layerData'))
    $game_player.instance_variable_set(:@x, -50)
    walker = Game_Character.new
    Game_Character.instance_method(:moveto).bind_call(walker, *ground['from'].first(2))
    walker.z = 1
    walker.send(:handle_bridge_related_z)
    tag = walker.system_tag
    walker.z = Game_Character::ZTag.index(tag) if Game_Character::ZTag.include?(tag)
    walker.direction = ground['from'][2]
    ground['people'].uniq.each_with_index { |(x, y), n| $game_map.events[n + 1] = Standing.new(x, y, walker.z, n + 1) unless [x, y] == ground['from'].first(2) }
    request = World::Paths.now(walker, World::Paths::Tiles.new(ground['goals']))
    puts "DIFF #{i} #{ground.slice('from','goals','people','through')} z#{walker.z} #{walker.__bridge.inspect}", ground['rows'], ground['way'].inspect, request.way.inspect, request.through if ENV['SHOW'] && request.way != ground['way']
    other_steps << i unless World::Paths.straight(walker, ground['from'][2], 5) == ground['steps']
    different << i unless request.way == ground['way'] && (request.way.nil? || request.through == ground['through'])
    # PSDK's own steps along it, with the people away
    next unless request.way

    $game_map.events.clear

    walker.instance_variable_set(:@move_speed, 3)
    ok = request.way.all? do |x, y, direction|
      walker.send(World::Stage::MOVES[direction])
      walker.sliding = false
      walker.instance_variable_set(:@real_x, walker.x * 128)
      walker.instance_variable_set(:@real_y, walker.y * 128)
      walker.x == x && walker.y == y
    rescue ZeroDivisionError # PSDK counts the tiles of a slope: a random piece of one has none
      break true
    end
    puts "WALK #{i} #{ground['from']} now #{walker.x},#{walker.y},#{walker.z}", ground['rows'], request.way.inspect if ENV['SHOW'] && !ok
    walked << i unless ok
  end
  check("1200 random grounds with stairs, slopes, bridges, ledges, water and people: the game finds Studio's way", different.empty?)
  puts "  different: #{different.size}, first #{different.first(8).inspect}" unless different.empty?
  check('... and "some steps" to a side end on the same tile', other_steps.empty?)
  check("... and PSDK's own steps lead along every one of them", walked.empty?)
  puts "  not walked: #{walked.size}, first #{walked.first(8).inspect}" unless walked.empty?

  rows = studio['big']
  index = { '.' => [0], '#' => [1] }
  TiledGround.use(100, 100, rows.flat_map { |row| row.chars.map { |c| index[c] } })
  (1..30).each { |n| $game_map.events[n] = Standing.new(n * 3, 50, 1, n) }
  walker.moveto(0, 0)
  walker.z = 1
  time = ->(goals) { t = Process.clock_gettime(Process::CLOCK_MONOTONIC); World::Paths.now(walker, goals).way; (Process.clock_gettime(Process::CLOCK_MONOTONIC) - t) * 1000 }
  drawn = lambda do |goals|
    request = World::Paths.ask(walker, goals)
    count = 0
    while !request.done? && count < 1000
      World::Paths.new_frame
      World::Paths.update
      count += 1
    end
    count
  end
  far = World::Paths::Tiles.new([[99, 99]])
  time.(far)
  nowhere = World::Paths::Tiles.new([[-1, 200]])
  across = Array.new(5) { time.(far) }.min
  all = Array.new(3) { time.(nowhere) }.min
  frames = [drawn.(far), drawn.(nowhere)]
  puts format('  INFO across 100 x 100 tiles with 30 people: %.1f ms, %d drawn frames; there is no way: %.0f ms, %d drawn frames', across, frames[0], all, frames[1])
  check('across a big map within 20 drawn frames, "there is no way" within two seconds', frames[0] <= 20 && frames[1] <= 180)
  request = World::Paths.ask(walker, nowhere)
  World::Paths.new_frame
  slices = Array.new(6) { t = Process.clock_gettime(Process::CLOCK_MONOTONIC); World::Paths.update; Process.clock_gettime(Process::CLOCK_MONOTONIC) - t }
  check('the budget is per drawn frame, however often the logic runs in it', slices.sum < World::Paths::BUDGET * 3 && !request.done?)
  World::Paths.forget
else
  puts "SKIP the same ways as Studio (run custom/tests/render/run.sh first)"
end

if ARGV[2] == 'bench'
  capture { new_game; $game_map.setup(12); $game_map.instance_variable_set(:@system_tags, [0] * 9); $game_player.moveto(12, 12) }
  per = lambda do |n, &work|
    t = Process.clock_gettime(Process::CLOCK_MONOTONIC)
    n.times(&work)
    (Process.clock_gettime(Process::CLOCK_MONOTONIC) - t) * 1000 / n
  end
  idle = per.(200_000) { World::Stage.frame }
  one = who(:doran)
  there = [[one.x, one.y], [one.x + 10, one.y]]
  free = per.(20_000) { one.update }
  World::Stage.borrow(one)
  held = per.(20_000) { one.update }
  actor = one.world_actor
  walking = per.(20_000) { |i| actor.start(World::Stage::Walk.new(actor, World::Stage::Target.new(:tile, tile: there[i % 2]), :walk, nil)) unless actor.task; one.update; World::Stage.frame }
  World::Stage.forget
  puts format('  INFO a frame without a scene %.5f ms; one person: free %.4f, borrowed %.4f, walking %.4f ms', idle, free, held, walking)
  check('no scene, no cost; a borrowed walker under 0.05 ms a frame', idle < 0.001 && walking < 0.05)
end
