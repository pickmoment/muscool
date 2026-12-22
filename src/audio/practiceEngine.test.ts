import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { outputAudioTime, PracticeEngine } from './practiceEngine';

describe('출력 시계와 입력 시계 연결', () => {
  it('getOutputTimestamp를 우선 사용해 실제 출력 프레임에 이벤트 시각을 연결한다', () => {
    expect(
      outputAudioTime(
        {
          currentTime: 100.25,
          baseLatency: 0.02,
          outputLatency: 0.2,
          getOutputTimestamp: () => ({ contextTime: 100, performanceTime: 200000 }),
        },
        200080,
        200100,
      ),
    ).toBeCloseTo(100.08);
  });
  it('출력 타임스탬프가 없으면 보고된 기본·출력 지연을 반영한다', () => {
    expect(
      outputAudioTime({ currentTime: 10, baseLatency: 0.02, outputLatency: 0.08 }, 1000, 1000),
    ).toBeCloseTo(9.9);
    expect(
      outputAudioTime({ currentTime: 10, baseLatency: 0.02, outputLatency: 0.08 }, 1010, 1000),
    ).toBeCloseTo(9.91);
  });
  it('유효하지 않은 초기 타임스탬프는 대체 시계로 처리한다', () => {
    expect(
      outputAudioTime(
        {
          currentTime: 10,
          baseLatency: 0.1,
          getOutputTimestamp: () => ({ contextTime: NaN, performanceTime: 0 }),
        },
        1000,
        1000,
      ),
    ).toBeCloseTo(9.9);
  });
});
let gap = 0,
  initialState = 'running',
  context: MockContext;
const oscillators: { start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn> }[] = [];
class MockContext {
  state = initialState;
  baseLatency = 0;
  destination = {};
  constructor() {
    context = this;
  }
  get currentTime() {
    return (Date.now() + gap) / 1000;
  }
  createGain() {
    return {
      gain: {
        value: 0,
        setValueAtTime: vi.fn(),
        linearRampToValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
        setTargetAtTime: vi.fn(),
      },
      connect: vi.fn(),
      disconnect: vi.fn(),
    };
  }
  createWaveShaper() {
    return { curve: null, connect: vi.fn() };
  }
  createOscillator() {
    const osc = {
      type: 'sine',
      frequency: { value: 0, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
      start: vi.fn(),
      stop: vi.fn(),
      connect: vi.fn(),
    };
    oscillators.push(osc);
    return osc;
  }
  async resume() {
    this.state = 'running';
  }
  async close() {
    this.state = 'closed';
  }
}
describe('훈련 오디오의 예약·종료·중단', () => {
  let engine: PracticeEngine;
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
    gap = 0;
    initialState = 'running';
    oscillators.length = 0;
    vi.stubGlobal('AudioContext', MockContext);
    vi.stubGlobal('performance', { now: () => Date.now() + gap, timeOrigin: 0 });
    vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) =>
      setTimeout(() => fn(Date.now()), 16),
    );
    vi.stubGlobal('cancelAnimationFrame', clearTimeout);
    engine = new PracticeEngine();
  });
  afterEach(() => {
    engine.dispose();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const callbacks = () => ({
    onStart: vi.fn(),
    onFrame: vi.fn(),
    onFinish: vi.fn(),
    onInterrupted: vi.fn(),
  });
  it('박 소리를 UI 타이머 전에 오디오 시계에 전부 예약하고 끝난 뒤 한 번 완료한다', async () => {
    const cb = callbacks();
    await engine.start('pulse', 120, 'walk', cb);
    expect(oscillators).toHaveLength(20);
    expect(oscillators[0].start).toHaveBeenCalledWith(0.15);
    expect(oscillators[19].start).toHaveBeenCalledWith(9.65);
    await vi.advanceTimersByTimeAsync(9000);
    expect(cb.onFinish).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2000);
    expect(cb.onFinish).toHaveBeenCalledTimes(1);
    expect(cb.onInterrupted).not.toHaveBeenCalled();
  });
  it('기준 리듬은 듣기 구간에만 예약한다', async () => {
    await engine.start('reproduce', 120, 'little-rest', callbacks());
    expect(oscillators).toHaveLength(20);
    expect(oscillators.slice(16).map((o) => o.start.mock.calls[0][0])).toEqual([
      2.15, 2.9, 3.15, 3.65,
    ]);
  });
  it('입력 타임스탬프를 시작 시점에 대한 밀리초로 반환한다', async () => {
    await engine.start('pulse', 120, 'walk', callbacks());
    await vi.advanceTimersByTimeAsync(2500);
    expect(engine.tapTime(2500)).toBeCloseTo(2350);
  });
  it('중간 정지에는 완료 콜백을 보내지 않는다', async () => {
    const cb = callbacks();
    await engine.start('pulse', 120, 'walk', cb);
    engine.stop();
    await vi.advanceTimersByTimeAsync(12000);
    expect(cb.onFinish).not.toHaveBeenCalled();
    expect(engine.tapTime(1000)).toBeNull();
  });
  it('시작을 기다리는 동안 취소해도 재생이 되살아나지 않는다', async () => {
    initialState = 'suspended';
    const cb = callbacks(),
      pending = engine.start('pulse', 120, 'walk', cb);
    engine.stop();
    expect(await pending).toBe(false);
    expect(oscillators).toHaveLength(0);
    expect(cb.onStart).not.toHaveBeenCalled();
  });
  it('오디오가 멈추거나 프레임이 오래 지연되면 평가 없이 중단한다', async () => {
    const cb = callbacks();
    await engine.start('pulse', 120, 'walk', cb);
    context.state = 'suspended';
    await vi.advanceTimersByTimeAsync(32);
    expect(cb.onInterrupted).toHaveBeenCalledTimes(1);
    expect(cb.onFinish).not.toHaveBeenCalled();
    context.state = 'running';
    const next = callbacks();
    await engine.start('pulse', 120, 'walk', next);
    gap = 1000;
    await vi.advanceTimersByTimeAsync(32);
    expect(next.onInterrupted).toHaveBeenCalledTimes(1);
    expect(next.onFinish).not.toHaveBeenCalled();
  });
});
