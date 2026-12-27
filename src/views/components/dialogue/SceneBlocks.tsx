import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BUBBLES,
  type StudioBattleBlock,
  type StudioBubbleBlock,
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
import { ProjectFileField } from '@components/worldLogic/ProjectFileField';
import { PersonSelect } from '@components/worldLogic/FactFields';
import { CommitInput, WorldShell } from '@components/worldLogic/WorldShell';
import type { WorldLogicData } from '@components/worldLogic/worldLogicData';
import { PlaceDialog } from '@components/world/mapView/PlaceDialog';
import { useGlobalState } from '@src/GlobalStateProvider';
import { arrivalOf, mapById } from '@utils/map/mapJobs';
import { ScenePick } from './ScenePick';

// The one-row forms of what a scene does besides talking (H4.4).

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

const Waits = ({ value, onChange }: { value: boolean; onChange: (wait: boolean) => void }) => (
  <label className="muted" title="Off: the scene goes on at once, so two things can happen together">
    <input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} /> wait for it
  </label>
);

export const CHANNELS: Record<StudioSoundChannel, { label: string; folder: string; extensions: string[] }> = {
  se: { label: 'a sound', folder: 'audio/se', extensions: ['.ogg', '.mp3', '.wav'] },
  me: { label: 'a jingle', folder: 'audio/me', extensions: ['.ogg', '.mp3', '.wav', '.mid'] },
  bgm: { label: 'music', folder: 'audio/bgm', extensions: ['.ogg', '.mp3', '.wav', '.mid'] },
  bgs: { label: 'background noise', folder: 'audio/bgs', extensions: ['.ogg', '.mp3', '.wav'] },
};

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
      {block.do === 'cry' && <PickSelect label="Pokémon" required options={data.creatures.map((id) => ({ id, label: id }))} value={block.creature} onChange={(creature) => set({ creature })} />}
    </>
  );
};

/** Colours the screen can take; all can be changed afterwards */
const TONES: Record<string, { label: string; color: number[] }> = {
  night: { label: 'night', color: [-85, -85, -20, 0] },
  sunset: { label: 'sunset', color: [40, -20, -50, 0] },
  memory: { label: 'a memory (grey)', color: [0, 0, 0, 200] },
  danger: { label: 'danger (red)', color: [80, -60, -60, 0] },
  white: { label: 'white', color: [255, 255, 255, 0] },
};
const FLASHES: Record<string, { label: string; color: number[] }> = {
  white: { label: 'white', color: [255, 255, 255, 255] },
  red: { label: 'red', color: [255, 60, 60, 200] },
  yellow: { label: 'yellow', color: [255, 230, 120, 220] },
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

const SCREEN_LABELS: Record<StudioScreenBlock['do'], string> = { dark: 'goes dark', normal: 'is back to normal', tone: 'takes a colour', flash: 'flashes', shake: 'shakes' };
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
    <Waits value={block.wait} onChange={(wait) => set({ wait })} />
    {(block.do === 'dark' || block.do === 'tone') && <span className="muted">— stays until “back to normal” or the end of the scene</span>}
  </>
);

const BUBBLE_LABELS: Record<StudioBubbleBlock['emotion'], string> = {
  exclamation: '❗ surprised', exclamation2: '‼ shocked', interrogation: '❓ question', music: '♪ humming', love: '♥ in love', joy: '😄 joy', happy: '🙂 happy', sad: '😢 sad', angry: '💢 angry', sulk: '😒 sulking', nocomment: '… speechless', poison: '☠ poisoned',
};
export const BubbleForm = ({ block, set, data }: Form<StudioBubbleBlock>) => (
  <>
    <strong>Bubble over</strong>
    <select aria-label="Over whom" value={block.who === 'this' || block.who === 'player' ? block.who : 'someone'} onChange={(e) => set({ who: e.target.value === 'someone' ? data.speakers[0]?.key ?? 'this' : e.target.value })}>
      <option value="this">this person</option>
      <option value="player">the player</option>
      {data.speakers.length > 0 && <option value="someone">someone else…</option>}
    </select>
    {block.who !== 'this' && block.who !== 'player' && <PersonSelect none="this person" value={block.who} onChange={(who) => set({ who: who || 'this' })} data={data} />}
    <select aria-label="Bubble" value={block.emotion} onChange={(e) => set({ emotion: e.target.value as StudioBubbleBlock['emotion'] })}>
      {BUBBLES.map((emotion) => (
        <option key={emotion} value={emotion}>
          {BUBBLE_LABELS[emotion]}
        </option>
      ))}
    </select>
    <Waits value={block.wait} onChange={(wait) => set({ wait })} />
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

/** "Verdale Harbour, x 12, y 7", or what is wrong */
export const usePlaceName = (data: WorldLogicData) => {
  const [{ projectData }] = useGlobalState();
  return (to: StudioDoorTarget | null): string | undefined => {
    const at = to && arrivalOf(projectData, to);
    if (!to || !at) return undefined;
    const spot = to.spot && projectData.eventPlacements?.[at.map.dbSymbol]?.spots.find(({ key }) => key === to.spot);
    return `${data.mapName(at.map.id)}, ${spot ? `on “${spot.name || spot.key}”` : to.door ? 'out of a door' : `x ${at.x}, y ${at.y}`}`;
  };
};

const FACINGS: [StudioDoorTarget['direction'], string][] = [[0, 'as before'], [2, 'down'], [4, 'left'], [6, 'right'], [8, 'up']];
export const GoToForm = ({ block, set, data }: Form<StudioGoToBlock>) => {
  const [{ projectData }] = useGlobalState();
  const [open, setOpen] = useState(false);
  const { to } = block;
  const name = usePlaceName(data)(to);
  const pick = (target: Omit<StudioDoorTarget, 'door' | 'spot' | 'direction'> & Partial<StudioDoorTarget>) => {
    set({ to: { direction: to?.direction ?? 0, door: 0, spot: '', ...target } });
    setOpen(false);
  };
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
      {open &&
        createPortal(
          // the page may scroll and be narrow: the maps get the whole window
          <WorldShell style={{ position: 'fixed', inset: 0, zIndex: 9000, background: 'rgba(0,0,0,.45)' }}>
            <PlaceDialog
              projectData={projectData}
              data={data}
              title="Where does the player go?"
              hint={(map) => (map ? 'Click the tile where the player stands then, a spot ⚑ or a door 🚪.' : 'Pick a map.')}
              start={to ? (mapById(projectData, to.map)?.dbSymbol as string | undefined) : undefined}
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
              onClose={() => setOpen(false)}
            />
          </WorldShell>,
          document.body,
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
      <PickSelect label="Trainer" required options={data.trainerOptions} value={block.trainer} onChange={(trainer) => set({ trainer })} />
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

/** What can follow a battle, with what the author should know about it */
export const battleOutcomes = (block: StudioBattleBlock): { key: 'win' | 'lose' | 'flee'; title: string; hint?: string }[] => [
  { key: 'win', title: block.with === 'wild' ? 'If the player wins or catches it' : 'If the player wins' },
  ...(block.canLose ? [{ key: 'lose' as const, title: 'If the player loses', hint: 'Their Pokémon have fainted: add the effect “Heal the party” before they walk on.' }] : []),
  ...(block.with === 'wild' && block.canFlee ? [{ key: 'flee' as const, title: 'If one of them gets away' }] : []),
];

export const SceneForm = ({ value, own, onChange, data, character }: { value: string; /** a scene cannot play itself */ own: string; onChange: (scene: string) => void; data: WorldLogicData; character: string }) => (
  <>
    <strong>Play the scene</strong>
    <ScenePick value={value} options={data.conversations.filter((id) => id !== own)} suggested={`${own === 'scene' ? character || 'new' : own}_part`} character={character} onChange={onChange} />
    <span className="muted">— then this one goes on</span>
  </>
);
