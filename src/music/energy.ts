import type { Part } from './song';
import { energyAt } from './texture';

export function levelsOf(part: Part) {
  return part.harmony.chords.map((_, bar) => energyAt(part, bar));
}

function mean(values: number[]) {
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

export function sectionLevel(part: Part) {
  return part.texture ? Math.round(mean(levelsOf(part))) : (part.energy ?? 100);
}

// Move the average toward the new level by scaling distances to 0 or 100.
// This preserves the order of peaks and valleys instead of clipping each bar.
export function setLevel(part: Part, level: number): Part {
  if (!part.texture?.some((b) => b?.energy !== undefined)) return { ...part, energy: level };
  const current = mean(levelsOf(part));
  if (current === level || (level > 0 && level < 100 && Math.round(current) === level)) return part;
  // Resolve exact halves downward so the rounded average still matches the slider.
  const shift = (value: number) =>
    level < current
      ? Math.max(0, Math.ceil((value * level) / current - 0.5))
      : 100 - Math.round(((100 - value) * (100 - level)) / (100 - current));
  const texture = part.texture.map((b) =>
    b?.energy === undefined ? b : { ...b, energy: shift(b.energy) },
  );
  return { ...part, energy: shift(part.energy ?? 100), texture };
}
