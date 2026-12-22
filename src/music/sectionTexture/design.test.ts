import { describe, it, expect } from 'vitest';
import { levelsOf, sectionLevel, setLevel } from '../energy';
import { arrangeThemes } from '../forms';
import { preview } from '../sectionPreview';
import { newSong, parseSong, withThemeLibrary, changeMeter, partBarSteps } from '../song';
import { audibleLayers, curve, design, drawSegment, initial, paint, shapes } from './design';

describe('구간 텍스처 설계', () => {
  it('빠르게 그리거나 여러 번 나눠 그려도 마디 중심에 같은 값을 기록하고 잠금은 건너뛴다', () => {
    const point = (x: number) => ({ position: x, bar: Math.round(x), level: 20 + 20 * x });
    const start = { ...point(0), anchor: 20, values: [20, 100, 100, 100] };
    const fast = drawSegment(start, point(3), []);
    expect(fast.values).toEqual([20, 40, 60, 80]);
    let slow = start;
    for (const x of [0.3, 0.6, 1.2, 1.7, 2.4, 2.6, 3]) slow = drawSegment(slow, point(x), []);
    expect(slow.values).toEqual(fast.values);
    expect(drawSegment(fast, { position: 0, bar: 0, level: 50 }, [1]).values).toEqual([
      50, 40, 70, 80,
    ]);
  });
  it('곡선을 마디 수에 맞춰 보간하며 첫 값과 마지막 값을 유지한다', () => {
    expect(curve('점진적 고조', 7)).toEqual([20, 30, 40, 55, 70, 85, 100]);
    expect(curve('점진적 이완', 2)).toEqual([100, 20]);
    for (const name of Object.keys(shapes) as (keyof typeof shapes)[]) {
      const row = curve(name, 128);
      expect(row[0]).toBe(shapes[name][0]);
      expect(row.at(-1)).toBe(shapes[name].at(-1));
      expect(row.every((n) => Number.isInteger(n) && n >= 0 && n <= 100)).toBe(true);
    }
  });
  it('잠금과 이후 마디 칠하기를 함께 쓰고 보관함, 이웃 구간, 원본 음표를 보존한다', () => {
    const song = withThemeLibrary(newSong(0));
    song.parts.push(newSong(-1, 1).parts[0]);
    const before = structuredClone(song);
    const p = song.parts[0];
    const mix = paint(initial(p), 'melody', false, 1, true, [2]);
    expect(mix.overrides).toEqual([{}, { melody: false }, {}, { melody: false }]);
    mix.levels = curve('점진적 고조', 4);
    mix.dropout = true;
    const result = design(song, 0, mix, [2, 3]);
    expect(result.changed).toEqual([true, true, false, false]);
    expect(levelsOf(result.part)).toEqual([20, 40, 100, 100]);
    expect(result.part.dropout).toBeFalsy();
    expect(result.part.melody).toEqual(p.melody);
    expect(result.draft.themes).toEqual(before.themes);
    expect(result.draft.parts[1]).toBe(song.parts[1]);
    expect(design(song, 0, mix, [0, 1, 2, 3]).draft).toBe(song);
    const released = design(song, 0, mix, []);
    expect(released.count).toBe(4);
    expect(released.part.dropout).toBe(true);
    expect(parseSong(JSON.parse(JSON.stringify(released.draft))).parts[0]).toEqual(released.part);
    expect(song).toEqual(before);
  });
  it('한 칸만 자동으로 되돌리고 마지막 수동 설정을 지우면 기본값으로 돌아간다', () => {
    const song = newSong(-1, 2);
    const mix = paint(initial(song.parts[0]), 'bass', true, 0, true, []);
    const a = design(song, 0, mix, []);
    expect(audibleLayers(a.draft, 0).every((row) => !row.size)).toBe(true);
    const b = design(a.draft, 0, paint(mix, 'bass', undefined, 0, false, []), []);
    expect(b.part.texture).toEqual([null, { layers: { bass: true } }]);
    const c = design(b.draft, 0, initial(song.parts[0]), []);
    expect(c.part).toEqual(song.parts[0]);
  });
  it('이전 마디에서 이어지는 소리를 세고 합주에서 쉬는 마디와 솔로를 구분한다', () => {
    const song = newSong(-1, 3);
    const part = song.parts[0];
    song.parts.unshift(newSong(-1, 1).parts[0]);
    part.texture = [null, null, { energy: 0, layers: { melody: false } }];
    part.melody[14] = 61;
    part.lengths[14] = 6;
    part.melody[34] = 66;
    part.drums.kick[32] = true;
    const result = audibleLayers(song, 1);
    expect(result.map((row) => [...row])).toEqual([['melody'], ['melody'], []]);
    expect(preview(song, 1, '선택 마디', 1)).toMatchObject({
      range: { start: 32, end: 48 },
      audible: true,
    });
    expect(preview(song, 1, '선택 마디', 2).audible).toBe(false);
    part.texture[0] = { layers: { melody: false } };
    expect(preview(song, 1, '합주').audible).toBe(false);
    expect(preview(song, 1, '멜로디만').audible).toBe(true);
    expect(preview(song, 1, '멜로디만').score.parts[1].texture).toBeUndefined();
  });
  it('변박에서 선택 마디와 인접 구간 포함 범위를 실제 마디 길이로 계산한다', () => {
    const s = newSong(-1, 2);
    s.parts.push(newSong(-1, 3).parts[0], newSong(-1, 1).parts[0]);
    const song = changeMeter(s, { signature: '7/8 (2+3+2)', division: 2 })!;
    const width = partBarSteps(song.parts[0]);
    expect(preview(song, 1, '선택 마디', 2).range).toMatchObject({
      start: 4 * width,
      end: 5 * width,
    });
    expect(preview(song, 1, '앞뒤 한 마디 포함').range).toMatchObject({
      start: width,
      end: 6 * width,
    });
  });
  it('곡 구성에서 구간 평균을 움직여도 고저 순서와 수동 편성이 유지된다', () => {
    const song = newSong(-1, 4);
    const p = song.parts[0];
    p.energy = 40;
    p.texture = [{ energy: 20 }, null, { energy: 70, layers: { hat: true } }, { energy: 100 }];
    expect(sectionLevel(p)).toBe(58);
    for (const level of [0, 25, 53, 63, 95, 100]) {
      const q = setLevel(p, level);
      expect(sectionLevel(q)).toBe(level);
      expect(levelsOf(q)).toEqual(levelsOf(q).sort((a, b) => a - b));
      expect(q.texture?.[2]?.layers?.hat).toBe(true);
    }
    expect(arrangeThemes(song, 'binary', true)!.parts.map(sectionLevel)).toEqual([55, 85]);
    expect(levelsOf(p)).toEqual([20, 40, 70, 100]);
    const small = newSong(-1, 2).parts[0];
    small.texture = [{ energy: 1 }, { energy: 3 }];
    expect(sectionLevel(setLevel(small, 1))).toBe(1);
  });
});
