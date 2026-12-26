import { lessons } from '../../content/lessons';
import type { Progress, Work } from '../../storage/database';

export function workHref(work: Work) {
  return (work.study ? '#lessons/' : '#edit/') + work.song.id;
}

export function courseLesson(work: Work, progress?: Progress) {
  const id = work.song.finished
    ? lessons.at(-1)?.id
    : (progress?.focus?.id ?? Object.keys(work.course ?? {}).at(-1));
  return lessons.find((lesson) => lesson.id === id) ?? lessons[0];
}

export function lessonStageLabel(stage: number) {
  if (stage <= 1) return '소리 실험';
  return stage <= 3 ? '내 곡 미션' : '발견 기록';
}
