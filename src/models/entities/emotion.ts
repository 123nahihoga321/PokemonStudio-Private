import { z } from 'zod';

/** Suggested emotions; any lowercase word works */
export const SUGGESTED_EMOTIONS = ['neutral', 'happy', 'sad', 'angry', 'surprised', 'thinking', 'embarrassed', 'scared'] as const;

export const EMOTION_VALIDATOR = z.string().regex(/^[a-z0-9_]*$/, 'Use lowercase letters, digits and _');
