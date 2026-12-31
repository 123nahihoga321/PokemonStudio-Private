# Loaded near the end of world_crowds_test.rb (Habitat H3.4). First random maps with crowds as Studio works them out (custom/tests/render/crowds.tsx): the same tiles, the
# same numbers at any moment. Then the crowd that was made with the mouse (custom/tests/map/crowds.mjs), played.
PFM::GameState.class_eval { attr_accessor :tint_time_set } unless PFM::GameState.method_defined?(:tint_time_set)
number_at = lambda do |hour, minute|
  $game_variables[Yuki::Var::TJN_Hour] = hour
  $game_variables[Yuki::Var::TJN_Min] = minute
  World::Clock.show_period(World::Clock.period_at(hour))
end
if File.exist?("#{ARGV[3]}/crowds.json")
  clock, worlds = JSON.parse(File.read("#{ARGV[3]}/crowds.json")).values_at('clock', 'worlds')
  wrong = []
  asked = tiles = 0
  worlds.each do |one|
    folder = "crowds_#{one['number']}"
    FileUtils.mkdir_p(folder)
    Dir.chdir(folder) do
      %w[worldStates characters characterTypes eventPlacements].each { |name| FileUtils.mkdir_p("Data/Studio/#{name}") }
      one['files'].each { |name, files| files.each { |symbol, data| put("#{name}/#{symbol}", data) } }
      put('worldStateIds', nextUid: 99, nextSwitch: 300, nextVariable: 200, clock: clock)
      $ground[12] = one['rows']
      compile
    end
    World::Clock.reset!
    World::Places.reset!
    enter(0, 0, 2, 12)
    one['crowds'].each do |crowd|
      zone = World::Places.zones_of(12).find { |other| other.key == crowd['key'] }
      here = World::Crowds.tiles(12, zone)
      tiles += here.size
      wrong << "#{one['number']} #{crowd['key']}: tiles, Studio #{crowd['tiles'].size}, game #{here.size}: #{(here - crowd['tiles']).first(4)} #{(crowd['tiles'] - here).first(4)}" unless here.sort == crowd['tiles'].sort || (here.size == crowd['tiles'].size && (here & crowd['tiles']).empty?)
      one['asked'].each_with_index do |moment, i|
        World::State.set(1, moment['alarm'])
        World::State.set(2, moment['fair'])
        number_at.(moment['hour'], 20)
        now = World::Crowds::Crowd.new(12, zone, 0).number
        asked += 1
        wrong << "#{one['number']} #{crowd['key']} at #{moment}: Studio #{crowd['numbers'][i]}, game #{now}" unless now == crowd['numbers'][i]
      end
    end
  end
  puts wrong.first(6)
  check("Studio -> game: #{tiles} tiles and #{asked} numbers on #{worlds.size} random maps (#{wrong.size} differ)", wrong.empty? && tiles > 2000 && asked > 500)
end

FileUtils.mkdir_p('crowds')
Dir.chdir('crowds')
FileUtils.cp_r("#{ARGV[3]}-crowds/Data", '.')
plan = JSON.parse(File.read("#{ARGV[3]}-crowds/plan.json"))
log = compile
$ground[12] = Array.new(30) { |y| (y < 2 ? '#' : '.') * 40 }
World::Clock.reset!
World::Places.reset!
enter(20, 15)
check('the crowd made with the mouse: compiles', !log.match?(/unknown|rror/) && World::Crowds.crowds.size == 1)
wrong = plan['hours'].reject do |hour, count|
  number_at.(hour.to_i, 0)
  World::Places.settle_all(true)
  here.size == count && here.all? { |one| plan['tiles'].include?(spot(one)) || one.placement.crowd.index < count }
end
check("as many as the map view showed at #{plan['hours'].size} hours", wrong.empty?)
number_at.(plan['full'], 0)
capture { $game_map.setup(12) }
check('... where it said there is room, in its mix', here.size == plan['most'] && here.all? { |one| plan['tiles'].include?(spot(one)) } && types(here).transform_keys { |type| "@#{type}" } == plan['mix'])
Dir.chdir('..')
