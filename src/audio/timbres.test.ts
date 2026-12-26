import { describe, expect, it, vi } from 'vitest';
import { catalog, instrumentIds } from '../music/instruments';
import { note } from './timbres';

function synth() {
  const param = () => ({
    value: 1,
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
  });
  const createGain = vi.fn(() => ({ gain: param(), connect: vi.fn() }));
  const createOscillator = vi.fn(() => ({
    frequency: param(),
    detune: param(),
    setPeriodicWave: vi.fn(),
    connect: vi.fn(),
    start: vi.fn(),
    stop: vi.fn(),
  }));
  const createPeriodicWave = vi.fn((_real: Float32Array, imag: Float32Array) => imag);
  const ctx = {
    sampleRate: 44100,
    createPeriodicWave,
    createGain,
    createOscillator,
  } as unknown as BaseAudioContext;
  return { ctx, createGain, createOscillator, createPeriodicWave };
}
const out = {} as AudioNode;

describe('합성 악기', () => {
  it('808은 앞 음에서 글라이드하고 드라이브에 따라 홀수 배음이 커진다', () => {
    const { ctx, createOscillator, createPeriodicWave } = synth();
    for (const drive of [0, 100])
      note(ctx, out, 45, 1, 0.6, 'bass808', 0.8, 80, true, {
        drive,
        glide: 120,
        decay: 1200,
        from: 33,
      });
    const pitch = createOscillator.mock.results[0].value.frequency;
    expect(pitch.setValueAtTime).toHaveBeenCalledWith(55, 1);
    expect(pitch.exponentialRampToValueAtTime).toHaveBeenCalledWith(110, 1.12);
    const [[, clean], [, driven]] = createPeriodicWave.mock.calls;
    expect(clean[3] ?? 0).toBe(0);
    expect(driven[3]).toBeGreaterThan(0.2);
  });
  it('명상 반주의 패드는 천천히 시작하고 다음 마디까지 부드럽게 이어진다', () => {
    const { ctx, createGain, createOscillator } = synth();
    note(ctx, out, 60, 0, 0.2, 'pad', 3.75, 70, 'meditation');
    const gain = createGain.mock.results[0].value.gain;
    expect(gain.linearRampToValueAtTime.mock.calls[0][1]).toBeGreaterThan(0.4);
    expect(createOscillator.mock.results[0].value.stop.mock.calls[0][0]).toBeGreaterThan(4.5);
    expect(gain.linearRampToValueAtTime.mock.lastCall![0]).toBe(0);
  });
  it('모든 음색의 배음 에너지와 발음 시작·종료를 일정한 범위로 유지한다', () => {
    const { ctx, createGain, createOscillator, createPeriodicWave } = synth();
    for (const id of instrumentIds) {
      expect(catalog[id].program).toBeGreaterThanOrEqual(0);
      expect(catalog[id].program).toBeLessThan(128);
      for (const [duration, velocity] of [
        [0.03, 35],
        [1, 100],
      ]) {
        const gainIndex = createGain.mock.calls.length;
        const oscIndex = createOscillator.mock.calls.length;
        note(ctx, out, 69, 1, 0.75, id, duration, velocity);
        const wave = createPeriodicWave.mock.lastCall![1];
        expect(wave[0]).toBe(0);
        expect(Math.hypot(...wave)).toBeCloseTo(1);
        const gain = createGain.mock.results[gainIndex].value.gain;
        expect(gain.value).toBe(0);
        const [endLevel, endTime] = gain.linearRampToValueAtTime.mock.lastCall!;
        expect(endLevel).toBe(0);
        expect(endTime).toBeGreaterThan(1 + duration);
        expect(endTime).toBeLessThan(1 + duration + 0.25);
        const sources = createOscillator.mock.results.slice(oscIndex);
        expect(sources[0].value.frequency.value).toBe(440);
        for (const { value } of sources) {
          expect(value.start).toHaveBeenCalledExactlyOnceWith(1);
          expect(value.stop.mock.calls[0][0]).toBeLessThanOrEqual(endTime);
        }
      }
    }
  });

  it('같은 세기의 음은 파형을 공유하고 음량과 무관하게 강한 음의 배음이 밝다', () => {
    const { ctx, createPeriodicWave } = synth();
    note(ctx, out, 60, 0, 0.2, 'piano', 0.5, 48);
    note(ctx, out, 72, 1, 0.9, 'piano', 0.2, 48);
    note(ctx, out, 60, 2, 0.2, 'piano', 0.5, 110);
    expect(createPeriodicWave).toHaveBeenCalledTimes(2);
    const [[, soft], [, loud]] = createPeriodicWave.mock.calls;
    expect(loud[4] / loud[1]).toBeGreaterThan(soft[4] / soft[1]);
  });

  it('반주에서는 중심음을 유지하며 겹친 음과 비브라토의 흔들림을 줄인다', () => {
    const play = (id: 'strings' | 'cello', backing: boolean) => {
      const { ctx, createGain, createOscillator } = synth();
      note(ctx, out, 60, 0, 0.5, id, 1, 80, backing);
      const modulation = createGain.mock.results[1].value.gain;
      return {
        pitch: createOscillator.mock.results[0].value.frequency.value,
        depth:
          id === 'strings' ? modulation.value : modulation.linearRampToValueAtTime.mock.calls[0][0],
      };
    };
    for (const id of ['strings', 'cello'] as const) {
      const melody = play(id, false);
      const backing = play(id, true);
      expect(backing.pitch).toBe(melody.pitch);
      expect(backing.depth).toBeGreaterThan(0);
      expect(backing.depth).toBeLessThan(melody.depth);
    }
  });
});
