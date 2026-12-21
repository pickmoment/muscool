import { describe, expect, it } from 'vitest';
import { analyzeProject, copyBar, createProject, melodyPreset, parseProject } from './model';
import { lessons } from '../content/lessons';
import { lessonExample } from '../content/examples';
describe('작품 데이터와 파일 검증', () => {
  it('4마디 데이터를 손실 없이 JSON으로 왕복한다', () => {
    const project = createProject();
    project.melody = melodyPreset();
    expect(parseProject(JSON.parse(JSON.stringify(project)))).toEqual(project);
    expect(analyzeProject(project)).toEqual({ hits: 48, notes: 16, pitches: 6 });
  });
  it.each([
    { bpm: 0 },
    { bpm: Infinity },
    { bpm: 96.5 },
    { melody: [60] },
    {
      drums: {
        kick: Array(64).fill('true'),
        snare: Array(64).fill(false),
        hat: Array(64).fill(false),
      },
    },
    { melody: Array(64).fill(61) },
    { volumes: { drums: 2, melody: 0.5 } },
    { instrument: 'unknown' },
    { version: 4 },
    { name: ' ' },
    { updatedAt: -1 },
  ])('지원하지 않는 입력을 거부한다: %j', (invalid) => {
    expect(() => parseProject({ ...createProject(), ...invalid })).toThrow();
  });
  it('불러온 객체와 원본은 서로 독립적이다', () => {
    const source = createProject();
    const parsed = parseProject(source);
    parsed.drums.kick[0] = false;
    expect(source.drums.kick[0]).toBe(true);
  });
  it('마디 복사는 선택한 요소만 복사하고 원본을 보존한다', () => {
    const source = createProject();
    source.melody = melodyPreset();
    source.drums.kick[19] = true;
    const result = copyBar(source, 1, 'rhythm');
    for (let bar = 0; bar < 4; bar++) expect(result.drums.kick[bar * 16 + 3]).toBe(true);
    expect(result.melody).toEqual(source.melody);
    expect(source.drums.kick[3]).toBe(false);
    expect(() => copyBar(source, 4, 'rhythm')).toThrow();
  });
  it('멜로디 복사는 음이 없는 칸도 함께 보존한다', () => {
    const source = createProject();
    source.melody[18] = 69;
    const result = copyBar(source, 1, 'melody');
    expect(result.drums).toEqual(source.drums);
    expect(result.melody.filter((n) => n === 69)).toHaveLength(4);
    expect(result.melody.filter((n) => n === null)).toHaveLength(60);
  });
});
describe('수업 콘텐츠', () => {
  it('모든 수업 예시를 유효한 작품으로 생성한다', () => {
    expect(new Set(lessons.map((l) => l.id)).size).toBe(24);
    lessons.forEach((l) => {
      expect(lessonExample(l.id, l.target)).toBeTruthy();
      expect(() => parseProject(lessonExample(l.id, 'a'))).not.toThrow();
      expect(() => parseProject(lessonExample(l.id, 'b'))).not.toThrow();
    });
  });
  it('청음 문제의 비교 예시가 설명과 일치한다', () => {
    expect(lessonExample('pulse', 'a').drums.kick.filter(Boolean)).toHaveLength(16);
    expect(lessonExample('pulse', 'b').drums.kick.filter(Boolean)).toHaveLength(8);
    expect(
      lessonExample('backbeat', 'b')
        .drums.snare.slice(0, 16)
        .flatMap((on, i) => (on ? [i] : [])),
    ).toEqual([4, 12]);
    expect(lessonExample('space', 'a').drums.hat.filter(Boolean).length).toBeGreaterThan(
      lessonExample('space', 'b').drums.hat.filter(Boolean).length,
    );
    expect(lessonExample('motif', 'b').melody[28]).toBe(69);
    expect(lessonExample('home', 'b').melody[12]).toBe(60);
  });
});
