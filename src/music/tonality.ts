import { CHORDS, shiftChord, type ChordId } from './chords';
import { inMajor, roots, relativeMajor, type Key } from './pitches';

export { relativeMajor, type Key };

export function keyName({ tonic = 0, minor }: Key) {
  return roots[tonic] + (minor ? ' 단조' : ' 장조');
}

export function triads(key: Key) {
  const degrees: ChordId[] = key.minor
    ? ['Am', 'Bdim', 'C', 'Dm', 'Em', 'F', 'G']
    : ['C', 'Dm', 'Em', 'F', 'G', 'Am', 'Bdim'];
  return degrees.map((id) => shiftChord(id, relativeMajor(key)));
}

export function toneRole(midi: number, key: Key, chord: ChordId | null) {
  if (chord && CHORDS[chord].notes.some((n) => n % 12 === midi % 12)) return 'chord';
  return inMajor(midi, relativeMajor(key)) ? 'scale' : 'outside';
}

export function chordInKey(id: ChordId, key: Key) {
  return CHORDS[id].notes.every((n) => inMajor(n, relativeMajor(key)));
}

export function commonTriads(from: Key, to: Key) {
  const destination = triads(to);
  return triads(from).filter((id) => destination.includes(id));
}

// Prioritize stable harmony for ties, while letting the melody take precedence.
export function chordPalette(key: Key, sevenths = false) {
  const degrees = triads(key);
  const priority = key.minor ? [0, 5, 3, 6, 2, 4, 1] : [0, 5, 3, 4, 1, 2, 6];
  const palette = priority.map((i) => degrees[i]);
  if (sevenths) {
    const extensions: ChordId[] = key.minor
      ? ['Am7', 'Fmaj7', 'Dm7', 'G7', 'Cmaj7', 'Em7']
      : ['Cmaj7', 'Am7', 'Fmaj7', 'G7', 'Dm7', 'Em7'];
    palette.unshift(...extensions.map((id) => shiftChord(id, relativeMajor(key))));
  }
  return palette;
}

export function keyProgressions(key: Key) {
  const [one, two, three, four, five, six, seven] = triads(key);
  const dominant = shiftChord('G7', key.tonic ?? 0);
  const patterns = key.minor
    ? [
        [one, six, three, seven],
        [one, four, dominant, one],
        [one, seven, six, dominant],
        [six, seven, one, one],
      ]
    : [
        [one, six, four, one],
        [six, four, one, six],
        [one, four, five, one],
        [one, five, six, four],
        [two, dominant, one, one],
      ];
  const colors: ChordId[][] = key.minor
    ? [
        ['Dm7b5', 'G7', 'Cm7', 'Cm6'],
        ['Cm', 'Gm', 'Ab', 'Eb'],
        ['Cm9', 'Fm7', 'Bb7', 'Ebmaj7'],
        ['Cm', 'C7', 'Fm', 'G7'],
        ['Cmadd9', 'Abmaj7', 'Fm9', 'G7'],
        ['Cm7', 'F7', 'Cm7', 'F7'],
      ]
    : [
        ['Dm7', 'G7', 'Cmaj7', 'C6'],
        ['C', 'E7', 'Am', 'F'],
        ['C', 'F', 'Fm', 'C'],
        ['Cmaj7', 'A7', 'Dm7', 'G7'],
        ['Cadd9', 'G', 'Am7', 'Fmaj7'],
        ['C', 'D7', 'Gsus4', 'G7'],
      ];
  return [...patterns, ...colors.map((row) => row.map((c) => shiftChord(c, key.tonic ?? 0)))].map(
    (chords) => ({ name: chords.join(' – '), chords }),
  );
}

export function approachChord(destination: ChordId, key: Key) {
  const [one, , three, four, five, six, seven] = triads(key);
  const root = CHORDS[destination].root % 12;
  const on = (id: ChordId) => CHORDS[id].root % 12 === root;
  if (on(one)) return key.minor ? shiftChord('G7', key.tonic ?? 0) : five;
  if (on(four)) return one;
  if (on(five)) return four;
  if (!key.minor && on(six)) return five;
  if (key.minor && on(three)) return seven;
  return shiftChord('G7', root);
}
