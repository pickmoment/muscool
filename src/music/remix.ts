import { previewSong } from './journey';
import type { Song } from './song';
import type { Layer } from './texture';
import type { Work } from '../storage/database';

export const stems = [
  { name: '멜로디', layers: ['melody'], channel: 0 },
  { name: '화음', layers: ['chords'], channel: 1 },
  { name: '베이스', layers: ['bass'], channel: 2 },
  { name: '드럼', layers: ['kick', 'snare', 'hat'], channel: 9 },
] as const;
export const eightBars = Array.from({ length: 8 }, (_, b) => b);
export function remixSource() {
  const song = previewSong('scene');
  return { ...song, parts: song.parts.slice(1, 3) };
}
export type Mix = boolean[][];
export function mixPattern(enabled: (row: number, bar: number) => boolean = () => true): Mix {
  return stems.map((_, row) => eightBars.map((b) => enabled(row, b)));
}
export function renderMix(original: Song, mix: Mix): Song {
  return {
    ...original,
    parts: original.parts.map((part, i) => ({
      ...part,
      texture: part.harmony.chords.map((_, b) => {
        const layers: Partial<Record<Layer, boolean>> = {};
        stems.forEach((stem, row) => {
          if (!mix[row][i * 4 + b]) for (const layer of stem.layers) layers[layer] = false;
        });
        return Object.keys(layers).length ? { layers } : null;
      }),
    })),
  };
}
export function remixWork(song: Song): Work {
  return {
    song: {
      ...structuredClone(song),
      id: crypto.randomUUID(),
      name: song.name + ' · 내 편곡',
      finished: false,
      updatedAt: Date.now(),
    },
    free: true,
    part: 0,
    stage: 2,
    versions: [],
  };
}
