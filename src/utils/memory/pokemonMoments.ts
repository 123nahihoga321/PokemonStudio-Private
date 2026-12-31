import type { StudioMomentSettings } from '@modelEntities/worldState';

// Pokémon memory (P1.1): what the game notes by itself on each Pokémon of the player, and how it is told on its page.
// Runtime: World::Moments in the PSDK fork (4_Systems_827_World_Pokemon.rb). **The sentences exist twice**; custom/tests/world/world_lives_test.rb fails when they differ.

export const MOMENT_KINDS = ['first_win', 'person', 'stronger', 'first_fall', 'last', 'evolved', 'back'] as const;
export type StudioMomentKind = (typeof MOMENT_KINDS)[number];

/** Every sentence of the game, in the order of the page's table. {it}: its name */
export const MOMENT_SENTENCES = {
  en: {
    caught: 'Caught at {place}',
    caught_hurt: 'Caught at {place}, wounded',
    caught_barely: 'Caught at {place}, barely alive',
    hatched: 'Hatched at {place}',
    given: 'From {who}, at {place}',
    traded: 'Came by trade at {place}',
    joined: 'Joined you at {place}',
    older: 'Met at {place}',
    first_win: 'First win, against {foe}',
    beat: 'Beat {who}',
    beat_alone: 'Beat {who}, the last one standing',
    fell: 'Fell to {who}',
    fell_alone: 'Fell to {who}, the last one standing',
    stronger: 'Beat a much stronger {species}',
    first_fall: 'Fell for the first time, to {foe}',
    first_fall_alone: 'Fell for the first time',
    last_win: 'Won as the last one standing',
    last_fall: 'Fell, the last one standing',
    evolved: 'Evolved into {species}',
    back: 'Back with you after {days} days',
  },
  fr: {
    caught: 'Capturé à {place}',
    caught_hurt: 'Capturé à {place}, blessé',
    caught_barely: 'Capturé à {place}, à bout de forces',
    hatched: 'Éclos à {place}',
    given: 'De {who}, à {place}',
    traded: 'Reçu par échange à {place}',
    joined: 'Vous a rejoint à {place}',
    older: 'Rencontré à {place}',
    first_win: 'Première victoire, contre {foe}',
    beat: 'A battu {who}',
    beat_alone: 'A battu {who}, dernier debout',
    fell: 'Battu par {who}',
    fell_alone: 'Battu par {who}, dernier debout',
    stronger: 'A battu {species}, bien plus fort',
    first_fall: 'Première défaite, contre {foe}',
    first_fall_alone: 'Première défaite',
    last_win: 'A gagné, dernier debout',
    last_fall: 'Tombé, dernier debout',
    evolved: 'A évolué en {species}',
    back: 'De retour après {days} jours',
  },
} as const;
export type StudioMomentSentence = keyof (typeof MOMENT_SENTENCES)['en'];

/** What the page of Studio shows: a kind (none: how the player met it, always noted), when it is noted, and its sentences */
export const NOTED: { kind?: StudioMomentKind; title: string; when: string; sentences: [StudioMomentSentence, string][] }[] = [
  {
    title: 'How you met',
    when: 'Once, when it joins. Always on top of the page.',
    sentences: [
      ['caught', 'caught'],
      ['caught_hurt', 'caught, under half of its health'],
      ['caught_barely', 'caught, barely standing'],
      ['hatched', 'hatched from an egg'],
      ['given', 'somebody gave it during a talk'],
      ['traded', 'came by trade'],
      ['joined', 'any other way'],
      ['older', 'had it before the game kept records'],
    ],
  },
  { kind: 'first_win', title: 'Its first win', when: 'The first Pokémon it beats with its own last hit.', sentences: [['first_win', '']] },
  {
    kind: 'person',
    title: 'Somebody who matters',
    when: 'A battle against a named character in which it beat one of theirs, or fell. One line for each person, brought up to date; eight people.',
    sentences: [
      ['beat', 'it beat one of theirs'],
      ['fell', 'it fell'],
      ['beat_alone', 'the same, when all others had fallen'],
      ['fell_alone', 'the same, when it was the last to fall'],
    ],
  },
  { kind: 'stronger', title: 'A much stronger one', when: 'It beat one whose six stats are at least 30 % higher. The three greatest.', sentences: [['stronger', '']] },
  {
    kind: 'first_fall',
    title: 'Its first fall',
    when: 'The first time it is knocked out.',
    sentences: [
      ['first_fall', 'by somebody'],
      ['first_fall_alone', 'by poison or the like'],
    ],
  },
  {
    kind: 'last',
    title: 'The last one standing',
    when: 'All others of the party had fallen. The first and the latest time.',
    sentences: [
      ['last_win', 'and it won'],
      ['last_fall', 'and it fell too'],
    ],
  },
  { kind: 'evolved', title: 'It evolved', when: 'Each time.', sentences: [['evolved', '']] },
  { kind: 'back', title: 'Back after a long time', when: 'Taken out of a box after many days. The latest time.', sentences: [['back', '']] },
];

/** Days in a box after which coming back is told, when the project says nothing else (Moments::LONG) */
export const LONG_AWAY = 20;
export const NEW_MOMENT_SETTINGS: StudioMomentSettings = { off: [], texts: {}, long: LONG_AWAY };

/** The game's own sentence in a language of the project; English where it has none */
export const gameSentence = (sentence: StudioMomentSentence, language: string) => (MOMENT_SENTENCES[language as 'en'] ?? MOMENT_SENTENCES.en)[sentence];

/** Letters that fit beside "Day 100" on a picture of 320 pixels, at about 6 pixels a letter. What is longer goes on in a second line */
export const LINE_LETTERS = 37;
/** Moments of the author's that are shown on one Pokémon: more leave little room for its own (24 are kept) */
export const MANY_TOLD = 5;

/** A sentence as the page breaks it */
export const asLines = (sentence: string) =>
  sentence
    .split(/\s+/)
    .filter(Boolean)
    .reduce<string[]>((lines, word) => {
      const last = lines[lines.length - 1];
      if (last === undefined || `${last} ${word}`.length > LINE_LETTERS) lines.push(word);
      else lines[lines.length - 1] = `${last} ${word}`;
      return lines;
    }, []);

/** An example for the preview */
const EXAMPLES: Record<string, string> = { it: 'Splash', place: 'Oars-Rest', who: 'Vex', foe: 'a Wingull', species: 'Machop', days: '30' };
export const withExamples = (sentence: string) => sentence.replace(/\{(\w+)\}/g, (all, word: string) => EXAMPLES[word] ?? all);
/** Words in { } a sentence of the project's uses that its original does not have: the game would show them as they are */
export const strangeWords = (sentence: StudioMomentSentence, own: string) => {
  const known = new Set(['it', ...[...MOMENT_SENTENCES.en[sentence].matchAll(/\{(\w+)\}/g)].map(([, word]) => word)]);
  return [...own.matchAll(/\{(\w+)\}/g)].map(([, word]) => word).filter((word) => !known.has(word));
};
