import { describe, expect, it } from 'vitest';
import { backingNotes, CHORDS, isChordId } from './chords';
import { createProject, melodyPreset, parseProject } from './model';
import { auditionKey, createFirstSong, parseFirstSong } from './firstSong';

describe('작품 v1 → v2 호환', () => {
  it('원본의 곡과 ID·시각을 보존하고 반주를 꺼진 상태로 변환한다', () => {
    const p = createProject();
    p.melody = melodyPreset();
    const legacy = {
      ...p,
      version: 1,
      volumes: { drums: p.volumes.drums, melody: p.volumes.melody },
      harmony: undefined,
    };
    const next = parseProject(legacy);
    expect(next.version).toBe(3);
    expect(next.drums).toEqual(p.drums);
    expect(next.melody).toEqual(p.melody);
    expect(next.id).toBe(p.id);
    expect(next.updatedAt).toBe(p.updatedAt);
    expect(next.harmony).toEqual({ chords: [null, null, null, null], bass: false });
    expect(legacy.version).toBe(1);
    expect(legacy.harmony).toBeUndefined();
  });
  it('반주가 포함된 JSON을 손실 없이 왕복하고 중첩 참조도 분리한다', () => {
    const p = createProject();
    p.harmony = { chords: ['C', 'Cm', 'F', 'Am'], bass: true };
    const next = parseProject(JSON.parse(JSON.stringify(p)));
    expect(next).toEqual(p);
    next.harmony.chords[0] = 'G';
    expect(p.harmony.chords[0]).toBe('C');
  });
  it.each([
    { harmony: undefined },
    { harmony: { chords: ['C'], bass: true } },
    { harmony: { chords: ['X', 'C', 'C', 'G'], bass: true } },
    { harmony: { chords: ['__proto__', null, null, null], bass: false } },
    { harmony: { chords: ['C', 'G', 'F', 'Am'], bass: 'true' } },
    { volumes: { drums: 1, melody: 1, chords: -1, bass: 0.5 } },
    { volumes: { drums: 1, melody: 1, chords: 0.5, bass: Infinity } },
  ])('손상된 새 반주 데이터를 거부한다: %j', (data) => {
    expect(() => parseProject({ ...createProject(), ...data })).toThrow();
  });
  it('기존 첫 곡 코스의 반주 없는 듣기 키를 유지한다', () => {
    const session = createFirstSong(),
      p = session.project;
    const oldKey = JSON.stringify([
      0,
      'before',
      p.bpm,
      p.instrument,
      { drums: p.volumes.drums, melody: p.volumes.melody },
      ...Object.values(p.drums).map((r) => r.slice(0, 16)),
      p.melody.slice(0, 16),
    ]);
    const legacy = (project: typeof p) => ({
      ...project,
      version: 1,
      harmony: undefined,
      volumes: { drums: project.volumes.drums, melody: project.volumes.melody },
    });
    const parsed = parseFirstSong({
      ...session,
      project: legacy(p),
      baseline: legacy(session.baseline),
      heard: [oldKey],
    })!;
    expect(auditionKey(parsed, parsed.project, 'before')).toBe(oldKey);
    parsed.project.harmony.chords[0] = 'C';
    expect(auditionKey(parsed, parsed.project, 'before')).not.toBe(oldKey);
  });
});
describe('화음과 자동 베이스', () => {
  it('장·단화음의 가운데 음은 반음 차이이며 바탕음은 같다', () => {
    expect(CHORDS.C.notes).toEqual([48, 52, 55]);
    expect(CHORDS.Cm.notes).toEqual([48, 51, 55]);
    expect(CHORDS.C.root).toBe(CHORDS.Cm.root);
    expect(isChordId('__proto__')).toBe(false);
    expect(isChordId('G')).toBe(true);
  });
  it('코드가 놓인 마디의 1·3박에서만 울리고 쉼에는 베이스도 없다', () => {
    const harmony = { chords: ['C', 'G', null, 'Am'] as const, bass: true };
    const h = { ...harmony, chords: [...harmony.chords] };
    const events = Array.from({ length: 64 }, (_, s) => backingNotes(h, s));
    expect(events.flatMap((event, s) => (event ? [s] : []))).toEqual([0, 8, 16, 24, 48, 56]);
    expect(events[16]?.bass).toBe(43);
    expect(events[48]?.bass).toBe(33);
    expect(backingNotes(h, -1)).toBeNull();
    expect(backingNotes(h, 64)).toBeNull();
  });
  it('베이스를 꺼도 화음은 유지한다', () => {
    const h = { chords: ['F', null, null, null] as ('F' | null)[], bass: false };
    expect(backingNotes(h, 0)).toEqual({ chord: CHORDS.F.notes, bass: null });
  });
});
