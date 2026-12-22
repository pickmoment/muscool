import { barGrid } from '../meter';
import type { MeasureCandidate } from '../measure';
import { partBars, type Part, type Song } from '../song';

type Neighbour = { part: Part; bar: number };
export type Context = {
  song: Song;
  idx: number;
  part: Part;
  bar: number;
  grid: ReturnType<typeof barGrid>;
  prev?: Neighbour;
  next?: Neighbour;
  sevenths: boolean;
};
export type Suggestion = MeasureCandidate & { group: string; score: number };

export function makeContext(
  song: Song,
  idx: number,
  bar: number,
  sevenths = false,
  crossSections = true,
): Context {
  const part = song.parts[idx];
  const before = crossSections && song.parts[idx - 1];
  const after = crossSections && song.parts[idx + 1];
  const prev =
    bar > 0
      ? { part, bar: bar - 1 }
      : before
        ? { part: before, bar: partBars(before) - 1 }
        : undefined;
  const next =
    bar + 1 < partBars(part) ? { part, bar: bar + 1 } : after ? { part: after, bar: 0 } : undefined;
  return { song, idx, part, bar, grid: barGrid(song.meter), prev, next, sevenths };
}
