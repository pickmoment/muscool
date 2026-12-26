import type { Example } from '../../content/theory/types';
export type StudyRecord = {
  step?: number;
  marked?: boolean;
  note?: string;
  draft?: Example;
  tried?: boolean;
  concept?: boolean;
  ear?: boolean;
  earMiss?: boolean;
  conceptMiss?: boolean;
  reviewing?: boolean;
  applied?: boolean;
  finished?: number;
  reviews?: number;
};
export type TheoryProgress = { last?: string; entries?: Record<string, StudyRecord> };
export function reviewAt(r: StudyRecord) {
  return r.finished ? r.finished + [1, 3, 7, 30][Math.min(3, r.reviews ?? 0)] * 86400000 : Infinity;
}
export function label(r?: StudyRecord) {
  if (r?.finished) return '완료';
  if (r?.applied) return '응용';
  if (r?.ear && r.concept) return '이해';
  if (r?.tried) return '실습';
  return r?.step !== undefined ? '학습 중' : '';
}
