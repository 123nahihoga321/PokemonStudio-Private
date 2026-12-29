# "Play this scene" (Habitat H4.5b), loaded by world_checkpoints_test.rb: a start with a scene puts the player beside the right person and
# plays the scene, whole or from one of its steps. PSDK's own walking and passability, the real interpreter.
Picture = Struct.new(:calls) { def show(*all) = calls << [:show, *all]; def move(*all) = calls << [:move, *all]; def erase = calls << [:erase] }
class FakeScreen
  def pictures = @pictures ||= Hash.new { |all, n| all[n] = Picture.new([]) }
  def start_tone_change(tone, frames) = (@effects ||= []) << [:tone, tone.to_a, frames]
  def tones = (@effects || []).map { |_, tone, frames| [tone, frames] }
end
module Yuki; module TJN; def self.current_tone = Tone.new(0, 0, 0, 0); end; end
module Graphics; def self.width = 320; def self.height = 240; end
FileUtils.mkdir_p('scene_play')
back_to = Dir.pwd
FileUtils.cp_r('Data', 'scene_play')
Dir.chdir('scene_play')
FileUtils.rm_rf('Data/checkpoints')
$data_common_events = []
undefined_quest = $game_data[:quests][:__undef__]
say_ = ->(id, text, **extra) { { id: id, kind: 'line', speaker: { type: 'narrator' }, text: text }.merge(extra) }
trust_up = { kind: 'add_state', uid: 4, amount: 7 }
scene_ = ->(name, id, blocks, **extra) { put.("conversations/#{name}", { klass: 'Conversation', id: id, dbSymbol: name, csvFileId: 600_000, character: '', blocks: blocks }.merge(extra)) }
scene_.('quay', 1, [say_.('b1', 1), { id: 'b2', kind: 'choice', options: [{ text: 2, effects: [], blocks: [say_.('b3', 3), say_.('b4', 4)] }, { text: 5, effects: [], blocks: [] }] }, { id: 'b5', kind: 'effects', effects: [trust_up] }, say_.('b6', 6)])
scene_.('main', 2, [{ id: 'b1', kind: 'effects', effects: [trust_up] }, say_.('b2', 7)], character: 'doran')
put.('characters/lyra', klass: 'Character', id: 1, dbSymbol: 'lyra', csvFileId: 700_001, sprite: 'npc_lyra', lines: [
       { key: 1, kind: 'talk', text: 2 },
       { key: 2, kind: 'talk', text: 3, when: flag.(1), then: [trust_up], scene: { blocks: [say_.('b1', 4), say_.('b2', 5)] } },
       { key: 3, kind: 'talk', text: 3, then: [], scene: { conversation: 'quay' } }
     ], places: [{ key: 'p1', map: 12, x: 4, y: 3, direction: 6, when: night }, { key: 'p2', map: 12, x: 20, y: 3, direction: 2 }])
put.('characters/clerk', klass: 'Character', id: 3, dbSymbol: 'clerk', csvFileId: 700_003, sprite: 'npc', lines: [], places: [{ key: 'p1', map: 13, x: 2, y: 2, direction: 2 }])
put.('characters/nobody', klass: 'Character', id: 4, dbSymbol: 'nobody', csvFileId: 700_004, sprite: 'npc', lines: [], places: [])
put.('characters/cornered', klass: 'Character', id: 5, dbSymbol: 'cornered', csvFileId: 700_005, sprite: 'npc', lines: [], places: [{ key: 'p1', map: 13, x: 8, y: 2, direction: 8 }])
put.('characters/walled', klass: 'Character', id: 6, dbSymbol: 'walled', csvFileId: 700_006, sprite: 'npc', lines: [], places: [{ key: 'p1', map: 14, x: 6, y: 6, direction: 2 }])
put.('characterTypes/sailor', klass: 'CharacterType', id: 1, dbSymbol: 'sailor', csvFileId: 720_000, sprites: %w[sailor], lines: [{ key: 1, kind: 'talk', text: 2, scene: { blocks: [say_.('b1', 3)] } }])
put.('eventPlacements/map012', klass: 'EventPlacements', id: 12, dbSymbol: 'map012', mapId: 12, csvFileId: 740_012, nextUid: 9, placements: [
       { uid: 1, x: 8, y: 3, direction: 4, who: '@sailor' }, { uid: 2, x: 12, y: 8, direction: 8, who: '@sailor', lines: [{ key: 1, kind: 'talk', text: 4, scene: { blocks: [say_.('b1', 5)] } }] }
     ])
capture { compile.call }
$game_data[:quests][:__undef__] = undefined_quest
World::Registry.reset!
$ground[13] = ['.' * 12, '.' * 12, '.' * 12, '..=.....#...', '.' * 12] + Array.new(5) { '.' * 12 }
$ground[13][1] = '........#...' # behind, in front and left of "cornered" there is no way: only to the right
$ground[13][2] = '.......#....'
$ground[14] = Array.new(13) { '#' * 13 }
$file_texts[600_000] = { 1 => 'The quay.', 2 => 'Yes', 3 => 'So it is.', 4 => 'Come.', 5 => 'No', 6 => 'The end.', 7 => 'It is me.' }
$file_texts[700_001] = { 0 => 'Lyra', 2 => 'Hello.', 3 => 'Listen.', 4 => 'They come.', 5 => 'Run.' }
$file_texts[720_000] = { 0 => 'Sailor', 2 => 'Ahoy.', 3 => 'A storm.' }
$file_texts[740_012] = { 4 => 'My ship.', 5 => 'It sank.' }

said = -> { $said.map { |text| text[/\A(?::\[.*?\]:)?(.*)\z/m, 1] } }
at = -> { [$game_map.map_id, $game_player.x, $game_player.y, $game_player.direction] }
# frames of the map with its interpreter
run = lambda do |frames = 60|
  $scene = Scene_Map.new unless $scene.is_a?(Scene_Map)
  capture do
    frames.times do
      $game_map.update
      $game_system.map_interpreter.update
      $scene.send(:update_map_logic)
      $scene.update
      next unless $game_temp.player_transferring

      $game_map.setup($game_temp.player_new_map_id)
      $game_player.moveto($game_temp.player_new_x, $game_temp.player_new_y)
      $game_temp.player_transferring = false
    end
  end
end
start_scene = lambda do |scene, facts = {}, **more|
  $said.clear
  $answers.clear
  $scene = nil
  begin_with.(facts: { 'time' => '12:00' }.merge(facts), scene: scene, **more)
end
trust_of = ->(who) { World::State.get(World::Registry.instance[4], who) }
on_map = ->(who) { World::ScenePlay.person_on_map(who) }

start_scene.({ name: 'quay', who: 'lyra', nextTo: 'lyra' })
check('Play this scene: in front of the person, face to face', at.call == [12, 20, 4, 8] && World::Checkpoints.problems.empty?)
run.call(World::ScenePlay::QUIET - 2)
check('... the map is seen first', said.call.empty? && World::ScenePlay.waiting?)
$answers = [0]
person = on_map.('lyra')
turned = nil
watch = Module.new { define_method(:unlock) { turned ||= direction if lock?; super() } }
person.singleton_class.prepend(watch)
run.call
check('... then it plays, by the ordinary rules; "this person" is them', said.call.first.start_with?('The quay.') && said.call[1..] == ['So it is.', 'Come.', 'The end.'] && trust_of.(:lyra) == 57)
check('... they look at the player while it lasts, and are free afterwards', turned == 2 && !person.lock? && !$game_system.map_interpreter.running?)
run.call(200)
check('... once', said.call.size == 4 && !World::ScenePlay.waiting?)

start_scene.({ name: 'quay', who: 'lyra', nextTo: 'lyra' }, { 'time' => '23:00' })
check('where they are follows from the story: her place at night, from the side she looks to', at.call == [12, 5, 3, 4])

start_scene.({ speaker: 'lyra', line: 2, who: 'lyra', nextTo: 'lyra' })
run.call
check('a line: its words, its Then, its scene, though its When does not hold', said.call == ['Listen.', 'They come.', 'Run.'] && trust_of.(:lyra) == 57 && $world.heard[:lyra].key?(2))
check('... counts as a talk, as in the game', $world.happened['character.talked:lyra'] == 1)
start_scene.({ speaker: 'lyra', line: 2, who: 'lyra', nextTo: 'lyra', from: 'b2' })
run.call
check('from a step: nothing before it, not the words of the line nor its Then', said.call == ['Run.'] && trust_of.(:lyra) == 50 && !$world.happened.key?('character.talked:lyra'))
start_scene.({ speaker: 'lyra', line: 3, who: 'lyra', nextTo: 'lyra', from: 'b4' })
run.call
check('from a step inside an answer of a scene the line names: on behind the question', said.call == ['Come.', 'The end.'])
start_scene.({ name: 'quay', who: 'lyra', nextTo: 'lyra', from: 'b2' })
$answers = [1]
run.call
check('from a question', said.call.first.include?('[Yes|No]') && said.call[1..] == ['The end.'])

start_scene.({ speaker: '@sailor', line: 1, who: 'map012#1', nextTo: 'map012#1' })
run.call
check('someone of a background type: beside the one that was picked', at.call == [12, 7, 3, 6] && said.call == ['Ahoy.', 'A storm.'])
start_scene.({ speaker: 'map012#2', line: 1, who: 'map012#2', nextTo: 'map012#2' })
run.call
check('someone placed with words of their own', at.call == [12, 12, 7, 2] && said.call == ['My ship.', 'It sank.'])
start_scene.({ speaker: '@sailor', line: 1, who: 'map012#2', nextTo: 'map012#2' })
run.call
check('... also says what all sailors say', said.call == ['Ahoy.', 'A storm.'])

start_scene.({ name: 'quay', who: 'clerk', nextTo: 'clerk' })
check('across a counter', at.call == [13, 2, 4, 8])
start_scene.({ name: 'quay', who: 'cornered', nextTo: 'cornered' })
check('a wall in front of them: the next free side', at.call == [13, 9, 2, 4])
start_scene.({ name: 'quay', who: 'walled', nextTo: 'walled' })
check('no free tile at all: still starts', at.call[0, 3] == [14, 6, 6])

start_scene.({ name: 'main', who: 'doran', nextTo: 'doran' })
check('someone who is not there at that moment: said, the player stands where they would be', $log.include?('doran is not here at this moment') && at.call == [12, 6, 7, 8])
run.call
check('... and "this person" is them all the same', said.call == ['It is me.'] && trust_of.(:doran) == 57)
start_scene.({ name: 'main', who: '', nextTo: '' }, {}, place: { map: 12, x: 15, y: 9, direction: 4 })
run.call
check('nobody: the place of the start, the main character of the scene', at.call == [12, 15, 9, 4] && said.call == ['It is me.'] && trust_of.(:doran) == 57)
start_scene.({ name: 'quay', who: 'lyra', nextTo: 'nobody' }, {}, place: { map: 12, x: 15, y: 9, direction: 4 })
check('someone without any place: said, the place of the start', $log.include?('nobody has no place on any map') && at.call == [12, 15, 9, 4])

dark = { id: 'x', kind: 'screen', do: 'dark', seconds: 2, wait: true }
start_scene.({ name: 'quay', who: 'lyra', nextTo: 'lyra', from: 'b5', before: { goTo: { map: 13, x: 6, y: 7, direction: 6, door: 0, spot: '' }, screen: dark, picture: { kind: 'picture', do: 'show', file: 'letter.png' }, music: { kind: 'sound', do: 'play', channel: 'bgm', file: 'sad', volume: 60, pitch: 90 } } })
check('what earlier steps left: the place, a dark screen and the picture are there at once, the music plays', at.call == [13, 6, 7, 6] && $game_screen.tones.last == [[-255, -255, -255, 0], 0] && $game_screen.pictures[48].calls.map { |call| call[0, 2] } == [[:show, 'letter']] && $game_system.played.last == [:bgm, 'sad'])
run.call(120)
check('... "this person" is on another map and still them; what the scene leaves is put away at its end', said.call == ['The end.'] && trust_of.(:lyra) == 57 && $game_screen.tones.last(2).any? { |tone, _| tone == [0, 0, 0, 0] } && !World::Scenes.untidy?)

start_scene.({ name: 'quay', who: 'lyra', nextTo: 'lyra' })
$game_temp.message_window_showing = true
waiting = run.call(World::ScenePlay::LONG + 5)
check('it waits for a quiet moment, and the console says so once', said.call.empty? && waiting.scan('the scene waits').size == 1)
$game_temp.message_window_showing = false
run.call
check('... then it plays', !said.call.empty?)

start_scene.({ name: 'gone', who: 'lyra', nextTo: 'lyra' })
text = run.call
check('a scene that does not exist is told and the game goes on', text.include?('scene gone does not exist') && !$game_system.map_interpreter.running? && !on_map.('lyra').lock?)
start_scene.({ speaker: 'lyra', line: 9, who: 'lyra', nextTo: 'lyra' })
check('... a line too', run.call.include?('lyra has no line 9'))
start_scene.({ name: 'main', who: 'lyra', nextTo: 'lyra', from: 'b77' })
text = run.call
check('... and a step: then the whole scene', text.include?('step b77 is not in the scene') && said.call == ['It is me.'])
start_scene.({ name: 'quay', who: 'lyra', nextTo: 'lyra' })
begin_with.(place: { map: 12, x: 15, y: 9 })
$said.clear
run.call(100)
check('the next ordinary start plays nothing', said.call.empty? && !World::ScenePlay.waiting?)

# From a step, with people and the camera where the steps before it left them (H5.1)
place_ = ->(x, y) { { kind: 'place', at: { map: 12, x: x, y: y, direction: 0, door: 0, spot: '' } } }
moved_ = [
  { id: 'b1', kind: 'walk', who: 'this', to: place_.(6, 8), pace: 'walk', look: { direction: 8 }, wait: false }, { id: 'b2', kind: 'person', do: 'appear', who: '+guard', to: { kind: 'person', who: 'this', side: 'front' }, direction: 0, seconds: 1 },
  { id: 'b3', kind: 'person', do: 'disappear', who: '@sailor', seconds: 0 }, { id: 'b4', kind: 'turn', who: 'player', look: { direction: 4 }, keep: false }, { id: 'b5', kind: 'camera', do: 'go', to: place_.(15, 8), seconds: 2, soft: true, wait: true }
]
scene_.('moved', 9, [*moved_, say_.('b6', 1)], cast: [{ key: 'guard', name: 'Guard', look: { picture: 'guard' } }])
capture { compile.call }
$game_data[:quests][:__undef__] = undefined_quest
World::Registry.reset!
start_scene.({ name: 'moved', who: 'lyra', nextTo: 'lyra', from: 'b6', before: { stage: moved_ } })
guard = -> { $game_map.events.each_value.find { |event| event.id >= World::Stage::EXTRA_ID } }
view = -> { [$game_map.display_x + Game_Player::CENTER_X, $game_map.display_y + Game_Player::CENTER_Y].map { |v| v.fdiv(128) } }
stands = -> { [on_map.('lyra')&.then { |one| [one.x, one.y, one.direction] }, guard.call&.then { |one| [one.x, one.y, one.direction] }, on_map.('@sailor')&.x, $game_player.direction, view.call] }
right = [[6, 8, 8], [6, 7, 2], 8, 4, [15.0, 8.0]] # the nearer sailor is gone
check('from a step: everyone, the player and the camera are where the steps before it left them', stands.call == right)
puts stands.call.inspect unless stands.call == right
run.call(World::ScenePlay::QUIET - 2)
check('... and stay so until it is their turn: nobody turns to the player, nobody goes home', stands.call == right)
text = run.call(200)
check('... the scene goes on from there and puts everything away', said.call == ['The quay.'] && !World::Stage.active? && view.call == [$game_player.x.to_f, $game_player.y.to_f] && !text.include?('[Scene]'))

# Somebody comes along with the player at that moment (H5.2)
start_scene.({ name: 'quay', who: 'lyra', nextTo: 'lyra' }, { 'with:lyra' => true }, place: { map: 13, x: 6, y: 7, direction: 8 })
lyra_ = on_map.('lyra')
check('a moment at which she comes along: she is behind the player, wherever that is, not at her place', at.call == [13, 6, 7, 8] && [lyra_.x, lyra_.y] == [6, 8] && World::Checkpoints.problems.empty? && World::Checkpoints.read('with:lyra') == true && World::Checkpoints.read('with:doran') == false)
check('... F9 writes it in the same words', World::Checkpoints.describe('x')[:taken][:facts]['with:lyra'] == true)
check('... it was not lived through: no signal', $world.happened.keys.none? { |key| key.start_with?('companion.') })
$answers = [0]
run.call
check('... the scene plays with her, and she comes along afterwards', said.call.first.start_with?('The quay.') && trust_of.(:lyra) == 57 && $game_player.follower.equal?(lyra_))
start_scene.({ name: 'moved', who: 'lyra', nextTo: 'lyra', from: 'b6', before: { stage: [{ id: 'b0', kind: 'effects', effects: [{ kind: 'companion', do: 'join' }] }] } })
lyra_ = on_map.('lyra')
check('from a step behind "comes along": she is with the player', $world.companions == [:lyra] && (lyra_.x - $game_player.x).abs + (lyra_.y - $game_player.y).abs <= 1 && $world.happened.keys.none? { |key| key.start_with?('companion.') })
start_scene.({ name: 'quay', who: 'lyra', nextTo: 'lyra' }, { 'with:nobody_at_all' => true })
check('somebody who does not exist: said', World::Checkpoints.problems.any? { |text| text.include?('there is no character nobody_at_all') })

# From a step behind "meanwhile": the other place is shown at once, without the player (H5.3d)
far_ = [
  { id: 'e1', kind: 'walk', who: 'this', to: place_.(6, 8), pace: 'walk', look: { direction: 8 }, wait: true },
  { id: 'e2', kind: 'elsewhere', do: 'show', to: { map: 13, x: 5, y: 5, direction: 0, door: 0, spot: '' }, seconds: 0.5, name: true },
  { id: 'e3', kind: 'walk', who: 'clerk', to: { kind: 'place', at: { map: 13, x: 4, y: 6, direction: 0, door: 0, spot: '' } }, pace: 'walk', look: nil, wait: true }
]
back_ = { id: 'e5', kind: 'elsewhere', do: 'back', to: nil, seconds: 0, name: false }
scene_.('far', 10, [*far_, say_.('e4', 1), back_, { id: 'e6', kind: 'turn', who: 'this', look: { who: 'player' }, keep: false }, say_.('e7', 6)])
capture { compile.call }
$game_data[:quests][:__undef__] = undefined_quest
World::Registry.reset!
start_scene.({ name: 'far', who: 'lyra', nextTo: 'lyra', from: 'e4', before: { stage: far_ } })
clerk = on_map.('clerk') || $game_map.events.each_value.find { |event| event.is_a?(World::PlacedEvent) && event.world_event.character == :clerk }
lyra_ = on_map.('lyra')
check('from a step behind "meanwhile": the other map, its people where the steps before left them, without the player', $game_map.map_id == 13 && [clerk.x, clerk.y] == [4, 6] && $game_player.transparent && view.call == [5.0, 5.0] && World::Checkpoints.problems.empty?)
check('... the visit that is counted is that of the player', $world.happened.keys.any? { |key| key.end_with?('map.entered:12') } && $world.happened.keys.none? { |key| key.end_with?('map.entered:13') } && World.map_id == 12)
run.call(World::ScenePlay::QUIET - 2)
check('... and it stays so until the scene goes on', $game_map.map_id == 13 && said.call.empty? && !lyra_.nil?)
text = run.call(200)
check('... it goes on there and comes back; "this person" is who it was, and free afterwards', said.call == ['The quay.', 'The end.'] && $game_map.map_id == 12 && on_map.('lyra').equal?(lyra_) && [lyra_.x, lyra_.y] == [6, 8] && !lyra_.lock? && !$game_player.transparent && !text.include?('[Scene] this'))
puts [said.call, $game_map.map_id, lyra_ && [lyra_.x, lyra_.y, lyra_.lock?], text.lines.grep(/Scene/)].inspect unless said.call == ['The quay.', 'The end.'] && !lyra_.lock?
start_scene.({ name: 'far', who: 'lyra', nextTo: 'lyra', from: 'e7', before: { stage: [*far_, back_] } })
check('... behind "back to the player": with them', $game_map.map_id == 12 && !$game_player.transparent && [on_map.('lyra').x, on_map.('lyra').y] == [6, 8] && !World.elsewhere?)
run.call(200)

# ---- what ▶ wrote in Studio (custom/tests/scenes/run.mjs) --------------------------------------------------------------------------------------------
from_studio = "#{ENV['VERDIA_EXPORT'] || '/tmp/verdia-studio-export'}-play"
if Dir.exist?(from_studio)
  FileUtils.mkdir_p('studio')
  Dir.chdir('studio')
  FileUtils.cp_r("#{from_studio}/Data", '.')
  capture { compile.call }
  $game_data[:quests][:__undef__] = undefined_quest
  World::Registry.reset!
  $ground[12] = ['#' * 40, '#' * 40] + Array.new(28) { '.' * 40 }
  $ground[13] = ['#' * 15, '#' * 15] + Array.new(10) { '.' * 15 }
  JSON.parse(File.read("#{from_studio}/texts.json")).each { |file, rows| $file_texts[file.to_i] = rows.each_with_index.to_h { |text, i| [i, text] } }
  JSON.parse(File.read("#{from_studio}/starts.json")).each_with_index do |entry, i|
    $said.clear
    $scene = nil
    begin_with.(entry['start'].transform_keys(&:to_sym))
    puts $log unless World::Checkpoints.problems.empty?
    here = at.call
    right = entry['beside'] ? here[0] == entry['beside'][0] && (here[1] - entry['beside'][1]).abs + (here[2] - entry['beside'][2]).abs == 1 : here[0, 3] == entry['at']
    right &&= $game_screen.tones.last == [[-255, -255, -255, 0], 0] if entry['dark']
    run.call(200)
    right &&= said.call == entry['said'].reject(&:empty?) && World::Checkpoints.problems.empty?
    check("Studio's ▶ #{i + 1}: the right place, then the scene (#{entry['start']['scene'].values_at('name', 'speaker').compact.first})", right)
    puts([here, said.call].inspect) unless right
  end
else
  puts 'SKIP Studio -> game: a scene that is played (run custom/tests/scenes/run.mjs first)'
end

Dir.chdir(back_to)
capture { compile.call }
World::Registry.reset!
$ground[12] = Array.new(16) { '.' * 30 }
$ground[13] = Array.new(10) { '.' * 12 }
