import { autoBassline } from './bassline';
import { snapshotBar, type BarVersion } from './barVersions';
import { measureContents } from './measure';
import { barGrid, type Meter } from './meter';
import {
  drumOrder,
  lastNote,
  maxSongBars,
  melodyDuration,
  parseSong,
  songBars,
  type Part,
  type Song,
} from './song';

function insertBarEntry<T>(
  row: (T | null)[] | undefined,
  incoming: (T | null)[] | undefined,
  bars: number,
  at: number,
) {
  if (!row && !incoming) return undefined;
  const result = row ?? Array<T | null>(bars).fill(null);
  result.splice(at, 0, incoming?.[0] ?? null);
  return result;
}

export function insertBar(song: Song, idx: number, bar: number, measure: Part): Song | null {
  if (!Number.isInteger(idx) || idx < 0 || !Number.isInteger(bar) || bar < 0) return null;
  const section = song.parts[idx];
  const bars = section?.harmony?.chords?.length;
  if (!bars || bar >= bars || measure?.harmony?.chords?.length !== 1) return null;

  let target: Part;
  let incoming: Part;
  try {
    if (songBars(song) >= maxSongBars) return null;
    // The parser validates the tracks against the destination's meter grid.
    [target, incoming] = parseSong({ ...song, parts: [section, measure], themes: undefined }).parts;
  } catch {
    return null;
  }

  const grid = barGrid(song.meter);
  const at = bar + 1;
  const step = at * grid.steps;
  const blank = !Object.values(measureContents(incoming, 0)).some(Boolean);
  const useDestinationBass =
    incoming.harmony.bass === target.harmony.bass ||
    incoming.harmony.patterns?.[0] ||
    (!incoming.harmony.chords[0] && !incoming.harmony.secondChords?.[0]);
  if (target.bassline || incoming.bassline || !useDestinationBass) {
    target.bassline ??= autoBassline(target, grid);
    target.bassline.splice(step, 0, ...(incoming.bassline ?? autoBassline(incoming, grid)));
  }

  for (const field of ['melody', 'lengths', 'strengths'] as const) {
    target[field].splice(step, 0, ...incoming[field]);
  }
  if (target.hatRolls || incoming.hatRolls) {
    target.hatRolls ??= Array(bars * grid.steps).fill(1);
    target.hatRolls.splice(step, 0, ...(incoming.hatRolls ?? Array(grid.steps).fill(1)));
  }
  for (const id of drumOrder) target.drums[id].splice(step, 0, ...incoming.drums[id]);
  target.harmony.chords.splice(at, 0, incoming.harmony.chords[0]);
  const secondChords = insertBarEntry(
    target.harmony.secondChords,
    incoming.harmony.secondChords,
    bars,
    at,
  );
  if (secondChords) target.harmony.secondChords = secondChords;
  const patterns = insertBarEntry(target.harmony.patterns, incoming.harmony.patterns, bars, at);
  if (patterns) target.harmony.patterns = patterns;
  const texture = insertBarEntry(target.texture, incoming.texture, bars, at);
  if (texture) target.texture = texture;
  const dynamics = insertBarEntry(target.dynamics, incoming.dynamics, bars, at);
  if (dynamics) target.dynamics = dynamics;

  for (const [index, voice] of (target.orchestra ?? []).entries()) {
    const original = incoming.orchestra?.[index];
    const match = original?.style === voice.style && original.instrument === voice.instrument;
    const state = match ? original.bars[0] : blank ? false : null;
    voice.bars.splice(at, 0, state);
    if (voice.style !== 'answer') continue;
    let answers = match ? original.answers : undefined;
    // A blank bar should not generate a reply to the previous bar's melody.
    if (blank && state !== false && !answers?.[0]) answers = [[]];
    const next = insertBarEntry(voice.answers, answers, bars, at);
    if (next) voice.answers = next;
  }

  if (blank) {
    const previous = lastNote(target, bar);
    if (previous >= 0 && previous + melodyDuration(target, previous) > step) {
      target.lengths[previous] = step - previous;
    }
  }
  const next = structuredClone(song);
  next.parts[idx] = target;
  return next;
}

type VersionScope = 'theme' | 'song';
type Versions = Record<string, BarVersion[]>;

function shiftBarVersions(
  versions: Versions | undefined,
  scope: VersionScope,
  position: number,
  offset: 1 | -1,
): Versions {
  const copy = structuredClone(versions ?? {});
  if (!Number.isSafeInteger(position) || position < 0) return copy;
  const entries = Object.entries(copy).flatMap(([key, saved]) => {
    const match = /^(theme|song)-(0|[1-9]\d*)$/.exec(key);
    if (match?.[1] !== scope) return [[key, saved] as const];
    const bar = Number(match[2]);
    if (!Number.isSafeInteger(bar) || bar < position) return [[key, saved] as const];
    if (offset === -1 && bar === position) return [];
    return [[`${scope}-${bar + offset}`, saved] as const];
  });
  return Object.fromEntries(entries);
}

export function insertBarVersions(
  versions: Versions | undefined,
  scope: VersionScope,
  position: number,
  candidates: Part[],
  meter: Meter,
): Versions {
  const result = shiftBarVersions(versions, scope, position, 1);
  if (Number.isSafeInteger(position) && position >= 0 && candidates.length) {
    result[`${scope}-${position}`] = candidates.map((candidate, index) => ({
      number: index + 1,
      meter: { ...meter },
      measure: snapshotBar(candidate, 0, meter),
    }));
  }
  return result;
}

export function removeBarVersions(
  versions: Versions | undefined,
  scope: VersionScope,
  position: number,
): Versions {
  return shiftBarVersions(versions, scope, position, -1);
}
