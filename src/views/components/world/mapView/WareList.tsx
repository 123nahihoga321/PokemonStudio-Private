import React from 'react';
import { WARE_VALIDATOR, type StudioWare } from '@modelEntities/job';
import { OptionalCondition } from '@components/database/quest/design/designFields';
import { NumberField } from '@components/worldLogic/fields';
import { PickSelect } from '@components/worldLogic/PickSelect';
import type { WorldLogicData } from '@components/worldLogic/worldLogicData';
import { useGlobalState } from '@src/GlobalStateProvider';

type Props = { value: StudioWare[]; onChange: (value: StudioWare[]) => void; data: WorldLogicData; empty: string };

/** What a shop sells, in order: item, price (empty = the item's own) and when. Used by Database › Shops and a clerk's extras */
export const WareList = ({ value, onChange, data, empty }: Props) => {
  const [{ projectData }] = useGlobalState();
  const priceOf = (item: string) => {
    const known = projectData.items?.[item];
    return known && 'price' in known ? known.price : 0;
  };
  const set = (i: number, change: Partial<StudioWare>) => onChange(value.map((ware, j) => (j === i ? { ...ware, ...change } : ware)));
  const move = (i: number, by: number) => {
    const list = [...value];
    const [ware] = list.splice(i, 1);
    list.splice(i + by, 0, ware);
    onChange(list);
  };
  return (
    <div>
      {!value.length && <div className="muted">{empty}</div>}
      {value.map((ware, i) => (
        <div key={i} data-ware={ware.item} style={{ padding: '4px 0', borderBottom: '1px solid var(--line)' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
            <PickSelect label="Item" required options={data.itemOptions} value={ware.item} onChange={(item) => set(i, { item })} />
            <NumberField label="Price" value={ware.price ?? undefined} min={1} optional onChange={(price) => set(i, { price: price ?? null })} />
            {ware.price === null && ware.item && <span className={priceOf(ware.item) ? 'muted' : 'warn'}>{priceOf(ware.item) ? `its own: ${priceOf(ware.item)}` : 'has no price: not shown'}</span>}
            <span style={{ marginLeft: 'auto', whiteSpace: 'nowrap' }}>
              <button type="button" title="Move up" aria-label="Move item up" disabled={!i} onClick={() => move(i, -1)}>
                ↑
              </button>
              <button type="button" title="Move down" aria-label="Move item down" disabled={i === value.length - 1} onClick={() => move(i, 1)}>
                ↓
              </button>
              <button type="button" className="danger" title="Remove" aria-label="Remove item" onClick={() => onChange(value.filter((_, j) => j !== i))}>
                ✕
              </button>
            </span>
          </div>
          <OptionalCondition label="Sold when" none="Always sold." value={ware.when} onChange={(when) => set(i, { when })} data={data} />
        </div>
      ))}
      <div style={{ marginTop: 6 }}>
        <PickSelect key={value.length} label="Add an item" none="＋ Add an item…" options={data.itemOptions} value="" onChange={(item) => item && onChange([...value, WARE_VALIDATOR.parse({ item })])} />
      </div>
    </div>
  );
};
