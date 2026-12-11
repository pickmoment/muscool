import { describe, expect, it } from 'vitest';
import { completedLessonCount, lessons, lessonUnits } from './lessons';
import { lessonExample, lessonRange } from './examples';
import { getSection, playbackFrame, playbackLength } from '../music/arrangement';
import { backingNotes, CHORDS } from '../music/chords';
import { parseProject } from '../music/model';
import type { Project } from '../music/model';
const positions = (row: boolean[]) => row.slice(0, 16).flatMap((on, i) => (on ? [i] : []));
const notes = (p: Project, bar = 0) =>
  p.melody.slice(bar * 16, (bar + 1) * 16).filter((n) => n !== null);
function audibleEvents(p: Project, end: number, arranged: boolean) {
  return Array.from({ length: end }, (_, i) => {
    const frame = playbackFrame(p, i, arranged)!;
    const s = frame.section,
      backing = backingNotes(s.harmony, frame.step);
    return [
      p.bpm,
      ...Object.values(s.drums).map((r) => (r[frame.step] ? s.volumes.drums : 0)),
      s.melody[frame.step] !== null ? [s.melody[frame.step], s.instrument, s.volumes.melody] : null,
      backing ? [backing.chord, s.volumes.chords, backing.bass, s.volumes.bass] : null,
    ];
  });
}
describe('24개 수업의 구성과 호환', () => {
  it('여섯 단원에 네 수업씩 있으며 기존 수업 ID를 보존한다', () => {
    expect(lessonUnits).toHaveLength(6);
    expect(lessons).toHaveLength(24);
    expect(new Set(lessons.map((l) => l.id)).size).toBe(24);
    lessonUnits.forEach((unit) => {
      expect(unit.lessons).toHaveLength(4);
      expect(lessons.filter((l) => l.unit === unit.id).map((l) => l.number)).toEqual([
        '01',
        '02',
        '03',
        '04',
      ]);
    });
    for (const id of ['pulse', 'backbeat', 'space', 'contour', 'motif', 'home'])
      expect(lessons.some((l) => l.id === id)).toBe(true);
    expect(completedLessonCount(['pulse', 'pulse', 'home', 'removed-id'])).toBe(2);
  });
  for (const lesson of lessons) {
    it(`${lesson.id}: 학습·실습 내용이 있고 실제 청취 범위 안의 A/B 소리가 다르다`, () => {
      expect(lesson.objective.length).toBeGreaterThan(10);
      expect(lesson.principle).toHaveLength(2);
      expect(lesson.principle.every((p) => p.length > 40)).toBe(true);
      expect(lesson.prediction).toBeTruthy();
      expect(lesson.misconception).toBeTruthy();
      expect(lesson.choices[lesson.answer]).toBeTruthy();
      expect(lesson.exercise.steps).toHaveLength(3);
      expect(lesson.exercise.settings[0]).not.toBe(lesson.exercise.settings[1]);
      const a = lessonExample(lesson.id, 'a'),
        b = lessonExample(lesson.id, 'b');
      const range = lessonRange(lesson);
      expect(range.loop).toBe(false);
      expect(range.end).toBeLessThanOrEqual(playbackLength(a, range.arrangement));
      expect(parseProject(a)).toEqual(a);
      expect(parseProject(b)).toEqual(b);
      expect(audibleEvents(a, range.end, range.arrangement)).not.toEqual(
        audibleEvents(b, range.end, range.arrangement),
      );
      const independent = lessonExample(lesson.id, 'b');
      b.drums.kick[0] = !b.drums.kick[0];
      expect(independent.drums.kick[0]).not.toBe(b.drums.kick[0]);
    });
  }
  it('알 수 없는 수업은 무음 예시를 조용히 만들지 않는다', () => {
    expect(() => lessonExample('missing', 'a')).toThrow();
  });
});
describe('설명에서 약속한 소리의 차이', () => {
  const pair = (id: string) => [lessonExample(id, 'a'), lessonExample(id, 'b')];
  it('템포와 분할은 서로 다른 요소로 비교한다', () => {
    const [a, b] = pair('tempo');
    expect([a.bpm, b.bpm]).toEqual([72, 108]);
    expect(a.drums).toEqual(b.drums);
    const [c, d] = pair('subdivision');
    expect(c.bpm).toBe(d.bpm);
    expect(c.drums.kick).toEqual(d.drums.kick);
    expect([positions(c.drums.hat).length, positions(d.drums.hat).length]).toEqual([4, 8]);
  });
  it('당김은 킥 하나만 반 박 앞당기고 나머지 박의 기준을 유지한다', () => {
    const [a, b] = pair('syncopation');
    expect(positions(a.drums.kick)).toEqual([0, 8]);
    expect(positions(b.drums.kick)).toEqual([0, 6]);
    expect(a.drums.hat).toEqual(b.drums.hat);
    expect(a.drums.snare).toEqual(b.drums.snare);
  });
  it('리듬 끝 변형은 둘째 마디에, 레이어 추가는 하이햇에만 생긴다', () => {
    const [a, b] = pair('rhythm-variation');
    expect(a.drums.kick.slice(0, 16)).toEqual(b.drums.kick.slice(0, 16));
    expect(b.drums.kick.slice(16, 32).filter(Boolean)).toHaveLength(3);
    expect(a.drums.hat).toEqual(b.drums.hat);
    const [c, d] = pair('rhythm-layers');
    expect(c.drums.hat.some(Boolean)).toBe(false);
    expect(d.drums.hat.slice(0, 16).filter(Boolean)).toHaveLength(8);
    expect(c.drums.kick).toEqual(d.drums.kick);
    expect(c.drums.snare).toEqual(d.drums.snare);
  });
  it('선율의 이웃 이동과 도약, 두 마디의 반복·응답을 구별한다', () => {
    const [a, b] = pair('steps-leaps');
    expect(notes(a)).toEqual([60, 62, 64, 62]);
    expect(notes(b)).toEqual([60, 67, 60, 72]);
    const [c, d] = pair('repetition-contrast');
    expect(notes(c, 0)).toEqual(notes(c, 1));
    expect(notes(d, 0)).not.toEqual(notes(d, 1));
    expect(c.drums).toEqual(d.drums);
    const [e, f] = pair('question-answer');
    expect(notes(e, 1)).toEqual([67, 64, 62, 62]);
    expect(notes(f, 1)).toEqual([67, 64, 62, 60]);
  });
  it('화음의 구성·장단 차이·진행·베이스를 독립적으로 구별한다', () => {
    const [a, b] = pair('chord-tones');
    expect(a.melody).toEqual(b.melody);
    expect(a.harmony.chords.every((c) => c === null)).toBe(true);
    expect(b.harmony.chords.every((c) => c === 'C')).toBe(true);
    expect(CHORDS.C.notes.filter((n) => !CHORDS.Cm.notes.some((m) => n === Number(m)))).toEqual([
      52,
    ]);
    const [major, minor] = pair('major-minor');
    expect(major.harmony.chords[0]).toBe('C');
    expect(minor.harmony.chords[0]).toBe('Cm');
    const [same, progression] = pair('chord-progression');
    expect(same.harmony.chords).toEqual(['C', 'C', 'C', 'C']);
    expect(progression.harmony.chords).toEqual(['C', 'G', 'C', 'G']);
    const [c, d] = pair('bass-role');
    expect(c.harmony.chords).toEqual(d.harmony.chords);
    expect(c.harmony.bass).toBe(false);
    expect(backingNotes(d.harmony, 0)?.bass).toBe(36);
    expect(backingNotes(d.harmony, 16)?.bass).toBe(43);
  });
  it('A–A와 A–B는 다섯째 마디부터 달라지며 128스텝 끝까지 재생한다', () => {
    const [a, b] = pair('sections');
    expect(a.arrangement!.order).toEqual(['A', 'A']);
    expect(b.arrangement!.order).toEqual(['A', 'B']);
    expect(audibleEvents(a, 64, true)).toEqual(audibleEvents(b, 64, true));
    expect(audibleEvents(a, 128, true)).not.toEqual(audibleEvents(b, 128, true));
    expect(playbackFrame(b, 127, true)).not.toBeNull();
    expect(playbackFrame(b, 128, true)).toBeNull();
  });
  it('도입과 마무리에서만 소리를 덜고 최종 수업은 마지막 코드·끝음을 바꾼다', () => {
    const [a, b] = pair('intro-ending');
    expect(a.harmony.chords[0]).toBe('C');
    expect(b.harmony.chords[0]).toBeNull();
    expect(getSection(b, 'B').drums.hat.slice(48).some(Boolean)).toBe(false);
    expect(getSection(b, 'B').drums.snare.slice(48).some(Boolean)).toBe(false);
    expect(getSection(b, 'B').drums.kick.slice(48).filter(Boolean)).toHaveLength(2);
    const [c, d] = pair('complete-piece');
    expect(getSection(c, 'B').harmony.chords[3]).toBe('G');
    expect(getSection(d, 'B').harmony.chords[3]).toBe('C');
    expect(getSection(c, 'B').melody[60]).toBe(62);
    expect(getSection(d, 'B').melody[60]).toBe(60);
    expect(getSection(c, 'A')).toEqual(getSection(d, 'A'));
  });
  it('음색 변경은 음을, 멜로디 추가는 반주를 유지한다', () => {
    const [a, b] = pair('timbre');
    expect(a.melody).toEqual(b.melody);
    expect([a.instrument, b.instrument]).toEqual(['soft', 'bell']);
    const [c, d] = pair('part-roles');
    expect(c.melody.every((n) => n === null)).toBe(true);
    expect(notes(d)).toHaveLength(4);
    expect(c.drums).toEqual(d.drums);
    expect(c.harmony).toEqual(d.harmony);
  });
  it('균형 실험은 밀도와 음량을 함께 줄이되 선율은 유지한다', () => {
    const [a, b] = pair('balance');
    expect(a.melody).toEqual(b.melody);
    expect(a.harmony).toEqual(b.harmony);
    expect([positions(a.drums.hat).length, positions(b.drums.hat).length]).toEqual([16, 8]);
    expect(b.volumes.drums).toBeLessThan(a.volumes.drums);
  });
});
