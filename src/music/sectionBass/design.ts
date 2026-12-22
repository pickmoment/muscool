import { autoBassline } from '../bassline';
import { barGrid } from '../meter';
import { partBars, partBarSteps, type Part, type Song } from '../song';
import { pitches } from './pitch';
import { timing } from './rhythm';
import type { Row, Settings } from './types';

export function populatedBars(part: Part, row: Row) {
  const size = partBarSteps(part);
  return part.harmony.chords.flatMap((_, i) =>
    row.slice(i * size, (i + 1) * size).some(Boolean) ? [i] : [],
  );
}

export function defaults(song: Song, idx: number, arranged: boolean, bar = 0): Settings {
  const part = song.parts[idx];
  const original = part.bassline ?? autoBassline(part, barGrid(song.meter));
  const filled = populatedBars(part, original);
  const tonic = 36 + (song.tonic ?? 0);
  return {
    style: '근음과 5도',
    rhythm: '스타일 기본',
    development: partBars(part) >= 4 ? '질문과 응답' : '반복',
    approach: '없음',
    gap: '으뜸음',
    source: filled.includes(bar) ? bar : (filled[0] ?? 0),
    center: 36,
    density: 50,
    pedal: tonic > 42 ? tonic - 12 : tonic,
    connect: arranged && song.parts.length > 1,
    protect: !!part.bassline && filled.length > 0 && filled.length < partBars(part),
    locked: [],
  };
}

function compare(original: Row, row: Row, size: number) {
  const changed = Array<boolean>(row.length / size).fill(false);
  for (let i = 0; i < row.length; i++)
    if (row[i] !== original[i]) changed[Math.floor(i / size)] = true;
  return changed;
}

export function design(song: Song, idx: number, options: Settings, preferred = 0) {
  const part = song.parts[idx];
  const grid = barGrid(song.meter);
  const original = part.bassline ?? autoBassline(part, grid);
  const filled = populatedBars(part, original);
  const protectedBars = options.protect ? filled : [];
  const locked = [...new Set([...protectedBars, ...options.locked])].sort((a, b) => a - b);
  const settings = { ...options, locked };
  const seen = new Set<string>();
  // Keep the selected variation when locks make two choices sound alike.
  const variants = [0, 1, 2].sort((a, b) => Number(b === preferred) - Number(a === preferred));
  const choices = variants
    .flatMap((variant) => {
      const ctx = { song, idx, settings, original, variant };
      const row = pitches(ctx, timing(ctx));
      const key = row.join(',');
      if (seen.has(key)) return [];
      seen.add(key);
      const changed = compare(original, row, grid.steps);
      const count = changed.filter(Boolean).length;
      const parts = [...song.parts];
      if (count) parts[idx] = { ...part, bassline: row };
      const notes = row.filter((n) => n !== null);
      const aligned = row.reduce<number>(
        (sum, n, i) => sum + Number(n !== null && part.drums.kick[i]),
        0,
      );
      return [
        {
          variant,
          row,
          changed,
          count,
          aligned,
          notes: notes.length,
          low: notes.length ? Math.min(...notes) : null,
          high: notes.length ? Math.max(...notes) : null,
          draft: count ? { ...song, parts } : song,
        },
      ];
    })
    .sort((a, b) => a.variant - b.variant);
  const different = choices.filter((c) => c.count > 0);
  return {
    original,
    filled,
    locked,
    protectedBars,
    choices: different.length ? different : choices,
  };
}
