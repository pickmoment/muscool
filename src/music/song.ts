import { createProject, parseMusicSection, sectionOf, NOTE_ROWS } from './model';
import type { Project, MusicSection, Instrument, DrumId } from './model';
import type { ChordId } from './chords';
import { getSection } from './arrangement';

export const roles = ['도입', '주제', '응답', '후렴', '마무리'] as const;
export type Role = (typeof roles)[number];
export type Part = MusicSection & { role: Role; lengths: number[]; strengths: number[] };
export type Song = {
  format: 'muscool-song';
  id: string;
  name: string;
  bpm: number;
  mood: number;
  parts: Part[];
  updatedAt: number;
  finished: boolean;
};
export const moods = [
  {
    title: '포근한 오후',
    color: '#f7dfaa',
    caption: '나른한 건반과 느긋한 비트',
    bpm: 84,
    voice: 'soft',
    melody: [60, 64, 67, 64],
    chords: ['C', 'Am', 'F', 'C'],
    beat: 1,
  },
  {
    title: '조용한 밤',
    color: '#c9cff3',
    caption: '별빛처럼 맑은 종소리',
    bpm: 72,
    voice: 'bell',
    melody: [67, 64, null, 60],
    chords: ['Am', 'F', 'C', 'Am'],
    beat: 0,
  },
  {
    title: '기분 좋은 산책',
    color: '#cce5b1',
    caption: '가볍게 튕기는 줄 소리',
    bpm: 104,
    voice: 'pluck',
    melody: [64, 67, 60, 67],
    chords: ['C', 'F', 'G', 'C'],
    beat: 2,
  },
  {
    title: '신나는 여행',
    color: '#fac6ae',
    caption: '통통 튀는 멜로디와 드럼',
    bpm: 128,
    voice: 'bell',
    melody: [60, 67, 64, 67],
    chords: ['C', 'G', 'Am', 'F'],
    beat: 3,
  },
] as const;
export const voices: Record<Instrument, string> = {
  soft: '포근한 건반',
  bell: '맑은 종',
  pluck: '튕기는 줄',
};
export const rhythms = ['잔잔하게', '느긋하게', '경쾌하게', '힘차게'];
export const drumNames: Record<DrumId, string> = { kick: '쿵', snare: '짝', hat: '칫' };
export const grooves = [
  [[0], [], [4, 12]],
  [
    [0, 8],
    [4, 12],
    [0, 4, 8, 12],
  ],
  [
    [0, 6, 8],
    [4, 12],
    [0, 2, 4, 6, 8, 10, 12, 14],
  ],
  [
    [0, 4, 8, 12],
    [4, 12],
    [2, 6, 10, 14],
  ],
];
export function setBeat(part: Part, beat: number) {
  (Object.keys(drumNames) as DrumId[]).forEach((id, i) => {
    part.drums[id] = part.drums[id].map((_, j) => grooves[beat][i].includes(j % 16));
  });
}
export function makePart(section: MusicSection, role: Role = '주제'): Part {
  return { ...sectionOf(section), role, lengths: Array(64).fill(4), strengths: Array(64).fill(80) };
}
export function fromLesson(project: Project): Song {
  return {
    format: 'muscool-song',
    id: crypto.randomUUID(),
    name: project.name.slice(0, 60),
    updatedAt: Date.now(),
    finished: false,
    bpm: project.bpm,
    mood: -1,
    parts: project.arrangement
      ? project.arrangement.order.map((id, i) =>
          makePart(getSection(project, id), i ? '응답' : '주제'),
        )
      : [makePart(project)],
  };
}
export function newSong(index: number): Song {
  const song = fromLesson(createProject('제목 없는 곡')),
    part = song.parts[0],
    m = moods[index];
  if (!m) {
    Object.values(part.drums).forEach((row) => row.fill(false));
    return song;
  }
  song.name = m.title;
  song.mood = index;
  song.bpm = m.bpm;
  part.instrument = m.voice;
  part.harmony = { chords: [...m.chords], bass: true };
  part.volumes = { drums: 0.52, melody: 0.8, chords: 0.46, bass: 0.45 };
  setBeat(part, m.beat);
  for (let i = 0; i < 16; i++) {
    part.melody[i * 4] = m.melody[i % 4];
    part.strengths[i * 4] = [94, 74, 85, 74][i % 4];
  }
  return song;
}
export function parseSong(raw: unknown): Song {
  const s = raw as Song;
  if (
    !s ||
    s.format !== 'muscool-song' ||
    typeof s.id !== 'string' ||
    !s.id ||
    s.id.length > 100 ||
    typeof s.name !== 'string' ||
    !s.name.trim() ||
    s.name.length > 60 ||
    !Number.isInteger(s.bpm) ||
    s.bpm < 50 ||
    s.bpm > 160 ||
    !Number.isInteger(s.mood) ||
    s.mood < -1 ||
    s.mood >= moods.length ||
    !Number.isSafeInteger(s.updatedAt) ||
    s.updatedAt < 0 ||
    s.updatedAt > 8640000000000000 ||
    typeof s.finished !== 'boolean' ||
    !Array.isArray(s.parts) ||
    !s.parts.length ||
    s.parts.length > 8
  )
    throw Error('muscool 작품 파일을 확인해 주세요.');
  function values(a: number[], max: number) {
    if (
      !Array.isArray(a) ||
      a.length !== 64 ||
      !Array.from(a).every((n) => Number.isInteger(n) && n > 0 && n <= max)
    )
      throw Error('음 길이나 세기 정보가 올바르지 않아요.');
    return [...a];
  }
  return {
    format: s.format,
    id: s.id,
    name: s.name.trim(),
    mood: s.mood,
    bpm: s.bpm,
    updatedAt: s.updatedAt,
    finished: s.finished,
    parts: Array.from(s.parts, (p) => {
      if (!p || !roles.includes(p.role)) throw Error('구간 이름을 확인해 주세요.');
      return {
        ...parseMusicSection(p),
        role: p.role,
        lengths: values(p.lengths, 16),
        strengths: values(p.strengths, 127),
      };
    }),
  };
}
export function lastNote(part: Part, bar = 3) {
  for (let i = bar * 16 + 15; i >= bar * 16; i--) if (part.melody[i] !== null) return i;
  return -1;
}
export function isSimple(p: Part) {
  const end = lastNote(p);
  return p.melody.every((note, i) => {
    if (note !== null && i % 4) return false;
    return (
      (note === p.melody[i % 16] ||
        (i === end && p.melody[i % 16] !== null && i % 16 === lastNote(p, 0))) &&
      p.lengths[i] === p.lengths[i % 16] &&
      p.strengths[i] === p.strengths[i % 16]
    );
  });
}
export function repeatPhrase(p: Part, from: number, ending?: number | null) {
  for (const field of ['melody', 'lengths', 'strengths'] as const) {
    const row = p[field],
      phrase = row.slice(from * 16, from * 16 + 16);
    for (let i = 0; i < 64; i++) row[i] = phrase[i % 16];
  }
  const end = lastNote(p);
  if (ending != null && end >= 0) p.melody[end] = ending;
}
export function endingPitch(p: Part) {
  const last = lastNote(p);
  return last < 0 || p.melody[last] === p.melody[last % 16] ? null : p.melody[last];
}
export function changePitch(p: Part, i: number, n: number | null, linked: boolean) {
  const ending = endingPitch(p);
  p.melody[i] = n;
  if (linked) repeatPhrase(p, 0, ending);
}
export function arrange(source: Part, role: Role): Part {
  const p = structuredClone(source);
  p.role = role;
  if (role === '도입') {
    p.harmony.bass = false;
    p.drums.snare.fill(false);
    p.drums.hat.fill(false);
    p.melody = p.melody.map((n, i) => (i % 8 === 0 ? n : null));
    if (!p.melody.some(Boolean)) p.melody = [...source.melody];
  } else if (role === '응답') {
    for (let b = 0; b < 4; b++) {
      const end = lastNote(p, b);
      if (end < 0) {
        p.melody[b * 16] = 67;
        p.melody[b * 16 + 8] = 60;
        continue;
      }
      for (let i = b * 16; i <= end; i++) {
        const n = p.melody[i];
        if (n !== null && (i % 16 >= 8 || i === end)) {
          const row = NOTE_ROWS.indexOf(n as (typeof NOTE_ROWS)[number]);
          p.melody[i] = NOTE_ROWS[row === 5 ? 4 : row + 1];
        }
      }
    }
  } else if (role === '후렴') {
    setBeat(p, 3);
    p.harmony.bass = true;
    p.melody = p.melody.map((n) =>
      n === null
        ? null
        : n === 72
          ? 67
          : NOTE_ROWS[NOTE_ROWS.indexOf(n as (typeof NOTE_ROWS)[number]) - 1],
    );
  } else if (role === '마무리') {
    p.harmony.chords[3] = 'C';
    p.melody.fill(null, 48);
    p.melody[48] = 60;
    p.lengths[48] = 16;
    Object.values(p.drums).forEach((row) => row.fill(false, 49));
  }
  return p;
}
export function songLength(song: Song) {
  return song.parts.length * 64;
}
export function songDuration(s: Song) {
  const seconds = Math.round((songLength(s) * 15) / s.bpm);
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}
export const progressions: { name: string; chords: ChordId[] }[] = [
  { name: '포근하게', chords: ['C', 'Am', 'F', 'C'] },
  { name: '쓸쓸하게', chords: ['Am', 'F', 'C', 'Am'] },
  { name: '설레게', chords: ['C', 'F', 'G', 'C'] },
  { name: '힘차게', chords: ['C', 'G', 'Am', 'F'] },
];
export const coachTips = [
  {
    label: '조금 심심해요',
    why: '같은 선율을 반복하다 마지막 음만 바꾸면 익숙한 가락에 작은 반전이 생겨요.',
    lesson: 'motif',
  },
  {
    label: '너무 복잡해요',
    why: '촘촘한 소리를 덜어내면 남은 음이 더 또렷해져요. 빈 곳도 리듬의 일부예요.',
    lesson: 'space',
  },
  {
    label: '조금 더 아련하게',
    why: '라를 중심으로 한 반주를 붙였어요. 같은 멜로디도 받쳐 주는 음에 따라 다르게 들려요.',
    lesson: 'major-minor',
  },
  {
    label: '끝나는 느낌을 내고 싶어요',
    why: '마지막에 도를 길게 남기고 드럼을 쉬게 했어요. 도 화음 위에서 선율이 편안하게 멈춰요.',
    lesson: 'home',
  },
  {
    label: '더 신나게 하고 싶어요',
    why: '곡 전체의 빠르기를 조절하고 이 구간의 네 박마다 낮은 드럼을 넣었어요. 규칙적인 쿵 소리에 맞춰 들어보세요.',
    lesson: 'tempo',
  },
  {
    label: '다음은 어떻게 만들까요?',
    why: '이번 구간을 복사해 뒤쪽 음을 바꾼 응답을 붙였어요. 앞부분을 닮은 새 가락이 생겨요.',
    lesson: 'question-answer',
  },
] as const;
export function coachChoice(p: Part) {
  const count = p.melody.filter((n) => n !== null).length;
  if (!count) return 0;
  if (count > 24 || p.drums.hat.filter(Boolean).length > 36) return 1;
  if (!p.harmony.chords.some(Boolean)) return 2;
  if (p.melody.slice(0, 16).every((n, i) => n === p.melody[i + 48])) return 0;
  return 3;
}
export function suggestion(song: Song, index: number, tip: number) {
  const next = structuredClone(song),
    p = next.parts[index];
  if (tip === 0) {
    for (let i = 0; i < 4; i++) {
      const j = lastNote(p, i);
      if (j < 0) {
        p.melody[i * 16] = 60;
        p.melody[i * 16 + 8] = i === 3 ? 64 : 67;
      } else if (i === 3) p.melody[j] = p.melody[j] === 60 ? 67 : 60;
    }
    p.volumes.melody = Math.max(0.5, p.volumes.melody);
  } else if (tip === 1) {
    p.drums.hat.fill(false);
    for (let bar = 0; bar < 4; bar++) {
      const start = bar * 16;
      const notes = p.melody
        .slice(start, start + 16)
        .flatMap((n, i) => (n !== null ? [start + i] : []));
      if (notes.length > 2)
        for (const [j, i] of notes.entries()) if (j % 2 === 1) p.melody[i] = null;
    }
    p.volumes.drums *= 0.65;
  } else if (tip === 2) {
    p.harmony.chords =
      p.harmony.chords.join() === 'Am,F,C,Am'
        ? ['Am', 'Am', 'F', 'Am']
        : [...progressions[1].chords];
    p.volumes.chords = Math.max(0.5, p.volumes.chords);
  } else if (tip === 3) {
    next.parts[index] = arrange(p, '마무리');
    next.parts[index].role = p.role;
  } else if (tip === 4) {
    next.bpm = Math.min(160, song.bpm + 12);
    setBeat(p, 3);
    p.volumes.drums = Math.max(0.6, p.volumes.drums);
  } else if (next.parts.length < 8) next.parts.splice(index + 1, 0, arrange(p, '응답'));
  return next;
}
