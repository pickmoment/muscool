import { describe, expect, it } from 'vitest';
import { applyMeasureCandidate } from '../measure';
import { divisions, signatures, type Signature } from '../meter';
import { changeMeter, drumOrder, newSong, parseSong, setBeat } from '../song';
import { makeContext, type Suggestion } from './context';
import { isCurrent, ranked } from './rank';
import rhythm, { basicDrumCandidates } from './rhythm';

function find(choices: Suggestion[], name: string) {
  const choice = choices.find((c) => c.title === name);
  if (choice?.element !== '리듬') throw Error(name);
  return choice;
}

describe('마디별 드럼 리듬 후보', () => {
  it('같은 구간에서도 인접 마디의 에너지와 악기 선택에 따라 후보를 조정한다', () => {
    const ctx = makeContext(newSong(0), 0, 1);
    ctx.part.energy = 85;
    ctx.part.texture = [{ energy: 30 }, null, { energy: 100 }, null];
    const up = rhythm(ctx);
    ctx.part.texture = [{ energy: 100 }, null, { energy: 30 }, null];
    const down = rhythm(ctx);
    expect(find(up, '스네어 몰아치기').score).toBeGreaterThan(find(down, '스네어 몰아치기').score);
    expect(find(down, '끝을 비우기').score).toBeGreaterThan(find(up, '끝을 비우기').score);
    expect(find(up, '하이햇 더하기').score).toBeGreaterThan(find(down, '하이햇 더하기').score);
    ctx.part.texture[1] = { layers: { hat: false } };
    expect(find(rhythm(ctx), '고른 걸음').score).toBeLessThan(find(down, '고른 걸음').score);
  });

  it('모든 박자와 분할에서 기존 기본 패턴 네 가지를 선택한 마디에만 적용한다', () => {
    for (const signature of Object.keys(signatures) as Signature[]) {
      for (const division of divisions) {
        const song = changeMeter(newSong(-1, 3), { signature, division })!;
        const ctx = makeContext(song, 0, 1);
        const size = ctx.grid.steps;
        const presets = basicDrumCandidates(ctx);
        expect(presets.map((c) => c.title)).toEqual(['잔잔하게', '느긋하게', '경쾌하게', '힘차게']);
        expect(presets.every((c) => c.group === '기본' && !isCurrent(ctx, c))).toBe(true);
        const original = structuredClone(ctx.part);
        presets.forEach((choice, index) => {
          const repeated = structuredClone(original);
          setBeat(repeated, index);
          const expected = structuredClone(original);
          for (const id of drumOrder)
            expected.drums[id].splice(size, size, ...repeated.drums[id].slice(size, 2 * size));
          applyMeasureCandidate(ctx.part, 1, choice, ctx.grid);
          expect(ctx.part).toEqual(expected);
          expect(isCurrent(ctx, choice)).toBe(true);
        });
        expect(basicDrumCandidates(ctx)).toEqual(presets);
        expect(ranked(ctx, rhythm).some((c) => isCurrent(ctx, c))).toBe(false);
      }
    }
  });

  it('주변에 연주가 있으면 여섯 의도로 나눈 변형을 제안하고 원곡을 보존한다', () => {
    const song = newSong(0);
    const before = structuredClone(song);
    const ctx = makeContext(song, 0, 2);
    const choices = rhythm(ctx);
    const groups = new Set(choices.map((c) => c.group));
    expect(groups.size).toBe(6);
    expect(groups.has('박자 강조')).toBe(true);
    for (const group of groups) {
      const patterns = choices
        .filter((c) => c.group === group && c.element === '리듬')
        .map((c) => c.element === '리듬' && JSON.stringify(c.hits));
      expect(new Set(patterns).size, group).toBeGreaterThanOrEqual(3);
    }
    expect(rhythm(ctx)).toEqual(choices);
    expect(song).toEqual(before);
  });

  it('지원하는 모든 박자와 분할에서 한 마디 안에 정렬된 타격을 만든다', () => {
    for (const signature of Object.keys(signatures) as Signature[]) {
      for (const division of divisions) {
        const song = changeMeter(newSong(-1, 2), { signature, division })!;
        const ctx = makeContext(song, 0, 1);
        const choices = rhythm(ctx);
        expect(choices.length).toBeGreaterThan(10);
        for (const c of choices) {
          if (c.element !== '리듬') throw Error(c.title);
          expect(c.title && c.group && c.reason && c.score >= 0 && c.score <= 100).toBe(true);
          const rows = Object.values(c.hits);
          expect(rows.some((row) => row.length > 0)).toBe(true);
          expect(
            rows.every((row) =>
              row.every(
                (n, i) =>
                  Number.isInteger(n) &&
                  n >= 0 &&
                  n < ctx.grid.steps &&
                  (i === 0 || n > row[i - 1]),
              ),
            ),
          ).toBe(true);
        }
      }
    }
  });

  it('7/8의 2+3+2 강세와 실제 분할에 맞는 셋잇단·필인을 구별한다', () => {
    const song = changeMeter(newSong(-1), { signature: '7/8 (2+3+2)', division: 1 })!;
    const mixed = rhythm(makeContext(song, 0, 0));
    expect(find(mixed, '킥과 스네어 교대').hits).toEqual({ kick: [0, 5], snare: [2], hat: [] });
    expect(find(mixed, '스네어 몰아치기').hits.snare).toEqual([2, 5, 6]);
    expect(mixed.some((c) => c.title.includes('셋잇단'))).toBe(false);
    const compound = changeMeter(song, { signature: '6/8', division: 2 })!;
    const split = rhythm(makeContext(compound, 0, 0));
    expect(find(split, '세 갈래 하이햇').hits.hat).toEqual([0, 2, 4, 6, 8, 10]);
    expect(find(split, '셔플').hits.hat).toEqual([0, 4, 6, 10]);
    const triplets = changeMeter(song, { signature: '2/4', division: 3 })!;
    expect(find(rhythm(makeContext(triplets, 0, 0)), '셋잇단 하이햇').hits.hat).toEqual([
      0, 1, 2, 3, 4, 5,
    ]);
    const coarse = changeMeter(song, { signature: '2/4', division: 1 })!;
    expect(find(rhythm(makeContext(coarse, 0, 0)), '뒤집은 강세').hits).toEqual({
      kick: [1],
      snare: [0],
      hat: [],
    });
  });

  it('앞 마디에서 이어지는 음을 새 음으로 치지 않고, 직접 만든 베이스를 먼저 따른다', () => {
    const song = newSong(-1, 2);
    const part = song.parts[0];
    part.melody[15] = 62;
    part.lengths[15] = 4;
    part.melody[21] = 64;
    part.harmony = { chords: [null, 'C'], bass: true };
    const ctx = makeContext(song, 0, 1);
    expect(find(rhythm(ctx), '저음과 같은 킥').hits.kick).toEqual([0, 8]);
    part.bassline = Array(32).fill(null);
    expect(rhythm(ctx).some((c) => c.title === '저음과 같은 킥')).toBe(false);
    part.bassline[19] = 36;
    part.bassline[27] = 43;
    const choices = rhythm(ctx);
    expect(find(choices, '저음과 가락 주고받기').hits).toMatchObject({ kick: [3, 11], snare: [5] });
    expect(find(choices, '쉼표에 대답하기').hits.hat.slice(0, 1)).toEqual([4]);
  });

  it('구간 경계를 넘어 이전 마디를 잇고 다음 구간의 에너지와 마지막 쉼을 고려한다', () => {
    const song = newSong(-1, 2);
    song.parts.push(newSong(-1, 1).parts[0], newSong(-1, 1).parts[0]);
    const [prev, part, next] = song.parts;
    prev.drums.kick[19] = true;
    prev.drums.snare[22] = true;
    part.energy = 85;
    next.energy = 100;
    const ctx = makeContext(song, 1, 0);
    const rise = rhythm(ctx);
    expect(find(rise, '그대로 이어가기').hits).toEqual({ kick: [3], snare: [6], hat: [] });
    expect(find(rise, '스네어 몰아치기').score).toBeGreaterThan(find(rise, '끝을 비우기').score);
    next.energy = 45;
    const fall = rhythm(ctx);
    expect(find(fall, '끝을 비우기').score).toBeGreaterThan(find(fall, '스네어 몰아치기').score);
    next.energy = 100;
    part.dropout = true;
    expect(find(rhythm(ctx), '스네어 몰아치기').score).toBeLessThan(
      find(rise, '스네어 몰아치기').score,
    );
  });

  it('반주에 맞춘 드럼을 추천하며 적용한 한 마디의 드럼만 바꾼다', () => {
    const song = newSong(-1, 3);
    const part = song.parts[0];
    part.harmony.chords[1] = 'F';
    part.harmony.patterns = [null, { style: 'house-pulse', chords: [2, 6], bass: [0, 8] }, null];
    part.drums.snare[19] = part.drums.snare[32] = true;
    const before = structuredClone(song);
    const candidates = rhythm(makeContext(song, 0, 1));
    const choice = find(candidates, '하우스 · 포 온 더 플로어');
    expect(choice.score).toBeGreaterThan(find(candidates, '팝 · 고르게 걷기').score);
    applyMeasureCandidate(part, 1, choice);
    const expected = before.parts[0].drums;
    for (const i of [16, 20, 24, 28]) expected.kick[i] = true;
    for (const i of [18, 22, 26, 30]) expected.hat[i] = true;
    expected.snare[19] = false;
    expected.snare[20] = expected.snare[28] = true;
    expect(song).toEqual(before);
    expect(parseSong(song)).toEqual(song);
  });
});
