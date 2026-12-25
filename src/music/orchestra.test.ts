import { describe, expect, it } from 'vitest';
import { develop, rekey } from './development';
import { copyMeasure } from './measure';
import { enabled, maxVoices, type Voice } from './orchestra';
import {
  changeMeter,
  emptyPart,
  newSong,
  parseSong,
  placeTheme,
  resizePart,
  withThemeLibrary,
} from './song';

function voice(): Voice {
  return {
    style: 'pad',
    instrument: 'pad',
    volume: 55,
    threshold: 65,
    muted: false,
    bars: [null, true, false],
  };
}

function sketch() {
  const song = newSong(-1, 3);
  song.parts[0].orchestra = [
    voice(),
    { ...voice(), style: 'strings', instrument: 'violin', bars: [true, false, null] },
  ];
  return song;
}

describe('구간별 추가 악기 편성', () => {
  it('합류 기준은 마디별 에너지를 따르고, 수동 설정보다 음소거와 음량 0이 우선한다', () => {
    const part = sketch().parts[0];
    const layer = part.orchestra![0];
    const states = () => layer.bars.map((_, i) => enabled(part, layer, i));
    part.energy = 40;
    expect(states()).toEqual([false, true, false]);
    part.texture = [{ energy: 65 }, { energy: 0 }, { energy: 100 }];
    expect(states()).toEqual([true, true, false]);
    part.texture[0]!.energy = 64;
    expect(enabled(part, layer, 0)).toBe(false);
    layer.threshold = 0;
    layer.muted = true;
    expect(states()).toEqual([false, false, false]);
    layer.muted = false;
    layer.volume = 0;
    expect(states()).toEqual([false, false, false]);
  });

  it('기존 작품은 추가 필드를 만들지 않고 최대 네 악기와 음색, 설정을 저장하고 읽는다', () => {
    const old = newSong(-1, 3);
    expect(parseSong(old)).toEqual(old);
    old.parts[0].orchestra = [];
    expect(parseSong(old).parts[0]).not.toHaveProperty('orchestra');
    const song = sketch();
    song.parts[0].orchestra!.push(
      { ...voice(), style: 'answer', instrument: 'fingerBass', volume: 100, threshold: 0 },
      { ...voice(), style: 'sub', instrument: 'cello', volume: 0, threshold: 100, muted: true },
    );
    expect(song.parts[0].orchestra).toHaveLength(maxVoices);
    const saved = withThemeLibrary(song);
    expect(parseSong(JSON.parse(JSON.stringify(saved)))).toEqual(saved);
    const read = parseSong(saved);
    read.parts[0].orchestra![0].bars[0] = true;
    expect(saved.parts[0].orchestra![0].bars[0]).toBeNull();
  });

  it('편성 배열과 마디별 상태, 잘못된 악기 및 숫자를 보관함과 곡 양쪽에서 검사한다', () => {
    const song = withThemeLibrary(sketch());
    const badVoice = [
      null,
      {},
      [],
      { ...voice(), extra: 1 },
      { ...voice(), style: 'unknown' },
      { ...voice(), instrument: 'toString' },
      { ...voice(), volume: 100.1 },
      { ...voice(), volume: -1 },
      { ...voice(), volume: '30' },
      { ...voice(), threshold: -1 },
      { ...voice(), threshold: 101 },
      { ...voice(), threshold: NaN },
      { ...voice(), muted: 0 },
      { ...voice(), muted: undefined },
      { ...voice(), bars: [true, null] },
      { ...voice(), bars: [false, null, 1] },
      { ...voice(), bars: Array(3) },
    ];
    for (const value of [null, {}, Array(1), Array(5).fill(voice()), ...badVoice.map((v) => [v])]) {
      const part = { ...song.parts[0], orchestra: value };
      expect(() => parseSong({ ...song, parts: [part] })).toThrow(/편성/);
      expect(() => parseSong({ ...song, themes: [part] })).toThrow(/편성/);
    }
  });

  it('마디 수 변경과 반주 유지, 빈 구간 생성을 구분한다', () => {
    const part = sketch().parts[0];
    const extended = resizePart(part, 5, 4);
    expect(extended.orchestra![0].bars).toEqual([null, true, false, null, null]);
    expect(resizePart(extended, 1, 4).orchestra![1].bars).toEqual([true]);
    expect(emptyPart(part, 4, 4)).not.toHaveProperty('orchestra');
    const backing = emptyPart(part, 5, 4, true);
    expect(backing.orchestra![0].bars).toEqual([null, true, false, null, true]);
    backing.orchestra![0].bars[0] = false;
    expect(part.orchestra![0].bars[0]).toBeNull();
  });

  it('역행과 두 배 확대에 맞춰 악기별 합류 시점을 옮긴다', () => {
    const song = sketch();
    const p = song.parts[0];
    const reversed = develop(p, 'reverse');
    expect(reversed.orchestra![0].bars).toEqual([false, true, null]);
    expect(reversed.orchestra![1].bars).toEqual([null, false, true]);
    const expanded = develop(p, 'expand');
    expect(expanded.orchestra![0].bars).toEqual([null, null, true, true, false, false]);
    expect(parseSong({ ...song, parts: [expanded] }).parts[0]).toEqual(expanded);
    expanded.orchestra![0].bars[0] = true;
    expect(p.orchestra![0].bars).toEqual([null, true, false]);
  });

  it('박자와 조성을 바꿔도 마디별 설정은 유지되고 배치와 보관함은 독립적으로 편집된다', () => {
    const song = withThemeLibrary(sketch());
    const placed = placeTheme(song, 0, 1)!;
    const changed = changeMeter(rekey(placed, 3, true), { signature: '6/8', division: 4 })!;
    expect(changed.parts[1].orchestra).toEqual(song.parts[0].orchestra);
    changed.parts[1].orchestra![0].bars[0] = true;
    expect(changed.parts[0].orchestra![0].bars[0]).toBeNull();
    expect(changed.themes![0].orchestra![0].bars[0]).toBeNull();
    expect(parseSong(changed)).toEqual(changed);
  });

  it('고정 응답을 저장하고 마디 복제·길이·박자·조성 변경에서 독립적으로 보존한다', () => {
    const song = newSong(-1, 3);
    const p = song.parts[0];
    const first = { at: 4, midi: 69, length: 3, strength: 59 };
    p.orchestra = [{ ...voice(), style: 'answer', answers: [[first], [], null] }];
    const saved = parseSong(JSON.parse(JSON.stringify(song)));
    expect(saved).toEqual(song);
    const answer = (part: typeof p) => part.orchestra![0].answers!;
    const copy = structuredClone(p);
    copyMeasure(p, 0, copy, 2);
    expect(answer(copy)).toEqual([[first], [], [first]]);
    answer(copy)[2]![0].midi = 68;
    expect(answer(p)[0]![0].midi).toBe(69);
    expect(answer(resizePart(p, 2, 4))).toEqual([[first], []]);
    expect(answer(emptyPart(p, 4, 4, true))).toEqual([[first], [], null, [first]]);
    expect(answer(develop(p, 'reverse'))).toEqual([null, [], [first]]);
    expect(answer(develop(p, 'expand'))).toEqual([[first], [first], [], [], null, null]);
    const changed = changeMeter(rekey(saved, 2, false), { signature: '6/8', division: 2 })!;
    expect(answer(changed.parts[0])).toEqual([
      [{ ...first, at: 3, midi: 71, length: 2 }],
      [],
      null,
    ]);
    expect(parseSong(changed)).toEqual(changed);
    const dense = structuredClone(song);
    answer(dense.parts[0])[0] = Array.from({ length: 16 }, (_, at) => ({
      ...first,
      at,
      length: 1,
    }));
    expect(changeMeter(dense, { signature: '2/4', division: 1 })).toBeNull();
  });

  it('끝 칸을 넘는 응답과 중복 칸을 거르고 응답 방식에만 고정음을 허용한다', () => {
    const song = newSong(-1, 3);
    const note = { at: 4, midi: 69, length: 3, strength: 59 };
    const bad = [
      { ...voice(), answers: [[note], [], null] },
      { ...voice(), style: 'answer', answers: [[note], []] },
      { ...voice(), style: 'answer', answers: [[note, note], [], null] },
      { ...voice(), style: 'answer', answers: [[{ ...note, at: 15 }], [], null] },
      { ...voice(), style: 'answer', answers: [[{ ...note, strength: 0 }], [], null] },
    ];
    for (const layer of bad)
      expect(() =>
        parseSong({ ...song, parts: [{ ...song.parts[0], orchestra: [layer] }] }),
      ).toThrow(/편성/);
  });
});
