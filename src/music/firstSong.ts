import { copyBar, createProject, parseProject } from './model';
import type { Project } from './model';

export type CourseStep = 0 | 1 | 2 | 3 | 4 | 5;
export type Audition = 'before' | 'after';
export type FirstSongSession = {
  version: 1;
  step: CourseStep;
  project: Project;
  baseline: Project;
  heard: string[];
  reflection: string | null;
  paused: boolean;
};
export const reflections = [
  '더 마무리된 느낌이에요',
  '더 이어질 것 같아요',
  '아직 차이를 잘 모르겠어요',
] as const;

export function createFirstSong(): FirstSongSession {
  const project = createProject('내가 만든 첫 번째 음악');
  return {
    version: 1,
    step: 0,
    project,
    baseline: structuredClone(project),
    heard: [],
    reflection: null,
    paused: false,
  };
}
export function auditionRange(step: CourseStep) {
  return step >= 3
    ? { start: 0, end: 64, loop: false }
    : { start: step === 2 ? 48 : 0, end: step === 2 ? 64 : 16, loop: false };
}
export function auditionProject(
  session: FirstSongSession,
  current: Project,
  side: Audition,
): Project {
  if (side === 'after') return structuredClone(current);
  // Keep timbre, tempo and levels equal so the intended musical change is audible.
  return {
    ...structuredClone(current),
    drums: structuredClone(session.step === 0 ? session.baseline.drums : current.drums),
    melody: [...(session.step === 0 ? current.melody : session.baseline.melody)],
  };
}
export function auditionKey(
  session: FirstSongSession,
  current: Project,
  side: Audition,
  step = session.step,
): string {
  const p = auditionProject(session, current, side);
  const { start, end } = auditionRange(step);
  return JSON.stringify([
    step,
    side,
    p.bpm,
    p.instrument,
    { drums: p.volumes.drums, melody: p.volumes.melody },
    ...Object.values(p.drums).map((row) => row.slice(start, end)),
    p.melody.slice(start, end),
    ...(p.harmony.chords.some(Boolean) ? [p.harmony, p.volumes.chords, p.volumes.bass] : []),
  ]);
}
export function hasHeard(
  session: FirstSongSession,
  project: Project,
  side: Audition,
  step = session.step,
) {
  return session.heard.includes(auditionKey(session, project, side, step));
}
export function lastMelodyIndex(project: Project) {
  for (let i = 63; i >= 48; i--) if (project.melody[i] !== null) return i;
  return -1;
}
export function missionStatus(session: FirstSongSession, project: Project) {
  const baseline = session.baseline;
  let edited = true;
  let detail = '';
  if (session.step === 0) {
    const removed = baseline.drums.hat
      .slice(0, 16)
      .filter((on, i) => on && !project.drums.hat[i]).length;
    const remaining = project.drums.hat.slice(0, 16).filter(Boolean).length;
    const keptDrums = (['kick', 'snare'] as const).every((id) =>
      baseline.drums[id].slice(0, 16).every((on, i) => on === project.drums[id][i]),
    );
    edited = removed >= 2 && remaining > 0 && keptDrums;
    detail = !keptDrums
      ? '킥과 스네어를 원래대로 돌려보세요. 이 단계에서는 하이햇에만 집중해요.'
      : remaining === 0
        ? '하이햇 소리를 하나 이상 남겨 여백과 비교해 보세요.'
        : `하이햇 ${removed}개에 쉼을 만들었어요. 목표는 2개 이상이에요.`;
  } else if (session.step === 1) {
    const notes = project.melody.slice(0, 16).filter((n) => n !== null);
    const pitches = new Set(notes).size;
    edited = notes.length >= 3 && pitches >= 2;
    detail = `1마디에 음 ${notes.length}개, 서로 다른 높이 ${pitches}가지예요. 목표는 음 3개·높이 2가지 이상이에요.`;
  } else if (session.step >= 2 && session.step < 5) {
    const last = lastMelodyIndex(baseline);
    const differences = project.melody.flatMap((n, i) => (n !== baseline.melody[i] ? [i] : []));
    edited =
      last >= 48 &&
      differences.length === 1 &&
      differences[0] === last &&
      project.melody[last] !== null;
    detail = edited
      ? '앞의 세 마디는 같고, 마지막 마디의 끝음만 달라졌어요.'
      : '앞의 세 마디와 음의 위치는 유지하고, 4마디의 끝음 높이만 바꿔보세요.';
  }
  const listenStep = session.step === 4 ? 3 : session.step;
  const heardBefore = hasHeard(session, project, 'before', listenStep);
  const heardAfter = hasHeard(session, project, 'after', listenStep);
  const reflected =
    session.step < 3 || reflections.includes(session.reflection as (typeof reflections)[number]);
  return {
    edited,
    detail,
    heardBefore,
    heardAfter,
    reflected,
    ready: edited && heardBefore && heardAfter && reflected,
  };
}
export function advanceFirstSong(
  session: FirstSongSession,
  project: Project,
): { session: FirstSongSession; project: Project } {
  if (session.step >= 4 || !missionStatus(session, project).ready)
    throw new Error('만들기와 비교 듣기를 마친 뒤 다음 단계로 이동해 주세요.');
  let next = structuredClone(project);
  if (session.step === 0) next = copyBar(next, 0, 'rhythm');
  if (session.step === 1) next = copyBar(next, 0, 'melody');
  const step = (session.step + 1) as CourseStep;
  return {
    project: next,
    session: {
      ...session,
      step,
      project: next,
      baseline: session.step < 2 ? structuredClone(next) : session.baseline,
      heard: session.step < 3 ? [] : session.heard,
      reflection: session.step < 3 ? null : session.reflection,
    },
  };
}
export function completeFirstSong(session: FirstSongSession, saved: Project): FirstSongSession {
  if (session.project.id !== saved.id || session.step !== 4 || !missionStatus(session, saved).ready)
    return session;
  return { ...session, project: saved, step: 5 };
}
export function parseFirstSong(value: unknown): FirstSongSession | null {
  if (!value || typeof value !== 'object') return null;
  const s = value as FirstSongSession;
  if (
    s.version !== 1 ||
    !Number.isInteger(s.step) ||
    s.step < 0 ||
    s.step > 5 ||
    typeof s.paused !== 'boolean' ||
    !Array.isArray(s.heard) ||
    s.heard.length > 32 ||
    !s.heard.every((k) => typeof k === 'string' && k.length < 5000) ||
    (s.reflection !== null && !reflections.includes(s.reflection as (typeof reflections)[number]))
  )
    throw new Error('입문 코스 기록을 읽을 수 없어요.');
  const project = parseProject(s.project),
    baseline = parseProject(s.baseline);
  if (project.id !== baseline.id) throw new Error('입문 코스의 작품 정보가 일치하지 않아요.');
  return {
    version: 1,
    step: s.step,
    project,
    baseline,
    heard: [...s.heard],
    reflection: s.reflection,
    paused: s.paused,
  };
}
