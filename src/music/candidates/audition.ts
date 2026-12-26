import { applyMeasureCandidate, type MeasureCandidate } from '../measure';
import { partStartBar } from '../song';
import type { Context } from './context';

export type Scope = 'bar' | 'around' | 'solo';
export function audition(ctx: Context, candidate: MeasureCandidate, scope: Scope, current = false) {
  const { song, idx, bar, grid, prev, next } = ctx;
  const draft = { ...song, parts: [...song.parts] };
  const part = structuredClone(song.parts[idx]);
  draft.parts[idx] = part;
  // Both sides of a comparison use the same mix and playback window.
  if (!current) applyMeasureCandidate(part, bar, candidate, grid);
  if (scope === 'solo') {
    delete part.texture;
    delete part.orchestra;
    part.energy = 100;
    part.dropout = false;
    if (candidate.element === '화음') delete part.harmony.patterns;
    // Don't carry an earlier sustained note into a solo candidate's opening rest.
    if (candidate.element === '멜로디' && bar > 0)
      part.melody.fill(null, (bar - 1) * grid.steps, bar * grid.steps);
    // The solo control treats kick, snare and hat as one drum kit.
    part.volumes = {
      melody: candidate.element === '멜로디' ? 0.65 : 0,
      drums: candidate.element === '리듬' ? 0.75 : 0,
      bass: candidate.element === '베이스' ? 0.55 : 0,
      chords: candidate.element === '화음' ? 0.5 : 0,
    };
  }
  const absolute = partStartBar(song, idx) + bar;
  return {
    draft,
    start: (absolute - (scope === 'around' && prev ? 1 : 0)) * grid.steps,
    end: (absolute + (scope === 'around' && next ? 2 : 1)) * grid.steps,
  };
}
