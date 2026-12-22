import { describe, expect, it } from 'vitest';
import {
  describeHummedBar,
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
