import type { BarPlan, Grid, Hits, Settings } from './types';

type Controls = Pick<
  Settings,
  'development' | 'cycle' | 'density' | 'variation' | 'swing' | 'fill' | 'followEnergy'
>;
type Lane = keyof Hits;
const ordered = (values: number[]) => [...new Set(values)].sort((a, b) => a - b);
const percent = (n: number) => Math.min(100, Math.max(0, n));

function mapHits(hits: Hits, transform: (row: number[], lane: Lane) => number[]): Hits {
  const lane = (id: Lane) => ordered(transform(hits[id], id));
  return {
    kick: lane('kick'),
    snare: lane('snare'),
    hat: lane('hat'),
    chords: lane('chords'),
    bass: lane('bass'),
  };
}

function divide(start: number, width: number, count: number) {
  const n = Math.min(width, count);
  return Array.from({ length: n }, (_, i) => start + Math.round((i * width) / n));
}

// At 50 the original pattern is exact. Empty parts stay empty when increasing density.
function densityPlan(base: Hits, grid: Grid) {
  const { starts, beats } = grid;
  const halves = starts.flatMap((s, i) => divide(s, beats[i], 2).slice(1));
  const quarters = starts.flatMap((s, i) => divide(s, beats[i], 4));
  const extras = mapHits(base, (row, lane) => {
    if (!row.length) return [];
    const ghost = row.filter((n) => n > 0).map((n) => n - 1);
    const pool =
      lane === 'hat'
        ? [...starts, ...halves, ...quarters]
        : lane === 'snare'
          ? [...ghost, ...halves, ...starts]
          : [...halves, ...starts, ...quarters];
    const count =
      lane === 'hat'
        ? starts.length * 2
        : lane === 'bass'
          ? starts.length
          : Math.ceil(starts.length / 2);
    return [...new Set(pool)].filter((n) => !row.includes(n)).slice(0, count);
  });
  return (amount: number) =>
    mapHits(base, (row, lane) => {
      if (amount === 50 || !row.length) return row;
      if (amount > 50) {
        const pool = extras[lane];
        return [...row, ...pool.slice(0, Math.round((pool.length * (amount - 50)) / 50))];
      }
      // Retain the opening attack and spread remaining accents across the measure.
      const count = Math.max(1, Math.round((row.length * amount) / 50));
      return Array.from({ length: count }, (_, i) => row[Math.floor((i * row.length) / count)]);
    });
}

// Delay the exact halfway point toward the last third of a beat. A triplet or
// one-cell subdivision already lacks a movable midpoint. Never merge attacks.
function swingHits(hits: Hits, grid: Grid, amount: number) {
  if (!amount) return hits;
  const moves: { step: number; beat: number; distance: number }[] = [];
  grid.beats.forEach((width, i) => {
    if (width < 4 || width % 2) return;
    const step = grid.starts[i] + width / 2;
    const playing = Object.values(hits).filter((row) => row.includes(step));
    if (!playing.length) return;
    const free = playing.map((row) => (row[row.indexOf(step) + 1] ?? grid.steps) - step - 1);
    const max = Math.min(Math.round(width / 6), ...free);
    for (let distance = 1; distance <= max; distance++) moves.push({ step, beat: i, distance });
  });
  // Distribute whole cells over beats, starting with 2 and 4. Instruments
  // sharing the same offbeat move together, even when one has less room.
  moves.sort((a, b) => a.distance - b.distance || (b.beat % 2) - (a.beat % 2));
  const delays = new Map<number, number>();
  for (const { step, distance } of moves.slice(0, Math.round((moves.length * amount) / 100))) {
    delays.set(step, distance);
  }
  return mapHits(hits, (row) => row.map((step) => step + (delays.get(step) ?? 0)));
}

function changeHits(hits: Hits, grid: Grid, strength: number, answer: boolean) {
  return mapHits(hits, (row) => {
    const result = new Set(row);
    const count = Math.ceil((row.length * strength) / 100);
    // The response displaces the front of the phrase. A variation changes its tail.
    const targets = answer ? row.slice(0, count) : row.slice(row.length - count).reverse();
    for (const n of targets) {
      const beat = grid.starts.findIndex((s, i) => n < s + grid.beats[i]);
      const shift = Math.max(1, Math.floor(grid.beats[beat] / (answer ? 2 : 4)));
      const next = (n + shift) % grid.steps;
      if (!result.has(next)) {
        if (answer || n !== 0) result.delete(n);
        result.add(next);
      } else if (n !== 0) {
        result.delete(n);
      }
    }
    return [...result];
  });
}

function ending(hits: Hits, grid: Grid, strength: number, fill: boolean) {
  const last = grid.starts.at(-1) || Math.floor(grid.steps / 2);
  if (!fill) {
    const stop = Math.max(1, grid.steps - Math.ceil(((grid.steps - last) * strength) / 100));
    return mapHits(hits, (row) => row.filter((n) => n < stop));
  }
  const roll = divide(last, grid.steps - last, 2 + Math.round(strength / 50));
  const drums = hits.kick.length + hits.snare.length + hits.hat.length > 0;
  return mapHits(hits, (row, lane) => {
    if (drums && lane === 'snare') return [...row.filter((n) => n < last), ...roll];
    if (!row.length) return [];
    if (lane === 'hat') return row.filter((n) => n < last);
    if (!drums && (lane === 'bass' || !hits.bass.length)) return [...row, ...roll];
    return [...row, ...roll.slice(-1)];
  });
}

export function planBars(
  base: Hits,
  grid: Grid,
  bars: number,
  energy: number | readonly number[],
  settings: Controls,
): BarPlan[] {
  const { development, cycle, followEnergy } = settings;
  const strength = percent(settings.variation);
  const pattern = mapHits(base, (row) =>
    row.filter((n) => Number.isInteger(n) && n >= 0 && n < grid.steps),
  );
  const density = densityPlan(pattern, grid);
  return Array.from({ length: bars }, (_, i) => {
    const level = followEnergy
      ? percent(typeof energy === 'number' ? energy : (energy[i] ?? 100)) / 100
      : 1;
    const position = i % cycle;
    const end = position === cycle - 1;
    const ramp = development === 'rise' ? 1 : development === 'fall' ? -1 : 0;
    const progress = position / (cycle - 1);
    const amount = percent(settings.density + ramp * (progress - 0.5) * strength) * level;
    let hits = density(amount);
    let label = ramp && strength ? (ramp > 0 ? '↑' : '↓') + (position + 1) : 'A';
    if (
      strength > 0 &&
      ((development === 'vary' && end) || (development === 'answer' && position >= cycle / 2))
    ) {
      hits = changeHits(hits, grid, strength, development === 'answer');
      label = development === 'answer' ? 'B' : 'A′';
    }
    if ((development === 'fill' && end) || (settings.fill && i === bars - 1)) {
      hits = ending(hits, grid, strength, true);
      label = 'F';
    } else if (development === 'break' && end && strength > 0) {
      hits = ending(hits, grid, strength, false);
      label = '–';
    }
    return { label, hits: swingHits(hits, grid, percent(settings.swing)) };
  });
}
