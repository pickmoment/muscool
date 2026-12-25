import { describe, expect, it } from 'vitest';
import { barContent, restoreBar, snapshotBar } from './barVersions';
import { changeMeter, newSong, parseSong } from './song';
import { defaultMeter } from './meter';

describe('마디 버전', () => {
  it('한 마디만 따로 보관하고 반주, 강약, 드럼, 추가 성부까지 독립적으로 복원한다', () => {
    const meter = { signature: '6/8', division: 1 } as const;
    const song = changeMeter(newSong(-1, 3), meter)!;
    const p = song.parts[0];
    p.melody[8] = 65;
    p.lengths[8] = 5;
    p.strengths[8] = 91;
    p.drums.hat[7] = true;
    p.harmony = { chords: ['C', 'F', 'G'], secondChords: [null, 'G', null], bass: true };
    p.bassline = Array(18).fill(null);
    p.bassline![7] = 38;
    p.texture = [null, { layers: { kick: false } }, null];
    p.dynamics = [50, 75, 95];
    p.orchestra = [
      {
        style: 'answer',
        instrument: 'flute',
        volume: 75,
        threshold: 0,
        muted: false,
        bars: [false, true, null],
        answers: [null, [{ midi: 70, at: 2, strength: 73, length: 1 }], null],
      },
    ];
    const version = structuredClone({ number: 1, meter, measure: snapshotBar(p, 1, meter) });
    expect(version.measure.melody).toHaveLength(6);
    p.instrument = 'oboe';
    p.volumes.melody = 0.33;
    p.melody[0] = 63;
    p.drums.kick[12] = true;
    const expected = structuredClone(p);
    p.melody[8] = null;
    p.lengths[8] = 1;
    p.strengths[8] = 40;
    p.drums.hat[7] = false;
    p.harmony.chords[1] = 'C';
    delete p.harmony.secondChords;
    p.bassline![7] = null;
    p.dynamics[1] = 100;
    p.texture[1] = null;
    p.orchestra[0].bars[1] = false;
    p.orchestra[0].answers![1] = [];
    restoreBar(p, 1, version, meter);
    expect(p).toEqual(expected);
    expect(parseSong(song)).toEqual(song);
    p.orchestra[0].answers![1]![0].midi = 65;
    expect(version.measure.orchestra![0].answers![0]![0].midi).toBe(70);
  });

  it('저장 후 바뀐 자동 베이스 설정은 다른 마디에 유지하며 격자가 다르면 적용하지 않는다', () => {
    const p = newSong(-1, 2).parts[0];
    p.harmony = { chords: ['C', 'F'], bass: true };
    const version = { number: 1, meter: defaultMeter, measure: snapshotBar(p, 1, defaultMeter) };
    p.harmony.bass = false;
    expect(() => restoreBar(p, 1, version, { signature: '3/4', division: 4 })).toThrow();
    expect(p.bassline).toBeUndefined();
    restoreBar(p, 1, version, defaultMeter);
    expect(p.harmony.bass).toBe(false);
    expect(p.bassline?.slice(0, 16)).toEqual(Array(16).fill(null));
    expect(p.bassline?.[16]).toBe(41);
    expect(barContent(snapshotBar(p, 1, defaultMeter), defaultMeter)).toEqual(
      barContent(version.measure, defaultMeter),
    );
  });
});
