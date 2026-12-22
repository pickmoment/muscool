import { barGrid, defaultMeter, type Meter } from './meter';
import { NOTE_NAMES } from './model';
import { lastNote, partBars, resizePart, type Part } from './song';

export type HummedNote = { step: number; midi: number; length: number };
export type HummedTake = { bars: number; notes: HummedNote[] };
export const hummingCountInBeats = 3;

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

export function hummedBarNotes(take: HummedTake, size: number, bar: number) {
  const start = bar * size;
  const stop = start + size;
  return take.notes.flatMap((note) => {
    const from = Math.max(note.step, start);
    const to = Math.min(note.step + note.length, stop);
    return to > from ? [{ midi: note.midi, step: from - start, length: to - from }] : [];
  });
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
