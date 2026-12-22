export const training = {
  pulse: '박 따라 두드리기',
  reproduce: '리듬 따라 치기',
  listen: '같은 리듬 찾기',
  pitch: '높낮이 구별',
  contour: '멜로디 흐름 구별',
};
export type Mode = keyof typeof training;
export type Panel = '리듬' | '멜로디' | '반주' | '구성' | '소리';
type Task = { panel: Panel; practice?: Mode; bar?: number };
export const tasks: Record<string, Task> = {
  pulse: {
    panel: '리듬',
    practice: 'pulse',
  },
  tempo: {
    panel: '리듬',
    practice: 'pulse',
  },
  subdivision: {
    panel: '리듬',
    practice: 'reproduce',
  },
  space: {
    panel: '리듬',
    practice: 'listen',
  },
  backbeat: {
    panel: '리듬',
    practice: 'reproduce',
  },
  syncopation: {
    panel: '리듬',
    practice: 'reproduce',
  },
  'rhythm-variation': {
    panel: '리듬',
    bar: 1,
    practice: 'listen',
  },
  'rhythm-layers': {
    panel: '리듬',
    practice: 'reproduce',
  },
  contour: {
    panel: '멜로디',
    practice: 'contour',
  },
  'steps-leaps': {
    panel: '멜로디',
    practice: 'pitch',
  },
  motif: {
    panel: '멜로디',
    practice: 'contour',
  },
  home: {
    panel: '멜로디',
    bar: 3,
    practice: 'pitch',
  },
  'chord-tones': {
    panel: '반주',
  },
  'major-minor': {
    panel: '반주',
  },
  'chord-progression': {
    panel: '반주',
  },
  'bass-role': {
    panel: '반주',
  },
  'repetition-contrast': {
    panel: '멜로디',
    bar: 1,
    practice: 'contour',
  },
  'question-answer': {
    panel: '멜로디',
    bar: 1,
    practice: 'contour',
  },
  sections: {
    panel: '구성',
  },
  'intro-ending': {
    panel: '리듬',
  },
  timbre: {
    panel: '소리',
  },
  'part-roles': {
    panel: '멜로디',
  },
  balance: {
    panel: '소리',
  },
  'complete-piece': {
    panel: '반주',
    bar: -1,
  },
};
