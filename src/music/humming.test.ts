import { describe, expect, it } from 'vitest';
import {
  alignHummedTake,
  describeHummedBar,
  editHummedNote,
  hummedPhrases,
  sliceHummedTake,
  hummedBarNotes,
  hummingBeat,
  hummingCountIn,
  insertHummedBars,
} from './humming';
import { barGrid } from './meter';
import { barNotes, newSong, partBars } from './song';

describe('여러 마디 허밍', () => {
  it('곡의 박 간격으로 3, 2, 1을 표시하고 첫 박에서 준비를 끝낸다', () => {
    const beat = 625;
    expect(
      [-1875, -1251, -1250, -626, -625, -1, 0, 1].map((time) => hummingCountIn(time, beat)),
    ).toEqual([3, 3, 2, 2, 1, 1, 0, 0]);
  });
  it('박 길이가 다른 마디에서도 녹음 위치를 이어 계산한다', () => {
    const grid = barGrid({ signature: '7/8 (2+2+3)', division: 1 });
    expect(hummingBeat(grid, 3.99, 2)).toEqual({ bar: 0, beat: 1, index: 1 });
    expect(hummingBeat(grid, 4, 2)).toEqual({ bar: 0, beat: 2, index: 2 });
    expect(hummingBeat(grid, 7, 2)).toEqual({ bar: 1, beat: 0, index: 3 });
    expect(hummingBeat(grid, 14, 2)).toBeNull();
  });

  it('네 마디 중 하나만 적용하면 선택하지 않은 마디를 추가하거나 덮지 않는다', () => {
    const part = newSong(-1, 2).parts[0];
    part.harmony.chords[0] = 'C';
    part.drums.kick[0] = true;
    part.melody[16] = 69;
    const take = {
      bars: 4,
      notes: [
        { step: 0, midi: 60, length: 8 },
        { step: 10, midi: 64, length: 2 },
        { step: 16, midi: 62, length: 4 },
        { step: 32, midi: 64, length: 4 },
        { step: 48, midi: 67, length: 4 },
      ],
    };
    const next = insertHummedBars(part, undefined, 0, take, [0]);
    expect(partBars(next)).toBe(2);
    expect(next.melody[0]).toBe(60);
    expect(next.lengths[0]).toBe(8);
    expect(next.melody[4]).toBeNull();
    expect(next.melody[10]).toBe(64);
    expect(next.lengths[10]).toBe(2);
    expect(next.melody[16]).toBe(69);
    expect(next.drums).toEqual(part.drums);
    expect(next.harmony).toEqual(part.harmony);
    expect(part.melody[0]).toBeNull();
  });

  it('선택한 마디의 원래 순서를 유지하고 필요한 만큼만 구간을 늘린다', () => {
    const part = newSong(-1, 1).parts[0];
    const take = {
      bars: 4,
      notes: [60, 62, 64, 67].map((midi, i) => ({ step: i * 16, midi, length: 4 })),
    };
    const next = insertHummedBars(part, undefined, 0, take, [2, 0]);
    expect(partBars(next)).toBe(3);
    expect(next.melody[0]).toBe(60);
    expect(next.melody[16]).toBeNull();
    expect(next.melody[32]).toBe(64);
  });

  it('이어지는 마디를 함께 적용하면 마디선을 넘는 음을 유지한다', () => {
    const part = newSong(-1, 2).parts[0];
    const take = { bars: 2, notes: [{ step: 12, midi: 64, length: 8 }] };
    const next = insertHummedBars(part, undefined, 0, take, [0, 1]);
    expect(next.lengths[12]).toBe(8);
    expect(next.melody[16]).toBeNull();
    expect(barNotes(next, 1)).toEqual([{ i: 12, midi: 64, from: 0, to: 4 }]);
    const firstOnly = insertHummedBars(part, undefined, 0, take, [0]);
    expect(firstOnly.lengths[12]).toBe(4);
    const secondOnly = insertHummedBars(part, undefined, 0, take, [1]);
    expect(secondOnly.melody[12]).toBeNull();
    expect(barNotes(secondOnly, 1)).toEqual([{ i: 16, midi: 64, from: 0, to: 4 }]);
  });

  it('기존 마디에 이어진 음을 선택 범위의 쉼 앞에서 끝낸다', () => {
    const part = newSong(-1, 2).parts[0];
    part.melody[12] = 64;
    part.lengths[12] = 8;
    part.melody[16] = 67;
    const next = insertHummedBars(part, undefined, 1, { bars: 1, notes: [] }, [0]);
    expect(next.lengths[12]).toBe(4);
    expect(barNotes(next, 1)).toEqual([]);
  });

  it('미리 보기에서 음과 쉼의 박수를 기존 박자에 맞춰 표시한다', () => {
    const grid = barGrid({ signature: '7/8 (2+2+3)', division: 2 });
    const take = { bars: 1, notes: [{ step: 2, midi: 64, length: 6 }] };
    expect(describeHummedBar(hummedBarNotes(take, grid.steps, 0), grid)).toBe(
      '쉼 0.5박 · 미 1.5박 · 쉼 1박',
    );
  });
});

describe('허밍 구절 고치기', () => {
  const take = {
    bars: 3,
    notes: [
      { step: 14, midi: 64, length: 6 },
      { step: 20, midi: 65, length: 5 },
      { step: 28, midi: 64, length: 8 },
    ],
  };
  it('긴 녹음 중간의 원하는 마디만 앞뒤에 이어지는 음까지 잘라 가져온다', () => {
    const range = sliceHummedTake(take, 16, { from: 1, to: 2 });
    expect(range).toEqual({
      bars: 1,
      notes: [
        { step: 0, midi: 64, length: 4 },
        { step: 4, midi: 65, length: 5 },
        { step: 12, midi: 64, length: 4 },
      ],
    });
    const part = newSong(-1, 2).parts[0];
    const next = insertHummedBars(part, undefined, 1, range, [0]);
    expect(partBars(next)).toBe(2);
    expect(next.melody[16]).toBe(64);
    expect(next.melody[20]).toBe(65);
    expect(next.lengths[28]).toBe(4);
  });
  it('못갖춘마디 위치를 조절해도 쉼과 음 길이를 그대로 유지한다', () => {
    const original = {
      bars: 1,
      notes: [
        { step: 0, midi: 64, length: 3 },
        { step: 4, midi: 65, length: 8 },
      ],
    };
    const shifted = alignHummedTake(original, 16, 12);
    expect(shifted).toEqual({
      bars: 2,
      notes: [
        { step: 12, midi: 64, length: 3 },
        { step: 16, midi: 65, length: 8 },
      ],
    });
    expect(alignHummedTake(shifted, 16, 0)).toEqual(original);
  });
  it('음정과 시작점을 바꿀 때 원본을 지키고 음끼리 겹치지 않는다', () => {
    expect(editHummedNote(take, 1, 'up')?.notes[1].midi).toBe(66);
    expect(editHummedNote(take, 1, 'down')?.notes[1].midi).toBe(64);
    const earlier = editHummedNote(take, 1, 'earlier')!;
    expect(earlier.notes[0].length).toBe(5);
    expect(earlier.notes[1]).toEqual({ step: 19, length: 6, midi: 65 });
    expect(editHummedNote(earlier, 1, 'later')?.notes[1]).toEqual(take.notes[1]);
    expect(take.notes[1]).toEqual({ step: 20, length: 5, midi: 65 });
  });
  it('나누고 합쳐도 음 길이의 합은 같고 마지막 음 뒤로 합치지 않는다', () => {
    const split = editHummedNote(take, 1, 'split')!;
    expect(split.notes.slice(1, 3).map((n) => n.length)).toEqual([2, 3]);
    expect(editHummedNote(split, 1, 'merge')).toEqual(take);
    expect(editHummedNote(take, 2, 'merge')).toBeNull();
  });
  it('여덟 마디부터 숨을 쉰 지점을 구절 경계로 추천한다', () => {
    const notes = Array.from({ length: 8 }, (_, i) => ({
      step: i * 16,
      midi: 60,
      length: i === 2 ? 3 : 16,
    }));
    expect(hummedPhrases({ bars: 8, notes }, 16)).toEqual([
      { from: 0, to: 3 },
      { from: 3, to: 8 },
    ]);
    expect(hummedPhrases(take, 16)).toEqual([]);
  });
});
