import { basics } from './basics';
import { harmony } from './harmony';
import { writing } from './writing';

const outlines = [
  ['음악 기초', '건반과 악보에서 같은 음을 찾고 짧은 가락을 연주해요.'],
  ['리듬과 박자', '박을 나누고 강조할 자리를 옮겨 리듬을 바꿔요.'],
  ['음정과 음계', '음 사이의 거리를 재고 가락을 다른 조로 옮겨요.'],
  ['기초 화성학', '세 음을 쌓아 코드를 만들고 긴장과 해결을 연결해요.'],
  ['실용 화성학', '코드의 색깔과 음의 이동을 바꿔 같은 진행을 새로 들려줘요.'],
  ['멜로디 작법', '짧은 동기 하나를 기억에 남는 후렴으로 발전시켜요.'],
  ['대위법', '서로 다른 두 가락이 따로도 함께도 들리게 만들어요.'],
  ['곡의 구성', '앞뒤 악구와 구간을 이어 한 곡의 흐름을 설계해요.'],
  ['편곡과 악기', '음역, 음색과 악기 수를 조절해 주인공을 드러내요.'],
  ['심화 음악 이론', '선법과 전조를 활용하고 익숙한 코드 진행을 바꿔 봐요.'],
];
export const levels = ['음악의 기초', '작곡의 핵심 원리', '음악적 표현 확장', '심화 음악 이론'];
export const number = (n: number) => String(n).padStart(2, '0');
export const courses = [...basics, ...harmony.slice(0, 2), ...writing, harmony[2]].map(
  (lessons, index) => {
    const [name, goal] = outlines[index];
    const id = number(index + 1);
    return {
      name,
      goal,
      id,
      level: Math.floor(index / 3),
      lessons: lessons.map((lesson, i) => ({
        ...lesson,
        id: id + '-' + number(i + 1),
        course: id,
        name,
      })),
    };
  },
);
export const catalog = courses.flatMap((course) => course.lessons);
export type Entry = (typeof catalog)[number];
export const phases = [
  '먼저 듣기',
  '원리 이해',
  '소리 실험',
  '귀와 개념 확인',
  '작곡에 쓰기',
  '정리와 복습',
];
export const paths = [
  ['가락이 단조로워요', '06-02', '06-05', '06-06', '06-09'],
  ['코드 연결이 어색해요', '04-07', '05-04', '05-05', '05-06'],
  ['감성적인 화음이 필요해요', '05-02', '05-07', '05-09'],
  ['리듬이 딱딱해요', '02-07', '02-08', '02-09'],
  ['후렴을 돋보이게 하고 싶어요', '06-09', '08-06', '08-07', '09-06'],
  ['8마디 다음이 막혀요', '06-07', '08-01', '08-10'],
  ['새로운 분위기를 찾고 싶어요', '03-07', '10-01', '10-07'],
];
