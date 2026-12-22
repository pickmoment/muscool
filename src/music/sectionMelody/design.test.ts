import { describe, expect, it } from 'vitest';
import { sounds } from '../../audio/score';
import { barGrid, divisions, signatures, type Signature } from '../meter';
import { motifSong } from '../motif';
import { preview } from '../sectionPreview';
import {
  barNotes,
  changeMeter,
  melodyDuration,
  newSong,
  parseSong,
  partBars,
  resizePart,
  type Part,
} from '../song';
import { defaults, design, extend, maxTarget } from './design';

function starter() {
  const song = motifSong([0, 2, 1, 4], { minor: true, tonic: 2 }, 'dotted', 'step');
  const p = song.parts[0];
  p.harmony = {
    chords: ['Dm', 'A7'],
    bass: true,
    patterns: [null, { style: 'pop-steady', chords: [0, 6], bass: [0, 8] }],
  };
  p.drums.kick[8] = true;
  p.bassline = Array(32).fill(null);
  p.bassline[5] = 38;
  return song;
}

function attacks(part: Part) {
  return part.melody.flatMap((n, i) =>
    n == null ? [] : [[i, melodyDuration(part, i), part.strengths[i]]],
  );
}

describe('구간 멜로디 통합 설계', () => {
  it('두 마디를 보존하면서 8마디까지 세 후보를 만들고 다른 구간과 반주를 보존한다', () => {
    const song = starter();
    song.parts.unshift(newSong(-1, 3).parts[0]);
    song.parts.push(newSong(-1, 4).parts[0]);
    const before = structuredClone(song);
    const opts = { ...defaults(song, 1), target: 8, keepSource: true };
    const result = design(song, 1, opts);
    expect(result.protectedBars).toEqual([0, 1]);
    expect(result.choices).toHaveLength(3);
    expect(result.choices[0].bars.map((b) => b.label)).toEqual([
      'A',
      'A',
      'A′',
      'A′',
      'B',
      'B',
      'A″',
      'A″',
    ]);
    const expected = resizePart(before.parts[1], 8, 4);
    for (const { draft, count } of result.choices) {
      expect(count).toBe(6);
      const p = draft.parts[1];
      for (const key of ['melody', 'lengths', 'strengths'] as const)
        expect(p[key].slice(0, 32)).toEqual(before.parts[1][key]);
      expect({
        ...p,
        melody: expected.melody,
        lengths: expected.lengths,
        strengths: expected.strengths,
      }).toEqual(expected);
      expect(draft.parts[0]).toEqual(before.parts[0]);
      expect(draft.parts[2]).toEqual(before.parts[2]);
      expect(parseSong(draft)).toEqual(draft);
      expect(preview(draft, 1, '앞뒤 한 마디 포함').range).toMatchObject({ start: 32, end: 192 });
    }
    expect(song).toEqual(before);
  });

  it('마디 경계에서 잠긴 음의 꼬리와 앞 마디에서 이어진 음을 모두 보존한다', () => {
    const song = newSong(-1, 5);
    const part = song.parts[0];
    for (const [i, midi, length] of [
      [14, 60, 9],
      [21, 64, 3],
      [46, 72, 7],
      [62, 69, 9],
      [65, 68, 2],
    ]) {
      part.melody[i] = midi;
      part.lengths[i] = length;
    }
    const result = design(song, 0, {
      ...defaults(song, 0),
      source: '새 선율',
      locked: [0, 3],
      rhythm: '새 리듬',
    });
    for (const { draft } of result.choices) {
      const p = draft.parts[0];
      for (const bar of [0, 3]) expect(barNotes(p, bar)).toEqual(barNotes(part, bar));
      for (const i of [14, 46, 62]) expect(melodyDuration(p, i)).toBe(melodyDuration(part, i));
      expect(p.melody[46]).toBe(72);
      expect(parseSong(draft)).toEqual(draft);
    }
  });

  it('기존 리듬은 음의 시작·길이·세기를 유지하고, 기존 멜로디 보호는 빈 마디만 채운다', () => {
    const song = starter();
    const [p] = song.parts;
    const options = defaults(song, 0);
    const result = design(song, 0, { ...options, source: '모티프', rhythm: '기존 리듬' });
    for (const c of result.choices) expect(attacks(c.draft.parts[0])).toEqual(attacks(p));
    const fill = design(song, 0, {
      ...options,
      source: '새 선율',
      protect: true,
      target: 4,
      locked: [3],
    });
    expect(fill.locked).toEqual([0, 1, 3]);
    expect(fill.choices[0].changed).toEqual([false, false, true, false]);
    const same = design(song, 0, { ...options, protect: true });
    expect(same.choices).toHaveLength(1);
    expect(same.choices[0].draft).toEqual(song);
  });

  it('정점으로 올라가는 질문과 응답에서 마디 안의 음정 움직임이 남는다', () => {
    const song = motifSong([0, 2, 1, 4], {}, 'even', 'step');
    const { bars } = design(song, 0, {
      ...defaults(song, 0),
      source: '새 선율',
      target: 8,
      form: '질문과 응답',
      contour: '정점형',
      locked: [7],
    }).choices[0];
    for (const bar of bars.slice(2, 4)) {
      expect(new Set(bar.notes.map((n) => n.midi)).size).toBeGreaterThan(1);
    }
  });

  it('원형 반복에서 중복안을 합치고 반음계 소재도 유지한다', () => {
    const song = starter();
    song.parts[0].melody[0] = 61;
    const result = design(song, 0, {
      ...defaults(song, 0),
      target: 4,
      keepSource: true,
      technique: '반복',
      followChords: false,
    });
    expect(result.choices).toHaveLength(1);
    const p = result.choices[0].draft.parts[0];
    expect(p.melody.slice(0, 32)).toEqual(p.melody.slice(32));
    expect(p.melody[32]).toBe(61);
  });

  it('비어 있는 구간의 음역과 절정, 단독 재생과 저장 형식을 모든 격자에서 확인한다', () => {
    for (const signature of Object.keys(signatures) as Signature[])
      for (const division of divisions) {
        const meter = { signature, division };
        const song = changeMeter(newSong(-1, 4), meter)!;
        const p = song.parts[0];
        p.volumes.melody = 0;
        p.dropout = true;
        const opts = defaults(song, 0);
        expect(opts.source).toBe('새 선율');
        const { draft } = design(song, 0, {
          ...opts,
          low: 55,
          center: 60,
          high: 72,
          peak: 2,
          contour: '정점형',
        }).choices[0];
        const m = draft.parts[0].melody;
        const ns = m.filter((n) => n !== null);
        expect(Math.min(...ns)).toBeGreaterThanOrEqual(55);
        expect(Math.max(...ns)).toBeLessThanOrEqual(72);
        const { score, range } = preview(draft, 0, '멜로디만');
        expect(range.solo).toBe('melody');
        expect(
          sounds(
            score,
            m.findIndex((n) => n !== null),
          ).some((s) => s.channel === 0),
        ).toBe(true);
        expect(Math.floor(m.indexOf(Math.max(...ns)) / barGrid(meter).steps)).toBe(2);
        expect(parseSong(draft)).toEqual(draft);
      }
  });
  it('길이를 줄이거나 전체 마디 상한을 초과하지 않으며 원래 끝음이 길어지지 않는다', () => {
    const song = newSong(-1, 1);
    song.parts.push(newSong(-1, 3).parts[0]);
    song.parts[0].melody[15] = 72;
    song.parts[0].lengths[15] = 5;
    expect(maxTarget(song, 0)).toBe(125);
    const p = extend(song, 0, 125).parts[0];
    expect(partBars(p)).toBe(125);
    expect(melodyDuration(p, 15)).toBe(1);
    expect(() => extend(song, 0, 126)).toThrow();
    expect(() => extend(song, 0, 0)).toThrow();
  });
});
