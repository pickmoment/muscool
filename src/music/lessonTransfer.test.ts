import { describe, expect, it } from 'vitest';
import { lessons } from '../content/lessons';
import { sceneLesson, concepts } from '../content/journeys';
import { insights } from '../content/insights';
import { addSection, startCourse } from './course';
import { isCourseWork, studioCopy } from './lessonTransfer';
import { parseSong } from './song';
import { sounds } from '../audio/score';
import { CHORDS } from './chords';
import { unpackChord, soundLabs } from './soundLab';

describe('이론을 실제 편집으로 이어 가기', () => {
  it('모든 장면에서 해당 실험을 열 수 있다', () => {
    for (const step of concepts) {
      const id = sceneLesson[step.topic];
      expect(lessons.some((l) => l.id === id)).toBe(true);
      expect(soundLabs[id].controls.length).toBeGreaterThan(0);
    }
  });
  for (const lesson of lessons) {
    it(lesson.id + '의 실습곡 사본이 안내한 작곡 도구에서 열리고 원곡과 분리된다', () => {
      const original = startCourse(lesson);
      const work = studioCopy(original.song, lesson);
      const insight = insights[lesson.id];
      for (const field of Object.values(insight)) expect(field.trim().length).toBeGreaterThan(0);
      const [first, second] = insight.path.split(' → ');
      expect(['주제 보관함', null, '곡 구성', '믹스와 출력'][work.stage]).toBe(first);
      if (work.stage === 0 && second !== '박자')
        expect(work.editorTab === '리듬' ? '드럼' : work.editorTab).toBe(second);
      expect(isCourseWork(work)).toBe(false);
      expect(work.song.id).not.toBe(original.song.id);
      expect(parseSong(work.song)).toEqual(work.song);
      expect(work.song.parts).toEqual(original.song.parts);
      expect(work.song.parts[0].melody).not.toBe(original.song.parts[0].melody);
    });
  }
  it('실습에서 선택한 응답 구간 마디를 동일한 드럼 도구에서 연다', () => {
    const lesson = lessons.find(({ id }) => id === 'pulse')!;
    const original = startCourse(lesson);
    addSection(original.song, true);
    const copy = studioCopy(original.song, lesson, { bar: 6, panel: '리듬' });
    expect(copy).toMatchObject({
      stage: 2,
      editorSection: true,
      part: 1,
      editorBar: 2,
      editorTab: '리듬',
    });
    expect(copy.song.parts[1]).toEqual(original.song.parts[1]);
    expect(copy.song.parts[1]).not.toBe(original.song.parts[1]);
  });
  it('화음의 실제 배치대로 낱음을 짚은 뒤 한 번에 들려준다', () => {
    for (const chord of ['C', 'Cm', 'Csus2', 'Csus4', 'F', 'G', 'Am'] as const) {
      const { song, stride } = unpackChord(chord, 90);
      expect(parseSong(song)).toEqual(song);
      const pitches = CHORDS[chord].notes;
      expect(pitches.map((_, i) => sounds(song, i * stride).map((n) => n.midi))).toEqual(
        pitches.map((n) => [n]),
      );
      expect(sounds(song, 16).map((n) => n.midi)).toEqual(pitches);
    }
  });
});
