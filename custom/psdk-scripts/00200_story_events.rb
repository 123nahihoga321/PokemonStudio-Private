# Runs events made in Studio's "Story events" page. Put this file in your project's scripts folder.
require 'json'

module StoryEvents
  ROUTE = { 'down' => 1, 'left' => 2, 'right' => 3, 'up' => 4, 'random' => 9, 'toward_player' => 10, 'jump' => 14,
            'wait' => 15, 'speed' => 29, 'through_on' => 37, 'through_off' => 38, 'face_down' => 16, 'face_left' => 17, 'face_right' => 18, 'face_up' => 19, 'face_player' => 25 }
  module_function

  def data
    JSON.parse(File.read('Data/story_events.json', encoding: 'utf-8'))
  end

  def compile(id)
    doc = data
    steps = doc['events'][id] or raise "Story event '#{id}' not found (did you save in Studio?)"
    list = []
    build(steps, 0, list, doc['values'])
    list << command(0, 0, [])
  end

  TRIGGERS = { 'talk' => 0, 'touch' => 1, 'auto' => 3, 'parallel' => 4 }
  DIRECTIONS = { 'down' => 2, 'left' => 4, 'right' => 6, 'up' => 8 }

  # Creates the NPCs placed in Studio (NPC placement tab) on the map that was just loaded
  def spawn_npcs(map)
    placed = data['npcs'] || {}
    list = placed[map.map_id.to_s].to_a
    puts "[StoryEvents] map #{map.map_id}: #{list.size} NPC(s) placed (NPCs are saved for maps: #{placed.keys.join(', ')})"
    list.each do |n|
      rule = n['schedule'].to_a.empty? ? {} : n['schedule'].find { |candidate| rule_ok?(candidate) }
      next unless rule # a daily routine exists, but none of its rules fit right now

      n = n.merge('x' => rule['x'].to_s.empty? ? n['x'] : rule['x'], 'y' => rule['y'].to_s.empty? ? n['y'] : rule['y'],
                  'dir' => rule['dir'].to_s.empty? ? n['dir'] : rule['dir'])
      event = RPG::Event.new
      event.id = n['id'].to_i
      event.name = n['name'].to_s
      event.x = n['x'].to_i
      event.y = n['y'].to_i
      event.offset_x = 0
      event.offset_y = 0
      event.pages = [npc_page(n)]
      map.events[event.id] = Game_Event.new(map.map_id, event)
    end
  rescue StandardError => e
    message = "Story NPCs could not be placed: #{e.class}: #{e.message}"
    defined?(log_error) ? log_error(message) : warn(message)
  end

  # PSDK's RPG classes have no constructors: every field is set by hand
  def command(code, indent, params)
    result = RPG::EventCommand.new
    result.code = code
    result.indent = indent
    result.parameters = params
    result
  end

  def npc_page(n)
    condition = RPG::Event::Page::Condition.new
    %i[switch1_valid switch2_valid variable_valid self_switch_valid].each do |flag|
      condition.send("#{flag}=", false) if condition.respond_to?("#{flag}=")
    end
    graphic = RPG::Event::Page::Graphic.new
    graphic.tile_id = 0
    graphic.character_name = n['graphic'].to_s
    graphic.character_hue = 0
    graphic.direction = DIRECTIONS.fetch(n['dir'], 2)
    graphic.pattern = 0
    graphic.opacity = 255
    graphic.blend_type = 0
    page = RPG::Event::Page.new
    page.condition = condition
    page.graphic = graphic
    kind = %w[stand wander approach patrol].index(n['behaviour'].to_s) || 0
    page.move_type = kind # PSDK/RMXP native: 0 fixed, 1 random, 2 approach, 3 custom route
    page.move_speed = (n['speed'] || 3).to_i.clamp(1, 6)
    page.move_frequency = 3
    page.move_route = kind == 3 ? route(n['route'], true) : RPG::MoveRoute.new
    page.walk_anime = true
    page.step_anime = false
    page.direction_fix = false
    page.through = false
    page.always_on_top = false
    page.trigger = TRIGGERS.fetch(n['trigger'], 0)
    page.list = [command(355, 0, ["studio_event(#{n['event'].to_s.inspect})"]), command(0, 0, [])]
    page
  end

  # Minutes since midnight on the game clock (or the real clock when PSDK uses real time)
  def minute_of_day
    if $game_switches[Yuki::Sw::TJN_RealTime]
      now = Time.new
      return now.hour * 60 + now.min
    end
    $game_variables[Yuki::Var::TJN_Hour] * 60 + $game_variables[Yuki::Var::TJN_Min]
  end

  def time_in?(text)
    from, to = text.to_s.split('-').map { |t| t.split(':')[0].to_i * 60 + t.split(':')[1].to_i }
    now = minute_of_day
    from ||= 0
    to ||= 1440
    from <= to ? (now >= from && now < to) : (now >= from || now < to)
  end

  # One line of an NPC's "daily routine & story changes"
  def rule_ok?(rule)
    return false unless rule['time'].to_s.empty? || time_in?(rule['time'])

    flag = rule['flag'].to_s
    return false unless flag.empty? || ((id = data['values'][flag]) && $game_switches[id])

    quest = rule['quest'].to_s
    quest.empty? || $quests.finished?(quest_id(quest))
  end

  # Debug mode only: log which steps run and which way each condition went
  def trace?
    defined?(debug?) ? debug? : false
  end

  def trace_label(s)
    detail = s.reject { |k, v| %w[t closed then else options stages steps uid].include?(k) || v.to_s.empty? }
    "#{s['t']} #{detail.map { |k, v| "#{k}=#{v}" }.join(' ')}"[0, 90].strip
  end

  def cond_label(s)
    [s['kind'], s['name'], s['state'], (s['n'] unless s['n'].to_s.empty?)].compact.join(' ')
  end

  # Data/story_debug.json (written by Studio's Playtest tab): start the game in a chosen story state
  def apply_debug_state
    return if @debug_state_applied || !trace?
    return unless $game_switches && $game_variables && $bag && $pokemon_party

    file = 'Data/story_debug.json'
    return unless File.exist?(file)

    @debug_state_applied = true
    state = JSON.parse(File.read(file, encoding: 'utf-8'))
    return unless state['enabled']

    ids = data['values'] || {}
    (state['flags'] || {}).each { |name, on| $game_switches[ids[name]] = on if ids[name] }
    (state['values'] || {}).each { |name, number| $game_variables[ids[name]] = number.to_i if ids[name] }
    $pokemon_party.add_money(state['money'].to_i) unless state['money'].to_i.zero?
    (state['items'] || []).each { |item| $bag.add_item(item['id'].to_sym, [item['n'].to_i, 1].max) unless item['id'].to_s.empty? }
    puts '[StoryEvents] debug start state applied'
  rescue StandardError => e
    warn "[StoryEvents] debug state failed: #{e.class}: #{e.message}"
  end

  # Quest outcomes (Studio > Story events > Quest outcomes): effects applied when a quest starts, finishes or fails.
  # They run without dialogue, so they are limited to changes in the world's state.
  def quest_outcomes(symbol, phase)
    return if defined?(::World::Quests) && ::World::Quests.outcomes?(symbol) # moved to Database > Quests (milestone 4): never both

    effects = ((data['quests'] || {})[symbol.to_s] || {})[phase].to_a
    apply_effects(effects, "quest #{symbol} #{phase}") unless effects.empty?
  rescue StandardError => e
    warn "[StoryEvents] quest outcome failed: #{e.class}: #{e.message}"
  end

  def apply_effects(steps, label)
    values = data['values'] || {}
    steps.each do |s|
      n = s['n'].to_i
      case s['t']
      when 'flag' then (id = values[s['name']]) && ($game_switches[id] = s['on'] != 'off')
      when 'value' then change_variable(values[s['name']], n, (s['mode'] || 1).to_i)
      when 'relate' then change_variable(values["rel_#{slug(s['who'])}_#{s['attr']}"], n, 1)
      when 'faction' then change_variable(values["fac_#{slug(s['who'])}"], n, 1)
      when 'item' then $bag.add_item(s['id'].to_sym, [n, 1].max)
      when 'takeitem' then $bag.remove_item(s['id'].to_sym, [n, 1].max)
      when 'money' then $pokemon_party.add_money(n)
      when 'heal' then $actors.each(&:fully_heal)
      end
      puts "[Story] #{label}: #{trace_label(s)}" if trace?
    end
  end

  def change_variable(id, amount, mode)
    return unless id

    $game_variables[id] = mode.zero? ? amount : $game_variables[id] + amount
  end

  def held
    @held ||= {}
  end

  def fill(text, values)
    text.to_s.gsub(/\{(\w+)\}/) { values[Regexp.last_match(1)] ? "\\v[#{values[Regexp.last_match(1)]}]" : Regexp.last_match(0) }
  end

  # "Talk in stages": the first stage whose condition is true plays. A stage whose kind is "always" is the default.
  def stages(s, depth, list, values)
    chain = s['stages'].reverse.inject([]) do |otherwise, stage|
      cond = stage['cond'] || {}
      if cond['kind'].to_s.empty? || cond['kind'] == 'always'
        stage['steps']
      else
        [cond.merge('t' => 'if', 'then' => stage['steps'], 'else' => otherwise)]
      end
    end
    build(chain, depth, list, values)
  end

  def slug(text)
    text.to_s.strip.downcase.gsub(/\W+/, '_')
  end

  def who(text)
    { 'player' => -1, 'this' => 0, '' => 0 }.fetch(text.to_s) { text.to_i }
  end

  def build(steps, depth, list, values)
    add = ->(code, *args) { list << command(code, depth, args) }
    steps.each do |s|
      n = s['n'].to_i
      cmp = (s['cmp'] || 1).to_i
      sym = s['id'].to_s.to_sym
      add.(355, "story_log(#{trace_label(s).inspect})") if trace? && !%w[if stages once tracelog].include?(s['t'])
      case s['t']
      when 'dialogue'
        speaker = ''
        s['text'].to_s.split(/\n\s*\n/).map(&:strip).reject(&:empty?).each do |box|
          if (m = box.match(/\A([^\n:]{1,30}):\s*/))
            speaker = m[1].strip.casecmp?('narrator') ? '' : m[1].strip
            box = m.post_match
          end
          text = fill(box, values)
          add.(101, speaker.empty? ? text : "#{speaker}: #{text}")
        end
      when 'say'
        text = fill(s['text'], values)
        add.(101, s['speaker'].to_s.empty? ? text : "#{s['speaker']}: #{text}")
      when 'choice'
        unless s['prompt'].to_s.empty?
          prompt = fill(s['prompt'], values)
          add.(101, s['speaker'].to_s.empty? ? prompt : "#{s['speaker']}: #{prompt}")
        end
        add.(102, s['options'].map { |o| o['label'] }, 0)
        s['options'].each_with_index do |o, i|
          add.(402, i, o['label'])
          build(o['steps'], depth + 1, list, values)
        end
        add.(404)
      when 'if'
        case s['kind']
        when 'flag' then add.(111, 0, values[s['name']], 0)
        when 'value' then add.(111, 1, values[s['name']], 0, n, cmp)
        when 'quest' then add.(111, 12, "StoryEvents.quest_state?(#{quest_id(s['name'])}, '#{s['state']}')")
        when 'objective' then add.(111, 12, "StoryEvents.objective_done?(#{quest_id(s['name'])}, #{n})")
        when 'quest_done' then add.(111, 12, "$quests.finished?(#{quest_id(s['name'])})")
        when 'time'
          from, to = s['name'].to_s.split('-').map { |t| t.split(':')[0].to_i * 60 + t.split(':')[1].to_i }
          from ||= 0
          to ||= 1440
          add.(111, 12, from <= to ? "(current_time % 1440) >= #{from} && (current_time % 1440) < #{to}" : "(current_time % 1440) >= #{from} || (current_time % 1440) < #{to}")
        when 'relation' then add.(111, 1, values["rel_#{slug(s['name'])}"], 0, n, cmp)
        when 'faction' then add.(111, 1, values["fac_#{slug(s['name'])}"], 0, n, cmp)
        when 'quest_active' then add.(111, 12, "$quests.active_quests.key?(#{quest_id(s['name'])})")
        when 'quest_failed' then add.(111, 12, "$quests.failed?(#{quest_id(s['name'])})")
        when 'flag_off' then add.(111, 0, values[s['name']], 1)
        when 'chance' then add.(111, 12, "rand(100) < #{n}")
        when 'has_item' then add.(111, 12, "$bag.contain_item?(#{s['name'].to_s.to_sym.inspect}, #{[n, 1].max})")
        when 'money' then add.(111, 12, "$pokemon_party.money >= #{n}")
        when 'has_pokemon' then add.(111, 12, "$actors.any? { |pk| pk.db_symbol == #{s['name'].to_s.to_sym.inspect} }")
        when 'beaten' then add.(111, 12, "get_self_switch('B')")
        else add.(111, 12, s['name'])
        end
        yes_steps, no_steps = s['invert'] == 'yes' ? [s['else'], s['then']] : [s['then'], s['else']]
        if trace?
          label = cond_label(s)
          note = s['invert'] == 'yes' ? ' [NOT box checked, lanes swapped]' : ''
          yes_steps = [{ 't' => 'tracelog', 'text' => "condition #{label} = TRUE#{note}" }] + yes_steps
          no_steps = [{ 't' => 'tracelog', 'text' => "condition #{label} = FALSE#{note}" }] + no_steps
        end
        build(yes_steps, depth + 1, list, values)
        add.(411)
        build(no_steps, depth + 1, list, values)
        add.(412)
      when 'move'
        move(s, add)
      when 'relate' then add.(122, values["rel_#{slug(s['who'])}_#{s['attr']}"], values["rel_#{slug(s['who'])}_#{s['attr']}"], 1, 0, n)
      when 'faction' then add.(122, values["fac_#{slug(s['who'])}"], values["fac_#{slug(s['who'])}"], 1, 0, n)
      when 'once'
        add.(111, 0, values["once_#{s['uid']}"], 0)
        add.(411)
        build(s['steps'] + [{ 't' => 'flag', 'name' => "once_#{s['uid']}", 'on' => 'on' }], depth + 1, list, values)
        add.(412)
      when 'takeitem' then add.(355, "$bag.remove_item(#{sym.inspect}, #{[n, 1].max})")
      when 'money' then add.(355, "$pokemon_party.add_money(#{n})")
      when 'heal' then add.(355, '$actors.each(&:fully_heal)')
      when 'tracelog' then add.(355, "story_log(#{s['text'].inspect})")
      when 'stop' then add.(115)
      when 'stages' then stages(s, depth, list, values)
      when 'objective' then add.(355, "$quests.complete_custom_objective(#{quest_id(s['id'])}, #{n}); $quests.check_up_signal")
      when 'sprite' then add.(355, "ge#{who(s['who']).zero? ? '' : "(#{who(s['who'])})"}.set_appearance(#{s['name'].to_s.inspect})")
      when 'wait' then add.(106, n)
      when 'warp' then add.(201, 0, s['map'].to_i, s['x'].to_i, s['y'].to_i, 0, 0)
      when 'fade'
        v = s['mode'] == 'out' ? -255 : 0
        add.(223, Tone.new(v, v, v, 0), 20)
        add.(106, 20)
      when 'shake' then add.(225, 5, 5, 20)
      when 'sound' then add.(250, RPG::AudioFile.new(s['name'], 100, 100))
      when 'music' then add.(241, RPG::AudioFile.new(s['name'], 100, 100))
      when 'flag' then add.(121, values[s['name']], values[s['name']], s['on'] == 'on' ? 0 : 1)
      when 'value' then add.(122, values[s['name']], values[s['name']], (s['mode'] || 1).to_i, 0, n)
      when 'quest' then add.(355, "quest_step(#{quest_id(s['id'])}, '#{s['action']}', #{n})")
      when 'item' then add.(355, "add_item(#{sym.inspect}, true, count: #{[n, 1].max})")
      when 'pokemon' then add.(355, "add_pokemon(#{sym.inspect}, #{[n, 1].max})")
      when 'wild' then add.(355, "call_battle_wild(#{sym.inspect}, #{[n, 1].max})")
      when 'trainer' then add.(355, "start_trainer_battle(#{s['id'].to_i})")
      when 'emote'
        lift = s['lift'].to_s.empty? ? 16 : s['lift'].to_i
        add.(355, "emotion(:#{s['type']}, #{who(s['who'])}, 34, oy_offset: #{lift})")
      when 'camera'
        target = who(s['who'])
        secs = [s['seconds'].to_f, 0.5].max
        add.(355, target == -1 ? "move_camera_to_tiles($game_player.x, $game_player.y, #{secs})" : "move_camera_to_event(#{target.zero? ? '@event_id' : target}, #{secs})")
      when 'walk' then add.(355, "fast_travel(#{s['x'].to_i}, #{s['y'].to_i}, 3)")
      when 'shop' then add.(355, "open_shop(#{s['items'].to_s.split(',').map { |i| i.strip.to_sym }.inspect})")
      when 'waitmove' then add.(210)
      when 'picture' then add.(231, 1, s['name'].to_s, 0, 0, s['x'].to_i, s['y'].to_i, 100, 100, 255, 0)
      when 'unpicture' then add.(235, 1)
      when 'flash' then add.(224, Color.new(255, 255, 255, 255), 10)
      when 'remove' then add.(355, 'delete_this_event_forever')
      when 'call' then add.(355, "studio_event(#{s['id'].to_s.inspect})")
      when 'script' then add.(355, s['text'].to_s)
      end
    end
  end

  def route(text, repeat)
    moves = text.to_s.split(',').flat_map do |part|
      word, times = part.split
      code = ROUTE[word] or next []
      n = [times.to_i, 1].max
      case code
      when 15, 29 then [RPG::MoveCommand.new(code, [n])]
      when 14 then [RPG::MoveCommand.new(14, [0, 0])]
      else Array.new(n) { RPG::MoveCommand.new(code) }
      end
    end
    result = RPG::MoveRoute.new
    result.repeat = repeat
    result.skippable = true
    result.list = moves + [RPG::MoveCommand.new(0)]
    result
  end

  def move(s, add)
    target = who(s['who'])
    return add.(355, "patrol(#{target}, #{s['route'].to_s.inspect})") if s['loop'] == 'repeat'

    add.(209, target, route(s['route'], false))
    add.(210) unless s['after'] == 'continue'
  end

  def quest(symbol)
    JSON.parse(File.read("Data/Studio/quests/#{symbol}.json", encoding: 'utf-8'))
  end

  def quest_id(symbol)
    quest(symbol)['id']
  end

  # Quest state as the editor names it (quest conditions, "Talk in stages")
  def quest_state?(id, state)
    case state.to_s
    when 'available' then quest_state?(id, 'not_started') && unlocked?(id)
    when 'not_started' then !$quests.active_quest(id) && !$quests.finished?(id) && !$quests.failed?(id)
    when 'active' then !$quests.active_quest(id).nil? && !$quests.finished?(id) && !$quests.failed?(id)
    when 'finished' then $quests.finished?(id)
    when 'unrewarded' then $quests.finished?(id) && !$quests.earnings_got?(id)
    when 'rewarded' then $quests.earnings_got?(id)
    when 'failed' then $quests.failed?(id)
    else false
    end
  end

  # Uses the quest's own objective check, so it agrees with the quest journal
  def objective_done?(id, index)
    return true if $quests.finished?(id)

    quest = $quests.active_quest(id)
    objective = data_quest(id).objectives[index.to_i]
    return false unless quest && objective

    quest.send(objective.objective_method_name, *objective.objective_method_args) ? true : false
  end

  # Marks one objective as done whatever its type, writing the same progress data PSDK itself keeps
  def complete_objective(id, index)
    quest = $quests.active_quest(id)
    objective = quest && data_quest(id).objectives[index.to_i]
    unless objective
      puts "[Story] objective #{index.to_i + 1} of quest #{id} not completed: quest not in progress" if trace?
      return false
    end

    args = objective.objective_method_args
    case objective.objective_method_name
    when :objective_speak_to then quest.data_set(:spoken, args[0], true)
    when :objective_beat_npc then quest.data_set(:npc_beaten, args[0], args[2].to_i)
    when :objective_obtain_item then quest.data_set(:obtained_items, args[0], args[1].to_i)
    when :objective_see_pokemon then quest.data_set(:pokemon_seen, args[0], true)
    when :objective_beat_pokemon then quest.data_set(:pokemon_beaten, args[0], args[1].to_i)
    when :objective_catch_pokemon then quest.data_set(:pokemon_caught, args[0], args[1].to_i)
    when :objective_obtain_egg then quest.data_set(:obtained_eggs, args[0].to_i)
    when :objective_hatch_egg then quest.data_set(:hatched_eggs, args[0], args[1].to_i)
    when :objective_custom then quest.data_set(:custom_objectives, args[0], true)
    when :objective_verdia then return $quests.verdia_complete_objective(id, index.to_i) # milestone 4: tracks itself
    else return false
    end
    $quests.show_goal(id, index.to_i)
    $quests.check_quest(id)
    true
  end

  # Finishes a quest now, through PSDK's own finish signal (banner, journal, quest outcomes)
  def finish_quest(id)
    return false unless $quests.active_quest(id)

    $quests.signal[:finish] << id unless $quests.signal[:finish].include?(id)
    true
  end

  # Quest graph rule: every required quest must be finished first
  def unlocked?(id)
    all = Dir['Data/Studio/quests/*.json'].map { |f| JSON.parse(File.read(f, encoding: 'utf-8')) }
    wanted = all.find { |q| q['id'] == id }
    (wanted && wanted['requires'] || []).all? { |symbol| $quests.finished?(quest_id(symbol)) }
  end
end

class Interpreter
  def studio_event(id)
    list = StoryEvents.compile(id)
    key = [@map_id, @event_id]
    unless StoryEvents.held[key]
      # pause this NPC's patrol until the outermost event ends
      StoryEvents.held[key] = true
      character = get_character(0)
      character.force_move_route(StoryEvents.route('face_player', false)) if character&.move_route_forcing
      list.insert(-2, StoryEvents.command(355, 0, ['release_hold']))
    end
    @child_interpreter = Interpreter.new(@depth + 1)
    @child_interpreter.setup(list, @event_id)
    true
  end

  def release_hold
    StoryEvents.held.delete([@map_id, @event_id])
    true
  end

  # Starts a repeating route only if the character is not already on one
  def patrol(who, text)
    return true if StoryEvents.held[[@map_id, who.zero? ? @event_id : who]]

    character = get_character(who)
    character.force_move_route(StoryEvents.route(text, true)) if character && !character.move_route_forcing
    true
  end

  def story_log(text)
    puts "[Story map #{@map_id} event #{@event_id}] #{text}"
    true
  end

  def quest_step(id, action, index = 0)
    case action
    when 'start'
      $quests.start(id) if StoryEvents.unlocked?(id)
    when 'objective' then StoryEvents.complete_objective(id, index)
    when 'reveal' then $quests.show_goal(id, index)
    when 'finish' then StoryEvents.finish_quest(id)
    when 'fail' then $quests.fail_quest(id)
    else $quests.get_earnings(id)
    end
    $quests.check_up_signal
    true
  end
end

class Game_Map
  alias_method :story_events_setup, :setup
  def setup(map_id)
    story_events_setup(map_id)
    StoryEvents.spawn_npcs(self)
    StoryEvents.apply_debug_state
  end
end

# Apply quest outcomes right after PSDK processes a quest start/finish/fail signal
if defined?(PFM::Quests) && PFM::Quests.method_defined?(:check_up_signal)
  module PFM
    class Quests
      unless method_defined?(:story_check_up_signal)
        alias_method :story_check_up_signal, :check_up_signal
        def check_up_signal
          pending = { 'start' => @signal[:start].dup, 'finish' => @signal[:finish].dup, 'fail' => @signal[:failed].dup }
          story_check_up_signal
          return unless @signal.values.all?(&:empty?) # PSDK keeps the signals while no map is shown

          pending.each { |phase, ids| ids.each { |id| StoryEvents.quest_outcomes(data_quest(id).db_symbol, phase) } }
        end
      end
    end
  end
else
  warn '[StoryEvents] PFM::Quests not found: quest outcomes are disabled'
end

puts '[StoryEvents] script loaded'
