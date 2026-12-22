import { barNotes, drumOrder, partBarSteps, type Part } from '../music/song';
import { CHORDS } from '../music/chords';

// The two timelines use the same vertical scale across bars of a phrase.
export function previewRange(part: Part) {
  const melody = part.melody.filter((n) => n !== null);
  const bass = (part.bassline ?? []).filter((n) => n !== null);
  return {
    melody: [Math.min(60, ...melody), Math.max(72, ...melody)],
    bass: [Math.min(36, ...bass), Math.max(48, ...bass)],
  };
}

export function previewBar(part: Part, bar: number, range: ReturnType<typeof previewRange>) {
  const size = partBarSteps(part);
  const start = bar * size;
  const position = (n: number, [low, high]: number[]) => (n - low) / (high - low);
  const notes = barNotes(part, bar);
  if (notes.length)
    return notes.map(({ midi, from, to }) => ({ from, to, level: position(midi, range.melody) }));
  const bass = part.bassline
    ?.slice(start, start + size)
    .flatMap((n, from) =>
      n === null ? [] : [{ from, to: Math.min(size, from + 2), level: position(n, range.bass) }],
    );
  if (bass?.length) return bass;
  const chord = part.harmony.chords[bar];
  if (chord)
    return CHORDS[chord].notes.map((n) => ({
      from: 0,
      to: size,
      level: position(n, [
        Math.min(44, ...CHORDS[chord].notes),
        Math.max(66, ...CHORDS[chord].notes),
      ]),
    }));
  return drumOrder.flatMap((id, row) =>
    part.drums[id]
      .slice(start, start + size)
      .flatMap((hit, from) => (hit ? [{ from, to: from + 1, level: row / 2 }] : [])),
  );
}
