import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setHat } from '../music/hiphop';
import { changeMeter, newSong } from '../music/song';
import { renderStem, renderWav, stemId, wavFrames, type StemId } from './engine';
import { defaultPlaybackLevels as levels } from './playbackLevels';
import { sounds, stepSeconds } from './score';

import { note } from './timbres';
vi.mock('./timbres', { spy: true });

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
    playbackRate: { value: 1 },
    start: (time: number) => starts('noise', time),
    stop: vi.fn(),
    connect: vi.fn(),
  });
  createPeriodicWave = vi.fn();
  createOscillator() {
    const frequency = param();
    return {
      frequency,
      setPeriodicWave: vi.fn(),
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
  it('808 설정과 스윙한 하이햇 롤을 전체 WAV와 개별 파트에 같은 시간으로 전달한다', async () => {
    const song = newSong(-1, 1);
    song.bpm = 120;
    const p = song.parts[0];
    p.drumKit = 'tape';
    p.swing = 75;
    p.bassInstrument = 'bass808';
    p.bass808 = { drive: 80, glide: 120, decay: 1400 };
    p.bassline = Array(16).fill(null);
    p.bassline![0] = 33;
    p.bassline![6] = 40;
    setHat(p, 2, 3);
    await renderWav(song);
    const hatTimes = () =>
      starts.mock.calls.filter(([voice]) => voice === 'noise').map(([, time]) => time);
    const expected = [2.5, 2.75, 3].map((n) => n / 8);
    expect(hatTimes()).toEqual(expected);
    expect(vi.mocked(note).mock.calls[1][9]).toEqual({ ...p.bass808, from: 33 });
    starts.mockClear();
    await renderStem(song, 'hat', levels);
    expect(hatTimes()).toEqual(expected);
    expect(starts).toHaveBeenCalledTimes(3);
  });
  it('촘촘한 킥 사이에서 반주 음량을 복구하고 화음과 베이스에만 반주 음색을 쓴다', async () => {
    const song = changeMeter(newSong(-1, 1), { signature: '6/8', division: 8 })!;
    song.bpm = 220;
    const part = song.parts[0];
    part.harmony = { chords: ['C'], bass: true };
    part.melody[0] = 72;
    part.drums.kick[0] = part.drums.kick[1] = true;
    await renderWav(song);
    const step = stepSeconds(song);
    expect(ramps).toHaveBeenCalledWith(1, step);
    expect(ramps).toHaveBeenCalledWith(expect.any(Number), 2 * step);
    const atStart = vi.mocked(note).mock.calls.filter((call) => call[3] === 0);
    expect(atStart.map((call) => [call[2], call[8]])).toEqual([
      [48, true],
      [52, true],
      [55, true],
      [36, true],
      [72, false],
    ]);
  });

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
  it('선택 악기만 합성하고 마디별 음소거, 파트 음량과 출력 레벨을 구분한다', async () => {
    const song = newSong(-1, 2);
    const p = song.parts[0];
    p.melody[0] = 60;
    p.melody[16] = 64;
    p.instrument = 'feltPiano';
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
        instrument: 'flute',
        style: 'octave',
        volume: 55,
        threshold: 0,
        muted: true,
        bars: [null, null],
      },
    ];
    const before = structuredClone(song);
    const mix = { ...levels, melody: 0 };
    await renderStem(song, 'melody', mix);
    await renderStem(song, 'layer2', mix);
    expect(note).not.toHaveBeenCalled();
    await renderStem(song, 'layer1', mix);
    const event = sounds(song, 16).find((s) => s.channel === 3)!;
    expect(note).toHaveBeenCalledExactlyOnceWith(
      expect.anything(),
      expect.anything(),
      76,
      16 * stepSeconds(song),
      event.volume,
      'violin',
      event.duration * stepSeconds(song),
      80,
      false,
    );
    expect(song).toEqual(before);
  });
  it('WAV와 파트별 파일에 음량과 별개로 악보에 적은 세기를 전달한다', async () => {
    const song = newSong(-1, 1);
    const part = song.parts[0];
    part.instrument = 'piano';
    part.melody[0] = part.melody[4] = 60;
    part.strengths[0] = 55;
    part.strengths[4] = 110;
    part.volumes.melody = 0.2;
    await renderWav(song);
    await renderStem(song, 'melody', levels);
    expect(note).toHaveBeenCalledTimes(4);
    for (const [i, strength] of [55, 110, 55, 110].entries()) {
      expect(note).toHaveBeenNthCalledWith(
        i + 1,
        expect.anything(),
        expect.anything(),
        60,
        expect.any(Number),
        expect.closeTo((0.2 * strength) / 100),
        'piano',
        expect.any(Number),
        strength,
        false,
      );
    }
  });
});
