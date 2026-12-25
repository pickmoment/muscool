import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AudioEngine, type PlaybackRange } from './engine';
import { createProject } from '../music/model';
import { createArrangement } from '../music/arrangement';
import { changeMeter, newSong, songLength } from '../music/song';
import { playbackCursor } from './playbackCursor';
let clockOffset = 0;
const gainTarget = vi.fn();
const played = vi.fn();
const sampled = vi.fn();
class MockContext {
  state = 'running';
  destination = {};
  get currentTime() {
    return Date.now() / 1000 + clockOffset;
  }
  createGain() {
    return {
      gain: {
        value: 1,
        setValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
        cancelAndHoldAtTime: vi.fn(),
        linearRampToValueAtTime: vi.fn(),
        setTargetAtTime: gainTarget,
      },
      connect: vi.fn(),
      disconnect: vi.fn(),
    };
  }
  createOscillator() {
    const frequency = { value: 0 };
    return {
      frequency,
      start: (time: number) => played(time, frequency.value),
      stop: vi.fn(),
      connect: vi.fn(),
    };
  }
  createBufferSource() {
    return {
      playbackRate: { value: 0 },
      start: sampled,
      stop: vi.fn(),
      connect: vi.fn(),
    };
  }
  async decodeAudioData() {
    return {
      numberOfChannels: 1,
      sampleRate: 1000,
      length: 1000,
      duration: 1,
      getChannelData: () => new Float32Array(1000).fill(0.5),
    };
  }
  createDynamicsCompressor() {
    return {
      threshold: { value: 0 },
      knee: { value: 0 },
      ratio: { value: 0 },
      attack: { value: 0 },
      release: { value: 0 },
      connect: vi.fn(),
    };
  }
  createBiquadFilter() {
    return { frequency: { value: 0 }, gain: { value: 0 }, connect: vi.fn() };
  }
  createWaveShaper() {
    return { curve: null, connect: vi.fn() };
  }
  async close() {
    this.state = 'closed';
  }
  async resume() {
    this.state = 'running';
  }
}
function silence() {
  const project = createProject();
  project.bpm = 120;
  Object.values(project.drums).forEach((row) => row.fill(false));
  return project;
}
describe('한 번 듣기와 루프 재생', () => {
  let engine: AudioEngine;
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
    clockOffset = 0;
    gainTarget.mockClear();
    played.mockClear();
    sampled.mockClear();
    vi.stubGlobal('AudioContext', MockContext);
    vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) =>
      setTimeout(() => fn(Date.now()), 16),
    );
    vi.stubGlobal('cancelAnimationFrame', clearTimeout);
    engine = new AudioEngine();
  });
  afterEach(() => {
    engine.dispose();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  it('지정한 한 마디만 재생하고 끝났을 때 한 번 알린다', async () => {
    const project = silence(),
      onStep = vi.fn(),
      onEnd = vi.fn();
    await engine.play(() => project, onStep, { start: 48, end: 64, loop: false }, onEnd);
    await vi.advanceTimersByTimeAsync(2300);
    expect(onStep.mock.calls.map(([s]) => s)).toEqual(Array.from({ length: 16 }, (_, i) => i + 48));
    expect(onEnd).toHaveBeenCalledExactlyOnceWith(true);
    await vi.advanceTimersByTimeAsync(3000);
    expect(onStep).toHaveBeenCalledTimes(16);
  });
  it('두 구간을 끊지 않고 128스텝까지 재생한 뒤에만 완료한다', async () => {
    const project = createArrangement(silence()),
      onStep = vi.fn(),
      onEnd = vi.fn();
    await engine.play(
      () => project,
      onStep,
      { start: 0, end: 128, arrangement: true, loop: false },
      onEnd,
    );
    await vi.advanceTimersByTimeAsync(8100);
    expect(onEnd).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(8200);
    expect(onStep.mock.calls.map(([step]) => step)).toEqual(
      Array.from({ length: 128 }, (_, i) => i),
    );
    expect(onEnd).toHaveBeenCalledExactlyOnceWith(true);
  });
  it('중간 정지는 듣기 완료로 처리하지 않는다', async () => {
    const onEnd = vi.fn();
    await engine.play(silence, vi.fn(), { start: 0, end: 16, loop: false }, onEnd);
    await vi.advanceTimersByTimeAsync(500);
    engine.stop();
    await vi.advanceTimersByTimeAsync(3000);
    expect(onEnd).not.toHaveBeenCalled();
  });
  it('기존 루프 재생은 계속 반복한다', async () => {
    const onStep = vi.fn(),
      onEnd = vi.fn();
    await engine.play(silence, onStep, { start: 0, end: 16 }, onEnd);
    await vi.advanceTimersByTimeAsync(2500);
    expect(onStep.mock.calls.length).toBeGreaterThan(16);
    expect(onEnd).not.toHaveBeenCalled();
  });
  it('미리듣기와 악보 편집 중에도 다음 칸부터 바뀐 음높이와 빠르기를 쓴다', async () => {
    let project = silence();
    project.instrument = 'pluck';
    project.melody.fill(69);
    const onStep = vi.fn();
    await engine.play(() => project, onStep, { start: 0, end: 8, liveMix: true });
    await vi.advanceTimersByTimeAsync(150);
    await engine.previewChord('C');
    project = {
      ...project,
      melody: project.melody.map(() => 81),
      bpm: 60,
      volumes: { ...project.volumes, melody: 0.45 },
    };
    await vi.advanceTimersByTimeAsync(450);
    expect(onStep.mock.calls.flat()).toEqual([0, 1, 2, 3]);
    expect(played.mock.calls.slice(0, 2)).toEqual([
      [0.05, 440],
      [0.175, 440],
    ]);
    expect(played.mock.calls.slice(-2)).toEqual([
      [0.3, 880],
      [0.55, 880],
    ]);
    expect(gainTarget).toHaveBeenCalledWith(0.45, expect.any(Number), 0.01);
  });
  it('다음 반복의 첫 음부터 악보를 바꾸고 실제 재생 경계에 도달하면 알린다', async () => {
    let project = silence();
    project.instrument = 'pluck';
    project.melody[0] = 69;
    const onLoop = vi.fn(() => {
      project = structuredClone(project);
      project.melody[0] = 81;
      project.volumes.melody = 0.35;
    });
    const onLoopHeard = vi.fn();
    const onEnd = vi.fn();
    const live = { start: 0, end: 4, loop: true };
    await engine.play(
      () => project,
      vi.fn(),
      { ...live, liveRange: () => live, liveMix: true, onLoop, onLoopHeard },
      onEnd,
    );
    await vi.advanceTimersByTimeAsync(450);
    expect(onLoop).toHaveBeenCalledTimes(1);
    expect(gainTarget).toHaveBeenCalledWith(0.35, 0.52, 0.01);
    expect(played.mock.calls).toEqual([
      [0.05, 440],
      [0.55, 880],
    ]);
    expect(onLoopHeard).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(130);
    expect(onLoopHeard).toHaveBeenCalledExactlyOnceWith(true);
    live.loop = false;
    await vi.advanceTimersByTimeAsync(500);
    expect(onLoop).toHaveBeenCalledTimes(1);
    expect(onEnd).toHaveBeenCalledExactlyOnceWith(true);
  });
  it('박자 편집 시 현재 마디를 마친 뒤 새 격자의 다음 마디와 반복으로 이어진다', () => {
    let song = newSong(-1, 2);
    const liveRange = () => ({ start: 0, end: songLength(song) });
    const cursor = playbackCursor(() => song, { ...liveRange(), liveRange });
    const before = song;
    expect(cursor.next()?.step).toBe(0);
    song = changeMeter(song, { signature: '3/4', division: 4 })!;
    for (let i = 1; i < 16; i++) {
      const next = cursor.next()!;
      expect(next.score).toBe(before);
      expect(next.step).toBe(i);
    }
    for (let i = 12; i < 24; i++) {
      const next = cursor.next()!;
      expect(next.score).toBe(song);
      expect(next.step).toBe(i);
    }
    expect(cursor.next()).toMatchObject({ step: 0, repeat: true });
  });
  it('독주와 선택 구간을 바꿀 때 구간 안의 위치를 유지한다', () => {
    const song = newSong(-1);
    let start = 0;
    const liveRange = () => ({
      start,
      end: start + 16,
      solo: start ? ('melody' as const) : undefined,
    });
    const cursor = playbackCursor(() => song, { ...liveRange(), liveRange });
    expect(cursor.next()?.step).toBe(0);
    start = 32;
    expect(cursor.next()).toMatchObject({ step: 33, window: { solo: 'melody' } });
    start = 0;
    expect(cursor.next()).toMatchObject({ step: 2, window: { solo: undefined } });
  });
  it('실시간 독주 범위를 먼저 읽고 합성음에서 녹음으로 바뀌는 첫 음까지 미리 준비한다', async () => {
    const fetch = vi.fn(async () => new Response(new ArrayBuffer(1)));
    vi.stubGlobal('fetch', fetch);
    const song = newSong(-1, 1);
    song.bpm = 120;
    song.parts[0].instrument = 'pluck';
    song.parts[0].melody.fill(69);
    song.parts[0].harmony = { chords: ['C'], bass: true };
    song.parts[0].bassInstrument = 'cello';
    const live: PlaybackRange = { start: 0, end: 2, solo: 'melody', requireSamples: true };
    await engine.play(() => song, vi.fn(), { ...live, solo: 'bass', liveRange: () => live });
    expect(fetch).not.toHaveBeenCalled();
    expect(played.mock.calls).toEqual([[0.05, 440]]);

    const next = { ...live, solo: 'bass' as const };
    expect(await engine.prepareAudition(song, next)).toBe(true);
    expect(fetch).toHaveBeenCalledExactlyOnceWith('./samples/cello-C1.mp3');
    live.solo = 'bass';
    await vi.advanceTimersByTimeAsync(230);
    expect(sampled.mock.calls).toEqual([[0.3, 0]]);
    expect(played).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it('새 요청이나 정지 이후 도착한 늦은 준비 결과와 오류는 무시한다', async () => {
    const warn = vi.fn();
    engine = new AudioEngine(warn);
    const song = silence();
    song.instrument = 'pluck';
    song.melody[0] = 69;
    const range = { start: 0, end: 4, requireSamples: true };
    await engine.play(() => song, vi.fn(), range);
    let finish!: (response: Response) => void;
    const pending = new Promise<Response>((resolve) => (finish = resolve));
    const fetch = vi.fn(() => pending);
    vi.stubGlobal('fetch', fetch);
    const old = engine.prepareAudition({ ...song, instrument: 'harp' }, range);
    expect(await engine.prepareAudition(song, range)).toBe(true);
    const latest = engine.prepareAudition({ ...song, instrument: 'violin' }, range);
    engine.stop();
    finish(new Response(null, { status: 404 }));
    expect(await old).toBe(false);
    expect(await latest).toBe(false);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(warn).not.toHaveBeenCalled();
    expect(sampled).not.toHaveBeenCalled();
  });
  it('녹음 누락 시 악기 비교만 중단하며 일반 재생에서는 대체음을 유지한다', async () => {
    const warn = vi.fn();
    engine = new AudioEngine(warn);
    vi.stubGlobal('fetch', async () => new Response(null, { status: 404 }));
    const project = silence();
    project.instrument = 'trumpet';
    project.melody[0] = 69;
    const range = { start: 0, end: 4, requireSamples: true };
    expect(await engine.play(() => project, vi.fn(), range)).toBe(false);
    expect(played).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('녹음'));
    expect(await engine.play(() => project, vi.fn(), { ...range, requireSamples: false })).toBe(
      true,
    );
    expect(played).toHaveBeenCalled();
    expect(warn).toHaveBeenLastCalledWith(expect.stringContaining('건반'));
  });
  it('중간으로 이동한 전체 곡 반복은 마지막 마디 다음에 첫 마디로 돌아간다', async () => {
    const onStep = vi.fn();
    await engine.play(silence, onStep, { start: 16, end: 32, loop: true, loopStart: 0 });
    await vi.advanceTimersByTimeAsync(2300);
    expect(onStep.mock.calls.slice(0, 18).map(([step]) => step)).toEqual([
      ...Array.from({ length: 16 }, (_, index) => index + 16),
      0,
      1,
    ]);
  });
  it('구간별 음량을 바꿔도 재생 위치가 이어지고 드럼 세 소리의 게인이 함께 움직인다', async () => {
    const song = newSong(-1);
    song.bpm = 120;
    const onStep = vi.fn();
    await engine.play(() => song, onStep, { start: 16, end: 32, loop: true, liveMix: true });
    await vi.advanceTimersByTimeAsync(500);
    engine.setSectionVolume(0, 'drums', 0.25);
    expect(gainTarget).toHaveBeenCalledTimes(3);
    expect(gainTarget).toHaveBeenCalledWith(0.25, 0.5, 0.01);
    await vi.advanceTimersByTimeAsync(2300);
    expect(onStep.mock.calls.slice(0, 17).map(([step]) => step)).toEqual([
      ...Array.from({ length: 16 }, (_, i) => i + 16),
      16,
    ]);
  });
  it('오디오 초기화 도중 정지하면 재생이 되살아나지 않는다', async () => {
    const onEnd = vi.fn(),
      onStep = vi.fn();
    const pending = engine.play(silence, onStep, { start: 0, end: 16, loop: false }, onEnd);
    engine.stop();
    expect(await pending).toBe(false);
    await vi.advanceTimersByTimeAsync(3000);
    expect(onStep).not.toHaveBeenCalled();
    expect(onEnd).not.toHaveBeenCalled();
  });
  it('브라우저 지연으로 소리를 건너뛰면 완전히 들었다고 판정하지 않는다', async () => {
    const onEnd = vi.fn();
    await engine.play(silence, vi.fn(), { start: 0, end: 16, loop: false }, onEnd);
    clockOffset = 4;
    await vi.advanceTimersByTimeAsync(100);
    expect(onEnd).toHaveBeenCalledExactlyOnceWith(false);
  });
  it('느린 곡에서 예약 범위보다 긴 간격을 건너뛰면 다음 반복의 위치와 청취 판정을 유지한다', async () => {
    const project = silence();
    project.bpm = 60;
    const onStep = vi.fn();
    const onLoopHeard = vi.fn();
    await engine.play(() => project, onStep, { start: 0, end: 4, onLoopHeard });
    clockOffset = 1.06;
    await vi.advanceTimersByTimeAsync(280);
    expect(onStep.mock.calls.flat()).toEqual([0, 1]);
    expect(onLoopHeard).toHaveBeenCalledExactlyOnceWith(false);
  });
});
