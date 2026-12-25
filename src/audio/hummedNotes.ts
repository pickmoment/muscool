import type { HummedTake } from '../music/humming';
import type { HummingFrame } from './hummingAnalysis';
import { quantize, type PitchCorrection } from './pitch';

type Voice = { from: number; last: number; center: number; pitches: number[] };

export function detectHummedTake(
  frames: readonly HummingFrame[],
  millisecondsPerStep: number,
  stepsPerBar: number,
  bars?: number,
  simple = false,
  correction: PitchCorrection = 'preserve',
): HummedTake {
  const voices: Voice[] = [];
  const intervals = frames
    .slice(1)
    .map((frame, i) => frame.at - frames[i].at)
    .filter((ms) => ms > 0);
  const interval = intervals.length
    ? intervals.sort((a, b) => a - b)[Math.floor(intervals.length / 2)]
    : 28;
  const halfFrame = interval / 2;
  const restGap = Math.max(interval * 1.7, Math.min(90, millisecondsPerStep * 0.85));
  let current: Voice | undefined;

  for (const [index, frame] of frames.entries()) {
    const { at, midi } = frame;
    if (midi === null) continue;
    // Sub-semitone drift between frames must not hide a sustained half-step.
    if (current && at - current.last < restGap && Math.abs(midi - current.center) < 0.7) {
      current.last = at;
      current.center += (midi - current.center) * 0.15;
      current.pitches.push(midi);
    } else {
      const next = frames[index + 1];
      // Require a second stable frame before treating a pitch change as a new note.
      if (
        !next ||
        next.midi === null ||
        next.at - at > interval * 2 ||
        Math.abs(next.midi - midi) > 0.8 ||
        (current && at - current.last < restGap && Math.abs(next.midi - current.center) < 0.5)
      ) {
        continue;
      }
      current = { from: at, last: at, center: (midi + next.midi) / 2, pitches: [midi] };
      voices.push(current);
    }
  }

  const pitches = quantize(
    voices.map((voice) => voice.pitches),
    simple,
    correction,
  );
  const notes: HummedTake['notes'] = [];
  if (!pitches) return { bars: bars ?? 1, notes };
  // Free humming starts at the first usable note and determines its own length.
  const start =
    bars === undefined ? voices[pitches.findIndex((midi) => midi !== null)].from - halfFrame : 0;
  const totalSteps = bars === undefined ? Infinity : stepsPerBar * bars;
  // The simple editor exposes only four beat onsets in a default 4/4 bar.
  const stride = simple && stepsPerBar === 16 ? 4 : 1;
  for (const [i, voice] of voices.entries()) {
    const midi = pitches[i];
    if (midi === null) continue;
    const step = Math.max(
      0,
      Math.min(
        totalSteps - stride,
        Math.round((voice.from - halfFrame - start) / millisecondsPerStep / stride) * stride,
      ),
    );
    const stop = Math.min(
      totalSteps,
      Math.round((voice.last + halfFrame - start) / millisecondsPerStep),
    );
    const previous = notes.at(-1);
    if (previous?.step === step) {
      if (stop - step > previous.length) {
        previous.midi = midi;
        previous.length = stop - step;
      }
      continue;
    }
    if (previous) previous.length = Math.min(previous.length, step - previous.step);
    notes.push({ step, midi, length: Math.max(1, stop - step) });
  }
  const last = notes.at(-1);
  return { bars: bars ?? (last ? Math.ceil((last.step + last.length) / stepsPerBar) : 1), notes };
}
