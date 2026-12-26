import { default808 } from '../music/hiphop';
import type { Instrument } from '../music/instruments';

type Patch = {
  partials: number[];
  attack: number;
  release: number;
  level: number;
  spread?: number; // cents above the main oscillator
  vibrato?: number; // peak deviation in cents
} & (
  | { decay: number; strike?: [ratio: number, strength: number, seconds: number] }
  | { sustain: number }
);

// Decay is time to -20 dB, independent of the written length. The attack
// partial of a struck string or bar fades much faster than its body.
const patches: Record<Instrument, Patch> = {
  piano: {
    partials: [1, 0.44, 0.24, 0.09, 0.08, 0.035],
    attack: 0.005,
    decay: 1.45,
    release: 0.115,
    level: 0.265,
    strike: [4.015, 0.21, 0.15],
  },
  feltPiano: {
    partials: [1, 0.25, 0.09, 0.018],
    attack: 0.014,
    decay: 1.2,
    release: 0.15,
    level: 0.28,
    strike: [3.005, 0.09, 0.095],
  },
  soft: { partials: [1, 0.105, 0.023], attack: 0.018, decay: 1.6, release: 0.09, level: 0.255 },
  electric: {
    partials: [1, 0.085, 0.23, 0.02, 0.04],
    attack: 0.008,
    decay: 1.85,
    release: 0.12,
    level: 0.25,
    strike: [5.02, 0.19, 0.22],
  },
  organ: {
    partials: [1, 0.66, 0.18, 0.52, 0, 0.12, 0, 0.065],
    attack: 0.016,
    sustain: 0.95,
    release: 0.055,
    level: 0.17,
  },
  guitar: {
    partials: [1, 0.57, 0.33, 0.05, 0.18, 0.09, 0.035],
    attack: 0.004,
    decay: 0.89,
    release: 0.08,
    level: 0.275,
    strike: [6.02, 0.2, 0.078],
  },
  nylon: {
    partials: [1, 0.42, 0.15, 0.032, 0.055],
    attack: 0.007,
    decay: 1.05,
    release: 0.1,
    level: 0.285,
    strike: [3.01, 0.14, 0.09],
  },
  pluck: {
    partials: [1, 0.24, 0.28, 0.06, 0.08],
    attack: 0.004,
    decay: 0.53,
    release: 0.055,
    level: 0.31,
  },
  harp: {
    partials: [1, 0.41, 0.19, 0.09, 0.025, 0.012],
    attack: 0.006,
    decay: 1.6,
    release: 0.225,
    level: 0.25,
    strike: [2.007, 0.22, 0.24],
  },
  violin: {
    partials: [1, 0.68, 0.46, 0.37, 0.24, 0.13, 0.105, 0.083, 0.04],
    attack: 0.052,
    sustain: 0.8,
    release: 0.095,
    level: 0.19,
    vibrato: 11,
  },
  cello: {
    partials: [1, 0.72, 0.27, 0.16, 0.12, 0.06, 0.035],
    attack: 0.066,
    sustain: 0.84,
    release: 0.115,
    level: 0.205,
    vibrato: 7,
  },
  strings: {
    partials: [1, 0.53, 0.41, 0.29, 0.17, 0.13, 0.08, 0.055],
    attack: 0.09,
    sustain: 0.88,
    release: 0.17,
    level: 0.185,
    spread: 6,
  },
  flute: {
    partials: [1, 0.12, 0.055, 0.012],
    attack: 0.043,
    sustain: 0.83,
    release: 0.073,
    level: 0.215,
    vibrato: 7,
  },
  clarinet: {
    partials: [1, 0.022, 0.52, 0.018, 0.18, 0, 0.065],
    attack: 0.029,
    sustain: 0.79,
    release: 0.07,
    level: 0.2,
  },
  oboe: {
    partials: [1, 0.78, 0.83, 0.53, 0.26, 0.15, 0.08],
    attack: 0.038,
    sustain: 0.82,
    release: 0.075,
    level: 0.18,
    vibrato: 6,
  },
  horn: {
    partials: [1, 0.76, 0.38, 0.12, 0.045, 0.02],
    attack: 0.079,
    sustain: 0.87,
    release: 0.13,
    level: 0.205,
  },
  trumpet: {
    partials: [1, 0.92, 0.75, 0.59, 0.47, 0.32, 0.19, 0.095],
    attack: 0.023,
    sustain: 0.74,
    release: 0.066,
    level: 0.18,
    vibrato: 5,
  },
  brass: {
    partials: [1, 0.9, 0.71, 0.51, 0.32, 0.24, 0.12, 0.06],
    attack: 0.045,
    sustain: 0.74,
    release: 0.095,
    level: 0.185,
    spread: 4,
  },
  doubleBass: {
    partials: [1, 0.72, 0.34, 0.15, 0.07],
    attack: 0.012,
    decay: 0.87,
    release: 0.085,
    level: 0.27,
    strike: [3.02, 0.21, 0.1],
  },
  fingerBass: {
    partials: [1, 0.48, 0.23, 0.075, 0.047],
    attack: 0.01,
    decay: 1.12,
    release: 0.06,
    level: 0.26,
    strike: [2.01, 0.19, 0.12],
  },
  bass808: {
    partials: [1, 0.05],
    attack: 0.005,
    decay: 1.3,
    release: 0.022,
    level: 0.31,
  },
  synthBass: {
    partials: [1, 0.28, 0.18, 0.095, 0.053, 0.03],
    attack: 0.013,
    sustain: 0.68,
    release: 0.06,
    level: 0.21,
  },
  bell: {
    partials: [1, 0.03, 0.075],
    attack: 0.005,
    decay: 1.35,
    release: 0.21,
    level: 0.25,
    strike: [2.71, 0.34, 0.41],
  },
  marimba: {
    partials: [1, 0.02, 0, 0.13],
    attack: 0.003,
    decay: 0.59,
    release: 0.085,
    level: 0.315,
    strike: [4.01, 0.39, 0.115],
  },
  vibraphone: {
    partials: [1, 0, 0.03, 0.21, 0, 0, 0, 0, 0, 0.04],
    attack: 0.006,
    decay: 1.95,
    release: 0.23,
    level: 0.22,
    spread: 9,
    strike: [10.1, 0.12, 0.08],
  },
  pad: {
    partials: [1, 0.3, 0.115, 0.042],
    attack: 0.15,
    sustain: 0.92,
    release: 0.22,
    level: 0.19,
    spread: 7,
  },
  shimmer: {
    partials: [1, 0.12, 0.04, 0.29, 0, 0.035, 0, 0.1],
    attack: 0.12,
    sustain: 0.85,
    release: 0.2,
    level: 0.185,
    spread: 10,
  },
  lead: {
    partials: [1, 0.12, 0.32, 0.035, 0.18, 0, 0.1, 0, 0.07],
    attack: 0.009,
    sustain: 0.72,
    release: 0.065,
    level: 0.195,
    spread: 4,
  },
};

const tables = new WeakMap<BaseAudioContext, Map<string, PeriodicWave>>();

function waveFor(ctx: BaseAudioContext, id: Instrument, velocity: number, drive: number) {
  // Fader moves must never change brightness. Quantize only the spectrum,
  // keeping the cache bounded and the actual volume continuous.
  const layer = Math.max(0, Math.min(7, Math.floor(velocity / 16)));
  // Odd harmonics approach a clipped sine at high drive. Build them in the
  // band-limited wavetable so the sub stays in tune without aliasing.
  const saturation = id === 'bass808' ? drive / 100 : 0;
  const key = id + ':' + layer + ':' + saturation;
  const cache = tables.get(ctx) ?? new Map<string, PeriodicWave>();
  tables.set(ctx, cache);
  const cached = cache.get(key);
  if (cached) return cached;

  const partials = saturation
    ? [
        1,
        0.05,
        saturation / 3,
        0,
        saturation ** 2 / 5,
        0,
        saturation ** 3 / 7,
        0,
        saturation ** 4 / 9,
      ]
    : patches[id].partials;
  const spectrum = partials.map((amp, i) => amp * (0.77 + layer * 0.035) ** i);
  // Equalize RMS across harmonic mixes before applying the per-voice trim.
  const norm = Math.hypot(...spectrum);
  const imag = Float32Array.from([0, ...spectrum.map((a) => a / norm)]);
  const wave = ctx.createPeriodicWave(new Float32Array(imag.length), imag, {
    disableNormalization: true,
  });
  cache.set(key, wave);
  return wave;
}

export function note(
  ctx: BaseAudioContext,
  out: AudioNode,
  midi: number,
  time: number,
  volume: number,
  id: Instrument,
  duration = 0.35,
  velocity = 80,
  accompaniment: boolean | 'meditation' = false,
  sub: typeof default808 & { from?: number } = default808,
) {
  if (volume <= 0) return;
  const patch = patches[id];
  const frequency = 440 * 2 ** ((midi - 69) / 12);
  const length = Math.max(0.02, duration);
  const swell = accompaniment === 'meditation' && id === 'pad';
  const attack = Math.min(swell ? 0.48 : patch.attack, length * 0.45);
  const peak = volume * patch.level;
  const release = Math.min(swell ? 0.98 : patch.release, length * 0.65);
  const end = time + length;
  const stop = end + release;
  const level = ctx.createGain();
  level.connect(out);
  const gain = level.gain;
  gain.value = 0;
  gain.setValueAtTime(0, time);
  gain.linearRampToValueAtTime(peak, time + attack);
  let held: number;
  if ('decay' in patch) {
    const decay = id === 'bass808' ? sub.decay / 1000 : patch.decay * 2 ** ((60 - midi) / 72);
    const elapsed = Math.min(length - attack, decay * 3);
    held = peak * 10 ** (-elapsed / decay);
    gain.exponentialRampToValueAtTime(held, Math.min(end, time + attack + elapsed));
  } else {
    held = peak * patch.sustain;
    gain.linearRampToValueAtTime(held, time + Math.min(length, attack + 0.16));
  }
  // Anchor the release to note-off even if the decay finished earlier.
  gain.setValueAtTime(held, end);
  // Let long pads overlap the following chord instead of dipping between bars.
  if (!swell) gain.exponentialRampToValueAtTime(held * 0.01, end + release * 0.86);
  gain.linearRampToValueAtTime(0, stop);

  const wave = waveFor(ctx, id, velocity, sub.drive);
  const main = ctx.createOscillator();
  main.setPeriodicWave(wave);
  main.frequency.value = frequency;
  if (id === 'bass808') {
    const slide = sub.glide > 0 && sub.from !== undefined && sub.from !== midi;
    const from = slide ? 440 * 2 ** ((sub.from! - 69) / 12) : frequency * 1.85;
    main.frequency.setValueAtTime(from, time);
    main.frequency.exponentialRampToValueAtTime(
      frequency,
      time + Math.min(length * 0.75, slide ? sub.glide / 1000 : 0.034),
    );
  }
  main.connect(level);
  main.start(time);
  main.stop(stop);

  if (patch.spread) {
    // Keep a dominant center pitch so beating never cancels the whole note.
    const second = ctx.createOscillator();
    second.setPeriodicWave(wave);
    second.frequency.value = frequency * 2 ** (patch.spread / 1200);
    const blend = ctx.createGain();
    blend.gain.value = accompaniment ? 0.1 : 0.24;
    second.connect(blend);
    blend.connect(level);
    second.start(time);
    second.stop(stop);
  }
  if (patch.vibrato && length > 0.28) {
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 5.2;
    const depth = ctx.createGain();
    depth.gain.value = 0;
    depth.gain.setValueAtTime(0, time + 0.16);
    const cents = accompaniment ? patch.vibrato * 0.4 : patch.vibrato;
    depth.gain.linearRampToValueAtTime(cents, Math.min(end, time + 0.42));
    lfo.connect(depth);
    depth.connect(main.detune);
    lfo.start(time);
    lfo.stop(stop);
  }
  if ('strike' in patch && patch.strike) {
    const [ratio, strength, seconds] = patch.strike;
    if (frequency * ratio >= ctx.sampleRate / 2) return;
    const strike = ctx.createOscillator();
    strike.frequency.value = frequency * ratio;
    const accent = ctx.createGain();
    accent.gain.value = (strength * Math.max(1, velocity)) / 100;
    accent.gain.setValueAtTime(accent.gain.value, time);
    accent.gain.exponentialRampToValueAtTime(0.0001, time + seconds);
    strike.connect(accent);
    accent.connect(level);
    strike.start(time);
    strike.stop(Math.min(stop, time + seconds));
  }
}
