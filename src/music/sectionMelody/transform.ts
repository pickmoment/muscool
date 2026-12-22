import { inMajor, shiftPitch } from '../pitches';
import type { Note, Technique } from './types';

// Move by scale degrees rather than a fixed number of semitones. A chromatic
// source note steps to the first scale tone in the requested direction.
export function sequence(midi: number, degrees: number, scale: number) {
  const direction = Math.sign(degrees);
  for (let i = 0; i < Math.abs(degrees); i++) {
    do {
      midi = shiftPitch(midi, direction);
    } while (!inMajor(midi, scale));
  }
  return midi;
}

// Steps here are relative to the entire phrase. Reversing or stretching a
// phrase a bar at a time would lose its pickups, internal rests and ties.
export function transform(
  notes: Note[],
  technique: Technique,
  duration: number,
  size: number,
  scale: number,
  degrees: number,
): Note[] {
  if (!notes.length) return [];
  switch (technique) {
    case '동형진행':
      return notes.map((n) => ({ ...n, midi: sequence(n.midi, degrees, scale) }));
    case '반전':
      return notes.map((n) => ({ ...n, midi: shiftPitch(n.midi, 2 * (notes[0].midi - n.midi)) }));
    case '역행':
      return notes.map((n) => ({ ...n, step: duration - n.step - n.length })).reverse();
    case '확대':
      return notes.flatMap((n) => {
        const step = n.step * 2;
        const length = n.length * 2;
        // Like develop('expand'), rearticulate after one bar, the score's limit.
        return length <= size
          ? [{ ...n, step, length }]
          : [
              { ...n, step, length: size },
              { ...n, step: step + size, length: length - size },
            ];
      });
    case '축소': {
      const result: Note[] = [];
      // Two half-time copies occupy one full phrase. Quantize their absolute
      // positions together so odd meters cannot overlap at the join.
      for (const offset of [0, duration]) {
        for (const n of notes) {
          const step = Math.floor((offset + n.step) / 2);
          const end = Math.floor((offset + n.step + n.length) / 2);
          if (result.at(-1)?.step !== step)
            result.push({ ...n, step, length: Math.max(1, end - step) });
        }
      }
      return result;
    }
    case '분할':
    case '장식':
      return notes.flatMap((n, i) => {
        if (n.length < 2) return [{ ...n }];
        const ornament = technique === '장식';
        const first = ornament
          ? n.length - Math.max(1, Math.floor(n.length / 4))
          : Math.floor(n.length / 2);
        const direction = Math.sign((notes[i + 1]?.midi ?? n.midi) - n.midi) || Math.sign(degrees);
        const midi = ornament ? sequence(n.midi, direction, scale) : n.midi;
        return [
          { ...n, length: first },
          {
            step: n.step + first,
            midi,
            length: n.length - first,
            strength: Math.max(1, Math.round(n.strength * 0.8)),
          },
        ];
      });
    default:
      return notes.map((n) => ({ ...n }));
  }
}
