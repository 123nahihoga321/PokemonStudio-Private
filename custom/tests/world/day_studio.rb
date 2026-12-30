# Loaded near the end of world_clock_test.rb (Habitat H3.2b): the days Studio works out against the game's own World::Places.active_place, for 120 made-up characters with
# three different clocks (custom/tests/render/day_strip.tsx), and who stands on the map at each hour, as the map view showed it (custom/tests/map/day.mjs)
at_hour = lambda do |minutes|
  $game_variables[V::TJN_Hour] = minutes / 60
  $game_variables[V::TJN_Min] = minutes % 60
  World::Clock.show_period(World::Clock.period_at(minutes / 60))
end
days = "#{ARGV[3]}/days.json"
if File.exist?(days)
  FileUtils.mkdir_p('days')
  Dir.chdir('days')
  source = JSON.parse(File.read(days))
  %w[worldStates characters quests events shops conversations characterTypes eventPlacements].each { |name| FileUtils.mkdir_p("Data/Studio/#{name}") }
  source['worldStates'].each { |name, group| put("worldStates/#{name}", group) }
  source['people'].each { |one| put("characters/#{one['character']['dbSymbol']}", one['character']) }
  wrong = []
  asked = 0
  source['people'].group_by { |one| one['clock'] }.each do |settings, people|
    with(settings)
    enter(2, 2)
    people.each do |one|
      character = data_character(one['character']['dbSymbol'].to_sym)
      $game_variables[V::TJN_WDay] = one['weekday'].zero? ? 7 : one['weekday']
      capture { World::State.set('day.alarm', one['alarm']) }
      # every quarter of an hour, and the minute on either side of each edge
      minutes = (0...1440).step(15).to_a | one['blocks'].flat_map { |from, to, _| [from, to - 1] }
      minutes.each do |now|
        at_hour.(now)
        asked += 1
        here = World::Places.active_place(character)&.key
        wanted = one['blocks'].find { |from, to, _| now >= from && now < to }[2]
        wrong << "#{character.db_symbol} #{now / 60}:#{now % 60} Studio #{wanted.inspect}, game #{here.inspect}" unless here == wanted
      end
    end
  end
  puts "  #{wrong.size} of #{asked} differ: #{wrong.first(4).join('; ')}" unless wrong.empty?
  check("Studio -> game: the day of 120 people, asked #{asked} times", wrong.empty? && asked > 11_000)
  Dir.chdir('..')
end
studio = "#{ARGV[3]}-day"
if File.directory?(studio)
  FileUtils.mkdir_p('day')
  Dir.chdir('day')
  FileUtils.cp_r("#{studio}/Data", '.')
  %w[quests events shops conversations].each { |name| FileUtils.mkdir_p("Data/Studio/#{name}") }
  put('quests/old_rod', klass: 'Quest', id: 0, dbSymbol: 'old_rod', isPrimary: false, resolution: 'default', objectives: [], earnings: [])
  log = compile
  World::Clock.reset!
  $ground[12] = Array.new(30) { |y| (y < 2 ? '#' : '.') * 40 }
  plan = JSON.parse(File.read("#{studio}/plan.json"))
  wrong = plan['seen'].reject do |hour, seen|
    enter(38, 28)
    at_hour.(hour.to_i * 60)
    here = %i[lyra tomas].filter_map { |name| (place = World::Places.active_place(data_character(name))) && "#{name}:#{place.key}" }
    here == seen
  end
  check('Studio -> game: compiles, and at each hour people are where the map view showed them', wrong.empty? && plan['seen'].size == 24 && !log.match?(/unknown world state|rror/))
  puts "  #{wrong.first(3).inspect}\n#{log[0, 600]}" unless wrong.empty?
  Dir.chdir('..')
end
