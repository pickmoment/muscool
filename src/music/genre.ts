import { backingSteps, backingStyles, type BackingStyleId } from './backing';
import { setBackingPattern } from './chords';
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
    const home = preset.progression[bar % preset.progression.length];
    const notes = barNotes(part, bar);
    const chord = notes.length
      ? chordCandidates(notes, grid.starts, [home, ...preset.progression])[0].chord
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
