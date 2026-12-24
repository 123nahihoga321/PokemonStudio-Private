// Regenerates src/backendTasks/storyEventsScript.ts from custom/psdk-scripts/00200_story_events.rb.
// Run after editing the Ruby file:  node scripts/syncStoryScript.cjs
const fs = require('fs');
const ruby = fs.readFileSync('custom/psdk-scripts/00200_story_events.rb', 'utf-8');
fs.writeFileSync('src/backendTasks/storyEventsScript.ts', `// Generated from custom/psdk-scripts/00200_story_events.rb\nexport const STORY_EVENTS_RUBY = ${JSON.stringify(ruby)};\n`);
console.log('storyEventsScript.ts regenerated');
