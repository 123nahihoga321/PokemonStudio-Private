# Loaded by world_stage_test.rb: 200 random scenes with the player's own Pokémon (P2) are played by the game's code; after each step everybody and the camera are where Studio's
# stage shows them (custom/tests/render/own.tsx wrote scenes and moments). With moments_checks.rb's ground and people.
file = ARGV[3] && File.join(ARGV[3], 'own.json')
unless file && File.exist?(file)
  puts 'SKIP the party on the stage (run custom/tests/render/run.sh first)'
  return
end
studio = JSON.parse(File.read(file))
studio['scenes'].each_with_index do |one, i|
  put("conversations/#{one['name']}", klass: 'Conversation', id: 2000 + i, dbSymbol: one['name'], csvFileId: 600_000, character: '', blocks: one['blocks'], cast: studio['cast'])
end
compile
$ground[12] = studio['ground']
StagedMon = Struct.new(:key, :name, :hp, :egg) do
  def egg? = egg == true
  def dead? = hp <= 0 || egg?
  def alive? = !dead?
  def given_name = name
  def character_name = name
  def life = nil
end
class Interpreter
  private

  def world_scene_choose(*) = (@world_chosen = $choices.shift) ? 0 : 1
end
team = studio['team'].map { |one| [StagedMon.new(one['key'], one['name'], one['fallen'] ? 0 : 20), one] }
by_key = team.to_h { |one, data| [data['key'], one] }
name_of = lambda do |event|
  next event.world_pokemon.key if event.world_pokemon

  extra = World::Stage.extras.key(event)
  next "+#{extra.split('+').last}" if extra
  next (event.world_event.character || "map012##{event.placement.uid}").to_s if event.is_a?(World::PlacedEvent)
end
wrong = []
studio['scenes'].each_with_index do |one, i|
  enter(12, 12)
  $game_switches[Yuki::Sw::MSG_Noturn] = true
  $actors = [StagedMon.new('egg', 'egg', 1, true), *team.select { |_, data| data['party'] }.map(&:first)]
  team.each { |pokemon, data| data['names'].each { |uid| $world.named[uid] = pokemon } }
  $choices = one['choices'].map { |key| by_key[key] }
  seen = []
  open = Hash.new(0)
  play(one['name'].to_sym, who(:doran).id, 60_000) do
    open[$said.size] += 1
    next if $said.empty? || open[$said.size] > 20

    people = $game_map.events.each_value.reject { |e| (e.respond_to?(:away) && e.away) || e.transparent }.map { |e| [name_of.(e), e.x, e.y, e.direction] }
    people << ['player', $game_player.x, $game_player.y, $game_player.direction] unless $game_player.transparent
    seen[$said.size - 1] = { 'camera' => centre.map { |v| v.fdiv(128) }, 'people' => people.sort_by(&:first) }
  end
  one['seen'].each_with_index do |wanted, step|
    got = seen[step]
    next if got && got['people'] == wanted['people'] && got['camera'] == wanted['camera']

    wrong << [i, step, wanted, got, $log]
    break
  end
  capture { frames(40) }
  wrong << [i, 'left behind', own = $game_map.events.each_value.count(&:world_pokemon), nil, nil] if $game_map.events.each_value.any?(&:world_pokemon)
rescue StandardError => e
  wrong << [i, -1, e.message, e.backtrace.first(3)]
end
$actors = []
check("200 random scenes with the party: after every step everybody and the camera are where Studio's stage shows them, and nobody is left behind", wrong.empty?)
unless wrong.empty?
  puts "  different: #{wrong.size}"
  wrong.first((ENV['SHOW'] || 3).to_i).each do |i, step, wanted, got, log|
    next puts("  #{i} #{step}: #{wanted} #{got}") unless got.is_a?(Hash) && wanted.is_a?(Hash)

    puts "  scene #{i}, step #{step}: Studio #{(wanted['people'] - got['people']).inspect} #{wanted['camera'].inspect}, game #{(got['people'] - wanted['people']).inspect} #{got['camera'].inspect}"
    puts log.lines.grep(/\[Scene\]/).map { |l| "     #{l}" } if log
    said = -1
    studio['scenes'][i]['blocks'].each { |b| b['kind'] == 'line' ? said += 1 : (puts "     #{b.reject { |_, v| v.nil? }.inspect}" if said < step) }
  end
end
