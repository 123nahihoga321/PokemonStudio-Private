import log from 'electron-log';
import fs from 'fs';
import path from 'path';

/** Where a project's Story events go: outside of scripts/ and Data/, so the game reads nothing of them any more */
export const STORY_BACKUP_FOLDER = 'backup_story_events';
const FILES = ['scripts/00200_story_events.rb', 'Data/story_events.json', 'Data/story_events.json.bak', 'Data/story_debug.json', 'Data/story_debug.json.bak'];

/**
 * Story events were removed in Habitat H4.4. Their script (put into the project by Studio) would keep placing people on the maps, so it
 * and its data are moved to a backup folder when the project is opened. Nothing is deleted; a project without them is not touched.
 * @returns the files that were moved
 */
export const retireStoryEvents = (projectPath: string): string[] => {
  const moved: string[] = [];
  FILES.forEach((file) => {
    const from = path.join(projectPath, file);
    if (!fs.existsSync(from)) return;
    try {
      const folder = path.join(projectPath, STORY_BACKUP_FOLDER);
      fs.mkdirSync(folder, { recursive: true });
      const { name, ext } = path.parse(file);
      let to = path.join(folder, `${name}${ext}`);
      for (let n = 2; fs.existsSync(to); n++) to = path.join(folder, `${name}_${n}${ext}`);
      fs.renameSync(from, to);
      moved.push(file);
    } catch (error) {
      log.error('retire-story-events/failed', file, error); // opening the project matters more
    }
  });
  if (moved.length) log.info('retire-story-events', moved);
  return moved;
};
