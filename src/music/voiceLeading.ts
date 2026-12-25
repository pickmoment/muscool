import { CHORDS, chordAt, type ChordId } from './chords';
import type { Part } from './song';

type Voicing = readonly number[];
const silent: Voicing = [];

// Compare voices from low to high, without crossing. When a seventh or an
// extension enters or leaves, let a voice split or converge with its neighbour.
function movement(a: Voicing, b: Voicing) {
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  function cost(i: number, j: number): number {
    const distance = Math.abs(short[i] - long[j]);
    if (j === long.length - 1) return distance;
    const advance = i + 1 < short.length ? cost(i + 1, j + 1) : Infinity;
    const repeat = long.length - j > short.length - i ? cost(i, j + 1) : Infinity;
    return distance + Math.min(advance, repeat);
  }
  return cost(0, 0);
}

function nearest(previous: Voicing, id: ChordId): Voicing {
  const original = CHORDS[id].notes;
  if (!previous.length) return original;
  let best: Voicing = original;
  let distance = movement(previous, original);
  if (!distance) return original;
  let displacement = 0;
  const candidate: number[] = [];
  // All catalogue voicings fit between G#2 and E5, above the auto-bass.
  // Enumerate octave choices, retaining every chord tone exactly once.
  function visit(index: number) {
    if (index === original.length) {
      const sorted = candidate.slice().sort((a, b) => a - b);
      if (sorted.some((note, i) => i > 0 && note - sorted[i - 1] > 12)) return;
      const score = movement(previous, sorted);
      if (score > distance) return;
      const change = movement(original, sorted);
      if (score < distance || change < displacement) {
        best = sorted;
        distance = score;
        displacement = change;
      }
      return;
    }
    for (let midi = 44 + ((original[index] - 44) % 12); midi <= 76; midi += 12) {
      candidate[index] = midi;
      visit(index + 1);
    }
  }
  visit(0);
  return best;
}

// The scheduler asks for the same chord on successive ticks. Validate both
// dependencies at every half-bar so edits to an earlier chord invalidate its tail.
type Slot = { id: ChordId; previous: Voicing; notes: Voicing };
const cache = new WeakMap<Part, Slot[]>();

export function connectedVoicing(part: Part, bar: number, second: boolean): readonly number[] {
  const { chords, connected } = part.harmony;
  if (!Number.isInteger(bar) || bar < 0 || bar >= chords.length) return silent;
  const current = chordAt(part.harmony, bar, second);
  if (!current) return silent;
  if (!connected) return CHORDS[current].notes;
  const slots = cache.get(part) ?? [];
  cache.set(part, slots);
  let previous = silent;
  for (let i = 0; i <= 2 * bar + Number(second); i++) {
    const index = Math.floor(i / 2);
    const id = chordAt(part.harmony, index, i % 2 === 1);
    if (!id) {
      previous = silent;
      continue;
    }
    if (i % 2 && id === chords[index]) continue;
    const slot = slots[i];
    if (slot?.id !== id || slot.previous !== previous)
      slots[i] = { id, previous, notes: nearest(previous, id) };
    previous = slots[i].notes;
  }
  return previous;
}
