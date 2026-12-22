import { motifScale } from '../motif';
import { defaultMeter } from '../meter';
import {
  barNotes,
  lastNote,
  maxSongBars,
  melodyDuration,
  partBars,
  partBarSteps,
  resizePart,
  songBars,
  type Part,
  type Song,
} from '../song';
import { phrases } from './phrases';
import { shape } from './pitch';
import type { Settings, Bar, Note } from './types';

export type Options = Settings & { target: number; keepSource: boolean; protect: boolean };

export function sourceBars(part: Part) {
  return part.harmony.chords.flatMap((_, bar) => (lastNote(part, bar) >= 0 ? [bar] : []));
}

export function defaults(song: Song, idx: number): Options {
  const part = song.parts[idx];
  const filled = sourceBars(part);
  const start = filled[0] ?? 0;
  const target = partBars(part);
  const span = filled.length ? (filled[1] === start + 1 ? 2 : 1) : Math.min(2, target);
  const notes = part.melody.filter((n): n is number => n !== null).sort((a, b) => a - b);
  const center = notes[Math.floor(notes.length / 2)] ?? 65;
  const scale = motifScale(song);
  return {
    source: filled.length ? '내 마디' : '새 선율',
    start,
    span,
    target,
    motif: [scale[0], scale[2], scale[1], scale[4]],
    contour: '원형',
    technique: '자동',
    form: '반복과 변형',
    interval: '혼합형',
    rhythm: '소재 리듬',
    followChords: part.harmony.chords.some(Boolean),
    low: Math.max(36, Math.min(center - 10, notes[0] ?? 55)),
    center,
    high: Math.min(96, Math.max(center + 12, notes.at(-1) ?? 77)),
    peak: null,
    locked: [],
    keepSource: target > span,
    protect: false,
  };
}

export function maxTarget(song: Song, idx: number) {
  return maxSongBars - songBars(song) + partBars(song.parts[idx]);
}

export function extend(song: Song, idx: number, target: number) {
  const part = song.parts[idx];
  if (target === partBars(part)) return song;
  if (!Number.isInteger(target) || target < partBars(part) || target > maxTarget(song, idx))
    throw Error('구간 길이를 확인해 주세요.');
  const next = resizePart(part, target, (song.meter ?? defaultMeter).division);
  // Extending a short sketch must not lengthen its last sounding note.
  const last = lastNote(part);
  if (last >= 0) next.lengths[last] = Math.min(part.lengths[last], part.melody.length - last);
  const parts = [...song.parts];
  parts[idx] = next;
  return { ...song, parts };
}

export function protection(part: Part, options: Options) {
  const protectedBars = part.harmony.chords.flatMap((_, i) => {
    const inSource =
      options.source === '내 마디' &&
      options.keepSource &&
      i >= options.start &&
      i < options.start + options.span;
    return inSource || (options.protect && barNotes(part, i).length > 0) ? [i] : [];
  });
  const locked = [
    ...new Set([...protectedBars, ...options.locked.filter((i) => i >= 0 && i < options.target)]),
  ];
  return { protectedBars, locked };
}

function notesAt(part: Part, bar: number): Note[] {
  const start = partBarSteps(part) * bar;
  return barNotes(part, bar)
    .filter((n) => n.i >= start)
    .map((n) => ({
      step: n.i - start,
      midi: n.midi,
      length: melodyDuration(part, n.i),
      strength: part.strengths[n.i],
    }));
}

// A held note belongs to its attack, even when its tail is audible in a
// different bar. Reserve that attack and its existing span at either edge.
function guard(part: Part, bars: Bar[], locked: Set<number>, before: Note[][]) {
  const size = partBarSteps(part);
  return bars.map((bar, i) => {
    if (locked.has(i)) return { ...bar, notes: before[i] };
    const start = i * size;
    const prior = locked.has(i - 1) ? lastNote(part, i - 1) : -1;
    const left = prior === -1 ? 0 : Math.max(0, prior + melodyDuration(part, prior) - start);
    const tail = locked.has(i + 1) ? before[i].find((n) => n.step + n.length > size) : undefined;
    const right = tail?.step ?? size;
    const notes = bar.notes
      .filter((n) => n.step >= left && n.step < right)
      .map((n) => ({
        ...n,
        length: tail || locked.has(i + 1) ? Math.min(n.length, right - n.step) : n.length,
      }));
    // A stored duration may have been clipped by the original next attack.
    // Keep that boundary if a locked note would otherwise sound longer.
    if (
      prior >= 0 &&
      prior + part.lengths[prior] > start + left &&
      notes[0]?.step !== left &&
      before[i][0]?.step === left &&
      left < right
    ) {
      const first = before[i][0];
      notes.unshift({ ...first, length: Math.min(first.length, (notes[0]?.step ?? right) - left) });
    }
    return { ...bar, notes };
  });
}

function write(part: Part, bars: Bar[], locked: Set<number>, before: Note[][]) {
  const size = partBarSteps(part);
  const next = {
    ...part,
    melody: [...part.melody],
    lengths: [...part.lengths],
    strengths: [...part.strengths],
  };
  for (const [bar, { notes }] of bars.entries()) {
    if (locked.has(bar)) continue;
    const start = bar * size;
    const tail = locked.has(bar + 1)
      ? before[bar].find((n) => n.step + n.length > size)
      : undefined;
    const end = start + (tail?.step ?? size);
    next.melody.fill(null, start, end);
    for (const note of notes) {
      const i = start + note.step;
      next.melody[i] = note.midi;
      next.strengths[i] = note.strength;
      next.lengths[i] = Math.min(note.length, size, next.melody.length - i);
    }
  }
  return next;
}

export function design(song: Song, idx: number, options: Options) {
  const base = extend(song, idx, options.target);
  const part = base.parts[idx];
  const { protectedBars, locked } = protection(part, options);
  const locks = new Set(locked);
  const settings = {
    ...options,
    locked,
    peak: options.peak !== null && !locks.has(options.peak) ? options.peak : null,
  };
  const before = part.harmony.chords.map((_, bar) => notesAt(part, bar));
  const original = before.map((notes) => JSON.stringify(notes));
  const signatures = new Set<string>();
  const choices = [0, 1, 2].flatMap((variant) => {
    const planned = phrases(base, idx, settings, variant);
    const guarded = guard(part, planned, locks, before);
    const bars = shape(base, idx, settings, guarded, variant);
    const next = write(part, bars, locks, before);
    const after = bars.map((_, bar) => JSON.stringify(notesAt(next, bar)));
    const key = after.join('|');
    if (signatures.has(key)) return [];
    signatures.add(key);
    const changed = after.map((n, i) => n !== original[i]);
    const count = changed.filter(Boolean).length;
    const parts = [...base.parts];
    parts[idx] = next;
    return [{ bars, changed, count, draft: { ...base, parts }, variant }];
  });
  const different = choices.filter((c) => c.count > 0);
  return { part, protectedBars, locked, choices: different.length ? different : choices };
}
