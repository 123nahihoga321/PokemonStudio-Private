import React, { useMemo, useState } from 'react';
import type { StudioCameraBlock, StudioConversationBlock, StudioElsewhereBlock, StudioGatherBlock, StudioHopBlock, StudioLook, StudioPersonBlock, StudioPersonTarget, StudioPlaceTarget, StudioPoseBlock, StudioTurnBlock, StudioWalkBlock, StudioWalkTarget } from '@modelEntities/conversation';
import { EVERYONE, walkConversationBlocks } from '@modelEntities/conversation';
import type { StudioDirection } from '@modelEntities/eventPlacements';
import type { StudioDoorTarget } from '@modelEntities/job';
import { NumberField } from '@components/worldLogic/fields';
import { isOwn, OWN_CHOSEN, OWN_PARTY } from '@modelEntities/ownPokemon';
import { mapOfScene } from '@utils/memory/sceneStarts';
import { ProjectFileField } from '@components/worldLogic/ProjectFileField';
import { PoseParts } from '@components/world/mapView/PoseParts';
import { useOpenUsage } from '@hooks/useProjectUsage';
import { useGlobalState } from '@src/GlobalStateProvider';
import { personName } from '@utils/dialogue/stepLabels';
import { mapById } from '@utils/map/mapJobs';
import { PlaceWindow, Seconds, useIsPart, usePlaceName } from './SceneBlocks';
import { useScene } from './sceneContext';
import { WhoField } from './WhoField';

// The forms of steps that move people and the camera (H5.1).

type Form<T extends StudioConversationBlock> = { block: T; set: (patch: Partial<T>) => void };
const DIRECTIONS: [StudioDirection, string][] = [[2, 'down'], [4, 'left'], [6, 'right'], [8, 'up']];

const Side = ({ label, value, onChange }: { label: string; value: StudioDirection; onChange: (direction: StudioDirection) => void }) => (
  <select aria-label={label} value={value} onChange={(e) => onChange(Number(e.target.value) as StudioDirection)}>
    {DIRECTIONS.map(([direction, name]) => (
      <option key={direction} value={direction}>
        {name}
      </option>
    ))}
  </select>
);

const Meanwhile = ({ block, value, onChange }: { block: string; value: boolean; onChange: (wait: boolean) => void }) => useIsPart(block) ? null : (
  <label className="muted" title="On: the next step begins at once. Before a battle, “Go to” and the end of the scene everybody arrives">
    <input type="checkbox" checked={!value} onChange={(e) => onChange(!e.target.checked)} /> the scene goes on meanwhile
  </label>
);

/** The map to begin with: where the last steps before this one happened, else where the scene starts, else where the main character stands */
const useStartMap = (id: string) => {
  const [{ projectData }] = useGlobalState();
  const { conversation } = useScene().scene.source;
  let map: number | undefined = mapOfScene(projectData, conversation.dbSymbol) ?? projectData.characters?.[conversation.character]?.places[0]?.map;
  let over = false;
  let home: number | undefined;
  walkConversationBlocks(conversation.blocks, (block) => {
    over ||= block.id === id;
    if (block.kind === 'elsewhere' && !over) {
      if (block.do === 'back') map = home ?? map;
      else if (block.to) [home, map] = [home ?? map, block.to.map];
      if (block.do === 'back') home = undefined;
      return;
    }
    const to = block.kind === 'go_to' ? block.to : 'to' in block && block.to && 'at' in block.to ? block.to.at : null;
    if (to && !over) map = to.map;
  });
  return map === undefined ? undefined : (mapById(projectData, map)?.dbSymbol as string | undefined);
};

/** A tile, a spot or a door, by its name, with the window to pick another */
const PlaceField = ({ id, at, title, onChange }: { id: string; at: StudioDoorTarget | undefined; title: string; onChange: (at: StudioDoorTarget) => void }) => {
  const [{ projectData }] = useGlobalState();
  const { data } = useScene().scene.source;
  const [open, setOpen] = useState(false);
  const start = useStartMap(id);
  const name = usePlaceName(data)(at ?? null);
  return (
    <>
      <span className={name ? undefined : 'warn'}>{name ?? (at ? 'a map that does not exist' : 'nowhere yet')}</span>
      <button type="button" className={at ? undefined : 'primary'} onClick={() => setOpen(true)}>
        {at ? 'Somewhere else…' : 'Choose where…'}
      </button>
      {open && (
        <PlaceWindow
          data={data}
          title={title}
          hint="Click a tile, a spot ⚑ or a door 🚪 (in front of it)."
          start={at ? (mapById(projectData, at.map)?.dbSymbol as string | undefined) : start}
          onPick={(to) => {
            setOpen(false);
            onChange(to);
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
};

const SOMEBODY = (who: string) => (who === 'player' ? 'this' : 'player');
const LOOKS = { '': 'as they come', side: 'looks …', at: 'looks at', away: 'looks away from' };
const LookField = ({ who, look, onChange, optional }: { who: string; look: StudioLook | null; onChange: (look: StudioLook | null) => void; optional?: boolean }) => {
  const kind = !look ? '' : 'direction' in look ? 'side' : look.away ? 'away' : 'at';
  return (
    <>
      <select
        aria-label={optional ? 'When they are there' : 'Looks where'}
        value={kind}
        onChange={(e) => {
          const next = e.target.value;
          const other = look && 'who' in look ? look.who : SOMEBODY(who);
          onChange(!next ? null : next === 'side' ? { direction: 2 } : { who: other, away: next === 'away' });
        }}
      >
        {(Object.keys(LOOKS) as (keyof typeof LOOKS)[]).filter((key) => key || optional).map((key) => (
          <option key={key} value={key}>
            {LOOKS[key]}
          </option>
        ))}
      </select>
      {look && 'direction' in look && <Side label="To which side" value={look.direction} onChange={(direction) => onChange({ direction })} />}
      {look && 'who' in look && <WhoField label="At whom" value={look.who} without={[who]} onChange={(other) => onChange({ ...look, who: other })} />}
    </>
  );
};

/** How long it takes, when that is certain; what the author should know about it */
const Moment = ({ id, who }: { id: string; who: string }) => {
  const { moments, names } = useScene();
  const open = useOpenUsage();
  const { walk, hint } = moments.get(id) ?? {};
  const character = who.startsWith('@') || who.startsWith('+') || isOwn(who) || who === 'player' ? '' : who === 'this' ? '' : who;
  return (
    <>
      {walk && (
        <div className="muted" aria-label="How far">
          {walk.tiles} {walk.tiles === 1 ? 'tile' : 'tiles'}, about {Math.round(walk.seconds * 10) / 10} s
        </div>
      )}
      {hint && (
        <div className="hint" role="note">
          {hint}{' '}
          {character && (
            <button type="button" onClick={() => open({ source: 'character', name: character })}>
              Open {personName(character, names)}
            </button>
          )}
        </div>
      )}
    </>
  );
};

const WHERE: Record<StudioWalkTarget['kind'], string> = { place: 'to a place', person: 'to somebody', behind: 'behind somebody', steps: 'some steps', out: 'out of the picture' };
export const WalkForm = ({ block, set }: Form<StudioWalkBlock>) => {
  const { who, to } = block;
  const kind = to?.kind ?? 'place';
  const choose = (next: StudioWalkTarget['kind']) => {
    const other = to && 'who' in to ? to.who : SOMEBODY(who);
    if (next === 'place') set({ to: null });
    if (next === 'person') set({ to: { kind: next, who: other, side: 'any' } });
    if (next === 'behind') set({ to: { kind: next, who: other }, wait: false });
    if (next === 'steps') set({ to: { kind: next, direction: 2, count: 3 } });
    if (next === 'out') set({ to: { kind: next }, look: null });
  };
  return (
    <>
      <div className="form">
        <WhoField label="Who walks" value={who} onChange={(next) => set({ who: next })} />
        <select aria-label="How fast" value={block.pace} onChange={(e) => set({ pace: e.target.value as StudioWalkBlock['pace'] })}>
          <option value="slow">walks slowly</option>
          <option value="walk">walks</option>
          <option value="run">runs</option>
        </select>
        <select aria-label="Where to" value={kind} onChange={(e) => choose(e.target.value as StudioWalkTarget['kind'])}>
          {(Object.keys(WHERE) as StudioWalkTarget['kind'][])
            .filter((key) => key !== 'out' || who !== 'player' || kind === 'out')
            .map((key) => (
              <option key={key} value={key}>
                {WHERE[key]}
              </option>
            ))}
        </select>
      </div>
      <div className="form">
        {kind === 'place' && <PlaceField id={block.id} at={to?.kind === 'place' ? to.at : undefined} title="Where do they walk to?" onChange={(at) => set({ to: { kind: 'place', at } })} />}
        {to?.kind === 'person' && <PersonField who={who} to={to} onChange={(next) => set({ to: next })} />}
        {to?.kind === 'behind' && <WhoField label="Behind whom" value={to.who} without={[who]} onChange={(other) => set({ to: { ...to, who: other } })} />}
        {to?.kind === 'steps' && (
          <>
            <NumberField label="How many steps" value={to.count} min={1} max={100} onChange={(count) => set({ to: { ...to, count: count ?? 1 } })} />
            <Side label="Which way" value={to.direction} onChange={(direction) => set({ to: { ...to, direction } })} />
          </>
        )}
      </div>
      {!!block.via?.length && kind !== 'steps' && kind !== 'behind' && (
        <div className="form">
          <span className="muted">through {block.via.map(({ x, y }) => `${x}, ${y}`).join(' · ')}</span>
          <button type="button" title="Without the tiles the way was pulled over on the stage" onClick={() => set({ via: undefined })}>
            The shortest way again
          </button>
        </div>
      )}
      {kind !== 'out' && kind !== 'behind' && (
        <div className="form">
          <span className="muted">then</span>
          <LookField who={who} look={block.look} optional onChange={(look) => set({ look })} />
        </div>
      )}
      <div className="form">
        <Meanwhile block={block.id} value={block.wait} onChange={(wait) => set({ wait })} />
      </div>
      {kind === 'behind' && <div className="muted">For as long as that one walks: put this step before theirs. Whoever is led away leaves the picture with them.</div>}
      {kind === 'out' && <div className="muted">The nearest way out of what the camera shows; they are gone when they get there.</div>}
      <Moment id={block.id} who={who} />
    </>
  );
};

const PersonField = ({ who, to, onChange, side = true }: { who: string; to: StudioPersonTarget; onChange: (to: StudioPersonTarget) => void; side?: boolean }) => (
  <>
    {side && (
      <select aria-label="Which side of them" value={to.side} onChange={(e) => onChange({ ...to, side: e.target.value as StudioPersonTarget['side'] })}>
        <option value="any">next to</option>
        <option value="front">in front of</option>
      </select>
    )}
    <WhoField label="Whom" value={to.who} without={side ? [who] : []} onChange={(other) => onChange({ ...to, who: other })} />
  </>
);

export const TurnForm = ({ block, set }: Form<StudioTurnBlock>) => (
  <>
    <div className="form">
      <WhoField label="Who looks" everyone party value={block.who} onChange={(who) => set({ who })} />
      <LookField who={block.who} look={block.look} onChange={(look) => look && set({ look })} />
    </div>
    {'who' in block.look && (
      <div className="form">
        <label className="muted" title="Until they walk or the scene ends">
          <input type="checkbox" checked={block.keep} onChange={(e) => set({ keep: e.target.checked })} /> keeps looking, also when that one walks
        </label>
      </div>
    )}
    {block.who === EVERYONE && <div className="muted">Everybody the camera shows except the player: named people, background people, extras. Whoever is walking walks on.</div>}
    {block.who === 'player' && <div className="muted">From here on the player no longer turns to whoever speaks.</div>}
  </>
);

/** A place or somebody: where someone appears, what the camera looks at */
const Target = ({ id, who, to, title, side, onChange }: { id: string; who: string; to: StudioPlaceTarget | StudioPersonTarget | null; title: string; side: boolean; onChange: (to: StudioPlaceTarget | StudioPersonTarget | null) => void }) => (
  <>
    <select aria-label="Where" value={to?.kind ?? 'place'} onChange={(e) => onChange(e.target.value === 'person' ? { kind: 'person', who: SOMEBODY(who), side: 'any' } : null)}>
      <option value="place">{side ? 'on a tile' : 'a place'}</option>
      <option value="person">{side ? 'beside somebody' : 'somebody'}</option>
    </select>
    {to?.kind === 'person' ? (
      <PersonField who={who} to={to} side={side} onChange={onChange} />
    ) : (
      <PlaceField id={id} at={to?.at} title={title} onChange={(at) => onChange({ kind: 'place', at })} />
    )}
  </>
);

export const PersonForm = ({ block, set }: Form<StudioPersonBlock>) => (
  <>
    <div className="form">
      <WhoField label="Who" party={block.do === 'disappear'} value={block.who} onChange={(who) => set({ who })} />
      <select aria-label="Comes or goes" value={block.do} onChange={(e) => set({ do: e.target.value as StudioPersonBlock['do'], ...(block.who === OWN_PARTY && { who: OWN_CHOSEN }) })}>
        <option value="appear">appears</option>
        <option value="disappear">is gone</option>
      </select>
    </div>
    {block.do === 'appear' && (
      <>
        <div className="form">
          <Target id={block.id} who={block.who} to={block.to} side title="Where do they appear?" onChange={(to) => set({ to })} />
        </div>
        <div className="form">
          <span className="muted">looking</span>
          <select aria-label="Looking" value={block.direction} onChange={(e) => set({ direction: Number(e.target.value) as StudioPersonBlock['direction'] })}>
            <option value={0}>{block.to?.kind === 'person' ? 'at them' : 'as the spot says, else down'}</option>
            {DIRECTIONS.map(([direction, name]) => (
              <option key={direction} value={direction}>
                {name}
              </option>
            ))}
          </select>
        </div>
      </>
    )}
    <div className="form">
      <span className="muted">fading for</span> <Seconds label="Fade" value={block.seconds} onChange={(seconds) => set({ seconds })} /> <span className="muted">(0: at once)</span>
    </div>
    {block.do === 'appear' && <div className="muted">Also puts somebody who is here already on another tile: in the dark, nobody sees it.</div>}
    {isOwn(block.who) && <div className="muted">{block.do === 'appear' ? 'The real one, as it is now: its form, its colours. It stays in the party; the scene only shows it, and when the talk is over it leaves by itself.' : 'Only out of the picture: it stays in the party.'}</div>}
    <Moment id={block.id} who={block.who} />
  </>
);

/** The party comes out round a place (P2) */
export const GatherForm = ({ block, set }: Form<StudioGatherBlock>) => {
  const [{ projectData }] = useGlobalState();
  const invisible = useMemo(() => Object.values(projectData.pokemon ?? {}).filter(({ forms }) => !(forms[0]?.resources as { character?: string } | undefined)?.character).map(({ dbSymbol }) => dbSymbol as string), [projectData.pokemon]);
  return (
    <>
      <div className="form">
        <strong>The party gathers</strong>
        <select aria-label="Around what" value={block.around?.kind ?? 'place'} onChange={(e) => set({ around: e.target.value === 'person' ? { kind: 'person', who: 'this', side: 'any' } : null })}>
          <option value="person">around</option>
          <option value="place">at a place</option>
        </select>
        {block.around?.kind === 'person' ? (
          <WhoField label="Around whom" value={block.around.who} onChange={(who) => set({ around: { kind: 'person', who, side: 'any' } })} />
        ) : (
          <PlaceField id={block.id} at={block.around?.at} title="Where does the party gather?" onChange={(at) => set({ around: { kind: 'place', at } })} />
        )}
      </div>
      <label>
        <input type="checkbox" checked={block.fallen} onChange={(e) => set({ fallen: e.target.checked })} /> also those that have fallen <span className="muted">(they stand still)</span>
      </label>
      <div className="muted">One after the other, each on a free tile at most three steps away, looking at the middle. Who is in the picture already stays where they are. Eggs are never shown. When the talk is over they leave by themselves.</div>
      {invisible.length > 0 && (
        <div className="muted" role="note">
          Without a walking picture in the database, so not to be seen: {invisible.slice(0, 5).join(', ')}
          {invisible.length > 5 ? ` and ${invisible.length - 5} more` : ''}.
        </div>
      )}
      <Moment id={block.id} who="" />
    </>
  );
};

export const HopForm = ({ block, set }: Form<StudioHopBlock>) => (
  <div className="form">
    <WhoField label="Who hops" party value={block.who} onChange={(who) => set({ who })} />
    <span className="muted">hops</span> <NumberField label="How often" value={block.times} min={1} max={5} onChange={(times) => set({ times: times ?? 1 })} /> <span className="muted">×</span>
    <Meanwhile block={block.id} value={block.wait} onChange={(wait) => set({ wait })} />
  </div>
);

/** A part of a picture with 4 x 4 of them, picked by looking at it */
export const PoseForm = ({ block, set }: Form<StudioPoseBlock>) => {
  const { do: action, who, picture, motion } = block;
  return (
    <>
      <div className="form">
        <WhoField label="Who" value={who} onChange={(next) => set({ who: next })} />
        <select aria-label="Pose begins or ends" value={action} onChange={(e) => set({ do: e.target.value as StudioPoseBlock['do'] })}>
          <option value="take">takes a pose</option>
          <option value="end">ends the pose</option>
        </select>
        {action === 'take' && <ProjectFileField label="Picture of the pose" folder="graphics/characters" extensions={['.png']} value={picture} onChange={(next) => set({ picture: next })} />}
      </div>
      {action === 'take' && (
        <PoseParts value={block} set={set} time={<Seconds label="How long" value={block.seconds} onChange={(seconds) => set({ seconds })} />}>
          {motion === 'once' && <Meanwhile block={block.id} value={block.wait} onChange={(wait) => set({ wait })} />}
        </PoseParts>
      )}
      <div className="muted">{action === 'take' ? 'Until they walk, “ends the pose”, or the end of the scene. The picture has four rows of four parts, as those of people who walk.' : 'They look as before.'}</div>
      <Moment id={block.id} who={who} />
    </>
  );
};

export const CameraForm = ({ block, set }: Form<StudioCameraBlock>) => (
  <>
    <div className="form">
      <strong>The camera</strong>
      <select
        aria-label="What the camera does"
        value={block.do}
        onChange={(e) => {
          const action = e.target.value as StudioCameraBlock['do'];
          set({ do: action, to: action === 'back' ? null : action === 'follow' ? (block.to?.kind === 'person' ? block.to : { kind: 'person', who: 'this', side: 'any' }) : block.to });
        }}
      >
        <option value="go">looks at</option>
        <option value="follow">follows</option>
        <option value="back">goes back to the player</option>
      </select>
      {block.do === 'go' && <Target id={block.id} who="" to={block.to} side={false} title="What does the camera look at?" onChange={(to) => set({ to })} />}
      {block.do === 'follow' && <PersonField who="" side={false} to={block.to?.kind === 'person' ? block.to : { kind: 'person', who: 'this', side: 'any' }} onChange={(to) => set({ to })} />}
    </div>
    <div className="form">
      <span className="muted">in</span> <Seconds label="How long" value={block.seconds} onChange={(seconds) => set({ seconds })} />
      <select aria-label="How it moves" value={block.soft ? 'soft' : 'even'} onChange={(e) => set({ soft: e.target.value === 'soft' })}>
        <option value="soft">softly</option>
        <option value="even">evenly</option>
      </select>
      <Meanwhile block={block.id} value={block.wait} onChange={(wait) => set({ wait })} />
    </div>
    {block.do !== 'back' && <div className="muted">On the map that is shown, or one linked beside it; for another map there is “meanwhile, somewhere else”. It stays there until “back to the player” or the end of the scene.</div>}
  </>
);

/** Another place without the player, and back (H5.3d) */
export const ElsewhereForm = ({ block, set }: Form<StudioElsewhereBlock>) => (
  <>
    <div className="form">
      <select aria-label="Shows what" value={block.do} onChange={(e) => set({ do: e.target.value as StudioElsewhereBlock['do'], ...(e.target.value === 'back' && { to: null, name: false }) })}>
        <option value="show">meanwhile, somewhere else</option>
        <option value="back">back to the player</option>
      </select>
      {block.do === 'show' && <PlaceField id={block.id} at={block.to ?? undefined} title="Which place is shown?" onChange={(to) => set({ to })} />}
    </div>
    <div className="form">
      <span className="muted">through black, each way</span> <Seconds label="Through black" value={block.seconds} onChange={(seconds) => set({ seconds })} /> <span className="muted">(0: a cut)</span>
      {block.do === 'show' && (
        <label className="muted" title="The sign the game shows when one walks into a place that has one">
          <input type="checkbox" checked={block.name} onChange={(e) => set({ name: e.target.checked })} /> with the name of the place
        </label>
      )}
    </div>
    <div className="muted">
      {block.do === 'show'
        ? 'The people who are there at this moment, without the player. It is no visit: no quest hears of it, and one cannot fly there because of it. Until “back to the player”, another “meanwhile”, or the end of the scene.'
        : 'On the very tile they were on, with everybody around them as the scene left them.'}
    </div>
    {block.do === 'show' && <div className="muted">The game does not count it as something the player knows: for that, let the player learn a fact.</div>}
  </>
);
