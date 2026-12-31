# Loads the parts of the PSDK fork the world tests need, from the real script files.
# Usage: PsdkLoader.load(<PSDK scripts folder>)
require 'json'

module Boolean; end # from PSDK's game loader (tools/GameLoader/31_ruby_dependencies.rb), used by Studio2PSDK
[TrueClass, FalseClass].each { |klass| klass.include(Boolean) }

# The game runs Ruby 3.0: what came later must not work here either, or a test passes and the game stops (H5.4, Fiber#alive?)
warn "Tested with Ruby #{RUBY_VERSION}; the game runs 3.0" unless RUBY_VERSION.start_with?('3.0')
Fiber.undef_method(:alive?) if Fiber.method_defined?(:alive?)

module PsdkLoader
  module_function

  def read(dir, name)
    File.read(File.join(dir, name), encoding: 'utf-8').delete("\r").lines
  end

  # Top-level "class Name ... end" block of a file
  def top_class(lines, name)
    start = lines.index { |l| l.start_with?("class #{name}") } or raise "class #{name} not found"
    stop = (start + 1...lines.size).find { |i| lines[i].start_with?('end') }
    lines[start..stop].join
  end

  # Lines from the first line matching start_at up to (not including) the first matching stop_at
  def slice(lines, start_at, stop_at)
    start = start_at ? lines.index { |l| l.start_with?(start_at) } : 0
    stop = lines.index { |l| l.start_with?(stop_at) } or raise "#{stop_at} not found"
    lines[start...stop].join
  end

  def load(dir)
    rmxp = read(dir, '1_RMXP_Scripts.rb')
    %w[Game_Switches Game_Variables Game_SelfSwitches Game_SelfVariables].each { |name| eval(top_class(rmxp, name), TOPLEVEL_BINDING) }
    # PFM::GameState hooks, plus the switch / variable / self switch / self variable registrations (real code)
    eval(slice(read(dir, '4_Systems_000_General_3_GameState.rb'), nil, '    # The $game_system') + "  end\nend\n", TOPLEVEL_BINDING)
    # PFM::Bag (real code, without its GameState hook)
    eval(slice(read(dir, '4_Systems_103_Bag.rb'), 'module PFM', '  class GameState') + "end\n", TOPLEVEL_BINDING)
    # PFM::Quests (real code, without its GameState hook)
    eval(slice(read(dir, '4_Systems_800_Quest.rb'), nil, '  class GameState') + "end\n", TOPLEVEL_BINDING)
    # Studio::Quest with its objectives and earnings (real code)
    studio = read(dir, '3_Studio.rb')
    start = studio.index { |l| l.start_with?('  class Quest') }
    stop = (start...studio.size).find { |i| studio[i] == "  end\n" }
    eval("module Studio\n#{studio[start..stop].join}end\n", TOPLEVEL_BINDING)
    Kernel.load(File.join(dir, 'tools', 'Studio2PSDK.rb'))
    Kernel.load(File.join(dir, '4_Systems_805_World.rb'))
    Kernel.load(File.join(dir, '4_Systems_808_World_Quests.rb')) # quest conditions and effects (its hooks do not need 806 or 807)
    Kernel.load(File.join(dir, '4_Systems_827_World_Pokemon.rb')) # who gets a Pokémon by a Then (P1.1); all of it: world_lives_test.rb
    Kernel.load(File.join(dir, '4_Systems_829_World_Asking.rb')) # questions about the party (P1.2); all of it: world_asking_test.rb
    Kernel.load(File.join(dir, '4_Systems_830_World_Named.rb')) # names, changes, choosing (P1.3); all of it: world_named_test.rb
  end
end
