import React, { useEffect, useRef, useState } from 'react';
import type { StudioConversationSpeaker } from '@modelEntities/conversation';
import { ownSpeaker } from '@modelEntities/ownPokemon';
import { ownPeople } from '@utils/dialogue/stepLabels';
import { useScene } from './sceneContext';

type Props = { onPick: (speaker: StudioConversationSpeaker) => void; onIntroduce: (name: string, asCharacter: boolean) => void; onClose: () => void };

/** Who says a line: those of the scene first, then everyone; a name nobody has can be given to someone new */
export const SpeakerMenu = ({ onPick, onIntroduce, onClose }: Props) => {
  const { scene } = useScene();
  const { source, cast } = scene;
  const [query, setQuery] = useState('');
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.scrollIntoView?.({ block: 'nearest' });
    const outside = (event: Event) => !(event.target instanceof Node && box.current?.contains(event.target)) && onClose();
    window.addEventListener('mousedown', outside, true);
    return () => window.removeEventListener('mousedown', outside, true);
  }, [onClose]);
  const wanted = query.trim().toLowerCase();
  const inScene = new Set(cast.map(({ key }) => key));
  const others = Object.values(source.characters)
    .filter(({ dbSymbol }) => !inScene.has(`c:${dbSymbol}`))
    .map((character) => ({ key: `c:${character.dbSymbol}`, name: source.displayName(character) || character.dbSymbol, speaker: { type: 'character', character: character.dbSymbol } as StudioConversationSpeaker }))
    .sort((a, b) => a.name.localeCompare(b.name));
  /** the player's own (P2): what it is called stands above the box */
  const own = ownPeople(source.data)
    .map(({ key, name }) => ({ key: `p:${key.slice(8)}`, name, speaker: ownSpeaker(key) as StudioConversationSpeaker }))
    .filter(({ key }) => !inScene.has(key));
  const fits = ({ key, name }: { key: string; name: string }) => `${name} ${key.slice(2)}`.toLowerCase().includes(wanted);
  const here = cast.filter(fits);
  const rest = others.filter(fits).slice(0, 40);
  const pokemon = own.filter(fits);
  const first = here[0] ?? rest[0] ?? pokemon[0];
  const known = [...cast, ...others, ...own].some(({ name }) => name.toLowerCase() === wanted);
  return (
    <div ref={box} className="step-menu" role="listbox" aria-label="Who says it" onMouseDown={(e) => !(e.target instanceof HTMLInputElement) && e.preventDefault()}>
      <input
        autoFocus
        aria-label="Find someone, or a new name"
        placeholder="Find someone, or type a new name"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Escape') onClose();
          if (e.key !== 'Enter') return;
          e.preventDefault();
          if (first) onPick(first.speaker);
          else if (query.trim()) onIntroduce(query.trim(), false);
        }}
      />
      <div className="found">
        {[here, rest, pokemon].map((people, i) => (
          <React.Fragment key={i}>
            {people.length > 0 && <div className="group">{['In this scene', 'Characters', 'The player’s own Pokémon'][i]}</div>}
            {people.map(({ key, name, speaker }) => (
              <div key={key} role="option" aria-selected={speaker === first?.speaker} className={speaker === first?.speaker && wanted ? 'entry current' : 'entry'} onClick={() => onPick(speaker)}>
                {name}
              </div>
            ))}
          </React.Fragment>
        ))}
        {wanted && !known && (
          <>
            <div className="group">Someone new</div>
            <div role="option" aria-selected={false} className="entry" onClick={() => onIntroduce(query.trim(), true)}>
              “{query.trim()}”, a new character
            </div>
            <div role="option" aria-selected={false} className="entry" onClick={() => onIntroduce(query.trim(), false)}>
              “{query.trim()}”, only a name
            </div>
          </>
        )}
      </div>
    </div>
  );
};
