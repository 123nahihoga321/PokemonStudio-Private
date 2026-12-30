# Loaded near the end of world_clock_test.rb: the clock, the bed, the bench, the innkeeper and the scene that were made in Studio (custom/tests/map/clock.mjs), and the
# hours of the day as Studio works them out (custom/tests/render/clock.mjs)
table = "#{ARGV[3]}/clock_hours.json"
if File.exist?(table)
  wrong = JSON.parse(File.read(table)).reject do |one|
    with(one['clock'])
    enter(2, 2)
    (0..23).map { |hour| World::Clock.period_at(hour) } == one['periods']
  end
  check('Studio -> game: the parts of the day at every hour, with usual, odd and wrong hours', wrong.empty?)
end
studio = "#{ARGV[3]}-clock"
if File.directory?(studio)
  FileUtils.mkdir_p('studio')
  Dir.chdir('studio')
  FileUtils.cp_r("#{studio}/Data", '.')
  plan = JSON.parse(File.read("#{studio}/plan.json"))
  plan['texts'].each { |file, rows| $file_texts[file.to_i] = rows.each_with_index.to_h { |text, i| [i, text] } }
  $file_texts[plan['texts'].keys.map(&:to_i).max] ||= {}
  %w[quests events shops].each { |name| FileUtils.mkdir_p("Data/Studio/#{name}") }
  log = compile
  World::Clock.reset!
  $ground[12] = Array.new(30) { |y| (y < 2 ? '#' : '.') * 40 }
  enter(5, 5)
  check('Studio -> game: compiles; a new game begins on Saturday at 06:30, in the night, with a minute of 150 frames', !log.match?(/unknown|rror/) && time == '06:30' && var(V::TJN_WDay) == 6 && World::Memory.period == 'night' && Yuki::TJN.send(:one_minute) == 149)
  use_it = ->(uid, *answers) { one = $game_map.events[World::Events::BASE_ID + uid]; use(one.x, one.y, *answers) }
  at_time('20:00')
  words = use_it.(plan['bed'], 0)
  check('... the bed asks in its own words, costs 30 and lasts until the morning', words.first == 'A straw bed, 30$. Sleep?' && PFM.game_state.money == 70 && time == '07:00' && $world.day == 1)
  use_it.(plan['bench'], 1)
  check('... the bench offers what is left of the day', $asked[0][0].size == 4 && time == '19:00' && $world.day == 1)
  words = use_it.(plan['keeper'], 0)
  check('... the innkeeper too', $asked[0][0].size == 2 && PFM.game_state.money == 20 && time == '07:00' && $world.day == 2)
  play('late') { Yuki::TJN.update }
  check('... and the scene: a quarter past nine, stopped and going on again', time == '21:15' && !World::Clock.still?)
  Dir.chdir('..')
end
