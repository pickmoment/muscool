import { describe, expect, it } from 'vitest';
import {
  assessRhythm,
  buildPracticePlan,
  calibrationFromTaps,
  defaultRhythmProfile,
  matchRhythm,
  normalizeInputTimestamp,
  parseRhythmHistory,
  parseRhythmProfile,
  practiceFrame,
  quantizeTaps,
  rhythmProject,
} from './rhythmPractice';
import type { RhythmSummary } from './rhythmPractice';

describe('박·리듬 훈련 시간표', () => {
  it('준비 네 박 뒤에 열여섯 박을 연속 연습한다', () => {
    const p = buildPracticePlan('pulse', 120);
    expect(p.responseStartMs).toBe(2000);
    expect(p.targetsMs).toHaveLength(16);
    expect(p.targetsMs[15]).toBe(7500);
    expect(p.responseEndMs).toBe(10000);
    expect(p.clicks).toHaveLength(20);
    expect(p.reference).toEqual([]);
    expect(practiceFrame(p, 2000)).toEqual({ phase: 'response', beat: 1, progress: 0 });
    expect(practiceFrame(p, 9999).beat).toBe(16);
    expect(practiceFrame(p, 10000).phase).toBe('settling');
  });
  it('한 마디 듣기와 재현 사이에 다시 네 박을 준비하고 정답 소리는 답할 때 울리지 않는다', () => {
    const p = buildPracticePlan('reproduce', 120, 'little-rest');
    expect(p.responseStartMs).toBe(6000);
    expect(p.targetsMs).toEqual([0, 750, 1000, 1500]);
    expect(p.reference).toEqual([2000, 2750, 3000, 3500]);
    expect(p.clicks).toHaveLength(16);
    expect(practiceFrame(p, -1).phase).toBe('ready');
    expect(practiceFrame(p, 0).phase).toBe('count-in');
    expect(practiceFrame(p, 2000).phase).toBe('reference');
    expect(practiceFrame(p, 4000).phase).toBe('recall-count-in');
    expect(practiceFrame(p, 6000).phase).toBe('response');
  });
  it('보정은 80 BPM과 12번의 입력을 사용한다', () => {
    const p = buildPracticePlan('calibration', 120);
    expect(p.bpm).toBe(80);
    expect(p.targetsMs).toHaveLength(12);
    expect(p.clicks).toHaveLength(16);
  });
  it.each([0, 59, 121, 90.5, Infinity])('허용되지 않은 빠르기를 거부한다: %s', (bpm) =>
    expect(() => buildPracticePlan('pulse', bpm)).toThrow(),
  );
  it('없는 리듬 ID를 거부한다', () =>
    expect(() => buildPracticePlan('reproduce', 90, 'unknown')).toThrow());
});
describe('입력과 목표의 일대일 대응', () => {
  it('한 입력을 여러 박에 중복 인정하지 않는다', () => {
    const a = matchRhythm([0, 100], [50], 60);
    expect(a.matches).toHaveLength(1);
    expect(a.missed).toHaveLength(1);
  });
  it('가장 가까운 입력부터 고르는 방식으로 빠뜨릴 수 있는 박도 순서에 맞게 연결한다', () => {
    expect(matchRhythm([0, 100], [-50, 40], 60).matches.map((m) => m.errorMs)).toEqual([-50, -60]);
  });
  it('연타를 해도 맞춘 박 수는 늘지 않고 추가 입력으로 표시한다', () => {
    const a = matchRhythm([0, 500], [-30, 0, 30, 500, 540], 100);
    expect(a.matches).toHaveLength(2);
    expect(a.extra).toHaveLength(3);
    expect(a.matches.map((m) => m.errorMs)).toEqual([0, 0]);
  });
  it('입력 순서를 정리하되 원래 입력 번호를 보존한다', () => {
    expect(matchRhythm([0, 500], [500, 0], 60).matches.map((m) => m.tapIndex)).toEqual([1, 0]);
  });
  it('입력이 없으면 모두 놓침으로 처리하고 시점 통계는 숫자를 꾸며내지 않는다', () => {
    const r = assessRhythm(buildPracticePlan('pulse', 90), [], 0);
    expect(r.missed).toHaveLength(16);
    expect(r.averageAbsoluteMs).toBeNull();
    expect(r.spreadMs).toBeNull();
    expect(r.steps).toEqual([]);
  });
  it('빠름·늦음·가운데 입력을 부호와 60ms 기준으로 분리한다', () => {
    const r = assessRhythm(buildPracticePlan('reproduce', 120), [-90, 500, 1100, 1510], 0);
    expect([r.early, r.onTime, r.late]).toEqual([1, 2, 1]);
    expect(r.averageErrorMs).toBe(5);
    expect(r.averageAbsoluteMs).toBe(50);
  });
  it('선택한 보정값을 한 번 빼서 시점 차이를 비교한다', () => {
    const p = buildPracticePlan('pulse', 90),
      taps = p.targetsMs.map((t) => t + 200);
    expect(assessRhythm(p, taps, 0).matches).toHaveLength(0);
    const r = assessRhythm(p, taps, 200);
    expect(r.matches).toHaveLength(16);
    expect(r.averageAbsoluteMs).toBe(0);
  });
});
describe('개인·기기 입력 시점 보정', () => {
  it('처음 네 번은 제외하고 다음 여덟 번의 중앙값과 흔들림으로 추정한다', () => {
    const p = buildPracticePlan('calibration', 80),
      errors = [200, -100, 180, -50, 75, 80, 85, 80, 75, 85, 80, 80];
    const c = calibrationFromTaps(
      p,
      p.targetsMs.map((t, i) => t + errors[i]),
    );
    expect(c.reliable).toBe(true);
    expect(c.samples).toBe(8);
    expect(c.offsetMs).toBe(80);
    expect(c.spreadMs).toBeLessThanOrEqual(5);
  });
  it('미리 누르는 입력의 음수 보정도 보존한다', () => {
    const p = buildPracticePlan('calibration', 80);
    expect(
      calibrationFromTaps(
        p,
        p.targetsMs.map((t) => t - 100),
      ).offsetMs,
    ).toBe(-100);
  });
  it('사용할 입력이 부족하거나 일관성이 없으면 적용하지 않는다', () => {
    const p = buildPracticePlan('calibration', 80);
    expect(calibrationFromTaps(p, p.targetsMs.slice(0, 9)).reliable).toBe(false);
    const errors = [0, 0, 0, 0, -180, 170, -150, 140, -100, 120, -170, 180];
    expect(
      calibrationFromTaps(
        p,
        p.targetsMs.map((t, i) => t + errors[i]),
      ).reliable,
    ).toBe(false);
  });
  it('측정 중 추가 입력이 많으면 과도한 연타로 보정을 얻을 수 없다', () => {
    const p = buildPracticePlan('calibration', 80);
    expect(calibrationFromTaps(p, [...p.targetsMs, 100, 200, 300]).reliable).toBe(false);
  });
});
describe('리듬을 작곡 재료로 가져오기', () => {
  it('16박의 전체 입력은 네 마디에 각각 대응한다', () => {
    const p = buildPracticePlan('pulse', 120),
      r = assessRhythm(p, p.targetsMs, 0),
      project = rhythmProject(r);
    expect(project.bpm).toBe(120);
    expect(project.arrangement).toBeNull();
    expect(project.drums.kick.flatMap((on, i) => (on ? [i] : []))).toEqual(
      Array.from({ length: 16 }, (_, i) => i * 4),
    );
    expect(project.drums.snare.some(Boolean)).toBe(false);
    expect(project.melody.some((n) => n !== null)).toBe(false);
  });
  it('따라 친 한 마디는 네 번 복사하고 같은 칸의 입력은 합친다', () => {
    const p = buildPracticePlan('reproduce', 120, 'little-rest'),
      r = assessRhythm(p, [...p.targetsMs, 5], 0),
      project = rhythmProject(r);
    expect(r.steps).toEqual([0, 6, 8, 12]);
    expect(project.drums.kick.filter(Boolean)).toHaveLength(16);
    expect(project.drums.kick[22]).toBe(true);
    expect(project.drums.hat.some(Boolean)).toBe(false);
  });
  it('구간 밖 입력은 제외하고 유효한 첫 박의 이른 입력은 첫 칸으로 정리한다', () => {
    expect(quantizeTaps([-500, -100, 0, 5, 500, 1990, 2200], 120, 'reproduce')).toEqual([0, 4]);
  });
});
describe('훈련 설정과 기록', () => {
  it('키보드와 화면 보정을 따로 보존한다', () => {
    const p = defaultRhythmProfile();
    p.input = 'keyboard';
    p.calibrations.keyboard = { offsetMs: 80, spreadMs: 8, samples: 8, savedAt: Date.now() };
    expect(parseRhythmProfile(JSON.parse(JSON.stringify(p)))).toEqual(p);
    expect(p.calibrations.pointer).toBeNull();
    expect(parseRhythmProfile(undefined).bpm).toBe(90);
  });
  it.each([
    { bpm: 0 },
    { input: 'microphone' },
    { version: 2 },
    { calibrations: { pointer: { offsetMs: 999 }, keyboard: null } },
  ])('손상된 설정을 거부한다: %j', (invalid) =>
    expect(() => parseRhythmProfile({ ...defaultRhythmProfile(), ...invalid })).toThrow(),
  );
  it('검증된 최근 기록 스무 개만 유지한다', () => {
    const item: RhythmSummary = {
      id: 'test',
      kind: 'pulse',
      bpm: 90,
      date: 0,
      matched: 16,
      total: 16,
      extra: 0,
      averageAbsoluteMs: 12,
      calibrated: true,
    };
    const history = parseRhythmHistory([
      null,
      { ...item, matched: 99 },
      ...Array.from({ length: 22 }, (_, i) => ({ ...item, id: String(i) })),
    ]);
    expect(history).toHaveLength(20);
    expect(history[0].id).toBe('2');
  });
  it('epoch·상대 이벤트 타임스탬프를 같은 performance 시계로 정규화한다', () => {
    expect(normalizeInputTimestamp(100, 105, 100000)).toBe(100);
    expect(normalizeInputTimestamp(100100, 105, 100000)).toBe(100);
    expect(normalizeInputTimestamp(NaN, 105, 100000)).toBe(105);
  });
});
