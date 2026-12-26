import { autoBassline, secondBackingStep } from '../bassline';
import { setBackingPattern } from '../chords';
import { barGrid } from '../meter';
import { drumOrder, partBars, type Part, type Song } from '../song';
import { energyAt } from '../texture';
import { planBars } from './plan';
import { patternHits } from './patterns';
import { writeBass, writeMelody } from './voices';
import type { Grid, Hits, Layer, Pattern, Settings } from './types';

export function defaultSettings(part: Part): Settings {
  const count = partBars(part);
  return {
    development: count === 1 ? 'steady' : 'vary',
    cycle: count >= 8 ? 4 : 2,
    density: 50,
    variation: 55,
    swing: 0,
    fill: count >= 4,
    followEnergy: true,
    layers: ['drums'],
    bassMode: part.bassline ? 'keep' : 'root',
    chordMode: 'style',
    protect: false,
    locked: [],
  };
}

function attacks(part: Part, bar: number, grid: Grid, bass: (number | null)[]) {
  const start = bar * grid.steps;
  const steps = (row: (number | boolean | null)[]) =>
    row.slice(start, start + grid.steps).flatMap((value, i) => (value ? [i] : []));
  const chord = part.harmony.chords[bar];
  const pattern = part.harmony.patterns?.[bar];
  return {
    kick: steps(part.drums.kick),
    snare: steps(part.drums.snare),
    hat: steps(part.drums.hat),
    bass: steps(bass),
    melody: steps(part.melody),
    chords: chord
      ? (pattern?.chords ?? [0, secondBackingStep(grid)].filter((t) => t < grid.steps))
      : [],
  };
}

type Row = ReturnType<typeof attacks>;
export function sectionRows(part: Part, grid: Grid) {
  const bass = part.bassline ?? autoBassline(part, grid);
  return Array.from({ length: partBars(part) }, (_, bar) => attacks(part, bar, grid, bass));
}

export function populated(row: Row, layer: Layer) {
  return layer === 'drums' ? drumOrder.some((id) => row[id].length > 0) : row[layer].length > 0;
}

// Existing files contain notes, not their edit history. Protect nonempty lanes independently.
function protectedLane(row: Row, layer: Layer, part: Part, bar: number) {
  if (layer === 'chords') return !!part.harmony.patterns?.[bar];
  return populated(row, layer);
}

function reuse(row: Row): Hits {
  const drums = [...new Set([...row.kick, ...row.snare, ...row.hat])].sort((a, b) => a - b);
  const pulse = [row.melody, row.chords, row.bass, drums].find((line) => line.length) ?? [];
  return {
    kick: drums.length ? row.kick : pulse,
    snare: row.snare,
    hat: row.hat,
    chords: row.chords.length ? row.chords : pulse,
    bass: row.bass.length ? row.bass : pulse,
  };
}

export function design(
  song: Song,
  idx: number,
  settings: Settings,
  pattern: Pattern,
  sourceBar?: number,
) {
  const grid = barGrid(song.meter);
  const original = song.parts[idx];
  const before = sectionRows(original, grid);
  const base: Hits =
    sourceBar === undefined ? patternHits(pattern, grid) : reuse(before[sourceBar]);
  const levels = before.map((_, bar) => energyAt(original, bar));
  const plans = planBars(base, grid, before.length, levels, settings);
  const melodyPlans =
    sourceBar !== undefined && before[sourceBar].melody.length && settings.layers.includes('melody')
      ? planBars(
          { ...base, chords: before[sourceBar].melody },
          grid,
          before.length,
          levels,
          settings,
        )
      : plans;
  const part = structuredClone(original);
  const locks = new Set(settings.locked);
  const skipped: Layer[][] = [];
  const changed: boolean[] = [];
  const hasWrittenBass = !!original.bassline;
  let wroteBass = false;
  const sourceStyle =
    sourceBar === undefined
      ? pattern.style
      : (original.harmony.patterns?.[sourceBar]?.style ?? 'pop-steady');
  const sourceMode =
    sourceBar === undefined ? undefined : original.harmony.patterns?.[sourceBar]?.chordMode;
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

  for (const [i, { hits }] of plans.entries()) {
    const row = before[i];
    const skip = settings.layers.filter(
      (layer) => locks.has(i) || (settings.protect && protectedLane(row, layer, original, i)),
    );
    skipped.push(skip);
    const active = (layer: Layer) => settings.layers.includes(layer) && !skip.includes(layer);
    const start = i * grid.steps;
    let modified = false;
    if (active('drums')) {
      for (const id of drumOrder) {
        if (same(row[id], hits[id])) continue;
        if (id === 'hat') part.hatRolls?.fill(1, start, start + grid.steps);
        part.drums[id].fill(false, start, start + grid.steps);
        for (const step of hits[id]) part.drums[id][start + step] = true;
        modified = true;
      }
    }
    if (active('bass')) {
      const previous = (part.bassline ?? autoBassline(original, grid)).slice(
        start,
        start + grid.steps,
      );
      writeBass(part, i, grid, hits.bass, settings.bassMode, song);
      if (part.bassline && !same(previous, part.bassline.slice(start, start + grid.steps))) {
        wroteBass = true;
        modified = true;
      }
    }
    if (active('chords') && original.harmony.chords[i]) {
      const previous = original.harmony.patterns?.[i];
      const chordMode = settings.chordMode === 'style' ? sourceMode : settings.chordMode;
      const bass =
        previous?.bass ??
        (original.harmony.bass ? [0, secondBackingStep(grid)].filter((t) => t < grid.steps) : []);
      const bassStyle = previous?.bassStyle ?? previous?.style ?? 'plain';
      if (
        previous?.style !== sourceStyle ||
        previous.chordMode !== chordMode ||
        !same(previous.chords, hits.chords)
      ) {
        setBackingPattern(part.harmony, i, {
          style: sourceStyle,
          chords: [...hits.chords],
          bass: [...bass],
          ...(chordMode && { chordMode }),
          ...(bassStyle !== sourceStyle && bass.length ? { bassStyle } : {}),
        });
        modified = true;
      }
    }
    if (active('melody') && row.melody.length) {
      // Use the phrase's comping attacks, then percussion for drum-only sources.
      const targets = melodyPlans[i].hits.chords;
      writeMelody(part, i, grid, targets);
      if (
        !same(
          part.melody.slice(start, start + grid.steps),
          original.melody.slice(start, start + grid.steps),
        )
      )
        modified = true;
    }
    changed.push(modified);
  }
  if (!hasWrittenBass && !wroteBass) delete part.bassline;
  const draft = { ...song, parts: song.parts.map((p, i) => (i === idx ? part : p)) };
  const rows = sectionRows(part, grid);
  return { draft, plans, before, rows, skipped, changed, wroteBass, levels };
}
