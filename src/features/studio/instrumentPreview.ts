import { sounds } from '../../audio/score';
import type { PlaybackRange } from '../../audio/engine';
import type { Transport } from '../../audio/useTransport';
import type { Instrument } from '../../music/instruments';
import { barGrid } from '../../music/meter';
import { newSong, partBars, type Part, type Song } from '../../music/song';

export const instrumentFields = {
  melody: 'instrument',
  chords: 'chordInstrument',
  bass: 'bassInstrument',
} as const;
export type InstrumentLayer = keyof typeof instrumentFields;
export type Span = 1 | 2 | 4 | 'all';
export type Audition = {
  layer: InstrumentLayer;
  bars: Span;
  solo: boolean;
  voice: Instrument | undefined;
};

export function examplePhrase(part: Part, bpm = 108) {
  const song = newSong(-1, 1);
  const example = song.parts[0];
  example.instrument = part.instrument;
  example.chordInstrument = part.chordInstrument;
  example.bassInstrument = part.bassInstrument;
  song.bpm = bpm;
  [60, 64, 67, 72].forEach((midi, i) => {
    example.melody[i * 4] = midi;
    example.strengths[i * 4] = [95, 64, 82, 72][i];
  });
  example.harmony = { chords: ['C'], bass: true };
  return song;
}

export function instrumentPreview(song: Song, part: Part, bar: number, choice: Audition) {
  const { layer, bars, solo, voice } = choice;
  const size = barGrid(song.meter).steps;
  const totalBars = partBars(part);
  const first = bars === 'all' ? 0 : Math.max(0, Math.min(bar, totalBars - bars));
  const endBar = bars === 'all' ? totalBars : Math.min(first + bars, totalBars);
  const start = first * size;
  const end = endBar * size;
  const draft = { ...part, [instrumentFields[layer]]: voice };
  const section = { ...song, parts: [draft] };
  const channel = { melody: 0, chords: 1, bass: 2 }[layer];
  let example = true;
  // Check rendered events so silent texture gates, backing patterns and notes
  // held across a bar line agree with what the chosen instrument will play.
  for (let i = start; i < end; i++) {
    if (sounds(section, i, false, undefined, i === start).some((e) => e.channel === channel)) {
      example = false;
      break;
    }
  }
  const score = example ? examplePhrase(draft, song.bpm) : section;
  const range: PlaybackRange = {
    start: example ? 0 : start,
    end: example ? score.parts[0].melody.length : end,
    loop: true,
    audition: true,
    requireSamples: true,
    solo: solo ? layer : undefined,
  };
  return { score, range, example, startBar: first + 1, endBar, totalBars };
}

type Preview = ReturnType<typeof instrumentPreview>;
export const browserPlayback = 'instrument-browser';

// Publish score and solo together only after the new samples are ready.
export function previewSession(transport: Pick<Transport, 'start' | 'stop' | 'prepareAudition'>) {
  let generation = 0;
  let active: Preview | undefined;
  let running = false;
  function stop() {
    generation++;
    if (active) transport.stop();
    active = undefined;
    running = false;
  }
  async function play(next: Preview) {
    const ticket = ++generation;
    const current = () => active ?? next;
    if (!running) active = next;
    const ready = running
      ? await transport.prepareAudition(next.score, next.range)
      : await transport.start(
          () => current().score,
          {
            ...next.range,
            liveRange: () => current().range,
          },
          undefined,
          browserPlayback,
        );
    if (ticket !== generation) return;
    if (!ready) {
      stop();
      return false;
    }
    active = next;
    running = true;
    return true;
  }
  return { play, stop };
}
