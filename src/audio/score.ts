import { playbackFrame, playbackLength } from '../music/arrangement';
import { backingNotes } from '../music/chords';
import type { DrumId, Project, Instrument } from '../music/model';
import { songLength } from '../music/song';
import type { Song } from '../music/song';

export type Score = Project | Song;
export function scoreLength(score: Score, arranged = false) {
  return 'parts' in score ? songLength(score) : playbackLength(score, arranged);
}
export type Sound = {
  channel: number;
  midi: number;
  volume: number;
  duration: number;
  instrument: Instrument;
  drum?: DrumId;
};
const drums = { kick: 36, snare: 38, hat: 42 };
export function sounds(score: Score, tick: number, arranged = false): Sound[] {
  const part = 'parts' in score ? score.parts[Math.floor(tick / 64)] : undefined;
  const p = 'parts' in score ? part : playbackFrame(score, tick, arranged)?.section;
  if (!p) return [];
  const i = tick % 64,
    events: Sound[] = [];
  for (const drum of Object.keys(drums) as DrumId[]) {
    if (p.drums[drum][i])
      events.push({
        channel: 9,
        midi: drums[drum],
        duration: 1,
        volume: p.volumes.drums * (drum === 'hat' && i % 4 ? 0.72 : 1),
        drum,
        instrument: 'soft',
      });
  }
  const harmony = backingNotes(p.harmony, i);
  if (harmony) {
    for (const midi of harmony.chord)
      events.push({
        channel: 1,
        midi,
        volume: p.volumes.chords * 0.45,
        instrument: 'soft',
        duration: 7,
      });
    if (harmony.bass !== null)
      events.push({
        channel: 2,
        midi: harmony.bass,
        volume: p.volumes.bass * 0.7,
        instrument: 'pluck',
        duration: 5,
      });
  }
  const midi = p.melody[i];
  if (midi !== null) {
    let duration = part ? Math.min(part.lengths[i], 64 - i) : 3;
    for (let j = 1; j < duration; j++) if (p.melody[i + j] !== null) duration = j;
    events.push({
      channel: 0,
      midi,
      volume: p.volumes.melody * (part ? part.strengths[i] / 100 : 1),
      duration,
      instrument: p.instrument,
    });
  }
  return events.filter((e) => e.volume > 0);
}
