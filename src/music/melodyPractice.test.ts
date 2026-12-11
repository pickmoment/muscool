import { describe, expect, it } from 'vitest';
import {
  createMelodyRound,
  describeContour,
  directions,
  melodyExample,
  PITCH_RANGES,
} from './melodyPractice';
import type { MelodyKind, PitchRange } from './melodyPractice';
import { parseProject } from './model';
function seeded(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}
describe('멜로디 감각 문제의 음악적 조건', () => {
  for (const range of ['three', 'five'] as PitchRange[]) {
    for (const kind of ['pitch', 'contour'] as MelodyKind[]) {
      it(`${kind}/${range}: 모든 문제에 동일한 길이·첫 음과 구별 가능한 정답이 하나 있다`, () => {
        for (let seed = 0; seed < 100; seed++) {
          const round = createMelodyRound(kind, range, seeded(seed));
          expect(round).toHaveLength(5);
          for (const question of round) {
            expect(question.notes).toHaveLength(kind === 'pitch' ? 2 : 4);
            expect(question.options).toHaveLength(3);
            expect(new Set(question.options.map((o) => directions(o.notes).join(','))).size).toBe(
              3,
            );
            const matches = question.options.filter(
              (o) => JSON.stringify(o.notes) === JSON.stringify(question.notes),
            );
            expect(matches).toHaveLength(1);
            expect(matches[0].id).toBe(question.answerId);
            for (const option of question.options) {
              expect(option.notes).toHaveLength(question.notes.length);
              expect(option.notes[0]).toBe(question.notes[0]);
              expect(option.notes.every((n) => PITCH_RANGES[range].includes(n))).toBe(true);
              expect(option.label).toBe(describeContour(option.notes));
            }
          }
          if (kind === 'pitch') {
            expect(round.filter((q) => q.answerId === 'up')).toHaveLength(2);
            expect(round.filter((q) => q.answerId === 'down')).toHaveLength(2);
            expect(round.filter((q) => q.answerId === 'same')).toHaveLength(1);
          } else {
            expect(new Set(round.map((q) => describeContour(q.notes))).size).toBe(5);
          }
        }
      });
    }
  }
  it('시작·끝음이 같아도 중간의 방향 변화와 같은 음을 구별한다', () => {
    expect(directions([64, 62, 67, 64])).toEqual(['down', 'up', 'down']);
    expect(directions([64, 67, 62, 64])).toEqual(['up', 'down', 'up']);
    expect(describeContour([60, 60])).toBe('같아요');
  });
  it('선택지 위치를 바꾸어도 정답 선율과 ID가 일치한다', () => {
    const ids = new Set(
      Array.from({ length: 20 }, (_, seed) => createMelodyRound('contour', 'five', seeded(seed)))
        .flat()
        .map((q) => q.answerId),
    );
    expect(ids).toEqual(new Set(['0', '1', '2']));
  });
  it('세 음에서 다섯 음으로 범위를 넓히면 솔·라까지 출제한다', () => {
    for (const kind of ['pitch', 'contour'] as MelodyKind[]) {
      const pitches = new Set(
        Array.from({ length: 20 }, (_, seed) => createMelodyRound(kind, 'five', seeded(seed)))
          .flat()
          .flatMap((q) => q.notes),
      );
      expect(pitches).toEqual(new Set([60, 62, 64, 67, 69]));
    }
  });
});
describe('훈련 예시를 공통 오디오 모델로 변환', () => {
  it('다른 파트가 섞이지 않는 고정 템포·음색의 예시로 만든다', () => {
    const input = [64, 62, 64, 67];
    const project = melodyExample(input);
    expect(project.bpm).toBe(90);
    expect(project.instrument).toBe('soft');
    expect(project.arrangement).toBeNull();
    expect(Object.values(project.drums).flat().some(Boolean)).toBe(false);
    expect(project.harmony).toEqual({ chords: [null, null, null, null], bass: false });
    expect(project.melody.filter((n) => n !== null)).toEqual(input);
    expect(input.map((_, i) => project.melody[i * 4])).toEqual(input);
    expect(parseProject(project)).toEqual(project);
    project.melody[0] = 69;
    expect(input[0]).toBe(64);
  });
});
