import { describe, expect, it } from 'vitest';
import { barGrid } from '../meter';
import { motifSong } from '../motif';
import {
  arrange,
  changeMeter,
  newSong,
  parseSong,
  partBars,
  songBars,
  withThemeLibrary,
} from '../song';
import { designTransitions, groups, insertLimit } from './design';

function sketch() {
  const song = newSong(0);
  const left = song.parts[0];
  const right = arrange(left, '후렴');
  left.energy = 80;
  right.energy = 100;
  right.harmony.chords[0] = 'D';
  song.parts = [newSong(-1, 1).parts[0], left, right, newSong(-1, 1).parts[0]];
  return withThemeLibrary(song);
}

describe('구간 연결 설계', () => {
  it('이전 마디에서 꺼진 긴 음은 마지막 박 쉼이나 다음 구간의 가락 이어받기에 쓰지 않는다', () => {
    const song = sketch();
    const left = song.parts[1];
    left.melody.fill(null, 47);
    left.melody[47] = 77;
    left.lengths[47] = 16;
    left.texture = [null, null, { layers: { melody: false } }, null];
    left.drums.hat[62] = true;
    left.bassline = Array(64).fill(null);
    left.bassline[61] = 40;
    expect(
      designTransitions(song, 1, 0, '멜로디').choices.some((c) => c.title === '가락 이어받기'),
    ).toBe(false);
    const rest = designTransitions(song, 1, 0, '에너지').choices.find(
      (c) => c.title === '마지막 박에 쉼',
    )!;
    expect(rest.song.parts[1].lengths[47]).toBe(16);
    expect(rest.song.parts[1].drums.hat[62]).toBe(false);
  });

  it('경계의 실제 에너지로 추천 순서와 연결구의 기본 에너지를 정한다', () => {
    const song = sketch();
    const [, left, right] = song.parts;
    right.role = '응답';
    left.texture = [null, null, null, { energy: 95 }];
    right.texture = [{ energy: 15 }, null, null, null];
    const { original, choices } = designTransitions(song, 1, 0, '추천');
    expect(original.bars.map((b) => b.energy)).toEqual([95, 15]);
    expect(choices[0].title).toBe('부드러운 연결');
    const inserted = designTransitions(song, 1, 2, '멜로디').choices[0];
    expect(inserted.window.bars.map((b) => b.energy)).toEqual([95, 55, 55, 15]);
    expect(inserted.song.parts[2].texture).toBeUndefined();
  });

  it('경계만 다듬을 때 꺼진 악기와 그 음을 보호하고 수동으로 켠 악기는 허용한다', () => {
    const song = sketch();
    const [, left, right] = song.parts;
    left.texture = [
      null,
      null,
      null,
      {
        layers: {
          melody: false,
          bass: false,
          chords: false,
          kick: false,
          snare: false,
          hat: false,
        },
      },
    ];
    for (const group of ['멜로디', '베이스', '화성', '리듬', '에너지'] as const)
      expect(designTransitions(song, 1, 0, group).choices).toHaveLength(0);
    left.texture[3] = { energy: 5, layers: { bass: true, chords: true, hat: true } };
    right.texture = [{ layers: { melody: false } }, null, null, null];
    const before = structuredClone(song);
    for (const group of ['멜로디', '베이스', '화성', '리듬', '에너지'] as const) {
      const { choices } = designTransitions(song, 1, 0, group);
      expect(choices.length).toBeGreaterThan(0);
      for (const candidate of choices) {
        const target = candidate.song.parts[1];
        expect(candidate.song.parts[2]).toEqual(right);
        expect(target.texture).toEqual(left.texture);
        expect(target.drums.kick).toEqual(left.drums.kick);
        expect(target.drums.snare).toEqual(left.drums.snare);
      }
    }
    expect(song).toEqual(before);
  });

  it('모든 유형의 독립 연결구는 보관함과 양쪽 구간을 그대로 두고 비교 범위만 늘린다', () => {
    const song = sketch();
    const before = structuredClone(song);
    for (const bars of [1, 2, 3, 4]) {
      for (const group of groups) {
        const { original, choices } = designTransitions(song, 1, bars, group);
        expect(choices.length).toBeGreaterThan(0);
        expect(original.range).toEqual({ start: 64, end: 96, audition: true });
        expect(
          new Set(choices.map((c) => JSON.stringify(c.window.bars.map((b) => b.hits)))).size,
        ).toBe(choices.length);
        for (const { song: result, window } of choices) {
          expect(result.parts.filter((_, i) => i !== 2)).toEqual(before.parts);
          expect(result.themes).toEqual(before.themes);
          const bridge = result.parts[2];
          expect(partBars(bridge)).toBe(bars);
          expect(bridge.label).toMatch(/^연결구/);
          expect(bridge.theme).toBeUndefined();
          expect(bridge.repeat).toBeUndefined();
          expect(window.range).toEqual({ start: 64, end: 96 + bars * 16, audition: true });
          expect(window.bars.length).toBe(2 + bars);
          expect(window.bars[0]).toEqual(original.bars[0]);
          expect(window.bars.at(-1)?.hits).toEqual(original.bars[1].hits);
          expect(window.bars.slice(1, -1).every((b) => b.hits.length > 0)).toBe(true);
          expect(parseSong(result)).toEqual(result);
        }
      }
    }
    expect(song).toEqual(before);
  });

  it('후렴 진입과 마무리 진입에 다른 조합을 추천하며, 브레이크는 원래 음표를 보관한다', () => {
    const song = sketch();
    const { choices } = designTransitions(song, 1, 0, '추천');
    expect(choices[0].title).toBe('후렴으로 밀어주기');
    expect(choices).toHaveLength(4);
    const drop = choices.find((c) => c.title === '한 박 브레이크')!;
    expect(drop.song.parts[1]).toEqual({ ...song.parts[1], dropout: true });
    expect(drop.window.bars[0].hits.every((h) => h.step + h.duration <= 12)).toBe(true);
    song.parts[2].role = '마무리';
    song.parts[2].energy = 30;
    expect(designTransitions(song, 1, 0, '추천').choices[0].title).toBe('부드러운 연결');
  });

  it('기존 경계를 편집할 때 소리가 바뀌는 후보만 남기고 앞 마디와 다른 구간은 보존한다', () => {
    const song = sketch();
    const before = structuredClone(song);
    for (const group of groups) {
      const { choices, original } = designTransitions(song, 1, 0, group);
      expect(choices.length).toBeGreaterThan(0);
      for (const { song: result, window } of choices) {
        expect(window.range).toEqual(original.range);
        expect(window.bars.map((b) => b.hits)).not.toEqual(original.bars.map((b) => b.hits));
        expect(songBars(result)).toBe(songBars(song));
        expect(result.parts[0]).toEqual(song.parts[0]);
        expect(result.parts[3]).toEqual(song.parts[3]);
        expect(result.parts[1].melody.slice(0, 48)).toEqual(song.parts[1].melody.slice(0, 48));
        expect(result.parts[2].melody.slice(1)).toEqual(song.parts[2].melody.slice(1));
        expect(parseSong(result)).toEqual(result);
      }
    }
    expect(song).toEqual(before);
    song.parts[1].energy = 20;
    for (const group of ['베이스', '리듬', '화성'] as const) {
      expect(designTransitions(song, 1, 0, group).choices).toHaveLength(0);
      expect(designTransitions(song, 1, 1, group).choices.length).toBeGreaterThan(0);
    }
  });

  it('복합 박자의 경계에서 이어진 음과 마지막 박의 쉼을 실제 재생 길이로 보여 준다', () => {
    const song = changeMeter(newSong(-1, 2), { signature: '6/8', division: 2 })!;
    const size = barGrid(song.meter).steps;
    const left = song.parts[0];
    left.melody[size - 1] = 60;
    left.lengths[size - 1] = size;
    left.dropout = true;
    song.parts.push(structuredClone(left));
    const { original, choices } = designTransitions(song, 0, 3, '화성');
    expect(original.bars[0].hits[0]).toMatchObject({ step: 0, midi: 60, duration: 6 });
    expect(choices[0].window.range).toMatchObject({ start: size, end: size * 6 });
    expect(choices[0].song.parts[1].dropout).toBeUndefined();
  });

  it('반대 방향으로 이어지는 두 선율 사이의 고조에서 불필요한 옥타브 도약을 줄인다', () => {
    const song = motifSong([0, 2, 1, 4], {}, 'even', 'step');
    song.parts.push(structuredClone(song.parts[0]));
    const { choices } = designTransitions(song, 0, 0, '에너지');
    const melody = choices.find((c) => c.title === '점진적 고조')!.song.parts[0].melody;
    const line = melody.slice(20).filter((n) => n !== null);
    expect(Math.abs(line[1] - line[0])).toBeLessThanOrEqual(7);
    expect(line.at(-1)!).toBeGreaterThan(line[1]);
    expect(Math.abs(line.at(-1)! - 60)).toBeLessThanOrEqual(2);
  });

  it('브레이크가 가린 마지막 박의 선율과 베이스는 후보를 적용해도 남는다', () => {
    const song = sketch();
    const left = song.parts[1];
    left.dropout = true;
    left.bassline = Array(64).fill(null);
    left.bassline[62] = 37;
    for (const group of ['멜로디', '베이스', '추천'] as const) {
      const { choices } = designTransitions(song, 1, 0, group);
      expect(choices.length).toBeGreaterThan(0);
      for (const choice of choices) {
        const part = choice.song.parts[1];
        for (const lane of ['melody', 'lengths', 'strengths', 'bassline'] as const)
          expect(part[lane]!.slice(60)).toEqual(left[lane]!.slice(60));
      }
    }
  });

  it('최대 길이에서 경계 편집은 허용하고 잘못된 경계나 긴 연결구는 거절한다', () => {
    const song = newSong(-1, 126);
    song.parts.push(newSong(-1, 1).parts[0]);
    expect(insertLimit(song)).toBe(1);
    expect(() => designTransitions(song, 0, 2, '추천')).toThrow();
    expect(() => designTransitions(song, 1, 0, '추천')).toThrow();
    const result = designTransitions(song, 0, 1, '추천').choices[0].song;
    expect(songBars(result)).toBe(128);
    expect(insertLimit(result)).toBe(0);
    expect(designTransitions(result, 0, 0, '멜로디').choices.length).toBeGreaterThan(0);
    expect(() => designTransitions(result, 0, 1, '화성')).toThrow();
  });
});
