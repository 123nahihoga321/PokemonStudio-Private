import { z } from 'zod';
import { POSITIVE_OR_ZERO_INT } from './common';
import { DB_SYMBOL_VALIDATOR } from './dbSymbol';
import { WARE_VALIDATOR } from './job';

// Named shops (Habitat H2.2): Data/Studio/shops/<dbSymbol>.json, used by any number of clerks (Database › Shops). The name is
// only for the author: the game's shop screen shows none. Runtime: Studio::ShopList (PSDK fork, 811 file).

export const SHOP_VALIDATOR = z.object({
  klass: z.literal('Shop'),
  id: POSITIVE_OR_ZERO_INT,
  dbSymbol: DB_SYMBOL_VALIDATOR,
  name: z.string().default(''),
  /** in the order the player sees them */
  items: z.array(WARE_VALIDATOR).default([]),
});
export type StudioShop = z.infer<typeof SHOP_VALIDATOR>;

export const newShop = (shops: Record<string, StudioShop> | undefined, name: string): StudioShop | undefined => {
  const base = name.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9_]+/g, '_').replace(/^(\d)/, '_$1').replace(/_+$/, '');
  if (!/^[a-z_][a-z0-9_]+$/.test(base)) return undefined;
  const all = shops ?? {};
  let dbSymbol = base;
  for (let n = 2; all[dbSymbol]; n++) dbSymbol = `${base}_${n}`;
  return SHOP_VALIDATOR.parse({ klass: 'Shop', id: Math.max(0, ...Object.values(all).map((shop) => shop.id)) + 1, dbSymbol, name: name.trim() });
};
