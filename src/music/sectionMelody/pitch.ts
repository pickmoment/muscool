import { CHORDS } from '../chords';
import { barGrid } from '../meter';
import { inMajor } from '../pitches';
import type { Song } from '../song';
import { relativeMajor } from '../tonality';
import type { Bar, Note, Settings } from './types';

const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));
const pitches = (low: number, high: number) =>
  Array.from({ length: high - low + 1 }, (_, i) => low + i);

function contour(s: Settings, t: number, span: number, apex: number) {
  switch (s.contour) {
    case '상승형':
      return 2 * t - 1;
    case '하강형':
      return 1 - 2 * t;
    case '아치형':
      return 2 * Math.sin(Math.PI * t) - 1;
    case '파동형':
      return -Math.cos(2 * Math.PI * t * clamp(Math.round(span / 4), 1, 4));
    case '정점형':
      if (t === apex) return 1;
      return t < apex ? (2 * t) / apex - 1 : (2 * (1 - t)) / (1 - apex) - 1;
    case '원형':
      return 0;
  }
}

// Keep some of the original interval shape even while changing the register.
function movement(delta: number, intended: number, interval: Settings['interval']) {
  const size = Math.abs(delta);
  const mismatch = Math.abs(delta - intended);
  const jump = Math.max(0, size - 7);
  const cost = jump * jump * 0.5;
  if (interval === '순차진행')
    return cost + 0.1 * mismatch + (size === 0 ? 2 : 3 * Math.max(0, size - 2));
  if (interval === '도약진행') return cost + 0.22 * mismatch + 2 * Math.max(0, 3 - size);
  return cost + 0.42 * mismatch + Math.max(0, size - 4) * 0.3;
}

type Attack = { note: Note; bar: number; time: number; locked: boolean };

export function shape(song: Song, idx: number, s: Settings, bars: Bar[], variant: number): Bar[] {
  const result = bars.map((b) => ({ ...b, notes: b.notes.map((n) => ({ ...n })) }));
  const { steps, starts } = barGrid(song.meter);
  const locks = new Set(s.locked);
  const notes: Attack[] = result.flatMap(({ notes }, bar) =>
    notes.map((note) => ({ note, bar, time: bar * steps + note.step, locked: locks.has(bar) })),
  );
  const editable = notes.filter((a) => !a.locked);
  if (!editable.length) return result;
  const low = clamp(Math.round(s.low), 36, 96);
  const high = clamp(Math.round(s.high), low, 96);
  const center = clamp(s.center, low, high);
  const original = s.contour === '원형';
  if (
    original &&
    s.technique === '반복' &&
    s.interval === '혼합형' &&
    !s.followChords &&
    s.peak === null
  ) {
    for (const { note } of editable) {
      while (note.midi < low && note.midi + 12 <= high) note.midi += 12;
      while (note.midi > high && note.midi - 12 >= low) note.midi -= 12;
      note.midi = clamp(note.midi, low, high);
    }
    return result;
  }

  const first = editable[0].time;
  const duration = Math.max(1, editable.at(-1)!.time - first);
  const position = (a: Attack) => (a.time - first) / duration;
  const peakBar =
    s.peak ??
    (s.contour === '정점형'
      ? editable.reduce((a, b) =>
          Math.abs(position(b) - 0.72) < Math.abs(position(a) - 0.72) ? b : a,
        ).bar
      : null);
  const accent = ({ note }: Attack) =>
    note.strength + (starts.includes(note.step) ? 24 : 0) + note.length / steps;
  const peak = editable
    .filter((a) => a.bar === peakBar)
    .reduce<Attack | undefined>(
      (best, a) => (!best || accent(a) > accent(best) ? a : best),
      undefined,
    );
  const chords = song.parts[idx].harmony.chords;
  const key = relativeMajor(song);
  const tones = (bar: number) => {
    const id = s.followChords && chords[bar];
    return new Set(id ? CHORDS[id].notes.map((n) => n % 12) : []);
  };
  const range = pitches(low, high);
  let top = high;
  if (peak) {
    const chord = tones(peak.bar);
    top =
      range.filter((n) => chord.has(n % 12)).at(-1) ??
      range.filter((n) => inMajor(n, key)).at(-1) ??
      high;
    const loudest = editable.reduce((v, a) => Math.max(v, a.note.strength), 0);
    peak.note.strength = Math.min(127, Math.max(110, loudest + 6));
  }
  const available = peak ? pitches(low, Math.max(low, top - 1)) : range;
  const scale = available.filter((n) => inMajor(n, key));
  const byBar = result.map((_, bar) => {
    const chord = tones(bar);
    return available.filter((n) => chord.has(n % 12));
  });
  const mean = editable.reduce((sum, a) => sum + a.note.midi, 0) / editable.length;
  const shift = 12 * Math.round((center - mean) / 12);
  const radius = Math.min(9, (high - low) * 0.38);
  const variantBias = [0, 1.5, -1.5][variant] ?? 0;

  // Optimize a path rather than snapping notes independently. A held or locked
  // note constrains both its approach and departure. Limit branching to the
  // nearby pitches so dense 128-bar projects stay responsive.
  const path: { midi: number; cost: number; previous: number }[][] = [];
  let lastTarget = 0;
  for (const [i, a] of notes.entries()) {
    const { note, bar } = a;
    const forced = a.locked ? note.midi : a === peak ? top : null;
    const curve = contour(s, position(a), duration / steps, peak ? position(peak) : 0.72);
    const target =
      forced ??
      clamp(
        original
          ? note.midi + shift + 0.18 * (center - mean - shift)
          : center + radius * curve + 0.55 * (note.midi - mean),
        low,
        high,
      );
    // A quarter-note melody needs passing tones between chord tones to move
    // by step. Other styles can emphasize every metrical pulse.
    const beat = starts.indexOf(note.step);
    const strong =
      note === result[bar].notes[0] || (beat >= 0 && (s.interval !== '순차진행' || beat % 2 === 0));
    const palette = strong && byBar[bar].length ? byBar[bar] : scale.length ? scale : available;
    const mid = palette.findIndex((n) => n >= target);
    const start = clamp((mid < 0 ? palette.length : mid) - 3, 0, Math.max(0, palette.length - 7));
    const options = forced === null ? palette.slice(start, start + 7) : [forced];
    const prior = path[i - 1];
    // The overall curve can cancel a short descent or ascent. Keep the
    // motif's local movement audible without forcing repeated tones apart.
    const local = !original && notes[i - 1]?.bar === bar ? note.midi - notes[i - 1].note.midi : 0;
    const intended = local ? 0.65 * (target - lastTarget) + 0.35 * local : target - lastTarget;
    const gap = i && a.time - notes[i - 1].time - notes[i - 1].note.length;
    const weight = gap >= steps ? 0.2 : 1;
    path.push(
      options.map((midi) => {
        const bias = variantBias * (strong ? 0.2 : 0.7);
        const fit = Math.abs(midi - target - bias);
        if (!prior) return { midi, cost: fit, previous: -1 };
        let cost = Infinity;
        let previous = 0;
        for (let j = 0; j < prior.length; j++) {
          const p = prior[j];
          const flattening = local && midi === p.midi ? 1.2 : 0;
          const next =
            p.cost + weight * (movement(midi - p.midi, intended, s.interval) + flattening);
          if (next < cost) {
            cost = next;
            previous = j;
          }
        }
        return { midi, cost: cost + fit, previous };
      }),
    );
    lastTarget = target;
  }
  const end = path.at(-1)!;
  let choice = end.reduce((best, p, i) => (p.cost < end[best].cost ? i : best), 0);
  for (let i = notes.length - 1; i >= 0; i--) {
    const best = path[i][choice];
    notes[i].note.midi = best.midi;
    choice = best.previous;
  }
  return result;
}
