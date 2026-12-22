import { develop } from './development';
import { copyMeasure } from './measure';
import { inMajor } from './pitches';
import { newSong, resizePart, type Song } from './song';
import { relativeMajor, type Key } from './tonality';

// Onsets in a 4/4 bar, indexed by how many notes the player has entered.
export const motifRhythms = {
  even: {
    name: '박에 맞춰',
    starts: [
      [0, 4, 8],
      [0, 4, 8, 12],
      [0, 4, 8, 12, 14],
    ],
  },
  dotted: {
    name: '길고 짧게',
    starts: [
      [0, 6, 8],
      [0, 6, 8, 14],
      [0, 6, 8, 11, 12],
    ],
  },
  syncopated: {
    name: '당김음',
    starts: [
      [0, 3, 10],
      [0, 3, 6, 10],
      [0, 3, 6, 10, 13],
    ],
  },
} as const;
export const motifAnswers = {
  original: '원형만',
  step: '한 음 위로',
  reverse: '거꾸로',
  split: '리듬 쪼개기',
} as const;

export type MotifRhythm = keyof typeof motifRhythms;
export type MotifAnswer = keyof typeof motifAnswers;

// Eight playable degrees and one extra for a diatonic sequence above the octave.
export function motifScale(key: Key) {
  const base = 60 + (key.tonic ?? 0);
  return Array.from({ length: 15 }, (_, i) => base + i).filter((n) =>
    inMajor(n, relativeMajor(key)),
  );
}

export function motifSong(
  degrees: readonly number[],
  key: Key,
  rhythm: MotifRhythm,
  answer: MotifAnswer,
): Song {
  if (
    degrees.length < 3 ||
    degrees.length > 5 ||
    degrees.some((d) => !Number.isInteger(d) || d < 0 || d > 7)
  ) {
    throw Error('음계에서 3~5개 음을 골라 주세요.');
  }
  const song = newSong(-1, 1);
  song.name = '모티프 스케치';
  song.tonic = key.tonic ?? 0;
  song.minor = key.minor ?? false;
  const part = song.parts[0];
  const scale = motifScale(key);
  const starts = motifRhythms[rhythm].starts[degrees.length - 3];
  degrees.forEach((d, i) => {
    const step = starts[i];
    part.melody[step] = scale[d];
    part.lengths[step] = (starts[i + 1] ?? 16) - step;
    part.strengths[step] = step % 8 === 0 ? 94 : 78;
  });
  if (answer === 'original') return song;

  // Keep the original and the reply in the same editable theme.
  const phrase = resizePart(part, 2, 4);
  if (answer === 'step') {
    copyMeasure(part, 0, phrase, 1);
    degrees.forEach((d, i) => {
      phrase.melody[16 + starts[i]] = scale[d + 1];
    });
  } else {
    copyMeasure(develop(part, answer), 0, phrase, 1);
  }
  song.parts[0] = phrase;
  return song;
}
