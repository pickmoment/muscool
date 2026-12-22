import { describe, expect, it } from 'vitest';
import { renderMidi } from '../audio/midi';
import { sounds } from '../audio/score';
import { develop } from './development';
import { barGrid } from './meter';
import { changeMeter, emptyPart, newSong, parseSong, resizePart, withThemeLibrary } from './song';
import { energyAt, layerMode, layers, type BarTexture } from './texture';

describe('마디별 텍스처와 에너지', () => {
  it('설정이 없으면 기존 구간의 임계값과 볼륨을 그대로 쓰고 0%도 구분한다', () => {
    const song = newSong(0);
    const p = song.parts[0];
    const baseline = sounds(song, 0);
    expect(energyAt(p, 0)).toBe(100);
    p.texture = [null, { energy: 0 }, { energy: 45 }, { energy: 80 }];
    expect(sounds(song, 0)).toEqual(baseline);
    p.energy = 60;
    expect([0, 1, 2, 3].map((bar) => energyAt(p, bar))).toEqual([60, 0, 45, 80]);
    expect(sounds(song, 16).map((e) => e.channel)).toEqual([0]);
    expect(sounds(song, 16)[0].volume).toBeCloseTo(p.volumes.melody * 0.94 * 0.76);
    for (const level of [0, 24, 25, 44, 45, 59, 60, 79, 80, 100]) {
      p.energy = level;
      const drum = level >= 80 ? 'full' : level >= 60 ? 'beat' : 'off';
      expect(layers.map((layer) => layerMode(p, 0, layer))).toEqual([
        'full',
        level >= 25 ? 'full' : 'off',
        level >= 45 ? 'full' : 'off',
        drum,
        drum,
        level >= 80 ? 'full' : 'off',
      ]);
    }
  });

  it('첫 마디의 수동 편성은 구간을 넘어가지 않고 음량과 원본 음표를 보존한다', () => {
    const song = newSong(0);
    const p = song.parts[0];
    song.parts.unshift(newSong(-1, 1).parts[0]);
    p.drums.snare[0] = true;
    p.texture = [
      { energy: 0, layers: { melody: false, bass: true, hat: true, snare: true } },
      { layers: { kick: false, hat: false, chords: false, bass: false } },
      null,
      null,
    ];
    const before = structuredClone(song);
    expect(sounds(song, 16).map((e) => e.drum ?? e.channel)).toEqual(['snare', 'hat', 2]);
    expect(sounds(song, 32).map((e) => e.channel)).toEqual([0]);
    expect(sounds(song, 48).map((e) => e.channel)).toContain(1);
    expect(sounds(song, 17)).toEqual([]);
    expect(song).toEqual(before);
    p.volumes.bass = 0;
    expect(sounds(song, 16).map((e) => e.drum)).toEqual(['snare', 'hat']);
  });

  it('변박의 큰박과 수동으로 켠 엇박을 구별하고 마지막 박은 모두 자른다', () => {
    const song = changeMeter(newSong(-1, 2), { signature: '7/8 (2+3+2)', division: 2 })!;
    const p = song.parts[0];
    const { steps, starts } = barGrid(song.meter);
    p.energy = 65;
    p.dropout = true;
    p.texture = [null, { layers: { hat: true, kick: true, snare: false } }];
    for (const row of Object.values(p.drums)) row.fill(true);
    for (let t = 0; t < steps; t++) {
      expect(sounds(song, t).map((e) => e.drum)).toEqual(
        starts.includes(t) ? ['kick', 'snare'] : [],
      );
      expect(sounds(song, t + steps).map((e) => e.drum)).toEqual(
        t < starts.at(-1)! ? ['kick', 'hat'] : [],
      );
    }
  });

  it('마디 경계에서 멜로디를 끄면 앞 음을 자르고 무음의 꼬리를 미리 듣기에 내지 않는다', async () => {
    const song = newSong(-1, 2);
    const p = song.parts[0];
    p.melody[14] = 64;
    p.lengths[14] = 8;
    p.melody[24] = 72;
    p.texture = [{ energy: 10 }, { layers: { melody: false } }];
    const audition = () => sounds(song, 16, false, undefined, true);
    expect(sounds(song, 14)[0].duration).toBe(2);
    expect(audition()).toEqual([]);
    expect(sounds(song, 24)).toEqual([]);
    const midi = Array.from(new Uint8Array(await renderMidi(song).arrayBuffer()));
    // Two sixteenths between note-on and note-off are 240 MIDI ticks.
    const start = midi.indexOf(0x90);
    expect(midi.slice(start + 3, start + 8)).toEqual([0x81, 0x70, 0x80, 64, 0]);
    expect(midi.lastIndexOf(0x90)).toBe(start);
    p.texture = [{ layers: { melody: false } }, null];
    expect(sounds(song, 14)).toEqual([]);
    expect(audition()).toEqual([]);
    expect(sounds(song, 24)[0].midi).toBe(72);
    p.texture = [{ energy: 10 }, null];
    expect(sounds(song, 14)[0].duration).toBe(8);
    expect(audition()[0]).toMatchObject({
      midi: 64,
      duration: 6,
      volume: sounds(song, 14)[0].volume,
    });
  });

  it('저장 파일, 원본 보관함, 박자 변경, 크기 조절과 변주에서 독립 사본을 유지한다', () => {
    const s = newSong(-1, 2);
    const p = s.parts[0];
    p.texture = [{ energy: 0, layers: { kick: true, bass: false } }, null];
    const song = withThemeLibrary(s);
    const read = parseSong(JSON.parse(JSON.stringify(song)));
    expect(read).toEqual(song);
    expect(changeMeter(song, { signature: '6/8', division: 4 })!.parts[0].texture).toEqual(
      p.texture,
    );
    const extended = resizePart(p, 4, 4);
    expect(extended.texture).toEqual([...p.texture, null, null]);
    expect(resizePart(extended, 1, 4).texture).toEqual(p.texture.slice(0, 1));
    expect(emptyPart(p, 3, 4).texture).toBeUndefined();
    expect(develop(p, 'reverse').texture).toEqual([null, p.texture[0]]);
    const expanded = develop(p, 'expand');
    expect(expanded.texture).toEqual([p.texture[0], p.texture[0], null, null]);
    expect(parseSong({ ...s, parts: [expanded] }).parts[0]).toEqual(expanded);
    expanded.texture![0]!.layers!.kick = false;
    expect(expanded.texture![1]!.layers!.kick).toBe(true);
    expect(p.texture[0]!.layers!.kick).toBe(true);
  });

  it('마디 수, 에너지 범위, 처음 보는 악기, 잘못된 자료형을 거절한다', () => {
    const song = newSong(-1, 1);
    for (const invalid of [
      null,
      {},
      [],
      [null, null],
      Array(1),
      [42],
      [[]],
      [false],
      [{ extra: true }],
      [{ energy: 101 }],
      [{ energy: -1 }],
      [{ energy: 2.5 }],
      [{ energy: '25' }],
      [{ energy: NaN }],
      [{ layers: null }],
      [{ layers: [] }],
      [{ layers: { hat: 1 } }],
      [{ layers: { drums: false } }],
    ]) {
      song.parts[0].texture = invalid as BarTexture[];
      expect(() => parseSong(song)).toThrow(/에너지/);
    }
  });
});
