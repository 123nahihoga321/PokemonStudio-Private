import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { PickSelect } from '@components/worldLogic/PickSelect';
import { WorldShell } from '@components/worldLogic/WorldShell';
import { PlaceDialog } from '@components/world/mapView/PlaceDialog';
import type { ScenePlay } from '@hooks/useScenePlay';
import { useGlobalState } from '@src/GlobalStateProvider';
import { checkpointTitle } from '@utils/checkpoints/checkpointFacts';
import { arrivalOf, mapById } from '@utils/map/mapJobs';

const FULL: React.CSSProperties = { flexBasis: '100%', display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' };
const PLACE = 'a place';

/** ▶ Play, and next to it where and when in the story it starts. Its parent is a row that wraps */
export const PlayScene = ({ play }: { play: ScenePlay }) => {
  const [open, setOpen] = useState(false);
  const { asking, setAsking, warnings } = play;
  const [{ projectData }] = useGlobalState();
  return (
    <>
      <span style={{ display: 'inline-flex', gap: 2, alignItems: 'center', minWidth: 0, maxWidth: '100%' }}>
        <button type="button" className="primary" style={{ flex: 'none', whiteSpace: 'nowrap' }} title="Saves the project, then starts the game there and plays this scene at once (debug mode, with saves of its own)" onClick={() => play.start()}>
          ▶ Play
        </button>
        <button type="button" aria-expanded={open} aria-label="Where and when it is played" title={`${play.place} · ${play.when}\nChoose where and when in the story it is played`} style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} onClick={() => setOpen(!open)}>
          {play.place} · {play.when}
          {play.asIf ? ', as if…' : ''} {open ? '▴' : '▾'}
        </button>
      </span>
      {open && (
        <div role="group" aria-label="Where and when" style={FULL}>
          <label className="muted">
            where{' '}
            <select
              aria-label="Where it is played"
              value={play.nextTo ? `to ${play.nextTo}` : play.where ? PLACE : ''}
              onChange={(e) => (e.target.value.startsWith('to ') ? play.choosePlace({ nextTo: e.target.value.slice(3) }) : setAsking({ what: 'place', keep: true }))}
            >
              {!play.where && <option value="">asked when you press Play</option>}
              {play.people.map(({ who, label }) => (
                <option key={who} value={`to ${who}`}>
                  next to {label}
                </option>
              ))}
              <option value={PLACE}>{play.where && 'place' in play.where ? play.place : 'a place on a map…'}</option>
            </select>
          </label>
          {play.where && 'place' in play.where && (
            <button type="button" onClick={() => setAsking({ what: 'place', keep: true })}>
              Another place…
            </button>
          )}
          <span className="muted">when</span>
          <PickSelect label="When it is played" none="a new game" options={play.checkpoints.map((entry) => ({ id: entry.dbSymbol, label: checkpointTitle(entry, play.data) }))} value={play.chosen?.dbSymbol ?? ''} onChange={play.choose} />
          {play.asIf && <span className="muted">with what “As if” changes on this map</span>}
          {!asking && warnings.map((warning) => <div key={warning} className="warn" style={{ flexBasis: '100%' }}>⚠ {warning}</div>)}
        </div>
      )}
      {asking?.what === 'warning' && (
        <div role="alertdialog" aria-label="Before it is played" style={FULL}>
          {warnings.map((warning) => (
            <div key={warning} className="warn" style={{ flexBasis: '100%' }}>
              ⚠ {warning}
            </div>
          ))}
          {play.withParty.slice(0, 5).map((checkpoint) => (
            <button key={checkpoint.dbSymbol} type="button" className="primary" onClick={() => play.startWith(checkpoint)}>
              ▶ From “{checkpointTitle(checkpoint, play.data)}”
            </button>
          ))}
          <button type="button" onClick={play.startAnyway}>
            Play anyway
          </button>
          <button type="button" onClick={() => setAsking(undefined)}>
            Cancel
          </button>
          {warnings.some((warning) => /no Pokémon/.test(warning)) && !play.withParty.length && <span className="muted">World › Checkpoints: a checkpoint can have a party.</span>}
        </div>
      )}
      {asking?.what === 'place' &&
        createPortal(
          <WorldShell style={{ position: 'fixed', inset: 0, zIndex: 9000, background: 'rgba(0,0,0,.45)' }}>
            <PlaceDialog
              projectData={projectData}
              data={play.data}
              title="Where is the scene played?"
              hint={(map) => (map ? 'Click the tile where the player stands. It is remembered on this PC for this scene.' : 'Pick a map.')}
              start={play.where && 'place' in play.where ? (mapById(projectData, play.where.place.map)?.dbSymbol as string | undefined) : undefined}
              closeLabel="Close"
              style={{ inset: 40 }}
              onTile={(map, { x, y }) => play.answerPlace({ map: map.id, x, y, direction: 2 })}
              onSpot={(map, key) => {
                const spot = projectData.eventPlacements?.[map.dbSymbol]?.spots.find((one) => one.key === key);
                if (spot) play.answerPlace({ map: map.id, x: spot.x, y: spot.y, direction: spot.direction });
              }}
              onDoor={(map, uid) => {
                const at = arrivalOf(projectData, { map: map.id, x: 0, y: 0, direction: 0, door: uid, spot: '' });
                if (at) play.answerPlace({ map: map.id, x: at.x, y: at.y, direction: ([2, 4, 6, 8] as const).find((direction) => direction === at.direction) ?? 2 });
              }}
              onClose={() => setAsking(undefined)}
            />
          </WorldShell>,
          document.body,
        )}
    </>
  );
};
