import { rhythmBasics } from './curriculum/rhythmBasics';
import { rhythmMaking } from './curriculum/rhythmMaking';
import { melodyLessons } from './curriculum/melody';
import { harmonyLessons } from './curriculum/harmony';
import { structureLessons } from './curriculum/structure';
import { productionLessons } from './curriculum/production';
import type { Lesson, LessonUnit } from './curriculum/types';
export type { Lesson, LessonContent, LessonUnit } from './curriculum/types';
export const lessonUnits: LessonUnit[] = [
  {
    id: 'rhythm-basics',
    category: 'rhythm',
    title: '박과 리듬 기초',
    description: '박 · 빠르기 · 분할 · 쉼',
    connection: '한 마디에 내 박자를 찍어보세요. 다음 단원에서 네 마디 드럼으로 키워요.',
    lessons: rhythmBasics,
  },
  {
    id: 'rhythm-making',
    category: 'rhythm',
    title: '리듬 만들기',
    description: '백비트 · 당김음 · 변형 · 파트 조합',
    connection: '킥·스네어·하이햇으로 만든 바탕에 다음 단원의 선율을 얹을 수 있어요.',
    lessons: rhythmMaking,
  },
  {
    id: 'melody',
    category: 'melody',
    title: '멜로디 만들기',
    description: '윤곽 · 이동 폭 · 동기 · 끝맺음',
    connection: '드럼 위에 내 선율을 더해요. 다음 단원에서는 끝음과 어울리는 코드를 찾아요.',
    lessons: melodyLessons,
  },
  {
    id: 'harmony',
    category: 'harmony',
    title: '화음과 베이스',
    description: '구성음 · 장단화음 · 코드 진행 · 베이스',
    connection: '내 가락에 코드와 베이스를 더해요. 다음 단원에서 이 네 마디로 두 구간을 만들어요.',
    lessons: harmonyLessons,
  },
  {
    id: 'structure',
    category: 'structure',
    title: '곡의 구성',
    description: '반복과 대비 · 질문과 응답 · A/B · 도입과 마무리',
    connection: '4마디 재료 두 개를 8마디로 연결하고 마지막 단원에서 소리와 균형을 다듬어요.',
    lessons: structureLessons,
  },
  {
    id: 'production',
    category: 'production',
    title: '내 음악 완성하기',
    description: '음색 · 역할 · 밀도와 음량 · 8마디 완성',
    connection: '이어 만든 곡을 처음부터 끝까지 듣고 이름을 붙여 내 음악에 보관해요.',
    lessons: productionLessons,
  },
];
export const lessons: Lesson[] = lessonUnits.flatMap((unit) =>
  unit.lessons.map((lesson, index) => ({
    ...lesson,
    unit: unit.id,
    category: unit.category,
    number: String(index + 1).padStart(2, '0'),
  })),
);
export function completedLessonCount(ids: readonly string[]) {
  return lessons.filter((lesson) => ids.includes(lesson.id)).length;
}
