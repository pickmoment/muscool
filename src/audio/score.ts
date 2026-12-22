import { playbackFrame, playbackLength } from '../music/arrangement';
import { CHORDS, backingNotes, type ChordId } from '../music/chords';
import { backingStyles, type BackingPattern } from '../music/backing';
import type { DrumId, Project, Instrument, MusicSection } from '../music/model';
import { barPosition, lastNote, melodyDuration, melodySpace, songLength } from '../music/song';
import type { Song } from '../music/song';
import { barGrid, quartersPerStep } from '../music/meter';

export type Score = Project | Song;
export function stepSeconds(score: Score) {
  return (60 * quartersPerStep('parts' in score ? score.meter : undefined)) / score.bpm;
}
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

function styledBacking(
  pattern: BackingPattern,
  id: ChordId,
  step: number,
  size: number,
  volumes: MusicSection['volumes'],
) {
  const { voicing, chordSustain, bassSustain } = backingStyles[pattern.style];
  const chord = CHORDS[id];
  const events: Sound[] = [];
  const nextChord = pattern.chords.find((hit) => hit > step) ?? size;
  const chordStart = pattern.chords.reduce((last, hit) => (hit <= step ? hit : last), -1);
  if (chordStart >= 0) {
    const pitches =
      voicing === 'power' ? [chord.root + 12, chord.root + 19, chord.root + 24] : chord.notes;
    const chordSpan = nextChord - chordStart;
    for (const [voice, midi] of pitches.entries()) {
      const spread =
        voicing === 'arpeggio'
          ? Math.min(chordSpan - 1, Math.floor((voice * chordSpan) / pitches.length))
          : 0;
      if (step === chordStart + spread) {
        events.push({
          channel: 1,
          midi,
          instrument: 'soft',
          volume: volumes.chords * 0.45,
          duration: Math.max(1, Math.floor((nextChord - step) * chordSustain)),
        });
      }
    }
  }
  if (pattern.bass.includes(step)) {
    const nextBass = pattern.bass.find((hit) => hit > step) ?? size;
    events.push({
      channel: 2,
      midi: chord.root,
      instrument: 'pluck',
      volume: volumes.bass * 0.7,
      duration: Math.max(1, Math.floor((nextBass - step) * bassSustain)),
    });
  }
  return events;
}

export function sounds(
  score: Score,
  tick: number,
  arranged = false,
  volumeOverride?: MusicSection['volumes'],
  carryMelody = false,
): Sound[] {
  const grid = barGrid('parts' in score ? score.meter : undefined);
  const position = 'parts' in score ? barPosition(score, Math.floor(tick / grid.steps)) : null;
  const part = 'parts' in score && position ? score.parts[position.idx] : undefined;
  const frame = 'parts' in score ? undefined : playbackFrame(score, tick, arranged);
  const p = part ?? frame?.section;
  if (!p) return [];
  const volumes = volumeOverride ?? p.volumes;
  const i = position ? tick - position.start * grid.steps : frame!.step,
    events: Sound[] = [];
  const withinBar = i % grid.steps;
  for (const drum of Object.keys(drums) as DrumId[]) {
    if (p.drums[drum][i])
      events.push({
        channel: 9,
        midi: drums[drum],
        duration: 1,
        volume: volumes.drums * (drum === 'hat' && !grid.starts.includes(withinBar) ? 0.72 : 1),
        drum,
        instrument: 'soft',
      });
  }
  const second = grid.starts[Math.ceil(grid.starts.length / 2)] ?? grid.steps;
  const bar = Math.floor(i / grid.steps);
  const id = p.harmony.chords[bar];
  const pattern = p.harmony.patterns?.[bar];
  if (pattern && id) events.push(...styledBacking(pattern, id, withinBar, grid.steps, volumes));
  const harmony = pattern
    ? null
    : part
      ? id && (withinBar === 0 || withinBar === second)
        ? { chord: CHORDS[id].notes, bass: p.harmony.bass ? CHORDS[id].root : null }
        : null
      : backingNotes(p.harmony, i);
  const span = withinBar === 0 ? second : grid.steps - second;
  if (harmony) {
    for (const midi of harmony.chord)
      events.push({
        channel: 1,
        midi,
        volume: volumes.chords * 0.45,
        instrument: 'soft',
        duration: Math.max(1, span - 1),
      });
    if (harmony.bass !== null)
      events.push({
        channel: 2,
        midi: harmony.bass,
        volume: volumes.bass * 0.7,
        instrument: 'pluck',
        duration: Math.max(1, Math.floor((span * 5) / 8)),
      });
  }
  const previous = carryMelody && part && withinBar === 0 && bar > 0 ? lastNote(part, bar - 1) : -1;
  const noteIndex =
    part && previous >= 0 && previous + melodyDuration(part, previous) > i ? previous : i;
  const midi = p.melody[noteIndex];
  if (midi !== null) {
    events.push({
      channel: 0,
      midi,
      volume: volumes.melody * (part ? part.strengths[noteIndex] / 100 : 1),
      duration: part
        ? noteIndex + melodyDuration(part, noteIndex) - i
        : Math.min(3, melodySpace(p, i)),
      instrument: p.instrument,
    });
  }
  return events.filter((e) => e.volume > 0);
}
