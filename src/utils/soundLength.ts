// How long an audio file is heard, read from its bytes (Habitat H5.4.1). The game reads them the same way (World::SoundLength in the PSDK fork,
// 4_Systems_821_World_Together.rb): change both. No media player is asked: it gives no length for files that come through Electron's own protocol.

/** Kilobits of a second by the number in a frame's head: MPEG 1, layer 3; MPEG 2 and 2.5 */
const RATES = [
  [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
  [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
];
const text = (data: Buffer, at: number, count: number) => data.toString('latin1', at, at + count);

/** The last page says how many samples came before its end */
const ogg = (data: Buffer): number | undefined => {
  const vorbis = data.indexOf('\x01vorbis', 0, 'latin1');
  const opus = data.indexOf('OpusHead', 0, 'latin1');
  if (vorbis < 0 && opus < 0) return undefined;
  const rate = vorbis >= 0 ? data.readUInt32LE(vorbis + 12) : 48000;
  const early = vorbis >= 0 ? 0 : data.readUInt16LE(opus + 10);
  for (let at = data.lastIndexOf('OggS', undefined, 'latin1'); at >= 0; at = at > 0 ? data.lastIndexOf('OggS', at - 1, 'latin1') : -1) {
    if (at + 14 > data.length) continue;
    const samples = Number(data.readBigInt64LE(at + 6));
    if (samples > 0) return rate ? (samples - early) / rate : undefined;
  }
  return undefined;
};

const wav = (data: Buffer): number | undefined => {
  let rate = 0;
  for (let at = 12; at + 8 <= data.length; ) {
    const size = data.readUInt32LE(at + 4);
    const name = text(data, at, 4);
    if (name === 'fmt ' && at + 20 <= data.length) rate = data.readUInt32LE(at + 16);
    if (name === 'data' && rate) return Math.min(size, data.length - at - 8) / rate;
    at += 8 + size + (size % 2);
  }
  return undefined;
};

const mp3Frame = (data: Buffer, at: number) => {
  const [first, second, third] = [data[at], data[at + 1], data[at + 2]];
  if (first !== 255 || (second & 0xe0) !== 0xe0 || ((second >> 1) & 3) !== 1) return undefined;
  const version = (second >> 3) & 3; // 3: MPEG 1, 2: MPEG 2, 0: MPEG 2.5
  const kilobits = RATES[version === 3 ? 0 : 1][third >> 4];
  const full = [44100, 48000, 32000][(third >> 2) & 3];
  if (version === 1 || !full || !kilobits) return undefined;
  const rate = full / ({ 3: 1, 2: 2, 0: 4 }[version] ?? 1);
  const samples = version === 3 ? 1152 : 576;
  return { size: Math.floor((samples * 125 * kilobits) / rate) + ((third >> 1) & 1), samples, rate };
};
/** Frame after frame, or as many as the first one says */
const mp3 = (data: Buffer): number | undefined => {
  let at = text(data, 0, 3) === 'ID3' && data.length > 10 ? 10 + [6, 7, 8, 9].reduce((sum, i) => (sum << 7) | (data[i] & 127), 0) : 0;
  let total = 0;
  while (at + 4 <= data.length) {
    const frame = mp3Frame(data, at);
    if (!frame) {
      at++;
      continue;
    }
    const info = total ? -1 : text(data, at, 48).search(/Xing|Info/);
    if (info >= 0 && data[at + info + 7] & 1) return (data.readUInt32BE(at + info + 8) * frame.samples) / frame.rate;
    total += frame.samples / frame.rate;
    at += frame.size;
  }
  return total || undefined;
};

/** Seconds; undefined: nobody can read it (.mid) */
export const soundLength = (data: Buffer): number | undefined => {
  try {
    const kind = text(data, 0, 4);
    return kind === 'OggS' ? ogg(data) : kind === 'RIFF' ? wav(data) : mp3(data);
  } catch {
    return undefined; // cut off in the middle
  }
};
