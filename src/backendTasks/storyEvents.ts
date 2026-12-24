import path from 'path';
import fs from 'fs';
import { IpcMain } from 'electron';
import { defineBackendServiceFunction } from './defineBackendServiceFunction';
import { STORY_EVENTS_RUBY } from './storyEventsScript';

export type StoryEventsInput = { path: string; content?: string; file?: 'events' | 'debug' };
export type StoryEventsOutput = { content: string; scriptPath: string };

const run = async ({ path: project, content, file: which }: StoryEventsInput): Promise<StoryEventsOutput> => {
  // PSDK only loads project scripts named like "00200_name.rb" from <project>/scripts
  const scriptFile = path.join(project, 'scripts', '00200_story_events.rb');
  fs.mkdirSync(path.dirname(scriptFile), { recursive: true });
  if (!fs.existsSync(scriptFile) || fs.readFileSync(scriptFile, 'utf-8') !== STORY_EVENTS_RUBY) fs.writeFileSync(scriptFile, STORY_EVENTS_RUBY);
  const file = path.join(project, 'Data', which === 'debug' ? 'story_debug.json' : 'story_events.json');
  if (content !== undefined) {
    if (fs.existsSync(file)) fs.copyFileSync(file, `${file}.bak`);
    fs.writeFileSync(file, content);
  }
  return { content: fs.existsSync(file) ? fs.readFileSync(file, 'utf-8') : '', scriptPath: scriptFile };
};
const register = defineBackendServiceFunction('story-events', run);
export const registerStoryEvents = (ipcMain: IpcMain) => {
  register(ipcMain);
  registerMapInfo(ipcMain);
  registerSprites(ipcMain);
};

export type StoryMapInfoInput = { path: string; tiledFilename: string };
export type StoryMapInfoOutput = { png: string; width: number; height: number; tile: number; graphics: string[] };

const mapInfo = async ({ path: project, tiledFilename }: StoryMapInfoInput): Promise<StoryMapInfoOutput> => {
  const name = path.basename(tiledFilename, '.tmx');
  const tmxFile = path.join(project, 'Data', 'Tiled', 'Maps', `${name}.tmx`);
  const tag = fs.existsSync(tmxFile) ? (fs.readFileSync(tmxFile, 'utf-8').match(/<map[^>]*>/)?.[0] ?? '') : '';
  const read = (attr: string, fallback: number) => Number(tag.match(new RegExp(`\\b${attr}="(\\d+)"`))?.[1] ?? fallback);
  const pngFile = path.join(project, 'Data', 'Tiled', 'Overviews', `${name}.png`);
  const folder = ['graphics', 'Graphics'].map((g) => path.join(project, g, 'characters')).find((f) => fs.existsSync(f));
  return {
    png: fs.existsSync(pngFile) ? `data:image/png;base64,${fs.readFileSync(pngFile).toString('base64')}` : '',
    width: read('width', 30),
    height: read('height', 20),
    tile: read('tilewidth', 16),
    graphics: folder ? fs.readdirSync(folder).filter((f) => f.endsWith('.png')).map((f) => f.slice(0, -4)) : [],
  };
};
const registerMapInfo = defineBackendServiceFunction('story-map-info', mapInfo);

export type StorySpritesInput = { path: string; names: string[] };
const sprites = async ({ path: project, names }: StorySpritesInput): Promise<Record<string, string>> => {
  const folder = ['graphics', 'Graphics'].map((g) => path.join(project, g, 'characters')).find((f) => fs.existsSync(f));
  const out: Record<string, string> = {};
  names.forEach((n) => {
    const file = folder && path.join(folder, `${path.basename(n)}.png`);
    if (file && fs.existsSync(file)) out[n] = `data:image/png;base64,${fs.readFileSync(file).toString('base64')}`;
  });
  return out;
};
const registerSprites = defineBackendServiceFunction('story-sprites', sprites);
