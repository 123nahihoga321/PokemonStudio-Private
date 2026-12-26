import React, { useMemo, useState } from 'react';
import { askConfirm } from '@components/worldLogic/askConfirm';
import { useGlobalState } from '@src/GlobalStateProvider';
import { speakerCollection, speakerKey, speakerSymbol, type StudioSpeaker } from '@modelEntities/characterType';
import type { StudioLine, StudioLineKind, StudioLineOwner } from '@modelEntities/line';
import { useDialogueData } from '@hooks/useDialogueData';
import { useLineApi } from '@hooks/useLineApi';
import type { WorldLogicData } from '@components/worldLogic/worldLogicData';
import { PickSelect } from '@components/worldLogic/PickSelect';
import { WorldSection } from '@components/worldLogic/WorldShell';
import { addLine, sameOwner } from '@utils/lines/lineEdits';
import { linesOfQuest, missingOwner } from '@utils/lines/lineUsage';
import { LINE_KIND_LABELS, LineCard, OwnerField } from './LineCard';

/** Everyone who has lines, as one list */
export const useSpeakers = (): StudioSpeaker[] => {
  const [state] = useGlobalState();
  const { characters, characterTypes } = state.projectData;
  return useMemo(() => [...Object.values(characters ?? {}), ...Object.values(characterTypes ?? {})], [characters, characterTypes]);
};

type Props = {
  title: string;
  hint: string;
  owner: StudioLineOwner;
  data: WorldLogicData;
  /** who is offered first (the quest's giver) */
  suggested: string;
  /** makes sure the stage exists in the project before a line names it */
  onBeforeAdd: () => void;
};

/** The lines a quest stage or ending owns, whoever says them. They are kept in the speakers' files and shown there too */
export const OwnedLines = ({ title, hint, owner, data, suggested, onBeforeAdd }: Props) => {
  const [state] = useGlobalState();
  const { changeSpeaker } = useDialogueData();
  const speakers = useSpeakers();
  const found = useMemo(() => linesOfQuest(owner.quest, speakers, owner), [owner, speakers]);
  const [who, setWho] = useState<string | undefined>();
  const [kind, setKind] = useState<StudioLineKind>('talk');
  const [open, setOpen] = useState<string | undefined>();
  const picked = who ?? (data.speakers.some(({ key }) => key === suggested) ? suggested : found.length ? speakerKey(found[0].speaker) : data.speakers.length === 1 ? data.speakers[0].key : '');
  const add = () => {
    const speaker = state.projectData[speakerCollection(picked)]?.[speakerSymbol(picked)];
    if (!speaker) return;
    onBeforeAdd();
    const edit = addLine(speaker, kind, owner);
    changeSpeaker(picked, () => edit);
    setOpen(`${picked}.${edit.key}`);
  };
  const count = found.reduce((sum, { lines }) => sum + lines.length, 0);
  return (
    <WorldSection title={`${title} (${count})`} hint={hint}>
      {found.map(({ speaker, lines }) => (
        <SpeakerLines key={speakerKey(speaker)} speaker={speaker} lines={lines} data={data} open={open} onOpen={setOpen} />
      ))}
      {data.speakers.length ? (
        <div style={{ display: 'flex', gap: 4, marginTop: 6, flexWrap: 'wrap' }}>
          <PickSelect label="Who says it" none="who says it…" options={data.speakers.map(({ key, name }) => ({ id: key, label: key.startsWith('@') ? `${name} (background)` : name }))} value={picked} onChange={setWho} />
          <select aria-label="Kind of the new line" value={kind} onChange={(e) => setKind(e.target.value as StudioLineKind)}>
            {Object.entries(LINE_KIND_LABELS).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
          <button type="button" className="primary" disabled={!picked} onClick={add}>
            ＋ Line
          </button>
        </div>
      ) : (
        <div className="muted">Make the people who talk in Database › Characters first.</div>
      )}
    </WorldSection>
  );
};

const SpeakerLines = ({ speaker, lines, data, open, onOpen }: { speaker: StudioSpeaker; lines: StudioLine[]; data: WorldLogicData; open: string | undefined; onOpen: (id: string | undefined) => void }) => {
  const api = useLineApi(speaker, data);
  return (
    <div style={{ marginTop: 6 }}>
      <strong>{api.name}</strong>
      {lines.map((line) => {
        const id = `${api.key}.${line.key}`;
        return (
          <LineCard
            key={line.key}
            api={api}
            // the converted speaker holds the same lines
            line={api.speaker.lines.find((l) => l.key === line.key) ?? line}
            open={open === id}
            onToggle={() => onOpen(open === id ? undefined : id)}
            onOpened={(key) => onOpen(`${api.key}.${key}`)}
            hideOwner
          />
        );
      })}
    </div>
  );
};

/** Lines whose stage or ending of this quest is gone: move them, give them to their speaker, or delete them */
export const LostLines = ({ quest, data }: { quest: string; data: WorldLogicData }) => {
  const [state] = useGlobalState();
  const speakers = useSpeakers();
  const lost = useMemo(
    () => linesOfQuest(quest, speakers).flatMap(({ speaker, lines }) => {
      const gone = lines.filter((line) => missingOwner(line.owner, state.projectData.quests));
      return gone.length ? [{ speaker, lines: gone }] : [];
    }),
    [quest, speakers, state.projectData.quests],
  );
  if (!lost.length) return null;
  return (
    <WorldSection title="Lines without a place" hint="The stage or ending they belonged to was deleted, so they are never said.">
      {lost.map(({ speaker, lines }) => (
        <LostOf key={speakerKey(speaker)} speaker={speaker} lines={lines} data={data} />
      ))}
    </WorldSection>
  );
};

const LostOf = ({ speaker, lines, data }: { speaker: StudioSpeaker; lines: StudioLine[]; data: WorldLogicData }) => {
  const api = useLineApi(speaker, data);
  return (
    <>
      {lines.map((line) => (
        <div key={line.key} style={{ background: 'var(--card)', borderRadius: 8, padding: 8, margin: '6px 0' }}>
          <strong>{api.name}:</strong> {(line.text === null ? '' : api.text(line.text)).split('\n')[0] || <span className="muted">(no text)</span>}
          <OwnerField api={api} owner={line.owner} onChange={(owner) => !sameOwner(owner, line.owner) && api.update(line.key, { owner })} />
          <button type="button" onClick={() => api.update(line.key, { owner: null })}>
            Make it {api.name}&apos;s own
          </button>{' '}
          <button type="button" className="danger" onClick={() => void askConfirm('Delete this line?').then((ok) => ok && api.remove(line.key))}>
            Delete
          </button>
        </div>
      ))}
    </>
  );
};
