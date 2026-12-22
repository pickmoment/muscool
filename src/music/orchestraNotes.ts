import type { Sound } from '../audio/score';
import { bassDuration, secondBackingStep } from './bassline';
import { CHORDS, type ChordId } from './chords';
import type { barGrid } from './meter';
import { enabled } from './orchestra';
import { inMajor, relativeMajor, type Key } from './pitches';
import { melodyDuration, type Part } from './song';
import { energyAt } from './texture';

type Grid = ReturnType<typeof barGrid>;
type Play = (midi: number, duration: number, gain: number) => void;

// Keep common tones stationary across chord changes. The string section opens
// up the close pad voicing by lifting its middle voice an extra octave.
function voicing(id: ChordId, floor: number) {
  return CHORDS[id].notes
    .map((n) => floor + (((n % 12) - (floor % 12) + 12) % 12))
    .sort((a, b) => a - b);
}

function beatOf(grid: Grid, tick: number) {
  return grid.starts.findIndex((start, i) => tick < start + grid.beats[i]);
}

function harmony(
  id: ChordId,
  style: 'pad' | 'strings' | 'strum' | 'arp',
  grid: Grid,
  tick: number,
  level: number,
  play: Play,
) {
  const { steps, starts, beats, denominator, numerator } = grid;
  if (style === 'pad' || style === 'strings') {
    if (tick) return;
    const strings = style === 'strings';
    const notes = voicing(id, strings ? 55 : 47);
    const gain = (strings ? 0.56 : 0.45) / Math.sqrt(notes.length);
    notes.forEach((n, i) => play(n + (strings && i % 2 ? 12 : 0), steps, gain));
    return;
  }

  // Anchor downstrokes to additive beat groups, and pick individual eighth
  // notes in compound meters. A coarse grid can still carry one attack per beat.
  const beat = beatOf(grid, tick);
  const width = beats[beat];
  const offset = tick - starts[beat];
  const unit = steps / numerator;
  if (style === 'arp') {
    const count = denominator === 8 ? width / unit : Math.min(2, width);
    const index = Math.floor((offset * count) / width);
    if (offset !== Math.round((index * width) / count)) return;
    const end = Math.round(((index + 1) * width) / count);
    const serial = denominator === 8 ? starts[beat] / unit + index : beat * count + index;
    const notes = voicing(id, 55);
    // A rising and falling figure with the root of the inversion at the top.
    const phase = serial % (2 * notes.length);
    const pitch =
      phase === notes.length ? notes[0] + 12 : notes[Math.min(phase, 2 * notes.length - phase)];
    play(pitch, end - offset, index === 0 ? 0.66 : 0.51);
    return;
  }
  const upbeat =
    width > 1 && (beat % 2 || level >= 80 || denominator === 8)
      ? denominator === 8
        ? width - unit
        : Math.round(width / 2)
      : width;
  const up = offset >= upbeat;
  const delay = offset - (up ? upbeat : 0);
  const span = up ? width - upbeat : upbeat;
  // Split the pick stroke into two groups only when the grid is fine enough.
  const spread = span >= 2 && unit >= 4;
  if (delay > (spread ? 1 : 0)) return;
  const notes = voicing(id, 52);
  const low = 40 + ((CHORDS[id].root - 40 + 12) % 12);
  const stack = up ? notes.slice(-3).reverse() : [low, ...notes];
  const gain = (up ? 0.42 : 0.66) / Math.sqrt(stack.length);
  stack.forEach((n, i) => {
    if (delay === (spread && i >= stack.length / 2 ? 1 : 0)) play(n, span - delay, gain);
  });
}

function octave(part: Part, attack: number, steps: number, midi: number) {
  // Turn a high phrase down together, rather than abruptly jumping two
  // octaves between neighbouring notes at the top of the playable range.
  if (midi >= 72) {
    const end = Math.min(part.melody.length, attack + steps);
    for (let i = Math.max(0, attack - steps + 1); i < end; i++)
      if ((part.melody[i] ?? 0) > 84) return midi - 12;
  }
  return midi + 12;
}

function third(midi: number, id: ChordId | null, key: Key) {
  // Prefer thirds present in the chord, above or below. On a passing tone,
  // avoid a semitone against the harmony where possible.
  const has = (n: number) => id && CHORDS[id].notes.some((t) => t % 12 === n % 12);
  const options = (midi > 77 ? [-3, -4, 3, 4] : [3, 4, -3, -4])
    .map((d) => midi + d)
    .filter((n) => n >= 36 && n <= 96);
  const scale = relativeMajor(key);
  const safe = (n: number) => !has(n - 1) && !has(n + 1);
  return (
    options.find(has) ??
    options.find((n) => inMajor(n, scale) && safe(n)) ??
    options.find(safe) ??
    options[0]
  );
}

function answer(part: Part, step: number, grid: Grid, id: ChordId | null, key: Key, play: Play) {
  const tick = step % grid.steps;
  const beat = beatOf(grid, tick);
  const width = grid.beats[beat];
  const offset = tick - grid.starts[beat];
  if (offset !== 0 && offset !== Math.ceil(width / 2)) return;
  // A written rest is a response opportunity only after a recent phrase.
  // Look behind the bar line so held melody notes never collide with replies.
  if (part.melody[step] !== null) return;
  let at = step - 1;
  const earliest = Math.max(0, step - grid.steps);
  while (at >= earliest && part.melody[at] === null) at--;
  if (at < earliest) return;
  const rest = step - at - melodyDuration(part, at);
  if (rest < 0 || rest >= 2 * width || (offset && rest > 0)) return;
  const span = width - offset;
  let length = 1;
  while (length < span && part.melody[step + length] === null) length++;
  const source = part.melody[at]!;
  const target = source + (source >= 65 ? -1 : 1) * (rest >= width ? 7 : 3);
  const note = id
    ? voicing(id, target - 5).reduce((a, b) =>
        Math.abs(a - target) <= Math.abs(b - target) ? a : b,
      )
    : rest >= width
      ? source
      : third(source, null, key);
  play(note, length, rest >= width ? 0.43 : 0.59);
}

function sub(part: Part, step: number, bar: number, grid: Grid, id: ChordId | null, play: Play) {
  const { steps, numerator } = grid;
  if (part.bassline) {
    const midi = part.bassline[step];
    if (midi !== null)
      play(midi - 12, bassDuration(part.bassline, step, steps, steps / numerator), 0.7);
    return;
  }
  if (!id) return;
  const tick = step % steps;
  const hits =
    part.harmony.patterns?.[bar]?.bass ?? (part.harmony.bass ? [0, secondBackingStep(grid)] : []);
  if (!hits.includes(tick)) return;
  const gap = (hits.find((n) => n > tick) ?? steps) - tick;
  play(CHORDS[id].root - 12, Math.max(1, Math.floor(gap * 0.72)), 0.7);
}

// Called after the base mixer. Read written material, never the original
// channel's mute or volume, so extra voices can carry the phrase on their own.
export function orchestraNotes(
  part: Part,
  step: number,
  grid: Grid,
  melodyAttack = step,
  key: Key = {},
): Sound[] {
  const events: Sound[] = [];
  const stop = part.melody.length - (part.dropout ? grid.beats.at(-1)! : 0);
  if (!part.orchestra?.length || step < 0 || step >= stop) return events;
  const bar = Math.floor(step / grid.steps);
  const boundary = (bar + 1) * grid.steps;
  const id = part.harmony.chords[bar];
  for (const [index, voice] of part.orchestra.entries()) {
    if (!enabled(part, voice, bar)) continue;
    const { style, instrument } = voice;
    const follows = style === 'octave' || style === 'third';
    const attackBar = follows ? Math.floor(melodyAttack / grid.steps) : bar;
    if (attackBar !== bar && !enabled(part, voice, attackBar)) continue;
    const level = energyAt(part, attackBar);
    const volume = (voice.volume / 100) * (0.76 + 0.0024 * level);
    const play: Play = (midi, duration, gain) => {
      if (step + duration > boundary && !enabled(part, voice, bar + 1)) duration = boundary - step;
      duration = Math.min(duration, stop - step);
      if (duration > 0)
        events.push({ channel: 3 + index, midi, duration, instrument, volume: volume * gain });
    };
    if (follows) {
      const midi = part.melody[melodyAttack];
      if (midi === null) continue;
      const pitch =
        style === 'octave'
          ? octave(part, melodyAttack, grid.steps, midi)
          : third(midi, part.harmony.chords[attackBar], key);
      play(
        pitch,
        melodyAttack + melodyDuration(part, melodyAttack) - step,
        (0.68 * part.strengths[melodyAttack]) / 100,
      );
    } else if (style === 'sub') sub(part, step, bar, grid, id, play);
    else if (style === 'answer') answer(part, step, grid, id, key, play);
    else if (id) harmony(id, style, grid, step % grid.steps, level, play);
  }
  return events;
}
