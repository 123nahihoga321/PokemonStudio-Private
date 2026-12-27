import React, { useState } from 'react';
import { jobOf } from '@modelEntities/job';
import { leadTo, makePair, mapById } from '@utils/map/mapJobs';
import { PlaceDialog } from './PlaceDialog';
import type { MapView } from './useMapView';

type Props = { view: MapView; /** the door that needs somewhere to lead */ uid: number; onClose: () => void };

/** Where a door leads: pick a map, then click on its picture. A click makes the door on the other side too, unless told not to */
export const DoorPicker = ({ view, uid, onClose }: Props) => {
  const { projectData, data, map: here } = view;
  const door = projectData.eventPlacements?.[here.dbSymbol]?.placements.find((p) => p.uid === uid);
  const to = jobOf(door?.behaviours, 'door')?.to;
  // a door that already leads one way stays so
  const [back, setBack] = useState(!to || !!to.door);
  const done = (edit: Parameters<MapView['change']>[0]) => {
    view.change(edit);
    onClose();
  };
  return (
    <PlaceDialog
      projectData={projectData}
      data={data}
      title="Where does it lead?"
      hint={(other) => (!other ? 'Pick a map.' : back ? 'Click where the door on the other side is. An existing door 🚪 is joined to this one.' : 'Click the tile where the player arrives.')}
      start={to ? (mapById(projectData, to.map)?.dbSymbol as string | undefined) : undefined}
      here={here.dbSymbol}
      without={{ map: here.dbSymbol, uid }}
      closeLabel={to ? 'Close' : 'Later'}
      tools={
        <label title="Off: the player only arrives on the tile you click">
          <input type="checkbox" checked={back} onChange={(e) => setBack(e.target.checked)} /> make the way back too
        </label>
      }
      onDoor={(other, target) => done((draft) => leadTo(draft, here.dbSymbol, uid, other, { door: target }))}
      onSpot={(other, spot) => done((draft) => leadTo(draft, here.dbSymbol, uid, other, { spot }))}
      onTile={(other, tile) => done((draft) => (back ? makePair(draft, here.dbSymbol, uid, other, tile) : leadTo(draft, here.dbSymbol, uid, other, tile)))}
      onClose={onClose}
    />
  );
};
