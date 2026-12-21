import type { Lesson } from './lessons';
import { lessonExample } from './examples';
import type { ExampleVariant } from './examples';

export const training = {
  pulse: '박 따라 두드리기',
  reproduce: '리듬 따라 치기',
  listen: '같은 리듬 찾기',
  pitch: '높낮이 구별',
  contour: '멜로디 흐름 구별',
};
export type Mode = keyof typeof training;
export type Panel = '리듬' | '멜로디' | '반주' | '구성' | '소리';
type Task = { panel: Panel; tip: string; practice?: Mode; bar?: number };
export const tasks: Record<string, Task> = {
  pulse: {
    panel: '리듬',
    practice: 'pulse',
    tip: '먼저 책상을 두드려 마음에 드는 박을 찾으세요. 킥은 낮은 쿵, 스네어는 짝, 하이햇은 짧은 칫 소리예요. 킥 줄의 1·5·9·13칸을 켠 뒤 두 곳을 비워보세요.',
  },
  tempo: {
    panel: '리듬',
    practice: 'pulse',
    tip: '같은 마디를 들어본 뒤 빠르기를 바꿔보세요. 한 박씩 따라 두드리기 편한 속도를 남겨요.',
  },
  subdivision: {
    panel: '리듬',
    practice: 'reproduce',
    tip: '하이햇을 각 박의 첫 칸에 넣고 셋째 칸에도 넣어보세요. 킥이 나오는 자리는 그대로 두세요.',
  },
  space: {
    panel: '리듬',
    practice: 'listen',
    tip: '하이햇 한두 개를 비워보세요. 첫 마디가 마음에 들면 네 마디에 반복해서 다음 단원의 바탕으로 써요.',
  },
  backbeat: {
    panel: '리듬',
    practice: 'reproduce',
    tip: '킥과 번갈아 들리도록 스네어를 5·13칸에 놓으세요. 다른 박으로도 옮겨보세요.',
  },
  syncopation: {
    panel: '리듬',
    practice: 'reproduce',
    tip: '킥 줄에서 9칸을 끄고 7칸을 켜보세요. 하이햇에 맞춰 세면서 두 번째 킥이 당겨지는지 들어요.',
  },
  'rhythm-variation': {
    panel: '리듬',
    bar: 1,
    practice: 'listen',
    tip: '둘째 마디의 15칸에 킥을 더해보세요. 첫 마디와 둘째 마디를 이어서 들어요.',
  },
  'rhythm-layers': {
    panel: '리듬',
    practice: 'reproduce',
    tip: '각 줄의 소리를 하나씩 더하거나 덜어보세요. 네 마디 모두 드럼이 들리게 채워서 내 리듬을 완성해요.',
  },
  contour: {
    panel: '멜로디',
    practice: 'contour',
    tip: '한 박에 한 음씩 놓고 가볍게 흥얼거려 보세요. 음을 높이 순으로 늘어놓은 것이 음계예요. 여기서는 다장조의 도·레·미·파·솔·라·시 중 다섯 음과 높은 도를 써요.',
  },
  'steps-leaps': {
    panel: '멜로디',
    practice: 'pitch',
    tip: '도에서 레로, 다시 도에서 솔로 움직여보세요. 같은 음이라도 길이를 반 박으로 줄이거나 시작을 옮기면 멜로디의 리듬이 달라져요.',
  },
  motif: {
    panel: '멜로디',
    practice: 'contour',
    tip: '짧게 흥얼거린 가락을 첫 마디에 넣고 네 마디에 반복해요. 둘째 마디를 골라 마지막 음 하나만 바꿔보세요.',
  },
  home: {
    panel: '멜로디',
    bar: 3,
    practice: 'pitch',
    tip: '어떤 음을 중심으로 다른 음들이 모이는 느낌을 조성이라고 해요. 다장조에서는 도가 중심이에요. 넷째 마디 끝을 레와 도로 번갈아 들어보세요.',
  },
  'chord-tones': {
    panel: '반주',
    tip: '마디의 끝음이 들어 있는 코드를 먼저 골라보세요. 도·미·솔 중 하나로 끝났다면 C가 좋은 출발점이에요. 코드 밖의 음도 긴장감을 줄 수 있어요.',
  },
  'major-minor': {
    panel: '반주',
    tip: '같은 가락 아래에 C와 Cm을 번갈아 놓아보세요. 선율에 미가 있다면 Cm의 미♭과 맞부딪히는 느낌에도 귀 기울여요.',
  },
  'chord-progression': {
    panel: '반주',
    tip: '네 마디에 C–G–C–G를 차례로 놓고 들어요. 마지막 G를 C로 바꾸면 끝음과 어떻게 어울리나요?',
  },
  'bass-role': {
    panel: '반주',
    tip: '먼저 코드가 있는지 확인한 뒤 베이스를 켜세요. 코드가 바뀌는 마디에서 낮은 소리가 어디로 움직이나요?',
  },
  'repetition-contrast': {
    panel: '멜로디',
    bar: 1,
    practice: 'contour',
    tip: '둘째 마디의 리듬은 남기고 음의 높이 두 곳을 바꿔보세요. 같은 가락이 어디서부터 새롭게 들리나요?',
  },
  'question-answer': {
    panel: '멜로디',
    bar: 1,
    practice: 'contour',
    tip: '첫 마디는 레로 열어두고 둘째 마디는 도로 응답해보세요. 첫 두 음은 같게 해보세요.',
  },
  sections: {
    panel: '구성',
    tip: '네 마디를 복사하거나 끝을 바꾼 응답을 더해 여덟 마디를 만드세요. 이미 두 구간이 있다면 다섯째 마디의 멜로디를 고쳐보세요.',
  },
  'intro-ending': {
    panel: '리듬',
    tip: '첫 마디는 반주에서 코드를 쉬고, 끝 마디는 하이햇과 스네어를 덜어보세요. 네 마디뿐이라면 구성에서 응답을 더해요.',
  },
  timbre: {
    panel: '소리',
    tip: '건반과 종으로 같은 멜로디를 들어보세요. 여운이 다음 음에 얼마나 겹치는지 비교해요.',
  },
  'part-roles': {
    panel: '멜로디',
    tip: '반주 위에 따라 부를 수 있는 짧은 선율을 넣어보세요. 소리 탭에서 멜로디 음량을 낮췄다 올리며 역할을 비교해요.',
  },
  balance: {
    panel: '소리',
    tip: '드럼 음량만 먼저 낮추고 들어요. 다음에는 리듬에서 하이햇 개수만 줄여보고 멜로디가 어떻게 들리는지 비교해요.',
  },
  'complete-piece': {
    panel: '반주',
    bar: -1,
    tip: '마지막 마디의 코드와 멜로디 끝음을 골라보세요. 두 구간 이상을 이어 듣고, 곡에 이름을 붙여 완성본을 보관해요.',
  },
};

// Keep the musical distinction but move the comparison to a different tempo.
export function challenge(lesson: Lesson, reversed: boolean) {
  const order: ExampleVariant[] = reversed ? ['b', 'a'] : ['a', 'b'];
  return order.map((variant) => {
    const project = lessonExample(lesson.id, variant);
    project.bpm = lesson.id === 'tempo' ? (variant === 'a' ? 80 : 120) : 104;
    return { variant, project, correct: variant === lesson.target };
  });
}
