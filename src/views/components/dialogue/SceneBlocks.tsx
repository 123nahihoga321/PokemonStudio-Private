import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BUBBLES,
  type StudioBattleBlock,
  sendsChosenAway,
  type StudioBubbleBlock,
  type StudioChoosePokemonBlock,
  type StudioConversationBlock,
  type StudioGoToBlock,
  type StudioPictureBlock,
  type StudioScreenBlock,
  type StudioSoundBlock,
  type StudioSoundChannel,
} from '@modelEntities/conversation';
import type { StudioDoorTarget } from '@modelEntities/job';
import { NumberField } from '@components/worldLogic/fields';
import { PickSelect } from '@components/worldLogic/PickSelect';
import { AskRows } from '@components/worldLogic/PokemonQuestion';
import { ProjectFileField } from '@components/worldLogic/ProjectFileField';
import { CommitInput, WorldShell } from '@components/worldLogic/WorldShell';
import type { WorldLogicData } from '@components/worldLogic/worldLogicData';
import { PlaceDialog } from '@components/world/mapView/PlaceDialog';
import { useGlobalState } from '@src/GlobalStateProvider';
import { arrivalOf, mapById } from '@utils/map/mapJobs';
import { isOwn } from '@modelEntities/ownPokemon';
import { BUBBLE_LABELS, CHANNELS, FLASHES, ownPeople, TONES } from '@utils/dialogue/stepLabels';
import { ScenePick } from './ScenePick';
import { findBlock, locate } from '@utils/dialogue/blockTree';
import { useScene } from './sceneContext';
import { WhoField } from './WhoField';

// The forms of what a scene does besides talking (H4.4); the scene page shows the one of the chosen step (H4.5).

type Form<T extends StudioConversationBlock> = { block: T; set: (patch: Partial<T>) => void; data: WorldLogicData };

/** Seconds with a decimal: 0.5 */
export const Seconds = ({ label, value, onChange }: { label: string; value: number; onChange: (seconds: number) => void }) => (
  <>
    <CommitInput
      ariaLabel={label}
      title={label}
      value={String(value)}
      style={{ width: 46 }}
      onCommit={(text) => {
        const seconds = Number(text.replace(',', '.'));
        if (text.trim() && Number.isFinite(seconds)) onChange(Math.min(60, Math.max(0, Math.round(seconds * 100) / 100)));
      }}
    />{' '}
    <span className="muted">s</span>
  </>
);

/** Inside “at the same time” the question does not arise: each part has its time */
export const useIsPart = (id: string) => {
  const { blocks } = useScene().scene.source.conversation;
  const list = locate(blocks, id)?.list;
  return !!list && findBlock(blocks, list.block)?.kind === 'together';
};
export const Waits = ({ block, value, onChange }: { block: string; value: boolean; onChange: (wait: boolean) => void }) => useIsPart(block) ? null : (
  <label className="muted" title="Off: the scene goes on at once, so two things can happen together">
    <input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} /> wait for it
  </label>
);

export const SoundForm = ({ block, set, data }: Form<StudioSoundBlock>) => {
  const { label, folder, extensions } = CHANNELS[block.channel];
  return (
    <>
      <strong>Sound</strong>
      <select
        aria-label="What to hear"
        value={block.do === 'play' ? `play:${block.channel}` : block.do === 'stop' ? `stop:${block.channel}` : block.do}
        onChange={(e) => {
          const [action, channel] = e.target.value.split(':') as [StudioSoundBlock['do'], StudioSoundChannel | undefined];
          // a file belongs to its folder
          set({ do: action, ...(channel && { channel, file: channel === block.channel ? block.file : '' }) });
        }}
      >
        <optgroup label="Play">
          {(Object.keys(CHANNELS) as StudioSoundChannel[]).map((channel) => (
            <option key={channel} value={`play:${channel}`}>
              play {CHANNELS[channel].label}
            </option>
          ))}
          <option value="cry">the cry of a Pokémon</option>
        </optgroup>
        <optgroup label="Stop">
          <option value="stop:bgm">stop the music</option>
          <option value="stop:bgs">stop the background noise</option>
          <option value="stop:me">stop the jingle</option>
          <option value="stop:se">stop all sounds</option>
          <option value="map_music">the map’s own music again</option>
        </optgroup>
      </select>
      {block.do === 'play' && (
        <>
          <ProjectFileField label={label.replace(/^an? /, '').replace(/^\w/, (c) => c.toUpperCase())} folder={folder} extensions={extensions} value={block.file} onChange={(file) => set({ file })} />
          <span className="muted">volume</span> <NumberField label="Volume" value={block.volume} min={0} max={100} onChange={(volume) => set({ volume: volume ?? 100 })} />
          <span className="muted">pitch</span> <NumberField label="Pitch" value={block.pitch} min={50} max={150} onChange={(pitch) => set({ pitch: pitch ?? 100 })} />
        </>
      )}
      {block.do === 'stop' && (block.channel === 'bgm' || block.channel === 'bgs' || block.channel === 'me') && (
        <>
          <span className="muted">fading for</span> <Seconds label="Fade out" value={block.seconds} onChange={(seconds) => set({ seconds })} />
        </>
      )}
      {block.do === 'cry' && (
        <PickSelect
          label="Pokémon"
          required
          options={[...ownPeople(data).map(({ key, name }) => ({ id: key, label: name })), ...data.creatures.map((id) => ({ id, label: id }))]}
          value={block.who ?? block.creature}
          onChange={(id) => set(isOwn(id) ? { who: id, creature: '' } : { who: undefined, creature: id })}
        />
      )}
    </>
  );
};

const Colour = ({ value, presets, onChange, last }: { value: number[]; presets: typeof TONES; onChange: (color: number[]) => void; last: string }) => {
  const known = Object.keys(presets).find((id) => presets[id].color.every((part, i) => part === value[i])) ?? '';
  const [own, setOwn] = useState(!known);
  return (
    <>
      <select
        aria-label="Colour"
        value={own ? '' : known}
        onChange={(e) => {
          setOwn(!e.target.value);
          if (e.target.value) onChange(presets[e.target.value].color);
        }}
      >
        {Object.entries(presets).map(([id, { label }]) => (
          <option key={id} value={id}>
            {label}
          </option>
        ))}
        <option value="">own colour…</option>
      </select>
      {own &&
        ['Red', 'Green', 'Blue', last].map((label, i) => (
          <NumberField key={label} label={label} value={value[i]} min={i < 3 && presets === TONES ? -255 : 0} max={255} onChange={(part) => onChange(value.map((old, at) => (at === i ? part ?? 0 : old)))} />
        ))}
    </>
  );
};

const SCREEN_LABELS: Record<StudioScreenBlock['do'], string> = { dark: 'goes dark', normal: 'is back to normal', tone: 'takes a colour', flash: 'flashes', shake: 'shakes', bars: 'gets black bars', bars_away: 'loses the black bars' };
export const ScreenForm = ({ block, set }: Form<StudioScreenBlock>) => (
  <>
    <strong>The screen</strong>
    <select
      aria-label="What the screen does"
      value={block.do}
      onChange={(e) => {
        const action = e.target.value as StudioScreenBlock['do'];
        set({ do: action, color: action === 'tone' ? TONES.night.color : action === 'flash' ? FLASHES.white.color : undefined, power: action === 'shake' ? 5 : undefined });
      }}
    >
      {(Object.keys(SCREEN_LABELS) as StudioScreenBlock['do'][]).map((action) => (
        <option key={action} value={action}>
          {SCREEN_LABELS[action]}
        </option>
      ))}
    </select>
    {block.do === 'tone' && <Colour value={block.color ?? TONES.night.color} presets={TONES} last="Grey" onChange={(color) => set({ color })} />}
    {block.do === 'flash' && <Colour value={block.color ?? FLASHES.white.color} presets={FLASHES} last="Strength" onChange={(color) => set({ color })} />}
    {block.do === 'shake' && (
      <>
        <span className="muted">strength</span> <NumberField label="Strength" value={block.power ?? 5} min={1} max={9} onChange={(power) => set({ power: power ?? 5 })} />
      </>
    )}
    <span className="muted">in</span> <Seconds label="How long" value={block.seconds} onChange={(seconds) => set({ seconds })} />
    <Waits block={block.id} value={block.wait} onChange={(wait) => set({ wait })} />
    {(block.do === 'dark' || block.do === 'tone') && <span className="muted">— stays until “back to normal” or the end of the scene</span>}
    {block.do === 'bars' && <span className="muted">— at the top and bottom, below the words; they stay until “bars away” or the end of the scene</span>}
  </>
);

export const BubbleForm = ({ block, set }: Form<StudioBubbleBlock>) => (
  <>
    <strong>Bubble over</strong>
    <WhoField label="Over whom" everyone party value={block.who} onChange={(who) => set({ who })} />
    <select aria-label="Bubble" value={block.emotion} onChange={(e) => set({ emotion: e.target.value as StudioBubbleBlock['emotion'] })}>
      {BUBBLES.map((emotion) => (
        <option key={emotion} value={emotion}>
          {BUBBLE_LABELS[emotion]}
        </option>
      ))}
    </select>
    <Waits block={block.id} value={block.wait} onChange={(wait) => set({ wait })} />
  </>
);

export const PictureForm = ({ block, set }: Form<StudioPictureBlock>) => (
  <>
    <strong>Picture</strong>
    <select aria-label="Picture does" value={block.do} onChange={(e) => set({ do: e.target.value as StudioPictureBlock['do'] })}>
      <option value="show">show</option>
      <option value="hide">take away</option>
    </select>
    {block.do === 'show' && <ProjectFileField label="Picture" folder="graphics/pictures" extensions={['.png']} value={block.file} onChange={(file) => set({ file })} />}
    <span className="muted">fading for</span> <Seconds label="Fade" value={block.seconds} onChange={(seconds) => set({ seconds })} />
    {block.do === 'show' && <span className="muted">— in the middle, above the map and below the words; gone at the end of the scene</span>}
  </>
);

/** "Verdale Harbour, x 12, y 7"; short: "Verdale Harbour", or the name of the spot. Nothing when it does not exist */
export const usePlaceName = (data: WorldLogicData, short = false) => {
  const [{ projectData }] = useGlobalState();
  return (to: StudioDoorTarget | null): string | undefined => {
    const at = to && arrivalOf(projectData, to);
    if (!to || !at) return undefined;
    const spot = to.spot && projectData.eventPlacements?.[at.map.dbSymbol]?.spots.find(({ key }) => key === to.spot);
    if (short) return (spot && spot.name) || data.mapName(at.map.id);
    return `${data.mapName(at.map.id)}, ${spot ? `on “${spot.name || spot.key}”` : to.door ? 'out of a door' : `x ${at.x}, y ${at.y}`}`;
  };
};

/** Picks a tile, a named spot or a door on the maps, in a window of its own: the page may scroll and be narrow */
export const PlaceWindow = ({ data, title, hint, start, onPick, onClose }: {
  data: WorldLogicData;
  title: string;
  hint: string;
  /** the map to begin with */
  start?: string;
  onPick: (to: StudioDoorTarget) => void;
  onClose: () => void;
}) => {
  const [{ projectData }] = useGlobalState();
  const pick = (to: Partial<StudioDoorTarget> & Pick<StudioDoorTarget, 'map' | 'x' | 'y'>) => onPick({ direction: 0, door: 0, spot: '', ...to });
  return createPortal(
    <WorldShell style={{ position: 'fixed', inset: 0, zIndex: 9000, background: 'rgba(0,0,0,.45)' }}>
      <PlaceDialog
        projectData={projectData}
        data={data}
        title={title}
        hint={(map) => (map ? hint : 'Pick a map.')}
        start={start}
        closeLabel="Close"
        style={{ inset: 40 }}
        onTile={(map, { x, y }) => pick({ map: map.id, x, y })}
        onSpot={(map, key) => {
          const spot = projectData.eventPlacements?.[map.dbSymbol]?.spots.find((s) => s.key === key);
          if (spot) pick({ map: map.id, x: spot.x, y: spot.y, spot: key, direction: spot.direction });
        }}
        onDoor={(map, uid) => {
          const at = arrivalOf(projectData, { map: map.id, x: 0, y: 0, direction: 0, door: uid, spot: '' });
          if (at) pick({ map: map.id, x: at.x, y: at.y, door: uid, direction: at.direction as StudioDoorTarget['direction'] });
        }}
        onClose={onClose}
      />
    </WorldShell>,
    document.body,
  );
};

const FACINGS: [StudioDoorTarget['direction'], string][] = [[0, 'as before'], [2, 'down'], [4, 'left'], [6, 'right'], [8, 'up']];
export const GoToForm = ({ block, set, data }: Form<StudioGoToBlock>) => {
  const [{ projectData }] = useGlobalState();
  const [open, setOpen] = useState(false);
  const { to } = block;
  const name = usePlaceName(data)(to);
  return (
    <>
      <strong>Go to</strong>
      <span className={name ? undefined : 'warn'}>{name ?? (to ? 'a map that does not exist' : 'nowhere yet')}</span>
      <button type="button" className={to ? undefined : 'primary'} onClick={() => setOpen(true)}>
        {to ? 'Somewhere else…' : 'Choose where…'}
      </button>
      {to && !to.door && !to.spot && (
        <>
          <span className="muted">facing</span>
          <select aria-label="Facing" value={to.direction} onChange={(e) => set({ to: { ...to, direction: Number(e.target.value) as StudioDoorTarget['direction'] } })}>
            {FACINGS.map(([direction, label]) => (
              <option key={direction} value={direction}>
                {label}
              </option>
            ))}
          </select>
        </>
      )}
      {open && (
        <PlaceWindow
          data={data}
          title="Where does the player go?"
          hint="Click the tile where the player stands then, a spot ⚑ or a door 🚪."
          start={to ? (mapById(projectData, to.map)?.dbSymbol as string | undefined) : undefined}
          onPick={(target) => {
            set({ to: { ...target, direction: target.direction || to?.direction || 0 } });
            setOpen(false);
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
};

export const BattleForm = ({ block, set, data }: Form<StudioBattleBlock>) => (
  <>
    <strong>Battle</strong>
    <select aria-label="Battle with" value={block.with} onChange={(e) => set({ with: e.target.value as StudioBattleBlock['with'] })}>
      <option value="trainer">with a trainer</option>
      <option value="wild">with a wild Pokémon</option>
    </select>
    {block.with === 'trainer' ? (
      <>
        <PickSelect label="Trainer" required options={data.trainerOptions} value={block.trainer} onChange={(trainer) => set({ trainer })} />
        <label className="muted" title="A battle in which a Pokémon of the player beat one of theirs, or fell, is a line in its life story: “Beat Vex”">
          remembered as a battle with{' '}
          <select aria-label="Remembered as a battle with" value={block.remember ?? ''} onChange={(e) => set({ remember: e.target.value || undefined })}>
            <option value="">whoever has this trainer as a job, or is talking</option>
            <option value="trainer">{block.trainer ? data.trainerName(block.trainer) : 'the trainer'} (the trainer’s name)</option>
            <option value="nobody">nobody: it is not told</option>
            {data.speakers.filter(({ key }) => !key.startsWith('@')).map(({ key, name }) => (
              <option key={key} value={key}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </>
    ) : (
      <>
        <PickSelect label="Pokémon" required options={data.creatures.map((id) => ({ id, label: id }))} value={block.creature} onChange={(creature) => set({ creature })} />
        level <NumberField label="Level" value={block.level} min={1} max={1000} onChange={(level) => set({ level: level ?? 1 })} />
        <label className="muted">
          <input type="checkbox" checked={block.canFlee} onChange={(e) => set({ canFlee: e.target.checked })} /> the player can run away
        </label>
      </>
    )}
    <label className="muted" title="Off: after a loss the player wakes up where they healed last, and nothing more of this scene happens">
      <input type="checkbox" checked={block.canLose} onChange={(e) => set({ canLose: e.target.checked })} /> losing is allowed
    </label>
  </>
);

/** Which of their Pokémon the player can choose, and what is said to the others (P1.3) */
export const ChoosePokemonForm = ({ block, set, data }: Form<StudioChoosePokemonBlock>) => {
  const { scene } = useScene();
  const { act, source } = scene;
  const sent = sendsChosenAway(source.conversation.blocks);
  return (
    <div>
      <strong>The player chooses a Pokémon</strong> <span className="muted">of the party, on the game’s own screen</span>
      <div style={{ margin: '6px 0 2px' }}>{block.asks.length ? 'which' : 'which: anybody'}</div>
      <div aria-label="Who can be chosen">
        <AskRows none value={block.asks} onChange={(asks) => set({ asks })} data={data} />
      </div>
      {block.asks.length > 0 && (
        <div className="form" style={{ marginTop: 6 }}>
          the others say{' '}
          <CommitInput ariaLabel="What is said about one that does not fit" placeholder="That one will not do." title="{chosen} is the one that does not fit: “{chosen} is not strong enough.”" value={block.refuse === null ? '' : source.text(block.refuse)} style={{ flex: 1, minWidth: 180 }} onCommit={(words) => act.writeRefusal(block.id, words)} />
        </div>
      )}
      <div style={{ display: 'grid', gap: 3, marginTop: 6 }}>
        <label>
          <input type="checkbox" checked={block.canCancel} onChange={(e) => set({ canCancel: e.target.checked })} /> the player may change their mind
        </label>
        <label>
          <input type="checkbox" checked={block.fallen} onChange={(e) => set({ fallen: e.target.checked })} /> one that has fallen can be chosen
        </label>
        <label title="Whoever leaves must not be the only one that can fight. Ticked by itself when the scene sends the chosen one away">
          <input type="checkbox" checked={block.notLast ?? sent} onChange={(e) => set({ notLast: e.target.checked === sent ? undefined : e.target.checked })} /> not the last one that can fight
          {block.notLast === undefined && sent && <span className="muted"> (the scene sends it away)</span>}
        </label>
      </div>
      <div className="muted" style={{ marginTop: 4 }}>Eggs can never be chosen.</div>
    </div>
  );
};

export const SceneForm = ({ value, own, onChange, data, character }: { value: string; /** a scene cannot play itself */ own: string; onChange: (scene: string) => void; data: WorldLogicData; character: string }) => (
  <>
    <strong>Play the scene</strong>
    <ScenePick value={value} options={data.conversations.filter((id) => id !== own)} suggested={`${own === 'scene' ? character || 'new' : own}_part`} character={character} onChange={onChange} />
    <span className="muted">— then this one goes on</span>
  </>
);
