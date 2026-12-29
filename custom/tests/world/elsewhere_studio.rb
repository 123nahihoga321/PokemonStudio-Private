# Loaded at the end of world_elsewhere_test.rb: random scenes that cut between three maps, two of them side by side, as Studio wrote them
# (custom/tests/render/elsewhere.tsx). After every step the game shows the same map, the same people on the same tiles and the same picture as Studio's stage (H5.3d).
folder = "#{ARGV[3]}-elsewhere"
unless File.exist?("#{folder}/scenes.json")
  puts 'SKIP scenes that cut between maps (run custom/tests/render/run.sh first)'
  return
end
FileUtils.mkdir_p('studio')
Dir.chdir('studio')
FileUtils.cp_r("#{folder}/Data", '.')
%w[worldStates events].each { |name| FileUtils.mkdir_p("Data/Studio/#{name}") }
wanted = JSON.parse(File.read("#{folder}/scenes.json"))
wanted['grounds'].each { |id, rows| $ground[id.to_i] = rows }
log = compile
check('Studio -> game: compiles', !log.match?(/unknown|rror/))

# PSDK's own code: where a linked map lies, what is a wall there; the map that is set up says which maps are beside it
engine = PsdkLoader.read(HARNESS_DIR, '4_Systems_003_Map_Engine.rb')
start = engine.index { |l| l.strip == 'def load_position_north(map, offset, maker_offset)' }
stop = engine.index { |l| l.strip == 'def load_position_self(map, offset, maker_offset)' }
eval("class LinkedMap\n  attr_reader :map, :map_id, :side, :offset_x, :offset_y, :x_range, :y_range\n" \
     "#{engine[start..(stop...engine.size).find { |i| engine[i] == "      end\n" }].join}\n" \
     "  def initialize(map, map_id, side, current, offset)\n    @map = map\n    @map_id = map_id\n    @side = side\n    " \
     "send(:\"load_position_\#{side}\", current, offset, 0)\n  end\nend\n", TOPLEVEL_BINDING)
linker = engine.index { |l| l.strip == 'module MapLinker' }
['passable?(x, y, d = 0, event = $game_player)', 'system_tag(x, y)', 'system_tag_here?(x, y, tag)'].each do |name|
  from = (linker...engine.size).find { |i| engine[i] == "      def #{name}\n" }
  Yuki::MapLinker.singleton_class.class_eval(engine[from..(from...engine.size).find { |i| engine[i] == "      end\n" }].join)
end
$data_tilesets = { 1 => Struct.new(:passages, :priorities).new([0, 0, 15, 143], [5, 0, 0, 0]) }
$data_system_tags = { 1 => [0, 0, 0, 0] }
LINKS = { 12 => [[14, :east, 2]], 14 => [[12, :west, -2]] }.freeze
$map_of = ->(id) { Tiles.new($ground[id][0].size, $ground[id].size, Ground.new($ground[id]), 1) }
class Game_Map
  alias setup_alone setup
  def setup(map_id)
    current = $map_of.(map_id)
    Yuki::MapLinker.map_datas = [LinkedMap.new(current, map_id, :self, current, 0), *(LINKS[map_id] || []).map { |id, side, offset| LinkedMap.new($map_of.(id), id, side, current, offset) }]
    setup_alone(map_id)
  end
end

key_of = lambda do |event|
  extra = World::Stage.extras.key(event)
  next "+#{extra.split('+').last}" if extra
  next event.world_event.character.to_s if event.world_event.character

  "map0#{event.original_map.to_i.positive? ? event.original_map : $game_map.map_id}##{event.placement.uid}"
end
everyone = lambda do
  people = $game_map.events.each_value.reject { |e| (e.respond_to?(:away) && e.away) || e.transparent || (e.is_a?(World::PlacedEvent) && e.placement.thing == :door) }.map { |e| [key_of.(e), e.x, e.y, e.direction] }
  people << ['player', $game_player.x, $game_player.y, $game_player.direction] unless $game_player.transparent
  { 'map' => $game_map.map_id, 'camera' => centre.map { |v| v.fdiv(128) }, 'people' => people.sort_by(&:first) }
end
wrong = []
messy = []
wanted['scenes'].each_with_index do |one, i|
  $follows = []
  enter(one['start']['x'], one['start']['y'], 6)
  $env.update_zone
  capture do
    one['along'].each { |name| World::Effects.run([{ 'kind' => 'companion', 'do' => 'join', 'who' => name }]) }
    World::Companions.arrive
    frame
  end
  $game_switches[Yuki::Sw::MSG_Noturn] = true # the message's own turning is not part of it
  $said.clear
  $visits = []
  World::Signals.subscribe(:'map.entered') { |s| $visits << s.subject }
  known = $env.instance_variable_get(:@visited_zone).dup
  seen = []
  open = Hash.new(0)
  frames_taken = play(one['name'].to_sym, who(:doran).id, 60_000) do
    open[$said.size] += 1
    next if $said.empty? || open[$said.size] > 20

    seen[$said.size - 1] = everyone.call
  end
  step = one['seen'].each_index.find { |n| seen[n] != one['seen'][n] }
  wrong << [i, step, one['seen'][step], seen[step], $log] if step
  goes = JSON.parse(File.read("Data/Studio/conversations/#{one['name']}.json"))['blocks'].select { |b| b['kind'] == 'go_to' }.map { |b| b['to']['map'] }
  here = goes.last || 12
  visited = goes.each_with_index.reject { |map, n| map == (n.zero? ? 12 : goes[n - 1]) }.map(&:first)
  tidy = frames_taken.positive? && $game_map.map_id == here && clean? && !$game_player.transparent && $visits == visited && World::Elsewhere.instance_variable_get(:@others).empty?
  tidy &&= $env.instance_variable_get(:@visited_zone) == known # the driver's "Go to" asks for no zone
  messy << [i, frames_taken, $game_map.map_id, here, clean?, $visits, visited] unless tidy
rescue StandardError => e
  wrong << [i, -1, nil, nil, "#{e.message} #{e.backtrace.first(4)}"]
end
check("#{wanted['scenes'].size} random scenes that cut between three maps: after every step the game shows what Studio's stage shows", wrong.empty?)
check('... only "Go to" was a visit, every scene ends with the player where they really are, and nothing is left of the others', messy.empty?)
messy.first(4).each { |one| puts "  #{one.inspect}" }
puts "  different: #{wrong.size}" unless wrong.empty?
wrong.first((ENV['SHOW'] || 3).to_i).each do |i, step, studio_has, game_has, text|
  next puts("  #{i}: #{text}") unless studio_has && game_has

  puts "  scene #{i}, step #{step}: Studio map #{studio_has['map']} #{(studio_has['people'] - game_has['people']).inspect} #{studio_has['camera']}, game map #{game_has['map']} #{(game_has['people'] - studio_has['people']).inspect} #{game_has['camera']} (start #{wanted['scenes'][i]['start']}, along #{wanted['scenes'][i]['along']})"
  puts text.lines.grep(/\[Scene\]/).map { |l| "     #{l}" }
  said = -1
  JSON.parse(File.read("Data/Studio/conversations/cut#{i}.json"))['blocks'].each { |b| b['kind'] == 'line' ? said += 1 : (puts "     #{b.reject { |_, v| v.nil? }}" if said < step && b['kind'] != 'wait') }
end
