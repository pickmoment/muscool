import { CHORDS } from './chords';
import type { Instrument } from './instruments';
import type { MeditationMix } from './song';
import { emptyStart } from './starts';

export const scenes = [
  {
    name: '고요한 숲',
    bpm: 60,
    instrument: 'feltPiano',
    tonic: 0,
    minor: false,
    chords: ['Cadd9', 'Am7', 'Fmaj7', 'Gsus4'],
    density: 1,
    mix: { nature: 'rain', level: 35, reverb: 48, layer: { nature: 'birds', level: 14 } },
  },
  {
    name: '깊은 잠',
    bpm: 50,
    instrument: 'soft',
    tonic: 9,
    minor: true,
    chords: ['Am7', 'Fmaj7', 'Cadd9', 'Em7'],
    density: 0,
    mix: { nature: 'none', level: 25, reverb: 65 },
  },
  {
    name: '바다 호흡',
    bpm: 56,
    instrument: 'bell',
    tonic: 2,
    minor: false,
    chords: ['Dadd9', 'Gmaj7', 'Bm7', 'Asus4'],
    density: 1,
    mix: { nature: 'waves', level: 48, reverb: 58 },
  },
  {
    name: '맑은 아침',
    bpm: 72,
    instrument: 'harp',
    tonic: 7,
    minor: false,
    chords: ['Gmaj7', 'Em7', 'Cmaj7', 'Dsus4'],
    density: 2,
    mix: { nature: 'stream', level: 28, reverb: 36, layer: { nature: 'forest', level: 18 } },
  },
] as const;

export type MeditationOptions = {
  scene: (typeof scenes)[number];
  bars: number;
  bpm: number;
  instrument: Instrument;
  density: number;
  variation: number;
  mix: MeditationMix;
};

export function meditationSong({
  scene,
  bars,
  bpm,
  instrument,
  density,
  variation,
  mix,
}: MeditationOptions) {
  const song = emptyStart(bars, scene.name, bpm, {
    instrument,
    chordInstrument: 'pad',
    bassInstrument: 'pad',
  });
  song.meditation = { ...mix };
  song.tonic = scene.tonic;
  song.minor = scene.minor;
  const part = song.parts[0];
  part.volumes = { melody: 0.56, chords: 0.27, bass: 0.16, drums: 0.4 };
  // One sustained voicing per bar. Keep each harmony for two bars.
  const chords = Array.from({ length: bars }, (_, i) => scene.chords[Math.floor(i / 2) % 4]);
  part.harmony = {
    bass: true,
    connected: true,
    chords,
    patterns: chords.map(() => ({ style: 'film-arc', chords: [0], bass: [0] })),
  };
  part.dynamics = chords.map((_, bar) => Math.round(82 + 12 * Math.sin((Math.PI * bar) / 8)));

  // Rotate a short contour on each pass, always landing on a chord tone.
  const contour = [1, 2, 3, 2, 0, 1, 2, 0];
  chords.forEach((id, bar) => {
    if ((density === 0 && bar % 2) || (bar % 8 === 7 && density < 2)) return;
    const tones = CHORDS[id].notes;
    const phrase = Math.floor(bar / 8);
    const pick = (contour[(bar + phrase * 2) % 8] + variation) % tones.length;
    const add = (offset: number, index: number, strength: number) => {
      const step = bar * 16 + offset;
      const pitch = tones[index % tones.length];
      part.melody[step] = pitch + (pitch < 48 ? 24 : 12);
      part.lengths[step] = Math.min(8, 16 - offset);
      part.strengths[step] = strength;
    };
    add([2, 4, 0, 4][(bar + (variation % 3)) % 4], pick, 62 - (bar % 4) * 3);
    if (density === 2 && bar % 4 !== 3) add(12, pick + 1, 44);
  });
  return song;
}
