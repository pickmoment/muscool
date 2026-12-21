import type { Song } from '../music/song';
import { songLength } from '../music/song';
import { sounds } from './score';

function variable(value: number) {
  const result = [value & 127];
  while ((value >>= 7)) result.unshift((value & 127) | 128);
  return result;
}
// Standard MIDI file, format 0. A sixteenth note takes 120 ticks.
export function renderMidi(s: Song) {
  const tempo = Math.round(60000000 / s.bpm);
  const track = [
    0,
    255,
    81,
    3,
    tempo >> 16,
    (tempo >> 8) & 255,
    tempo & 255,
    0,
    193,
    4,
    0,
    194,
    33,
  ];
  const events: { at: number; bytes: number[] }[] = [];
  for (let step = 0; step < songLength(s); step++) {
    if (step % 64 === 0)
      events.push({
        at: step,
        bytes: [192, { soft: 0, pluck: 24, bell: 10 }[s.parts[step / 64].instrument]],
      });
    for (const e of sounds(s, step)) {
      events.push(
        {
          at: step,
          bytes: [144 + e.channel, e.midi, Math.min(127, Math.max(1, Math.round(e.volume * 127)))],
        },
        { at: step + e.duration, bytes: [128 + e.channel, e.midi, 0] },
      );
    }
  }
  let last = 0;
  for (const { at, bytes } of events.sort((a, b) => a.at - b.at)) {
    track.push(...variable((at - last) * 120), ...bytes);
    last = at;
  }
  track.push(...variable((songLength(s) - last) * 120), 255, 47, 0);
  const size = track.length;
  return new Blob(
    [
      new Uint8Array([
        77,
        84,
        104,
        100,
        0,
        0,
        0,
        6,
        0,
        0,
        0,
        1,
        1,
        224,
        77,
        84,
        114,
        107,
        size >>> 24,
        (size >>> 16) & 255,
        (size >>> 8) & 255,
        size & 255,
        ...track,
      ]),
    ],
    { type: 'audio/midi' },
  );
}
