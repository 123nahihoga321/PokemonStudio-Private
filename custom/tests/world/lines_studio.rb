# Loaded at the end of world_quests_test.rb (which has the real quest engine): plays the H1 playtest exactly as Studio saved
# it (custom/tests/render/lines_entry.tsx), then checks that the game and Studio's Why? panel keep the same lines in 400
# random situations.
if ARGV[3] && Dir.exist?("#{ARGV[3]}-lines")
  Dir.chdir("#{ARGV[3]}-lines")
  Studio2PSDK.instance_variable_set(:@data, { creatures__id: [], items__id: [], moves__id: [], natures__id: [] })
  log = capture { Studio2PSDK.convert }
  $game_data = Marshal.load(File.binread('Data/Studio/psdk.dat'))
  Dir['Data/Text/Dialogs/*.csv'].each do |file|
    require 'csv'
    $file_texts[File.basename(file, '.csv').to_i] = CSV.read(file).drop(1).each_with_index.to_h { |row, i| [i, row[0].to_s] }
  end
  [World::Registry, World::Events, World::Memory, World::Lines].each(&:reset!)
  new_game
  check('Studio -> game: characters, background types and lines compile without a problem', !log.include?('line ') &&
        $game_data[:world_characters][:tomas].lines.size == 7 && $game_data[:world_character_types][:old_villager].lines.size == 5)
  sw = { 'morning' => 13, 'day' => 11, 'evening' => 14, 'night' => 12 }
  period = ->(word) { sw.each { |name, id| $game_switches[id] = name == word } }
  module Yuki; module Sw; TJN_DayTime = 11; TJN_NightTime = 12; TJN_MorningTime = 13; TJN_SunsetTime = 14; end; end unless Yuki::Sw.const_defined?(:TJN_MorningTime)
  period.('day')
  capture { $game_map.setup(3) }
  tomas, villager, other = $game_map.events.values.select { |e| e.is_a?(World::PlacedEvent) }.sort_by(&:id)
  talk = lambda do |npc, *answers|
    $said.clear
    $answers.push(*answers)
    capture { npc.start; 60.times { $game_system.map_interpreter.update; $game_map.events.each_value(&:update) } }
    $said.map { |text| text[/\A(?::\[.*?\]:)?(.*)\z/m, 1] }
  end
  said = talk.(villager) + talk.(villager)
  check('Studio -> game: the villager: small talk takes turns, the bridge line in two boxes, the sprite of its type',
        said.sort == ['Nice weather.', 'Sad, really.', 'That bridge has been broken for weeks.'] && villager.character_name == 'old_a')
  set_state('verdale.bridge_repaired', true)
  period.('morning')
  check('Studio -> game: greeting, then the news', talk.(other) == ['Morning!', 'Thanks to you the bridge is fixed!'])
  check('Studio -> game: the other villager does not repeat the news; the news was heard: the others take their turn, in the next wording', talk.(villager) == ['Not a cloud today.'])
  period.('day')
  check('Studio -> game: Tomas, three talks', 3.times.map { talk.(tomas) }.uniq == [["Fish aren't biting today."]])
  check('Studio -> game: the fourth talk of the day', talk.(tomas) == ['You again? Must like fishing.'])
  capture { World::Signals.emit(:'battle.won', :coral) }
  check('Studio -> game: beat Coral, not said this round, then once', talk.(tomas) == ['You beat Coral? Impressive.'] &&
        ["Fish aren't biting today.", 'You again? Must like fishing.'].include?(talk.(tomas).first))
  id = data_quest(:old_rod).id
  apply(id, 'start')
  said = talk.(tomas, 0)
  check('Studio -> game: the stage\'s line plays its scene; Yes moves the quest on', said == ['Lost my old rod.', 'Will you look for it? [Yes|No]'] && quest_stage(:old_rod) == :find)
  check('Studio -> game: the next stage\'s line, once per visit', talk.(tomas) == ['Did you find my rod?'] && talk.(tomas) != ['Did you find my rod?'])
  apply(id, 'finish', 'returned')
  check('Studio -> game: the ending\'s line', quest_ending(:old_rod) == :returned && talk.(tomas) == ["How's the old rod?"])
  copy = Marshal.load(Marshal.dump($world))
  check('Studio -> game: what was heard survives a save', copy.heard[:tomas] == $world.heard[:tomas] && copy.last_said == $world.last_said && copy.rounds == $world.rounds && !copy.heard[:tomas].empty?)

  # ---- the same choice in Studio and in the game ---------------------------------------------------------------------------
  class ParityEnv
    attr_accessor :weather
    def rain? = @weather == 'rain'
    def sunny? = @weather == 'sun'
    def fog? = @weather == 'fog'
  end
  $env = ParityEnv.new
  keep = [$actors, PFM.game_state.money]
  differences = []
  cases = JSON.parse(File.read('parity.json'))
  cases.each_with_index do |test, number|
    new_game
    $world.day = 5
    $world.happened['time.day'] = 1
    $world.times['time.day'] = [1, 10, 5, 5]
    $env.weather = ''
    $game_map.map_id = 99
    test['situation'].sort_by { |id, _| id.count(':') }.each do |id, value| # facts (H4.3): first what the player makes of one
      kind, uid, about, who = id.split(':', 4)
      next unless kind == 'fact'

      entry = World::Registry.instance[uid.to_i]
      about ? World::Facts.put_about(entry, about, who == 'this' ? :someone : who.to_sym, value) : World::Facts.put(entry, value.to_sym)
    end
    test['situation'].each do |fact, value|
      kind, a, b = fact.split(':', 3)
      case kind
      when 'state' then a == '2' ? set_state('verdale.gifts', value, :someone) : set_state({ '1' => 'verdale.bridge_repaired', '3' => 'verdale.mood', '4' => 'verdale.coins', '60' => 'zz_parity.debt' }[a], value)
      when 'item' then value.positive? && $bag.add_item(:potion, value)
      when 'pokemon' then $actors = value ? [Struct.new(:db_symbol, :form).new(:pikachu, 0)] : []
      when 'money' then PFM.game_state.money = value
      when 'time' # the time of day follows from the hour (H3.2b)
        hour, minute = value.split(':').map(&:to_i)
        $game_variables[Yuki::Var::TJN_Hour] = hour
        $game_variables[Yuki::Var::TJN_Min] = minute
        period.(hour >= 22 || hour < 7 ? 'night' : hour < 11 ? 'morning' : hour < 19 ? 'day' : 'evening')
      when 'weekday' then $game_variables[Yuki::Var::TJN_WDay] = value == '0' ? 7 : value.to_i
      when 'weather' then $env.weather = value
      when 'map' then $game_map.map_id = value.empty? ? 99 : value.to_i
      when 'quest'
        where, word = value.split(':')
        $quests.define_singleton_method(:verdia_unlocked?) { |_| where != 'locked' }
        capture do
          apply(id, 'start') unless %w[locked available].include?(where)
          apply(id, 'stage', word) if where == 'stage'
          apply(id, 'fail') if where == 'failed'
          apply(id, 'finish', word) if %w[ending rewarded].include?(where)
        end
        $quests.finished_quest(id)&.data_set(:earnings_distributed, where == 'rewarded')
      when 'memory'
        key = fact.sub('memory:', '')
        today = key.end_with?('|0 days')
        key = key.sub('|0 days', '')
        ever = test['situation'].fetch("memory:#{key}", value)
        next if today && value.zero? && ever.zero?
        next if ever.zero?

        now = today ? value : test['situation'].fetch("memory:#{key}|0 days", 0)
        $world.happened[key] = ever
        $world.times[key] = [1, 20, 0, now.positive? ? 5 : 4]
        $world.notes["#{key}|time.day"] = ever - now
      end
    end
    World::Lines.reset!
    # one source: anyone; two: a person placed on the map with their own words, then their type's
    sources = test['sources'].each_with_index.map do |source, index|
      key = %i[someone everyone][index]
      speaker = if test['sources'].size == 2 && index.zero? then Studio::PlacedPerson.new(:someone, 700_001, :everyone, true)
                else Studio::CharacterType.new(1, key, 700_001, [], 0, nil, 3)
                end
      speaker.define_singleton_method(:speaker_key) { key }
      World::LinesCompiler.attach(speaker, { 'lines' => source['lines'] }, nil)
      source['heard'].each { |line, mark| ($world.heard[key] ||= {})[line.to_i] = mark == 'today' ? 5 : 4 }
      $world.rounds[key] = source['round'].to_h { |line| [line, true] }
      World::Lines.visit[key] = source['visit'].to_h { |line| [line, true] }
      speaker
    end
    speaker = sources.first
    speaker.define_singleton_method(:sources) { sources } if sources.size == 2
    $world.last_said[:someone] = test['last']['from'].zero? ? test['last']['key'] : "@#{test['last']['key']}" if test['last']
    why = []
    best, new_round = World::Lines.candidates(speaker, :talk, World::Context.new(nil, nil, nil, :someone), why)
    left = best.map(&:key)
    from = sources.index { |source| source.lines.any? { |line| line.equal?(best.first) } } || 0
    explained = sources.each_with_index.all? do |source, index| # every other line has its reason
      reasons = why.filter_map { |reason| reason[index.zero? ? /\A#(\d+)/ : /\Ashared #(\d+)/, 1]&.to_i }
      ((index == from ? left : []) + reasons).sort == source.lines.map(&:key).sort
    end
    differences << "#{number}: Studio #{test['from']} #{test['best']} #{test['newRound']}, game #{from} #{left} #{new_round} #{why.join(' | ')} #{JSON.generate(test)}" unless left.sort == test['best'].sort && new_round == test['newRound'] && explained && (left.empty? || from == test['from'])
  end
  $actors, PFM.game_state.money = keep
  sizes = cases.map { |test| test['best'].size }
  check("Why? and the game keep the same lines in #{cases.size} random situations (#{sizes.count(0)} with nothing to say, #{sizes.count { |n| n > 1 }} with a random pick)", differences.empty?)
  puts differences.first(3)
else
  puts 'SKIP Studio -> game lines (run custom/tests/render/run.sh first)'
end
