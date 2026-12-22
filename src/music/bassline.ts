import { CHORDS } from './chords';
import type { barGrid } from './meter';
import type { MusicSection } from './model';
export { pitchName as bassName } from './pitches';

export const isBassPitch = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 24 && value <= 60;

export function shiftBass(midi: number, semitones: number) {
  let pitch = midi + semitones;
  while (pitch < 24) pitch += 12;
  while (pitch > 60) pitch -= 12;
  return pitch;
}

export function secondBackingStep(grid: ReturnType<typeof barGrid>) {
  return grid.starts[Math.ceil(grid.starts.length / 2)] ?? grid.steps;
}

function bassHits({ harmony }: MusicSection, bar: number, second: number) {
  return harmony.patterns?.[bar]?.bass ?? (harmony.bass ? [0, second] : []);
}

// Materialize all automatic onsets before editing one step, preserving other bars.
export function autoBassline(section: MusicSection, grid?: ReturnType<typeof barGrid>) {
  const { harmony, melody } = section;
  const size = melody.length / harmony.chords.length;
  const second = grid ? secondBackingStep(grid) : Math.ceil(size / 2);
  const row = Array<number | null>(melody.length).fill(null);
  harmony.chords.forEach((chord, bar) => {
    if (!chord) return;
    for (const step of bassHits(section, bar, second)) {
      if (step < size) row[bar * size + step] = CHORDS[chord].root;
    }
  });
  return row;
}

// Only called on written onsets. Compare the whole bar, including rests, without
// rendering a temporary bassline for the entire section on every playback tick.
export function matchesAutoBassBar(
  section: MusicSection,
  bar: number,
  grid: ReturnType<typeof barGrid>,
) {
  const { bassline, harmony } = section;
  const id = harmony.chords[bar];
  if (!bassline || !id) return false;
  const root = CHORDS[id].root;
  const hits = bassHits(section, bar, secondBackingStep(grid));
  const start = bar * grid.steps;
  let hit = 0;
  for (let step = 0; step < grid.steps; step++) {
    const expected = hits[hit] === step ? root : null;
    if (bassline[start + step] !== expected) return false;
    if (expected !== null) hit++;
  }
  return true;
}

export function bassDuration(row: (number | null)[], step: number, size: number, division: number) {
  const end = Math.min(size - (step % size), division);
  let length = 1;
  while (length < end && row[step + length] === null) length++;
  return length;
}
