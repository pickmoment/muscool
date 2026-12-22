import type { BackingPattern } from './backing';

export const CHORDS = {
  C: {
    label: 'C',
    name: '도 장화음',
    quality: '장3화음',
    notes: [48, 52, 55],
    root: 36,
    tones: ['도', '미', '솔'],
  },
  Cm: {
    label: 'Cm',
    name: '도 단화음',
    quality: '단3화음',
    notes: [48, 51, 55],
    root: 36,
    tones: ['도', '미♭', '솔'],
  },
  F: {
    label: 'F',
    name: '파 장화음',
    quality: '장3화음',
    notes: [48, 53, 57],
    root: 41,
    tones: ['도', '파', '라'],
  },
  G: {
    label: 'G',
    name: '솔 장화음',
    quality: '장3화음',
    notes: [47, 50, 55],
    root: 43,
    tones: ['시', '레', '솔'],
  },
  Am: {
    label: 'Am',
    name: '라 단화음',
    quality: '단3화음',
    notes: [48, 52, 57],
    root: 33,
    tones: ['도', '미', '라'],
  },
} as const;
export type ChordId = keyof typeof CHORDS;
export type Harmony = {
  chords: (ChordId | null)[];
  bass: boolean;
  patterns?: (BackingPattern | null)[];
};
export type ChordPreview = 'single' | 'chord' | 'with-bass';
export function isChordId(value: unknown): value is ChordId {
  return typeof value === 'string' && Object.hasOwn(CHORDS, value);
}
export function emptyHarmony(): Harmony {
  return { chords: [null, null, null, null], bass: false };
}
export function setBackingPattern(harmony: Harmony, bar: number, pattern: BackingPattern | null) {
  if (pattern) harmony.patterns ??= harmony.chords.map(() => null);
  if (harmony.patterns) {
    harmony.patterns[bar] = pattern;
    if (!harmony.patterns.some(Boolean)) delete harmony.patterns;
  }
}
export function backingNotes(harmony: Harmony, step: number) {
  if (!Number.isInteger(step) || step < 0 || step >= 64 || step % 8 !== 0) return null;
  const id = harmony.chords[Math.floor(step / 16)];
  return id ? { chord: CHORDS[id].notes, bass: harmony.bass ? CHORDS[id].root : null } : null;
}
