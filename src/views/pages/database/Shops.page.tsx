import React, { useMemo, useState } from 'react';
import { newShop, type StudioShop } from '@modelEntities/shop';
import { askConfirm } from '@components/worldLogic/askConfirm';
import { useWorldLogicData } from '@components/worldLogic/worldLogicData';
import { CommitInput, WorldBoundary, WorldSection, WorldShell } from '@components/worldLogic/WorldShell';
import { WareList } from '@components/world/mapView/WareList';
import { useOpenPage } from '@components/world/mapView/JobCards';
import { useGlobalState } from '@src/GlobalStateProvider';
import { wareProblems } from '@utils/map/jobProblems';
import { SavingMap } from '@utils/SavingUtils';

const useShops = () => {
  const [state, setState] = useGlobalState();
  const shops = state.projectData.shops ?? {};
  const write = (dbSymbol: string, shop: StudioShop | undefined, selected = dbSymbol) =>
    setState((current) => {
      const all = { ...current.projectData.shops };
      if (shop) all[dbSymbol] = shop;
      else delete all[dbSymbol];
      const savingData = new SavingMap(current.savingData.map);
      savingData.set({ key: 'shops', id: dbSymbol }, shop ? 'UPDATE' : 'DELETE');
      return { ...current, projectData: { ...current.projectData, shops: all }, savingData, selectedDataIdentifier: { ...current.selectedDataIdentifier, shop: selected } };
    });
  const select = (shop: string) => setState((current) => ({ ...current, selectedDataIdentifier: { ...current.selectedDataIdentifier, shop } }));
  return { select, shops, selected: state.selectedDataIdentifier.shop, projectData: state.projectData, write };
};

/** Clerks of a shop: people on maps and characters */
const useClerks = (shop: string | undefined) => {
  const [{ projectData }] = useGlobalState();
  const data = useWorldLogicData();
  return useMemo(() => {
    const works = (jobs: { kind: string; shop?: string }[]) => jobs.some((job) => job.kind === 'shop' && job.shop === shop);
    return [
      ...Object.values(projectData.characters ?? {}).filter((person) => works(person.behaviours)).map((person) => ({ id: person.dbSymbol as string, label: data.speakerName(person.dbSymbol), map: '' })),
      ...Object.values(projectData.eventPlacements ?? {}).flatMap((file) => file.placements.filter((p) => works(p.behaviours)).map((p) => ({ id: `${file.dbSymbol}#${p.uid}`, label: `${data.speakerName(p.who)}, ${data.mapName(file.mapId)}`, map: file.dbSymbol as string }))),
    ];
  }, [projectData.characters, projectData.eventPlacements, data, shop]);
};

const Shops = () => {
  const { shops, selected, select, projectData, write } = useShops();
  const data = useWorldLogicData();
  const open = useOpenPage();
  const [name, setName] = useState('');
  const list = useMemo(() => Object.values(shops).sort((a, b) => (a.name || a.dbSymbol).localeCompare(b.name || b.dbSymbol)), [shops]);
  const shop = shops[selected] ?? list[0];
  const clerks = useClerks(shop?.dbSymbol);
  const problems = useMemo(() => {
    const found: { text: string; level: 'warning' | 'info' }[] = [];
    if (shop) wareProblems(shop.items, projectData, data, (text, level = 'warning') => found.push({ text, level }));
    return found;
  }, [shop, projectData, data]);
  const create = () => {
    const made = newShop(shops, name);
    if (!made) return;
    write(made.dbSymbol, made);
    setName('');
  };
  const remove = async (target: StudioShop) => {
    const used = clerks.length ? ` ${clerks.length} clerk${clerks.length > 1 ? 's' : ''} will only sell what is on their own card.` : '';
    if (await askConfirm(`Delete “${target.name || target.dbSymbol}”?${used}`, 'Delete')) write(target.dbSymbol, undefined, list.find((other) => other !== target)?.dbSymbol ?? '__undef__');
  };
  return (
    <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
      <div style={{ width: 260, flex: 'none', borderRight: '1px solid var(--line)', display: 'flex', flexDirection: 'column', padding: 8, gap: 6 }}>
        <div style={{ display: 'flex', gap: 4 }}>
          <input aria-label="Name of the new shop" placeholder="new shop, e.g. Poké Mart" value={name} style={{ flex: 1 }} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && create()} />
          <button type="button" className="primary" aria-label="Add the shop" disabled={!newShop(shops, name)} onClick={create}>
            ＋
          </button>
        </div>
        <div style={{ flex: 1, overflowY: 'auto' }}>
          {list.map((entry) => (
            <div
              key={entry.dbSymbol}
              role="button"
              data-shop={entry.dbSymbol}
              style={{ cursor: 'pointer', padding: '5px 6px', borderRadius: 6, background: entry === shop ? 'var(--primary-soft)' : undefined }}
              onClick={() => select(entry.dbSymbol)}
            >
              {entry.name || entry.dbSymbol} <span className="muted">{entry.items.length}</span>
            </div>
          ))}
        </div>
      </div>
      <div style={{ flex: 1, minWidth: 0, overflowY: 'auto', padding: 16 }}>
        {!shop ? (
          <div className="muted">No shop yet. Name one on the left. A shop is a list of things for sale that any number of clerks can use; the clerk&apos;s card on the map picks it.</div>
        ) : (
          <div style={{ maxWidth: 720 }}>
            <WorldSection title="Shop">
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <CommitInput key={shop.dbSymbol} ariaLabel="Shop name" title="Only you see it: the game's shop screen shows no name" value={shop.name} style={{ flex: 1 }} onCommit={(next) => write(shop.dbSymbol, { ...shop, name: next.trim() || shop.name })} />
                <span className="muted">{shop.dbSymbol}</span>
                <button type="button" className="danger" onClick={() => void remove(shop)}>
                  Delete
                </button>
              </div>
            </WorldSection>
            <WorldSection title="For sale" hint="In this order in the game. An empty price is the item's own price. “Sold when”: a Great Ball after two badges.">
              <WareList key={shop.dbSymbol} value={shop.items} onChange={(items) => write(shop.dbSymbol, { ...shop, items })} data={data} empty="Nothing yet." />
              {problems.map(({ text, level }) => (
                <div key={text} className={level === 'info' ? 'muted' : 'warn'} style={{ marginTop: 4 }}>
                  {level === 'info' ? 'ℹ' : '⚠'} {text}
                </div>
              ))}
            </WorldSection>
            <WorldSection title="Clerks">
              {!clerks.length && <div className="muted">Nobody yet. On the map: a person › Does › Add › Shop.</div>}
              {clerks.map((clerk) => (
                <div key={clerk.id} style={{ margin: '4px 0' }}>
                  <button type="button" onClick={() => (clerk.map ? open('map', clerk.map, '/world/view') : open('character', clerk.id, '/database/characters'))}>
                    {clerk.label}
                  </button>
                </div>
              ))}
            </WorldSection>
          </div>
        )}
      </div>
    </div>
  );
};

/** Database › Shops (Habitat H2.2) */
export const ShopsPage = () => (
  <WorldShell>
    <WorldBoundary title="The Shops page">
      <Shops />
    </WorldBoundary>
  </WorldShell>
);
