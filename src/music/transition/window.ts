import { sounds, type Sound } from '../../audio/score';
import { partBarSteps, partStartBar, type Song } from '../song';
import { energyAt } from '../texture';

export type Hit = Pick<Sound, 'channel' | 'midi' | 'duration' | 'volume'> & { step: number };
export type WindowBar = {
  absolute: number;
  chord: string | null;
  energy: number;
  hits: Hit[];
};

// Use the playback events so the diagram and duplicate detection both account
// for layer thresholds, muted instruments, held notes and the final break.
export function boundaryWindow(song: Song, before: number, inserted: boolean) {
  const size = partBarSteps(song.parts[before]);
  const startBar = partStartBar(song, before + 1) - 1;
  const after = before + (inserted ? 2 : 1);
  const endBar = partStartBar(song, after) + 1;
  const start = startBar * size;
  const end = endBar * size;
  const bars: WindowBar[] = [];
  for (let absolute = startBar; absolute < endBar; absolute++) {
    const isLast = absolute === endBar - 1;
    const idx = absolute === startBar ? before : isLast ? after : before + 1;
    const part = song.parts[idx];
    const bar = absolute - partStartBar(song, idx);
    const later = part.harmony.secondChords?.[bar];
    const chord = later
      ? (part.harmony.chords[bar] ?? '쉼') + ' → ' + later
      : part.harmony.chords[bar];
    const hits: Hit[] = [];
    for (let step = 0; step < size; step++) {
      const tick = absolute * size + step;
      for (const { channel, midi, duration, volume } of sounds(
        song,
        tick,
        false,
        undefined,
        tick === start,
      ))
        hits.push({ step, channel, midi, duration, volume });
    }
    bars.push({ absolute, chord, energy: energyAt(part, bar), hits });
  }
  return {
    bars,
    size,
    range: { start, end, audition: true },
    audible: bars.some((b) => b.hits.length > 0),
  };
}
export type BoundaryWindow = ReturnType<typeof boundaryWindow>;
