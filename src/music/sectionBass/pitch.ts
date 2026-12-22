import { autoBassline, isBassPitch } from '../bassline';
import { CHORDS } from '../chords';
import { barGrid } from '../meter';
import { inMajor } from '../pitches';
import { barNotes, type Part } from '../song';
import { layerMode } from '../texture';
import { relativeMajor, triads } from '../tonality';
import type { Context, Row, Settings } from './types';

const range = Array.from({ length: 37 }, (_, i) => i + 24);

function closest(notes: number[], goal: number) {
  return notes.reduce((a, b) => (Math.abs(a - goal) <= Math.abs(b - goal) ? a : b));
}

function approach(
  target: number,
  previous: number,
  scale: number[],
  mode: Settings['approach'],
  variant: number,
) {
  if (mode === '도착음 미리 짚기') return target;
  const neighbors =
    mode === '반음'
      ? [target - 1, target + 1].filter(isBassPitch)
      : scale.filter((n) => n !== target && Math.abs(n - target) <= 2);
  const moving = neighbors.filter((n) => n !== previous);
  const side = variant === 0 ? Math.sign(previous - target) || -1 : variant === 1 ? 1 : -1;
  return closest(moving.length ? moving : neighbors, target + side);
}

function walk(
  scale: number[],
  tones: number[],
  prior: number,
  goal: number,
  direction: number,
  strong: boolean,
) {
  const nearby = scale.filter((n) => n !== prior && Math.abs(n - prior) <= 3);
  const harmonic = nearby.filter((n) => tones.includes(n));
  const palette = strong && harmonic.length ? harmonic : nearby;
  return closest(
    palette,
    prior + 1.7 * (Math.abs(goal - prior) >= 2 ? Math.sign(goal - prior) : direction),
  );
}

function contrary(
  tones: number[],
  prior: number,
  melody: number | undefined,
  earlier: number | undefined,
  direction: number,
  variant: number,
) {
  const move = melody !== undefined && earlier !== undefined ? earlier - melody : 0;
  const below = tones.filter((n) => melody === undefined || n < melody);
  const candidates = below.length ? below : tones;
  const sign = Math.sign(move) || direction;
  const desired = candidates.filter((n) => Math.sign(n - prior) === sign);
  // The source rhythm may be fixed. Distinguish a chordal answer from a
  // close scale step and a more expansive fifth even on identical onsets.
  const distance = [Math.min(5, Math.abs(move) || 3), 1, 7][variant];
  return closest(desired.length ? desired : candidates, prior + sign * distance);
}

export function pitches(
  { song, idx, settings: s, original, variant }: Context,
  hits: number[][],
): Row {
  const part = song.parts[idx];
  const grid = barGrid(song.meter);
  const size = grid.steps;
  const locks = new Set(s.locked);
  const row: Row = Array(original.length).fill(null);
  const scale = range.filter((n) => inMajor(n, relativeMajor(song)));
  const tonic = triads(song)[0];
  const left = s.connect ? song.parts[idx - 1] : undefined;
  const right = s.connect ? song.parts[idx + 1] : undefined;
  const audibleEnd = (p: Part) => p.melody.length - (p.dropout ? grid.beats.at(-1)! : 0);
  const bass = (p: Part) =>
    (p.bassline ?? autoBassline(p, grid))
      .slice(0, audibleEnd(p))
      .filter((_, i) => p.volumes.bass > 0 && layerMode(p, Math.floor(i / size), 'bass') !== 'off')
      .filter(isBassPitch);
  let prior = left ? bass(left).at(-1) : undefined;
  let harmony = left?.harmony.chords.filter((id) => id !== null).at(-1) ?? tonic;
  const stop = audibleEnd(part);

  // Establish the true arrival pitches first. A locked bar can begin after a
  // rest or use an inversion, independent of the chord displayed above it.
  const plans = part.harmony.chords.map((id, bar) => {
    const start = bar * size;
    const locked = locks.has(bar);
    if (id) harmony = id;
    const chord = CHORDS[id ?? (s.gap === '앞 화음 유지' ? harmony : tonic)];
    const end = Math.min(start + size, stop);
    const keep = locked ? start : end;
    for (let i = keep; i < start + size; i++) row[i] = original[i];
    const positions = locked
      ? original.slice(start, end).flatMap((midi, i) => (midi === null ? [] : [start + i]))
      : !id && s.gap === '쉼'
        ? []
        : (hits[bar] ?? []).map((t) => start + t).filter((t) => t < end);
    const lift = s.development === '점진적 고조' ? (5 * bar) / Math.max(1, hits.length - 1) : 0;
    const center = s.center + [0, -5, 5][variant] + lift;
    if (positions.length) {
      if (!locked) {
        const roots = range.filter((n) => n % 12 === chord.root % 12);
        // Keep the line in the requested register while avoiding sudden
        // octave shifts between two adjacent downbeats.
        const anchor = prior === undefined ? center : center * 0.63 + prior * 0.37;
        row[positions[0]] = s.style === '페달 포인트' ? s.pedal : closest(roots, anchor);
      }
      prior = row[locked ? positions.at(-1)! : positions[0]]!;
    }
    return { positions, locked, chord };
  });

  let next = right ? bass(right)[0] : undefined;
  for (let bar = plans.length - 1; bar >= 0; bar--) {
    const { positions, locked, chord } = plans[bar];
    if (!positions.length) continue;
    const root = row[positions[0]]!;
    const target = next;
    next = root;
    if (locked || positions.length < 2) continue;
    const tones = range.filter((n) => chord.notes.some((t) => t % 12 === n % 12));
    const fifth = [7, 6, 8].find((i) => tones.some((n) => n % 12 === (root + i) % 12)) ?? 7;
    const answer = s.development === '질문과 응답' && bar % 2 === 1;
    const sign = (variant === 2 ? -1 : 1) * (answer ? -1 : 1);
    const partner = (interval: number) => {
      const pitch = root + interval - (sign < 0 ? 12 : 0);
      return isBassPitch(pitch) ? pitch : pitch - 12 * sign;
    };
    const melody = s.style === '반진행' ? barNotes(part, bar).reverse() : [];
    const leadAt = (step: number) => melody.find((n) => n.from <= step - bar * size)?.midi;
    const start = tones.indexOf(root);
    const period = chord.notes.length;
    const arpeggio = tones[start + sign * period] === undefined ? -sign : sign;
    for (let i = 1; i < positions.length; i++) {
      const step = positions[i];
      const prior = row[positions[i - 1]]!;
      const final = i === positions.length - 1;
      if (final && target !== undefined && s.approach !== '없음') {
        row[step] = approach(target, prior, scale, s.approach, variant);
        continue;
      }
      let pitch = root;
      switch (s.style) {
        case '근음과 5도':
          if (i % 2) pitch = partner(fifth);
          break;
        case '옥타브':
          if (i % 2) pitch = isBassPitch(root + sign * 12) ? root + sign * 12 : root - sign * 12;
          break;
        case '코드톤': {
          const offset = period - Math.abs((i % (2 * period)) - period);
          pitch = tones[start + arpeggio * offset];
          break;
        }
        case '워킹': {
          const direction = sign * (i % 8 <= 4 && i % 8 !== 0 ? 1 : -1);
          const halfway = i <= positions.length / 2;
          // Repeated roots need an excursion before the return. The middle
          // variation starts on the other side of a nearby destination.
          const detour = variant === 1 ? -sign : direction;
          const goal =
            halfway && (variant !== 0 || target === undefined || Math.abs(target - root) <= 2)
              ? root + detour * 5
              : (target ?? (variant === 1 ? root : root + direction * 5));
          pitch = walk(scale, tones, prior, goal, direction, i % 2 === 0);
          break;
        }
        case '반진행':
          pitch = contrary(
            variant === 1 ? scale : tones,
            prior,
            leadAt(step),
            leadAt(positions[i - 1]),
            sign * (i % 2 ? 1 : -1),
            variant,
          );
          break;
      }
      row[step] = final && s.development === '끝맺기' && bar === plans.length - 1 ? root : pitch;
    }
  }
  return row;
}
