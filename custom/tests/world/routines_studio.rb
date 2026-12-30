# Loaded near the end of world_routines_test.rb: plays the round, the stroll and the places that were made on Studio's map view (custom/tests/map/routines.mjs)
studio = "#{ARGV[3]}-routines"
FileUtils.mkdir_p('routines')
Dir.chdir('routines')
FileUtils.cp_r("#{studio}/Data", '.')
plan = JSON.parse(File.read("#{studio}/plan.json"))
log = compile
$ground[12] = Array.new(30) { |y| (y < 2 ? '#' : '.') * 40 }
enter(22, 12)
villager = sailor(plan['round'])
check('Studio -> game: compiles', !log.match?(/unknown|rror/) && villager && villager.placement.activity[:stops].size == 4 && who(:tomas))
seen = []
sits = []
walks = Hash.new { |all, leg| all[leg] = [] }
at = nil
stops = plan['legs'].map(&:first) << plan['legs'].last.last
3000.times do
  frame
  tile = spot(villager)
  seen << tile unless seen.last == tile
  sits << [villager.character_name, villager.direction, villager.pattern] if tile == [20, 16] && !villager.moving?
end
legs = plan['legs']
walked = legs.map { |leg| (0..seen.size - leg.size).any? { |i| seen[i, leg.size] == leg } }
check("the villager goes the ways that Studio drew, tile by tile (#{walked})", walked.all?)
check('... back the same way', legs.reverse.map(&:reverse).any? { |leg| (0..seen.size - leg.size).any? { |i| seen[i].eql?(leg.first) && seen[i, leg.size].last == leg.last } })
check('... and is seen in his pose on the bench', sits.include?(['npc_c', 6, 3]))
stroller = sailor(plan['stroller'])
tiles = 3000.times.map { frame; spot(stroller) }.uniq
check('the one in the yard stays in the yard', tiles.size > 4 && tiles.all? { |x, y| x.between?(2, 8) && y.between?(21, 26) })
older = sailor(plan['older'])
check('... the one with an event graph strolls too', 1500.times.map { frame; spot(older) }.uniq.size > 2)
tomas = who(:tomas)
posed = [spot(tomas), tomas.character_name, tomas.direction, tomas.pattern]
flag(1)
walking = until_true(1500) { !World::Routines.underway?(tomas) && spot(tomas) == [34, 14] }
check('Tomas gets up from his pose, walks to his other place, and strolls there', posed == [[30, 10], 'npc_b', 8, 1] && walking > 16 * 7 && tomas.character_name == 'npc_a' && 900.times.map { frame; spot(tomas) }.uniq.size > 1)
Dir.chdir('..')
