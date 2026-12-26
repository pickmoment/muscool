import { catalog, defaultChords, defaultBass } from '../music/instruments';
import type { Song } from '../music/song';
import { partBars, songLength } from '../music/song';
import { sounds } from './score';
import { barGrid, quartersPerStep } from '../music/meter';

function variable(value: number) {
  const result = [value & 127];
  while ((value >>= 7)) result.unshift((value & 127) | 128);
  return result;
}

function timing(s: Song) {
  const tempo = Math.round(60000000 / s.bpm);
  const grid = barGrid(s.meter);
  const ticks = 480 * quartersPerStep(s.meter);
  const clocks = grid.beats.every((beat) => beat === grid.beats[0])
    ? Math.round((24 * ticks * grid.beats[0]) / 480)
    : (24 * 4) / grid.denominator;
  return [
    0,
    255,
    81,
    3,
    tempo >> 16,
    (tempo >> 8) & 255,
    tempo & 255,
    0,
    255,
    88,
    4,
    grid.numerator,
    Math.log2(grid.denominator),
    clocks,
    8,
  ];
}

type MidiEvent = { at: number; bytes: number[] };

function channelEvents(s: Song) {
  const grid = barGrid(s.meter);
  const events: MidiEvent[] = [];
  let sectionStart = 0;
  for (const part of s.parts) {
    const program = (channel: number, id: number) =>
      events.push({ at: sectionStart, bytes: [192 + channel, id] });
    program(1, catalog[part.chordInstrument ?? defaultChords].program);
    program(2, catalog[part.bassInstrument ?? defaultBass].program);
    program(0, catalog[part.instrument].program);
    part.orchestra?.forEach((voice, i) => program(3 + i, catalog[voice.instrument].program));
    sectionStart += partBars(part) * grid.steps;
  }
  const end = songLength(s);
  for (let step = 0; step < end; step++) {
    for (const e of sounds(s, step)) {
      const at = step + (e.offset ?? 0);
      events.push(
        {
          at,
          bytes: [144 + e.channel, e.midi, Math.min(127, Math.max(1, Math.round(e.volume * 127)))],
        },
        { at: at + e.duration, bytes: [128 + e.channel, e.midi, 0] },
      );
    }
  }
  // Round absolute times before sorting so successive roll hits sharing a tick
  // always release the previous note first, even with fractional swing.
  const ticks = 480 * quartersPerStep(s.meter);
  for (const event of events) event.at = Math.round(event.at * ticks);
  // At section boundaries release the old voice before its program changes.
  // Stable sorting leaves program changes ahead of new attacks at that tick.
  const release = (event: MidiEvent) => Number((event.bytes[0] & 240) === 128);
  return events.sort((a, b) => a.at - b.at || release(b) - release(a));
}

function trackChunk(s: Song, events: MidiEvent[], track: number[]) {
  const ticks = 480 * quartersPerStep(s.meter);
  let last = 0;
  for (const { at, bytes } of events) {
    track.push(...variable(at - last), ...bytes);
    last = at;
  }
  track.push(...variable(Math.max(0, songLength(s) * ticks - last)), 255, 47, 0);
  const size = track.length;
  const chunk = new Uint8Array(size + 8);
  chunk.set([77, 84, 114, 107]); // MTrk
  new DataView(chunk.buffer).setUint32(4, size);
  chunk.set(track, 8);
  return chunk;
}

function file(format: 0 | 1, tracks: ReturnType<typeof trackChunk>[]) {
  // MThd, header length, format, track count and 480 ticks per quarter.
  const header = new Uint8Array([
    77,
    84,
    104,
    100,
    0,
    0,
    0,
    6,
    0,
    format,
    0,
    tracks.length,
    1,
    224,
  ]);
  return new Blob([header, ...tracks], { type: 'audio/midi' });
}

export function renderMidi(s: Song) {
  return file(0, [trackChunk(s, channelEvents(s), timing(s))]);
}

function trackName(name: string) {
  const bytes = new TextEncoder().encode(name);
  return [0, 255, 3, ...variable(bytes.length), ...bytes];
}

export function renderMultitrackMidi(s: Song) {
  const events = channelEvents(s);
  const tracks = [trackChunk(s, [], [...trackName('Conductor'), ...timing(s)])];
  const layers = Math.max(0, ...s.parts.map((part) => part.orchestra?.length ?? 0));
  const names = [
    'Melody',
    'Chords',
    'Bass',
    ...Array.from({ length: layers }, (_, i) => 'Layer ' + (i + 1)),
  ];
  function add(channel: number, name: string) {
    const lane = events.filter((e) => (e.bytes[0] & 15) === channel);
    tracks.push(trackChunk(s, lane, trackName(name)));
  }
  names.forEach((name, channel) => add(channel, name));
  add(9, 'Drums');
  return file(1, tracks);
}
