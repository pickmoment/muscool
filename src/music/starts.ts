import { type ChordId } from './chords';
import { drumOrder, newSong, numberThemes, type Part, type Song } from './song';
import { forms, type FormId, arrangeThemes } from './forms';
import type { Instrument } from './instruments';

export type Ensemble = Pick<Part, 'instrument' | 'bassInstrument' | 'chordInstrument'>;
export const ensembles: { name: string; instruments: Ensemble }[] = [
  {
    name: '피아노와 현악',
    instruments: {
      instrument: 'piano',
      chordInstrument: 'strings',
      bassInstrument: 'cello',
    },
  },
  {
    name: '클래식 기타와 피아노',
    instruments: {
      instrument: 'nylon',
      chordInstrument: 'piano',
      bassInstrument: 'cello',
    },
  },
  {
    name: '목관과 하프',
    instruments: {
      instrument: 'flute',
      chordInstrument: 'harp',
      bassInstrument: 'clarinet',
    },
  },
  {
    name: '재즈 트리오',
    instruments: {
      instrument: 'vibraphone',
      chordInstrument: 'electric',
      bassInstrument: 'doubleBass',
    },
  },
  {
    name: '신스 밴드',
    instruments: { instrument: 'lead', chordInstrument: 'pad', bassInstrument: 'synthBass' },
  },
];
export function emptyStart(bars: number, name: string, bpm: number, ensemble?: Ensemble) {
  const song = newSong(-1, bars);
  song.name = name;
  song.bpm = bpm;
  if (ensemble) Object.assign(song.parts[0], ensemble);
  return song;
}
export function melodyStart(
  notes: readonly (number | null)[],
  steps: 2 | 4,
  bpm: number,
  instrument: Instrument,
) {
  const song = emptyStart(
    Math.max(1, Math.ceil((notes.length * steps) / 16)),
    '멜로디 스케치',
    bpm,
    { instrument },
  );
  const part = song.parts[0];
  notes.forEach((n, i) => {
    part.melody[i * steps] = n;
    part.lengths[i * steps] = steps;
  });
  return song;
}
export function harmonyStart(
  chords: readonly (ChordId | null)[],
  bpm: number,
  tonic: number,
  minor: boolean,
) {
  const song = emptyStart(chords.length, '코드 스케치', bpm);
  song.parts[0].harmony.chords = [...chords];
  return { ...song, tonic, minor };
}
export function bassStart(notes: readonly (number | null)[], bars: number, bpm: number) {
  const song = emptyStart(bars, '베이스 스케치', bpm);
  song.parts[0].bassline = song.parts[0].melody.map((_, step) =>
    step % 2 === 0 ? (notes[(step / 2) % 8] ?? null) : null,
  );
  return song;
}
export function rhythmStart(drums: Part['drums'], bars: number, bpm: number) {
  const song = emptyStart(bars, '리듬 스케치', bpm);
  const part = song.parts[0];
  for (const id of drumOrder)
    part.drums[id] = part.drums[id].map((_, step) => drums[id][step % 16]);
  return song;
}
function blankThemes(count: number, bars: number) {
  return numberThemes(
    Array.from({ length: count }, (_, i) => ({
      ...newSong(-1, bars).parts[0],
      themeName: '주제 ' + String.fromCharCode(65 + i),
    })),
  );
}
export function formStart(id: FormId, bars: number, bpm: number) {
  const shape = forms[id];
  const themes = blankThemes(1 + Math.max(...shape.slots.map(([i]) => i)), bars);
  const song = emptyStart(bars, shape.title + ' 설계', bpm);
  const draft = arrangeThemes({ ...song, themes }, id);
  if (!draft) throw new RangeError('구간 길이를 줄여 주세요.');
  // Empty slots have no variation history until there is a phrase to transform.
  for (const p of draft.parts) delete p.variations;
  return draft;
}
export function energyStart(levels: readonly number[], bars: number, bpm: number): Song {
  const song = emptyStart(bars, '에너지 스케치', bpm);
  const themes = blankThemes(levels.length, bars);
  const parts = structuredClone(themes);
  parts.forEach((p, i) => {
    p.energy = levels[i];
    p.label = '구간 ' + (i + 1);
  });
  return { ...song, themes, parts };
}
