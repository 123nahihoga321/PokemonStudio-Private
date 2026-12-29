# "Try every start" (Habitat H5.3c): Studio wrote random scenes, every tile each can begin on, and where everyone is after each step from there
# (custom/tests/render/every_start.tsx). Here PSDK's own player talks to Doran from each side, or walks into the area with the direction key held down: the
# scene begins on exactly these tiles, and goes as Studio says. Then "▶ Play this scene" from a chosen side.
# Usage: ruby world_every_start_test.rb <PSDK scripts folder> <empty work folder> <Studio's export folder>
require 'fileutils'
HARNESS_DIR = ARGV[0]
require_relative 'stage_driver'
studio = "#{ARGV[2]}-every"
unless File.exist?("#{studio}/starts.json")
  puts 'SKIP every start as Studio lists them (run custom/tests/render/run.sh first)'
  exit
end
FileUtils.rm_rf('Data')
FileUtils.cp_r("#{studio}/Data", '.')
wanted = JSON.parse(File.read("#{studio}/starts.json"))
$ground[12] = wanted['yard']
$ground[13] = wanted['room']
[600_000, 700_001].each { |file| $file_texts[file] = { 0 => 'Doran', 1 => 'Words.' } }
log = compile
check('Studio -> game: characters, areas, situations and scenes compile', !log.match?(/unknown|rror/))
World.trace = true
BACK = { 2 => [0, -1], 4 => [1, 0], 6 => [-1, 0], 8 => [0, 1] }.freeze

def everyone
  people = $game_map.events.each_value.reject { |e| (e.respond_to?(:away) && e.away) || e.transparent }.map do |e|
    [(e.world_event.character || "map012##{e.placement.uid}").to_s, e.x, e.y, e.direction]
  end
  people << ['player', $game_player.x, $game_player.y, $game_player.direction] unless $game_player.transparent
  { 'camera' => centre.map { |v| v.fdiv(128) }, 'people' => people.sort_by(&:first) }
end
def centre = [$game_map.display_x + Game_Player::CENTER_X, $game_map.display_y + Game_Player::CENTER_Y]
# Runs until nothing happens any more
# @param before [Integer] lines said before the scene
def watch(before)
  seen = []
  began = nil
  open = Hash.new(0)
  quiet = 0
  $log = capture do
    8000.times do
      frame
      if $game_system.map_interpreter.running?
        quiet = 0
        began ||= [$game_player.x, $game_player.y, $game_player.direction]
        Input.held = nil
      elsif (quiet += 1) > 120
        break
      end
      step = $said.size - before
      next if step < 1 || (open[step] += 1) > 20

      seen[step - 1] = everyone
    end
  end
  Input.held = nil
  [seen, began]
end

wrong = []
tried = Hash.new(0)
wanted['scenes'].each do |scene|
  key = scene['key']
  scene['starts'].each do |start|
    x, y, direction = start.values_at('x', 'y', 'direction')
    talk = start['talk']
    tried[talk] += 1
    by = BACK[direction]
    talk ? enter(x, y, direction) : enter(x + by[0], y + by[1], direction)
    $game_switches[Yuki::Sw::MSG_Noturn] = true # the message's own turning is not part of it
    capture { set_state("flags.#{talk ? 'flag' : 'now'}#{key}", true); frames(2) }
    $said.clear
    if talk
      $game_player.check_event_trigger_there([0])
    else
      Input.held = direction
    end
    seen, began = watch(talk ? 1 : 0)
    next wrong << [key, start, 'never began', $log] unless began && !$said.empty?
    next wrong << [key, start, "began at #{began}", $log] unless began == [x, y, direction]

    step = start['seen'].each_index.find { |i| seen[i] != start['seen'][i] }
    next wrong << [key, start, "step #{step}: Studio #{start['seen'][step]}, game #{seen[step]}", $log] if step
    next if $log.include?('no way') == start['noWay']

    wrong << [key, start, "a missing way: Studio #{start['noWay']}", $log]
  end
end
check("the player talks from every side (#{tried[true]} talks): the scene begins there and goes as Studio says", wrong.none? { |_, start| start['talk'] } && tried[true] > 20)
check("... walks into the area by every tile (#{tried[false]} times): the same", wrong.reject { |_, start| start['talk'] }.empty? && tried[false] > 20)
wrong.first((ENV['SHOW'] || 3).to_i).each { |key, start, why, log| puts "  scene #{key} #{start.values_at('talk', 'x', 'y', 'direction')}: #{why}", log.lines.grep(/\[Scene\]/).map { |l| "     #{l}" } }
puts "  different: #{wrong.size}" unless wrong.empty?

# tiles Studio does not list are none
side = wanted['scenes'][0]['starts'].select { |start| start['talk'] }.map { |start| start.values_at('x', 'y') }
others = [[5, 4, 2], [5, 7, 8], [3, 5, 6]].reject do |x, y, direction|
  enter(x, y, direction)
  capture { set_state('flags.flag1', true); frames(2) }
  $said.clear
  $game_player.check_event_trigger_there([0]) if $game_player.passable?(x, y, 0)
  capture { frames(60) }
  $said.empty?
end
check('from anywhere else no talk begins', others.empty? && side.sort == [[4, 5], [5, 6], [6, 5]])

# ---- "Play this scene" from one side (816) ----------------------------------------------------------------------------------------------------------------------
place = lambda do |who, side = nil, turn = nil|
  capture { enter(1, 16) }
  World::ScenePlay.ask({ 'name' => 'every1', 'who' => who, 'nextTo' => who, 'side' => side, 'turn' => turn }.compact)
  World::ScenePlay.place
  World::ScenePlay.approach
  [$game_player.x, $game_player.y, $game_player.direction]
end
check('▶ Play from a side: there, looking at them', [2, 4, 6].map { |n| place.('doran', n) } == [[5, 6, 8], [4, 5, 6], [6, 5, 4]])
check('... across a counter; a side nobody can stand on, or none: as before', place.('clerk', 2) == [16, 11, 8] && place.('doran', 8) == [5, 6, 8] && place.('doran') == [5, 6, 8])
turned = lambda do |turn|
  place.('doran', 4, turn)
  seen = nil
  capture { 60.times { frame; World::ScenePlay.frame; seen ||= who(:doran).direction if $game_system.map_interpreter.running? } }
  World::ScenePlay.ask(nil)
  seen
end
check('... they turn to the player; not when the player only walked into a place', turned.(nil) == 4 && turned.(false) == 2)
