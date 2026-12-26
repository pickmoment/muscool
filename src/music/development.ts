import { shiftChord, type ChordId } from './chords';
import { shiftPitch } from './pitches';
import { shiftBass } from './bassline';
import { melodyDuration, partBars, resizePart, partBarSteps, type Part, type Song } from './song';

export const transformations = {
  split: '리듬 쪼개기',
  reverse: '역행',
  mirror: '전위',
  rise: '상행 동형진행',
  expand: '두 배 확대',
  space: '음 덜어내기',
  octave: '한 옥타브 위',
  minor: '단조로 변주',
} as const;
export type Transformation = keyof typeof transformations;

export function develop(part: Part, kind: Transformation, tonic = 0) {
  const p = kind === 'expand' ? expand(part) : structuredClone(part);
  const indices = part.melody.flatMap((n, i) => (n === null ? [] : [i]));
  const pivot = part.melody[indices[0]] ?? 60;
  const size = partBarSteps(p);
  if (kind === 'reverse') p.melody.fill(null);
  for (const [order, i] of indices.entries()) {
    const n = part.melody[i]!;
    if (kind === 'rise' || kind === 'expand') break;
    const duration = melodyDuration(part, i);
    switch (kind) {
      case 'split': {
        if (duration < 2) break;
        const half = Math.floor(duration / 2);
        p.melody[i + half] = n;
        p.lengths[i] = half;
        p.lengths[i + half] = duration - half;
        p.strengths[i + half] = Math.max(1, Math.round(part.strengths[i] * 0.82));
        break;
      }
      case 'reverse': {
        const target = p.melody.length - i - duration;
        p.melody[target] = n;
        p.strengths[target] = part.strengths[i];
        p.lengths[target] = duration;
        break;
      }
      case 'mirror':
        p.melody[i] = shiftPitch(n, 2 * (pivot - n));
        break;
      case 'octave':
        p.melody[i] = shiftPitch(n, 12);
        break;
      case 'space':
        if (order % 2 === 1 && order !== indices.length - 1) p.melody[i] = null;
        break;
      case 'minor':
        if ([4, 9, 11].includes((n - tonic) % 12)) p.melody[i] = shiftPitch(n, -1);
        break;
    }
  }
  if (kind === 'reverse') {
    p.harmony.chords.reverse();
    p.harmony.secondChords?.reverse();
    p.dynamics?.reverse();
    p.harmony.patterns?.reverse();
    p.texture?.reverse();
    for (const voice of p.orchestra ?? []) {
      voice.bars.reverse();
      voice.answers?.reverse();
    }
    // Keep the pulse within each backing bar aligned with its chord.
    if (part.bassline)
      p.bassline = part.bassline.map(
        (_, i, line) => line[line.length - (Math.floor(i / size) + 1) * size + (i % size)],
      );
  }
  if (kind === 'rise') {
    // With no melody, the bass and chord motifs may start in different bars.
    const first = Math.floor((indices[0] ?? 0) / size);
    const start = first * size;
    const bassStep = indices[0] ?? part.bassline?.findIndex((n) => n !== null) ?? -1;
    const bassStart = Math.floor(Math.max(0, bassStep) / size) * size;
    const chordBar = indices.length ? first : part.harmony.chords.findIndex(Boolean);
    p.melody.fill(null);
    for (let bar = 0; bar < partBars(p); bar++) {
      const delta = 2 * (1 + (bar % 4));
      const chord = part.harmony.chords[chordBar];
      p.harmony.chords[bar] = chord ? shiftChord(chord, delta) : null;
      const second = part.harmony.secondChords?.[chordBar];
      if (p.harmony.secondChords)
        p.harmony.secondChords[bar] = second ? shiftChord(second, delta) : null;
      for (let step = 0; step < size; step++) {
        const i = start + step,
          target = bar * size + step,
          n = part.melody[i];
        if (part.bassline && p.bassline) {
          const bass = part.bassline[bassStart + step];
          p.bassline[target] = bass === null ? null : shiftBass(bass, delta);
        }
        if (n === null) continue;
        p.melody[target] = shiftPitch(n, delta);
        p.lengths[target] = Math.min(size - step, melodyDuration(part, i));
        p.strengths[target] = part.strengths[i];
      }
    }
  }
  if (kind === 'minor') {
    p.harmony.chords = p.harmony.chords.map((c) => (c ? parallelChord(c, tonic, true) : null));
    if (p.harmony.secondChords)
      p.harmony.secondChords = p.harmony.secondChords.map((c) =>
        c ? parallelChord(c, tonic, true) : null,
      );
    if (p.bassline)
      p.bassline = p.bassline.map((n) =>
        n !== null && [4, 9, 11].includes((n - tonic) % 12) ? shiftBass(n, -1) : n,
      );
  }
  p.variations = [...(part.variations ?? []), transformations[kind]].slice(-24);
  return p;
}
// Stretch the melody while keeping the accompaniment pulse and doubling chord spans.
function expand(part: Part) {
  const size = partBarSteps(part);
  const p = resizePart(part, partBars(part) * 2, 1);
  p.melody.fill(null);
  part.melody.forEach((n, i) => {
    if (n === null) return;
    const length = melodyDuration(part, i) * 2;
    // The score limits a note to one bar. Rearticulate longer events.
    for (let j = 0; j < length; j += size) {
      p.melody[i * 2 + j] = n;
      p.lengths[i * 2 + j] = Math.min(size, length - j);
      p.strengths[i * 2 + j] = part.strengths[i];
    }
  });
  p.harmony.chords = part.harmony.chords.flatMap((c, i) => [
    c,
    part.harmony.secondChords?.[i] ?? c,
  ]);
  delete p.harmony.secondChords;
  if (part.dynamics) p.dynamics = part.dynamics.flatMap((d) => [d, d]);
  if (part.texture)
    p.texture = part.texture.flatMap((entry) => [structuredClone(entry), structuredClone(entry)]);
  if (part.orchestra)
    p.orchestra = part.orchestra.map((voice) => ({
      ...voice,
      bars: voice.bars.flatMap((state) => [state, state]),
      ...(voice.answers && {
        answers: voice.answers.flatMap((notes) => [structuredClone(notes), structuredClone(notes)]),
      }),
    }));
  if (part.bassline) p.bassline = part.bassline.flatMap((n) => [n, null]);
  if (part.harmony.patterns)
    p.harmony.patterns = part.harmony.patterns.flatMap((pattern) => [
      structuredClone(pattern),
      structuredClone(pattern),
    ]);
  for (const id of ['kick', 'hat', 'snare'] as const) {
    if (id === 'hat' && part.hatRolls)
      p.hatRolls = p.drums.hat.map(
        (_, i) => part.hatRolls![Math.floor(i / size / 2) * size + (i % size)],
      );
    p.drums[id] = p.drums[id].map(
      (_, i) => part.drums[id][Math.floor(i / size / 2) * size + (i % size)],
    );
  }
  return p;
}
function parallelChord(id: ChordId, tonic: number, minor: boolean) {
  const majorSet: ChordId[] = [
    'C',
    'Dm',
    'Em',
    'F',
    'G',
    'Am',
    'Bdim',
    'Cmaj7',
    'Am7',
    'Dm7',
    'G7',
  ];
  const minorSet: ChordId[] = [
    'Cm',
    'Ddim',
    'Eb',
    'Fm',
    'Gm',
    'Ab',
    'Bb',
    'Cm7',
    'Abmaj7',
    'Ddim',
    'G7',
  ];
  const i = (minor ? majorSet : minorSet).indexOf(shiftChord(id, -tonic));
  return i < 0 ? id : shiftChord((minor ? minorSet : majorSet)[i], tonic);
}
export function rekey(song: Song, tonic: number, minor: boolean): Song {
  const next = structuredClone(song);
  const old = song.tonic ?? 0;
  const delta = ((tonic - old + 18) % 12) - 6;
  const modeChange = !!song.minor !== minor;
  for (const p of [...next.parts, ...(next.themes ?? [])]) {
    const move = (n: number | null, shift: typeof shiftPitch) => {
      if (n === null) return null;
      const adjust =
        modeChange && (minor ? [4, 9, 11] : [3, 8, 10]).includes((n - old) % 12)
          ? minor
            ? -1
            : 1
          : 0;
      return shift(n, delta + adjust);
    };
    p.melody = p.melody.map((n) => move(n, shiftPitch));
    for (const voice of p.orchestra ?? []) {
      for (const notes of voice.answers ?? []) {
        for (const note of notes ?? []) note.midi = move(note.midi, shiftPitch)!;
      }
    }
    if (p.bassline) p.bassline = p.bassline.map((n) => move(n, shiftBass));
    const transpose = (c: ChordId | null) =>
      c ? shiftChord(modeChange ? parallelChord(c, old, minor) : c, delta) : null;
    p.harmony.chords = p.harmony.chords.map(transpose);
    if (p.harmony.secondChords) p.harmony.secondChords = p.harmony.secondChords.map(transpose);
  }
  return { ...next, tonic, minor };
}
