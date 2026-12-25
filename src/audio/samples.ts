import type { Recording } from '../music/instruments';
import { sampleStore, type UserSample } from '../storage/samples';
import { premiumKeys } from './premiumKeys';

type Key = { midi: number; id: string; softId?: string; file?: File };
type Clip = { buffer: AudioBuffer; gain: number; offset: number; gains: number[] };
type Layers = { main?: Clip; soft?: Clip };
export type Bank = Map<Recording, Map<number, Layers>>;
const gainWindow = 0.2;

// Source octave conventions differ between VSCO sessions. Use measured roots.
function keys(prefix: string, roots: Record<string, number>): Key[] {
  return Object.entries(roots).map(([key, midi]) => ({ midi, id: prefix + '-' + key }));
}
export const library: Record<Exclude<Recording, 'custom'>, readonly Key[]> = {
  ...premiumKeys,
  upright: Array.from({ length: 12 }, (_, i) => ({
    midi: 41 + i * 4,
    id: 'upright-0' + (10 + i * 2),
  })),
  harp: keys('harp', { A2: 45, C3: 48, E3: 52, G3: 55, B3: 59, D4: 62, F4: 65, A4: 69, C5: 72 }),
  cello: keys('cello', {
    C1: 36,
    G1: 43,
    B1: 47,
    D2: 50,
    F2: 53,
    A2: 57,
    C3: 60,
    E3: 64,
    G3: 67,
    B3: 71,
  }),
  violin: keys('violin', { G2: 55, B2: 59, D3: 62, A3: 69, C4: 72, E4: 76, G4: 79, B4: 83 }),
  fluteLive: keys('flute', { C3: 60, E3: 64, A3: 69, C4: 72, E4: 76, A4: 81, C5: 84 }),
  clarinetLive: keys('clarinet', {
    D2: 50,
    F2: 53,
    As2: 58,
    D3: 62,
    F3: 65,
    As3: 70,
    D4: 74,
    F4: 77,
    As4: 82,
  }),
  trumpet: keys('trumpet', { F2: 53, A2: 57, C3: 60, G3: 67, As3: 70, D4: 74, F4: 77, A4: 81 }),
};
export function nearest(roots: Iterable<number>, midi: number) {
  let best: number | undefined;
  for (const n of roots) {
    if (
      best === undefined ||
      Math.abs(midi - n) < Math.abs(midi - best) ||
      (Math.abs(midi - n) === Math.abs(midi - best) && n < best)
    )
      best = n;
  }
  return best;
}

export function analyze(buffer: AudioBuffer): Clip {
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) =>
    buffer.getChannelData(i),
  );
  let peak = 0;
  for (const data of channels) {
    for (let i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs(data[i]));
  }
  if (!Number.isFinite(peak) || peak < 0.00001) throw Error('파일에 소리가 없어요.');
  function rms(from: number, count: number) {
    const end = Math.min(buffer.length, from + count);
    let energy = 0;
    for (const data of channels) {
      for (let i = from; i < end; i++) energy += data[i] * data[i];
    }
    return Math.sqrt(energy / ((end - from) * channels.length));
  }
  // Ignore breath and bow noise before the attack. A single peak can otherwise
  // delay short notes by over a beat relative to the drum pattern.
  const frame = Math.max(1, Math.round(buffer.sampleRate * 0.01));
  let start = 0;
  while (start < buffer.length && rms(start, frame) < peak * 0.04) start += frame;
  if (start >= buffer.length) start = 0;
  const offset = Math.max(0, start / buffer.sampleRate - 0.006);
  // A bowed note may swell several seconds in. Cache the safe gain for each
  // prefix so an unheard crescendo cannot drown out a short attack.
  const gains: number[] = [];
  const window = Math.max(1, Math.round(buffer.sampleRate * gainWindow));
  let gain = 0.12 / Math.max(rms(start, window), peak * 0.01);
  for (let i = Math.floor(offset * buffer.sampleRate); i < buffer.length; i += window) {
    const end = Math.min(buffer.length, i + window);
    let energy = 0;
    let maximum = 0;
    for (const data of channels) {
      for (let j = i; j < end; j++) {
        maximum = Math.max(maximum, Math.abs(data[j]));
        energy += data[j] * data[j];
      }
    }
    const sustain = Math.sqrt(energy / (window * channels.length));
    gain = Math.min(gain, 0.65 / maximum, 0.15 / sustain);
    gains.push(gain);
  }
  return { buffer, gain, offset, gains };
}

// Share in-flight decodes and completed AudioBuffers across previews and WAVs.
const cache = new Map<string, Promise<Clip>>();
function load(context: BaseAudioContext, key: Key) {
  const existing = cache.get(key.id);
  if (existing) return existing;
  const bytes = key.file
    ? key.file.arrayBuffer()
    : fetch('./samples/' + key.id + '.mp3').then((response) => {
        if (!response.ok) throw Error('샘플을 찾지 못했어요.');
        return response.arrayBuffer();
      });
  const result = bytes
    .then((data) => context.decodeAudioData(data))
    .then(analyze)
    .catch((err) => {
      cache.delete(key.id);
      throw err;
    });
  cache.set(key.id, result);
  if (cache.size > 48) cache.delete(cache.keys().next().value!);
  return result;
}

export async function addSample(file: File, midi: number) {
  if (!/\.(wav|mp3)$/i.test(file.name) || file.size > 5_000_000)
    throw Error('5MB 이하의 WAV나 MP3를 선택하세요.');
  const key: UserSample = { midi, file, id: crypto.randomUUID() };
  const decoder = new OfflineAudioContext(1, 1, 44100);
  let clip: Clip;
  try {
    clip = await load(decoder, key);
  } catch {
    throw Error('소리를 읽을 수 없어요. 한 음을 녹음한 WAV나 MP3를 골라 주세요.');
  }
  if (clip.buffer.duration > 10.1) {
    cache.delete(key.id);
    throw Error('10초 이하로 녹음한 한 음을 선택하세요.');
  }
  try {
    await sampleStore.add(key);
  } catch {
    cache.delete(key.id);
    throw Error('이 음에 이미 등록된 파일이 있거나 브라우저에 저장할 수 없어요.');
  }
  return key;
}

export async function removeSample(sample: UserSample) {
  await sampleStore.remove(sample.midi);
  cache.delete(sample.id);
}

export async function prepareSamples(
  context: BaseAudioContext,
  requests: Map<Recording, Set<number>>,
  bank: Bank = new Map(),
) {
  let warning: string | undefined;
  await Promise.all(
    [...requests].map(async ([instrument, pitches]) => {
      const keys: readonly Key[] =
        instrument === 'custom' ? await sampleStore.list().catch(() => []) : library[instrument];
      if (!keys.length) {
        warning = '내 샘플에 녹음이 없어 건반 소리를 사용해요. 샘플을 등록해 주세요.';
        return;
      }
      const clips = bank.get(instrument) ?? new Map<number, Layers>();
      bank.set(instrument, clips);
      const roots = keys.map((k) => k.midi);
      const needed = new Set([...pitches].map((n) => nearest(roots, n)));
      await Promise.all(
        keys
          .filter((key) => needed.has(key.midi))
          .map(async (key) => {
            const layers = clips.get(key.midi) ?? {};
            const prepare = async (layer: keyof Layers, id?: string) => {
              if (!id || layers[layer]) return;
              try {
                layers[layer] = await load(context, { ...key, id });
                clips.set(key.midi, layers);
              } catch {
                warning = '불러오지 못한 샘플은 다른 녹음이나 건반 소리로 대신해요.';
              }
            };
            await Promise.all([prepare('main', key.id), prepare('soft', key.softId)]);
          }),
      );
    }),
  );
  return { play: playSample.bind(null, context, bank), warning };
}

function releaseTime(id: Recording) {
  if (id === 'studioPiano' || id === 'upright' || id === 'harp') return 0.36;
  if (id === 'studioGuitar') return 0.24;
  if (id === 'studioStrings' || id === 'violin' || id === 'cello') return 0.2;
  return id === 'custom' ? 0.05 : 0.12;
}

export function playSample(
  context: BaseAudioContext,
  bank: Bank,
  out: AudioNode,
  id: Recording,
  midi: number,
  time: number,
  volume: number,
  duration: number,
  velocity = 80,
) {
  const clips = bank.get(id);
  if (!clips) return false;
  const base = nearest(clips.keys(), midi);
  if (base === undefined) return false;
  const { main, soft } = clips.get(base)!;
  const clip = velocity < 80 ? (soft ?? main) : (main ?? soft);
  if (!clip) return false;
  const { buffer, offset } = clip;
  const rate = 2 ** ((midi - base) / 12);
  // Keep the written note intact, then damp it. Fast passages need less
  // overlap, and short recordings still need a fade before the buffer ends.
  const available = (buffer.duration - offset) / rate;
  const hold = Math.min(duration, available - Math.min(0.04, available * 0.4));
  const tail = Math.min(available - hold, releaseTime(id), 0.06 + duration * 0.65);
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = rate;
  const output = context.createGain();
  const window = Math.ceil(((hold + tail) * rate) / gainWindow) - 1;
  const level = volume * (clip.gains[window] ?? clip.gain);
  output.gain.value = 0;
  output.gain.setValueAtTime(0, time);
  output.gain.linearRampToValueAtTime(level, time + Math.min(0.003, hold * 0.2));
  output.gain.setValueAtTime(level, time + hold);
  output.gain.linearRampToValueAtTime(level * 0.35, time + hold + tail * 0.3);
  output.gain.linearRampToValueAtTime(level * 0.08, time + hold + tail * 0.65);
  output.gain.linearRampToValueAtTime(0, time + hold + tail);
  source.connect(output);
  output.connect(out);
  source.start(time, offset);
  source.stop(time + hold + tail);
  return true;
}
