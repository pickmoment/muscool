import { backingSteps, backingStyles, type BackingStyleId } from './backing';
import { setBackingPattern, shiftChord } from './chords';
import { relativeMajor, type Key } from './tonality';
import { applyMeasureCandidate, chordCandidates } from './measure';
import type { barGrid } from './meter';
import { barNotes, type Part } from './song';

export type GenreLayers = 'rhythm' | 'harmony' | 'all';

export function applyGenre(
  part: Part,
  bar: number,
  grid: ReturnType<typeof barGrid>,
  style: BackingStyleId,
  layers: GenreLayers,
  key: Key = {},
) {
  const preset = backingStyles[style];
  if (layers !== 'harmony') {
    applyMeasureCandidate(part, bar, {
      element: '리듬',
      title: preset.name,
      reason: preset.description,
      hits: {
        kick: backingSteps(preset.drums.kick, grid),
        snare: backingSteps(preset.drums.snare, grid),
        hat: backingSteps(preset.drums.hat, grid),
      },
    });
  }
  if (layers !== 'rhythm') {
    const progression = preset.progression.map((id) => shiftChord(id, relativeMajor(key)));
    const home = progression[bar % progression.length];
    const notes = barNotes(part, bar);
    const chord = notes.length
      ? chordCandidates(notes, grid.starts, [home, ...progression], key)[0].chord
      : (part.harmony.chords[bar] ?? home);
    const start = bar * grid.steps;
    const kick = part.drums.kick
      .slice(start, start + grid.steps)
      .flatMap((hit, i) => (hit ? [i] : []));
    part.harmony.chords[bar] = chord;
    setBackingPattern(part.harmony, bar, {
      style,
      chords: backingSteps(preset.chords, grid),
      bass: preset.genre === '힙합' && kick.length ? kick : backingSteps(preset.bass, grid),
    });
  }
}
