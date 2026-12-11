import { describe, expect, it } from 'vitest';
import { createProject, parseProject, sectionOf } from './model';
import {
  audibleSectionKey,
  createArrangement,
  getSection,
  playbackFrame,
  playbackLength,
  projectBars,
  sectionKey,
  selectSection,
  setArrangementOrder,
  syncArrangement,
  updateSection,
  varySection,
} from './arrangement';

describe('A·B 구간과 편곡', () => {
  it('원본을 보존하고 독립적인 두 구간과 새 작품 ID를 만든다', () => {
    const source = createProject(),
      original = structuredClone(source),
      p = createArrangement(source);
    expect(source).toEqual(original);
    expect(p.id).not.toBe(source.id);
    expect(projectBars(p)).toBe(8);
    p.arrangement!.sections.B.drums.hat[2] = false;
    expect(p.arrangement!.sections.A.drums.hat[2]).toBe(true);
    expect(source.drums.hat[2]).toBe(true);
  });
  it('선택 구간의 편집을 보관한 뒤 다른 구간으로 이동한다', () => {
    let p = createArrangement(createProject());
    p.melody[0] = 60;
    p = selectSection(p, 'B');
    expect(p.melody[0]).toBeNull();
    p.melody[0] = 69;
    p = selectSection(p, 'A');
    expect(p.melody[0]).toBe(60);
    expect(getSection(p, 'B').melody[0]).toBe(69);
    p = selectSection(p, 'B');
    expect(p.melody[0]).toBe(69);
  });
  it('변형은 선택한 B에만 적용되고 A와 원본을 보존한다', () => {
    const p = selectSection(createArrangement(createProject()), 'B'),
      snapshot = sectionKey(getSection(p, 'A'));
    const next = varySection(p, 'space');
    expect(sectionKey(getSection(next, 'A'))).toBe(snapshot);
    expect(getSection(next, 'B').drums.hat.filter(Boolean).length).toBeLessThan(
      getSection(p, 'B').drums.hat.filter(Boolean).length,
    );
    expect(getSection(p, 'B').drums.hat[2]).toBe(true);
  });
  it('편집하지 않는 구간도 명시적으로 업데이트할 수 있다', () => {
    const p = createArrangement(createProject()),
      b = sectionOf(p);
    b.melody[12] = 72;
    const next = updateSection(p, 'B', b);
    expect(next.melody[12]).toBeNull();
    expect(selectSection(next, 'B').melody[12]).toBe(72);
  });
  it('A–A·A–B·B–A 순서대로 두 번째 구간의 음원과 로컬 스텝을 해결한다', () => {
    let p = createArrangement(createProject());
    const b = getSection(p, 'B');
    b.melody[0] = 69;
    b.harmony.chords[0] = 'Am';
    b.instrument = 'bell';
    b.volumes.melody = 0.4;
    p = updateSection(p, 'B', b);
    expect(playbackFrame(p, 64, true)?.section.melody[0]).toBe(69);
    expect(playbackFrame(p, 64, true)?.section.harmony.chords[0]).toBe('Am');
    expect(playbackFrame(p, 64, true)?.section.instrument).toBe('bell');
    expect(playbackFrame(p, 64, true)?.section.volumes.melody).toBe(0.4);
    expect(playbackFrame(p, 64, true)?.step).toBe(0);
    expect(
      playbackFrame(setArrangementOrder(p, ['A', 'A']), 64, true)?.section.melody[0],
    ).toBeNull();
    const ba = setArrangementOrder(p, ['B', 'A']);
    expect(playbackFrame(ba, 0, true)?.section.melody[0]).toBe(69);
    expect(playbackFrame(ba, 64, true)?.section.melody[0]).toBeNull();
  });
  it('8마디 전체와 4마디 편집기의 재생 범위를 구별한다', () => {
    const p = createArrangement(createProject());
    expect(playbackLength(p)).toBe(64);
    expect(playbackLength(p, true)).toBe(128);
    expect(playbackFrame(p, 127, true)?.step).toBe(63);
    expect(playbackFrame(p, 128, true)).toBeNull();
    expect(playbackFrame(p, 64)).toBeNull();
    expect(playbackFrame(p, -1, true)).toBeNull();
  });
  it('음소거 파트나 같은 바탕음만 바꾼 경우에는 들리는 차이가 없다고 본다', () => {
    const a = sectionOf(createProject());
    a.volumes.melody = 0;
    const b = sectionOf(a);
    b.melody[0] = 72;
    expect(audibleSectionKey(a)).toBe(audibleSectionKey(b));
    a.volumes.drums = 0;
    a.volumes.chords = 0;
    a.harmony = { chords: ['C', null, null, null], bass: true };
    b.volumes = { ...a.volumes };
    b.harmony = { chords: ['Cm', null, null, null], bass: true };
    expect(audibleSectionKey(a)).toBe(audibleSectionKey(b));
    b.harmony.chords[0] = 'G';
    expect(audibleSectionKey(a)).not.toBe(audibleSectionKey(b));
  });
});
describe('작품 파일 v3 호환', () => {
  it('v1·v2는 원래 네 마디를 유지하고 편곡 없이 읽는다', () => {
    const p = createProject();
    p.melody[0] = 60;
    const v2 = parseProject({ ...p, version: 2, arrangement: undefined });
    const v1 = parseProject({
      ...p,
      version: 1,
      arrangement: undefined,
      harmony: undefined,
      volumes: { drums: 0.75, melody: 0.65 },
    });
    expect(v1.arrangement).toBeNull();
    expect(v2.arrangement).toBeNull();
    expect(v2.melody).toEqual(p.melody);
    expect(v1.id).toBe(p.id);
    expect(v2.version).toBe(3);
  });
  it('두 구간과 순서를 JSON으로 왕복하고 저장되지 않은 활성 구간 편집도 보존한다', () => {
    let p = selectSection(createArrangement(createProject()), 'B');
    p.melody[4] = 67;
    p = setArrangementOrder(p, ['B', 'A']);
    const parsed = parseProject(JSON.parse(JSON.stringify(p)));
    expect(parsed).toEqual(syncArrangement(p));
    expect(getSection(parsed, 'B').melody[4]).toBe(67);
    expect(getSection(parsed, 'A').melody[4]).toBeNull();
    parsed.arrangement!.sections.A.drums.hat[0] = false;
    expect(p.arrangement!.sections.A.drums.hat[0]).toBe(true);
  });
  it.each([
    { active: 'C' },
    { order: ['A'] },
    { order: ['A', 'B', 'A'] },
    { order: ['A', 'C'] },
    { sections: { A: {}, B: {} } },
  ])('잘못된 편곡 정보를 거부한다: %j', (invalid) => {
    const p = createArrangement(createProject());
    expect(() => parseProject({ ...p, arrangement: { ...p.arrangement, ...invalid } })).toThrow();
  });
});
