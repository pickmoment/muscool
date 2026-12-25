import { partBars, songBars, type Song } from './song';

export const dynamicsPresets = [
  '점점 크게',
  '점점 작게',
  '가운데 강조',
  '고르게',
  '초기화',
] as const;
export type DynamicsPreset = (typeof dynamicsPresets)[number];

export function dynamicsLevels(song: Song) {
  return song.parts.flatMap((part) =>
    part.harmony.chords.map((_, bar) => part.dynamics?.[bar] ?? 100),
  );
}

// A full-strength peak leaves the mix intact. An even-length arch has two peaks.
export function dynamicsShape(count: number, preset: DynamicsPreset) {
  return Array.from({ length: count }, (_, i) => {
    const progress = count < 2 ? 1 : i / (count - 1);
    switch (preset) {
      case '점점 크게':
        return Math.round(40 + 60 * progress);
      case '점점 작게':
        return Math.round(100 - 60 * progress);
      case '가운데 강조':
        return count < 3
          ? 100
          : Math.round(40 + (60 * Math.min(i, count - 1 - i)) / Math.floor((count - 1) / 2));
      case '고르게':
        return 70;
      case '초기화':
        return 100;
    }
  });
}

// Keep the library, orchestration and per-note accents untouched. The editor
// passes its current workspace, which may itself be a set of original themes.
export function applyDynamics(song: Song, levels: readonly number[]) {
  if (
    levels.length !== songBars(song) ||
    Array.from(levels).some((value) => !Number.isInteger(value) || value < 0 || value > 100)
  )
    throw Error('마디별 강약은 0~100 사이의 정수로 정해 주세요.');
  let first = 0;
  const changed: number[] = [];
  const parts = song.parts.map((part) => {
    const offset = first;
    first += partBars(part);
    const count = changed.length;
    const dynamics = levels.slice(offset, first).map((value, bar) => {
      const current = part.dynamics?.[bar] ?? null;
      if ((current ?? 100) === value) return current;
      changed.push(offset + bar);
      return value === 100 ? null : value;
    });
    if (changed.length === count) return part;
    const next = { ...part };
    if (dynamics.every((value) => (value ?? 100) === 100)) delete next.dynamics;
    else next.dynamics = dynamics;
    return next;
  });
  return { draft: changed.length ? { ...song, parts } : song, changed };
}
