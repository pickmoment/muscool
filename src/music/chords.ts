import { roots, solfege } from './pitches';
import type { BackingPattern } from './backing';

const core = {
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
const intervals = {
  '': [0, 4, 7],
  m: [0, 3, 7],
  dim: [0, 3, 6],
  '7': [0, 4, 7, 10],
  maj7: [0, 4, 7, 11],
  m7: [0, 3, 7, 10],
  sus4: [0, 5, 7],
  sus2: [0, 2, 7],
  aug: [0, 4, 8],
  '6': [0, 4, 7, 9],
  m6: [0, 3, 7, 9],
  add9: [0, 4, 7, 14],
  madd9: [0, 3, 7, 14],
  dim7: [0, 3, 6, 9],
  m7b5: [0, 3, 6, 10],
  '9': [0, 4, 7, 10, 14],
  maj9: [0, 4, 7, 11, 14],
  m9: [0, 3, 7, 10, 14],
  // Leave space for the melody. Avoid the clash between the major third and 11th.
  '11': [0, 7, 10, 14, 17],
  '13': [0, 4, 10, 14, 21],
} as const;
const qualities: Record<keyof typeof intervals, string> = {
  '': '장3화음',
  m: '단3화음',
  dim: '감3화음',
  '7': '도미넌트 7',
  maj7: '메이저 7',
  m7: '마이너 7',
  sus4: '4도 계류',
  sus2: '2도 계류',
  aug: '증3화음',
  '6': '메이저 6',
  m6: '마이너 6',
  add9: '장3화음에 9도 추가',
  madd9: '단3화음에 9도 추가',
  dim7: '감7화음',
  m7b5: '반감7화음',
  '9': '도미넌트 9',
  maj9: '메이저 9',
  m9: '마이너 9',
  '11': '도미넌트 11',
  '13': '도미넌트 13',
};
export type ChordId = `${(typeof roots)[number]}${keyof typeof intervals}`;
type Chord = {
  label: string;
  name: string;
  quality: string;
  notes: readonly number[];
  root: number;
  tones: readonly string[];
};
const catalogue: Record<string, Chord> = { ...core };
for (const [pitch, root] of roots.entries()) {
  for (const [suffix, steps] of Object.entries(intervals)) {
    const id = (root + suffix) as ChordId;
    if (Object.hasOwn(core, id)) continue;
    const base = pitch < 8 ? 36 + pitch : 24 + pitch;
    const quality = qualities[suffix as keyof typeof intervals];
    catalogue[id] = {
      label: id,
      name: solfege[pitch] + ' ' + quality,
      quality,
      root: base,
      notes: steps.map((interval) => base + 12 + interval),
      tones: steps.map((n) => solfege[(pitch + n) % 12]),
    };
  }
}
export const CHORDS: Readonly<Record<ChordId, Chord>> = Object.freeze(catalogue);
export function shiftChord(id: ChordId, delta: number): ChordId {
  const pitch = CHORDS[id].root % 12;
  return (roots[(pitch + (delta % 12) + 12) % 12] + id.slice(roots[pitch].length)) as ChordId;
}
export type Harmony = {
  chords: (ChordId | null)[];
  // An empty second slot keeps the first chord through the end of the bar.
  secondChords?: (ChordId | null)[];
  connected?: boolean;
  bass: boolean;
  patterns?: (BackingPattern | null)[];
};
export function chordAt(harmony: Harmony, bar: number, later: boolean) {
  return (later && harmony.secondChords?.[bar]) || harmony.chords[bar];
}
export function setSecondChord(harmony: Harmony, bar: number, id: ChordId | null) {
  if (id) harmony.secondChords ??= harmony.chords.map(() => null);
  if (!harmony.secondChords) return;
  harmony.secondChords[bar] = id;
  if (!harmony.secondChords.some(Boolean)) delete harmony.secondChords;
}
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
