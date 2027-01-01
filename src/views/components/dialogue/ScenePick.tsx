import React, { useState } from 'react';
import { CONVERSATION_VALIDATOR } from '@modelEntities/conversation';
import { PickSelect } from '@components/worldLogic/PickSelect';
import type { WorldLogicData } from '@components/worldLogic/worldLogicData';
import { useDialogueData } from '@hooks/useDialogueData';
import { useMemoryEdits } from '@hooks/useMemoryEdits';
import { useOpenUsage } from '@hooks/useProjectUsage';
import { ConversationIds, createBlock } from '@utils/dialogue/blockTree';
import { eveningBlocks, LEFT_TONIGHT } from '@utils/dialogue/eveningScene';

/** Two or more lowercase letters, digits or _; the first is no digit */
export const SCENE_NAME = /^[a-z_][a-z0-9_]+$/;
export const toSceneName = (text: string) => text.trim().toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^(\d)/, '_$1');

/** A new scene with its first line ready to be written. Returns nothing: it is there from the next render on */
export const useCreateScene = () => {
  const { allocate, save } = useDialogueData();
  return (name: string, character = '', select = false) => {
    const { id, csvFileId } = allocate('conversations', name);
    const ids = new ConversationIds(CONVERSATION_VALIDATOR.parse({ klass: 'Conversation', id, dbSymbol: name, csvFileId, character }));
    const first = createBlock('line', ids, character);
    save('conversations', { ...ids.conversation, blocks: [first] }, ids.texts, select);
  };
};

/** “An evening at the fire” (P2), with its number in Memory: made once, then shared by every fire. Returns the name of the scene */
export const useCreateEvening = () => {
  const { allocate, save } = useDialogueData();
  const { create } = useMemoryEdits();
  return (data: WorldLogicData): string => {
    let name = 'evening_at_the_fire';
    for (let n = 2; data.conversations.includes(name); n++) name = `evening_at_the_fire_${n}`;
    const known = data.rows.find(({ entry }) => entry.key === LEFT_TONIGHT.key && entry.type === 'number' && entry.scope === 'global')?.entry;
    const left = known ?? create({ kind: 'number', name: LEFT_TONIGHT.name, folder: LEFT_TONIGHT.folder });
    const { id, csvFileId } = allocate('conversations', name);
    const ids = new ConversationIds(CONVERSATION_VALIDATOR.parse({ klass: 'Conversation', id, dbSymbol: name, csvFileId }));
    const blocks = eveningBlocks(ids, left.uid);
    save('conversations', { ...ids.conversation, blocks }, ids.texts);
    return name;
  };
};

type Props = {
  value: string;
  options: string[];
  onChange: (scene: string) => void;
  /** name offered for a new one */
  suggested: string;
  /** main character of a new one */
  character?: string;
  /** text of the empty choice; without it a scene has to be picked */
  none?: string;
};

/** A scene of World › Scenes: pick one, make one, go to it */
export const ScenePick = ({ value, options, onChange, suggested, character, none }: Props) => {
  const create = useCreateScene();
  const open = useOpenUsage();
  const [name, setName] = useState<string | undefined>();
  const wanted = toSceneName(name ?? '');
  const problem = !SCENE_NAME.test(wanted) ? 'Two letters or more.' : options.includes(wanted) ? `${wanted} already exists.` : undefined;
  const make = () => {
    if (problem) return;
    create(wanted, character);
    onChange(wanted);
    setName(undefined);
  };
  if (name !== undefined)
    return (
      <span style={{ display: 'inline-flex', gap: 4, alignItems: 'center', flexWrap: 'wrap' }}>
        <input autoFocus aria-label="Name of the new scene" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => (e.key === 'Enter' ? make() : e.key === 'Escape' && setName(undefined))} />
        <button type="button" className="primary" disabled={!!problem} onClick={make}>
          Make it
        </button>
        <button type="button" onClick={() => setName(undefined)}>
          Cancel
        </button>
        {problem && <span className="warn">{problem}</span>}
      </span>
    );
  return (
    <span style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
      <PickSelect label="Scene" required={none === undefined} none={none} options={options.map((id) => ({ id, label: id }))} value={value} onChange={onChange} />
      {value && options.includes(value) && (
        <button type="button" title="Go to it on World › Scenes" onClick={() => open({ source: 'conversation', name: value })}>
          Open
        </button>
      )}
      <button type="button" title="Make a new scene and play it here" onClick={() => setName(suggested)}>
        ＋ New
      </button>
    </span>
  );
};
