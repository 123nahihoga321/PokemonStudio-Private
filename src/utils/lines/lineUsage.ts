import { speakerKey, type StudioSpeaker } from '@modelEntities/characterType';
import type { StudioLine, StudioLineOwner } from '@modelEntities/line';
import type { StudioQuest } from '@modelEntities/quest';
import type { StudioMemoryKey } from '@modelEntities/worldLogic';
import { splitLineSubject } from '@utils/memory/memoryThings';
import { walkJson } from '@utils/quests/questDesign';
import { sameOwner } from './lineEdits';

/** Speakers with lines that play a conversation */
export const linesPlaying = (conversation: string, speakers: StudioSpeaker[]) =>
  speakers.flatMap((speaker) => {
    const count = speaker.lines.filter((line) => line.scene && 'conversation' in line.scene && line.scene.conversation === conversation).length;
    return count ? [{ speaker: speakerKey(speaker), count }] : [];
  });

/** Lines a quest owns, by speaker; `owner` keeps those of one stage or ending */
export const linesOfQuest = (quest: string, speakers: StudioSpeaker[], owner?: StudioLineOwner): { speaker: StudioSpeaker; lines: StudioLine[] }[] =>
  speakers.flatMap((speaker) => {
    const lines = speaker.lines.filter((line) => line.owner?.quest === quest && (!owner || sameOwner(line.owner, owner)));
    return lines.length ? [{ speaker, lines }] : [];
  });

/** Does anything in this entity ask what the player did with this speaker? */
export const asksAbout = (entity: unknown, speaker: string): boolean => {
  const symbol = speaker.replace(/^@/, '');
  const talked = speaker.startsWith('@') ? 'type.talked' : 'character.talked';
  const about = (key: StudioMemoryKey | undefined) =>
    !!key?.subject &&
    ((key.signal === talked && key.subject === symbol) ||
      (key.signal === 'item.given' && key.subject === speaker) ||
      (key.signal === 'item.obtained' && key.detail === speaker) ||
      ((key.signal === 'line.heard' || key.signal === 'choice.made') && splitLineSubject(key.subject)[0] === speaker));
  let found = false;
  walkJson(entity, (node) => {
    if (found || node.kind !== 'happened') return;
    found = about(node as unknown as StudioMemoryKey) || about((node.window as { since?: StudioMemoryKey } | undefined)?.since);
  });
  return found;
};

/** What is missing of a line's owner, or undefined when it is fine */
export const missingOwner = (owner: StudioLineOwner | null, quests: Record<string, StudioQuest>): string | undefined => {
  if (!owner) return undefined;
  const quest = quests[owner.quest];
  if (!quest) return `quest ${owner.quest || '?'}`;
  if ('stage' in owner) return quest.verdia?.stages.some((stage) => stage.key === owner.stage) ? undefined : `stage "${owner.stage}" of ${owner.quest}`;
  return quest.verdia?.endings.some((ending) => ending.key === owner.ending) ? undefined : `ending "${owner.ending}" of ${owner.quest}`;
};
