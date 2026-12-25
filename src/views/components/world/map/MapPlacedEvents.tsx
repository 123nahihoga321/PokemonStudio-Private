import React from 'react';
import { useNavigate } from 'react-router-dom';
import { DataBlockWithTitle, DataGrid } from '@components/database/dataBlocks';
import type { StudioMap } from '@modelEntities/map';
import { useGlobalState } from '@src/GlobalStateProvider';

/** Studio events placed on this map (World › Events › Placed), with a link to each (Verdia milestone 2) */
export const MapPlacedEvents = ({ map }: { map: StudioMap }) => {
  const [state, setState] = useGlobalState();
  const navigate = useNavigate();
  const placements = state.projectData.eventPlacements?.[map.dbSymbol]?.placements ?? [];
  const open = (event: string) => {
    setState((current) => ({ ...current, selectedDataIdentifier: { ...current.selectedDataIdentifier, event } }));
    navigate('/world/events');
  };
  return (
    <DataBlockWithTitle size="full" title={`Events placed here (${placements.length})`}>
      <DataGrid columns="1fr">
        {placements.length ? (
          <table style={{ borderSpacing: '12px 4px' }}>
            <tbody>
              {[...placements]
                .sort((a, b) => a.y - b.y || a.x - b.x)
                .map((p) => (
                  <tr key={p.uid}>
                    <td>
                      <a href="#" onClick={(e) => (e.preventDefault(), open(p.event))}>
                        {p.event}
                      </a>
                    </td>
                    <td>
                      x {p.x}, y {p.y}
                    </td>
                    <td>{p.alias ? `alias ${p.alias}` : ''}</td>
                    <td>{state.projectData.events?.[p.event] ? '' : '⚠ event deleted'}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        ) : (
          <span>None yet. Place events from World › Events › Placed.</span>
        )}
      </DataGrid>
    </DataBlockWithTitle>
  );
};
