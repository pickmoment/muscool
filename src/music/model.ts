import { isInstrument, type Instrument } from './instruments';
import { isPitch, pitchName, pitchRows } from './pitches';
import { isBassPitch } from './bassline';
export type { Instrument } from './instruments';
import { emptyHarmony, isChordId } from './chords';
import type { Harmony } from './chords';
import { chordModes, isBackingStyle, type BackingPattern } from './backing';

export const STEPS_PER_BAR = 16;
export const BARS = 4;
export const TOTAL_STEPS = STEPS_PER_BAR * BARS;
export const NOTE_ROWS = [72, 69, 67, 64, 62, 60] as const;
export const NOTE_NAMES: Record<number, string> = {
  ...Object.fromEntries(pitchRows.map((n) => [n, pitchName(n)])),
  72: '도',
  69: '라',
  67: '솔',
  64: '미',
  62: '레',
  60: '도',
};
export type DrumId = 'kick' | 'snare' | 'hat';

export type SectionId = 'A' | 'B';
export type MusicSection = {
  drums: Record<DrumId, boolean[]>;
  melody: (number | null)[];
  /** Manual onsets replace the chord-derived bass for the entire section. */
  bassline?: (number | null)[];
  volumes: { drums: number; melody: number; chords: number; bass: number };
  harmony: Harmony;
  instrument: Instrument;
};
export type Arrangement = {
  sections: Record<SectionId, MusicSection>;
  order: [SectionId, SectionId];
  active: SectionId;
};
export type Project = MusicSection & {
  version: 3;
  id: string;
  name: string;
  bpm: number;
  arrangement: Arrangement | null;
  updatedAt: number;
};
export function createProject(name = '나의 첫 번째 그루브'): Project {
  const drums = {
    kick: Array<boolean>(64).fill(false),
    snare: Array<boolean>(64).fill(false),
    hat: Array<boolean>(64).fill(false),
  };
  for (let bar = 0; bar < BARS; bar++) {
    [0, 8].forEach((s) => {
      drums.kick[bar * 16 + s] = true;
    });
    [4, 12].forEach((s) => {
      drums.snare[bar * 16 + s] = true;
    });
    [0, 2, 4, 6, 8, 10, 12, 14].forEach((s) => {
      drums.hat[bar * 16 + s] = true;
    });
  }
  return {
    version: 3,
    id: crypto.randomUUID(),
    name,
    bpm: 96,
    drums,
    melody: Array<number | null>(64).fill(null),
    volumes: { drums: 0.75, melody: 0.65, chords: 0.5, bass: 0.55 },
    harmony: emptyHarmony(),
    instrument: 'soft',
    arrangement: null,
    updatedAt: Date.now(),
  };
}
export function melodyPreset(): (number | null)[] {
  const notes = Array<number | null>(64).fill(null);
  [
    [60, 64, 67, 64],
    [62, 64, 69, 67],
    [64, 67, 72, 69],
    [67, 64, 62, 60],
  ].forEach((bar, b) =>
    bar.forEach((n, i) => {
      notes[b * 16 + i * 4] = n;
    }),
  );
  return notes;
}
export function copyBar(project: Project, source: number, mode: 'rhythm' | 'melody'): Project {
  if (!Number.isInteger(source) || source < 0 || source >= BARS)
    throw new Error('올바르지 않은 마디입니다.');
  const next = structuredClone(project);
  for (let b = 0; b < BARS; b++) {
    if (mode === 'rhythm')
      (Object.keys(next.drums) as DrumId[]).forEach((id) =>
        next.drums[id].splice(
          b * 16,
          16,
          ...project.drums[id].slice(source * 16, source * 16 + 16),
        ),
      );
    else next.melody.splice(b * 16, 16, ...project.melody.slice(source * 16, source * 16 + 16));
  }
  return next;
}
function inRange(value: unknown, min: number, max: number) {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}
function parsePatterns(value: unknown, bars: number, size: number): (BackingPattern | null)[] {
  if (!Array.isArray(value) || value.length !== bars) {
    throw Error('반주 패턴의 마디 수를 확인해 주세요.');
  }
  const hits = (row: unknown): number[] => {
    if (
      !Array.isArray(row) ||
      row.length > size ||
      !Array.from(row).every(
        (step, i) =>
          Number.isInteger(step) && step >= 0 && step < size && (i === 0 || step > row[i - 1]),
      )
    ) {
      throw Error('반주 패턴의 칸 번호를 확인해 주세요.');
    }
    return [...row];
  };
  return Array.from(value, (pattern) => {
    if (pattern === null) return null;
    if (!pattern || !isBackingStyle(pattern.style)) throw Error('반주 스타일을 확인해 주세요.');
    const { chordMode, bassStyle } = pattern;
    if (
      chordMode !== undefined &&
      (typeof chordMode !== 'string' || !Object.hasOwn(chordModes, chordMode))
    )
      throw Error('화음 연주법을 확인해 주세요.');
    if (bassStyle !== undefined && bassStyle !== 'plain' && !isBackingStyle(bassStyle))
      throw Error('베이스 연주법을 확인해 주세요.');
    return {
      style: pattern.style,
      chords: hits(pattern.chords),
      bass: hits(pattern.bass),
      ...(chordMode && { chordMode }),
      ...(bassStyle && { bassStyle }),
    };
  });
}
export function sectionOf(project: MusicSection): MusicSection {
  return structuredClone({
    drums: project.drums,
    melody: project.melody,
    ...(project.bassline && { bassline: project.bassline }),
    volumes: project.volumes,
    harmony: project.harmony,
    instrument: project.instrument,
  });
}
export function parseMusicSection(
  value: unknown,
  legacy = false,
  steps = TOTAL_STEPS,
  bars = BARS,
  chromatic = false,
): MusicSection {
  if (!value || typeof value !== 'object')
    throw new Error('구간의 음악 데이터가 올바르지 않습니다.');
  const p = value as MusicSection;
  if (
    p.bassline !== undefined &&
    (!Array.isArray(p.bassline) ||
      p.bassline.length !== steps ||
      !Array.from(p.bassline).every((n) => n === null || isBassPitch(n)))
  )
    throw new Error('베이스 음표의 높이와 칸 수를 확인해 주세요.');
  if (
    !p.drums ||
    !['kick', 'snare', 'hat'].every((id) => {
      const row = p.drums[id as DrumId];
      return (
        Array.isArray(row) &&
        row.length === steps &&
        Array.from(row).every((v) => typeof v === 'boolean')
      );
    }) ||
    !Array.isArray(p.melody) ||
    p.melody.length !== steps ||
    !Array.from(p.melody).every(
      (n) =>
        n === null ||
        (chromatic ? isPitch(n) : NOTE_ROWS.includes(n as (typeof NOTE_ROWS)[number])),
    )
  )
    throw new Error('음표 데이터가 올바르지 않습니다.');
  if (
    !p.volumes ||
    !inRange(p.volumes.drums, 0, 1) ||
    !inRange(p.volumes.melody, 0, 1) ||
    !isInstrument(p.instrument)
  )
    throw new Error('악기 설정이 올바르지 않습니다.');
  if (
    !legacy &&
    (!p.harmony ||
      !Array.isArray(p.harmony.chords) ||
      p.harmony.chords.length !== bars ||
      !Array.from(p.harmony.chords).every((id) => id === null || isChordId(id)) ||
      typeof p.harmony.bass !== 'boolean' ||
      !inRange(p.volumes.chords, 0, 1) ||
      !inRange(p.volumes.bass, 0, 1))
  )
    throw new Error('화음·베이스 데이터가 올바르지 않습니다.');
  const harmony: Harmony = legacy
    ? emptyHarmony()
    : { chords: [...p.harmony.chords], bass: p.harmony.bass };
  if (!legacy && chromatic) {
    const { secondChords, connected } = p.harmony;
    if (secondChords !== undefined) {
      if (
        !Array.isArray(secondChords) ||
        secondChords.length !== bars ||
        !Array.from(secondChords).every((id) => id === null || isChordId(id))
      )
        throw Error('마디 뒷부분의 화음을 확인해 주세요.');
      harmony.secondChords = [...secondChords];
    }
    if (connected !== undefined) {
      if (typeof connected !== 'boolean') throw Error('화음 연결 설정을 확인해 주세요.');
      harmony.connected = connected;
    }
  }
  if (!legacy && p.harmony.patterns !== undefined) {
    harmony.patterns = parsePatterns(p.harmony.patterns, bars, steps / bars);
  }
  return {
    drums: { kick: [...p.drums.kick], snare: [...p.drums.snare], hat: [...p.drums.hat] },
    melody: [...p.melody],
    ...(p.bassline && { bassline: [...p.bassline] }),
    volumes: {
      drums: p.volumes.drums,
      melody: p.volumes.melody,
      chords: legacy ? 0.5 : p.volumes.chords,
      bass: legacy ? 0.55 : p.volumes.bass,
    },
    harmony,
    instrument: p.instrument,
  };
}
export function parseProject(value: unknown): Project {
  if (!value || typeof value !== 'object') throw new Error('작품 파일 형식이 올바르지 않습니다.');
  const p = value as Omit<Project, 'version'> & { version: unknown };
  if (
    ![1, 2, 3].includes(p.version as number) ||
    typeof p.id !== 'string' ||
    !p.id ||
    p.id.length > 100 ||
    typeof p.name !== 'string' ||
    !p.name.trim() ||
    p.name.length > 60 ||
    !inRange(p.bpm, 50, 160) ||
    !Number.isInteger(p.bpm) ||
    !inRange(p.updatedAt, 0, 8640000000000000)
  )
    throw new Error('지원하지 않거나 손상된 작품 파일입니다.');
  const section = parseMusicSection(p, p.version === 1);
  let arrangement: Arrangement | null = null;
  if (p.version === 3 && p.arrangement !== null) {
    const a = p.arrangement;
    if (
      !a ||
      typeof a !== 'object' ||
      !['A', 'B'].includes(a.active) ||
      !Array.isArray(a.order) ||
      a.order.length !== 2 ||
      !Array.from(a.order).every((id) => id === 'A' || id === 'B') ||
      !a.sections
    )
      throw new Error('편곡 구간 데이터가 올바르지 않습니다.');
    arrangement = {
      active: a.active,
      order: [...a.order],
      sections: { A: parseMusicSection(a.sections.A), B: parseMusicSection(a.sections.B) },
    };
    // The root is the active four-bar editing buffer. Keep every imported edit.
    arrangement.sections[a.active] = sectionOf(section);
  }
  return {
    version: 3,
    id: p.id,
    name: p.name.trim(),
    bpm: p.bpm,
    ...section,
    arrangement,
    updatedAt: p.updatedAt,
  };
}
export function analyzeProject(project: Project) {
  const hits = Object.values(project.drums).flat().filter(Boolean).length;
  const notes = project.melody.filter((n) => n !== null).length;
  const pitches = new Set(project.melody.filter((n) => n !== null)).size;
  return { hits, notes, pitches };
}
