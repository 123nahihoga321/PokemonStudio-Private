module RPG
  class EventCommand; attr_accessor :code, :indent, :parameters; end
  class MoveCommand; attr_accessor :code, :parameters; def initialize(c = 0, p = []) = (@code = c; @parameters = p); end
  class MoveRoute; attr_accessor :repeat, :skippable, :list; end
end
