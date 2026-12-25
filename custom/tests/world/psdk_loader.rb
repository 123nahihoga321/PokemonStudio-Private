# Loads the parts of the PSDK fork the world tests need, from the real script files.
# Usage: PsdkLoader.load(<PSDK scripts folder>)
require 'json'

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
    Kernel.load(File.join(dir, 'tools', 'Studio2PSDK.rb'))
    Kernel.load(File.join(dir, '4_Systems_805_World.rb'))
  end
end
