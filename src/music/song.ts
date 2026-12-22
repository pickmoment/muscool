import { isInstrument, voices } from './instruments';
export { voices } from './instruments';
import { isPitch, shiftPitch } from './pitches';
import { createProject, parseMusicSection, sectionOf, NOTE_ROWS } from './model';
import type { Project, MusicSection, Instrument, DrumId } from './model';
import { CHORDS, type ChordId } from './chords';
import { getSection } from './arrangement';
import { barGrid, defaultMeter, parseMeter, quartersPerStep, type Meter } from './meter';
import { parseTexture, type BarTexture } from './texture';
import { parseOrchestra, type Voice } from './orchestra';

export const roles = ['도입', '주제', '응답', '후렴', '마무리'] as const;
export type Role = (typeof roles)[number];
export type Part = MusicSection & {
  role: Role;
  chordInstrument?: Instrument;
  bassInstrument?: Instrument;
  label?: string;
  energy?: number;
  texture?: (BarTexture | null)[];
  orchestra?: Voice[];
  dropout?: boolean;
  variations?: string[];
  theme?: number;
  themeName?: string;
  repeat?: true;
  lengths: number[];
  strengths: number[];
};
export type Song = {
  format: 'muscool-song';
  id: string;
  name: string;
  bpm: number;
  meter?: Meter;
  tonic?: number;
  minor?: boolean;
  mood: number;
  parts: Part[];
  themes?: Part[];
  updatedAt: number;
  finished: boolean;
};
export const maxSongBars = 128;
export const partBars = (part: MusicSection) => part.harmony.chords.length;
export const partBarSteps = (part: Pick<MusicSection, 'melody' | 'harmony'>) =>
  part.melody.length / part.harmony.chords.length;
export const partStartBar = (song: Song, idx: number) =>
  song.parts.slice(0, idx).reduce((sum, part) => sum + partBars(part), 0);
export const songBars = (song: Song) => partStartBar(song, song.parts.length);

export function barPosition(song: Song, absoluteBar: number) {
  if (!Number.isInteger(absoluteBar) || absoluteBar < 0) return null;
  let start = 0;
  for (const [idx, part] of song.parts.entries()) {
    const end = start + partBars(part);
    if (absoluteBar < end) return { idx, bar: absoluteBar - start, start };
    start = end;
  }
  return null;
}

export function numberThemes(parts: readonly Part[]) {
  let next = Math.max(0, ...parts.map((part) => part.theme ?? 0)) + 1;
  const seen = new Set<number>();
  return parts.map((part) => {
    if (part.role !== '주제' || part.repeat) return part;
    const theme = part.theme ?? next++;
    if (seen.has(theme)) return { ...part, repeat: true as const };
    seen.add(theme);
    return part.theme === undefined ? { ...part, theme } : part;
  });
}

export function isTheme(part: Part) {
  return part.role === '주제' && !part.repeat;
}

export function withThemeLibrary(song: Song): Song {
  if (song.themes) return song;
  const parts = numberThemes(song.parts);
  const themes = parts.filter(isTheme);
  if (!themes.length) {
    const first: Part = { ...parts[0], role: '주제', theme: parts[0].theme ?? 1 };
    delete first.repeat;
    themes.push(first);
  }
  return { ...song, parts, themes: structuredClone(themes) };
}

export function themeWorkspace(song: Song): Song {
  if (!song.themes) return song;
  const { themes, ...rest } = song;
  return { ...rest, parts: themes };
}

export function placeTheme(song: Song, source: number, at: number, replace = false): Song | null {
  const arranged = withThemeLibrary(song);
  const theme = arranged.themes?.[source];
  const current = arranged.parts[at];
  if (
    !theme ||
    !Number.isInteger(at) ||
    at < 0 ||
    at > arranged.parts.length ||
    (replace && !current)
  )
    return null;
  if (songBars(arranged) - (replace ? partBars(current) : 0) + partBars(theme) > maxSongBars)
    return null;
  const part = structuredClone(theme);
  if (
    arranged.parts.some(
      (part, i) =>
        (!replace || i !== at) &&
        isTheme(part) &&
        part.theme !== undefined &&
        part.theme === theme.theme,
    )
  )
    part.repeat = true;
  const parts = [...arranged.parts];
  parts.splice(at, replace ? 1 : 0, part);
  return { ...arranged, parts };
}

export function removePlacement(song: Song, index: number): Song | null {
  const arranged = withThemeLibrary(song);
  const part = arranged.parts[index];
  if (!part) return null;
  if (arranged.parts.length > 1)
    return { ...arranged, parts: arranged.parts.filter((_, i) => i !== index) };
  const blank = emptyPart(part, 1, (arranged.meter ?? defaultMeter).division, false);
  blank.role = '주제';
  blank.themeName = '빈 구간';
  blank.theme =
    Math.max(0, ...[...arranged.parts, ...(arranged.themes ?? [])].map((part) => part.theme ?? 0)) +
    1;
  delete blank.repeat;
  return { ...arranged, parts: [blank] };
}

export function partLabel(part: Part) {
  if (part.label) return part.label;
  const theme = part.themeName ?? (part.theme === undefined ? '' : '주제 ' + part.theme);
  const label = theme ? (part.role === '주제' ? theme : part.role + ' · ' + theme) : part.role;
  return part.repeat ? '반복 · ' + label : label;
}

export function partRange(song: Song, idx: number) {
  const first = partStartBar(song, idx) + 1;
  const last = first + partBars(song.parts[idx]) - 1;
  return (first === last ? first : first + '–' + last) + '마디';
}

export function resizePart(part: Part, bars: number, division: number): Part {
  const next = structuredClone(part);
  const target = partBarSteps(part) * bars;
  const resize = <T>(row: T[], length: number, empty: T): T[] =>
    Array.from({ length }, (_, i) => (i < row.length ? row[i] : empty));
  next.melody = resize(next.melody, target, null);
  if (part.bassline) next.bassline = resize(part.bassline, target, null);
  next.lengths = resize(next.lengths, target, division);
  if (target < part.melody.length) {
    for (let i = 0; i < target; i++) {
      if (next.melody[i] !== null) next.lengths[i] = Math.min(next.lengths[i], target - i);
    }
  }
  next.strengths = resize(next.strengths, target, 80);
  for (const id of drumOrder) next.drums[id] = resize(next.drums[id], target, false);
  next.harmony.chords = resize(next.harmony.chords, bars, null);
  if (next.harmony.patterns) next.harmony.patterns = resize(next.harmony.patterns, bars, null);
  if (next.texture) next.texture = resize(next.texture, bars, null);
  for (const voice of next.orchestra ?? []) voice.bars = resize(voice.bars, bars, null);
  return next;
}

export function emptyPart(source: Part, bars: number, division: number, keepBacking = false) {
  const part = resizePart(source, bars, division);
  delete part.energy;
  delete part.texture;
  delete part.label;
  delete part.dropout;
  delete part.variations;
  part.melody.fill(null);
  part.lengths.fill(division);
  part.strengths.fill(80);
  if (!keepBacking) {
    delete part.orchestra;
    delete part.bassline;
    for (const row of Object.values(part.drums)) row.fill(false);
    part.harmony = { chords: Array<ChordId | null>(bars).fill(null), bass: false };
  } else {
    const originalBars = partBars(source);
    const size = partBarSteps(source);
    for (let bar = originalBars; bar < bars; bar++) {
      const from = bar % originalBars;
      for (const voice of part.orchestra ?? []) voice.bars[bar] = voice.bars[from];
      if (source.bassline) {
        part.bassline?.splice(
          bar * size,
          size,
          ...source.bassline.slice(from * size, (from + 1) * size),
        );
      }
      part.harmony.chords[bar] = source.harmony.chords[from];
      if (part.harmony.patterns)
        part.harmony.patterns[bar] = structuredClone(source.harmony.patterns?.[from] ?? null);
      for (const id of drumOrder)
        part.drums[id].splice(
          bar * size,
          size,
          ...source.drums[id].slice(from * size, (from + 1) * size),
        );
    }
  }
  return part;
}

export function appendTheme(
  song: Song,
  source: number,
  { bars = 1, keepBacking = false } = {},
): Song | null {
  if (
    !song.parts[source] ||
    !Number.isInteger(bars) ||
    bars < 1 ||
    songBars(song) + bars > maxSongBars
  )
    return null;
  const parts = numberThemes(song.parts);
  const theme = Math.max(0, ...parts.map((part) => part.theme ?? 0)) + 1;
  const division = (song.meter ?? defaultMeter).division;
  const part = emptyPart(parts[source], bars, division, keepBacking);
  part.role = '주제';
  part.theme = theme;
  delete part.themeName;
  delete part.repeat;
  return { ...song, parts: [...parts, part] };
}

export function resetTheme(
  song: Song,
  index: number,
  keepBacking = false,
  bars?: number,
): Song | null {
  const source = song.parts[index];
  if (!source || !isTheme(source)) return null;
  const parts = [...song.parts];
  const division = (song.meter ?? defaultMeter).division;
  const length = bars ?? partBars(source);
  if (
    !Number.isInteger(length) ||
    length < 1 ||
    songBars(song) - partBars(source) + length > maxSongBars
  )
    return null;
  parts[index] = emptyPart(source, length, division, keepBacking);
  return { ...song, parts };
}

export function removeTheme(song: Song, index: number) {
  const part = song.parts[index];
  if (!part || !isTheme(part)) return null;
  if (song.parts.length === 1) {
    const blank = emptyPart(part, 1, (song.meter ?? defaultMeter).division, false);
    blank.theme = 1;
    delete blank.themeName;
    return { song: { ...song, parts: [blank] }, selected: 0 };
  }
  const parts = numberThemes(song.parts).filter((_, i) => i !== index);
  const nextTheme = parts.findIndex((part, i) => i >= index && isTheme(part));
  const priorTheme = parts.flatMap((part, i) => (isTheme(part) ? [i] : [])).at(-1);
  const selected = nextTheme >= 0 ? nextTheme : (priorTheme ?? Math.min(index, parts.length - 1));
  return { song: { ...song, parts }, selected };
}

export function renameTheme(song: Song, index: number, name: string): Song | null {
  const parts = numberThemes(song.parts);
  const source = parts[index];
  const themeName = name.trim();
  if (
    !source ||
    !isTheme(source) ||
    themeName.length > 60 ||
    themeName === (source.themeName ?? '')
  )
    return null;
  return {
    ...song,
    parts: parts.map((part) => {
      if (part.theme !== source.theme) return part;
      const renamed = { ...part };
      if (themeName) renamed.themeName = themeName;
      else delete renamed.themeName;
      return renamed;
    }),
  };
}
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

export const rhythms = ['잔잔하게', '느긋하게', '경쾌하게', '힘차게'];
export const drumNames: Record<DrumId, string> = { kick: '쿵', snare: '짝', hat: '칫' };
export const drumOrder = Object.keys(drumNames) as readonly DrumId[];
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
export function grooveSteps(pattern: number, drum: number, size: number) {
  return grooves[pattern][drum].map((step) => Math.min(size - 1, Math.round((step * size) / 16)));
}
export function hasBeat(part: Part, pattern: number) {
  const size = partBarSteps(part);
  return drumOrder.every((id, drum) => {
    const steps = grooveSteps(pattern, drum, size);
    return part.drums[id].every((on, i) => on === steps.includes(i % size));
  });
}
export function setBeat(part: Part, beat: number) {
  const size = partBarSteps(part);
  drumOrder.forEach((id, i) => {
    const steps = grooveSteps(beat, i, size);
    part.drums[id] = part.drums[id].map((_, j) => steps.includes(j % size));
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
export function newSong(index: number, blankBars = 4): Song {
  const song = fromLesson(createProject('제목 없는 곡')),
    part = song.parts[0],
    m = moods[index];
  if (!m) {
    Object.values(part.drums).forEach((row) => row.fill(false));
    if (blankBars !== 4) song.parts[0] = resizePart(part, blankBars, 4);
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
    s.bpm > 220 ||
    (s.tonic !== undefined && (!Number.isInteger(s.tonic) || s.tonic < 0 || s.tonic > 11)) ||
    (s.minor !== undefined && typeof s.minor !== 'boolean') ||
    !Number.isInteger(s.mood) ||
    s.mood < -1 ||
    s.mood >= moods.length ||
    !Number.isSafeInteger(s.updatedAt) ||
    s.updatedAt < 0 ||
    s.updatedAt > 8640000000000000 ||
    typeof s.finished !== 'boolean' ||
    !Array.isArray(s.parts) ||
    !s.parts.length ||
    s.parts.length > maxSongBars
  )
    throw Error('muscool 작품 파일을 확인해 주세요.');
  const meter = s.meter === undefined ? undefined : parseMeter(s.meter);
  const size = barGrid(meter).steps;
  function values(a: number[], max: number, length: number) {
    if (
      !Array.isArray(a) ||
      a.length !== length ||
      !Array.from(a).every((n) => Number.isInteger(n) && n > 0 && n <= max)
    )
      throw Error('음 길이나 세기 정보가 올바르지 않아요.');
    return [...a];
  }
  function parsePart(p: Part): Part {
    if (
      (p?.chordInstrument !== undefined && !isInstrument(p.chordInstrument)) ||
      (p?.bassInstrument !== undefined && !isInstrument(p.bassInstrument))
    )
      throw Error('화음과 베이스의 악기 설정을 확인해 주세요.');
    const bars = Array.isArray(p?.harmony?.chords) ? p.harmony.chords.length : 0;
    if (
      !p ||
      !roles.includes(p.role) ||
      (p.label !== undefined &&
        (typeof p.label !== 'string' || !p.label.trim() || p.label.length > 60)) ||
      (p.energy !== undefined && (!Number.isInteger(p.energy) || p.energy < 0 || p.energy > 100)) ||
      (p.dropout !== undefined && typeof p.dropout !== 'boolean') ||
      (p.variations !== undefined &&
        (!Array.isArray(p.variations) ||
          p.variations.length > 24 ||
          !p.variations.every((v) => typeof v === 'string' && v.length <= 40))) ||
      bars < 1 ||
      bars > maxSongBars ||
      (p.theme !== undefined && (!Number.isSafeInteger(p.theme) || p.theme < 1)) ||
      (p.themeName !== undefined &&
        (typeof p.themeName !== 'string' || !p.themeName.trim() || p.themeName.length > 60))
    ) {
      throw Error('구간의 마디 수와 이름을 확인해 주세요.');
    }
    const length = size * bars;
    const orchestra = p.orchestra === undefined ? [] : parseOrchestra(p.orchestra, bars);
    return {
      ...parseMusicSection(p, false, length, bars, true),
      ...(p.label && { label: p.label.trim() }),
      ...(p.chordInstrument && { chordInstrument: p.chordInstrument }),
      ...(p.bassInstrument && { bassInstrument: p.bassInstrument }),
      ...(p.energy !== undefined && { energy: p.energy }),
      ...(p.texture !== undefined && { texture: parseTexture(p.texture, bars) }),
      ...(orchestra.length > 0 && { orchestra }),
      ...(p.dropout !== undefined && { dropout: p.dropout }),
      ...(p.variations && { variations: [...p.variations] }),
      role: p.role,
      ...(p.theme === undefined ? {} : { theme: p.theme }),
      ...(p.themeName === undefined ? {} : { themeName: p.themeName.trim() }),
      ...(p.repeat === true ? { repeat: true as const } : {}),
      lengths: values(p.lengths, size, length),
      strengths: values(p.strengths, 127, length),
    };
  }
  function parseParts(value: Part[]) {
    if (!Array.isArray(value) || value.length === 0 || value.length > maxSongBars)
      throw Error('작품의 구간 수를 확인해 주세요.');
    const parts = Array.from(value, parsePart);
    if (parts.reduce((sum, part) => sum + partBars(part), 0) > maxSongBars)
      throw Error('작품의 마디 수를 확인해 주세요.');
    return parts;
  }
  const parts = parseParts(s.parts);
  const themes = s.themes === undefined ? undefined : parseParts(s.themes);
  if (themes?.some((part) => !isTheme(part))) throw Error('보관한 주제를 확인해 주세요.');
  return {
    format: s.format,
    id: s.id,
    name: s.name.trim(),
    mood: s.mood,
    bpm: s.bpm,
    ...(meter && { meter }),
    ...(s.tonic !== undefined && { tonic: s.tonic }),
    ...(s.minor !== undefined && { minor: s.minor }),
    updatedAt: s.updatedAt,
    finished: s.finished,
    parts,
    ...(themes && { themes }),
  };
}
export function lastNote(part: Part, bar = partBars(part) - 1) {
  const size = partBarSteps(part);
  for (let i = (bar + 1) * size - 1; i >= bar * size; i--) if (part.melody[i] !== null) return i;
  return -1;
}
// A single melody voice can sustain across bars but not across sections.
export function melodySpace(part: Pick<Part, 'melody' | 'harmony'>, i: number) {
  const limit = Math.min(partBarSteps(part), part.melody.length - i);
  for (let n = 1; n < limit; n++) if (part.melody[i + n] !== null) return n;
  return limit;
}
export function melodyDuration(part: Part, i: number) {
  return Math.min(part.lengths[i], melodySpace(part, i));
}
// Move the audible span. Ignore its own footprint when nudging a long note.
export function moveMelodyNote(part: Part, from: number, to: number, midi: number): Part | null {
  if (
    !Number.isInteger(from) ||
    part.melody[from] == null ||
    !Number.isInteger(to) ||
    to < 0 ||
    !isPitch(midi)
  )
    return null;
  const length = melodyDuration(part, from);
  if (to + length > part.melody.length) return null;
  if (from === to && part.melody[from] === midi) return part;
  for (let i = Math.max(0, to - partBarSteps(part) + 1); i < to + length; i++) {
    if (i === from || part.melody[i] === null) continue;
    if (i + melodyDuration(part, i) > to) return null;
  }
  return setNoteSpan(part, from, to, midi, from === to ? part.lengths[from] : length);
}

function setNoteSpan(part: Part, from: number, to: number, midi: number, length: number) {
  const next = structuredClone(part);
  if (from !== to) {
    next.melody[from] = null;
    next.lengths[from] = Math.min(4, partBarSteps(part));
    next.strengths[from] = 80;
    next.strengths[to] = part.strengths[from];
  }
  next.melody[to] = midi;
  next.lengths[to] = length;
  return next;
}

// Resize against the original span so reversing a drag always restores the note.
export function resizeMelodyNote(part: Part, i: number, edge: 'left' | 'right', delta: number) {
  const midi = part.melody[i];
  if (midi == null || !Number.isInteger(delta)) return { part, index: i };
  const length = melodyDuration(part, i);
  const end = i + length;
  let start = i;
  let newLength = length;
  if (edge === 'left') {
    const size = partBarSteps(part);
    const barStart = i - (i % size);
    let earliest = Math.max(end - size, barStart);
    for (let j = i - 1; j >= Math.max(0, earliest - size + 1); j--) {
      if (part.melody[j] !== null) {
        earliest = Math.max(earliest, j + melodyDuration(part, j));
        break;
      }
    }
    start = Math.min(barStart + size - 1, end - 1, Math.max(earliest, i + delta));
    newLength = end - start;
  } else {
    newLength = Math.min(melodySpace(part, i), Math.max(1, length + delta));
  }
  if (newLength === length) return { part, index: i };
  return { part: setNoteSpan(part, i, start, midi, newLength), index: start };
}
export function barNotes(part: Part, bar: number) {
  const size = partBarSteps(part);
  const start = bar * size;
  const notes = [];
  for (let i = Math.max(0, start - size + 1); i < start + size; i++) {
    const midi = part.melody[i];
    if (midi === null) continue;
    const end = i + melodyDuration(part, i);
    if (end > start)
      notes.push({ i, midi, from: Math.max(0, i - start), to: Math.min(size, end - start) });
  }
  return notes;
}
export function isSimple(p: Part) {
  if (partBars(p) !== 4 || partBarSteps(p) !== 16) return false;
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
  const size = partBarSteps(p);
  for (const field of ['melody', 'lengths', 'strengths'] as const) {
    const row = p[field],
      phrase = row.slice(from * size, (from + 1) * size);
    for (let i = 0; i < row.length; i++) row[i] = phrase[i % size];
  }
  const end = lastNote(p);
  if (ending != null && end >= 0) p.melody[end] = ending;
}
export function endingPitch(p: Part) {
  const last = lastNote(p);
  return last < 0 || p.melody[last] === p.melody[last % partBarSteps(p)] ? null : p.melody[last];
}
export function changePitch(p: Part, i: number, n: number | null, linked: boolean) {
  const ending = endingPitch(p);
  p.melody[i] = n;
  if (linked) repeatPhrase(p, 0, ending);
}
export function arrange(source: Part, role: Role): Part {
  const p = structuredClone(source);
  delete p.repeat;
  const size = partBarSteps(p);
  const middle = Math.floor(size / 2);
  delete p.label;
  p.role = role;
  if (role === '도입') {
    delete p.bassline;
    p.harmony.bass = false;
    p.harmony.patterns?.forEach((pattern) => {
      if (pattern) pattern.bass = [];
    });
    p.drums.snare.fill(false);
    p.drums.hat.fill(false);
    p.melody = p.melody.map((n, i) => (i % size === 0 || i % size === middle ? n : null));
    if (!p.melody.some(Boolean)) p.melody = [...source.melody];
  } else if (role === '응답') {
    for (let b = 0; b < partBars(p); b++) {
      const end = lastNote(p, b);
      if (end < 0) {
        p.melody[b * size] = 67;
        if (middle > 0) p.melody[b * size + middle] = 60;
        continue;
      }
      for (let i = b * size; i <= end; i++) {
        const n = p.melody[i];
        if (n !== null && (i % size >= middle || i === end)) {
          const row = NOTE_ROWS.indexOf(n as (typeof NOTE_ROWS)[number]);
          p.melody[i] = row < 0 ? shiftPitch(n, -2) : NOTE_ROWS[row === 5 ? 4 : row + 1];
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
          : (NOTE_ROWS[NOTE_ROWS.indexOf(n as (typeof NOTE_ROWS)[number]) - 1] ?? shiftPitch(n, 2)),
    );
  } else if (role === '마무리') {
    const last = partBars(p) - 1;
    const start = last * size;
    p.harmony.chords[last] = 'C';
    p.melody.fill(null, start);
    p.melody[start] = 60;
    p.lengths[start] = size;
    Object.values(p.drums).forEach((row) => row.fill(false, start + 1));
  }
  return p;
}
export function songLength(song: Song) {
  return songBars(song) * barGrid(song.meter).steps;
}
export function changeMeter(song: Song, meter: Meter): Song | null {
  const before = barGrid(song.meter).steps;
  const after = barGrid(meter).steps;
  const next = structuredClone(song);
  if (meter.signature === defaultMeter.signature && meter.division === defaultMeter.division) {
    delete next.meter;
  } else next.meter = { ...meter };
  if (before === after) return next;

  function moveSteps(source: number[]) {
    if (source.length > after) return null;
    let previous = -1;
    return source.map((step, index) => {
      const target = Math.min(after - (source.length - index), Math.round((step * after) / before));
      previous = Math.max(previous + 1, target);
      return previous;
    });
  }
  function positions<T>(row: T[], bar: number, hasSound: (value: T) => boolean) {
    const source = row
      .slice(bar * before, (bar + 1) * before)
      .flatMap((value, step) => (hasSound(value) ? [step] : []));
    return moveSteps(source)?.map((step, i) => ({
      from: bar * before + source[i],
      to: bar * after + step,
    }));
  }

  const targets = [...next.parts, ...(next.themes ?? [])];
  for (const [index, part] of [...song.parts, ...(song.themes ?? [])].entries()) {
    const target = targets[index];
    const bars = partBars(part);
    target.melody = Array(after * bars).fill(null);
    if (part.bassline) target.bassline = Array(after * bars).fill(null);
    target.lengths = Array(after * bars).fill(Math.min(after, meter.division));
    target.strengths = Array(after * bars).fill(80);
    for (const id of drumOrder) target.drums[id] = Array(after * bars).fill(false);
    for (let bar = 0; bar < bars; bar++) {
      const notes = positions(part.melody, bar, (note) => note !== null);
      if (part.bassline && target.bassline) {
        const bass = positions(part.bassline, bar, (note) => note !== null);
        if (!bass) return null;
        for (const { from, to } of bass) target.bassline[to] = part.bassline[from];
      }
      if (!notes) return null;
      for (const { from, to } of notes) {
        target.melody[to] = part.melody[from];
        target.lengths[to] = Math.max(
          1,
          Math.min(after, Math.round((melodyDuration(part, from) * after) / before)),
        );
        target.strengths[to] = part.strengths[from];
      }
      for (const id of drumOrder) {
        const hits = positions(part.drums[id], bar, Boolean);
        if (!hits) return null;
        for (const { to } of hits) target.drums[id][to] = true;
      }
      const pattern = target.harmony.patterns?.[bar];
      if (pattern) {
        const chords = moveSteps(pattern.chords);
        const bass = moveSteps(pattern.bass);
        if (!chords || !bass) return null;
        pattern.chords = chords;
        pattern.bass = bass;
      }
    }
  }
  return next;
}
export function songDuration(s: Song) {
  const seconds = Math.round((songLength(s) * quartersPerStep(s.meter) * 60) / s.bpm);
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}
export const progressions: { name: string; chords: ChordId[] }[] = [
  { name: '포근하게', chords: ['C', 'Am', 'F', 'C'] },
  { name: '쓸쓸하게', chords: ['Am', 'F', 'C', 'Am'] },
  { name: '설레게', chords: ['C', 'F', 'G', 'C'] },
  { name: '힘차게', chords: ['C', 'G', 'Am', 'F'] },
];

const melodyRhythms = [
  [0, 4, 8, 12],
  [0, 6, 8, 14],
  [0, 4, 10],
  [2, 6, 8, 12],
  [0, 8, 12],
];

export const randomDirections = {
  free: '자유롭게',
  calm: '차분하게',
  rhythmic: '리듬감 있게',
  rising: '올라가는 가락',
  falling: '내려가는 가락',
} as const;

export type RandomDirection = keyof typeof randomDirections;
export type RandomSettings = { bars: number; direction: RandomDirection };

function pickRandom<T>(choices: readonly T[], random: () => number) {
  return choices[Math.floor(random() * choices.length)];
}

function fillRandomMelody(
  part: Part,
  rhythm: readonly (readonly number[])[],
  random: () => number,
  direction: RandomDirection,
  reference?: Part,
) {
  const size = partBarSteps(part);
  const contour = direction === 'rising' || direction === 'falling';
  const phrase = rhythm.map((starts) => {
    if (direction === 'calm') return starts.filter((_, index) => index % 2 === 0);
    if (contour && rhythm.length === 1 && starts.length === 1 && size > 1)
      return [0, starts[0] || Math.floor(size / 2)];
    if (direction === 'rhythmic')
      return starts.flatMap((start, index) => {
        const gap = (starts[index + 1] ?? size) - start;
        return gap >= 3 ? [start, start + Math.floor(gap / 2)] : [start];
      });
    return starts;
  });
  const noteCount = phrase.reduce((sum, starts) => sum + starts.length, 0);
  let noteIndex = 0;
  let previous = reference?.melody.filter((note) => note !== null).at(-1) ?? 64;
  for (const [bar, starts] of phrase.entries()) {
    const chord = part.harmony.chords[bar];
    const chordTones = chord
      ? NOTE_ROWS.filter((midi) => CHORDS[chord].notes.some((note) => note % 12 === midi % 12))
      : NOTE_ROWS;
    for (const [i, start] of starts.entries()) {
      const lastInSong = bar === phrase.length - 1 && i === starts.length - 1;
      const available =
        (i === 0 || lastInSong) && chord
          ? chordTones.length
            ? chordTones
            : CHORDS[chord].notes.map((n) => n + 12)
          : NOTE_ROWS;
      const step = bar * size + start;
      const referenceStep = reference ? step % reference.melody.length : step;
      const original = reference?.melody[referenceStep] ?? null;
      const nearby = available.filter(
        (midi) => Math.abs(midi - previous) <= (direction === 'calm' ? 5 : 7),
      );
      const closeToOriginal = nearby.filter(
        (midi) => original === null || Math.abs(midi - original) <= 5,
      );
      const pool =
        reference && closeToOriginal.length > 1
          ? closeToOriginal
          : nearby.length
            ? nearby
            : available;
      let choices = pool;
      if (contour) {
        const progress = noteCount > 1 ? noteIndex / (noteCount - 1) : 0.5;
        const center = direction === 'rising' ? 60 + 12 * progress : 72 - 12 * progress;
        const nearest = Math.min(...available.map((midi) => Math.abs(midi - center)));
        choices = available.filter((midi) => Math.abs(midi - center) <= nearest + 2);
      }
      const alternatives = choices.filter((midi) => midi !== original);
      const midi = pickRandom(i === 0 && alternatives.length ? alternatives : choices, random);
      const space = (starts[i + 1] ?? size) - start;
      const length =
        original === null
          ? pickRandom([2, 3, 4, 6], random)
          : (reference?.lengths[referenceStep] ?? 1);
      const strength = original === null ? undefined : reference?.strengths[referenceStep];
      part.melody[step] = midi;
      const longest = direction === 'rhythmic' ? Math.ceil(space / 2) : space;
      const sustained =
        direction === 'calm' || (lastInSong && !reference && direction !== 'rhythmic');
      part.lengths[step] = sustained ? space : Math.min(longest, length);
      const accent =
        strength === undefined
          ? (i === 0 ? 88 : 72) + Math.floor(random() * 17)
          : strength + Math.floor(random() * 17) - 8;
      const dynamics = direction === 'calm' ? -10 : direction === 'rhythmic' ? 8 : 0;
      part.strengths[step] = Math.max(1, Math.min(127, accent + dynamics));
      previous = midi;
      noteIndex++;
    }
  }
}

export function randomTheme(
  song: Song,
  source: number | null,
  {
    target,
    bars,
    direction = 'free',
    random = Math.random,
  }: Partial<RandomSettings> & {
    target?: number;
    random?: () => number;
  } = {},
) {
  const reference = source === null ? undefined : numberThemes(song.parts)[source];
  if (source !== null && (source === target || !reference || !isTheme(reference))) return null;
  const next =
    target === undefined
      ? appendTheme(song, source ?? 0, {
          bars:
            bars ?? Math.min(reference ? partBars(reference) : 4, 4, maxSongBars - songBars(song)),
          keepBacking: !!reference,
        })
      : resetTheme(song, target, true, bars);
  if (!next) return null;
  const part = next.parts[target ?? next.parts.length - 1];
  const grid = barGrid(song.meter);
  if (!reference) {
    if (target === undefined) setRandomBacking(part, direction, random);
    const phrase = randomPhrase(partBars(part), grid.steps, random);
    fillRandomMelody(part, phrase, random, direction);
    return next;
  }
  const phrase = Array.from({ length: partBars(part) }, (_, bar) => {
    const offset = (bar % partBars(reference)) * grid.steps;
    const original = reference.melody
      .slice(offset, offset + grid.steps)
      .flatMap((note, step) => (note === null ? [] : [step]));
    if (original.length) return original;
    const scaled = pickRandom(melodyRhythms, random).map((step) =>
      Math.floor((step * grid.steps) / 16),
    );
    return [...new Set(scaled)];
  });
  fillRandomMelody(part, phrase, random, direction, reference);
  return next;
}

function setRandomBacking(part: Part, direction: RandomDirection, random: () => number) {
  part.instrument = pickRandom(
    Object.keys(voices).filter((id) => id !== 'custom') as Instrument[],
    random,
  );
  const { chords } = pickRandom(progressions, random);
  part.harmony = {
    chords: Array.from({ length: partBars(part) }, (_, index) => chords[index % chords.length]),
    bass: random() < 0.75,
  };
  part.volumes = { drums: 0.52, melody: 0.8, chords: 0.46, bass: 0.45 };
  const beats =
    direction === 'calm' ? [0, 1] : direction === 'rhythmic' ? [2, 3] : grooves.map((_, i) => i);
  setBeat(part, pickRandom(beats, random));
}

function randomPhrase(bars: number, size: number, random: () => number) {
  const motif = pickRandom(melodyRhythms, random);
  const answer = pickRandom(melodyRhythms, random);
  const ending = [0, pickRandom([8, 10, 12], random)];
  return Array.from({ length: bars }, (_, bar) => {
    const starts = bar === bars - 1 ? ending : bar % 2 === 0 ? motif : answer;
    return [...new Set(starts.map((step) => Math.floor((step * size) / 16)))];
  });
}

export function randomSong(
  random = Math.random,
  { bars = 4, direction = 'free' }: Partial<RandomSettings> = {},
): Song {
  const length = Number.isFinite(bars) ? Math.max(1, Math.min(Math.trunc(bars), maxSongBars)) : 4;
  const song = newSong(-1, length);
  const part = song.parts[0];
  song.name = '무작위 스케치';
  const tempo = direction === 'calm' ? [68, 24] : direction === 'rhythmic' ? [108, 29] : [76, 57];
  song.bpm = tempo[0] + Math.floor(random() * tempo[1]);
  setRandomBacking(part, direction, random);
  const phrase = randomPhrase(length, partBarSteps(part), random);
  fillRandomMelody(part, phrase, random, direction);
  return song;
}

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
  const size = partBarSteps(p);
  const count = p.melody.filter((n) => n !== null).length;
  if (!count) return 0;
  if (count > 24 || p.drums.hat.filter(Boolean).length > 36) return 1;
  if (!p.harmony.chords.some(Boolean)) return 2;
  if (p.melody.slice(0, size).every((n, i) => n === p.melody[i + (partBars(p) - 1) * size]))
    return 0;
  return 3;
}
export function suggestion(song: Song, index: number, tip: number) {
  const next = structuredClone(song),
    p = next.parts[index];
  const size = partBarSteps(p);
  const middle = Math.floor(size / 2);
  const bars = partBars(p);
  if (tip === 0) {
    for (let i = 0; i < bars; i++) {
      const j = lastNote(p, i);
      if (j < 0) {
        p.melody[i * size] = 60;
        if (middle > 0) p.melody[i * size + middle] = i === bars - 1 ? 64 : 67;
      } else if (i === bars - 1) p.melody[j] = p.melody[j] === 60 ? 67 : 60;
    }
    p.volumes.melody = Math.max(0.5, p.volumes.melody);
  } else if (tip === 1) {
    p.drums.hat.fill(false);
    for (let bar = 0; bar < bars; bar++) {
      const start = bar * size;
      const notes = p.melody
        .slice(start, start + size)
        .flatMap((n, i) => (n !== null ? [start + i] : []));
      if (notes.length > 2)
        for (const [j, i] of notes.entries()) if (j % 2 === 1) p.melody[i] = null;
    }
    p.volumes.drums *= 0.65;
  } else if (tip === 2) {
    const pattern =
      p.harmony.chords.join() === 'Am,F,C,Am'
        ? (['Am', 'Am', 'F', 'Am'] as const)
        : progressions[1].chords;
    p.harmony.chords = p.harmony.chords.map((_, i) => pattern[i % pattern.length]);
    p.volumes.chords = Math.max(0.5, p.volumes.chords);
  } else if (tip === 3) {
    next.parts[index] = arrange(p, '마무리');
    next.parts[index].role = p.role;
  } else if (tip === 4) {
    next.bpm = Math.min(220, song.bpm + 12);
    setBeat(p, 3);
    p.volumes.drums = Math.max(0.6, p.volumes.drums);
  } else if (songBars(next) + bars <= maxSongBars)
    next.parts.splice(index + 1, 0, arrange(p, '응답'));
  return next;
}
