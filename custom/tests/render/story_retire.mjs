// Story events' files leave a project when it is opened (Habitat H4.4): moved to backup_story_events/, never deleted.
import { build } from 'esbuild';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { createRequire } from 'module';
const root = path.resolve(import.meta.dirname, '../../..');
await build({ entryPoints: [path.join(root, 'src/backendTasks/retireStoryEvents.ts')], bundle: true, platform: 'node', format: 'cjs', outfile: '/tmp/story-retire.cjs', plugins: [{ name: 'log', setup: (b) => { b.onResolve({ filter: /^electron-log$/ }, () => ({ path: 'log', namespace: 'stub' })); b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: 'module.exports = { info() {}, error(...a) { console.log(...a); } };' })); } }] });
const { retireStoryEvents } = createRequire(import.meta.url)('/tmp/story-retire.cjs');
const ok = (name, value) => { console.log(`${value ? 'PASS' : 'FAIL'} Story events: ${name}`); if (!value) process.exitCode = 1; };
const project = fs.mkdtempSync(path.join(os.tmpdir(), 'story-'));
const write = (file, text) => { fs.mkdirSync(path.dirname(path.join(project, file)), { recursive: true }); fs.writeFileSync(path.join(project, file), text); };
const read = (file) => (fs.existsSync(path.join(project, file)) ? fs.readFileSync(path.join(project, file), 'utf-8') : null);
write('scripts/00100_mine.rb', 'mine');
ok('a project without them is not touched', retireStoryEvents(project).length === 0 && !fs.existsSync(path.join(project, 'backup_story_events')));
write('scripts/00200_story_events.rb', 'script'); write('Data/story_events.json', '{"a":1}');
ok('script and data are moved to the backup folder', retireStoryEvents(project).length === 2 && read('scripts/00200_story_events.rb') === null && read('Data/story_events.json') === null &&
  read('backup_story_events/00200_story_events.rb') === 'script' && read('backup_story_events/story_events.json') === '{"a":1}');
ok('other scripts stay', read('scripts/00100_mine.rb') === 'mine');
ok('opening again does nothing', retireStoryEvents(project).length === 0);
write('Data/story_events.json', '{"b":2}');
ok('a file that comes back never replaces the backup', retireStoryEvents(project).length === 1 && read('backup_story_events/story_events.json') === '{"a":1}' && read('backup_story_events/story_events_2.json') === '{"b":2}');
fs.rmSync(project, { recursive: true });
