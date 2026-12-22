import type { BackingStyleId } from './backing';
import type { Instrument } from './instruments';
import { barGrid } from './meter';
import { applyGenre, type GenreLayers } from './genre';
import { setLevel } from './energy';
import { develop, rekey, type Transformation } from './development';
import {
  newSong,
  numberThemes,
  type Part,
  type Song,
  type Role,
  partBars,
  maxSongBars,
  songBars,
  withThemeLibrary,
} from './song';

type Slot = [theme: number, label: string, energy: number, role?: Role, variation?: Transformation];
export const forms = {
  pop: {
    title: '팝 송',
    sequence: 'Intro · A · B · Chorus · Outro',
    slots: [
      [0, '인트로', 30, '도입', 'space'],
      [0, '벌스', 55],
      [1, '프리코러스', 72, '응답'],
      [2, '후렴', 98, '후렴'],
      [0, '아웃트로', 35, '마무리', 'space'],
    ],
  },
  binary: {
    title: '두도막 형식',
    sequence: 'A · B',
    slots: [
      [0, 'A', 55],
      [1, 'B', 85],
    ],
  },
  ternary: {
    title: '세도막 형식',
    sequence: 'A · B · A',
    slots: [
      [0, 'A', 46],
      [1, 'B', 96],
      [0, 'A 재현', 55],
    ],
  },
  rondo: {
    title: '론도',
    sequence: 'A · B · A · C · A',
    slots: [
      [0, 'A', 62],
      [1, 'B', 85],
      [0, 'A', 50],
      [2, 'C', 100],
      [0, 'A', 72],
    ],
  },
  standard: {
    title: 'AABA',
    sequence: 'A · A · B · A',
    slots: [
      [0, 'A', 52],
      [0, 'A', 66],
      [1, 'B', 95],
      [0, 'A', 50],
    ],
  },
  variation: {
    title: '주제와 변주',
    sequence: 'A · A′ · A″ · A‴',
    slots: [
      [0, '주제', 40],
      [0, '변주 1', 60, '응답', 'mirror'],
      [0, '변주 2', 80, '응답', 'split'],
      [0, '변주 3', 100, '후렴', 'octave'],
    ],
  },
  dance: {
    title: '댄스',
    sequence: 'Build · Drop · Break · Drop',
    slots: [
      [0, '빌드업', 70],
      [1, '드롭', 100],
      [0, '브레이크', 28, '응답', 'space'],
      [1, '드롭', 100, '후렴', 'split'],
    ],
  },
  free: { title: '자유 형식', sequence: 'A', slots: [[0, 'A', 100]] },
} satisfies Record<string, { title: string; sequence: string; slots: Slot[] }>;
export type FormId = keyof typeof forms;
export const styles: { id: BackingStyleId; bpm: number; instrument: Instrument }[] = [
  { id: 'pop-steady', bpm: 108, instrument: 'upright' },
  { id: 'ballad-open', bpm: 76, instrument: 'harp' },
  { id: 'rock-driving', bpm: 138, instrument: 'guitar' },
  { id: 'hiphop-pocket', bpm: 88, instrument: 'electric' },
  { id: 'house-pulse', bpm: 126, instrument: 'lead' },
  { id: 'bossa-sync', bpm: 112, instrument: 'clarinetLive' },
  { id: 'chamber-line', bpm: 96, instrument: 'violin' },
  { id: 'film-arc', bpm: 72, instrument: 'cello' },
];

export function restyle(
  song: Song,
  style: BackingStyleId,
  index?: number,
  layers: GenreLayers = 'all',
) {
  const next = structuredClone(song);
  const grid = barGrid(next.meter);
  for (const [i, p] of next.parts.entries()) {
    if (index !== undefined && index !== i) continue;
    for (let b = 0; b < partBars(p); b++) applyGenre(p, b, grid, style, layers, next);
  }
  return next;
}

const motifs = [
  [
    [64, 67, 69, 67],
    [64, 62, 60, 64],
    [65, 69, 72, 69],
    [67, 64, 62, 60],
  ],
  [
    [62, 65, 69, 72],
    [71, 69, 67, 65],
    [64, 67, 69, 71],
    [72, 71, 69, 67],
  ],
  [
    [72, 76, 74, 72],
    [69, 72, 76, 74],
    [72, 69, 67, 64],
    [67, 64, 62, 60],
  ],
];
function seedTheme(index: number, style: (typeof styles)[number]): Part {
  const p = newSong(-1).parts[0];
  p.theme = index + 1;
  p.themeName = '주제 ' + 'ABC'[index];
  p.instrument = style.instrument;
  const rhythm = [
    [0, 4, 6, 12],
    [0, 3, 8, 10],
    [0, 6, 8, 12],
  ][index];
  for (const [b, notes] of motifs[index].entries()) {
    notes.forEach((note, j) => {
      const i = b * 16 + rhythm[j];
      p.melody[i] = note;
      p.lengths[i] = (rhythm[j + 1] ?? 16) - rhythm[j];
      p.strengths[i] = j === 0 ? 92 : 78;
    });
    applyGenre(p, b, barGrid(), style.id, 'all');
  }
  return p;
}
export function sketch(
  form: FormId,
  style: (typeof styles)[number],
  tonic = 0,
  minor = false,
): Song {
  const song = newSong(-1);
  song.name = forms[form].title + ' 스케치';
  song.bpm = style.bpm;
  const slots: Slot[] = forms[form].slots;
  const themes = Array.from({ length: Math.max(...slots.map((s) => s[0])) + 1 }, (_, i) =>
    seedTheme(i, style),
  );
  return rekey(arrangeThemes({ ...song, themes }, form)!, tonic, minor);
}

// Refer to the original themes by position. Missing voices use a derived copy of A.
export function formSeeds(source: Song, form: FormId, fromParts = false) {
  const song = withThemeLibrary(source);
  const library = fromParts ? song.parts : song.themes!;
  const slots: Slot[] = forms[form].slots;
  return slots.map(([i, label, energy, role = '주제', variation]) => ({
    seed: library[i] ?? develop(library[0], i === 1 ? 'reverse' : 'octave', song.tonic),
    role,
    label,
    energy,
    variation,
  }));
}
export function arrangeThemes(source: Song, form: FormId, fromParts = false): Song | null {
  const song = withThemeLibrary(source);
  const parts = numberThemes(
    formSeeds(song, form, fromParts).map(({ seed, label, energy, role, variation }) => {
      const part = variation ? develop(seed, variation, song.tonic) : structuredClone(seed);
      if (fromParts) delete part.repeat;
      return { ...setLevel(part, energy), role, label };
    }),
  );
  const result = { ...song, parts };
  return songBars(result) > maxSongBars ? null : result;
}
