import { describe, it, expect } from 'vitest';
import { CHORDS, setSecondChord } from '../music/chords';
import { autoBassline, matchesAutoBassBar, secondBackingStep } from '../music/bassline';
import { barGrid, type Meter } from '../music/meter';
import { changeMeter, newSong, parseSong, resizePart } from '../music/song';
import { develop, rekey } from '../music/development';
import { copyMeasure } from '../music/measure';
import { sounds } from './score';
import { renderMidi, renderMultitrackMidi } from './midi';

function example() {
  const song = newSong(-1, 2);
  const p = song.parts[0];
  p.harmony = { chords: ['C', 'G'], bass: true, secondChords: ['Am', null] };
  p.orchestra = [
    {
      style: 'pad',
      instrument: 'strings',
      volume: 70,
      muted: false,
      threshold: 0,
      bars: [null, null],
    },
  ];
  return song;
}

describe('마디 중간의 화음', () => {
  const meters: Meter[] = [
    { signature: '4/4', division: 4 },
    { signature: '3/4', division: 3 },
    { signature: '6/8', division: 2 },
    { signature: '7/8 (2+2+3)', division: 2 },
  ];
  it.each(meters)('$signature 박자에서 화음과 자동 베이스, 패드가 같은 박에 바뀐다', (meter) => {
    const song = parseSong(changeMeter(example(), meter));
    const part = song.parts[0];
    const grid = barGrid(meter);
    const split = secondBackingStep(grid);
    for (const [at, id, duration] of [
      [0, 'C', split],
      [split, 'Am', grid.steps - split],
    ] as const) {
      const hits = sounds(song, at);
      expect(hits.filter((e) => e.channel === 1).map((e) => e.midi)).toEqual(CHORDS[id].notes);
      expect(hits.find((e) => e.channel === 2)?.midi).toBe(CHORDS[id].root);
      const pad = hits.filter((e) => e.channel === 3);
      expect(pad.map((e) => e.midi % 12).sort()).toEqual(
        CHORDS[id].notes.map((n) => n % 12).sort(),
      );
      expect(pad.every((e) => e.duration === duration)).toBe(true);
    }
    const bass = autoBassline(part, grid);
    expect(bass[split]).toBe(33);
    part.bassline = bass;
    expect(matchesAutoBassBar(part, 0, grid)).toBe(true);
    part.bassline[split] = 35;
    expect(sounds(song, split).find((e) => e.channel === 2)?.midi).toBe(35);
  });
  it('아르페지오와 알베르티 패턴은 변경점을 넘지 않고 쉬는 패턴을 켜지 않는다', () => {
    for (const chordMode of ['arpeggio', 'alberti', 'strum'] as const) {
      const song = example();
      const pattern = { style: 'pop-steady' as const, chordMode, chords: [0], bass: [0, 10] };
      song.parts[0].harmony.patterns = [pattern, null];
      const chord = (step: number) => sounds(song, step).filter((e) => e.channel === 1);
      expect(chord(8).length).toBeGreaterThan(0);
      for (let step = 0; step < 16; step++)
        for (const e of chord(step)) {
          expect(CHORDS[step < 8 ? 'C' : 'Am'].notes).toContain(e.midi);
          expect(step + e.duration).toBeLessThanOrEqual(step < 8 ? 8 : 16);
        }
      pattern.chords = [];
      expect(chord(8)).toEqual([]);
      expect(sounds(song, 10).find((e) => e.channel === 2)?.midi).toBe(33);
    }
  });
  it('쉼으로 시작하는 마디와 복사, 변주, 조성 이동, 파일 복구를 지원한다', () => {
    const song = example();
    const p = song.parts[0];
    p.dynamics = [55, 90];
    p.harmony.chords[0] = null;
    p.harmony.connected = true;
    expect(sounds(song, 0)).toEqual([]);
    expect(sounds(song, 8).length).toBeGreaterThan(0);
    expect(parseSong(JSON.parse(JSON.stringify(song)))).toEqual(song);
    expect(rekey(song, 2, false).parts[0].harmony.secondChords).toEqual(['Bm', null]);
    expect(develop(p, 'reverse').harmony.secondChords).toEqual([null, 'Am']);
    expect(develop(p, 'expand').harmony.chords).toEqual([null, 'Am', 'G', 'G']);
    expect(resizePart(p, 3, 4).dynamics).toEqual([55, 90, null]);
    copyMeasure(p, 0, p, 1);
    expect(p.harmony.secondChords).toEqual(['Am', 'Am']);
    expect(p.dynamics).toEqual([55, 55]);
    setSecondChord(p.harmony, 0, null);
    setSecondChord(p.harmony, 1, null);
    expect(p.harmony.secondChords).toBeUndefined();
    p.harmony.secondChords = ['Am'];
    expect(() => parseSong(song)).toThrow();
    delete p.harmony.secondChords;
    p.dynamics = [-1, 100];
    expect(() => parseSong(song)).toThrow();
  });
  it('두 MIDI 형식에서 후반 베이스와 마디별 음량을 내보낸다', async () => {
    const song = example();
    song.parts[0].dynamics = [50, 0];
    const bass = sounds(song, 8).find((e) => e.channel === 2)!;
    expect(bass.midi).toBe(33);
    expect(sounds(song, 16)).toEqual([]);
    for (const render of [renderMidi, renderMultitrackMidi]) {
      const data = new Uint8Array(await render(song).arrayBuffer());
      expect(
        data.some(
          (byte, i) =>
            byte === 146 && data[i + 1] === 33 && data[i + 2] === Math.round(bass.volume * 127),
        ),
      ).toBe(true);
      expect(data.some((byte, i) => byte === 146 && data[i + 1] === 43)).toBe(false);
    }
  });
});
