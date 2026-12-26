import { type Transformation, develop } from '../development';
import { sectionLevel, setLevel } from '../energy';
import { formSeeds, type FormId } from '../forms';
import { barGrid, quartersPerStep } from '../meter';
import {
  drumOrder,
  maxSongBars,
  numberThemes,
  partBars,
  partBarSteps,
  resizePart,
  type Part,
  type Role,
  type Song,
  withThemeLibrary,
} from '../song';

export type Placement = {
  seed: Part;
  role: Role;
  label: string;
  bars: number;
  locked: boolean;
  energy?: number;
  variation?: Transformation;
};
export function placement(seed: Part): Placement {
  return { seed, role: seed.role, label: seed.label ?? '', bars: partBars(seed), locked: false };
}
export function layout(song: Song, form: FormId | 'current'): Placement[] {
  if (form === 'current') return withThemeLibrary(song).parts.map(placement);
  return formSeeds(song, form).map((slot) => ({ ...placement(slot.seed), ...slot }));
}
export function naturalBars(row: Placement) {
  return partBars(row.seed) * (row.variation === 'expand' ? 2 : 1);
}
export const total = (rows: Placement[]) => rows.reduce((sum, r) => sum + r.bars, 0);
export const secondsPerBar = (song: Song) =>
  (barGrid(song.meter).steps * quartersPerStep(song.meter) * 60) / song.bpm;
export function durationTarget(song: Song, seconds: number) {
  return seconds > 0 ? Math.max(1, Math.round(seconds / secondsPerBar(song))) : 0;
}

// Allocate whole bars in order of greatest shortfall from each proportional share.
// Reserving one bar first protects short pickups when a long song is condensed.
export function fit(rows: Placement[], target: number): Placement[] | null {
  if (!rows.length || !Number.isInteger(target) || target > maxSongBars) return null;
  const free = rows.filter((r) => !r.locked);
  const budget = target - total(rows.filter((r) => r.locked));
  if (budget < free.length || (!free.length && budget)) return null;
  if (!free.length) return rows;
  const weight = total(free);
  const deficits = free.map((r) => budget * r.bars - weight);
  const sizes = free.map(() => 1);
  for (let n = free.length; n < budget; n++) {
    const i = deficits.indexOf(Math.max(...deficits));
    sizes[i]++;
    deficits[i] -= weight;
  }
  let index = 0;
  return rows.map((r) => (r.locked ? r : { ...r, bars: sizes[index++] }));
}

export const arcs = {
  rise: '점점 고조',
  arch: '중반 절정',
  late: '후반 절정',
  waves: '강약 교차',
};
export function contour(rows: Placement[], kind: keyof typeof arcs) {
  const last = rows.length - 1;
  if (last < 1) return rows;
  const peak = kind === 'late' ? Math.round(last * 0.75) : Math.round(last / 2);
  return rows.map((r, i) => {
    if (r.locked) return r;
    const ratio =
      kind === 'rise'
        ? i / last
        : kind === 'waves'
          ? i % 2
          : i <= peak
            ? i / peak
            : (last - i) / (last - peak);
    return { ...r, energy: Math.round(32 + 66 * ratio) };
  });
}

function repeatTo(part: Part, bars: number, division: number) {
  if (bars === partBars(part)) return part;
  if (bars < partBars(part)) return resizePart(part, bars, division);
  const steps = partBarSteps(part) * bars;
  function cycle<T>(values: T[], length: number) {
    return Array.from({ length }, (_, i) => {
      const value = values[i % values.length];
      return value !== null && typeof value === 'object' ? structuredClone(value) : value;
    });
  }
  part.melody = cycle(part.melody, steps);
  part.lengths = cycle(part.lengths, steps);
  part.strengths = cycle(part.strengths, steps);
  if (part.hatRolls) part.hatRolls = cycle(part.hatRolls, steps);
  if (part.bassline) part.bassline = cycle(part.bassline, steps);
  for (const id of drumOrder) part.drums[id] = cycle(part.drums[id], steps);
  part.harmony.chords = cycle(part.harmony.chords, bars);
  if (part.harmony.secondChords) part.harmony.secondChords = cycle(part.harmony.secondChords, bars);
  if (part.dynamics) part.dynamics = cycle(part.dynamics, bars);
  if (part.harmony.patterns) part.harmony.patterns = cycle(part.harmony.patterns, bars);
  if (part.texture) part.texture = cycle(part.texture, bars);
  for (const voice of part.orchestra ?? []) {
    voice.bars = cycle(voice.bars, bars);
    if (voice.answers) voice.answers = cycle(voice.answers, bars);
  }
  return part;
}
export function assemble(song: Song, rows: Placement[]): Song | null {
  if (
    !rows.length ||
    total(rows) > maxSongBars ||
    rows.some((r) => !Number.isInteger(r.bars) || r.bars < 1)
  )
    return null;
  const parts = rows.map((r) => {
    const source = r.variation ? develop(r.seed, r.variation, song.tonic) : structuredClone(r.seed);
    const part = repeatTo(source, r.bars, song.meter?.division ?? 4);
    part.role = r.role;
    if (r.label.trim()) part.label = r.label.trim().slice(0, 60);
    else delete part.label;
    if (part.role !== '주제') delete part.repeat;
    return r.energy === undefined || sectionLevel(part) === r.energy
      ? part
      : setLevel(part, r.energy);
  });
  return { ...withThemeLibrary(song), parts: numberThemes(parts) };
}
