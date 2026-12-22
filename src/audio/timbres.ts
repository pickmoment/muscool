import type { Instrument, Recording } from '../music/instruments';

type Voice = Exclude<Instrument, 'soft' | 'bell' | 'pluck' | Recording>;
type Patch = { attack: number; sustain: number; partials: number[]; spread?: number };
// Relative amplitudes of consecutive harmonics. Build each wavetable once per context.
const patches: Record<Voice, Patch> = {
  piano: { attack: 0.004, sustain: 0.085, partials: [1, 0.49, 0.25, 0.11, 0.15, 0.08, 0.035] },
  electric: { attack: 0.009, sustain: 0.19, partials: [1, 0.11, 0.31, 0.03, 0.09] },
  organ: { attack: 0.018, sustain: 0.95, partials: [1, 0.72, 0.2, 0.61, 0, 0.2, 0, 0.12] },
  guitar: {
    attack: 0.003,
    sustain: 0.05,
    partials: [1, 0.65, 0.38, 0.04, 0.22, 0.15, 0.05, 0.015],
  },
  strings: {
    attack: 0.09,
    sustain: 0.78,
    partials: [1, 0.56, 0.5, 0.32, 0.24, 0.18, 0.12, 0.095, 0.07, 0.055],
    spread: 6,
  },
  flute: { attack: 0.046, sustain: 0.75, partials: [1, 0.09, 0.04, 0.01] },
  clarinet: { attack: 0.024, sustain: 0.68, partials: [1, 0.02, 0.55, 0.01, 0.23, 0, 0.12] },
  brass: { attack: 0.035, sustain: 0.58, partials: [1, 0.91, 0.76, 0.69, 0.56, 0.4, 0.22, 0.1] },
  pad: { attack: 0.16, sustain: 0.88, partials: [1, 0.31, 0.12, 0.045], spread: 10 },
  lead: {
    attack: 0.008,
    sustain: 0.53,
    partials: [1, 0.06, 0.33, 0.03, 0.2, 0, 0.15, 0, 0.11],
    spread: 4,
  },
  marimba: { attack: 0.002, sustain: 0.015, partials: [1, 0.02, 0, 0.48, 0, 0, 0, 0, 0, 0.11] },
};
const tables = new WeakMap<BaseAudioContext, Map<Voice, PeriodicWave>>();
export function playTimbre(
  ctx: BaseAudioContext,
  destination: AudioNode,
  id: Voice,
  midi: number,
  time: number,
  volume: number,
  duration: number,
) {
  const patch = patches[id];
  const cache = tables.get(ctx) ?? new Map<Voice, PeriodicWave>();
  tables.set(ctx, cache);
  let wave = cache.get(id);
  if (!wave) {
    const imag = Float32Array.from([0, ...patch.partials]);
    wave = ctx.createPeriodicWave(new Float32Array(imag.length), imag);
    cache.set(id, wave);
  }
  const gain = ctx.createGain();
  gain.connect(destination);
  const peak = volume * 0.32;
  const length = Math.max(0.02, duration);
  const attack = Math.min(patch.attack, length * 0.45);
  gain.gain.setValueAtTime(0, time);
  gain.gain.linearRampToValueAtTime(peak, time + attack);
  gain.gain.exponentialRampToValueAtTime(
    Math.max(0.00001, peak * patch.sustain),
    time + length * 0.88,
  );
  gain.gain.linearRampToValueAtTime(0, time + length + 0.035);
  for (const cents of patch.spread ? [-patch.spread, patch.spread] : [0]) {
    const osc = ctx.createOscillator();
    osc.setPeriodicWave(wave);
    osc.frequency.value = 440 * 2 ** ((midi - 69 + cents / 100) / 12);
    if (patch.spread) {
      const level = ctx.createGain();
      level.gain.value = 0.57;
      osc.connect(level).connect(gain);
    } else osc.connect(gain);
    osc.start(time);
    osc.stop(time + length + 0.04);
  }
}
