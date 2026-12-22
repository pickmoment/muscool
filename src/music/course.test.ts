import { describe, expect, it } from 'vitest';
import { lessons } from '../content/lessons';
import { challenge, tasks } from '../content/workshop';
import { lessonRange } from '../content/examples';
import { sounds } from '../audio/score';
import { isCourseWork } from './lessonTransfer';
import { newSong, parseSong, songLength, withThemeLibrary } from './song';
import {
  addSection,
  audibleBar,
  comparePractice,
  editCourse,
  finishCourse,
  heardPractice,
  milestone,
  observation,
  repeatBar,
  startCourse,
} from './course';

describe('배우기 프로젝트', () => {
  for (const lesson of lessons) {
    it(lesson.id + ' 수업에 바로 진입해도 편집할 수 있고 문제 순서와 정답이 함께 바뀐다', () => {
      const work = startCourse(lesson);
      expect(isCourseWork(work)).toBe(true);
      for (let bar = 0; bar < songLength(work.song) / 16; bar++) {
        const feedback = observation(lesson.id, work.song, bar);
        expect(feedback.length).toBeGreaterThan(10);
        expect(feedback).not.toMatch(/undefined|NaN|null/);
      }
      expect(parseSong(work.song)).toEqual(work.song);
      expect(tasks[lesson.id].tip.length).toBeGreaterThan(15);
      const clips = challenge(lesson, false);
      const reversed = challenge(lesson, true);
      const range = lessonRange(lesson);
      const audio = ({ project }: (typeof clips)[number]) => [
        project.bpm,
        ...Array.from({ length: range.end }, (_, i) => sounds(project, i, range.arrangement)),
      ];
      expect(clips.filter((c) => c.correct)).toHaveLength(1);
      expect(clips.find((c) => c.correct)?.variant).toBe(lesson.target);
      expect(audio(clips[0])).not.toEqual(audio(clips[1]));
      expect(reversed.map(audio)).toEqual(clips.map(audio).reverse());
      expect(reversed[0].correct).toBe(clips[1].correct);
    });
  }
  it('자유 작곡 사본이나 마디 길이·박자·편성이 달라진 곡은 기초 실습에서 덮어쓰지 않는다', () => {
    const work = startCourse(lessons[0]);
    const song = work.song;
    expect(isCourseWork({ ...work, course: undefined })).toBe(false);
    expect(isCourseWork({ ...work, song: newSong(-1, 2) })).toBe(false);
    expect(
      isCourseWork({ ...work, song: { ...song, meter: { signature: '2/4', division: 8 } } }),
    ).toBe(false);
    expect(isCourseWork({ ...work, song: withThemeLibrary(song) })).toBe(false);
    expect(
      isCourseWork({
        ...work,
        song: { ...song, parts: [...song.parts, ...song.parts, ...song.parts] },
      }),
    ).toBe(false);
    song.parts[0].bassline = Array(64).fill(null);
    expect(isCourseWork(work)).toBe(false);
  });
  it('수정 전후 비교는 바뀐 두 마디를 고정하고 해당 구간을 끝까지 들었을 때만 기록한다', () => {
    const lesson = lessons.find((l) => l.id === 'rhythm-variation')!;
    const before = startCourse(lesson);
    const edited = editCourse(before, lesson.id, 1, (_, p) => (p.drums.kick[30] = true));
    expect(observation(lesson.id, edited.song, 1)).toContain('15칸');
    expect(comparePractice(lesson, before.song, edited.song, 1)).toEqual({
      label: '1–2마디',
      start: 0,
      end: 32,
      originalEnd: 32,
      changed: true,
      hasBefore: true,
      hasAfter: true,
    });
    expect(comparePractice(lesson, before.song, edited.song, 2).changed).toBe(false);
    expect(heardPractice(edited, lesson.id, 0, 16)).toBe(edited);
    expect(heardPractice(edited, lesson.id, 0, 31)).toBe(edited);
    const listened = heardPractice(edited, lesson.id, 0, 32);
    expect(listened.course?.[lesson.id].heard).toBe(true);
    expect(edited.course?.[lesson.id].heard).toBe(false);
  });
  it('재생 시 무음은 기록하지 않고 앞 마디에서 넘어온 음은 감지한다', () => {
    const work = startCourse(lessons[0]);
    const silent = editCourse(work, 'tempo', 0, (s) => (s.bpm = 120));
    expect(heardPractice(silent, 'tempo', 0, 64)).toBe(silent);
    const phrase = editCourse(silent, 'contour', 0, (_, p) => (p.melody[15] = 60));
    expect(audibleBar(phrase.song, 1)).toBe(true);
    expect(comparePractice(lessons[0], silent.song, phrase.song, 1)).toMatchObject({
      changed: true,
      hasBefore: false,
      hasAfter: true,
    });
  });
  it('수업의 편집 결과로 템포와 음정, 근음의 움직임을 설명한다', () => {
    const song = newSong(0);
    song.bpm = 120;
    expect(observation('tempo', song, 0)).toContain('0.50초');
    expect(observation('steps-leaps', song, 0)).toContain('↑4 → ↑3 → ↓3');
    expect(observation('bass-role', song, 0)).toContain('도(C2) → 라(A1) → 파(F2) → 도(C2)');
    song.parts[0].harmony.chords[0] = 'Cm';
    expect(observation('major-minor', song, 0)).toContain('미♭까지 반음 3개');
    song.parts[0].melody.fill(null);
    expect(observation('motif', song, 0)).toContain('각각 음을');
  });
  it('구성 수업에 바로 들어가도 첫 구간에서 시작해 여덟 마디를 만들고 마지막 마디를 편집한다', () => {
    const lesson = lessons.find((l) => l.id === 'sections')!;
    const first = startCourse(lesson);
    expect(songLength(first.song)).toBe(64);
    const second = editCourse(first, lesson.id, 4, (s) => addSection(s, false));
    expect(comparePractice(lesson, first.song, second.song, 4)).toMatchObject({
      originalEnd: 64,
      end: 128,
      changed: true,
    });
    const start = editCourse(second, 'complete-piece', 0, (_, p) => (p.harmony.chords[0] = 'Am'));
    expect(start.course?.['complete-piece']).toBeUndefined();
    const ending = editCourse(start, 'complete-piece', 7, (_, p) => (p.harmony.chords[3] = 'C'));
    expect(heardPractice(ending, 'complete-piece', 112, 128)).toBe(ending);
    expect(heardPractice(ending, 'complete-piece', 0, 128).course?.['complete-piece'].heard).toBe(
      true,
    );
  });
  it('한 곡에 드럼과 선율, 코드와 두 번째 구간을 쌓아 버전으로 남긴다', () => {
    const work = startCourse(lessons[0]);
    expect(audibleBar(work.song, 0)).toBe(false);
    const beat = editCourse(work, 'pulse', 0, (_, p) => (p.drums.kick[0] = true));
    expect(audibleBar(beat.song, 0)).toBe(true);
    expect(audibleBar(work.song, 0)).toBe(false);
    expect(milestone('rhythm-layers', beat.song)).toBeTruthy();
    const loop = editCourse(beat, 'rhythm-layers', 0, (_, p) => repeatBar(p, 0, false));
    expect(milestone('rhythm-layers', loop.song)).toBe('');
    expect(milestone('home', loop.song)).toBeTruthy();
    const phrase = editCourse(loop, 'motif', 0, (_, p) => {
      p.melody[0] = 64;
      p.lengths[0] = 2;
      repeatBar(p, 0, true);
    });
    expect(phrase.song.parts[0].drums).toEqual(loop.song.parts[0].drums);
    expect(phrase.song.parts[0].lengths[48]).toBe(2);
    expect(milestone('home', phrase.song)).toBe('');
    expect(milestone('bass-role', phrase.song)).toBeTruthy();
    const backing = editCourse(
      phrase,
      'bass-role',
      0,
      (_, p) => (p.harmony = { chords: ['C', 'G', 'C', 'G'], bass: true }),
    );
    expect(milestone('bass-role', backing.song)).toBe('');
    expect(milestone('sections', backing.song)).toBeTruthy();
    const longer = editCourse(backing, 'sections', 4, (s) => addSection(s, true));
    expect(milestone('sections', longer.song)).toBe('');
    expect(longer.song.parts[1].melody).not.toEqual(longer.song.parts[0].melody);
    const ending = editCourse(longer, 'complete-piece', 7, (_, p) => (p.harmony.chords[3] = 'C'));
    expect(ending.song.parts[0]).toEqual(backing.song.parts[0]);
    expect(ending.song.parts[1].harmony.chords[3]).toBe('C');
    expect(milestone('complete-piece', ending.song)).toBe('');
    const result = finishCourse(ending, '  나의 노래  ');
    expect(result.song).toMatchObject({ id: work.song.id, name: '나의 노래', finished: true });
    expect(result.versions).toEqual([result.song]);
    expect(parseSong(result.song)).toEqual(result.song);
    const changed = editCourse(result, 'timbre', 4, (_, p) => (p.instrument = 'bell'));
    expect(changed.song.finished).toBe(false);
    expect(changed.versions[0].parts[1].instrument).toBe('soft');
  });
  it('수정하지 않으면 연습이 기록되지 않고 다시 수정하면 듣기 기록을 갱신한다', () => {
    const work = startCourse(lessons[0]);
    expect(editCourse(work, 'pulse', 0, () => {})).toBe(work);
    const old = { ...work, course: { pulse: { bar: 0, heard: true } } };
    const next = editCourse(old, 'pulse', 1, (_, p) => (p.drums.kick[16] = true));
    expect(next.course?.pulse).toEqual({ bar: 1, heard: false });
    expect(old.course.pulse.heard).toBe(true);
  });
});
it('다른 요소를 바꿔도 저장하되 해당 수업의 실습으로 세지 않는다', () => {
  const work = startCourse(lessons[0]);
  const tempo = editCourse(work, 'pulse', 0, (s) => (s.bpm = 120));
  expect(tempo.song.bpm).toBe(120);
  expect(tempo.course?.pulse).toBeUndefined();
  const kick = editCourse(tempo, 'pulse', 0, (_, p) => (p.drums.kick[4] = true));
  expect(kick.course?.pulse).toEqual({ bar: 0, heard: false });
});

it('24개 수업을 한 곡에서 순서대로 연습할 수 있다', () => {
  let work = startCourse(lessons[0]);
  const id = work.song.id;
  const edits: Record<string, Parameters<typeof editCourse>[3]> = {
    pulse: (_, p) => (p.drums.kick[0] = true),
    tempo: (s) => (s.bpm = 112),
    subdivision: (_, p) => (p.drums.hat[2] = true),
    space: (_, p) => (p.drums.hat[2] = false),
    backbeat: (_, p) => (p.drums.snare[4] = true),
    syncopation: (_, p) => (p.drums.kick[6] = true),
    'rhythm-variation': (_, p) => (p.drums.kick[30] = true),
    'rhythm-layers': (_, p) => repeatBar(p, 0, false),
    contour: (_, p) => (p.melody[0] = 60),
    'steps-leaps': (_, p) => (p.melody[4] = 67),
    motif: (_, p) => repeatBar(p, 0, true),
    home: (_, p) => (p.melody[60] = 60),
    'chord-tones': (_, p) => (p.harmony.chords[0] = 'C'),
    'major-minor': (_, p) => (p.harmony.chords[0] = 'Cm'),
    'chord-progression': (_, p) => (p.harmony.chords = ['C', 'G', 'C', 'G']),
    'bass-role': (_, p) => (p.harmony.bass = true),
    'repetition-contrast': (_, p) => (p.melody[16] = 69),
    'question-answer': (_, p) => (p.melody[28] = 60),
    sections: (s) => addSection(s, false),
    'intro-ending': (_, p) => (p.harmony.chords[0] = null),
    timbre: (_, p) => (p.instrument = 'bell'),
    'part-roles': (_, p) => (p.melody[8] = 64),
    balance: (_, p) => (p.volumes.drums = 0.45),
    'complete-piece': (_, p) => (p.harmony.chords[3] = 'C'),
  };
  for (const lesson of lessons) {
    const bar =
      lesson.id === 'sections'
        ? 4
        : lesson.id === 'complete-piece'
          ? 7
          : (tasks[lesson.id].bar ?? 0);
    work = editCourse(work, lesson.id, bar, edits[lesson.id]);
    expect(work.song.id).toBe(id);
    expect(isCourseWork(work)).toBe(true);
    const { start, end } = comparePractice(lesson, work.song, work.song, bar);
    expect(start).toBeLessThanOrEqual(bar * 16);
    expect(end).toBeGreaterThanOrEqual((bar + 1) * 16);
    expect(end).toBeLessThanOrEqual(songLength(work.song));
    expect(work.course?.[lesson.id], lesson.id).toEqual({ bar, heard: false });
    work = heardPractice(work, lesson.id, 0, songLength(work.song));
    expect(work.course?.[lesson.id]?.heard, lesson.id).toBe(true);
    expect(milestone(lesson.id, work.song), lesson.id).toBe('');
    expect(parseSong(work.song)).toEqual(work.song);
  }
  expect(Object.keys(work.course ?? {})).toHaveLength(24);
});
