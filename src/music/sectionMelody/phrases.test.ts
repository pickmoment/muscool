import { describe, expect, it } from 'vitest';
import { barGrid, divisions, signatures, type Signature } from '../meter';
import { inMajor, isPitch } from '../pitches';
import { changeMeter, newSong } from '../song';
import { relativeMajor } from '../tonality';
import { phrases } from './phrases';
import { techniques, type Settings } from './types';

const settings: Settings = {
  source: '내 마디',
  start: 0,
  span: 2,
  motif: [60, 64, 62, 67],
  contour: '원형',
  technique: '자동',
  form: '반복과 변형',
  interval: '혼합형',
  rhythm: '소재 리듬',
  followChords: false,
  low: 48,
  center: 65,
  high: 84,
  peak: null,
  locked: [0, 1],
};

function fixture(bars = 8, start = 0) {
  const song = newSong(-1, bars);
  const part = song.parts[0];
  for (const [step, midi, length, strength] of [
    [2, 60, 4, 92],
    [8, 64, 6, 74],
    [14, 67, 4, 68],
    [20, 69, 4, 70],
    [24, 65, 6, 83],
  ]) {
    const i = step + start * 16;
    part.melody[i] = midi;
    part.lengths[i] = length;
    part.strengths[i] = strength;
  }
  return song;
}

describe('구간 멜로디 악구 구성', () => {
  it('두 마디를 보존하면서 8마디의 세 가지 다른 발전안을 일관되게 만든다', () => {
    const song = fixture();
    const original = structuredClone(song);
    const options = [0, 1, 2].map((v) => phrases(song, 0, settings, v));
    expect(options[0].map((b) => b.label)).toEqual(['A', 'A', 'A′', 'A′', 'B', 'B', 'A″', 'A″']);
    expect(new Set(options.map((bars) => JSON.stringify(bars.flatMap((b) => b.notes)))).size).toBe(
      3,
    );
    for (const [v, bars] of options.entries()) {
      expect(bars.slice(0, 2)).toEqual(options[0].slice(0, 2));
      expect(bars.every((b) => b.notes.length > 0)).toBe(true);
      expect(phrases(song, 0, settings, v)).toEqual(bars);
    }
    expect(song).toEqual(original);
  });

  it('중간의 소재 앞뒤를 채우고 소재 안의 쉼과 마디를 넘는 음을 반복한다', () => {
    const song = fixture(7, 3);
    const s: Settings = { ...settings, technique: '반복', start: 3, locked: [3, 4] };
    const bars = phrases(song, 0, s, 0);
    expect(bars[1].notes).toEqual(bars[3].notes);
    expect(bars[2].notes).toEqual(bars[4].notes);
    expect(bars[3].notes.at(-1)).toEqual({ step: 14, midi: 67, length: 4, strength: 68 });
    expect(bars[6].notes).toEqual(bars[4].notes);
    expect(bars[0].notes).toEqual(bars[4].notes);
    song.parts[0].melody.fill(null, 4 * 16, 5 * 16);
    const rests = phrases(song, 0, s, 0);
    expect(rests[6].notes).toEqual([]);
  });

  it('역행은 음의 길이, 쉼, 세기를 포함한 두 마디 악구 전체를 거꾸로 배치한다', () => {
    const bars = phrases(fixture(), 0, { ...settings, technique: '역행' }, 0);
    expect(bars[2].notes[0]).toEqual({ step: 2, midi: 65, length: 6, strength: 83 });
    expect(bars[2].notes.at(-1)).toEqual({ step: 14, midi: 67, length: 4, strength: 68 });
    expect(bars[3].notes.at(-1)).toEqual({ step: 10, midi: 60, length: 4, strength: 92 });
  });

  it('반전의 축은 첫 음이고 동형진행은 조성 안에서 음계 단위로 옮긴다', () => {
    const song = fixture();
    const inverted = phrases(song, 0, { ...settings, technique: '반전' }, 0);
    expect(inverted[2].notes.map((n) => n.midi)).toEqual([60, 56, 53]);
    const ascending = phrases(song, 0, { ...settings, technique: '동형진행' }, 0);
    expect(ascending[2].notes.map((n) => n.midi)).toEqual([62, 65, 69]);
    expect(ascending[4].notes.map((n) => n.midi)).toEqual([64, 67, 71]);
  });

  it('확대는 두 배 길이로 이어지고 축소는 같은 구간에 두 번 들어간다', () => {
    const song = fixture();
    const expand = phrases(song, 0, { ...settings, technique: '확대' }, 0);
    expect(
      expand.slice(2, 6).flatMap((b, i) => b.notes.map((n) => [i * 16 + n.step, n.length])),
    ).toEqual([
      [4, 8],
      [16, 12],
      [28, 8],
      [40, 8],
      [48, 12],
    ]);
    const contract = phrases(song, 0, { ...settings, technique: '축소' }, 0);
    expect(contract[2].notes.map((n) => [n.step, n.length])).toEqual([
      [1, 2],
      [4, 3],
      [7, 2],
      [10, 2],
      [12, 3],
    ]);
    expect(contract[2].notes).toEqual(contract[3].notes);
  });

  it('소재 자체도 잠금이 없으면 발전시키고 분할과 장식음을 구분한다', () => {
    const song = fixture(2);
    const s: Settings = { ...settings, locked: [] };
    const split = phrases(song, 0, { ...s, technique: '분할' }, 0);
    const ornament = phrases(song, 0, { ...s, technique: '장식' }, 0);
    expect(split[0].notes.slice(0, 2).map((n) => [n.midi, n.length])).toEqual([
      [60, 2],
      [60, 2],
    ]);
    expect(ornament[0].notes.slice(0, 2).map((n) => [n.midi, n.length])).toEqual([
      [60, 3],
      [62, 1],
    ]);
    expect(phrases(song, 0, s, 0)[0].technique).not.toBe('반복');
  });

  it('모티프의 리듬 세 가지를 유지하고 새 가락은 단조 음계에 맞춘다', () => {
    const song = { ...newSong(-1, 8), tonic: 9, minor: true };
    const s: Settings = { ...settings, source: '모티프', locked: [] };
    for (const [v, starts] of [
      [0, 4, 8, 12],
      [0, 6, 8, 14],
      [0, 3, 6, 10],
    ].entries()) {
      const first = phrases(song, 0, s, v)[0];
      expect(first.notes.map((n) => n.step)).toEqual(starts);
      expect(first.notes.map((n) => n.midi)).toEqual(s.motif);
      const generated = phrases(song, 0, { ...s, source: '새 선율' }, v);
      expect(generated[0].notes.every((n) => inMajor(n.midi, relativeMajor(song)))).toBe(true);
    }
    const answer = phrases(song, 0, { ...s, form: '질문과 응답' }, 0);
    expect(answer[1].notes.at(-1)!.midi % 12).toBe(11);
    expect(answer[3].notes.at(-1)!.midi % 12).toBe(9);
    const closed = phrases(song, 0, { ...s, form: '전개와 종결' }, 0);
    expect(closed[7].notes.at(-1)!.midi % 12).toBe(9);
  });

  it('기존 리듬 모드는 유지한 음의 꼬리와 세기를 보존하고 나머지를 채운다', () => {
    const song = fixture();
    const p = song.parts[0];
    p.melody[46] = 55;
    p.lengths[46] = 8;
    p.strengths[46] = 111;
    const bars = phrases(song, 0, { ...settings, rhythm: '기존 리듬', technique: '동형진행' }, 0);
    expect(bars[2].notes).toMatchObject([{ step: 14, length: 8, strength: 111 }]);
    expect(bars[3].notes[0].step).toBeGreaterThanOrEqual(6);
    expect(bars[4].notes.length).toBeGreaterThan(0);
  });

  it('모든 박자와 분할에서 음표가 겹치거나 구간을 벗어나지 않는다', () => {
    for (const signature of Object.keys(signatures) as Signature[]) {
      for (const division of divisions) {
        const song = changeMeter(newSong(-1, 7), { signature, division })!;
        const { steps } = barGrid(song.meter);
        for (const technique of techniques) {
          for (const v of [0, 1, 2]) {
            const bars = phrases(
              song,
              0,
              {
                ...settings,
                source: '모티프',
                motif: [60, 62, 64, 65, 67],
                locked: [],
                technique,
                rhythm: v === 2 ? '새 리듬' : '소재 리듬',
              },
              v,
            );
            let end = 0;
            expect(
              bars.every(({ notes }, bar) =>
                notes.every((n) => {
                  const start = bar * steps + n.step;
                  const valid =
                    start >= end &&
                    Number.isInteger(n.step) &&
                    n.step >= 0 &&
                    n.step < steps &&
                    isPitch(n.midi) &&
                    Number.isInteger(n.length) &&
                    n.length > 0 &&
                    n.length <= steps &&
                    Number.isInteger(n.strength) &&
                    n.strength > 0 &&
                    n.strength <= 127;
                  end = start + n.length;
                  return valid;
                }),
              ),
              [signature, division, technique, v].join(' '),
            ).toBe(true);
            expect(end).toBeLessThanOrEqual(7 * steps);
          }
        }
      }
    }
  });
});
