import { autoBassline } from '../bassline';
import { CHORDS, type ChordId } from '../chords';
import { inMajor } from '../pitches';
import { barNotes, lastNote, melodyDuration, type Part } from '../song';
import { relativeMajor, triads, type Key } from '../tonality';
import type { BassMode, Grid } from './types';

function onsets(hits: number[], start: number, end: number) {
  return [...new Set(hits.filter((t) => Number.isInteger(t) && t >= start && t < end))].sort(
    (a, b) => a - b,
  );
}

// Keep every note, in order. When counts differ, use as many pattern hits as
// possible, then minimize total displacement. Spare notes can stay on old slots.
function align(source: number[], hits: number[], size: number) {
  if (!source.length || !hits.length) return source;
  if (source.length === hits.length) return hits;
  const target = new Set(hits);
  const slots = [...new Set([...source, ...hits])].sort((a, b) => a - b);
  if (slots.length === source.length) return source;
  const penalty = size * source.length;
  const costs = [Array<number>(slots.length + 1).fill(0)];
  for (const note of source) {
    const previous = costs[costs.length - 1];
    const row = [Infinity];
    slots.forEach((step, j) => {
      const cost = Math.abs(note - step) + (target.has(step) ? 0 : penalty);
      row.push(Math.min(row[j], previous[j] + cost));
    });
    costs.push(row);
  }
  let remaining = source.length;
  const placed: number[] = [];
  for (let j = slots.length; remaining > 0; j--) {
    if (costs[remaining][j] < costs[remaining][j - 1]) {
      placed.push(slots[j - 1]);
      remaining--;
    }
  }
  return placed.reverse();
}

export function writeMelody(part: Part, bar: number, grid: Grid, hits: number[]): void {
  if (!hits.length) return;
  const start = bar * grid.steps;
  const notes = barNotes(part, bar).filter((n) => n.i >= start);
  if (!notes.length) return;

  // Never cut an incoming sustain. If the first attack already truncates it,
  // moving that attack later would also change the preceding note's duration.
  const previous = bar > 0 ? lastNote(part, bar - 1) : -1;
  let left = 0;
  if (previous >= 0) {
    left = Math.max(0, previous + melodyDuration(part, previous) - start);
    if (previous + part.lengths[previous] > notes[0].i) {
      left = notes.shift()!.from + 1;
    }
  }
  const last = notes.at(-1);
  if (!last) return;
  let right = grid.steps;
  if (last.from + melodyDuration(part, last.i) > grid.steps) {
    right = last.from;
    notes.pop();
  }
  const positions = align(
    notes.map((n) => n.from),
    onsets(hits, left, right),
    grid.steps,
  );
  if (notes.every((n, i) => n.from === positions[i])) return;
  const strengths = notes.map((n) => part.strengths[n.i]);
  for (const { i } of notes) {
    part.melody[i] = null;
    part.strengths[i] = 80;
    part.lengths[i] = grid.steps / grid.numerator;
  }
  notes.forEach(({ midi, from, to }, i) => {
    const step = positions[i];
    const next = positions[i + 1] ?? right;
    part.melody[start + step] = midi;
    part.strengths[start + step] = strengths[i];
    part.lengths[start + step] = Math.min(to - from, next - step);
  });
}

// Walk up and down to the chord's fifth. Keep its actual third and altered
// fifth, filling the spaces with passing tones from the song's key.
function walk(id: ChordId, key: Key) {
  const { root, notes } = CHORDS[id];
  const tones = notes.map((n) => (n - root + 12) % 12);
  const middle = [3, 4, 5, 2].find((n) => tones.includes(n)) ?? 4;
  const fifth = [7, 6, 8].find((n) => tones.includes(n)) ?? 7;
  const scale = relativeMajor(key);
  const second = [2, 1].find((n) => n < middle && inMajor(root + n, scale));
  const fourth = [5, 6].find((n) => n > middle && n < fifth && inMajor(root + n, scale));
  const up = [second, middle, fourth].flatMap((n) => (n === undefined ? [] : [root + n]));
  return [root, ...up, root + fifth, ...up.reverse()];
}

export function writeBass(
  part: Part,
  bar: number,
  grid: Grid,
  hits: number[],
  mode: BassMode,
  key: Key,
): void {
  const start = bar * grid.steps;
  const end = start + grid.steps;
  const targets = onsets(hits, 0, grid.steps);
  if (mode === 'keep' && !targets.length) return;
  const line = part.bassline ?? autoBassline(part, grid);
  let positions = targets;
  let pitches: number[];
  if (mode === 'keep') {
    const source = line.slice(start, end).flatMap((n, i) => (n === null ? [] : [i]));
    positions = align(source, targets, grid.steps);
    if (source.every((step, i) => step === positions[i])) return;
    pitches = source.map((step) => line[start + step]!);
  } else {
    const id = part.harmony.chords[bar] ?? triads(key)[0];
    const root = CHORDS[id].root;
    pitches = mode === 'walk' ? walk(id, key) : mode === 'octave' ? [root, root + 12] : [root];
  }
  part.bassline = line;
  line.fill(null, start, end);
  positions.forEach((step, i) => {
    line[start + step] = pitches[i % pitches.length];
  });
}
