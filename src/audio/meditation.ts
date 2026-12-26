import { neutralTone, type MeditationMix, type Nature } from '../music/nature';
import { loadNature } from './nature';

const rooms = new WeakMap<BaseAudioContext, AudioBuffer>();
function roomImpulse(ctx: BaseAudioContext) {
  const cached = rooms.get(ctx);
  if (cached) return cached;
  const buffer = ctx.createBuffer(2, ctx.sampleRate * 3, ctx.sampleRate);
  const alpha = 1 - Math.exp((-2 * Math.PI * 4100) / ctx.sampleRate);
  let seed = 4321;
  for (let channel = 0; channel < 2; channel++) {
    const samples = buffer.getChannelData(channel);
    let low = 0,
      rumble = 0;
    for (let i = 0; i < samples.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      low += alpha * (seed / 2147483648 - 1 - low);
      rumble += 0.012 * (low - rumble);
      samples[i] = (low - rumble) * Math.exp((-7 * i) / samples.length);
    }
  }
  rooms.set(ctx, buffer);
  return buffer;
}

function natureLayer(ctx: BaseAudioContext, destination: AudioNode) {
  type Track = { id: Nature; volume: GainNode; source: AudioBufferSourceNode; level: number };
  let current: Track | undefined;
  function stop(time: number) {
    if (!current) return;
    if (current.source.buffer) {
      current.volume.gain.setTargetAtTime(0, time, 0.07);
      current.source.stop(time + 0.5);
    }
    current = undefined;
  }
  function update(id: Nature | undefined, level: number, speed: number, time: number) {
    if (current?.id !== id) stop(time);
    if (!id) return;
    const fresh = !current;
    const track = (current ??= {
      id,
      volume: ctx.createGain(),
      source: ctx.createBufferSource(),
      level,
    });
    const { volume, source } = track;
    track.level = level * 0.004;
    if (source.buffer) {
      source.playbackRate.setTargetAtTime(speed / 100, time, 0.09);
      volume.gain.setTargetAtTime(track.level, time, 0.1);
      return;
    }
    source.playbackRate.value = speed / 100;
    if (!fresh) return;
    return loadNature(ctx, id).then(
      ({ buffer, loopStart }) => {
        // A different recording may have been selected while decoding.
        if (current !== track) return;
        source.buffer = buffer;
        source.loop = true;
        source.loopStart = loopStart;
        source.connect(volume).connect(destination);
        const start = Math.max(time, ctx.currentTime);
        volume.gain.value = 0;
        volume.gain.setTargetAtTime(track.level, start, 0.1);
        source.start(start, loopStart);
      },
      (error) => {
        if (current !== track) return;
        current = undefined;
        throw error;
      },
    );
  }
  return { stop, update };
}

export function meditationBus(ctx: BaseAudioContext, destination: AudioNode) {
  const input = ctx.createGain();
  input.connect(destination);
  const room = ctx.createConvolver();
  room.buffer = roomImpulse(ctx);
  const wet = ctx.createGain();
  wet.gain.value = 0;
  input.connect(room).connect(wet).connect(destination);
  const bass = ctx.createBiquadFilter();
  bass.type = 'lowshelf';
  bass.frequency.value = 420;
  const treble = ctx.createBiquadFilter();
  treble.type = 'highshelf';
  treble.frequency.value = 2600;
  bass.connect(treble).connect(destination);
  const main = natureLayer(ctx, bass);
  const extra = natureLayer(ctx, bass);
  let previous: MeditationMix | undefined;
  function stop(time: number) {
    main.stop(time);
    extra.stop(time);
    previous = undefined;
  }
  function update(mix: MeditationMix | undefined, time: number) {
    if (previous === mix) return;
    wet.gain.setTargetAtTime((mix?.reverb ?? 0) * 0.007, time, 0.05);
    if (!mix || mix.nature === 'none') {
      stop(time);
      previous = mix;
      return;
    }
    previous = mix;
    const tone = mix.tone ?? neutralTone;
    bass.gain.setTargetAtTime(tone.bass, time, 0.045);
    treble.gain.setTargetAtTime(tone.treble, time, 0.045);
    const first = main.update(mix.nature, mix.level, tone.speed, time);
    const second = extra.update(mix.layer?.nature, mix.layer?.level ?? 0, tone.speed, time);
    if (first || second) return Promise.all([first, second]);
  }
  return { input, update, stop };
}
