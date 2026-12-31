import React, { useMemo, useState } from 'react';
import { askConfirm } from '@components/worldLogic/askConfirm';
import { useNavigate } from 'react-router-dom';
import {
  CHARACTER_DESCRIPTION_TEXT_ID,
  CHARACTER_NAME_TEXT_ID,
  CHARACTER_VALIDATOR,
  SUGGESTED_EMOTIONS,
  type StudioCharacter,
  type StudioCharacterPortrait,
} from '@modelEntities/character';
import {
  CHARACTER_TYPE_VALIDATOR,
  speakerCollection,
  speakerKey,
  speakerSymbol,
  type SpeakerCollection,
  type StudioCharacterType,
  type StudioNamedSpeaker,
} from '@modelEntities/characterType';
import { walkConversationBlocks, type StudioConversationBlock } from '@modelEntities/conversation';
import type { StudioJob } from '@modelEntities/job';
import { useDialogueData } from '@hooks/useDialogueData';
import { describeCondition } from '@components/world/event/commands/world/worldCommandSummary';
import { useWorldLogicData } from '@components/worldLogic/worldLogicData';
import { useGlobalState } from '@src/GlobalStateProvider';
import { LinesTab } from '@components/lines/LinesTab';
import { CommitInput, TextField, VirtualList, WorldBoundary, WorldSection, WorldShell } from '@components/worldLogic/WorldShell';
import { ProjectFileField } from '@components/worldLogic/ProjectFileField';
import { TheirDay } from '@components/world/day/TheirDay';
import { DAYS } from '@components/worldLogic/ConditionEditor';
import { PickSelect } from '@components/worldLogic/PickSelect';
import { useCheckpoints } from '@hooks/useCheckpoints';
import { checkpointTitle } from '@utils/checkpoints/checkpointFacts';
import { placeName, type DaySource } from '@utils/map/dayStrip';
import { placeId } from '@utils/map/mapEdits';
import { useOpenRequest } from '@hooks/useProjectUsage';
import { withBarkLines } from '@utils/lines/lineEdits';
import { asksAbout } from '@utils/lines/lineUsage';

const SYMBOL = /^[a-z_][a-z0-9_]+$/;
/** PSDK message colours by index (name box); 0 is the window's default */
const NAME_COLORS = ['default', 'blue', 'red', 'green', 'cyan', 'magenta', 'yellow', 'gray', 'white'];

const NEW: { [K in SpeakerCollection]: (id: number, dbSymbol: string, csvFileId: number) => StudioNamedSpeaker } = {
  characters: (id, dbSymbol, csvFileId) => CHARACTER_VALIDATOR.parse({ klass: 'Character', id, dbSymbol, csvFileId }),
  characterTypes: (id, dbSymbol, csvFileId) => CHARACTER_TYPE_VALIDATOR.parse({ klass: 'CharacterType', id, dbSymbol, csvFileId }),
};

type Tab = 'about' | 'day' | 'lines' | 'used';
type ListRow = { heading: string } | { speaker: StudioNamedSpeaker };

const Characters = () => {
  const { characters, characterTypes, selectedCharacter, save, remove, select, allocate, text, writeTexts } = useDialogueData();
  const [query, setQuery] = useState('');
  const [newSymbol, setNewSymbol] = useState('');
  const [status, setStatus] = useState('');
  const [tab, setTab] = useState<Tab>('about');
  const [line, setLine] = useState<{ speaker: string; key: number } | undefined>();
  useOpenRequest((part) => {
    if (part.line === undefined) return;
    setTab('lines');
    setLine({ speaker: selectedCharacter, key: part.line });
  });
  const people = useMemo(() => Object.values(characters).sort((a, b) => a.dbSymbol.localeCompare(b.dbSymbol)), [characters]);
  const types = useMemo(() => Object.values(characterTypes).sort((a, b) => a.dbSymbol.localeCompare(b.dbSymbol)), [characterTypes]);
  const rows = useMemo((): ListRow[] => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const fits = (speaker: StudioNamedSpeaker) => {
      if (!words.length) return true;
      const hay = `${speaker.dbSymbol} ${text(speaker.csvFileId, CHARACTER_NAME_TEXT_ID)} ${speaker.tags.join(' ')}`.toLowerCase();
      return words.every((word) => hay.includes(word));
    };
    const part = (heading: string, speakers: StudioNamedSpeaker[]): ListRow[] => {
      const shown = speakers.filter(fits);
      return shown.length ? [{ heading: `${heading} (${shown.length})` }, ...shown.map((speaker) => ({ speaker }))] : [];
    };
    return [...part('Characters', people), ...part('Background types', types)];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [people, types, query]);
  const speaker: StudioNamedSpeaker | undefined =
    (selectedCharacter?.startsWith('@') ? characterTypes[speakerSymbol(selectedCharacter)] : characters[selectedCharacter]) ?? people[0] ?? types[0];
  const isCurrent = (row: ListRow) => 'speaker' in row && !!speaker && speakerKey(row.speaker) === speakerKey(speaker);

  const create = (collection: SpeakerCollection) => {
    const symbol = newSymbol.trim().toLowerCase();
    if (!SYMBOL.test(symbol)) return setStatus('Type an id first: two or more lowercase letters, digits or _ (e.g. lyra)');
    if ((collection === 'characters' ? characters : characterTypes)[symbol]) return setStatus(`${symbol} already exists`);
    const { id, csvFileId } = allocate(collection, symbol);
    const name = symbol.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
    save(
      collection,
      NEW[collection](id, symbol, csvFileId) as never,
      [
        [CHARACTER_NAME_TEXT_ID, name],
        [CHARACTER_DESCRIPTION_TEXT_ID, ''],
      ],
      true,
    );
    setNewSymbol('');
    setStatus(`${symbol} created (texts in dialog file ${csvFileId}). Remember to save.`);
    return undefined;
  };

  return (
    <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
      <div style={{ width: 260, flex: 'none', borderRight: '1px solid var(--line)', display: 'flex', flexDirection: 'column', padding: 8, gap: 6 }}>
        <input placeholder="Search id, name or tag" aria-label="Search characters" value={query} onChange={(e) => setQuery(e.target.value)} />
        <input
          placeholder="new id, e.g. lyra"
          aria-label="New character id"
          value={newSymbol}
          onChange={(e) => setNewSymbol(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && create('characters')}
        />
        <div style={{ display: 'flex', gap: 4 }}>
          <button className="primary" style={{ flex: 1 }} title="Someone with a name and a story of their own" onClick={() => create('characters')}>
            ＋ Character
          </button>
          <button style={{ flex: 1 }} title="Sailor, kid, villager…: many people who share a look and lines" onClick={() => create('characterTypes')}>
            ＋ Background type
          </button>
        </div>
        {status && <div className="muted">{status}</div>}
        <div style={{ flex: 1, minHeight: 0 }}>
          <VirtualList
            items={rows}
            rowHeight={26}
            height="100%"
            getKey={(row) => ('speaker' in row ? speakerKey(row.speaker) : `# ${row.heading}`)}
            scrollToIndex={rows.findIndex(isCurrent)}
            renderRow={(row) =>
              'heading' in row ? (
                <div className="muted" style={{ padding: '6px 6px 2px', fontWeight: 600, fontSize: 12 }}>
                  {row.heading}
                </div>
              ) : (
                <div
                  role="button"
                  onClick={() => select(speakerCollection(speakerKey(row.speaker)), row.speaker.dbSymbol)}
                  style={{
                    cursor: 'pointer',
                    padding: '4px 6px',
                    borderRadius: 6,
                    background: isCurrent(row) ? 'var(--primary-soft)' : undefined,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {text(row.speaker.csvFileId, CHARACTER_NAME_TEXT_ID) || row.speaker.dbSymbol} <span className="muted">{row.speaker.dbSymbol}</span>
                </div>
              )
            }
          />
        </div>
      </div>
      {speaker ? (
        <SpeakerPage
          key={speakerKey(speaker)}
          source={speaker}
          tab={tab}
          onTab={setTab}
          wanted={line?.speaker === speakerKey(speaker) ? line : undefined}
          text={(id) => text(speaker.csvFileId, id)}
          onChange={(next, texts) => save(speakerCollection(speakerKey(next)), next as never, texts)}
          onText={(id, value) => writeTexts(speaker.csvFileId, [[id, value]])}
          onDelete={() => {
            void askConfirm(`Delete ${speaker.dbSymbol}, its lines and its texts? What uses it will show a problem.`).then(
              (ok) => ok && remove(speakerCollection(speakerKey(speaker)), speaker.dbSymbol),
            );
          }}
        />
      ) : (
        <div className="muted" style={{ padding: 12 }}>
          No character yet. Type an id on the left and press ＋ Character.
        </div>
      )}
    </div>
  );
};

type PageProps = {
  source: StudioNamedSpeaker;
  tab: Tab;
  onTab: (tab: Tab) => void;
  /** a line another page asked to show */
  wanted?: { key: number };
  text: (id: number) => string;
  onChange: (next: StudioNamedSpeaker, texts?: [number, string][]) => void;
  onText: (id: number, value: string) => void;
  onDelete: () => void;
};

const SpeakerPage = ({ source, tab: wantedTab, onTab, wanted, text, onChange, onText, onDelete }: PageProps) => {
  // barks of milestone 3 are shown, and from the first change on saved, as bark lines
  const speaker = useMemo(() => withBarkLines(source), [source]);
  const tab = wantedTab === 'day' && speaker.klass !== 'Character' ? 'about' : wantedTab; // a background type has no day
  const [, setState] = useGlobalState();
  const navigate = useNavigate();
  const tabs: [Tab, string][] = [
    ['about', speaker.klass === 'Character' ? 'Character' : 'Background type'],
    ...(speaker.klass === 'Character' ? [['day', 'Day'] as [Tab, string]] : []),
    ['lines', `Lines ${speaker.lines.length}`],
    ['used', 'Used by'],
  ];
  return (
    <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px 4px' }}>
        <h3 style={{ margin: 0, fontSize: 16 }}>{text(CHARACTER_NAME_TEXT_ID) || speaker.dbSymbol}</h3>
        <code>{speaker.dbSymbol}</code>
        <span className="muted">dialog file {speaker.csvFileId}</span>
        <button className="danger" style={{ marginLeft: 'auto' }} onClick={onDelete}>
          Delete
        </button>
      </div>
      <div style={{ display: 'flex', gap: 2, padding: '0 12px 6px', borderBottom: '1px solid var(--line)' }}>
        {tabs.map(([key, label]) => (
          <button key={key} className="tab" disabled={tab === key} onClick={() => onTab(key)}>
            {label}
          </button>
        ))}
      </div>
      {tab === 'lines' ? (
        <LinesTab
          wanted={wanted}
          speaker={speaker}
          onOpenQuest={({ quest }) => {
            setState((current) => ({ ...current, selectedDataIdentifier: { ...current.selectedDataIdentifier, quest } }));
            navigate('/world/quests');
          }}
        />
      ) : (
        <div style={{ flex: 1, overflowY: 'auto', padding: 12 }}>
          {tab === 'about' ? (
            <>
              <AboutTab speaker={speaker} text={text} onChange={onChange} onText={onText} />
              {speaker.klass === 'Character' && <DoesSection character={speaker} />}
            </>
          ) : tab === 'day' && speaker.klass === 'Character' ? (
            <DaySection character={speaker} onChange={onChange} />
          ) : (
            <UsedByTab speaker={speaker} />
          )}
        </div>
      )}
    </div>
  );
};

/** Where they are, hour by hour (H3.2b), at a checkpoint and on a day of the week */
const DaySection = ({ character, onChange }: { character: StudioCharacter; onChange: PageProps['onChange'] }) => {
  const [{ projectData }, setState] = useGlobalState();
  const navigate = useNavigate();
  const data = useWorldLogicData();
  const { list, chosen, choose } = useCheckpoints();
  const [weekday, setWeekday] = useState('');
  const source = useMemo((): DaySource => ({ projectData, data, checkpoint: chosen, changes: weekday ? { weekday } : {} }), [projectData, data, chosen, weekday]);
  return (
    <WorldSection title="Their day" hint="Where they are, hour by hour: the first of their places whose “when” is true.">
      <TheirDay
        character={character}
        source={source}
        onEdit={(edit) => onChange({ ...character, ...edit(character) })}
        onAdd={(edit) => {
          const { key: _, ...places } = edit(character);
          onChange({ ...character, ...places });
        }}
        onRemove={(place) =>
          void askConfirm(`Take “${placeName(character, place, projectData, data)}” out of the places of ${data.speakerName(character.dbSymbol)}, with what they do there?`, 'Remove this place').then((ok) => ok && onChange({ ...character, places: character.places.filter(({ key }) => key !== place.key) }))
        }
        onShow={({ key, map }) => {
          const target = Object.values(projectData.maps ?? {}).find(({ id }) => id === map)?.dbSymbol;
          if (!target) return;
          setState((current) => ({ ...current, selectedDataIdentifier: { ...current.selectedDataIdentifier, map: target } }));
          navigate('/world/view', { state: { open: { id: placeId(character.dbSymbol, key) } } });
        }}
      />
      {character.places.length > 0 && (
        <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 6 }} className="muted">
          as if
          <PickSelect label="Start from" none="a new game" options={list.map((entry) => ({ id: entry.dbSymbol, label: checkpointTitle(entry, data) }))} value={chosen?.dbSymbol ?? ''} onChange={choose} />
          on a
          <PickSelect label="Day of the week" none={chosen ? 'day of the checkpoint' : 'Monday'} options={DAYS.map((label, i) => ({ id: String(i), label }))} value={weekday} onChange={setWeekday} />
        </div>
      )}
    </WorldSection>
  );
};

/** What they do besides talking (H2.2), in words; their card on the map changes it */
const DoesSection = ({ character }: { character: StudioCharacter }) => {
  const [state, setState] = useGlobalState();
  const navigate = useNavigate();
  const data = useWorldLogicData();
  const map = character.places.map((place) => Object.values(state.projectData.maps ?? {}).find((entry) => entry.id === place.map)).find(Boolean);
  const words = (job: StudioJob) => {
    if (job.kind === 'trainer') return `fights as ${job.trainer ? data.trainerName(job.trainer) : '?'}${job.sight ? `, sees ${job.sight} tiles` : ', when talked to'}${job.rematch ? ', rematch' : ''}`;
    if (job.kind === 'shop') return `sells: ${data.shops.find((shop) => shop.id === job.shop)?.label ?? 'things of their own'}`;
    if (job.kind === 'healer') return 'heals the party';
    if (job.kind === 'rest') return `offers to stay${job.price ? ('amount' in job.price ? ` for ${job.price.amount} money` : ` for ${job.price.count} ${data.itemName(job.price.item)}`) : ''}`;
    if (job.kind === 'blocks') return `blocks the path${job.until ? ` until ${describeCondition(job.until, data)}` : ''}`;
    return job.kind;
  };
  return (
    <WorldSection title="Does" hint="Trainer, shop, healer, a bed for the night, blocking the path: on their card on the map, under Does.">
      {character.behaviours.map((job, i) => (
        <div key={i}>{words(job)}</div>
      ))}
      {!character.behaviours.length && <div className="muted">Only talks.</div>}
      <button
        style={{ marginTop: 6 }}
        disabled={!map}
        title={map ? undefined : 'Put them on a map first: World, click a tile, Person'}
        onClick={() => {
          if (!map) return;
          setState((current) => ({ ...current, selectedDataIdentifier: { ...current.selectedDataIdentifier, map: map.dbSymbol } }));
          navigate('/world/view');
        }}
      >
        Open the map
      </button>
    </WorldSection>
  );
};

/** Everything that is, plays, owns or asks about this person */
const UsedByTab = ({ speaker }: { speaker: StudioNamedSpeaker }) => {
  const [state, setState] = useGlobalState();
  const navigate = useNavigate();
  const { events, conversations, quests, characters, characterTypes, eventPlacements, maps } = state.projectData;
  const key = speakerKey(speaker);
  const isType = speaker.klass === 'CharacterType';
  const groups = useMemo(() => {
    const speaks = (blocks: StudioConversationBlock[]) => {
      let found = false;
      walkConversationBlocks(
        blocks,
        (block) => (found ||= block.kind === 'line' && block.speaker.type === 'character' && block.speaker.character === speaker.dbSymbol),
      );
      return found;
    };
    const eventList = Object.values(events ?? {});
    const questList = Object.values(quests ?? {});
    const asking = (list: { dbSymbol: string }[]) => list.filter((entity) => asksAbout(entity, key)).map((entity) => entity.dbSymbol);
    return [
      {
        title: 'Maps they stand on',
        path: '/world/view',
        field: 'map',
        names: Object.values(maps ?? {})
          .filter((map) => (speaker.klass === 'Character' ? speaker.places.some((place) => place.map === map.id) : eventPlacements?.[map.dbSymbol]?.placements.some((p) => p.who === key) || eventPlacements?.[map.dbSymbol]?.areas.some((area) => area.crowd?.people.some(({ type }) => type === key))))
          .map((map) => map.dbSymbol as string),
      },
      {
        title: 'Events that are them',
        path: '/world/events',
        field: 'event',
        names: eventList
          .filter((e) => (isType ? 'characterType' in e && e.characterType : 'character' in e && e.character) === speaker.dbSymbol)
          .map((e) => e.dbSymbol),
      },
      {
        title: 'Scenes they are in',
        path: '/world/scenes',
        field: 'conversation',
        names: isType
          ? []
          : Object.values(conversations ?? {})
              .filter((c) => c.character === speaker.dbSymbol || speaks(c.blocks))
              .map((c) => c.dbSymbol),
      },
      {
        title: 'Quests they are part of',
        path: '/world/quests',
        field: 'quest',
        names: [
          ...new Set([
            ...questList
              .filter((quest) => !isType && (quest.verdia?.giver === speaker.dbSymbol || quest.verdia?.turnIn === speaker.dbSymbol))
              .map((quest) => quest.dbSymbol as string),
            ...speaker.lines.flatMap((line) => (line.owner ? [line.owner.quest] : [])),
          ]),
        ],
      },
      { title: 'Events that ask what the player did with them', path: '/world/events', field: 'event', names: asking(eventList) },
      { title: 'Scenes that ask', path: '/world/scenes', field: 'conversation', names: asking(Object.values(conversations ?? {})) },
      { title: 'Quests that ask', path: '/world/quests', field: 'quest', names: asking(questList) },
      {
        title: 'People whose lines ask',
        path: '',
        field: 'character',
        names: [...Object.values(characters ?? {}), ...Object.values(characterTypes ?? {})]
          .filter((other) => asksAbout(other.lines, key))
          .map(speakerKey),
      },
    ] as const;
  }, [events, conversations, quests, characters, characterTypes, eventPlacements, maps, speaker, key, isType]);
  const used = groups.filter((group) => group.names.length);
  if (!used.length)
    return (
      <div className="muted">
        Nothing uses {speaker.dbSymbol} yet. To meet them in the game, open World › Maps, click a tile and choose Person.
      </div>
    );
  return (
    <>
      {used.map(({ title, path, field, names }) => (
        <WorldSection key={title} title={title}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
            {names.map((name) => (
              <button
                key={name}
                onClick={() => {
                  setState((current) => ({ ...current, selectedDataIdentifier: { ...current.selectedDataIdentifier, [field]: name } }));
                  if (path) navigate(path);
                }}
              >
                {name}
              </button>
            ))}
          </div>
        </WorldSection>
      ))}
    </>
  );
};

type AboutProps = Pick<PageProps, 'text' | 'onChange' | 'onText'> & { speaker: StudioNamedSpeaker };

/** Who they are: name, look, portraits, voice. A background type has several sprites, no portraits and no home */
const AboutTab = ({ speaker, text, onChange, onText }: AboutProps) => {
  const [state] = useGlobalState();
  const character = speaker.klass === 'Character' ? speaker : undefined;
  const set = (patch: Partial<StudioCharacter> | Partial<StudioCharacterType>) => onChange({ ...speaker, ...patch } as StudioNamedSpeaker);
  const maps = useMemo(() => Object.values(state.projectData.maps ?? {}).sort((a, b) => a.id - b.id), [state.projectData.maps]);
  return (
    <>
      <WorldSection title="Who" hint="The name shows in the message box; both texts are translated like any dialog file.">
        <Row label="Name">
          <TextField
            value={text(CHARACTER_NAME_TEXT_ID)}
            placeholder="Name"
            onCommit={(v) => onText(CHARACTER_NAME_TEXT_ID, v)}
            style={{ flex: 1 }}
          />
        </Row>
        <Row label="Description">
          <TextField
            multiline
            value={text(CHARACTER_DESCRIPTION_TEXT_ID)}
            placeholder="Description"
            onCommit={(v) => onText(CHARACTER_DESCRIPTION_TEXT_ID, v)}
          />
        </Row>
        <Row label="Tags">
          <CommitInput
            ariaLabel="Tags"
            value={speaker.tags.join(', ')}
            placeholder="verdale, main"
            style={{ flex: 1 }}
            onCommit={(v) =>
              set({
                tags: v
                  .split(',')
                  .map((t) => t.trim())
                  .filter(Boolean),
              })
            }
          />
        </Row>
        <Row label="Name colour">
          <select aria-label="Name colour" value={speaker.nameColor} onChange={(e) => set({ nameColor: Number(e.target.value) })}>
            {NAME_COLORS.map((name, i) => (
              <option key={name} value={i}>
                {i} — {name}
              </option>
            ))}
          </select>
        </Row>
        {character && (
          <Row label="Home map">
            <select aria-label="Home map" value={character.homeMap} onChange={(e) => set({ homeMap: Number(e.target.value) })}>
              <option value={0}>none</option>
              {maps.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.id} — {m.dbSymbol}
                </option>
              ))}
            </select>
          </Row>
        )}
        <Row label="Notes">
          <CommitInput
            ariaLabel="Notes"
            value={speaker.notes}
            placeholder="For the team; not shown in game"
            style={{ flex: 1 }}
            onCommit={(v) => set({ notes: v })}
          />
        </Row>
      </WorldSection>

      <WorldSection
        title="Look"
        hint={
          character
            ? 'Events that are this character use this sprite unless their state sets one.'
            : 'Add several to vary the crowd: each placed person keeps one of them.'
        }
      >
        {character ? (
          <Row label="Sprite">
            <ProjectFileField
              label="Sprite"
              folder="graphics/characters"
              extensions={['.png']}
              value={character.sprite}
              onChange={(sprite) => set({ sprite })}
            />
          </Row>
        ) : (
          <SpriteList sprites={'sprites' in speaker ? speaker.sprites : []} onChange={(sprites) => set({ sprites })} />
        )}
      </WorldSection>

      {character && <Portraits character={character} onChange={(portraits) => set({ portraits })} />}

      <WorldSection title="Voice" hint="A short sound played as letters appear. Players can turn it down or off in the options (Voice sounds).">
        <Row label="Sound">
          <ProjectFileField
            label="Voice sound"
            folder="audio/se"
            extensions={['.ogg', '.wav', '.mp3']}
            value={speaker.voice.sound}
            onChange={(sound) => set({ voice: { ...speaker.voice, sound } })}
          />
        </Row>
        <Row label="Volume">
          <NumberInput
            label="Volume"
            min={0}
            max={100}
            value={speaker.voice.volume}
            onChange={(v) => set({ voice: { ...speaker.voice, volume: v } })}
          />
        </Row>
        <Row label="Pitch">
          <NumberInput
            label="Pitch"
            min={50}
            max={150}
            value={speaker.voice.pitch}
            onChange={(v) => set({ voice: { ...speaker.voice, pitch: v } })}
          />
        </Row>
      </WorldSection>

      <WorldSection title="Barks" hint="Small bubbles over their head when the player walks by. What they say is in the Lines tab.">
        <Row label="Distance">
          <NumberInput label="Bark distance" min={1} max={15} value={speaker.barkDistance} onChange={(barkDistance) => set({ barkDistance })} />
          <span className="muted">tiles from the player</span>
        </Row>
      </WorldSection>
    </>
  );
};

const SpriteList = ({ sprites, onChange }: { sprites: string[]; onChange: (sprites: string[]) => void }) => (
  <>
    {sprites.map((sprite, i) => (
      <Row key={i} label={`Sprite ${i + 1}`}>
        <ProjectFileField
          label={`Sprite ${i + 1}`}
          folder="graphics/characters"
          extensions={['.png']}
          value={sprite}
          onChange={(next) => onChange(sprites.map((s, j) => (j === i ? next : s)))}
        />
        <button title="Remove sprite" onClick={() => onChange(sprites.filter((_, j) => j !== i))}>
          ✕
        </button>
      </Row>
    ))}
    <button onClick={() => onChange([...sprites, ''])}>＋ Sprite</button>
  </>
);

const Portraits = ({ character, onChange }: { character: StudioCharacter; onChange: (portraits: StudioCharacterPortrait[]) => void }) => {
  const emotions = character.portraits.map((p) => p.emotion);
  const duplicate = emotions.filter((e, i) => emotions.indexOf(e) !== i);
  const setPortrait = (index: number, patch: Partial<StudioCharacterPortrait>) =>
    onChange(character.portraits.map((p, i) => (i === index ? { ...p, ...patch } : p)));
  const addPortrait = () => {
    const free = [...SUGGESTED_EMOTIONS].find((e) => !emotions.includes(e)) ?? '';
    onChange([...character.portraits, { emotion: free, image: '', side: 'left', mirror: false }]);
  };
  return (
    <WorldSection
      title={`Portraits (${character.portraits.length})`}
      hint="One per emotion, from graphics/battlers. A line asking for a missing emotion shows the neutral portrait, else none."
    >
      {character.portraits.map((p, i) => (
        <div key={i} style={{ display: 'flex', gap: 6, alignItems: 'center', margin: '4px 0' }}>
          <input
            aria-label="Emotion"
            list="verdia-emotions"
            value={p.emotion}
            style={{ width: 120, borderColor: duplicate.includes(p.emotion) || !/^[a-z0-9_]*$/.test(p.emotion) ? 'var(--warning)' : undefined }}
            onChange={(e) => setPortrait(i, { emotion: e.target.value.trim().toLowerCase() })}
          />
          <ProjectFileField
            label="Portrait"
            folder="graphics/battlers"
            extensions={['.png']}
            value={p.image}
            onChange={(image) => setPortrait(i, { image })}
          />
          <select aria-label="Side" value={p.side} onChange={(e) => setPortrait(i, { side: e.target.value as 'left' | 'right' })}>
            <option value="left">left</option>
            <option value="right">right</option>
          </select>
          <label title="Mirror the image">
            <input type="checkbox" checked={p.mirror} onChange={(e) => setPortrait(i, { mirror: e.target.checked })} /> mirror
          </label>
          <button title="Remove portrait" onClick={() => onChange(character.portraits.filter((_, j) => j !== i))}>
            ✕
          </button>
        </div>
      ))}
      <datalist id="verdia-emotions">
        {SUGGESTED_EMOTIONS.map((e) => (
          <option key={e} value={e} />
        ))}
      </datalist>
      {duplicate.length > 0 && <div className="warn">⚠ Emotion used twice: {[...new Set(duplicate)].join(', ')} (the first one is used)</div>}
      {character.portraits.length > 0 && !emotions.includes('neutral') && (
        <div className="warn">⚠ No neutral portrait: lines without an emotion show no portrait.</div>
      )}
      <button onClick={addPortrait}>＋ Portrait</button>
    </WorldSection>
  );
};

/** Number saved when the field is left, clamped to its range */
const NumberInput = ({
  label,
  min,
  max,
  value,
  onChange,
}: {
  label: string;
  min: number;
  max: number;
  value: number;
  onChange: (v: number) => void;
}) => (
  <CommitInput
    type="number"
    ariaLabel={label}
    title={`${label} (${min}–${max})`}
    value={String(value)}
    style={{ width: 70 }}
    onCommit={(text) => {
      const n = Number(text);
      if (text.trim() !== '' && Number.isFinite(n)) onChange(Math.min(max, Math.max(min, Math.round(n))));
    }}
  />
);

const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '6px 0' }}>
    <span className="muted" style={{ width: 100, flex: 'none' }}>
      {label}
    </span>
    {children}
  </div>
);

export const CharactersPage = () => (
  <WorldShell>
    <WorldBoundary title="Characters">
      <Characters />
    </WorldBoundary>
  </WorldShell>
);
