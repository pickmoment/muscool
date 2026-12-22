import { describe, expect, it } from 'vitest';
import { lessons } from '../content/lessons';
import { missions } from '../content/missions';
import { addSection, editCourse, startCourse } from './course';
import { missionFeedback } from './missionFeedback';
import { newSong, songBars } from './song';

describe('직접 편집한 음악에 붙는 피드백', () => {
  it('모든 수업에 서로 다른 목표와 단계별 힌트, 후속 실험이 있다', () => {
    expect(Object.keys(missions).sort()).toEqual(lessons.map((l) => l.id).sort());
    for (const key of ['goal', 'listenFor', 'experiment'] as const) {
      expect(new Set(lessons.map((l) => missions[l.id][key])).size).toBe(lessons.length);
    }
    for (const { hints } of Object.values(missions)) expect(hints.length).toBeGreaterThanOrEqual(2);
  });

  for (const lesson of lessons) {
    it(lesson.id + ' 수업에서 빈 마디, 시작 예제, 새 구간에 모두 안내가 있다', () => {
      const blank = newSong(-1);
      const example = startCourse(lesson).song;
      const extended = structuredClone(example);
      addSection(extended, true);
      const original = structuredClone([blank, example, extended]);
      for (const song of [blank, example, extended]) {
        for (let bar = 0; bar < songBars(song); bar++) {
          const feedback = missionFeedback(lesson.id, blank, song, bar);
          expect(feedback.title).not.toBe('소리의 변화를 찾아요');
          for (const field of [feedback.title, feedback.detail, feedback.next]) {
            expect(field.length).toBeGreaterThan(1);
            expect(field).not.toMatch(/undefined|NaN|null|정답|오답/);
          }
        }
      }
      expect([blank, example, extended]).toEqual(original);
    });
  }

  it('셋째 박을 당겨 친 경우와 앞에 한 번 더 친 경우를 구분한다', () => {
    const before = newSong(-1);
    before.parts[0].drums.kick[8] = true;
    const song = structuredClone(before);
    song.parts[0].drums.kick[6] = true;
    expect(missionFeedback('syncopation', before, song, 0).detail).toContain(
      '박 위에도 소리가 남았어요',
    );
    song.parts[0].drums.kick[8] = false;
    const feedback = missionFeedback('syncopation', before, song, 0);
    expect(feedback.title).toContain('9칸 빼기');
    expect(feedback.title).toContain('7칸 넣기');
    expect(feedback.detail).toContain('9칸보다 반 박');
    expect(feedback.detail).not.toContain('박 위에도 소리가 남았어요');
  });

  it('드럼을 겹쳐도 새 시작 위치가 추가되지 않는다', () => {
    const before = newSong(-1);
    const song = structuredClone(before);
    song.parts[0].drums.kick[0] = true;
    song.parts[0].drums.snare[0] = true;
    expect(missionFeedback('rhythm-layers', before, song, 0).detail).toContain('1곳');
    expect(missionFeedback('space', before, song, 0).title).toContain('16 → 15');
    expect(missionFeedback('space', before, song, 0).detail).toContain('15칸');
  });

  it('전위된 화음도 낮게 놓인 음과 근음을 구별하고 공통음을 짚는다', () => {
    const before = newSong(0);
    const song = structuredClone(before);
    song.parts[0].harmony.chords[0] = 'Am';
    const feedback = missionFeedback('major-minor', before, song, 0);
    expect(feedback.title).toContain('C → Am');
    expect(feedback.detail).toContain('라에서 도까지 반음 3개');
    expect(feedback.detail).toContain('도·미');
  });

  it('앞에서 이어진 가락은 화음 분석에 포함하되 새로 시작한 소리로 세지 않는다', () => {
    const before = newSong(-1);
    const song = structuredClone(before);
    const p = song.parts[0];
    p.melody[15] = 60;
    p.lengths[15] = 3;
    p.drums.snare[16] = true;
    p.harmony.chords[1] = 'C';
    expect(missionFeedback('chord-tones', before, song, 1).detail).toContain('1음 중 1음');
    expect(missionFeedback('part-roles', before, song, 1).detail).toContain('0곳');
  });

  it('앞뒤 마디에서 쉼이 달라지는 곳과 뒤 구간의 새 드럼 위치를 알려 준다', () => {
    const before = newSong(0);
    const song = structuredClone(before);
    const p = song.parts[0];
    p.lengths[0] = 4;
    p.lengths[16] = 2;
    expect(missionFeedback('repetition-contrast', before, song, 1).detail).toContain(
      '3칸에서 처음',
    );
    addSection(song, false);
    const snare = song.parts[1].drums.snare;
    snare[23] = !snare[23];
    expect(missionFeedback('sections', before, song, 4).title).toContain('6마디 8칸에서 짝');
  });

  it('같은 목표에 여러 가지 실습을 허용한다', () => {
    const work = startCourse(lessons[0]);
    for (const id of ['space', 'syncopation', 'rhythm-variation', 'balance']) {
      const snare = editCourse(work, id, 0, (_, p) => (p.drums.snare[10] = true));
      expect(snare.course?.[id]).toEqual({ bar: 0, heard: false });
    }
    const loud = editCourse(work, 'balance', 0, (_, p) => (p.volumes.melody = 1));
    expect(loud.course?.balance).toBeUndefined();
    const softer = editCourse(work, 'balance', 0, (_, p) => (p.volumes.chords = 0.23));
    expect(softer.course?.balance).toEqual({ bar: 0, heard: false });
    addSection(work.song, false);
    const front = editCourse(work, 'sections', 0, (_, p) => (p.harmony.chords[0] = 'G'));
    expect(front.course?.sections).toEqual({ bar: 0, heard: false });
    const middle = editCourse(work, 'intro-ending', 1, (_, p) => (p.drums.hat[16] = true));
    expect(middle.course?.['intro-ending']).toBeUndefined();
    const end = editCourse(work, 'intro-ending', 7, (_, p) => (p.melody[60] = 60));
    expect(end.course?.['intro-ending']).toEqual({ bar: 7, heard: false });
  });
});
