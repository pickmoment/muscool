import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  addSample,
  analyze,
  library,
  nearest,
  prepareSamples,
  removeSample,
  playSample,
  type Bank,
} from './samples';
import { sampleStore } from '../storage/samples';
import { parseSong, newSong } from '../music/song';
import { recordings, programs, type Recording } from '../music/instruments';
import { renderMidi } from './midi';
import { renderWav } from './engine';

function mockBuffer(values = [0, 0.25, 0.5]) {
  const data = Float32Array.from(values);
  return {
    numberOfChannels: 1,
    sampleRate: 1000,
    length: data.length,
    duration: data.length / 1000,
    getChannelData: () => data,
  } as unknown as AudioBuffer;
}
function mockAudio() {
  const source = {
    buffer: null as AudioBuffer | null,
    start: vi.fn(),
    stop: vi.fn(),
    connect: vi.fn(),
    playbackRate: { value: 0 },
  };
  const gain = { setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() };
  const decodeAudioData = vi.fn(async () => mockBuffer());
  const context = {
    decodeAudioData,
    createBufferSource: () => source,
    createGain: () => ({ gain, connect: vi.fn() }),
  } as unknown as BaseAudioContext;
  return { context, source, gain, decodeAudioData };
}
function request(instrument: Recording, ...notes: number[]) {
  return new Map([[instrument, new Set(notes)]]);
}
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
describe('실제 악기 녹음', () => {
  it('악기별 음높이를 중복 없이 등록하고 옥타브 표기를 통일한다', () => {
    expect(Object.keys(library).sort()).toEqual(
      Object.keys(recordings)
        .filter((id) => id !== 'custom')
        .sort(),
    );
    for (const keys of Object.values(library)) {
      expect(keys.length).toBeGreaterThan(0);
      const pitches = keys.map((key) => key.midi);
      expect(new Set(pitches).size).toBe(keys.length);
      expect(nearest(pitches, 0)).toBe(Math.min(...pitches));
      expect(nearest(pitches, 127)).toBe(Math.max(...pitches));
    }
    expect(nearest([64, 60], 62)).toBe(60);
    expect(library.harp.find((key) => key.id === 'harp-C3')?.midi).toBe(48);
    expect(library.fluteLive.find((key) => key.id === 'flute-C3')?.midi).toBe(60);
  });
  it('필요한 샘플만 요청하고 동시 재생과 다시 듣기에 디코딩 결과를 공유한다', async () => {
    const fetch = vi.fn(async () => new Response(new ArrayBuffer(4)));
    vi.stubGlobal('fetch', fetch);
    const { context, source, gain, decodeAudioData } = mockAudio();
    const requests = request('harp', 60, 59, 61);
    const [sampler] = await Promise.all([
      prepareSamples(context, requests),
      prepareSamples(context, requests),
    ]);
    await prepareSamples(context, requests);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch).toHaveBeenCalledWith('./samples/harp-B3.mp3');
    expect(fetch).toHaveBeenCalledWith('./samples/harp-D4.mp3');
    expect(decodeAudioData).toHaveBeenCalledTimes(2);
    expect(sampler.warning).toBeUndefined();
    expect(sampler.play({} as AudioNode, 'harp', 60, 1, 0.5, 0.4)).toBe(true);
    expect(source.playbackRate.value).toBeCloseTo(2 ** (1 / 12));
    expect(source.start).toHaveBeenCalledWith(1, 0);
    expect(gain.linearRampToValueAtTime.mock.calls[0][0]).toBeCloseTo(
      (0.12 * 0.5) / Math.sqrt((0.25 ** 2 + 0.5 ** 2) / 3),
    );
    expect(gain.linearRampToValueAtTime.mock.lastCall?.[0]).toBe(0);
  });
  it('음원의 앞쪽 무음을 덜고 무음 파일은 거부한다', () => {
    expect(analyze(mockBuffer([...Array(120).fill(0), 0.25])).offset).toBeCloseTo(0.114);
    const quietAttack = analyze(mockBuffer([...Array(130).fill(0.01), ...Array(200).fill(0.5)]));
    expect(quietAttack.offset).toBeCloseTo(0.124);
    expect(quietAttack.gain).toBeCloseTo(0.24);
    expect(() => analyze(mockBuffer([0, 0]))).toThrow();
  });
  it('현악기의 늦은 크레셴도도 반영해 녹음별 음량 차이를 줄인다', () => {
    const quiet = Array(800).fill(0.08);
    const loud = Array(400).fill(0.8);
    const clip = analyze(mockBuffer([...quiet, ...loud]));
    expect(clip.gain * 0.8).toBeCloseTo(0.15);
    const { context, gain } = mockAudio();
    const bank: Bank = new Map([['studioStrings', new Map([[60, { main: clip }]])]]);
    playSample(context, bank, {} as AudioNode, 'studioStrings', 60, 0, 1, 0.25);
    expect(gain.linearRampToValueAtTime.mock.calls[0][0] * 0.08).toBeCloseTo(0.12);
  });
  it('음량과 독립적으로 건반 세기에 맞는 녹음을 쓰고, 악보 길이 뒤에 감쇠한다', async () => {
    const key = library.studioPiano.find((item) => item.softId)!;
    const main = mockBuffer(Array(2000).fill(0.45));
    const soft = mockBuffer(Array(2000).fill(0.2));
    const { context, source, gain, decodeAudioData } = mockAudio();
    const fetch = vi.fn(
      async (path: string) =>
        new Response(new ArrayBuffer(path.endsWith(key.softId + '.mp3') ? 1 : 2)),
    );
    vi.stubGlobal('fetch', fetch);
    vi.mocked(context.decodeAudioData).mockImplementation(async (data) =>
      data.byteLength === 1 ? soft : main,
    );
    const sampler = await prepareSamples(context, request('studioPiano', key.midi));
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(decodeAudioData).toHaveBeenCalledTimes(2);
    const out = {} as AudioNode;
    sampler.play(out, 'studioPiano', key.midi, 1, 0.8, 1.5, 50);
    expect(source.buffer).toBe(soft);
    expect(gain.setValueAtTime.mock.lastCall?.[1]).toBe(2.5);
    expect(source.stop.mock.lastCall?.[0]).toBeCloseTo(2.86);
    expect(gain.linearRampToValueAtTime.mock.lastCall?.[0]).toBe(0);
    sampler.play(out, 'studioPiano', key.midi, 4, 0.08, 0.1, 100);
    expect(source.buffer).toBe(main);
    expect(source.stop.mock.lastCall?.[0]).toBeCloseTo(4.225);
  });
  it('높은 음으로 재생 속도를 두 배로 올려도 실제 녹음이 끝나기 전에 소리를 줄인다', () => {
    const main = analyze(mockBuffer(Array(1000).fill(0.4)));
    const bank: Bank = new Map([['cello', new Map([[48, { main }]])]]);
    const { context, source, gain } = mockAudio();
    playSample(context, bank, {} as AudioNode, 'cello', 60, 1, 0.4, 3);
    expect(source.playbackRate.value).toBe(2);
    expect(gain.setValueAtTime.mock.lastCall?.[1]).toBeLessThan(1.5);
    expect(gain.linearRampToValueAtTime.mock.lastCall).toEqual([0, 1.5]);
    expect(source.stop).toHaveBeenCalledWith(1.5);
  });
  it('같은 재생 세션에서 악기를 추가해도 앞서 준비한 음원과 함께 쓸 수 있다', async () => {
    vi.stubGlobal('fetch', async () => new Response(new ArrayBuffer(4)));
    const { context } = mockAudio();
    const bank = new Map();
    const sampler = await prepareSamples(context, request('trumpet', 60), bank);
    const out = {} as AudioNode;
    expect(sampler.play(out, 'fluteLive', 64, 1, 0.5, 0.4)).toBe(false);
    await prepareSamples(context, request('fluteLive', 64), bank);
    expect(sampler.play(out, 'fluteLive', 64, 1, 0.5, 0.4)).toBe(true);
    expect(sampler.play(out, 'trumpet', 60, 1, 0.5, 0.4)).toBe(true);
  });
  it('실패한 다운로드는 대체음으로 넘기고 다음번에 다시 요청한다', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(new Response(null, { status: 404 }))
        .mockResolvedValueOnce(new Response(new ArrayBuffer(4))),
    );
    const { context } = mockAudio();
    const requests = request('violin', 72);
    const failed = await prepareSamples(context, requests);
    expect(failed.warning).toBeTruthy();
    expect(failed.play({} as AudioNode, 'violin', 72, 1, 0.8, 1)).toBe(false);
    expect((await prepareSamples(context, requests)).warning).toBeUndefined();
  });
  it('사용자 녹음은 외부 요청 없이 브라우저에 등록하고 지울 수 있다', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    const { context, source } = mockAudio();
    vi.stubGlobal(
      'OfflineAudioContext',
      class {
        decodeAudioData = context.decodeAudioData;
      },
    );
    const add = vi.spyOn(sampleStore, 'add').mockResolvedValue(60);
    const remove = vi.spyOn(sampleStore, 'remove').mockResolvedValue(undefined);
    const list = vi.spyOn(sampleStore, 'list').mockResolvedValue([]);
    const requests = request('custom', 72);
    expect((await prepareSamples(context, requests)).warning).toContain('내 샘플');
    const file = new File(['a'], 'pitch.wav');
    const key = await addSample(file, 60);
    expect(add).toHaveBeenCalledWith(key);
    list.mockResolvedValue([key]);
    const sampler = await prepareSamples(context, requests);
    expect(sampler.play({} as AudioNode, 'custom', 72, 1, 0.5, 0.4)).toBe(true);
    expect(source.playbackRate.value).toBe(2);
    await removeSample(key);
    expect(remove).toHaveBeenCalledWith(60);
    expect(fetch).not.toHaveBeenCalled();
    await expect(addSample(new File(['x'], 'not-audio.txt'), 60)).rejects.toThrow();
  });
  it.each([false, true])('WAV 렌더링 전에 필요한 녹음을 준비한다 (편성 %s)', async (ensemble) => {
    const { context, source } = mockAudio();
    const fetch = vi.fn(async () => new Response(new ArrayBuffer(4)));
    vi.stubGlobal('fetch', fetch);
    vi.stubGlobal(
      'OfflineAudioContext',
      class {
        createGain = context.createGain;
        decodeAudioData = context.decodeAudioData;
        createBufferSource = context.createBufferSource;
        createBiquadFilter = () => ({ frequency: {}, gain: {}, connect: vi.fn() });
        createWaveShaper = () => ({ connect: vi.fn() });
        createDynamicsCompressor = () => ({
          threshold: {},
          knee: {},
          ratio: {},
          attack: {},
          release: {},
          connect: vi.fn(),
        });
        async startRendering() {
          expect(source.start).toHaveBeenCalledTimes(ensemble ? 9 : 1);
          return mockBuffer();
        }
      },
    );
    const song = newSong(-1, 1);
    song.parts[0].instrument = 'upright';
    song.parts[0].melody[0] = ensemble ? 73 : 60;
    if (ensemble) {
      song.parts[0].chordInstrument = 'violin';
      song.parts[0].bassInstrument = 'cello';
      song.parts[0].harmony = { chords: ['C'], bass: true };
    }
    expect((await renderWav(song)).type).toBe('audio/wav');
    if (ensemble) {
      expect(fetch).toHaveBeenCalledWith('./samples/upright-026.mp3');
      expect(fetch).toHaveBeenCalledWith('./samples/violin-G2.mp3');
      expect(fetch).toHaveBeenCalledWith('./samples/cello-C1.mp3');
    } else {
      expect(fetch).toHaveBeenCalledWith('./samples/upright-020.mp3');
      expect(source.playbackRate.value).toBeCloseTo(2 ** (-1 / 12));
    }
  });
  it.each(Object.keys(recordings) as Recording[])(
    '%s 선택을 저장하고 MIDI 악기 번호를 기록한다',
    async (id) => {
      const song = newSong(-1, 1);
      song.parts[0].instrument = id;
      song.parts[0].melody[0] = 60;
      expect(parseSong(song).parts[0].instrument).toBe(id);
      const bytes = new Uint8Array(await renderMidi(song).arrayBuffer());
      const at = bytes.indexOf(192, 37);
      expect(at).toBeGreaterThan(37);
      expect(bytes[at + 1]).toBe(programs[id]);
    },
  );
});
