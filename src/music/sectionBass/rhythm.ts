import { barGrid } from '../meter';
import { barNotes, partBars, type Part } from '../song';
import type { Context, Settings } from './types';

type Grid = ReturnType<typeof barGrid>;
const unique = (row: number[]) => [...new Set(row)];
const sorted = (row: number[]) => unique(row).sort((a, b) => a - b);

// Compound beats keep their 2+3 or 3+2 accents. A single 3/8 group needs
// three smaller pulses to give the bass somewhere to move.
function pulses(grid: Grid) {
  const { starts, steps, denominator, numerator } = grid;
  const unit = steps / numerator;
  const beats = starts.length === 1 ? [0, unit, 2 * unit] : starts;
  const split = (fraction: number) =>
    beats.map((start, i) => {
      const width = (beats[i + 1] ?? steps) - start;
      const compound = denominator === 8 && width === 3 * unit;
      const amount = compound && fraction === 0.5 ? 2 / 3 : fraction;
      return start + Math.min(width - 1, Math.round(width * amount));
    });
  return { beats, off: split(0.5), early: split(0.25), late: split(0.75) };
}

type Pulses = ReturnType<typeof pulses>;

function groove({ beats, off, early, late }: Pulses, style: Settings['style'], phase: number) {
  const middle = Math.ceil(beats.length / 2);
  const anchors = [0, beats[middle]];
  const pickup = off[middle - 1];
  const tail = off.at(-1)!;
  const alternating = beats.map((step, i) => (i % 2 ? off[i] : step));
  const walking = beats.map((step, i) => (i ? off[i - 1] : step));
  const patterns: Record<Settings['style'], number[][]> = {
    근음: [anchors, [0, pickup, tail], [0, beats.at(-1)!]],
    '근음과 5도': [beats, [0, pickup, beats.at(-1)!], [...anchors, tail]],
    옥타브: [
      [0, off[0], beats[middle], off[middle]],
      [0, pickup, beats[middle], tail],
      alternating,
    ],
    코드톤: [[...anchors, tail], alternating, [0, ...off]],
    워킹: [beats, [...beats, tail], walking],
    '페달 포인트': [[0], anchors, [0, tail]],
    반진행: [alternating, walking, beats],
  };
  return { base: patterns[style][phase], extras: [...beats, ...off, ...late, ...early] };
}

function syncopation({ beats, off, early, late }: Pulses, style: Settings['style'], phase: number) {
  // A one-cell beat cannot be split. Fall back to weak beats only.
  if (beats[0] === off[0]) {
    const weak = beats.filter((_, i) => i % 2);
    return { base: weak, extras: [] };
  }
  const weak = off.map((step, i) =>
    phase === 1 && i % 2 ? late[i] : phase === 2 && !(i % 2) ? early[i] : step,
  );
  const base =
    style === '페달 포인트'
      ? [weak.at(-1)!]
      : style === '근음' || style === '근음과 5도'
        ? [weak[Math.ceil(beats.length / 2) - 1], weak.at(-1)!]
        : weak;
  return { base, extras: [...off, ...late, ...early] };
}

function spread(row: number[], count: number) {
  return Array.from({ length: count }, (_, i) => row[Math.floor((i * row.length) / count)]);
}

function pattern(grid: Pulses, s: Settings, variant: number, bar: number, bars: number) {
  const answer = s.development === '질문과 응답' && bar % 2 === 1;
  const phase = (variant + Number(answer)) % 3;
  const { base, extras } =
    s.rhythm === '엇박' ? syncopation(grid, s.style, phase) : groove(grid, s.style, phase);
  const main = sorted(base);
  let amount = s.density;
  if (s.development === '끝맺기') {
    if (bar === bars - 1) return main.slice(0, 1);
    if (bar === bars - 2) amount += 25;
  }
  if (s.development === '점진적 고조' && bars > 1) amount += 60 * (bar / (bars - 1) - 0.5);
  if (amount <= 50) return spread(main, Math.max(1, Math.round((main.length * amount) / 50)));
  const options = unique(extras).filter((n) => !main.includes(n));
  const limit = Math.min(options.length, grid.beats.length);
  return sorted([
    ...main,
    ...spread(options.slice(0, limit), Math.round(limit * Math.min(1, (amount - 50) / 50))),
  ]);
}

function gaps(part: Part, bar: number, grid: Grid, { beats }: Pulses) {
  const unit = grid.steps / grid.numerator;
  const notes = barNotes(part, bar);
  const row: number[] = [];
  // Include a release between beats. Reserve enough room for the whole
  // written bass note, including the shorter duration at the bar boundary.
  const candidates = sorted([...beats, ...notes.map((n) => n.to)]);
  for (const step of candidates) {
    if (step >= grid.steps || step < (row.at(-1) ?? -unit) + unit) continue;
    if (!notes.some((n) => n.from < step + unit && step < n.to)) row.push(step);
  }
  return row;
}

export function timing({ song, idx, original, settings: s, variant }: Context): number[][] {
  const part = song.parts[idx];
  const bars = partBars(part);
  const grid = barGrid(song.meter);
  const pulse = pulses(grid);
  const locked = new Set(s.locked);
  const hits = (row: (number | null | boolean)[], bar: number) =>
    row.slice(bar * grid.steps, (bar + 1) * grid.steps).flatMap((on, i) => (on ? [i] : []));
  return Array.from({ length: bars }, (_, bar) => {
    if (locked.has(bar) || s.rhythm === '기존 베이스') return hits(original, bar);
    switch (s.rhythm) {
      case '내 마디':
        return hits(original, s.source);
      case '킥과 함께':
        return hits(part.drums.kick, bar);
      case '멜로디와 함께':
        return hits(part.melody, bar);
      case '멜로디 빈틈':
        return gaps(part, bar, grid, pulse);
      default:
        return pattern(pulse, s, variant, bar, bars);
    }
  });
}
