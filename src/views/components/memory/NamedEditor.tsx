import React from 'react';
import { NEW_NAMED, type StudioWorldStateEntry } from '@modelEntities/worldState';
import { Row } from '@components/database/quest/design/designFields';
import { WorldSection } from '@components/worldLogic/WorldShell';
import type { MemoryEdits } from '@hooks/useMemoryEdits';

/** A name in the story, for one Pokémon at a time (P1.3) */
export const NamedEditor = ({ entry, edits }: { entry: StudioWorldStateEntry; edits: MemoryEdits }) => {
  const { free } = entry.named ?? NEW_NAMED;
  return (
    <WorldSection
      title="A name in the story"
      hint="Give it to a Pokémon with “Give Pokémon › in the story” or “Pokémon: something happens to it › gets a name in the story”. From then on every When and Then finds this one, whatever its nickname, evolved, in a box or away. A name can also be a role, like “the starter”: given again, it goes over to the new one."
    >
      <Row label="The player">
        <select aria-label="May the player let it go" value={free ? 'yes' : 'no'} onChange={(e) => edits.change(entry.uid, (current) => ({ ...current, named: { ...(current.named ?? NEW_NAMED), free: e.target.value === 'yes' } }))}>
          <option value="no">keeps it: it can go into a box, but not be released or traded</option>
          <option value="yes">may release or trade it</option>
        </select>
      </Row>
      <div className="muted">The player never sees this name. In texts {`{named:${entry.key}}`} is how the Pokémon is called at that moment.</div>
    </WorldSection>
  );
};
