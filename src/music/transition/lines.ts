import { autoBassline } from '../bassline';
import { CHORDS, type ChordId } from '../chords';
import { inMajor, pitchRows } from '../pitches';
import { partBars } from '../song';
import { relativeMajor } from '../tonality';
import type { Context } from './types';

type MelodyStyle = 'passing' | 'pickup' | 'quote' | 'rise' | 'fall';
type BassStyle = 'step' | 'chromatic' | 'walk';

// Keep the original downbeat in an edit. A 3/8 bar is a single beat group,
// so use its three eighth-note pulses to leave room for an approach.
function windows({ grid, target, insert }: Context) {
  const { steps, starts } = grid;
  const heldBack = target.dropout && !insert ? grid.beats.at(-1)! : 0;
  const pulses = heldBack
    ? starts.slice(0, -1)
    : starts.length === 1
      ? [0, steps / 3, (2 * steps) / 3]
      : starts;
  const beats = insert ? pulses : pulses.slice(Math.max(1, pulses.length - 2));
  if (!beats.length) return [];
  const bars = partBars(target);
  return Array.from({ length: insert ? bars : 1 }, (_, i) => {
    const bar = insert ? i : bars - 1;
    return {
      chord: target.harmony.chords[bar],
      hits: beats.map((step) => bar * steps + step),
      end: (bar + 1) * steps - heldBack,
    };
  });
}

function nearest(notes: number[], goal: number) {
  return notes.reduce((a, b) => (Math.abs(a - goal) <= Math.abs(b - goal) ? a : b));
}

function scale(ctx: Context, low: number, high: number) {
  const key = relativeMajor(ctx.song);
  return Array.from({ length: high - low + 1 }, (_, i) => low + i).filter((n) => inMajor(n, key));
}

function root(chord: ChordId | null | undefined, fallback: number) {
  return chord ? CHORDS[chord].root : fallback;
}

function lastPitch(row: (number | null)[], end = row.length) {
  for (let i = end - 1; i >= 0; i--) if (row[i] !== null) return row[i];
}

function approach(notes: number[], from: number, to: number) {
  const direction = Math.sign(to - from) || 1;
  const close = notes.filter((n) => n !== to && Math.abs(n - to) <= 2);
  const moving = close.filter((n) => n !== from);
  return nearest(moving.length ? moving : close, to - direction);
}

// Work backwards from the actual arrival note. Move the whole run an octave
// near a register limit instead of wrapping a single note mid-phrase.
function run(notes: number[], to: number, count: number, up: boolean, from?: number) {
  const ordered = up ? notes : [...notes].reverse();
  let end = ordered.filter((n) => (up ? n < to : n > to)).length;
  while (end < count) end += 7;
  // When the departure and arrival run against the requested direction,
  // resolve from the other side instead of leaping an octave at the start.
  if (from !== undefined && Math.abs(ordered[end - count] - from) > 7) {
    const alternate = end + (ordered[end] === to ? 2 : 1);
    if (
      alternate <= ordered.length &&
      Math.abs(ordered[alternate - 1] - to) <= 2 &&
      Math.abs(ordered[alternate - count] - from) < Math.abs(ordered[end - count] - from)
    )
      end = alternate;
  }
  return ordered.slice(end - count, end);
}

function motif({ left, right }: Context) {
  const source = left.melody.some(Boolean) ? left : right;
  const notes = [];
  for (const [i, midi] of source.melody.entries()) {
    if (midi === null) continue;
    notes.push({ i, midi, strength: source.strengths[i] });
    if (notes.length === 4) break;
  }
  return notes;
}

// Preserve the attack rhythm relative to the available space without merging
// notes, even when the source is sparse or the destination grid coarse.
function quoteHits(quote: ReturnType<typeof motif>, from: number, end: number) {
  const notes = quote.slice(0, end - from);
  if (notes.length === 1) return [from];
  const span = notes.at(-1)!.i - notes[0].i;
  const duration = span + span / (notes.length - 1);
  let last = from - 1;
  return notes.map((note, i) => {
    const step = from + Math.round(((note.i - notes[0].i) * (end - from)) / duration);
    last = Math.max(last + 1, Math.min(end - notes.length + i, step));
    return last;
  });
}

function melodyHits(hits: number[], end: number, style: MelodyStyle, bars: number) {
  const last = hits.at(-1)!;
  if (style === 'pickup') {
    const width = end - last;
    return [...new Set([last + Math.floor(width / 2), last + Math.floor((width * 3) / 4)])];
  }
  if (bars >= 3) return [hits[0], hits[Math.ceil(hits.length / 2)]];
  if (hits.length > 2) return hits;
  return hits.flatMap((step, i) => {
    const half = Math.floor(((hits[i + 1] ?? end) - step) / 2);
    return half ? [step, step + half] : [step];
  });
}

export function writeMelody(ctx: Context, style: MelodyStyle): void {
  const { left, right, target, insert } = ctx;
  const bars = windows(ctx);
  if (!bars.length) return;
  const notes = scale(ctx, 36, 96);
  const quote = style === 'quote' ? motif(ctx) : [];
  const start = style === 'pickup' ? bars[0].hits.at(-1)! : bars[0].hits[0];
  const tonic = 60 + (ctx.song.tonic ?? 0);
  const previous =
    lastPitch(left.melody, insert ? undefined : start) ?? lastPitch(left.melody) ?? tonic;
  const destination = root(right.harmony.chords.find(Boolean), tonic);
  const to =
    right.melody.find(Boolean) ??
    nearest(
      pitchRows.filter((n) => n % 12 === destination % 12),
      previous,
    );
  let timing = bars.map(({ hits, end }) =>
    quote.length ? quoteHits(quote, hits[0], end) : melodyHits(hits, end, style, bars.length),
  );
  let contour = null;
  if (style === 'rise' || style === 'fall') {
    // Thin a long run when the two sections sit close in pitch.
    while (true) {
      const count = timing.flat().length;
      const thin = count > Math.max(2, bars.length);
      contour = run(notes, to, count, style === 'rise', thin ? undefined : previous);
      if (!thin || Math.abs(contour[0] - previous) <= 7) break;
      timing = timing.map((row) => row.filter((_, i) => i % 2 === 0));
    }
  }
  const count = timing.flat().length;

  target.melody.fill(null, start, bars.at(-1)!.end);
  let index = 0;
  let prior = previous;
  for (const [bar, { chord, end }] of bars.entries()) {
    const steps = timing[bar];
    for (const [i, step] of steps.entries()) {
      const goal = previous + ((to - previous) * (index + 1)) / (count + 1);
      const strong = i === 0 && chord && steps.length > 1;
      const palette = strong
        ? pitchRows.filter((n) => CHORDS[chord].notes.some((v) => n % 12 === v % 12))
        : notes;
      const choices = palette.filter((n) => n !== prior);
      const midi =
        quote[i]?.midi ??
        contour?.[index] ??
        (index === count - 1
          ? approach(notes, prior, to)
          : nearest(choices.length ? choices : notes, goal));
      target.melody[step] = midi;
      target.lengths[step] = (steps[i + 1] ?? end) - step;
      target.strengths[step] =
        quote[i]?.strength ?? (style === 'pickup' ? 72 + 10 * i : i === 0 ? 92 : 78);
      prior = midi;
      index++;
    }
  }
}

export function writeBass(ctx: Context, style: BassStyle): void {
  const { left, right, target, grid, insert } = ctx;
  const bars = windows(ctx);
  if (!bars.length) return;
  const notes = scale(ctx, 24, 60);
  const tonic = 36 + (ctx.song.tonic ?? 0);
  const original = left.bassline ?? autoBassline(left, grid);
  const opening =
    (right.bassline ?? autoBassline(right, grid)).find(Boolean) ??
    root(right.harmony.chords.find(Boolean), tonic);
  const start = bars[0].hits[0];
  const line = insert ? Array<number | null>(target.melody.length).fill(null) : [...original];
  let prior =
    lastPitch(original, insert ? undefined : start) ?? root(left.harmony.chords.at(-1), tonic);
  line.fill(null, start, bars.at(-1)!.end);
  for (const [bar, { hits, chord, end }] of bars.entries()) {
    const base = root(chord, prior);
    const to = root(bars[bar + 1]?.chord, opening);
    const last = hits.at(-1)!;
    // Reserve the last two notes for the approach. Rounding them independently
    // often flattens both to the same leading tone on a repeated chord.
    const from = insert ? base : prior;
    const fromAbove =
      to < 28 || (to <= 56 && (from > to || (from === to && style === 'chromatic')));
    const side = fromAbove ? 1 : -1;
    const neighbors = notes.filter((n) => (n - to) * side > 0);
    if (fromAbove) neighbors.reverse();
    if (style === 'walk' && !insert && end - last >= 2) hits.push(Math.floor((last + end) / 2));
    for (const [i, step] of hits.entries()) {
      const distance = hits.length - i;
      if (i === 0 && (insert || (style === 'walk' && distance > 1))) {
        prior = base;
      } else if (style === 'step' && distance <= 2) {
        prior = neighbors.at(-distance) ?? approach(notes, prior, to);
      } else if (style === 'chromatic' && distance <= 2) {
        prior = Math.min(60, Math.max(24, to + side * distance));
      } else if (distance === 1) {
        prior = to > prior || to === 60 ? to - 1 : to + 1;
      } else if (style === 'walk' && chord && i === 1) {
        const tones = CHORDS[chord].notes.map((n) => n - 12).filter((n) => n !== prior);
        prior = nearest(tones, (prior + to) / 2);
      } else {
        prior = nearest(
          notes.filter((n) => n !== prior),
          prior + (to - prior) / distance,
        );
      }
      line[step] = prior;
    }
  }
  target.bassline = line;
}
