export { audibleLayers } from '../sounding';
import { levelsOf } from '../energy';

import type { Part, Song } from '../song';
import { layers, type BarTexture, type Layer } from '../texture';

export const shapes = {
  '점진적 고조': [20, 40, 70, 100],
  '점진적 이완': [100, 70, 40, 20],
  '절정과 여운': [30, 65, 100, 35],
  '두 번 고조': [35, 85, 45, 100],
  '후렴 직전': [50, 70, 95, 15],
} as const;
export const names: Record<Layer, string> = {
  melody: '멜로디',
  chords: '화음',
  bass: '베이스',
  kick: '킥',
  snare: '스네어',
  hat: '하이햇',
};
export type Mix = {
  levels: number[];
  overrides: NonNullable<BarTexture['layers']>[];
  dropout: boolean;
  voices: (boolean | null)[][];
};
export function initial(part: Part): Mix {
  return {
    levels: levelsOf(part),
    overrides: part.harmony.chords.map((_, i) => ({ ...part.texture?.[i]?.layers })),
    dropout: !!part.dropout,
    voices: part.orchestra?.map((v) => [...v.bars]) ?? [],
  };
}

export function curve(shape: keyof typeof shapes, count: number) {
  const points = shapes[shape];
  return Array.from({ length: count }, (_, i) => {
    const t = (i * (points.length - 1)) / Math.max(1, count - 1);
    const j = Math.floor(t);
    const a = points[j],
      b = points[j + 1] ?? a;
    return Math.round(a + (t - j) * (b - a));
  });
}

type Point = { position: number; level: number; bar: number };
export type Stroke = Point & { anchor: number; values: number[] };

// Store the interpolated value at each bar centre as the pointer crosses it.
// The bar currently under the pointer follows the pen until it leaves the bar.
export function drawSegment(from: Stroke, to: Point, locked: number[]): Stroke {
  const values = [...from.values];
  const span = to.position - from.position;
  let anchor = from.bar === to.bar ? from.anchor : to.level;
  if (from.bar !== to.bar && !locked.includes(from.bar)) values[from.bar] = from.anchor;
  for (let b = Math.min(from.bar, to.bar); b <= Math.max(from.bar, to.bar); b++) {
    const t = span === 0 ? 1 : (b - from.position) / span;
    if (t < 0 || t > 1) continue;
    const n = Math.round(from.level + (to.level - from.level) * t);
    if (b === to.bar) anchor = n;
    if (!locked.includes(b)) values[b] = n;
  }
  if (!locked.includes(to.bar)) values[to.bar] = to.level;
  return { ...to, anchor, values };
}

export function paint(
  mix: Mix,
  layer: Layer | number,
  value: boolean | undefined,
  start: number,
  end: number,
  locked: number[],
) {
  const first = Math.min(start, end);
  const last = Math.max(start, end);
  const skip = (i: number) => i < first || i > last || locked.includes(i);
  if (typeof layer === 'number') {
    const voices = mix.voices.map((row, slot) =>
      slot === layer ? row.map((n, i) => (skip(i) ? n : (value ?? null))) : row,
    );
    return { ...mix, voices };
  }
  const overrides = mix.overrides.map((row, i) => {
    if (skip(i)) return row;
    const next = { ...row };
    if (value === undefined) delete next[layer];
    else next[layer] = value;
    return next;
  });
  return { ...mix, overrides };
}

// A lock restores the original bar in the audition. Releasing it reveals any
// edits already made in the open dialog. Keep old settings on untouched bars.
export function design(song: Song, idx: number, mix: Mix, locked: number[]) {
  const part = song.parts[idx];
  const previous = initial(part);
  const last = previous.levels.length - 1;
  const dropout = locked.includes(last) ? previous.dropout : mix.dropout;
  const changed = previous.levels.map(
    (level, i) =>
      !locked.includes(i) &&
      (level !== mix.levels[i] ||
        mix.voices.some((row, j) => row[i] !== previous.voices[j][i]) ||
        layers.some((k) => previous.overrides[i][k] !== mix.overrides[i][k]) ||
        (i === last && dropout !== previous.dropout)),
  );
  const count = changed.filter(Boolean).length;
  if (!count) return { draft: song, part, changed, count };
  const texture = changed.map((edit, i) => {
    if (!edit) return part.texture?.[i] ?? null;
    const bar: BarTexture = {};
    if (mix.levels[i] !== (part.energy ?? 100)) bar.energy = mix.levels[i];
    if (Object.keys(mix.overrides[i]).length) bar.layers = { ...mix.overrides[i] };
    return bar.energy !== undefined || bar.layers ? bar : null;
  });
  const next = { ...part };
  if (part.orchestra)
    next.orchestra = part.orchestra.map((v, j) => ({
      ...v,
      bars: v.bars.map((n, i) => (changed[i] ? mix.voices[j][i] : n)),
    }));
  if (texture.some(Boolean)) next.texture = texture;
  else delete next.texture;
  if (dropout !== previous.dropout) next.dropout = dropout;
  const parts = [...song.parts];
  parts[idx] = next;
  return { draft: { ...song, parts }, part: next, changed, count };
}
