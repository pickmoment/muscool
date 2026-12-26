import { afterEach, expect, it, vi } from 'vitest';
import { blendLoop, loadNature, NatureLoadError } from './nature';
import { meditationBus } from './meditation';

function buffer() {
  const row = Float32Array.from({ length: 100 }, (_, i) => i / 100);
  return {
    sampleRate: 10,
    length: row.length,
    numberOfChannels: 1,
    getChannelData: () => row,
  } as unknown as AudioBuffer;
}

afterEach(() => vi.unstubAllGlobals());

it('반복이 끝날 때 앞부분의 2초 지점으로 이어진다', () => {
  const audio = buffer();
  expect(blendLoop(audio).loopStart).toBe(2);
  const data = audio.getChannelData(0);
  expect(data[80]).toBeCloseTo(0.8);
  expect(data[99]).toBeLessThan(0.28);
  expect(data[20]).toBeCloseTo(0.2);
});

it('같은 녹음의 동시 요청은 공유하고 실패한 음원은 다시 불러온다', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce({ ok: false })
    .mockResolvedValue({ ok: true, arrayBuffer: async () => new ArrayBuffer(0) });
  vi.stubGlobal('fetch', fetch);
  const ctx = { sampleRate: 10, decodeAudioData: async () => buffer() } as unknown as AudioContext;
  await expect(loadNature(ctx, 'stream')).rejects.toThrow(NatureLoadError);
  const a = loadNature(ctx, 'stream');
  expect(loadNature(ctx, 'stream')).toBe(a);
  await a;
  expect(fetch).toHaveBeenCalledTimes(2);
});

it('늦게 도착한 소리를 건너뛰고 재생 중에는 음색만 바꾼다', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({ ok: true, arrayBuffer: async () => new ArrayBuffer(0) }),
  );
  const param = () => ({ value: 0, setTargetAtTime: vi.fn() });
  const node = () => ({ gain: param(), frequency: param(), connect: (out: AudioNode) => out });
  const filter = vi.fn(node);
  const source = vi.fn(() => ({ ...node(), playbackRate: param(), start: vi.fn(), stop: vi.fn() }));
  const ctx = {
    sampleRate: 20,
    currentTime: 0,
    createBuffer: buffer,
    decodeAudioData: async () => buffer(),
    createGain: node,
    createConvolver: node,
    createBiquadFilter: filter,
    createBufferSource: source,
  } as unknown as AudioContext;
  const bus = meditationBus(ctx, {} as AudioNode);
  const mix = {
    nature: 'wind' as const,
    level: 23,
    reverb: 46,
    layer: { nature: 'birds' as const, level: 10 },
  };
  const early = bus.update({ ...mix, nature: 'rain' }, 0);
  await bus.update(mix, 1);
  await early;
  const [rain, birds, wind] = source.mock.results.map((r) => r.value);
  expect(rain.start).not.toHaveBeenCalled();
  expect(birds.start).toHaveBeenCalledTimes(1);
  expect(wind.start).toHaveBeenCalledTimes(1);
  bus.update({ ...mix, tone: { bass: 5, treble: -10, speed: 85 } }, 2);
  expect(source).toHaveBeenCalledTimes(3);
  expect(filter.mock.results[0].value.gain.setTargetAtTime).toHaveBeenLastCalledWith(5, 2, 0.045);
  expect(filter.mock.results[1].value.gain.setTargetAtTime).toHaveBeenLastCalledWith(-10, 2, 0.045);
  expect(wind.playbackRate.setTargetAtTime).toHaveBeenLastCalledWith(0.85, 2, 0.09);
  bus.stop(4);
  expect(wind.stop).toHaveBeenCalledOnce();
  expect(birds.stop).toHaveBeenCalledOnce();
});
