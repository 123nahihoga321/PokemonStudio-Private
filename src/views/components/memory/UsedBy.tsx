import React, { useMemo } from 'react';
import { useGlobalState } from '@src/GlobalStateProvider';
import { describeCondition, describeEffect } from '@components/world/event/commands/world/worldCommandSummary';
import type { WorldLogicData } from '@components/worldLogic/worldLogicData';
import { WorldSection } from '@components/worldLogic/WorldShell';
import { USAGE_SOURCES, useOpenUsage } from '@hooks/useProjectUsage';
import { placedKey } from '@modelEntities/eventPlacements';
import type { StudioConditionLeaf, StudioEffect } from '@modelEntities/worldLogic';
import type { MemoryUse } from '@utils/quests/questUsage';

const CHANGE_KINDS = ['set_state', 'add_state', 'toggle_state', 'moment', 'give_pokemon', 'change_pokemon'];
const isEffect = (what: StudioConditionLeaf | StudioEffect): what is StudioEffect => CHANGE_KINDS.includes(what.kind) || (what.kind === 'fact' && 'do' in what);
/** More would not be read; the number is in the title */
const SHOWN = 60;

/** Where it is used, in words: "Doran, “We'll manage”", "The Debt, stage collect" */
export const usePlaceNames = (data: WorldLogicData) => {
  const [{ projectData }] = useGlobalState();
  return ({ source, name, line, node, thing, zone }: MemoryUse): string => {
    const quote = (speaker: string, key: number) => {
      const words = data.lines(speaker).find((l) => l.key === key)?.text.split('\n')[0] ?? '';
      return words ? `“${words.length > 34 ? `${words.slice(0, 32)}…` : words}”` : `line ${key}`;
    };
    switch (source) {
      case 'character':
      case 'type': {
        const speaker = source === 'type' ? `@${name}` : name;
        return `${data.speakerName(speaker)}${line === undefined ? '' : `, ${quote(speaker, line)}`}`;
      }
      case 'quest':
        return `${data.questName(name)}${node ? `, ${node.replace(':', ' ')}` : ''}`;
      case 'map': {
        const file = projectData.eventPlacements?.[name];
        if (zone) return `${file ? data.mapName(file.mapId) : name}, the crowd in “${file?.areas.find(({ key }) => key === zone)?.name || zone}”`;
        const who = file?.placements.find((p) => p.uid === thing);
        const label = who && (who.who ? data.speakerName(who.who) : who.lines.length ? data.speakerName(placedKey(name, who.uid)) : who.event || 'thing');
        return `${file ? data.mapName(file.mapId) : name}${label ? `, ${label}` : ''}`;
      }
      case 'shop':
        return projectData.shops?.[name]?.name || name;
      default:
        return name;
    }
  };
};

const List = ({ title, none, uses, data }: { title: string; none: string; uses: MemoryUse[]; data: WorldLogicData }) => {
  const open = useOpenUsage();
  const placeName = usePlaceNames(data);
  // the same place asking twice is one row
  const rows = useMemo(() => {
    const places = new Map<string, { use: MemoryUse; what: Set<string> }>();
    uses.slice(0, SHOWN * 3).forEach((use) => {
      const id = [use.source, use.name, use.line, use.node, use.thing, use.uid, use.zone].join('|');
      const place = places.get(id) ?? { use, what: new Set<string>() };
      place.what.add(use.shown ? 'shows it, or lets it speak' : !use.what ? 'needs it on' : isEffect(use.what) ? describeEffect(use.what, data) : describeCondition(use.what, data));
      places.set(id, place);
    });
    return [...places.values()].sort((a, b) => a.use.source.localeCompare(b.use.source));
  }, [uses, data]);
  return (
    <div style={{ marginBottom: 6 }} aria-label={title}>
      <b>
        {title} {uses.length}
      </b>
      {!uses.length && <span className="muted"> — {none}</span>}
      {rows.slice(0, SHOWN).map(({ use, what }) => (
        <div key={[use.source, use.name, use.line, use.node, use.thing, use.uid].join('|')} style={{ display: 'flex', gap: 6, alignItems: 'baseline', margin: '3px 0' }}>
          <button type="button" title={USAGE_SOURCES[use.source].title} onClick={() => open(use)} style={{ textAlign: 'left' }}>
            {placeName(use)}
          </button>
          <span className="muted">{[...what].join('; ')}</span>
        </div>
      ))}
      {rows.length > SHOWN && <div className="muted">…and more.</div>}
    </div>
  );
};

/** Who changes it, who asks about it; one click to each */
export const UsedBy = ({ uses, data, situation, recorded }: { uses: MemoryUse[]; data: WorldLogicData; situation?: boolean; recorded?: boolean }) => (
  <WorldSection title="Used by">
    {!situation && !recorded && <List title="Changed by" none="nothing" uses={uses.filter((use) => use.kind === 'changes')} data={data} />}
    <List title={situation ? 'Used in' : 'Read by'} none="nothing yet" uses={uses.filter((use) => use.kind === 'reads')} data={data} />
  </WorldSection>
);
