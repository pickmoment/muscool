import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { changeMeter, newSong } from '../music/song';
import { renderStem, renderWav, stemId, wavFrames, type StemId } from './engine';
import { defaultPlaybackLevels as levels } from './playbackLevels';
import { sounds, stepSeconds } from './score';

const samples = vi.hoisted(() => ({ load: vi.fn(), play: vi.fn(() => true) }));
vi.mock('./samples', () => ({
  prepareSamples: async (_: unknown, requests: unknown) => {
    samples.load(requests);
    return { play: samples.play, warning: '샘플 경고' };
  },
}));

const starts = vi.fn();
const ramps = vi.fn();
const param = () => ({
  value: 0,
  setValueAtTime: vi.fn(),
  linearRampToValueAtTime: ramps,
  exponentialRampToValueAtTime: vi.fn(),
});
class Offline {
  constructor(
    readonly numberOfChannels: number,
    readonly length: number,
    readonly sampleRate: number,
  ) {}
  createWaveShaper = () => ({ connect: vi.fn() });
  createDynamicsCompressor = () => ({
    threshold: {},
    knee: {},
    ratio: {},
    attack: {},
    release: {},
    connect: vi.fn(),
  });
  createGain = () => ({ gain: param(), connect: vi.fn() });
  createBiquadFilter = () => ({ frequency: {}, gain: {}, connect: vi.fn() });
  createBuffer = (_: number, size: number) => ({ getChannelData: () => new Float32Array(size) });
  createBufferSource = () => ({
    start: (time: number) => starts('noise', time),
    stop: vi.fn(),
    connect: vi.fn(),
  });
  createOscillator() {
    const frequency = param();
    return {
      frequency,
      start: (time: number) => starts(frequency.value, time),
      stop: vi.fn(),
      connect: vi.fn(),
    };
  }
  async startRendering() {
    return { ...this, getChannelData: () => new Float32Array(this.length) };
  }
}
beforeEach(() => {
  vi.stubGlobal('OfflineAudioContext', Offline);
});
afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

describe('파트별 WAV', () => {
  it('한 시점의 기본 파트 여섯 개와 추가 악기 네 개에 서로 다른 이름을 붙인다', () => {
    const song = newSong(-1, 1);
    const p = song.parts[0];
    p.harmony = { chords: ['C'], bass: true };
    p.melody[0] = 60;
    for (const lane of Object.values(p.drums)) lane[0] = true;
    p.orchestra = Array.from({ length: 4 }, () => ({
      instrument: 'violin',
      style: 'octave',
      volume: 60,
      threshold: 40,
      muted: false,
      bars: [null],
    }));
    expect(new Set(sounds(song, 0).map(stemId))).toEqual(
      new Set([
        'kick',
        'snare',
        'hat',
        'bass',
        'melody',
        'chords',
        'layer1',
        'layer2',
        'layer3',
        'layer4',
      ]),
    );
  });
  it('변박 구간의 첫 쉼과 잔향을 포함하고 빈 파트도 전체 WAV와 같은 길이로 저장한다', async () => {
    const song = changeMeter(newSong(-1, 2), { signature: '7/8 (2+2+3)', division: 3 })!;
    song.bpm = 113;
    const p = song.parts[0];
    p.instrument = 'pluck';
    p.melody[25] = 69;
    p.drums.kick[0] = true;
    const melody = await renderStem(song, 'melody', levels);
    expect(starts.mock.calls).toEqual([[440, 25 * stepSeconds(song)]]);
    expect(ramps).toHaveBeenCalledWith(expect.any(Number), 0.004);
    starts.mockClear();
    const silent = await renderStem(song, 'layer4', levels);
    expect(starts).not.toHaveBeenCalled();
    const full = await renderWav(song);
    const frames = Math.ceil(((7 * 60) / 113 + 1) * 44100);
    expect(wavFrames(song)).toBe(frames);
    for (const wav of [melody, silent, full]) {
      expect(wav.type).toBe('audio/wav');
      expect(wav.size).toBe(frames * 4 + 44);
      const view = new DataView(await wav.slice(0, 44).arrayBuffer());
      expect(view.getUint16(22, true)).toBe(2);
      expect(view.getUint32(24, true)).toBe(44100);
      expect(view.getUint16(34, true)).toBe(16);
    }
  });
  it('킥, 스네어, 하이햇을 따로 렌더링하거나 하나의 드럼 파일로 합친다', async () => {
    const song = newSong(-1, 1);
    song.bpm = 120;
    const p = song.parts[0];
    p.drums.kick[0] = p.drums.snare[4] = p.drums.hat[8] = true;
    p.melody[0] = 69;
    const render = async (id: StemId) => {
      starts.mockClear();
      await renderStem(song, id, levels);
      return [...starts.mock.calls];
    };
    const kick = await render('kick'),
      snare = await render('snare'),
      hat = await render('hat');
    expect(kick).toEqual([[145, 0]]);
    expect(snare).toEqual([
      ['noise', 0.5],
      [175, 0.5],
    ]);
    expect(hat).toEqual([['noise', 1]]);
    expect(await render('drums')).toEqual([...kick, ...snare, ...hat]);
    starts.mockClear();
    await renderStem(song, 'drums', { ...levels, snare: 0 });
    expect(starts.mock.calls).toEqual([...kick, ...hat]);
  });
  it('선택 악기의 녹음만 요청하고 마디별 음소거, 파트 음량과 출력 레벨을 구분한다', async () => {
    const song = newSong(-1, 2);
    const p = song.parts[0];
    p.melody[0] = 60;
    p.melody[16] = 64;
    p.instrument = 'upright';
    p.chordInstrument = 'harp';
    p.harmony.chords = ['C', 'F'];
    p.orchestra = [
      {
        instrument: 'violin',
        style: 'octave',
        volume: 60,
        threshold: 0,
        muted: false,
        bars: [false, null],
      },
      {
        instrument: 'fluteLive',
        style: 'octave',
        volume: 55,
        threshold: 0,
        muted: true,
        bars: [null, null],
      },
    ];
    const before = structuredClone(song);
    const warn = vi.fn();
    const mix = { ...levels, melody: 0 };
    await renderStem(song, 'melody', mix, warn);
    await renderStem(song, 'layer2', mix, warn);
    expect(samples.load).not.toHaveBeenCalled();
    await renderStem(song, 'layer1', mix, warn);
    expect(samples.load.mock.calls).toEqual([[new Map([['violin', new Set([76])]])]]);
    expect(warn).toHaveBeenCalledWith('샘플 경고');
    const note = sounds(song, 16).find((s) => s.channel === 3)!;
    expect(samples.play).toHaveBeenCalledExactlyOnceWith(
      expect.anything(),
      'violin',
      76,
      16 * stepSeconds(song),
      note.volume,
      note.duration * stepSeconds(song),
      80,
    );
    expect(song).toEqual(before);
  });
  it('WAV와 파트별 파일에 음량과 별개로 악보에 적은 세기를 전달한다', async () => {
    const song = newSong(-1, 1);
    const part = song.parts[0];
    part.instrument = 'studioPiano';
    part.melody[0] = part.melody[4] = 60;
    part.strengths[0] = 55;
    part.strengths[4] = 110;
    part.volumes.melody = 0.2;
    await renderWav(song);
    await renderStem(song, 'melody', levels);
    expect(samples.play).toHaveBeenCalledTimes(4);
    for (const [i, strength] of [55, 110, 55, 110].entries()) {
      expect(samples.play).toHaveBeenNthCalledWith(
        i + 1,
        expect.anything(),
        'studioPiano',
        60,
        expect.any(Number),
        expect.closeTo((0.2 * strength) / 100),
        expect.any(Number),
        strength,
      );
    }
  });
});
