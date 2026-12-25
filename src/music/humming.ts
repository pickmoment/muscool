import { barGrid, defaultMeter, type Meter } from './meter';
import { NOTE_NAMES } from './model';
import { isPitch } from './pitches';
import { lastNote, partBars, resizePart, type Part } from './song';

export type HummedNote = { step: number; midi: number; length: number };
export type HummedTake = { bars: number; notes: HummedNote[] };
/** Zero-based bar indices with an exclusive end. */
export type HummedRange = { from: number; to: number };
export type HummedEdit = 'up' | 'down' | 'merge' | 'split' | 'earlier' | 'later';
export const hummingCountInBeats = 3;

/** Place a free take's first note before the next downbeat without changing its rhythm. */
export function alignHummedTake(take: HummedTake, size: number, firstStep: number): HummedTake {
  const last = take.notes.at(-1);
  if (!last || firstStep < 0 || firstStep >= size || !Number.isInteger(firstStep)) return take;
  const shift = firstStep - take.notes[0].step;
  return {
    bars: Math.ceil((last.step + last.length + shift) / size),
    notes: take.notes.map((note) => ({ ...note, step: note.step + shift })),
  };
}

export function editHummedNote(
  take: HummedTake,
  index: number,
  edit: HummedEdit,
): HummedTake | null {
  const note = take.notes[index];
  if (!note) return null;
  const notes = take.notes.slice();
  const previous = notes[index - 1];
  const next = notes[index + 1];
  switch (edit) {
    case 'up':
    case 'down': {
      const midi = note.midi + (edit === 'up' ? 1 : -1);
      if (!isPitch(midi)) return null;
      notes[index] = { ...note, midi };
      break;
    }
    case 'merge':
      if (!next) return null;
      notes.splice(index, 2, { ...note, length: next.step + next.length - note.step });
      break;
    case 'split': {
      if (note.length < 2) return null;
      const length = Math.floor(note.length / 2);
      notes.splice(
        index,
        1,
        { ...note, length },
        { ...note, step: note.step + length, length: note.length - length },
      );
      break;
    }
    case 'earlier':
    case 'later': {
      const delta = edit === 'later' ? 1 : -1;
      if (note.length <= delta || note.step + delta < 0) return null;
      if (previous && previous.step + previous.length > note.step + delta) {
        if (previous.length === 1) return null;
        notes[index - 1] = { ...previous, length: previous.length - 1 };
      }
      notes[index] = { ...note, step: note.step + delta, length: note.length - delta };
    }
  }
  return { ...take, notes };
}

export function hummedPhrases(take: HummedTake, size: number): HummedRange[] {
  if (take.bars < 8) return [];
  // Prefer four-bar groups. A breath or a repeated opening figure can
  // move a boundary by a bar in either direction.
  const bars = Array.from({ length: take.bars }, () => [] as HummedNote[]);
  for (const note of take.notes) bars[Math.floor(note.step / size)].push(note);
  const phrases: HummedRange[] = [];
  let from = 0;
  while (take.bars - from > 5) {
    let best = -Infinity;
    let to = from + 4;
    for (let i = from + 3; i <= Math.min(from + 5, take.bars - 2); i++) {
      const before = bars[i - 1].at(-1);
      const after = bars[i][0];
      if (!after) continue;
      const rest = before ? Math.min(size, i * size - before.step - before.length) : size;
      const repeated =
        bars[from].length >= 2 &&
        bars[from]
          .slice(0, 2)
          .every(
            (note, j) =>
              note.midi === bars[i][j]?.midi && note.step % size === bars[i][j].step % size,
          );
      const score = rest / size + (repeated ? 0.5 : 0) - Math.abs(i - from - 4) * 0.2;
      if (score > best) {
        best = score;
        to = i;
      }
    }
    phrases.push({ from, to });
    from = to;
  }
  return [...phrases, { from, to: take.bars }];
}

export function hummingCountIn(elapsedMs: number, beatMs: number) {
  return Math.max(0, Math.min(hummingCountInBeats, Math.ceil(-elapsedMs / beatMs)));
}

export function hummingBeat(grid: ReturnType<typeof barGrid>, step: number, bars: number) {
  const bar = Math.floor(step / grid.steps);
  if (bar < 0 || bar >= bars) return null;
  const withinBar = step - bar * grid.steps;
  const nextBeat = grid.starts.findIndex((start) => start > withinBar);
  const beat = nextBeat < 0 ? grid.beats.length - 1 : nextBeat - 1;
  return { bar, beat, index: bar * grid.beats.length + beat };
}

export function insertHummedBars(
  part: Part,
  meter: Meter | undefined,
  startBar: number,
  take: HummedTake,
  selected: readonly number[],
) {
  const grid = barGrid(meter);
  const indexes = [...new Set(selected)]
    .filter((i) => Number.isInteger(i) && i >= 0 && i < take.bars)
    .sort((a, b) => a - b);
  const last = Math.max(-1, ...indexes);
  const bars = Math.max(partBars(part), startBar + last + 1);
  const next = resizePart(part, bars, (meter ?? defaultMeter).division);
  const groups: { from: number; to: number }[] = [];
  for (const i of indexes) {
    const group = groups.at(-1);
    if (group?.to === i) group.to++;
    else groups.push({ from: i, to: i + 1 });
  }
  const base = startBar * grid.steps;
  for (const group of groups) {
    const from = group.from * grid.steps;
    const to = group.to * grid.steps;
    // End a note carried in from an unselected bar at the replacement boundary.
    const firstBar = startBar + group.from;
    const carry = lastNote(next, firstBar - 1);
    if (carry >= 0) next.lengths[carry] = Math.min(next.lengths[carry], base + from - carry);
    next.melody.fill(null, base + from, base + to);
    for (const note of take.notes) {
      const end = Math.min(to, note.step + note.length);
      for (let step = Math.max(from, note.step); step < end; step += grid.steps) {
        const cell = base + step;
        next.melody[cell] = note.midi;
        next.lengths[cell] = Math.min(end - step, grid.steps);
        next.strengths[cell] = 80;
      }
    }
  }
  return next;
}

export function sliceHummedTake(take: HummedTake, size: number, range: HummedRange): HummedTake {
  const start = range.from * size;
  const stop = range.to * size;
  const notes = take.notes.flatMap((note) => {
    const from = Math.max(note.step, start);
    const to = Math.min(note.step + note.length, stop);
    return to > from ? [{ midi: note.midi, step: from - start, length: to - from }] : [];
  });
  return { bars: range.to - range.from, notes };
}

export function hummedBarNotes(take: HummedTake, size: number, bar: number) {
  return sliceHummedTake(take, size, { from: bar, to: bar + 1 }).notes;
}

export function describeHummedBar(notes: readonly HummedNote[], grid: ReturnType<typeof barGrid>) {
  const duration = (from: number, to: number) => {
    const beats = grid.beats.reduce((sum, size, i) => {
      const start = grid.starts[i];
      const overlap = Math.max(0, Math.min(to, start + size) - Math.max(from, start));
      return sum + overlap / size;
    }, 0);
    return Number(beats.toFixed(2)) + '박';
  };
  const segments = [];
  let previous = 0;
  for (const note of notes) {
    if (note.step > previous) segments.push('쉼 ' + duration(previous, note.step));
    const label = note.midi === 72 ? '높은 도' : NOTE_NAMES[note.midi];
    previous = note.step + note.length;
    segments.push(label + ' ' + duration(note.step, previous));
  }
  if (previous < grid.steps) segments.push('쉼 ' + duration(previous, grid.steps));
  return segments.join(' · ');
}
