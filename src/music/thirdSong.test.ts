import { describe, expect, it } from 'vitest';
import { createProject } from './model';
import { getSection, selectSection, setArrangementOrder, varySection } from './arrangement';
import {
  advanceThirdSong,
  arrangementReflections,
  completeThirdSong,
  createThirdSong,
  parseThirdSong,
  resetThirdSong,
  thirdSongAudition,
  thirdSongKey,
  thirdSongStatus,
} from './thirdSong';
import type { ThirdSongSession } from './thirdSong';
import type { Project } from './model';
function heard(s: ThirdSongSession, p: Project) {
  return { ...s, heard: (['repeat', 'contrast'] as const).map((side) => thirdSongKey(s, p, side)) };
}
function readyForContrast() {
  let s = createThirdSong(createProject()),
    p = setArrangementOrder(s.project, ['A', 'B']);
  s = heard(s, p);
  return advanceThirdSong(s, p);
}
function readyForComparison() {
  let { session: s, project: p } = readyForContrast();
  p = varySection(p, 'space');
  s = heard(s, p);
  return advanceThirdSong(s, p);
}
describe('세 번째 곡 코스', () => {
  it('원래 작품을 보존하고 A–A에서 시작하며 A–B 배치와 듣기를 요구한다', () => {
    const source = createProject(),
      original = structuredClone(source),
      s = createThirdSong(source);
    expect(source).toEqual(original);
    expect(s.project.id).not.toBe(source.id);
    expect(s.project.arrangement!.order).toEqual(['A', 'A']);
    expect(thirdSongStatus(heard(s, s.project), s.project).ready).toBe(false);
    const p = setArrangementOrder(s.project, ['A', 'B']);
    expect(thirdSongStatus(s, p).ready).toBe(false);
    expect(thirdSongStatus(heard(s, p), p).ready).toBe(true);
  });
  it('들리는 소리가 없는 작품에는 코스용 예시만 넣는다', () => {
    const source = createProject();
    source.volumes = { drums: 0, melody: 0, chords: 0, bass: 0 };
    const s = createThirdSong(source);
    expect(s.project.melody.some((n) => n !== null)).toBe(true);
    expect(s.project.volumes.drums).toBeGreaterThan(0);
    expect(source.melody.every((n) => n === null)).toBe(true);
  });
  it('준비를 마치면 B구간을 선택하고, 들리는 변형과 B 듣기를 확인한다', () => {
    let { session, project } = readyForContrast();
    expect(session.step).toBe(1);
    expect(project.arrangement!.active).toBe('B');
    expect(thirdSongStatus(session, project).ready).toBe(false);
    project = varySection(project, 'space');
    expect(thirdSongStatus(session, project).edited).toBe(true);
    expect(thirdSongStatus(session, project).ready).toBe(false);
    expect(thirdSongStatus(heard(session, project), project).ready).toBe(true);
  });
  it('A를 바꾸거나 소리를 꺼서 생긴 무음 구간은 미션을 통과하지 않는다', () => {
    let { session, project } = readyForContrast();
    project = varySection(project, 'space', 'A');
    expect(thirdSongStatus(heard(session, project), project).original).toBe(false);
    const next = readyForContrast();
    project = next.project;
    project.volumes.drums = 0;
    expect(thirdSongStatus(heard(next.session, project), project).edited).toBe(false);
  });
  it('A–A 비교는 저장된 A–B 배치와 B의 소리를 바꾸지 않는다', () => {
    const { session, project } = readyForComparison(),
      copy = structuredClone(project);
    const aa = thirdSongAudition(session, project, 'repeat'),
      ab = thirdSongAudition(session, project, 'contrast');
    expect(aa.project.arrangement!.order).toEqual(['A', 'A']);
    expect(ab.project.arrangement!.order).toEqual(['A', 'B']);
    expect(aa.range.end).toBe(128);
    expect(project).toEqual(copy);
    expect(getSection(aa.project, 'B')).toEqual(getSection(project, 'B'));
  });
  it('두 흐름을 듣고 감상을 고른 뒤 같은 작품을 저장해야 완료한다', () => {
    let { session, project } = readyForComparison();
    session = heard(session, project);
    expect(thirdSongStatus(session, project).ready).toBe(false);
    session.reflection = arrangementReflections[2];
    const next = advanceThirdSong(session, project);
    expect(next.session.step).toBe(3);
    expect(completeThirdSong(next.session, { ...project, id: 'other' }).step).toBe(3);
    expect(completeThirdSong(next.session, { ...project, name: '나의 8마디' }).step).toBe(4);
    project = varySection(project, 'chord');
    expect(completeThirdSong(next.session, project).step).toBe(3);
  });
  it('구간 선택만 바꾸는 것은 같은 음악이며 편집하면 해당 듣기 기록을 다시 요구한다', () => {
    const { session, project } = readyForComparison(),
      listened = heard(session, project);
    expect(thirdSongKey(session, selectSection(project, 'A'), 'contrast')).toBe(
      thirdSongKey(session, project, 'contrast'),
    );
    const changed = varySection(project, 'chord');
    expect(thirdSongStatus(listened, changed).heardContrast).toBe(false);
    expect(thirdSongStatus(listened, changed).heardRepeat).toBe(true);
  });
  it('처음으로 되돌리면 원래 A와 B·배치를 복원하며 새로고침용 기록도 왕복한다', () => {
    const { session, project } = readyForComparison(),
      reset = resetThirdSong(session, project);
    expect(reset.step).toBe(0);
    expect(reset.project.arrangement!.order).toEqual(['A', 'A']);
    expect(getSection(reset.project, 'A')).toEqual(getSection(reset.project, 'B'));
    expect(parseThirdSong(JSON.parse(JSON.stringify(session)))).toEqual(session);
    expect(parseThirdSong(undefined)).toBeNull();
    expect(() =>
      parseThirdSong({ ...session, project: { ...project, arrangement: null } }),
    ).toThrow();
    expect(() => parseThirdSong({ ...session, step: 9 })).toThrow();
  });
});
