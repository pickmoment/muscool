import type { Lesson } from '../content/lessons';
import type { Project } from './model';
import type { Song } from './song';

export function transferLesson(lesson: Lesson, example: Project) {
  const { category, id } = lesson;
  const structure = category === 'structure' || id === 'complete-piece';
  const melody = category === 'melody' || id === 'part-roles';
  const description = structure
    ? '직접 구간 순서를 정해보세요'
    : id === 'tempo'
      ? '곡 전체에 예시의 빠르기를 적용해요'
      : '선택 구간에 예시의 ' +
        (melody
          ? '멜로디를'
          : category === 'rhythm'
            ? '드럼 패턴을'
            : category === 'harmony'
              ? '화음과 베이스를'
              : id === 'timbre'
                ? '음색을'
                : '하이햇과 드럼 음량을') +
        ' 적용해요';
  const stage = structure ? 2 : melody ? 0 : id === 'tempo' || category === 'production' ? 3 : 1;
  function apply(song: Song, index: number) {
    const next = structuredClone(song),
      p = next.parts[index];
    next.id = crypto.randomUUID();
    next.name = song.name.slice(0, 52) + ' · 연습';
    next.updatedAt = Date.now();
    next.finished = false;
    if (structure) return next;
    if (id === 'tempo') next.bpm = example.bpm;
    else if (melody) {
      p.melody = [...example.melody];
      p.strengths.fill(80);
      p.lengths.fill(4);
    } else if (category === 'rhythm') p.drums = structuredClone(example.drums);
    else if (category === 'harmony') p.harmony = structuredClone(example.harmony);
    else if (id === 'timbre') p.instrument = example.instrument;
    else {
      p.drums.hat = [...example.drums.hat];
      p.volumes.drums = example.volumes.drums;
    }
    return next;
  }
  return { description, stage, apply };
}
