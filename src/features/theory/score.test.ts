import { describe, expect, it } from 'vitest';
import { catalog, courses, paths } from '../../content/theory';
import { sounds, stepSeconds } from '../../audio/score';
import { parseSong } from '../../music/song';
import { compile, normalize, pitches, rows, validExample } from './score';
import { reviewAt } from './progress';

it('네 단계 열 과정에서 고유한 100강과 추천 경로를 제공한다', () => {
  expect(courses).toHaveLength(10);
  expect(courses.every((c) => c.lessons.length === 10)).toBe(true);
  expect(new Set(catalog.map((l) => l.id)).size).toBe(100);
  expect(new Set(catalog.map((l) => l.title)).size).toBe(100);
  for (const [, ...ids] of paths)
    for (const id of ids) expect(catalog.some((l) => l.id === id)).toBe(true);
});
describe.each(catalog)('$id $title', (lesson) => {
  it('설명과 실험, 퀴즈와 창작 과제에 맞는 서로 다른 악보를 재생하고 내보낸다', () => {
    for (const text of [
      lesson.term,
      lesson.listen,
      lesson.explain,
      lesson.experiment,
      lesson.answer,
      lesson.question,
      lesson.distractor,
      lesson.why,
      lesson.mission,
    ])
      expect(text.trim()).toBeTruthy();
    expect(lesson.answer).not.toEqual(lesson.distractor);
    const rendered = [lesson.a, lesson.b].map((ex) => {
      expect(validExample(ex)).toBe(true);
      const { song, end, stride } = compile(ex);
      const copy = parseSong(JSON.parse(JSON.stringify(song)));
      const lines = rows(ex);
      expect(stepSeconds(copy) * stride).toBeCloseTo(60 / (ex.bpm ?? 96) / (ex.division ?? 1));
      const output = Array.from({ length: end }, (_, i) => sounds(copy, i));
      expect(output.flat().length).toBeGreaterThan(0);
      for (let i = 0; i < end; i += stride) {
        const expected = lines.flatMap((line) => pitches(line[i / stride] ?? '-'));
        const played = output[i].map((note) => note.midi);
        expect(played.sort()).toEqual(expected.sort());
      }
      return [stepSeconds(copy), output];
    });
    expect(rendered[0]).not.toEqual(rendered[1]);
  });
});
it('쉼으로 바꾸면 따라오는 연장도 지우고 손상된 악보를 거부한다', () => {
  expect(normalize(['60', '-', '_', '_', '64'])).toBe('60 - - - 64');
  for (const score of ['- _', '_', '35', '97', '60+61+62+63+64 | 67', '60 | 60 | 60'])
    expect(validExample({ label: 'test', score })).toBe(false);
});
it('복습 간격은 1일, 3일, 7일, 이후 30일이다', () => {
  expect(
    [0, 1, 2, 3, 4].map((reviews) => (reviewAt({ finished: 1, reviews }) - 1) / 86400000),
  ).toEqual([1, 3, 7, 30, 30]);
});
