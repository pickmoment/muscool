import { describe, expect, it } from 'vitest';
import { createProject, melodyPreset } from './model';
import {
  advanceSecondSong,
  completeSecondSong,
  createSecondSong,
  harmonyReflections,
  parseSecondSong,
  secondSongAudition,
  secondSongKey,
  secondSongStatus,
} from './secondSong';
import type { SecondSongSession } from './secondSong';
import type { Project } from './model';
function heard(s: SecondSongSession, p: Project) {
  return { ...s, heard: (['before', 'after'] as const).map((side) => secondSongKey(s, p, side)) };
}
function chords() {
  let s = createSecondSong(createProject());
  const p = structuredClone(s.project);
  p.harmony.chords = ['C', 'G', 'C', 'G'];
  s = heard(s, p);
  return { session: advanceSecondSong(s, p), project: p };
}
function bass() {
  let { session: s, project: p } = chords();
  p.harmony.bass = true;
  s = heard(s, p);
  return { session: advanceSecondSong(s, p), project: p };
}
function cadence() {
  let { session: s, project: p } = bass();
  p.harmony.chords[3] = 'C';
  s = heard(s, p);
  return { session: advanceSecondSong(s, p), project: p };
}
describe('두 번째 곡 코스', () => {
  it('기존 작품은 그대로 두고 새 ID로 복사하며 멜로디가 없을 때만 예시를 넣는다', () => {
    const source = createProject();
    source.melody = melodyPreset();
    source.harmony.chords[0] = 'Am';
    const snapshot = structuredClone(source),
      s = createSecondSong(source);
    expect(source).toEqual(snapshot);
    expect(s.project.id).not.toBe(source.id);
    expect(s.project.melody).toEqual(source.melody);
    expect(s.project.harmony.chords).toEqual([null, null, null, null]);
    expect(createSecondSong(createProject()).project.melody.filter((n) => n !== null)).toHaveLength(
      16,
    );
  });
  it('정해진 코드 두 개와 실제 듣기 모두 필요하다', () => {
    const s = createSecondSong(createProject()),
      p = structuredClone(s.project);
    expect(() => advanceSecondSong(s, p)).toThrow();
    p.harmony.chords = ['C', 'G', 'C', 'G'];
    expect(secondSongStatus(s, p).edited).toBe(true);
    expect(secondSongStatus(s, p).ready).toBe(false);
    expect(secondSongStatus(heard(s, p), p).ready).toBe(true);
  });
  it('베이스 단계는 원래 코드 진행을 유지한다', () => {
    const { session, project } = chords();
    expect(secondSongStatus(session, project).edited).toBe(false);
    project.harmony.bass = true;
    expect(secondSongStatus(session, project).edited).toBe(true);
    project.harmony.chords[1] = 'Am';
    expect(secondSongStatus(session, project).edited).toBe(false);
  });
  it('끝맺음 단계는 마지막 G만 C로 바꾸고 베이스를 유지한다', () => {
    const { session, project } = bass();
    project.harmony.chords[3] = 'C';
    expect(secondSongStatus(session, project).edited).toBe(true);
    project.harmony.chords[0] = 'G';
    expect(secondSongStatus(session, project).edited).toBe(false);
  });
  it('A/B는 같은 멜로디·템포·음량으로 마지막 화음만 비교한다', () => {
    const { session, project } = cadence();
    project.bpm = 110;
    const a = secondSongAudition(session, project, 'before'),
      b = secondSongAudition(session, project, 'after');
    expect(a.melody).toEqual(b.melody);
    expect(a.drums).toEqual(b.drums);
    expect(a.bpm).toBe(b.bpm);
    expect(a.volumes).toEqual(b.volumes);
    expect(a.harmony.chords).toEqual(['C', 'G', 'C', 'G']);
    expect(b.harmony.chords).toEqual(['C', 'G', 'C', 'C']);
  });
  it('아직 모르겠다는 감상도 인정하고 성공적으로 저장한 같은 작품만 완료한다', () => {
    let { session, project } = cadence();
    session = heard(session, project);
    expect(secondSongStatus(session, project).ready).toBe(false);
    session.reflection = harmonyReflections[2];
    session = advanceSecondSong(session, project);
    expect(session.step).toBe(4);
    expect(completeSecondSong(session, { ...project, id: 'other' }).step).toBe(4);
    expect(completeSecondSong(session, { ...project, name: '나의 반주' }).step).toBe(5);
  });
  it('다시 편집하거나 소리를 음소거하면 이전 듣기로 완료할 수 없다', () => {
    let { session, project } = cadence();
    session = { ...heard(session, project), reflection: harmonyReflections[0] };
    session = advanceSecondSong(session, project);
    project.volumes.bass = 0;
    expect(secondSongStatus(session, project).ready).toBe(false);
    project.volumes.bass = 0.55;
    project.harmony.chords[0] = 'G';
    expect(completeSecondSong(session, project).step).toBe(4);
  });
  it('진도와 두 버전을 직렬화하고 잘못된 기록을 거부한다', () => {
    const { session } = cadence();
    expect(parseSecondSong(JSON.parse(JSON.stringify(session)))).toEqual(session);
    expect(parseSecondSong(undefined)).toBeNull();
    expect(() => parseSecondSong({ ...session, step: 6 })).toThrow();
    expect(() =>
      parseSecondSong({ ...session, baseline: { ...session.baseline, id: 'wrong' } }),
    ).toThrow();
  });
});
