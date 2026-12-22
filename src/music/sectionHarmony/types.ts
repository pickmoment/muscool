import type { ChordId } from '../chords';

export const genres = ['기본', '팝', '재즈', '클래식', '블루스', '모달', '영화음악'] as const;
export const moods = ['자유', '안정감', '긴장감', '서정적', '몽환적', '웅장함'] as const;
export const developments = ['반복', '변형', '긴장 고조', '해소', '순환', '종지'] as const;
export const colors = ['원형', '3화음', '7화음', '텐션', '차용화음', '대리화음'] as const;
export type Genre = (typeof genres)[number];
export type Mood = (typeof moods)[number];
export type Development = (typeof developments)[number];
export type Color = (typeof colors)[number];
export type Settings = {
  genre: Genre | '전체';
  mood: Mood;
  development: Development;
  color: Color;
  melody: boolean;
  bass: boolean;
  connect: boolean;
  locked: number[];
};
export type Pattern = {
  name: string;
  genre: Genre;
  moods: Mood[];
  description: string;
  chords: ChordId[];
};
export type Progression = { pattern: Pattern; chords: (ChordId | null)[] };
export type Candidate = Progression & { score: number; reasons: string[] };
