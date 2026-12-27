import type { StudioCharacter } from '@modelEntities/character';
import type { StudioConversationBlock } from '@modelEntities/conversation';
import type { WorldLogicData } from '@components/worldLogic/worldLogicData';
import type { ConversationIds } from './blockTree';
import { ConversationScriptParser, conversationToScript, type ScriptProblem } from './conversationScript';

// Steps as text: what is pasted into a scene and what is copied from it (the forms are in conversationScript.ts and sceneScript.ts).

type Names = { characters: Record<string, StudioCharacter>; characterName: (symbol: string) => string; displayName: (character: StudioCharacter) => string; data: WorldLogicData; selfName?: string };

export const writeSteps = (blocks: StudioConversationBlock[], text: (id: number) => string, { characterName, data }: Names) =>
  conversationToScript(blocks, { text, characterName, stateName: (uid) => data.row(uid)?.fullName });

/** New blocks with texts of their own. What could not be read is in them as words; `problems` says why */
export const readSteps = (script: string, ids: ConversationIds, { characters, displayName, data, selfName }: Names): { blocks: StudioConversationBlock[]; problems: ScriptProblem[] } => {
  const names = new Map<string, number>();
  const parser = new ConversationScriptParser({
    characters: Object.values(characters).map((character) => ({ dbSymbol: character.dbSymbol, name: displayName(character) })),
    states: [...data.rows, ...data.situations, ...data.facts].map((row) => ({ uid: row.entry.uid, fullName: row.fullName, type: row.entry.type })),
    textId: (value) => ids.text(value),
    nameId: (name) => {
      const known = names.get(name) ?? ids.text(name);
      names.set(name, known);
      return known;
    },
    blockId: () => ids.block(),
    self: selfName || undefined,
    keepUnread: true,
  });
  const blocks = parser.parse(script);
  return { blocks, problems: parser.problems.filter(({ line }) => parser.unread.includes(line)) };
};
