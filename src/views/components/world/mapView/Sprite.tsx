import React, { useEffect, useState } from 'react';
import { useResourceImageSrc } from '@components/ResourceImage';
import { useGlobalState } from '@src/GlobalStateProvider';

/** Pixels of a map tile on the canvas (a character sheet of 128 × 192 has frames one tile wide) */
export const TILE = 32;
const ROWS: Record<number, number> = { 2: 0, 4: 1, 6: 2, 8: 3 };

const sizes = new Map<string, Promise<{ width: number; height: number } | undefined>>();
/** Size of an image, read once */
const sizeOf = (src: string) => {
  const known = sizes.get(src);
  if (known) return known;
  const size = new Promise<{ width: number; height: number } | undefined>((resolve) => {
    const image = new Image();
    image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
    image.onerror = () => resolve(undefined);
    image.src = src;
  });
  sizes.set(src, size);
  return size;
};

type Props = { name: string; direction: number; /** draw inside a square of this size instead of at map scale */ fit?: number; /** part of the row: 0 = standing, to 3 */ column?: number };

/** One frame of a character sheet, facing a direction, standing on the bottom centre of its tile */
export const Sprite = ({ name, direction, fit, column = 0 }: Props) => {
  const src = useResourceImageSrc(`graphics/characters/${name}`);
  const [{ projectConfig }] = useGlobalState();
  const [size, setSize] = useState<{ width: number; height: number } | undefined>();
  useEffect(() => {
    let gone = false;
    void sizeOf(src).then((value) => !gone && setSize(value));
    return () => {
      gone = true;
    };
  }, [src]);
  const zoom = projectConfig?.display_config?.tilemapSettings;
  const width = (size?.width ?? 128) / 4;
  const height = (size?.height ?? 128) / 4;
  // the game draws characters at sprite zoom on tiles at tile zoom
  const scale = fit ? fit / Math.max(width, height) : (zoom?.characterSpriteZoom || 1) / (zoom?.characterTileZoom || 1);
  const [w, h] = [width * scale, height * scale];
  return (
    <span
      className="sprite"
      data-sprite={name}
      style={{
        display: 'block',
        width: w,
        height: h,
        backgroundImage: `url("${src}")`,
        backgroundSize: `${w * 4}px ${h * 4}px`,
        backgroundPosition: `${-w * column}px ${-h * (ROWS[direction] ?? 0)}px`,
        imageRendering: 'pixelated',
      }}
    />
  );
};
