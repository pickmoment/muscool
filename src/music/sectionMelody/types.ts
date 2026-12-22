export const sources = ['내 마디', '모티프', '새 선율'] as const;
export const contours = ['원형', '상승형', '하강형', '아치형', '파동형', '정점형'] as const;
export const techniques = [
  '자동',
  '반복',
  '동형진행',
  '반전',
  '역행',
  '확대',
  '축소',
  '분할',
  '장식',
] as const;
export const forms = ['반복과 변형', '질문과 응답', '전개와 종결'] as const;
export const intervals = ['혼합형', '순차진행', '도약진행'] as const;
export const rhythms = ['소재 리듬', '기존 리듬', '새 리듬'] as const;
export type Technique = (typeof techniques)[number];
export type Settings = {
  source: (typeof sources)[number];
  start: number;
  span: number;
  motif: number[];
  contour: (typeof contours)[number];
  technique: Technique;
  form: (typeof forms)[number];
  interval: (typeof intervals)[number];
  rhythm: (typeof rhythms)[number];
  followChords: boolean;
  low: number;
  center: number;
  high: number;
  peak: number | null;
  locked: number[];
};
export type Note = { step: number; midi: number; length: number; strength: number };
export type Bar = { label: string; technique: Technique; notes: Note[] };
