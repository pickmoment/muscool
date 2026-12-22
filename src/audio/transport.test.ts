import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AudioEngine } from './engine';
import { createProject } from '../music/model';
import { createArrangement } from '../music/arrangement';
import { newSong } from '../music/song';
let clockOffset = 0;
const gainTarget = vi.fn();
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
        cancelAndHoldAtTime: vi.fn(),
        linearRampToValueAtTime: vi.fn(),
        setTargetAtTime: gainTarget,
      },
      connect: vi.fn(),
      disconnect: vi.fn(),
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
});
