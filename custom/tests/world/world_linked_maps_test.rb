# Maps that lie side by side in a scene (Habitat H5.3c.1): PSDK's own map linker (positions, walls, what it shows of the next map), its characters and the
# fork's stage. Studio wrote scenes near two borders and where everyone is after each step (custom/tests/render/linked_maps.tsx); the game does the same.
# Usage: ruby world_linked_maps_test.rb <PSDK scripts folder> <empty work folder> <Studio's export folder>
require 'fileutils'
HARNESS_DIR = ARGV[0]
require_relative 'stage_driver'
studio = "#{ARGV[2]}-linked"
unless File.exist?("#{studio}/scenes.json")
  puts 'SKIP scenes on maps side by side (run custom/tests/render/run.sh first)'
  exit
end
FileUtils.rm_rf('Data')
FileUtils.cp_r("#{studio}/Data", '.')
wanted = JSON.parse(File.read("#{studio}/scenes.json"))
wanted['grounds'].each { |id, rows| $ground[id.to_i] = rows }

# PSDK's own code: where a linked map lies (Yuki::Tilemap::MapData), what is a wall there (Yuki::MapLinker)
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
map_of = ->(id) { Tiles.new($ground[id][0].size, $ground[id].size, Ground.new($ground[id]), 1) }
square = map_of.(12)
# as MapLinker.load_map: the current map, then north, then east
Yuki::MapLinker.map_datas = [LinkedMap.new(square, 12, :self, square, 0), LinkedMap.new(map_of.(15), 15, :north, square, 5), LinkedMap.new(map_of.(14), 14, :east, square, 2)]

$file_texts[600_000] = { 0 => 'x', 1 => 'Words.' }
log = compile
check('Studio -> game: compiles', !log.match?(/unknown|rror/))
World.trace = true
key_of = lambda do |event|
  next event.world_event.character.to_s if event.world_event.character

  map = event.original_map.to_i.positive? ? event.original_map : 12
  "map0#{map}##{event.placement.uid}"
end
everyone = lambda do
  people = $game_map.events.each_value.reject { |e| e.away || e.transparent }.map { |e| [key_of.(e), e.x, e.y, e.direction] }
  people << ['player', $game_player.x, $game_player.y, $game_player.direction] unless $game_player.transparent
  { 'camera' => centre.map { |v| v.fdiv(128) }, 'people' => people.sort_by(&:first) }
end
def centre = [$game_map.display_x + Game_Player::CENTER_X, $game_map.display_y + Game_Player::CENTER_Y]

# ---- as in the owner's playtest --------------------------------------------------------------------------------------------------------------------------------
BACK = { 2 => [0, -1], 4 => [1, 0], 6 => [-1, 0], 8 => [0, 1] }.freeze
met = wanted['area'].map do |one|
  by = BACK[one['direction']]
  enter(one['x'] + by[0], one['y'] + by[1], one['direction'])
  seen = nil
  $log = capture do
    Input.held = one['direction']
    2000.times do
      frame
      Input.held = nil if $game_system.map_interpreter.running?
      seen ||= [who(:tomas).x, who(:tomas).y, who(:tomas).direction] unless $said.empty?
      break if seen
    end
    Input.held = nil
  end
  seen == one['end'] && !$log.include?('put there')
end
check("the player walks into the area by every tile (#{met.size}): Tomas comes over the border and stands where Studio says", met.size >= 8 && met.all?)

# ---- random scenes -----------------------------------------------------------------------------------------------------------------------------------------------
wrong = []
wanted['scenes'].each_with_index do |one, i|
  enter(one['start']['x'], one['start']['y'], 6)
  $game_switches[Yuki::Sw::MSG_Noturn] = true # the message's own turning is not part of it
  $said.clear
  seen = []
  open = Hash.new(0)
  play(one['name'].to_sym, who(:doran).id, 60_000) do
    open[$said.size] += 1
    next if $said.empty? || open[$said.size] > 20

    seen[$said.size - 1] = everyone.call
  end
  step = one['seen'].each_index.find { |n| seen[n] != one['seen'][n] }
  wrong << [i, step, one['seen'][step], seen[step], $log] if step
rescue StandardError => e
  wrong << [i, -1, nil, nil, "#{e.message} #{e.backtrace.first(3)}"]
end
check("#{wanted['scenes'].size} random scenes near two borders: after every step everyone and the camera are where Studio's stage shows them", wrong.empty?)
puts "  different: #{wrong.size}" unless wrong.empty?
wrong.first((ENV['SHOW'] || 3).to_i).each do |i, step, studio_has, game_has, text|
  next puts("  #{i}: #{text}") unless studio_has && game_has

  puts "  scene #{i}, step #{step}: Studio #{(studio_has['people'] - game_has['people']).inspect} #{studio_has['camera']}, game #{(game_has['people'] - studio_has['people']).inspect} #{game_has['camera']}"
  puts text.lines.grep(/\[Scene\]/).map { |l| "     #{l}" }
  said = -1
  JSON.parse(File.read("Data/Studio/conversations/linked#{i}.json"))['blocks'].each { |b| b['kind'] == 'line' ? said += 1 : (puts "     #{b.reject { |_, v| v.nil? }}" if said < step && b['kind'] != 'wait') }
end
