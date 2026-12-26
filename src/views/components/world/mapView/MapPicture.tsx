import React, { useEffect, useRef, useState } from 'react';
import { useStore } from '@xyflow/react';
import { useResourceImageSrc } from '@components/ResourceImage';
import type { StudioMap } from '@modelEntities/map';
import { getMapOverviewPath } from '@utils/path';

/** Longest side of the small picture. A 200 × 200 map is 6400 pixels wide: about 160 MB in memory at full size, 16 MB small */
const SMALL = 2048;
/** Zoom from which the small picture of a big map would look soft */
const SHARP_FROM = 0.5;

/** Big pictures are unpacked one after another, so opening a map with neighbours never holds several at once */
let queue: Promise<unknown> = Promise.resolve();
const inTurn = <T,>(job: () => Promise<T>): Promise<T> => {
  const next = queue.then(job, job);
  queue = next.catch(() => undefined);
  return next;
};

type Props = { map: StudioMap; version: number; width: number; height: number; /** neighbours are always small */ small?: boolean };

/** The picture Tiled made of a map: a small copy at all times, the full picture only while it can be seen close up */
export const MapPicture = ({ map, version, width, height, small }: Props) => {
  const src = useResourceImageSrc(getMapOverviewPath(map.tiledFilename), map.mtime + version);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [big, setBig] = useState(false);
  const [sharp, setSharp] = useState(false);
  const close = useStore((store) => store.transform[2] >= SHARP_FROM);
  const wantsFull = big && !small && close;

  useEffect(() => {
    let gone = false;
    setBig(false);
    void inTurn(async () => {
      if (gone) return;
      const image = new Image();
      image.src = src;
      await image.decode();
      const target = canvas.current;
      if (gone || !target) return;
      const longest = Math.max(image.naturalWidth, image.naturalHeight);
      const scale = Math.min(1, (small ? SMALL / 4 : SMALL) / longest);
      target.width = Math.max(1, Math.round(image.naturalWidth * scale));
      target.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const pen = target.getContext('2d');
      if (pen) pen.imageSmoothingQuality = 'high';
      pen?.drawImage(image, 0, 0, target.width, target.height);
      setBig(scale < 1);
    }).catch(() => undefined); // no picture: the ground stays plain
    return () => {
      gone = true;
    };
  }, [src, small]);
  useEffect(() => {
    if (!wantsFull) setSharp(false);
  }, [wantsFull]);

  const fill: React.CSSProperties = { position: 'absolute', inset: 0, width, height, imageRendering: 'pixelated' };
  return (
    <div style={{ position: 'relative', width, height, background: '#000', overflow: 'hidden' }}>
      <canvas ref={canvas} style={{ ...fill, imageRendering: big ? 'auto' : 'pixelated' }} />
      {wantsFull && <img src={src} alt="" decoding="async" draggable={false} style={{ ...fill, visibility: sharp ? 'visible' : 'hidden' }} onLoad={() => setSharp(true)} />}
    </div>
  );
};
