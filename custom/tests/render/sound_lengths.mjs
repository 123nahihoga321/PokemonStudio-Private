// How long sounds, jingles and cries are heard (Habitat H5.4.1): read by Studio's side of Electron from the files. The files and what was read go to <export>/sounds;
// custom/tests/world/together_studio.rb lets the game read the same ones.
import { build } from 'esbuild';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { createRequire } from 'module';
const root = path.resolve(import.meta.dirname, '../../..');
await build({ entryPoints: [path.join(root, 'src/backendTasks/readSoundLengths.ts')], bundle: true, platform: 'node', format: 'cjs', outfile: '/tmp/sound-lengths.cjs', tsconfig: path.join(root, 'tsconfig.json'), logLevel: 'error', plugins: [{ name: 'log', setup: (b) => { b.onResolve({ filter: /^electron-log$/ }, () => ({ path: 'log', namespace: 'stub' })); b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: 'module.exports = { info() {}, error(...a) { console.log(...a); } };' })); } }] });
const { readSoundLengths } = createRequire(import.meta.url)('/tmp/sound-lengths.cjs');
const ok = (name, value, got) => { console.log(`${value ? 'PASS' : 'FAIL'} how long sounds are: ${name}`, value ? '' : JSON.stringify(got)); if (!value) process.exitCode = 1; };

// ---- small files of each kind, with silence in them ---------------------------------------------------------------------------------------------------------------------
const wav = (seconds, extra = Buffer.alloc(0)) => { const head = Buffer.alloc(36); head.write('RIFF'); head.write('WAVEfmt ', 8); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22); head.writeUInt32LE(8000, 24); head.writeUInt32LE(16000, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34); const data = Buffer.alloc(8 + seconds * 16000); data.write('data'); data.writeUInt32LE(seconds * 16000, 4); return Buffer.concat([head, extra, data]); };
const page = (samples, body) => { const head = Buffer.alloc(27); head.write('OggS'); head.writeBigInt64LE(BigInt(samples), 6); head[26] = 1; return Buffer.concat([head, Buffer.from([body.length]), body]); };
const vorbis = (rate) => { const body = Buffer.alloc(30); body.write('\x01vorbis', 0, 'latin1'); body[11] = 2; body.writeUInt32LE(rate, 12); return body; };
const opus = () => { const body = Buffer.alloc(19); body.write('OpusHead'); body[8] = 1; body[9] = 2; body.writeUInt16LE(312, 10); body.writeUInt32LE(44100, 12); return body; };
/** MPEG 1, layer 3, 128 kbit/s, 44100: 417 bytes and 1152 samples */
const frame = (info) => { const one = Buffer.alloc(417); one.set([0xff, 0xfb, 0x90, 0x00]); if (info) { one.write('Xing', 36); one.writeUInt32BE(1, 40); one.writeUInt32BE(info, 44); } return one; };
const list = Buffer.from('LIST\x03\x00\x00\x00abc\x00', 'latin1');
const files = {
  'audio/me/plain.wav': wav(1.5), 'audio/me/with_list.wav': wav(0.75, list),
  'audio/me/fanfare.ogg': Buffer.concat([page(0, vorbis(44100)), page(44100, Buffer.alloc(9)), page(99225, Buffer.alloc(9)), page(-1, Buffer.alloc(3))]), 'audio/se/bell.ogg': Buffer.concat([page(0, opus()), page(48312, Buffer.alloc(9))]),
  'audio/se/tag.mp3': Buffer.concat([Buffer.from([0x49, 0x44, 0x33, 3, 0, 0, 0, 0, 1, 2]), Buffer.alloc(130), ...Array.from({ length: 50 }, () => frame())]), 'audio/se/counted.mp3': Buffer.concat([frame(200), frame(), frame()]),
  'audio/me/tune.mid': Buffer.from('MThd\x00\x00\x00\x06\x00\x00\x00\x01', 'latin1'), 'audio/me/empty.ogg': Buffer.alloc(0), 'audio/me/broken.ogg': page(0, vorbis(44100)).subarray(0, 40),
};
const wanted = { 'audio/me/plain': 1.5, 'audio/me/with_list': 0.75, 'audio/me/fanfare': 2.25, 'audio/se/bell': 1, 'audio/se/tag': (50 * 1152) / 44100, 'audio/se/counted': (200 * 1152) / 44100 };
const project = fs.mkdtempSync(path.join(os.tmpdir(), 'sounds-'));
Object.entries(files).forEach(([file, content]) => { fs.mkdirSync(path.dirname(path.join(project, file)), { recursive: true }); fs.writeFileSync(path.join(project, file), content); });
const names = Object.keys(files).map((file) => file.replace(/\.\w+$/, ''));
const read = async (all) => (await readSoundLengths({ projectPath: project, names: all })).seconds;
let seconds = await read([...names, 'audio/me/gone']);
ok('wav, ogg (Vorbis and Opus), mp3 with and without a count', Object.entries(wanted).every(([name, time]) => Math.abs(seconds[name] - time) < 0.001), seconds);
ok('a file that is missing, broken or cannot be read (.mid) is left out', Object.keys(seconds).length === Object.keys(wanted).length, seconds);
fs.writeFileSync(path.join(project, 'audio/me/plain.wav'), wav(3));
seconds = await read(['audio/me/plain', 'audio/me/plain.wav']);
ok('a file that was replaced is read again; also with its ending', seconds['audio/me/plain'] === 3 && seconds['audio/me/plain.wav'] === 3, seconds);
if (process.env.VERDIA_EXPORT) {
  const out = path.join(process.env.VERDIA_EXPORT, 'sounds');
  fs.rmSync(out, { recursive: true, force: true });
  fs.cpSync(project, out, { recursive: true });
  fs.writeFileSync(path.join(out, 'read.json'), JSON.stringify({ names, seconds: await read(names) }));
}
fs.rmSync(project, { recursive: true });
