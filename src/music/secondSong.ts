import { parseProject } from './model';
import type { Project } from './model';
export type SecondSongStep = 0 | 1 | 2 | 3 | 4 | 5;
export type SecondSongSession = {
  version: 1;
  step: SecondSongStep;
  project: Project;
  baseline: Project;
  heard: string[];
  reflection: string | null;
  paused: boolean;
};
export const harmonyReflections = [
  'C에서 더 마무리되는 느낌이에요',
  'G에서 더 이어질 것 같아요',
  '아직 차이를 잘 모르겠어요',
] as const;
export function createSecondSong(source: Project): SecondSongSession {
  const project = structuredClone(source);
  project.arrangement = null;
  project.id = crypto.randomUUID();
  project.name = '반주를 붙인 두 번째 음악';
  project.updatedAt = Date.now();
  project.harmony = { chords: [null, null, null, null], bass: false };
  project.volumes.chords = 0.5;
  project.volumes.bass = 0.55;
  if (!project.melody.some((n) => n !== null)) {
    for (let b = 0; b < 4; b++)
      [67, 64, 62, 60].forEach((n, i) => {
        project.melody[b * 16 + i * 4] = n;
      });
    project.volumes.melody = 0.6;
  }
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
export function secondSongRange(step: SecondSongStep) {
  return { start: step === 2 ? 48 : 0, end: step === 0 ? 32 : step === 1 ? 16 : 64, loop: false };
}
export function secondSongAudition(
  session: SecondSongSession,
  project: Project,
  side: 'before' | 'after',
): Project {
  const next = structuredClone(project);
  if (side === 'before') next.harmony = structuredClone(session.baseline.harmony);
  return next;
}
export function secondSongKey(
  session: SecondSongSession,
  project: Project,
  side: 'before' | 'after',
  step = session.step,
) {
  const p = secondSongAudition(session, project, side),
    range = secondSongRange(step);
  return JSON.stringify([
    step,
    side,
    p.bpm,
    p.instrument,
    p.volumes,
    Object.values(p.drums).map((r) => r.slice(range.start, range.end)),
    p.melody.slice(range.start, range.end),
    p.harmony,
  ]);
}
export function secondSongStatus(session: SecondSongSession, project: Project) {
  const target = session.step < 2 ? ['C', 'G', 'C', 'G'] : ['C', 'G', 'C', 'C'];
  const pattern = project.harmony.chords.every((id, i) => id === target[i]);
  const audible = project.volumes.chords > 0 && (session.step === 0 || project.volumes.bass > 0);
  const edited =
    pattern &&
    project.harmony.bass === session.step > 0 &&
    audible &&
    project.id === session.project.id;
  const listenStep = session.step === 4 ? 3 : session.step;
  const heardBefore = session.heard.includes(secondSongKey(session, project, 'before', listenStep));
  const heardAfter = session.heard.includes(secondSongKey(session, project, 'after', listenStep));
  const reflected =
    session.step < 3 ||
    harmonyReflections.includes(session.reflection as (typeof harmonyReflections)[number]);
  const detail = !audible
    ? '반주를 들을 수 있도록 화음과 베이스 음량을 올려주세요.'
    : session.step === 0
      ? '네 마디에 C → G → C → G를 놓아보세요.'
      : session.step === 1
        ? 'C → G → C → G 반주는 유지하고 자동 베이스를 켜보세요.'
        : '앞의 C → G → C와 베이스는 유지하고, 마지막 코드만 C로 바꿔보세요.';
  return {
    edited,
    heardBefore,
    heardAfter,
    reflected,
    detail,
    ready: edited && heardBefore && heardAfter && reflected,
  };
}
export function advanceSecondSong(session: SecondSongSession, project: Project): SecondSongSession {
  if (session.step >= 4 || !secondSongStatus(session, project).ready)
    throw new Error('반주 만들기와 비교 듣기를 먼저 마쳐주세요.');
  return {
    ...session,
    step: (session.step + 1) as SecondSongStep,
    project,
    baseline: session.step < 2 ? structuredClone(project) : session.baseline,
    heard: session.step < 3 ? [] : session.heard,
    reflection: session.step < 3 ? null : session.reflection,
  };
}
export function completeSecondSong(session: SecondSongSession, saved: Project): SecondSongSession {
  return session.step === 4 && secondSongStatus(session, saved).ready
    ? { ...session, project: saved, step: 5 }
    : session;
}
export function parseSecondSong(value: unknown): SecondSongSession | null {
  if (value === undefined || value === null) return null;
  const s = value as SecondSongSession;
  if (
    s.version !== 1 ||
    !Number.isInteger(s.step) ||
    s.step < 0 ||
    s.step > 5 ||
    typeof s.paused !== 'boolean' ||
    !Array.isArray(s.heard) ||
    s.heard.length > 32 ||
    !s.heard.every((k) => typeof k === 'string' && k.length < 10000) ||
    (s.reflection !== null &&
      !harmonyReflections.includes(s.reflection as (typeof harmonyReflections)[number]))
  )
    throw new Error('두 번째 곡 코스 기록을 읽을 수 없어요.');
  const project = parseProject(s.project),
    baseline = parseProject(s.baseline);
  if (project.id !== baseline.id) throw new Error('반주 코스의 작품 정보가 일치하지 않아요.');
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
