import type { MeditationMix } from '../music/song';

// Reuse the stereo noise and impulse between previews, never across sample rates.
type Texture = 'rain' | 'waves' | 'room';
const cache = new WeakMap<BaseAudioContext, Partial<Record<Texture, AudioBuffer>>>();
function texture(ctx: BaseAudioContext, kind: Texture) {
  const buffers = cache.get(ctx) ?? {};
  cache.set(ctx, buffers);
  const cached = buffers[kind];
  if (cached) return cached;
  const room = kind === 'room';
  const rate = ctx.sampleRate;
  const length = rate * (room ? 3 : 12);
  const buffer = ctx.createBuffer(2, length, rate);
  const cutoff = kind === 'waves' ? 520 : kind === 'rain' ? 2600 : 4100;
  const alpha = 1 - Math.exp((-2 * Math.PI * cutoff) / rate);
  let seed = 4321;
  for (let channel = 0; channel < 2; channel++) {
    const samples = buffer.getChannelData(channel);
    let low = 0,
      rumble = 0;
    for (let i = 0; i < length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      low += alpha * (seed / 2147483648 - 1 - low);
      rumble += 0.012 * (low - rumble);
      const phase = i / length;
      // Shape the surf with two unequal swells in each seamless cycle.
      const swell =
        kind === 'waves'
          ? 1.6 - Math.cos(phase * 4 * Math.PI) + 0.36 * Math.sin(phase * Math.PI * 2)
          : 1;
      const envelope = room
        ? Math.exp(-7 * phase)
        : Math.min(1, i / 100, (length - i - 1) / 100) * swell;
      samples[i] = (low - rumble) * envelope;
    }
  }
  buffers[kind] = buffer;
  return buffer;
}

export function meditationBus(ctx: BaseAudioContext, destination: AudioNode) {
  const input = ctx.createGain();
  input.connect(destination);
  const room = ctx.createConvolver();
  room.buffer = texture(ctx, 'room');
  const wet = ctx.createGain();
  wet.gain.value = 0;
  input.connect(room).connect(wet).connect(destination);
  let bed: { source: AudioBufferSourceNode; volume: GainNode } | undefined;
  let previous: MeditationMix | undefined;
  function stop(time: number) {
    if (!bed) return;
    bed.volume.gain.setTargetAtTime(0, time, 0.035);
    bed.source.stop(time + 0.25);
    bed = undefined;
  }
  function update(mix: MeditationMix | undefined, time: number) {
    if (previous === mix) return;
    if (mix?.nature !== previous?.nature) {
      stop(time);
      if (mix && mix.nature !== 'none') {
        const source = ctx.createBufferSource();
        source.buffer = texture(ctx, mix.nature);
        source.loop = true;
        const volume = ctx.createGain();
        volume.gain.value = 0;
        source.connect(volume).connect(destination);
        source.start(time);
        bed = { source, volume };
      }
    }
    bed?.volume.gain.setTargetAtTime((mix?.level ?? 0) * 0.0016, time, 0.18);
    wet.gain.setTargetAtTime((mix?.reverb ?? 0) * 0.007, time, 0.05);
    previous = mix;
  }
  return { input, update, stop };
}
