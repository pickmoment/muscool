import { barGrid } from '../meter';
import { motifRhythms } from '../motif';
import { shiftPitch } from '../pitches';
import { melodyDuration, partBars, type Part, type Song } from '../song';
import { relativeMajor } from '../tonality';
import { sequence, transform } from './transform';
import type { Bar, Note, Settings, Technique } from './types';

type Grid = ReturnType<typeof barGrid>;
const around = (midi: number, pitchClass: number) =>
  shiftPitch(midi, ((((pitchClass - midi) % 12) + 18) % 12) - 6);

function attacks(part: Part, bar: number, size: number): Note[] {
  const start = bar * size;
  return part.melody.slice(start, start + size).flatMap((midi, step) =>
    midi === null
      ? []
      : [
          {
            midi,
            step,
            length: melodyDuration(part, start + step),
            strength: part.strengths[start + step],
          },
        ],
  );
}

// Map the starter's four beats onto the actual meter groups. Reserve at
// least one cell per remaining note, even on a coarse triplet grid.
function motifSteps(grid: Grid, count: number, variant: number) {
  const rhythm = [motifRhythms.even, motifRhythms.dotted, motifRhythms.syncopated][variant];
  const starts = rhythm.starts[count - 3];
  let previous = -1;
  return starts.slice(0, grid.steps).map((step, i) => {
    const position = (step * grid.beats.length) / 16;
    const beat = Math.floor(position);
    const ideal = grid.starts[beat] + Math.round((position - beat) * grid.beats[beat]);
    previous = Math.max(
      previous + 1,
      Math.min(ideal, grid.steps - Math.min(count, grid.steps) + i),
    );
    return previous;
  });
}

function timed(pitches: number[], starts: number[], grid: Grid) {
  return starts.map((step, i) => ({
    step,
    midi: pitches[i],
    strength: step === 0 ? 96 : grid.starts.includes(step) ? 86 : 74,
    length: (starts[i + 1] ?? grid.steps) - step,
  }));
}

function seed(s: Settings, grid: Grid, variant: number, scale: number, tonic: number) {
  const shapes = [
    [0, 1, 2, 4],
    [2, 4, 3, 1, 0],
    [4, 2, 3, 1],
  ];
  const motif =
    s.source === '모티프'
      ? s.motif
      : shapes[variant].map((degree) => sequence(around(s.center, tonic), degree, scale));
  if (motif.length < 3 || motif.length > 5) return [];
  const starts = motifSteps(grid, motif.length, variant);
  return Array.from({ length: s.span }, (_, bar) => {
    const degrees = [0, 1, -1, 0][bar % 4];
    const pitches = starts.map((_, i) => {
      // A low-resolution meter can use the next bar for the remaining notes.
      const index = (bar * starts.length + i) % motif.length;
      return starts.length < motif.length ? motif[index] : sequence(motif[index], degrees, scale);
    });
    return timed(pitches, starts, grid).map((n) => ({ ...n, step: n.step + bar * grid.steps }));
  }).flat();
}

const development: Record<Settings['form'], Technique[][]> = {
  '반복과 변형': [
    ['동형진행', '반전', '장식'],
    ['장식', '역행', '동형진행'],
    ['분할', '축소', '반전'],
  ],
  '질문과 응답': [
    ['반전', '동형진행', '역행'],
    ['역행', '장식', '반전'],
    ['동형진행', '분할', '장식'],
  ],
  '전개와 종결': [
    ['동형진행', '분할', '장식'],
    ['분할', '반전', '동형진행'],
    ['장식', '축소', '역행'],
  ],
};

function phrasePlan(
  s: Settings,
  block: number,
  variant: number,
  ending: boolean,
  protect: boolean,
  full: boolean,
) {
  const order = Math.abs(block);
  const position = order % 4;
  const auto = s.technique === '자동';
  const technique: Technique = protect
    ? '반복'
    : !auto
      ? s.technique
      : order === 0 && !full
        ? '반복'
        : development[s.form][variant][(Math.max(1, order) - 1) % 3];
  let label = ['A', 'A′', 'B', 'A″'][position];
  if (s.form === '질문과 응답') label = order % 2 === 0 ? '질문' : '응답';
  if (s.form === '전개와 종결') label = ending ? '종결' : order === 0 ? 'A' : '전개';
  if (s.technique === '반복') label = 'A';
  return { technique, label };
}

// Refit a pitch line to an explicit timing pattern, retaining both ends
// when a denser melody has to fit fewer attacks.
function retime(notes: Note[], timing: Note[], fallback: Note[]) {
  const line = notes.length ? notes : fallback;
  if (!line.length) return [];
  return timing.map((n, i) => {
    const slot =
      timing.length >= line.length
        ? i % line.length
        : Math.round((i * (line.length - 1)) / Math.max(1, timing.length - 1));
    return { ...n, midi: line[slot].midi };
  });
}

function freshTiming(grid: Grid, variant: number, bar: number) {
  const starts = grid.starts.flatMap((start, i) => {
    const width = grid.beats[i];
    const split = width > 1 && ((i + bar + variant) % 2 === 0 || grid.starts.length === 1);
    if (!split) return [start];
    const fraction = [0.5, 2 / 3, 1 / 3][variant];
    return [start, start + Math.max(1, Math.min(width - 1, Math.round(fraction * width)))];
  });
  return timed(
    starts.map(() => 60),
    starts,
    grid,
  );
}

export function phrases(song: Song, idx: number, s: Settings, variant: number): Bar[] {
  if (!Number.isInteger(s.span) || s.span < 1) throw Error('소재 길이를 확인해 주세요.');
  const part = song.parts[idx];
  const total = partBars(part);
  const grid = barGrid(song.meter);
  const size = grid.steps;
  const duration = s.span * size;
  const own = s.source === '내 마디';
  const anchor = own ? s.start : 0;
  const scale = relativeMajor(song);
  const tonic = song.tonic ?? 0;
  const stored = Array.from({ length: total }, (_, i) => attacks(part, i, size));
  const material = own
    ? stored.slice(anchor, anchor + s.span).flatMap((row, i) =>
        row.map((n) => ({
          ...n,
          step: i * size + n.step,
          length: Math.min(n.length, duration - i * size - n.step),
        })),
      )
    : seed(s, grid, variant, scale, tonic);
  const bars: Bar[] = Array.from({ length: total }, () => ({
    label: 'A',
    technique: '반복',
    notes: [],
  }));
  const reserve =
    own && stored.slice(anchor, anchor + s.span).every((_, i) => s.locked.includes(anchor + i));
  // Augmentation consumes two source spans. An intact source at any
  // position divides the section into independent left and right phrases.
  const width = s.span * (s.technique === '확대' ? 2 : 1);
  function write(start: number, length: number, block: number, protect = false) {
    const end = Math.min(start + length, total);
    const { label, technique } = phrasePlan(
      s,
      block,
      variant,
      end === total,
      protect,
      own && total === s.span,
    );
    const order = Math.max(0, Math.abs(block) - (reserve || s.technique === '자동' ? 1 : 0));
    const degrees = (block < 0 ? -1 : 1) * [1, -1, 2][variant] * (1 + (order % 3));
    const phrase = transform(material, technique, duration, size, scale, degrees);
    for (let bar = Math.max(0, start); bar < end; bar++) {
      bars[bar] = { label, technique, notes: [] };
    }
    for (const n of phrase) {
      const bar = start + Math.floor(n.step / size);
      if (bar < 0 || bar >= end) continue;
      const step = n.step % size;
      bars[bar].notes.push({ ...n, step, length: Math.min(n.length, (end - bar) * size - step) });
    }
    for (let bar = Math.max(0, start); bar < end; bar++) {
      const row = bars[bar];
      if (s.rhythm === '기존 리듬' && stored[bar].length)
        row.notes = retime(row.notes, stored[bar], phrase);
      else if (s.rhythm === '새 리듬' && row.notes.length)
        row.notes = retime(row.notes, freshTiming(grid, variant, bar), phrase);
    }
    if (
      !protect &&
      s.technique === '자동' &&
      (label === '질문' || label === '응답' || label === '종결')
    ) {
      const last = bars
        .slice(Math.max(0, start), end)
        .flatMap((b) => b.notes)
        .at(-1);
      if (last) last.midi = around(last.midi, tonic + (label === '질문' ? 2 : 0));
    }
  }
  for (let block = -1; anchor + (block + 1) * width > 0; block--)
    write(anchor + block * width, width, block);
  if (reserve) write(anchor, s.span, 0, true);
  for (
    let start = anchor + (reserve ? s.span : 0), block = reserve ? 1 : 0;
    start < total;
    start += width, block++
  )
    write(start, width, block);
  for (const i of s.locked) if (bars[i]) bars[i].notes = stored[i];
  if (s.rhythm === '기존 리듬') {
    for (let i = 1; i < bars.length; i++) {
      const tail = bars[i - 1].notes.at(-1);
      if (!tail || tail.step + tail.length <= size) continue;
      // An apparently empty bar may begin with the preceding sustained note.
      // Avoid introducing an onset that would shorten the stored performance.
      if (stored[i - 1].length) {
        const left = tail.step + tail.length - size;
        bars[i].notes = bars[i].notes.filter((n) => n.step >= left);
      } else if (bars[i].notes.length) {
        tail.length = Math.min(tail.length, size - tail.step + bars[i].notes[0].step);
      }
    }
  }
  return bars;
}
