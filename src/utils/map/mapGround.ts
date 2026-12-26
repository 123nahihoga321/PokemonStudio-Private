import type { StudioMap } from '@modelEntities/map';
import type { MapSize } from './mapEdits';

// The ground of a map, as Tiled described it.

type TileMetadata = { width: number; height: number; tileByTileId: { passage?: number }[][]; layerData: number[][] };
export const mapSize = (map: StudioMap | undefined): MapSize => {
  const tiles = map?.tileMetadata as Partial<TileMetadata> | null | undefined;
  return { width: tiles?.width || 20, height: tiles?.height || 15 };
};
/** Can nobody stand there? (passages layer of Tiled; undefined when the map was never converted) */
export const isWall = (map: StudioMap | undefined, x: number, y: number): boolean | undefined => {
  const tiles = map?.tileMetadata as Partial<TileMetadata> | null | undefined;
  if (!tiles?.layerData || !tiles.tileByTileId || !tiles.width) return undefined;
  const layers = tiles.layerData[y * tiles.width + x];
  if (!layers) return undefined;
  return layers.some((id) => tiles.tileByTileId?.[id]?.some((part) => part && typeof part.passage === 'number' && (part.passage & 15) === 15));
};
