import { default808, drumTiming, type Kit } from '../music/hiphop';
import { defaultChords, defaultBass } from '../music/instruments';
import { texture } from '../music/texture';
import { orchestraNotes } from '../music/orchestraNotes';
import { bassDuration, matchesAutoBassBar, secondBackingStep } from '../music/bassline';
import { playbackFrame, playbackLength } from '../music/arrangement';
import { CHORDS, backingNotes, chordAt, type ChordId } from '../music/chords';
import { connectedVoicing } from '../music/voiceLeading';
import { backingStyles, type BackingPattern } from '../music/backing';
import type { DrumId, Project, Instrument, MusicSection } from '../music/model';
import { barPosition, lastNote, melodyDuration, melodySpace, songLength } from '../music/song';
import type { Part, Song } from '../music/song';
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
  /** Written attack strength, independent of faders and section volume. */
  velocity?: number;
  volume: number;
  duration: number;
  instrument: Instrument;
  drum?: DrumId;
  kit?: Kit;
  /** Fraction of a grid step after the written onset. */
  offset?: number;
  sub?: typeof default808 & { from?: number };
};
const drums = { kick: 36, snare: 38, hat: 42 };

function styledBacking(
  pattern: BackingPattern,
  id: ChordId,
  step: number,
  size: number,
  volumes: MusicSection['volumes'],
  autoBass: boolean,
  notes: readonly number[],
  split: number,
  part?: Part,
) {
  const style = backingStyles[pattern.style];
  const voicing = pattern.chordMode ?? style.voicing;
  const chordSustain = voicing === 'short' ? 0.25 : style.chordSustain;
  const bassSustain =
    pattern.bassStyle === 'plain'
      ? 5 / 8
      : backingStyles[pattern.bassStyle ?? pattern.style].bassSustain;
  const chord = CHORDS[id];
  const events: Sound[] = [];
  // A written change rearticulates sustained harmony without turning on a muted pattern.
  const nextChord = Math.min(
    pattern.chords.find((hit) => hit > step) ?? size,
    step < split ? split : size,
  );
  const chordStart = pattern.chords.reduce(
    (last, hit) => (hit <= step ? Math.max(last, hit) : last),
    step >= split && pattern.chords.length ? split : -1,
  );
  if (chordStart >= 0) {
    const pitches =
      voicing === 'power' ? [chord.root + 12, chord.root + 19, chord.root + 24] : notes;
    const chordSpan = nextChord - chordStart;
    // Use the actual grid for attacks so live, WAV and MIDI have the same timing.
    const order =
      voicing === 'alberti' ? [pitches[0], pitches[2], pitches[1], pitches[2]] : pitches;
    const count = voicing === 'alberti' ? Math.min(4, chordSpan) : order.length;
    for (let voice = 0; voice < count; voice++) {
      const spread =
        voicing === 'arpeggio' || voicing === 'alberti'
          ? Math.floor((voice * chordSpan) / count)
          : voicing === 'strum'
            ? Math.min(chordSpan - 1, voice)
            : 0;
      if (step === chordStart + spread) {
        const midi =
          voicing === 'alberti'
            ? order[(pattern.chords.filter((hit) => hit < chordStart).length * count + voice) % 4]
            : order[voice];
        events.push({
          channel: 1,
          midi,
          instrument: part?.chordInstrument ?? defaultChords,
          volume: volumes.chords * 0.45,
          duration:
            voicing === 'alberti'
              ? Math.floor(((voice + 1) * chordSpan) / count) - spread
              : Math.max(1, Math.floor((nextChord - step) * chordSustain)),
        });
      }
    }
  }
  if (autoBass && pattern.bass.includes(step)) {
    const nextBass = pattern.bass.find((hit) => hit > step) ?? size;
    events.push({
      channel: 2,
      midi: chord.root,
      instrument: part?.bassInstrument ?? defaultBass,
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
    if (!p.drums[drum][i]) continue;
    const count = drum === 'hat' ? (part?.hatRolls?.[i] ?? 1) : 1;
    const { offset, duration } = drumTiming(grid, withinBar, part?.swing ?? 0, count);
    const level = volumes.drums * (drum === 'hat' && !grid.starts.includes(withinBar) ? 0.72 : 1);
    for (let hit = 0; hit < count; hit++) {
      const delay = offset + duration * hit;
      events.push({
        channel: 9,
        midi: drums[drum],
        duration,
        ...(delay && { offset: delay }),
        ...(part?.drumKit && { kit: part.drumKit }),
        volume: level * (1 - hit * 0.12),
        drum,
        instrument: 'soft',
      });
    }
  }
  const second = secondBackingStep(grid);
  const bar = Math.floor(i / grid.steps);
  const later = withinBar >= second;
  const id = chordAt(p.harmony, bar, later);
  const split = p.harmony.secondChords?.[bar] ? second : grid.steps;
  const notes =
    part && id && p.harmony.connected
      ? connectedVoicing(part, bar, later)
      : id
        ? CHORDS[id].notes
        : [];
  const pattern = p.harmony.patterns?.[bar];
  const autoBass = !p.bassline || (p.bassline[i] != null && matchesAutoBassBar(p, bar, grid));
  if (pattern && id)
    events.push(
      ...styledBacking(pattern, id, withinBar, grid.steps, volumes, autoBass, notes, split, part),
    );
  const harmony = pattern
    ? null
    : part
      ? id && (withinBar === 0 || withinBar === second)
        ? { chord: notes, bass: p.harmony.bass ? CHORDS[id].root : null }
        : null
      : backingNotes(p.harmony, i);
  const span = withinBar === 0 ? second : grid.steps - second;
  if (harmony) {
    for (const midi of harmony.chord)
      events.push({
        channel: 1,
        midi,
        volume: volumes.chords * 0.45,
        instrument: part?.chordInstrument ?? defaultChords,
        duration: Math.max(1, span - 1),
      });
    if (autoBass && harmony.bass !== null)
      events.push({
        channel: 2,
        midi: harmony.bass,
        volume: volumes.bass * 0.7,
        instrument: part?.bassInstrument ?? defaultBass,
        duration: Math.max(1, Math.floor((span * 5) / 8)),
      });
  }
  if (!autoBass && p.bassline && p.bassline[i] != null) {
    events.push({
      channel: 2,
      midi: p.bassline[i],
      volume: volumes.bass * 0.7,
      instrument: part?.bassInstrument ?? defaultBass,
      duration: bassDuration(p.bassline, i, grid.steps, grid.steps / grid.numerator),
    });
  }
  if (part?.bassInstrument === 'bass808') {
    const bass = events.find((event) => event.channel === 2);
    if (bass) {
      const settings = part.bass808 ?? default808;
      const hits = pattern?.bass ?? (part.harmony.bass ? [0, second] : []);
      const pitchAt = (step: number) => {
        if (part.bassline) return part.bassline[i - withinBar + step];
        const chord = chordAt(part.harmony, bar, step >= second);
        return chord && hits.includes(step) ? CHORDS[chord].root : null;
      };
      // One 808 voice per bar. Stop at the next onset, even on a manual line.
      let next = withinBar + 1;
      while (next < grid.steps && pitchAt(next) === null) next++;
      // Shift both ends so short notes stay connected to the swung kick.
      const shift = (step: number) =>
        part.swing && step < grid.steps ? drumTiming(grid, step, part.swing, 1).offset : 0;
      const delay = shift(withinBar);
      if (delay) bass.offset = delay;
      bass.duration = next - withinBar + shift(next) - delay;
      let prev = withinBar - 1;
      while (prev >= 0 && pitchAt(prev) === null) prev--;
      const from = prev >= 0 ? pitchAt(prev) : null;
      bass.sub = from === null ? settings : { ...settings, from };
    }
  }
  const previous = carryMelody && part && withinBar === 0 && bar > 0 ? lastNote(part, bar - 1) : -1;
  const noteIndex =
    part && previous >= 0 && previous + melodyDuration(part, previous) > i ? previous : i;
  const midi = p.melody[noteIndex];
  if (midi !== null) {
    events.push({
      channel: 0,
      midi,
      velocity: part?.strengths[noteIndex],
      volume: volumes.melody * (part ? part.strengths[noteIndex] / 100 : 1),
      duration: part
        ? noteIndex + melodyDuration(part, noteIndex) - i
        : Math.min(3, melodySpace(p, i)),
      instrument: p.instrument,
    });
  }
  const base =
    part && (part.energy !== undefined || part.dropout || part.texture)
      ? texture(events, part, i, grid, noteIndex)
      : events;
  // The orchestration has its own bar gates and gain. Its channels must never
  // pass through the six base-layer gates, even when a source part is muted.
  if (part?.orchestra?.length && 'parts' in score)
    base.push(...orchestraNotes(part, i, grid, noteIndex, score));
  const dynamics = part?.dynamics?.[bar] ?? 100;
  if (dynamics !== 100) for (const event of base) event.volume *= dynamics / 100;
  return base.filter((e) => e.volume > 0);
}
