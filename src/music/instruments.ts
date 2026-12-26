const familyNames = {
  keys: '건반',
  strings: '현악기',
  winds: '관악기',
  bass: '베이스',
  percussion: '타악기',
  synths: '신스',
} as const;
export type Family = keyof typeof familyNames;

// General MIDI program numbers are zero based. Family is a browsing category.
function voice(family: Family, name: string, program: number, tone: string) {
  return { family, name, program, tone };
}

export const catalog = {
  piano: voice('keys', '피아노', 0, '선명한 첫음과 긴 울림'),
  feltPiano: voice('keys', '펠트 피아노', 0, '부드럽고 차분한 울림'),
  soft: voice('keys', '포근한 건반', 4, '둥글고 단순한 소리'),
  electric: voice('keys', '일렉트릭 피아노', 4, '맑은 금속성 울림'),
  organ: voice('keys', '오르간', 19, '고르게 이어지는 화음'),
  guitar: voice('strings', '어쿠스틱 기타', 25, '또렷한 쇠줄 소리'),
  nylon: voice('strings', '클래식 기타', 24, '둥근 나일론 줄 소리'),
  pluck: voice('strings', '튕기는 줄', 45, '짧고 가벼운 소리'),
  harp: voice('strings', '하프', 46, '길게 번지는 여운'),
  violin: voice('strings', '바이올린', 40, '가늘게 떨리는 고음'),
  cello: voice('strings', '첼로', 42, '깊고 따뜻한 중저음'),
  strings: voice('strings', '스트링 앙상블', 48, '천천히 차오르는 합주'),
  flute: voice('winds', '플루트', 73, '맑고 가벼운 긴 음'),
  clarinet: voice('winds', '클라리넷', 71, '속이 빈 듯 둥근 소리'),
  oboe: voice('winds', '오보에', 68, '콧소리 섞인 선율'),
  horn: voice('winds', '프렌치 호른', 60, '완만하게 퍼지는 금관'),
  trumpet: voice('winds', '트럼펫', 56, '또렷하고 밝은 금관'),
  brass: voice('winds', '브라스', 61, '두툼한 금관 합주'),
  doubleBass: voice('bass', '콘트라베이스', 32, '묵직하게 뜯는 저음'),
  fingerBass: voice('bass', '일렉트릭 베이스', 33, '탄력 있는 저음'),
  synthBass: voice('bass', '신스 베이스', 38, '매끈하게 이어지는 저음'),
  bass808: voice('bass', '808 베이스', 39, '깊은 서브 저음과 미끄러지는 음정'),
  bell: voice('percussion', '맑은 종', 10, '청명하게 남는 여운'),
  marimba: voice('percussion', '마림바', 12, '통통 튀는 나무 소리'),
  vibraphone: voice('percussion', '비브라폰', 11, '살랑이는 금속 울림'),
  pad: voice('synths', '신스 패드', 89, '부드럽게 깔리는 화음'),
  shimmer: voice('synths', '글라스 패드', 98, '투명하게 겹치는 고음'),
  lead: voice('synths', '신스 리드', 81, '빠르고 선명한 선율'),
};
export type Instrument = keyof typeof catalog;
export const defaultChords: Instrument = 'soft';
export const defaultBass: Instrument = 'fingerBass';
export const isInstrument = (id: unknown): id is Instrument =>
  typeof id === 'string' && Object.hasOwn(catalog, id);
export const instrumentIds = Object.keys(catalog) as Instrument[];
export const families = (Object.keys(familyNames) as Family[]).map((key) => ({
  key,
  name: familyNames[key],
  items: instrumentIds.filter((id) => catalog[id].family === key),
}));
