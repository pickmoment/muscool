// MIDI program numbers are zero based. Existing projects keep their original voices.
export const recordings = {
  studioPiano: '그랜드 피아노 · 녹음',
  studioStrings: '현악 합주 · 녹음',
  studioGuitar: '클래식 기타 · 녹음',
  upright: '업라이트 피아노 · 녹음',
  violin: '바이올린 합주 · 녹음',
  cello: '첼로 합주 · 녹음',
  harp: '하프 · 녹음',
  fluteLive: '플루트 · 녹음',
  clarinetLive: '클라리넷 · 녹음',
  trumpet: '트럼펫 · 녹음',
  custom: '내 샘플',
} as const;
export type Recording = keyof typeof recordings;
export const isRecording = (id: string): id is Recording => Object.hasOwn(recordings, id);
export const voices = {
  soft: '포근한 건반',
  bell: '맑은 종',
  pluck: '튕기는 줄',
  piano: '피아노',
  electric: '일렉트릭 피아노',
  organ: '오르간',
  guitar: '어쿠스틱 기타',
  strings: '스트링 앙상블',
  flute: '플루트',
  clarinet: '클라리넷',
  brass: '브라스',
  pad: '신스 패드',
  lead: '신스 리드',
  marimba: '마림바',
  ...recordings,
} as const;
export type Instrument = keyof typeof voices;
export const programs: Record<Instrument, number> = {
  soft: 0,
  bell: 10,
  pluck: 24,
  piano: 0,
  electric: 4,
  organ: 19,
  guitar: 25,
  strings: 48,
  flute: 73,
  clarinet: 71,
  brass: 61,
  pad: 89,
  lead: 81,
  marimba: 12,
  studioPiano: 0,
  studioStrings: 48,
  studioGuitar: 24,
  upright: 0,
  violin: 40,
  cello: 42,
  harp: 46,
  fluteLive: 73,
  clarinetLive: 71,
  trumpet: 56,
  custom: 0,
};
export const isInstrument = (id: unknown): id is Instrument =>
  typeof id === 'string' && Object.hasOwn(voices, id);
