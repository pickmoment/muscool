import { describe, expect, it } from 'vitest';
import {
  advanceFirstSong,
  auditionKey,
  auditionProject,
  completeFirstSong,
  createFirstSong,
  hasHeard,
  lastMelodyIndex,
  missionStatus,
  parseFirstSong,
  reflections,
} from './firstSong';
import type { FirstSongSession } from './firstSong';
import type { Project } from './model';
function heard(session: FirstSongSession, project: Project): FirstSongSession {
  return {
    ...session,
    heard: ['before', 'after'].map((side) =>
      auditionKey(session, project, side as 'before' | 'after'),
    ),
  };
}
function rhythm() {
  let session = createFirstSong();
  const project = structuredClone(session.project);
  project.drums.hat[2] = false;
  project.drums.hat[6] = false;
  session = heard(session, project);
  return advanceFirstSong(session, project);
}
function melody() {
  let { session, project } = rhythm();
  project.melody[0] = 60;
  project.melody[4] = 64;
  project.melody[8] = 67;
  session = heard(session, project);
  return advanceFirstSong(session, project);
}
function variation() {
  let { session, project } = melody();
  project.melody[56] = 60;
  session = heard(session, project);
  return advanceFirstSong(session, project);
}
describe('첫 곡 코스의 학습 조건', () => {
  it('시작만으로 미션이 완료되지 않고 듣기 없이 단계를 건너뛸 수 없다', () => {
    const session = createFirstSong();
    const project = structuredClone(session.project);
    expect(missionStatus(session, project).ready).toBe(false);
    project.drums.hat[2] = false;
    project.drums.hat[6] = false;
    expect(missionStatus(session, project).edited).toBe(true);
    expect(() => advanceFirstSong(session, project)).toThrow();
  });
  it('하이햇은 두 개 이상 지우고 일부 소리를 남겨야 한다', () => {
    const session = createFirstSong();
    const project = structuredClone(session.project);
    project.drums.hat[0] = false;
    expect(missionStatus(session, project).edited).toBe(false);
    project.drums.hat.fill(false, 0, 16);
    expect(missionStatus(session, project).edited).toBe(false);
  });
  it('리듬 단계에서 킥과 스네어를 바꾸면 하이햇에 집중하도록 안내한다', () => {
    const session = createFirstSong();
    const project = structuredClone(session.project);
    project.drums.hat[2] = false;
    project.drums.hat[6] = false;
    project.drums.kick[0] = false;
    expect(missionStatus(session, project).edited).toBe(false);
  });
  it('만든 첫 마디 리듬을 네 마디로 복사하고 새 기준을 저장한다', () => {
    const { session, project } = rhythm();
    expect(session.step).toBe(1);
    expect(session.heard).toEqual([]);
    for (let b = 0; b < 4; b++) expect(project.drums.hat[b * 16 + 2]).toBe(false);
    expect(session.baseline).toEqual(project);
  });
  it('멜로디는 세 음과 서로 다른 두 높이가 필요하다', () => {
    const { session, project } = rhythm();
    project.melody[0] = project.melody[4] = project.melody[8] = 60;
    expect(missionStatus(session, project).edited).toBe(false);
    project.melody[8] = 67;
    expect(missionStatus(session, project).edited).toBe(true);
  });
  it('멜로디를 반복한 뒤 마지막 마디 끝음 하나만 바꿔야 한다', () => {
    const { session, project } = melody();
    expect(lastMelodyIndex(project)).toBe(56);
    project.melody[56] = 60;
    expect(missionStatus(session, project).edited).toBe(true);
    project.melody[0] = 69;
    expect(missionStatus(session, project).edited).toBe(false);
    project.melody[0] = 60;
    project.melody[56] = null;
    expect(missionStatus(session, project).edited).toBe(false);
  });
  it('비교 단계는 전체 듣기와 감상 선택을 요구하고 잘 모르겠다는 응답도 인정한다', () => {
    const { session, project } = variation();
    expect(session.step).toBe(3);
    const listened = heard(session, project);
    expect(missionStatus(listened, project).ready).toBe(false);
    listened.reflection = reflections[2];
    expect(missionStatus(listened, project).ready).toBe(true);
    const next = advanceFirstSong(listened, project);
    expect(next.session.step).toBe(4);
    expect(missionStatus(next.session, project).ready).toBe(true);
  });
  it('내용을 다시 바꾸면 이전의 내 음악 듣기 기록이 재사용되지 않는다', () => {
    const { session, project } = variation();
    const listened = heard(session, project);
    project.melody[56] = 62;
    expect(hasHeard(listened, project, 'after')).toBe(false);
    expect(hasHeard(listened, project, 'before')).toBe(true);
  });
  it('비교 시 템포·음색·음량·반주는 동일하게 유지한다', () => {
    const { session, project } = melody();
    project.bpm = 120;
    project.instrument = 'bell';
    project.volumes.melody = 0.5;
    project.drums.hat[0] = false;
    const before = auditionProject(session, project, 'before');
    expect(before.bpm).toBe(120);
    expect(before.instrument).toBe('bell');
    expect(before.volumes).toEqual(project.volumes);
    expect(before.drums).toEqual(project.drums);
    expect(before.melody).toEqual(session.baseline.melody);
  });
  it('저장한 같은 작품만 코스를 완료하며 파일 이름 변경은 듣기 기록을 무효화하지 않는다', () => {
    const { session, project } = variation();
    const next = advanceFirstSong(
      { ...heard(session, project), reflection: reflections[0] },
      project,
    );
    const saved = { ...project, name: '진짜 첫 곡', updatedAt: Date.now() + 1000 };
    expect(completeFirstSong(next.session, { ...saved, id: 'other' }).step).toBe(4);
    expect(completeFirstSong(next.session, saved).step).toBe(5);
    saved.melody[56] = 62;
    expect(completeFirstSong(next.session, saved).step).toBe(4);
  });
  it('진도와 원본·편집본을 JSON으로 보존하고 잘못된 기록을 거부한다', () => {
    const { session } = melody();
    expect(parseFirstSong(JSON.parse(JSON.stringify(session)))).toEqual(session);
    expect(parseFirstSong(undefined)).toBeNull();
    expect(() => parseFirstSong({ ...session, step: 9 })).toThrow();
    expect(() =>
      parseFirstSong({ ...session, baseline: { ...session.baseline, id: 'wrong' } }),
    ).toThrow();
    expect(() => parseFirstSong({ ...session, reflection: '임의의 응답' })).toThrow();
  });
});
