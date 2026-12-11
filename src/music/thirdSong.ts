import { createProject, melodyPreset, parseMusicSection, parseProject } from './model';
import type { MusicSection, Project } from './model';
import {
  audibleSectionKey,
  createArrangement,
  getSection,
  hasAudibleMaterial,
  sectionKey,
  selectSection,
  setArrangementOrder,
  updateSection,
} from './arrangement';
export type ThirdSongSession = {
  version: 1;
  step: 0 | 1 | 2 | 3 | 4;
  project: Project;
  baseline: MusicSection;
  heard: string[];
  reflection: string | null;
  paused: boolean;
};
export const arrangementReflections = [
  'B로 넘어가니 새롭게 들려요',
  'A가 반복될 때 더 익숙하게 들려요',
  '아직 차이를 잘 모르겠어요',
] as const;
export function createThirdSong(source: Project): ThirdSongSession {
  let project = createArrangement(source);
  project.name = '반복과 변화로 만든 세 번째 음악';
  if (!hasAudibleMaterial(project)) {
    const example = createProject();
    example.melody = melodyPreset();
    project = updateSection(updateSection(project, 'A', example), 'B', example);
  }
  project = setArrangementOrder(project, ['A', 'A']);
  return {
    version: 1,
    step: 0,
    project,
    baseline: getSection(project, 'A'),
    heard: [],
    reflection: null,
    paused: false,
  };
}
export function thirdSongAudition(
  session: ThirdSongSession,
  project: Project,
  side: 'repeat' | 'contrast',
): {
  project: Project;
  range: { start: number; end: number; arrangement: boolean; loop: boolean };
} {
  if (session.step <= 1)
    return {
      project: selectSection(project, session.step === 0 ? 'A' : 'B'),
      range: { start: 0, end: 64, arrangement: false, loop: false },
    };
  return {
    project: setArrangementOrder(project, side === 'repeat' ? ['A', 'A'] : ['A', 'B']),
    range: { start: 0, end: 128, arrangement: true, loop: false },
  };
}
export function thirdSongKey(
  session: ThirdSongSession,
  project: Project,
  side: 'repeat' | 'contrast',
  step = session.step,
) {
  const a = audibleSectionKey(getSection(project, 'A')),
    b = audibleSectionKey(getSection(project, 'B'));
  return JSON.stringify(
    step === 0
      ? [0, project.bpm, a]
      : step === 1
        ? [1, project.bpm, b]
        : [2, side, project.bpm, a, side === 'repeat' ? a : b],
  );
}
export function thirdSongStatus(session: ThirdSongSession, project: Project) {
  const a = getSection(project, 'A'),
    b = getSection(project, 'B');
  const original = sectionKey(a) === sectionKey(session.baseline);
  const contrast =
    audibleSectionKey(a) !== audibleSectionKey(b) && hasAudibleMaterial(a) && hasAudibleMaterial(b);
  const order = project.arrangement?.order.join('') === 'AB';
  const edited =
    !!project.arrangement &&
    project.id === session.project.id &&
    original &&
    order &&
    (session.step === 0 ? sectionKey(a) === sectionKey(b) && hasAudibleMaterial(a) : contrast);
  const step = session.step === 3 ? 2 : session.step;
  const heardRepeat = session.heard.includes(thirdSongKey(session, project, 'repeat', step));
  const heardContrast = session.heard.includes(thirdSongKey(session, project, 'contrast', step));
  const reflected =
    session.step < 2 ||
    arrangementReflections.includes(session.reflection as (typeof arrangementReflections)[number]);
  const heard = session.step <= 1 ? heardRepeat : heardRepeat && heardContrast;
  const detail = !original
    ? 'A구간이 바뀌었어요. 코스 처음 상태로 돌아가면 원래 A를 복원할 수 있어요.'
    : !order
      ? '첫 블록은 A, 두 번째 블록은 B로 배치해 주세요.'
      : session.step === 0
        ? '아직 A와 B는 같은 재료예요. A구간을 끝까지 듣고 다음으로 이동하세요.'
        : !contrast
          ? 'A는 유지하고 B의 들리는 리듬·멜로디·코드에 변화를 만들어보세요. 두 구간 모두 소리를 남겨주세요.'
          : 'A를 유지하면서 B에 들리는 차이를 만들었어요.';
  return {
    original,
    contrast,
    edited,
    heardRepeat,
    heardContrast,
    reflected,
    detail,
    ready: edited && heard && reflected,
  };
}
export function advanceThirdSong(
  session: ThirdSongSession,
  project: Project,
): { session: ThirdSongSession; project: Project } {
  if (session.step >= 3 || !thirdSongStatus(session, project).ready)
    throw new Error('구간 배치와 만들기·듣기를 마친 뒤 진행해 주세요.');
  const next = session.step === 0 ? selectSection(project, 'B') : project;
  return {
    project: next,
    session: {
      ...session,
      project: next,
      step: (session.step + 1) as 1 | 2 | 3,
      heard: session.step < 2 ? [] : session.heard,
      reflection: session.step < 2 ? null : session.reflection,
    },
  };
}
export function completeThirdSong(session: ThirdSongSession, saved: Project): ThirdSongSession {
  return session.step === 3 && thirdSongStatus(session, saved).ready
    ? { ...session, project: saved, step: 4 }
    : session;
}
export function resetThirdSong(session: ThirdSongSession, project: Project) {
  const restored = selectSection(
    setArrangementOrder(
      updateSection(updateSection(project, 'A', session.baseline), 'B', session.baseline),
      ['A', 'A'],
    ),
    'A',
  );
  return { ...session, project: restored, step: 0 as const, heard: [], reflection: null };
}
export function parseThirdSong(value: unknown): ThirdSongSession | null {
  if (value === undefined || value === null) return null;
  const s = value as ThirdSongSession;
  if (
    s.version !== 1 ||
    !Number.isInteger(s.step) ||
    s.step < 0 ||
    s.step > 4 ||
    typeof s.paused !== 'boolean' ||
    !Array.isArray(s.heard) ||
    s.heard.length > 16 ||
    !s.heard.every((k) => typeof k === 'string' && k.length < 20000) ||
    (s.reflection !== null &&
      !arrangementReflections.includes(s.reflection as (typeof arrangementReflections)[number]))
  )
    throw new Error('세 번째 곡 코스 기록을 읽을 수 없어요.');
  const project = parseProject(s.project);
  if (!project.arrangement) throw new Error('세 번째 곡의 구간 데이터가 없어요.');
  return {
    version: 1,
    step: s.step,
    project,
    baseline: parseMusicSection(s.baseline),
    heard: [...s.heard],
    reflection: s.reflection,
    paused: s.paused,
  };
}
