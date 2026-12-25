import { describe, expect, it } from 'vitest';
import { sounds } from '../audio/score';
import { snapshotBar } from './barVersions';
import { insertBar, insertBarVersions, removeBarVersions } from './insertBar';
import { barGrid, defaultMeter } from './meter';
import { changeMeter, emptyPart, maxSongBars, newSong, parseSong, type Song } from './song';

function barSounds(song: Song, bar: number) {
  const { steps } = barGrid(song.meter);
  return Array.from({ length: steps }, (_, i) =>
    sounds(song, bar * steps + i, false, undefined, !i),
  );
}

describe('마디 삽입', () => {
  it('홀수 박자 구간 중간에 한 마디를 삽입하고 주변 마디와 악기 설정을 보존한다', () => {
    const meter = { signature: '7/8 (2+3+2)', division: 2 } as const;
    const song = changeMeter(newSong(-1, 3), meter)!;
    const { steps } = barGrid(meter);
    const part = song.parts[0];
    const surrounding = emptyPart(part, 1, meter.division);
    surrounding.melody[0] = 60;
    song.parts = [surrounding, part, surrounding];
    song.themes = [part];
    song.tonic = 4;
    song.minor = true;
    part.instrument = 'oboe';
    part.chordInstrument = 'harp';
    part.bassInstrument = 'doubleBass';
    part.harmony = {
      chords: ['C', 'G', 'F'],
      bass: true,
      connected: false,
      secondChords: [null, 'Am', null],
      patterns: [null, { style: 'rock-backbeat', chords: [0, 4], bass: [0, 4] }, null],
    };
    part.bassline = Array(steps * 3).fill(null);
    part.bassline![2 * steps + 1] = 44;
    part.melody[steps] = 64;
    part.melody[2 * steps + 3] = 67;
    part.drums.hat[steps + 7] = true;
    part.texture = [null, { layers: { kick: false } }, null];
    part.dynamics = [80, 76, null];
    part.orchestra = [
      {
        style: 'answer',
        instrument: 'flute',
        volume: 75,
        threshold: 0,
        muted: false,
        bars: [null, false, true],
        answers: [[], null, [{ midi: 72, at: 8, length: 2, strength: 80 }]],
      },
    ];
    const candidate = snapshotBar(part, 1, meter);
    candidate.harmony.chords[0] = 'Dm';
    candidate.harmony.patterns![0]!.chordMode = 'short';
    candidate.bassline![4] = 38;
    candidate.melody[0] = 69;
    candidate.lengths[0] = 3;
    candidate.strengths[0] = 91;
    candidate.instrument = 'piano';
    candidate.volumes.melody = 1;
    candidate.orchestra![0].volume = 30;
    candidate.orchestra![0].bars[0] = true;
    candidate.orchestra![0].answers![0] = [{ midi: 74, at: 8, length: 1, strength: 70 }];
    const before = structuredClone(song);

    const result = insertBar(song, 1, 1, candidate)!;
    const edited = result.parts[1];
    expect(parseSong(result)).toEqual(result);
    expect(result).toMatchObject({ tonic: 4, minor: true, meter, themes: before.themes });
    expect(edited).toMatchObject({
      instrument: 'oboe',
      chordInstrument: 'harp',
      bassInstrument: 'doubleBass',
      volumes: part.volumes,
      harmony: {
        chords: ['C', 'G', 'Dm', 'F'],
        secondChords: [null, 'Am', 'Am', null],
        connected: false,
      },
      texture: [null, { layers: { kick: false } }, { layers: { kick: false } }, null],
      dynamics: [80, 76, 76, null],
      orchestra: [{ instrument: 'flute', volume: 75, bars: [null, false, true, true] }],
    });
    for (const [beforeBar, afterBar] of [
      [0, 0],
      [1, 1],
      [2, 2],
      [3, 4],
      [4, 5],
    ]) {
      expect(barSounds(result, afterBar)).toEqual(barSounds(song, beforeBar));
    }
    const events = barSounds(result, 3);
    expect(events[0]).toContainEqual(
      expect.objectContaining({ midi: 69, velocity: 91, duration: 3, instrument: 'oboe' }),
    );
    expect(events[4]).toContainEqual(
      expect.objectContaining({ midi: 38, instrument: 'doubleBass' }),
    );
    expect(events[7]).toContainEqual(expect.objectContaining({ drum: 'hat' }));
    expect(events[8]).toContainEqual(expect.objectContaining({ midi: 74, instrument: 'flute' }));

    edited.harmony.patterns![2]!.chords.push(6);
    edited.texture![2]!.layers!.kick = true;
    edited.orchestra![0].answers![2]![0].midi = 70;
    result.parts[0].melody[0] = 63;
    expect(song).toEqual(before);
    expect(candidate.harmony.patterns![0]!.chords).toEqual([0, 4]);
    expect(candidate.texture![0]!.layers!.kick).toBe(false);
    expect(candidate.orchestra![0].answers![0]![0].midi).toBe(74);
    expect(result.themes).toEqual(before.themes);
  });

  it('빈 마디는 앞 마디에서 이어지는 음과 자동 응답을 내지 않는다', () => {
    const song = newSong(-1, 2);
    const part = song.parts[0];
    part.harmony = { chords: ['C', 'G'], bass: true };
    part.melody[14] = 64;
    part.lengths[14] = 7;
    part.orchestra = [
      {
        style: 'answer',
        instrument: 'flute',
        volume: 75,
        threshold: 0,
        muted: false,
        bars: [null, null],
      },
    ];
    const blank = emptyPart(part, 1, defaultMeter.division);
    blank.orchestra = [{ ...part.orchestra[0], bars: [null] }];

    const result = insertBar(song, 0, 0, blank)!;
    expect(barSounds(result, 1)).toEqual(Array.from({ length: 16 }, () => []));
    expect(sounds(result, 14).find((event) => event.channel === 0)?.duration).toBe(2);
    expect(sounds(song, 14).find((event) => event.channel === 0)?.duration).toBe(7);
    expect(result.parts[0].harmony.bass).toBe(true);
    expect(result.parts[0].bassline).toBeUndefined();
    expect(result.parts[0].orchestra![0].answers).toEqual([null, [], null]);
    expect(parseSong(result)).toEqual(result);
  });

  it('자동 베이스와 수동 베이스를 섞어도 반주와 쉼을 보존한다', () => {
    const song = newSong(-1, 2);
    const part = song.parts[0];
    part.harmony = { chords: ['C', 'F'], bass: true };
    part.orchestra = [
      {
        style: 'sub',
        instrument: 'doubleBass',
        volume: 72,
        threshold: 0,
        muted: false,
        bars: [null, null],
      },
    ];
    const candidate = newSong(-1, 1).parts[0];
    candidate.harmony = { chords: ['G'], secondChords: ['Am'], bass: false };
    candidate.bassline = Array(16).fill(null);
    candidate.bassline![3] = 39;
    candidate.texture = [{ energy: 82 }];
    candidate.dynamics = [72];

    const result = insertBar(song, 0, 0, candidate)!;
    const edited = result.parts[0];
    expect(edited.harmony.secondChords).toEqual([null, 'Am', null]);
    expect(edited.texture).toEqual([null, { energy: 82 }, null]);
    expect(edited.dynamics).toEqual([null, 72, null]);
    expect(barSounds(result, 0)).toEqual(barSounds(song, 0));
    expect(barSounds(result, 2)).toEqual(barSounds(song, 1));
    expect(
      barSounds(result, 1)
        .flat()
        .filter((event) => event.channel === 2),
    ).toMatchObject([{ midi: 39 }]);

    delete candidate.bassline;
    const silentBass = insertBar(song, 0, 0, candidate)!;
    expect(
      barSounds(silentBass, 1)
        .flat()
        .filter((event) => event.channel === 2),
    ).toEqual([]);
    expect(barSounds(silentBass, 2)).toEqual(barSounds(song, 1));
    expect(parseSong(result)).toEqual(result);
  });

  it('잘못된 위치와 다른 격자, 최대 마디 수를 거부한다', () => {
    const song = newSong(-1, 2);
    const candidate = newSong(-1, 1).parts[0];
    expect(insertBar(song, 1, 0, candidate)).toBeNull();
    expect(insertBar(song, 0, 0.5, candidate)).toBeNull();
    expect(insertBar(song, 0, 2, candidate)).toBeNull();
    expect(insertBar(song, 0, 0, song.parts[0])).toBeNull();
    expect(
      insertBar(changeMeter(song, { signature: '5/4', division: 4 })!, 0, 0, candidate),
    ).toBeNull();
    expect(insertBar(newSong(-1, maxSongBars), 0, 0, candidate)).toBeNull();
    expect(
      insertBar(newSong(-1, maxSongBars - 1), 0, 0, candidate)?.parts[0].harmony.chords,
    ).toHaveLength(maxSongBars);
    candidate.drums.snare.pop();
    expect(insertBar(song, 0, 0, candidate)).toBeNull();
  });
});

describe('삽입 전후 마디 버전', () => {
  it.each(['theme', 'song'] as const)(
    '%s 작업 공간의 번호만 옮기고 후보를 각각 저장한다',
    (scope) => {
      const other = scope === 'theme' ? 'song' : 'theme';
      const first = newSong(-1, 1).parts[0];
      const second = newSong(-1, 1).parts[0];
      first.melody[1] = 60;
      second.melody[2] = 67;
      const anOldVersion = { number: 3, meter: defaultMeter, measure: first };
      const versions = {
        [`${scope}-0`]: [anOldVersion],
        [`${scope}-1`]: [anOldVersion],
        [`${scope}-5`]: [anOldVersion],
        [`${other}-1`]: [anOldVersion],
      };

      const result = insertBarVersions(versions, scope, 1, [first, second], defaultMeter);
      expect(result).toEqual({
        [`${scope}-0`]: [anOldVersion],
        [`${scope}-1`]: [
          { number: 1, meter: defaultMeter, measure: first },
          { number: 2, meter: defaultMeter, measure: second },
        ],
        [`${scope}-2`]: [anOldVersion],
        [`${scope}-6`]: [anOldVersion],
        [`${other}-1`]: [anOldVersion],
      });
      expect(removeBarVersions(result, scope, 1)).toEqual(versions);
      expect(insertBarVersions(versions, scope, 1, [], defaultMeter)[`${scope}-1`]).toBeUndefined();
      result[`${scope}-1`][0].measure.melody[1] = 65;
      result[`${scope}-2`][0].measure.melody[1] = 69;
      expect(first.melody[1]).toBe(60);
    },
  );
});
