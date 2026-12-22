import { CHORDS, shiftChord, type ChordId } from '../chords';
import type { Key } from '../tonality';
import type { Color, Development, Pattern } from './types';

const root = (id: ChordId) => CHORDS[id].root % 12;
const dominant = (target: ChordId) => shiftChord('G7', root(target));

// Work relative to C. All substitutions, including chromatic ones, move with
// the song's tonic. Preserve explicit dominant and diminished qualities.
function voice(id: ChordId, color: Color): ChordId {
  const pitch = root(id);
  const shape = shiftChord(id, -pitch);
  const diminished = shape === 'Cdim' || shape === 'Cdim7' || shape === 'Cm7b5';
  const minor = shape.startsWith('Cm') && !shape.startsWith('Cmaj');
  if (color === '3화음') {
    const triad = diminished ? 'Cdim' : minor ? 'Cm' : shape === 'Caug' ? 'Caug' : 'C';
    return shiftChord(triad, pitch);
  }
  if (diminished) return shiftChord(shape === 'Cdim7' ? 'Cdim7' : 'Cm7b5', pitch);
  const isDominant =
    ['C7', 'C9', 'C11', 'C13'].includes(shape) ||
    (pitch === 7 && !['Cmaj7', 'Cmaj9'].includes(shape));
  if (color === '7화음') return shiftChord(minor ? 'Cm7' : isDominant ? 'C7' : 'Cmaj7', pitch);
  return shiftChord(minor ? 'Cm9' : isDominant ? 'C9' : 'Cmaj9', pitch);
}

// Change a lead-in in each four-bar phrase. Leave the first and last
// harmonies in place wherever there is room.
function reharmonize(line: ChordId[], minor: boolean, color: Color, fixed: Set<number>) {
  for (let start = 0; start < line.length; start += 4) {
    const end = Math.min(start + 4, line.length);
    if (end - start < 2) continue;
    let i = end - 2;
    while (i >= start && fixed.has(i)) i--;
    if (i < start) continue;
    const target = line[i + 1];
    const original = line[i];
    let choices: ChordId[];
    if (color === '차용화음') {
      // From the parallel major or minor, respectively.
      choices = minor ? ['F', 'Dm', 'Am', 'Em'] : ['Fm', 'Ab', 'Bb', 'Eb'];
      if (root(target) === 7) choices = minor ? ['Dm', 'F', 'Am', 'Em'] : ['Ab', 'Fm', 'Eb', 'Bb'];
    } else {
      // Substitute dominant a semitone above the destination, or the
      // secondary dominant if that tritone substitute is already present.
      choices = [shiftChord('C#7', root(target)), dominant(target)];
    }
    line[i] =
      choices.find((c) => c !== original && c !== line[i - 1] && c !== target) ??
      choices.find((c) => c !== original) ??
      original;
  }
}

function develop(line: ChordId[], minor: boolean, cycle: number, development: Development) {
  const n = line.length;
  const home = minor ? 'Cm' : 'C';
  const fixed = new Set<number>();
  function set(i: number, id: ChordId) {
    line[i] = id;
    fixed.add(i);
  }
  if (!n || development === '반복') return fixed;

  // Answer a phrase by changing the approach to its last chord. On longer
  // sections keep the initial subject recognizable and vary later cycles.
  if (development === '변형') {
    const first = n > cycle ? cycle : 0;
    for (let start = first; start < n; start += cycle) {
      const end = Math.min(start + cycle, n);
      const i = end - start > 2 ? end - 2 : end - 1;
      const next = line[i + 1] ?? line[0];
      const lead = dominant(next);
      const substitute = shiftChord('C#7', root(next));
      const choices =
        (start / cycle) % 3 === 2
          ? [substitute, lead, shiftChord('Dm7', root(next))]
          : [lead, shiftChord('Dm7', root(next)), substitute];
      set(i, choices.find((c) => root(c) !== root(line[i]) && c !== line[i - 1]) ?? line[i]);
    }
    return fixed;
  }

  if (development === '긴장 고조') {
    const chain: ChordId[] = ['E7', 'A7', 'D7', 'G7'];
    const count = Math.min(chain.length, Math.max(1, Math.floor(n / 2)));
    chain.slice(-count).forEach((id, i) => set(n - count + i, id));
  } else if (development === '해소') {
    // A plagal close avoids the emphatic leading tone of a V–I cadence.
    if (n >= 6) set(n - 3, 'F');
    if (n >= 2) set(n - 2, minor || n >= 6 ? 'Fm' : 'F');
    set(n - 1, home);
  } else if (development === '순환' && n > 1) {
    const first = line[0];
    fixed.add(0);
    if (n >= 5) set(n - 2, shiftChord('Dm7', root(first)));
    set(n - 1, dominant(first));
  } else if (development === '종지') {
    if (n >= 6) set(n - 3, minor ? 'Dm7b5' : 'Dm7');
    if (n >= 2) set(n - 2, 'G7');
    set(n - 1, home);
  }
  return fixed;
}

export function plan(
  pattern: Pattern,
  key: Key,
  bars: number,
  development: Development,
  color: Color,
): ChordId[] {
  const tonic = key.tonic ?? 0;
  const minor = !!key.minor;
  const source = pattern.chords.map((id) => shiftChord(id, -tonic));
  const line = Array.from({ length: bars }, (_, i) => source[i % source.length]);
  const fixed = develop(line, minor, source.length, development);
  if (color === '차용화음' || color === '대리화음') {
    // Transform a single loop, including two-bar vamps, before repeating it.
    if (development === '반복') {
      const loop = line.slice(0, source.length);
      reharmonize(loop, minor, color, fixed);
      return line.map((_, i) => shiftChord(loop[i % loop.length], tonic));
    }
    reharmonize(line, minor, color, fixed);
  }
  if (color === '3화음' || color === '7화음' || color === '텐션') {
    return line.map((id) => shiftChord(voice(id, color), tonic));
  }
  return line.map((id) => shiftChord(id, tonic));
}
