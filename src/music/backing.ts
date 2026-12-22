import type { ChordId } from './chords';
import type { barGrid } from './meter';
import type { DrumId } from './model';

type Style = {
  genre: '팝' | '록' | '힙합' | '발라드' | '하우스' | '보사노바' | '실내악' | '시네마틱';
  name: string;
  description: string;
  drums: Record<DrumId, readonly number[]>;
  progression: readonly ChordId[];
  chords: readonly number[];
  bass: readonly number[];
  voicing: 'triad' | 'power' | 'arpeggio';
  chordSustain: number;
  bassSustain: number;
};

// Positions are authored as four subdivisions per beat. They are placed within
// each beat of the song's meter when the pattern is applied.
export const backingStyles = {
  'pop-steady': {
    genre: '팝',
    name: '고르게 걷기',
    description: '고른 하이햇 위로 킥과 베이스가 박을 짚어요.',
    drums: { kick: [0, 8, 10], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14] },
    progression: ['C', 'G', 'Am', 'F'],
    chords: [0, 8],
    bass: [0, 8, 10],
    voicing: 'triad',
    chordSustain: 0.86,
    bassSustain: 0.65,
  },
  'pop-lively': {
    genre: '팝',
    name: '가볍게 튀기',
    description: '박 사이로 들어오는 화음과 킥이 가락을 밀어줘요.',
    drums: { kick: [0, 6, 8, 14], snare: [4, 12], hat: [2, 6, 10, 14] },
    progression: ['F', 'G', 'C', 'Am'],
    chords: [0, 6, 10, 14],
    bass: [0, 6, 8, 14],
    voicing: 'triad',
    chordSustain: 0.49,
    bassSustain: 0.52,
  },
  'rock-backbeat': {
    genre: '록',
    name: '힘찬 뒷박',
    description: '짝수 박의 스네어와 파워 코드가 힘을 더해요.',
    drums: { kick: [0, 2, 8, 10], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14] },
    progression: ['C', 'F', 'G', 'C'],
    chords: [0, 4, 8, 12],
    bass: [0, 2, 4, 6, 8, 10, 12, 14],
    voicing: 'power',
    chordSustain: 0.64,
    bassSustain: 0.79,
  },
  'rock-driving': {
    genre: '록',
    name: '몰아치기',
    description: '킥과 파워 코드가 촘촘히 맞물리고 끝에서 한 번 더 밀어요.',
    drums: { kick: [0, 3, 6, 8, 11, 14], snare: [4, 12, 15], hat: [0, 2, 4, 6, 8, 10, 12, 14] },
    progression: ['Am', 'F', 'C', 'G'],
    chords: [0, 3, 6, 8, 11, 14],
    bass: [0, 3, 6, 8, 11, 14],
    voicing: 'power',
    chordSustain: 0.42,
    bassSustain: 0.69,
  },
  'hiphop-pocket': {
    genre: '힙합',
    name: '여백 있는 그루브',
    description: '박 사이에 킥을 놓고 낮은 베이스를 같은 자리에 맞춰요.',
    drums: { kick: [0, 7, 10], snare: [4, 12], hat: [2, 6, 8, 11, 14] },
    progression: ['Am', 'Am', 'F', 'Am'],
    chords: [0, 10],
    bass: [0, 7, 10],
    voicing: 'triad',
    chordSustain: 0.61,
    bassSustain: 0.85,
  },
  'hiphop-halftime': {
    genre: '힙합',
    name: '느긋한 하프타임',
    description: '스네어 사이를 넓게 두고 촘촘한 하이햇으로 대비를 줘요.',
    drums: { kick: [0, 6, 11], snare: [8], hat: [0, 2, 4, 6, 7, 8, 10, 12, 13, 14, 15] },
    progression: ['Am', 'F', 'G', 'Am'],
    chords: [0, 6],
    bass: [0, 6, 11],
    voicing: 'triad',
    chordSustain: 0.76,
    bassSustain: 0.95,
  },
  'ballad-open': {
    genre: '발라드',
    name: '여운 남기기',
    description: '드럼을 성기게 두고 화음의 음을 차례로 펼쳐요.',
    drums: { kick: [0], snare: [], hat: [8] },
    progression: ['C', 'Am', 'F', 'G'],
    chords: [0],
    bass: [0],
    voicing: 'arpeggio',
    chordSustain: 0.91,
    bassSustain: 0.85,
  },
  'ballad-rise': {
    genre: '발라드',
    name: '부드럽게 차오르기',
    description: '마디 중간에 펼친 화음과 베이스가 한 번 더 들어와요.',
    drums: { kick: [0, 8], snare: [12], hat: [4, 12] },
    progression: ['F', 'C', 'Am', 'G'],
    chords: [0, 8],
    bass: [0, 8],
    voicing: 'arpeggio',
    chordSustain: 0.94,
    bassSustain: 0.79,
  },
  'house-pulse': {
    genre: '하우스',
    name: '포 온 더 플로어',
    description: '네 박의 킥과 엇박의 하이햇이 번갈아 울려요.',
    drums: { kick: [0, 4, 8, 12], snare: [4, 12], hat: [2, 6, 10, 14] },
    progression: ['Am', 'F', 'C', 'G'],
    chords: [2, 6, 10, 14],
    bass: [0, 3, 6, 8, 11, 14],
    voicing: 'triad',
    chordSustain: 0.46,
    bassSustain: 0.56,
  },
  'bossa-sync': {
    genre: '보사노바',
    name: '싱코페이션',
    description: '당겨 치는 화음과 부드러운 두 박 베이스를 겹쳐요.',
    drums: { kick: [0, 6, 8, 14], snare: [3, 6, 10, 13], hat: [0, 2, 4, 6, 8, 10, 12, 14] },
    progression: ['Cmaj7', 'Am7', 'Dm7', 'G7'],
    chords: [0, 3, 6, 10, 13],
    bass: [0, 8],
    voicing: 'triad',
    chordSustain: 0.71,
    bassSustain: 0.81,
  },
  'chamber-line': {
    genre: '실내악',
    name: '분산 화음',
    description: '타악기를 쉬고 낮은 음 위에 화음을 차례로 쌓아요.',
    drums: { kick: [], snare: [], hat: [] },
    progression: ['C', 'Em', 'F', 'G'],
    chords: [0, 6, 12],
    bass: [0],
    voicing: 'arpeggio',
    chordSustain: 0.88,
    bassSustain: 0.95,
  },
  'film-arc': {
    genre: '시네마틱',
    name: '느린 박동',
    description: '성긴 북소리 위로 긴 화음이 울려요.',
    drums: { kick: [0, 10], snare: [14], hat: [] },
    progression: ['Am', 'Fmaj7', 'C', 'Gsus4'],
    chords: [0],
    bass: [0, 10],
    voicing: 'triad',
    chordSustain: 0.99,
    bassSustain: 0.94,
  },
} as const satisfies Record<string, Style>;

export type BackingStyleId = keyof typeof backingStyles;
export const chordModes = {
  block: '리듬 컴핑',
  arpeggio: '분산 화음',
  strum: '스트로크',
  alberti: '알베르티 베이스',
  short: '스타카토',
} as const;
export type ChordMode = keyof typeof chordModes;
export type BackingPattern = {
  style: BackingStyleId;
  chords: number[];
  bass: number[];
  // A chord rhythm edit must leave automatic bass articulation alone.
  bassStyle?: BackingStyleId | 'plain';
  chordMode?: ChordMode;
};

export function isBackingStyle(value: unknown): value is BackingStyleId {
  return typeof value === 'string' && Object.hasOwn(backingStyles, value);
}

export function backingSteps(pattern: readonly number[], grid: ReturnType<typeof barGrid>) {
  const steps = grid.starts.flatMap((start, i) => {
    const beat = i % 4;
    return pattern.flatMap((slot) => {
      const withinBeat = slot - beat * 4;
      return withinBeat < 0 || withinBeat >= 4
        ? []
        : [start + Math.min(grid.beats[i] - 1, Math.round((withinBeat * grid.beats[i]) / 4))];
    });
  });
  return [...new Set(steps)];
}
