import React, { useState } from 'react';
import { EVERYONE, type StudioExtra } from '@modelEntities/conversation';
import { PickSelect } from '@components/worldLogic/PickSelect';
import { ProjectFileField } from '@components/worldLogic/ProjectFileField';
import { peopleIn, walkConversationBlocks } from '@modelEntities/conversation';
import { ownPeople } from '@utils/dialogue/stepLabels';
import { useScene } from './sceneContext';

// Who a step is about (H5.1): the same list everywhere. At its end: somebody only this scene has.

const NEW = '＋';
type WhoProps = {
  label: string;
  value: string;
  onChange: (who: string) => void;
  /** those who make no sense here */
  without?: string[];
  /** can it be all the people in the picture? */
  everyone?: boolean;
  /** can it be all of the player's party (P2)? */
  party?: boolean;
};

export const WhoField = ({ label, value, onChange, without = [], everyone, party }: WhoProps) => {
  const { scene, names } = useScene();
  const { act, source } = scene;
  const [adding, setAdding] = useState(false);
  const { cast = [] } = source.conversation;
  const options = [
    { id: 'this', label: names.self ?? 'this person' },
    { id: 'player', label: 'the player' },
    ...ownPeople(source.data, party).map(({ key, name }) => ({ id: key, label: name })),
    ...(everyone ? [{ id: EVERYONE, label: 'everyone in the picture' }] : []),
    ...cast.map((extra) => ({ id: `+${extra.key}`, label: `${extra.name} (only here)` })),
    ...source.data.speakers.map(({ key, name }) => ({ id: key, label: key.startsWith('@') ? `${name} (background)` : name })),
    { id: NEW, label: '＋ somebody only this scene has…' },
  ].filter(({ id }) => !without.includes(id));
  if (adding)
    return (
      <NewExtra
        onCancel={() => setAdding(false)}
        onMake={(name, look) => {
          let key = '';
          act.edit((blocks, ids) => {
            key = ids.extra(name, look);
            return blocks;
          });
          setAdding(false);
          if (key) onChange(key);
        }}
      />
    );
  return <PickSelect label={label} options={options} value={value || 'this'} onChange={(who) => (who === NEW ? setAdding(true) : onChange(who))} style={{ maxWidth: 200 }} />;
};

const NewExtra = ({ onMake, onCancel }: { onMake: (name: string, look: StudioExtra['look']) => void; onCancel: () => void }) => {
  const { scene } = useScene();
  const [first] = scene.source.data.speakers.filter(({ key }) => key.startsWith('@'));
  const [name, setName] = useState('');
  const [look, setLook] = useState<StudioExtra['look']>(first ? { type: first.key.slice(1) } : { picture: '' });
  const make = () => name.trim() && onMake(name, look);
  return (
    <div role="group" aria-label="Somebody only this scene has" className="extra">
      <div className="muted">A guard, a Pokémon, a crate: on no map, only in this scene, and gone after it.</div>
      <input autoFocus aria-label="Name" placeholder="Name: Guard" value={name} style={{ width: 130 }} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => (e.key === 'Enter' ? make() : e.key === 'Escape' && onCancel())} />
      <LookField look={look} onChange={setLook} />
      <span>
        <button type="button" className="primary" disabled={!name.trim()} onClick={make}>
          Make them
        </button>{' '}
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
      </span>
    </div>
  );
};

const LookField = ({ look, onChange }: { look: StudioExtra['look']; onChange: (look: StudioExtra['look']) => void }) => {
  const { data } = useScene().scene.source;
  const kind = 'type' in look ? 'type' : 'creature' in look ? 'creature' : 'picture';
  const types = data.speakers.filter(({ key }) => key.startsWith('@')).map(({ key, name }) => ({ id: key.slice(1), label: name }));
  return (
    <>
      <select
        aria-label="Looks like"
        value={kind}
        onChange={(e) => onChange(e.target.value === 'type' ? { type: types[0]?.id ?? '' } : e.target.value === 'creature' ? { creature: '', shiny: false } : { picture: '' })}
      >
        <option value="type">looks like background people</option>
        <option value="creature">is a Pokémon</option>
        <option value="picture">has a picture of its own</option>
      </select>
      {'type' in look && <PickSelect label="Background type" required options={types} value={look.type} onChange={(type) => onChange({ type })} />}
      {'creature' in look && (
        <>
          <PickSelect label="Pokémon" required options={data.creatures.map((id) => ({ id, label: id }))} value={look.creature} onChange={(creature) => onChange({ ...look, creature })} />
          <label className="muted">
            <input type="checkbox" checked={look.shiny} onChange={(e) => onChange({ ...look, shiny: e.target.checked })} /> shiny
          </label>
        </>
      )}
      {'picture' in look && <ProjectFileField label="Picture of them" folder="graphics/characters" extensions={['.png']} value={look.picture} onChange={(picture) => onChange({ picture })} />}
    </>
  );
};

/** Everyone only this scene has: their name, their look, away with them */
export const ExtraList = () => {
  const { scene } = useScene();
  const { act, source } = scene;
  const [open, setOpen] = useState('');
  const { cast = [], blocks } = source.conversation;
  if (!cast.length) return null;
  const used = new Map<string, number>();
  walkConversationBlocks(blocks, (block) => new Set(peopleIn(block)).forEach((who) => used.set(who, (used.get(who) ?? 0) + 1)));
  const change = (key: string, patch: Partial<StudioExtra> | null) =>
    act.edit((list, ids) => {
      const { cast: extras = [], ...conversation } = ids.conversation;
      const next = patch ? extras.map((extra) => (extra.key === key ? { ...extra, ...patch } : extra)) : extras.filter((extra) => extra.key !== key);
      ids.conversation = next.length ? { ...conversation, cast: next } : conversation;
      return list;
    });
  return (
    <div className="extras" role="group" aria-label="Only in this scene">
      <div className="muted">Only in this scene</div>
      {cast.map(({ key, name, look }) => (
        <div key={key} className="extra">
          <span style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
            <button type="button" aria-expanded={open === key} title="Name and look" onClick={() => setOpen(open === key ? '' : key)}>
              {name}
            </button>
            <span className="muted">
              {'type' in look ? look.type : 'creature' in look ? look.creature : look.picture || 'no look'} · {used.get(`+${key}`) ?? 0} ×
            </span>
            <button type="button" className="danger" style={{ marginLeft: 'auto' }} title={used.get(`+${key}`) ? 'Still in steps of this scene' : `Remove ${name}`} disabled={!!used.get(`+${key}`)} onClick={() => change(key, null)}>
              ✕
            </button>
          </span>
          {open === key && (
            <>
              <input
                aria-label={`Name of ${name}`}
                defaultValue={name}
                style={{ width: 130 }}
                onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== name && change(key, { name: e.target.value.trim() })}
                onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
              />
              <LookField look={look} onChange={(next) => change(key, { look: next })} />
            </>
          )}
        </div>
      ))}
    </div>
  );
};
