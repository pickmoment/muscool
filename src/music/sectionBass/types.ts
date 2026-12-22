import type { Song } from '../song';
export const styles = [
  '근음',
  '근음과 5도',
  '옥타브',
  '코드톤',
  '워킹',
  '페달 포인트',
  '반진행',
] as const;
export const rhythms = [
  '스타일 기본',
  '기존 베이스',
  '킥과 함께',
  '멜로디와 함께',
  '멜로디 빈틈',
  '엇박',
  '내 마디',
] as const;
export const developments = ['반복', '점진적 고조', '질문과 응답', '끝맺기'] as const;
export const approaches = ['없음', '음계', '반음', '도착음 미리 짚기'] as const;
export const gaps = ['으뜸음', '앞 화음 유지', '쉼'] as const;
export type Settings = {
  style: (typeof styles)[number];
  rhythm: (typeof rhythms)[number];
  development: (typeof developments)[number];
  approach: (typeof approaches)[number];
  gap: (typeof gaps)[number];
  source: number;
  center: number;
  density: number;
  pedal: number;
  connect: boolean;
  protect: boolean;
  locked: number[];
};
export type Row = (number | null)[];
export type Context = {
  song: Song;
  idx: number;
  settings: Settings;
  original: Row;
  variant: number;
};
