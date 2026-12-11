import { createProject } from './model';
import type { Project } from './model';
export type PracticeKind = 'pulse' | 'reproduce';
export type PracticeMode = PracticeKind | 'calibration';
export type InputMethod = 'pointer' | 'keyboard';
export const RHYTHM_PATTERNS = [
  { id: 'walk', name: '한 걸음씩', description: '네 박에 하나씩, 일정하게.', steps: [0, 4, 8, 12] },
  {
    id: 'little-rest',
    name: '작은 여백',
    description: '두 번째 박 뒤에 잠깐 쉬어가요.',
    steps: [0, 6, 8, 12],
  },
  {
    id: 'two-steps',
    name: '가벼운 두 걸음',
    description: '두 번째 박에 짧은 소리 두 개.',
    steps: [0, 4, 6, 8, 12],
  },
] as const;
export type Calibration = { offsetMs: number; spreadMs: number; samples: number; savedAt: number };
export type RhythmProfile = {
  version: 1;
  bpm: number;
  input: InputMethod;
  calibrations: Record<InputMethod, Calibration | null>;
};
export type PracticePlan = {
  mode: PracticeMode;
  bpm: number;
  beatMs: number;
  responseStartMs: number;
  responseEndMs: number;
  finishMs: number;
  targetsMs: number[];
  clicks: { timeMs: number; accent: boolean }[];
  reference: number[];
  patternId: string;
};
export type TapMatch = { targetIndex: number; tapIndex: number; errorMs: number };
export type RhythmResult = {
  matches: TapMatch[];
  missed: number[];
  extra: number[];
  tapsMs: number[];
  targetsMs: number[];
  averageErrorMs: number | null;
  averageAbsoluteMs: number | null;
  spreadMs: number | null;
  early: number;
  late: number;
  onTime: number;
  steps: number[];
  bpm: number;
  kind: PracticeKind;
  patternId: string;
  calibrated: boolean;
};
export type RhythmSummary = {
  id: string;
  kind: PracticeKind;
  bpm: number;
  date: number;
  matched: number;
  total: number;
  extra: number;
  averageAbsoluteMs: number | null;
  calibrated: boolean;
  input?: InputMethod;
  offsetMs?: number | null;
};
export function defaultRhythmProfile(): RhythmProfile {
  return { version: 1, bpm: 90, input: 'pointer', calibrations: { pointer: null, keyboard: null } };
}
export function buildPracticePlan(
  mode: PracticeMode,
  bpm: number,
  patternId = 'walk',
): PracticePlan {
  if (!Number.isInteger(bpm) || bpm < 60 || bpm > 120)
    throw new Error('연습 빠르기는 60~120 BPM이에요.');
  const pattern = RHYTHM_PATTERNS.find((p) => p.id === patternId);
  if (!pattern) throw new Error('연습 리듬을 찾을 수 없어요.');
  const tempo = mode === 'calibration' ? 80 : bpm,
    beatMs = 60000 / tempo;
  const responseStartMs = (mode === 'reproduce' ? 12 : 4) * beatMs;
  const count = mode === 'calibration' ? 12 : mode === 'pulse' ? 16 : 4;
  const responseEndMs = responseStartMs + count * beatMs;
  return {
    mode,
    bpm: tempo,
    beatMs,
    responseStartMs,
    responseEndMs,
    finishMs: responseEndMs + 650,
    targetsMs:
      mode === 'reproduce'
        ? pattern.steps.map((s) => (s * beatMs) / 4)
        : Array.from({ length: count }, (_, i) => i * beatMs),
    clicks: Array.from({ length: mode === 'pulse' ? 20 : 16 }, (_, i) => ({
      timeMs: i * beatMs,
      accent: i % 4 === 0,
    })),
    reference: mode === 'reproduce' ? pattern.steps.map((s) => 4 * beatMs + (s * beatMs) / 4) : [],
    patternId,
  };
}
export function practiceFrame(plan: PracticePlan, elapsedMs: number) {
  if (elapsedMs < 0) return { phase: 'ready' as const, beat: 0, progress: 0 };
  if (elapsedMs >= plan.responseEndMs)
    return {
      phase: 'settling' as const,
      beat: plan.mode === 'pulse' ? 16 : plan.mode === 'calibration' ? 12 : 4,
      progress: 1,
    };
  if (elapsedMs >= plan.responseStartMs)
    return {
      phase: 'response' as const,
      beat: Math.floor((elapsedMs - plan.responseStartMs) / plan.beatMs) + 1,
      progress: (elapsedMs - plan.responseStartMs) / (plan.responseEndMs - plan.responseStartMs),
    };
  if (plan.mode === 'reproduce' && elapsedMs >= 4 * plan.beatMs && elapsedMs < 8 * plan.beatMs)
    return {
      phase: 'reference' as const,
      beat: (Math.floor(elapsedMs / plan.beatMs) % 4) + 1,
      progress: 0,
    };
  if (plan.mode === 'reproduce' && elapsedMs >= 8 * plan.beatMs)
    return {
      phase: 'recall-count-in' as const,
      beat: (Math.floor(elapsedMs / plan.beatMs) % 4) + 1,
      progress: 0,
    };
  return {
    phase: 'count-in' as const,
    beat: (Math.floor(elapsedMs / plan.beatMs) % 4) + 1,
    progress: 0,
  };
}
export function matchingWindow(bpm: number) {
  return Math.min(180, (60000 / bpm) * 0.35);
}
// Sequence alignment: maximize one-to-one matches, then minimize absolute timing error.
export function matchRhythm(
  targets: number[],
  taps: number[],
  windowMs: number,
): { matches: TapMatch[]; missed: number[]; extra: number[] } {
  const sorted = taps.map((time, index) => ({ time, index })).sort((a, b) => a.time - b.time);
  const rows = targets.length + 1,
    cols = taps.length + 1;
  const grid: { matched: number; error: number; action: 'target' | 'tap' | 'match' }[][] =
    Array.from({ length: rows }, () =>
      Array.from({ length: cols }, () => ({ matched: 0, error: 0, action: 'target' })),
    );
  for (let j = 1; j < cols; j++) grid[0][j].action = 'tap';
  const better = (a: (typeof grid)[number][number], b: (typeof grid)[number][number]) =>
    a.matched > b.matched || (a.matched === b.matched && a.error < b.error) ? a : b;
  for (let i = 1; i < rows; i++)
    for (let j = 1; j < cols; j++) {
      let best = better(
        { ...grid[i - 1][j], action: 'target' },
        { ...grid[i][j - 1], action: 'tap' },
      );
      const error = sorted[j - 1].time - targets[i - 1];
      if (Math.abs(error) <= windowMs)
        best = better(
          {
            matched: grid[i - 1][j - 1].matched + 1,
            error: grid[i - 1][j - 1].error + Math.abs(error),
            action: 'match',
          },
          best,
        );
      grid[i][j] = best;
    }
  const matches: TapMatch[] = [],
    missed: number[] = [],
    extra: number[] = [];
  let i = targets.length,
    j = taps.length;
  while (i || j) {
    const action = grid[i][j].action;
    if (i && j && action === 'match') {
      matches.push({
        targetIndex: i - 1,
        tapIndex: sorted[j - 1].index,
        errorMs: sorted[j - 1].time - targets[i - 1],
      });
      i--;
      j--;
    } else if (j && (!i || action === 'tap')) {
      extra.push(sorted[j - 1].index);
      j--;
    } else {
      missed.push(i - 1);
      i--;
    }
  }
  return { matches: matches.reverse(), missed: missed.reverse(), extra: extra.reverse() };
}
export function median(values: number[]) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b),
    middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}
export function calibrationFromTaps(plan: PracticePlan, rawTaps: number[]) {
  const alignment = matchRhythm(plan.targetsMs, rawTaps, 300);
  const errors = alignment.matches.filter((m) => m.targetIndex >= 4).map((m) => m.errorMs);
  const offset = median(errors),
    spread = offset === null ? null : median(errors.map((e) => Math.abs(e - offset)));
  const reliable =
    errors.length >= 6 &&
    alignment.extra.length <= 2 &&
    offset !== null &&
    offset >= -200 &&
    offset <= 300 &&
    spread !== null &&
    spread <= 35 &&
    errors.filter((e) => Math.abs(e - offset) <= 60).length >= 6;
  return {
    reliable,
    offsetMs: offset === null ? null : Math.round(offset),
    spreadMs: spread === null ? null : Math.round(spread),
    samples: errors.length,
    extra: alignment.extra.length,
  };
}
export function quantizeTaps(taps: number[], bpm: number, kind: PracticeKind): number[] {
  const limit = kind === 'pulse' ? 64 : 16,
    stepMs = 60000 / bpm / 4;
  return [
    ...new Set(
      taps
        .filter((t) => Number.isFinite(t) && t >= -matchingWindow(bpm) && t < limit * stepMs)
        .map((t) => Math.round(Math.max(0, t) / stepMs))
        .filter((s) => s < limit),
    ),
  ].sort((a, b) => a - b);
}
export function assessRhythm(
  plan: PracticePlan,
  rawTaps: number[],
  offsetMs: number,
): RhythmResult {
  const taps = rawTaps.map((t) => t - offsetMs),
    alignment = matchRhythm(plan.targetsMs, taps, matchingWindow(plan.bpm));
  const errors = alignment.matches.map((m) => m.errorMs),
    center = median(errors);
  return {
    ...alignment,
    tapsMs: taps,
    targetsMs: [...plan.targetsMs],
    averageErrorMs: errors.length ? errors.reduce((s, n) => s + n, 0) / errors.length : null,
    averageAbsoluteMs: errors.length
      ? errors.reduce((s, n) => s + Math.abs(n), 0) / errors.length
      : null,
    spreadMs: center === null ? null : median(errors.map((e) => Math.abs(e - center))),
    early: errors.filter((e) => e < -60).length,
    late: errors.filter((e) => e > 60).length,
    onTime: errors.filter((e) => Math.abs(e) <= 60).length,
    steps: quantizeTaps(taps, plan.bpm, plan.mode === 'reproduce' ? 'reproduce' : 'pulse'),
    bpm: plan.bpm,
    kind: plan.mode === 'reproduce' ? 'reproduce' : 'pulse',
    patternId: plan.patternId,
    calibrated: false,
  };
}
export function rhythmProject(result: RhythmResult): Project {
  const project = createProject('손끝으로 만든 리듬');
  project.bpm = result.bpm;
  Object.values(project.drums).forEach((row) => row.fill(false));
  for (let bar = 0; bar < (result.kind === 'reproduce' ? 4 : 1); bar++)
    result.steps.forEach((s) => {
      project.drums.kick[bar * 16 + s] = true;
    });
  return project;
}
export function normalizeInputTimestamp(timestamp: number, now: number, origin: number) {
  if (Number.isFinite(timestamp) && Math.abs(timestamp - now) < 60000) return timestamp;
  const relative = timestamp - origin;
  return Number.isFinite(relative) && Math.abs(relative - now) < 60000 ? relative : now;
}
export function parseRhythmProfile(value: unknown): RhythmProfile {
  if (value === undefined || value === null) return defaultRhythmProfile();
  const p = value as RhythmProfile;
  const valid = (c: Calibration | null) =>
    c === null ||
    (!!c &&
      Number.isInteger(c.offsetMs) &&
      c.offsetMs >= -200 &&
      c.offsetMs <= 300 &&
      Number.isFinite(c.spreadMs) &&
      c.spreadMs >= 0 &&
      c.spreadMs <= 35 &&
      Number.isInteger(c.samples) &&
      c.samples >= 6 &&
      c.samples <= 8 &&
      Number.isFinite(c.savedAt) &&
      c.savedAt >= 0);
  if (
    p.version !== 1 ||
    !Number.isInteger(p.bpm) ||
    p.bpm < 60 ||
    p.bpm > 120 ||
    !['pointer', 'keyboard'].includes(p.input) ||
    !p.calibrations ||
    !valid(p.calibrations.pointer) ||
    !valid(p.calibrations.keyboard)
  )
    throw new Error('리듬 훈련 설정을 읽을 수 없어요.');
  return {
    version: 1,
    bpm: p.bpm,
    input: p.input,
    calibrations: {
      pointer: p.calibrations.pointer && { ...p.calibrations.pointer },
      keyboard: p.calibrations.keyboard && { ...p.calibrations.keyboard },
    },
  };
}
export function parseRhythmHistory(value: unknown): RhythmSummary[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (s): s is RhythmSummary =>
        !!s &&
        typeof s.id === 'string' &&
        ['pulse', 'reproduce'].includes(s.kind) &&
        Number.isInteger(s.bpm) &&
        s.bpm >= 60 &&
        s.bpm <= 120 &&
        Number.isFinite(s.date) &&
        s.date >= 0 &&
        Number.isInteger(s.total) &&
        s.total >= 1 &&
        s.total <= 16 &&
        Number.isInteger(s.matched) &&
        s.matched >= 0 &&
        s.matched <= s.total &&
        Number.isInteger(s.extra) &&
        s.extra >= 0 &&
        s.extra <= 128 &&
        (s.averageAbsoluteMs === null ||
          (Number.isFinite(s.averageAbsoluteMs) &&
            s.averageAbsoluteMs >= 0 &&
            s.averageAbsoluteMs <= 300)) &&
        typeof s.calibrated === 'boolean' &&
        (s.input === undefined || s.input === 'pointer' || s.input === 'keyboard') &&
        (s.offsetMs === undefined ||
          s.offsetMs === null ||
          (Number.isFinite(s.offsetMs) && s.offsetMs >= -200 && s.offsetMs <= 300)),
    )
    .slice(-20);
}
