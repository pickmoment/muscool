import { describe, expect, it } from 'vitest';
import { sounds } from '../../audio/score';
import { barGrid } from '../meter';
import { changeMeter, newSong, parseSong, type Part, type Song } from '../song';
import { defaultSettings, design } from './design';
import { patterns } from './patterns';
import type { Settings } from './types';

const pop = patterns.find((p) => p.id === 'pop-straight')!;
const rock = patterns.find((p) => p.id === 'rock-backbeat')!;
function steady(part: Part, options: Partial<Settings> = {}): Settings {
  return { ...defaultSettings(part), development: 'steady', fill: false, ...options };
}

function events(song: Song, bar: number, channel?: number) {
  const { steps } = barGrid(song.meter);
  return Array.from({ length: steps }, (_, step) =>
    sounds(song, bar * steps + step).filter(
      (sound) => channel === undefined || sound.channel === channel,
    ),
  );
}

describe('구간 리듬 설계와 실제 연주', () => {
  it('연동할 때만 마디별 에너지와 구간 기본값으로 밀도를 조절하고 편성을 보존한다', () => {
    const song = newSong(-1, 4);
    const part = song.parts[0];
    part.energy = 50;
    part.texture = [{ energy: 25 }, null, { energy: 100, layers: { hat: false } }, { energy: 50 }];
    const original = structuredClone(song);
    const linked = design(song, 0, steady(part), pop);
    expect(linked.plans.map((p) => p.hits.hat.length)).toEqual([2, 4, 8, 4]);
    expect(linked.draft.parts[0].texture).toEqual(part.texture);
    const unlinked = design(song, 0, steady(part, { followEnergy: false }), pop);
    expect(unlinked.plans.map((p) => p.hits.hat.length)).toEqual([8, 8, 8, 8]);
    expect(song).toEqual(original);
  });

  it('기본은 드럼만 바꾸고 마디 수와 기존 베이스 유무에 맞는 설정을 고른다', () => {
    const song = newSong(-1, 1);
    const part = song.parts[0];
    part.harmony = { chords: ['C'], bass: true };
    part.melody[3] = 65;
    const settings = defaultSettings(part);
    expect(settings).toMatchObject({
      development: 'steady',
      layers: ['drums'],
      fill: false,
      bassMode: 'root',
    });
    const result = design(song, 0, settings, pop);
    expect(result.changed).toEqual([true]);
    expect(result.wroteBass).toBe(false);
    expect(result.rows[0]).toMatchObject({
      kick: [0, 8, 10],
      snare: [4, 12],
      hat: [0, 2, 4, 6, 8, 10, 12, 14],
    });
    expect(events(result.draft, 0, 9)[10].map((e) => e.drum)).toEqual(['kick', 'hat']);
    for (const channel of [0, 1, 2])
      expect(events(result.draft, 0, channel)).toEqual(events(song, 0, channel));
    const again = design(result.draft, 0, settings, pop);
    expect(again.changed).toEqual([false]);
    expect(again.draft).toEqual(result.draft);
    const long = newSong(-1, 8).parts[0];
    long.bassline = Array(long.melody.length).fill(null);
    expect(defaultSettings(long)).toMatchObject({ cycle: 4, fill: true, bassMode: 'keep' });
  });

  it('잠금 마디와 다른 구간의 연주를 보존하고 적용 전 원본은 수정하지 않는다', () => {
    const song = newSong(-1, 3);
    const part = song.parts[0];
    part.harmony = {
      chords: ['Am', 'F', 'G'],
      bass: true,
      patterns: [null, { style: 'ballad-open', chords: [0], bass: [0] }, null],
    };
    part.melody[17] = 62;
    part.drums.kick[30] = true;
    song.parts.unshift(newSong(0).parts[0]);
    song.parts.push(newSong(1).parts[0]);
    const original = structuredClone(song);
    const settings = steady(part, {
      layers: ['drums', 'chords', 'bass', 'melody'],
      locked: [1],
      bassMode: 'octave',
    });
    const result = design(song, 1, settings, rock);
    expect(song).toEqual(original);
    expect(result.skipped).toEqual([[], settings.layers, []]);
    expect(result.changed).toEqual([true, false, true]);
    expect(result.wroteBass).toBe(true);
    expect(result.rows[1]).toEqual(result.before[1]);
    expect(result.draft.parts[0]).toEqual(original.parts[0]);
    expect(result.draft.parts[2]).toEqual(original.parts[2]);
    expect(events(result.draft, 5)).toEqual(events(original, 5));
    expect(events(result.draft, 5, 2)[0]).toMatchObject([{ midi: 41, duration: 13 }]);
    expect(events(result.draft, 4, 2)[2]).toMatchObject([{ midi: 45 }]);
    expect(events(result.draft, 4)).not.toEqual(events(original, 4));
    const locked = design(song, 1, { ...settings, locked: [0, 1, 2] }, rock);
    expect(locked.changed).toEqual([false, false, false]);
    expect(locked.draft).toEqual(original);
  });

  it('보호된 레이어만 건너뛰고 같은 마디의 빈 레이어는 채운다', () => {
    const song = newSong(-1, 2);
    const part = song.parts[0];
    part.harmony = {
      chords: ['C', 'G'],
      bass: false,
      patterns: [null, { style: 'ballad-open', chords: [3], bass: [] }],
    };
    part.drums.snare[7] = true;
    part.melody[3] = 65;
    part.bassline = Array<number | null>(32).fill(null);
    part.bassline[21] = 29;
    const settings = steady(part, {
      layers: ['drums', 'bass', 'chords', 'melody'],
      protect: true,
      bassMode: 'root',
    });
    const result = design(song, 0, settings, pop);
    expect(result.skipped).toEqual([
      ['drums', 'melody'],
      ['bass', 'chords'],
    ]);
    expect(result.changed).toEqual([true, true]);
    expect(result.rows[0]).toMatchObject({
      kick: [],
      snare: [7],
      hat: [],
      melody: [3],
      bass: [0, 8, 10],
    });
    expect(result.rows[1]).toMatchObject({ kick: [0, 8, 10], bass: [5], chords: [3], melody: [] });
    expect(result.draft.parts[0].harmony.patterns?.[0]?.style).toBe(pop.style);
    expect(result.draft.parts[0].harmony.patterns?.[1]).toEqual(part.harmony.patterns?.[1]);
    expect(events(result.draft, 1, 2)).toEqual(events(song, 1, 2));
  });

  it('화음 연주법만 바꾸면 기본 반주와 장르 반주의 자동 베이스 음 길이는 저장 후에도 같다', () => {
    const song = newSong(-1, 2);
    const part = song.parts[0];
    part.harmony = {
      chords: ['C', 'Am'],
      bass: true,
      patterns: [null, { style: 'ballad-open', chords: [0], bass: [0] }],
    };
    const settings = steady(part, { layers: ['chords'], chordMode: 'short' });
    const { draft, changed, wroteBass } = design(song, 0, settings, rock);
    expect(changed).toEqual([true, true]);
    expect(wroteBass).toBe(false);
    expect(draft.parts[0].bassline).toBeUndefined();
    const saved = parseSong(JSON.parse(JSON.stringify(draft)));
    expect(saved).toEqual(draft);
    for (const bar of [0, 1]) {
      expect(events(saved, bar, 2)).toEqual(events(song, bar, 2));
      expect(events(saved, bar, 1)[4].map((e) => e.duration)).toEqual([1, 1, 1]);
    }
    expect(events(saved, 0, 2)[0]).toMatchObject([{ duration: 5 }]);
    expect(events(saved, 1, 2)[0]).toMatchObject([{ duration: 13 }]);
    expect(design(saved, 0, settings, rock).changed).toEqual([false, false]);
  });

  it('음높이 유지 모드는 직접 입력한 베이스와 멜로디의 음 순서와 강약을 살린다', () => {
    const song = newSong(-1, 1);
    const part = song.parts[0];
    part.bassline = Array<number | null>(16).fill(null);
    part.bassline[1] = 49;
    part.bassline[6] = 31;
    part.bassline[13] = 37;
    part.melody[3] = 72;
    part.melody[11] = 60;
    part.strengths[3] = 65;
    part.strengths[11] = 93;
    const result = design(song, 0, steady(part, { layers: ['bass', 'melody'] }), pop);
    expect(result.changed).toEqual([true]);
    expect(result.rows[0]).toMatchObject({
      bass: [0, 8, 10],
      melody: [0, 8],
      chords: [],
      kick: [],
    });
    const saved = parseSong(JSON.parse(JSON.stringify(result.draft)));
    expect(
      events(saved, 0, 2)
        .flat()
        .map((e) => e.midi),
    ).toEqual([49, 31, 37]);
    expect(
      events(saved, 0, 0)
        .flat()
        .map((e) => e.midi),
    ).toEqual([72, 60]);
    expect(saved.parts[0].strengths[0]).toBe(65);
    expect(saved.parts[0].strengths[8]).toBe(93);
  });

  it('지정한 마디의 리듬과 화음 연주법을 재사용하되 대상 마디의 화성과 가락은 유지한다', () => {
    const song = changeMeter(newSong(-1, 2), { signature: '7/8 (2+3+2)', division: 2 })!;
    const part = song.parts[0];
    part.harmony = {
      chords: ['F', 'C'],
      bass: false,
      patterns: [null, { style: 'ballad-open', chordMode: 'strum', chords: [2, 9], bass: [1, 8] }],
    };
    part.drums.kick[15] = true;
    part.drums.snare[24] = true;
    part.melody[0] = 62;
    part.melody[7] = 67;
    const settings = steady(part, { layers: ['drums', 'chords', 'bass', 'melody'], locked: [1] });
    const result = design(song, 0, settings, rock, 1);
    const source = { kick: [1], snare: [10], hat: [], chords: [2, 9], bass: [1, 8] };
    expect(result.plans.map((plan) => plan.hits)).toEqual([source, source]);
    expect(result.rows[0]).toEqual({ ...source, melody: [2, 9] });
    expect(result.changed).toEqual([true, false]);
    expect(result.draft.parts[0].harmony.patterns?.[0]).toMatchObject({
      style: 'ballad-open',
      chordMode: 'strum',
    });
    const saved = parseSong(JSON.parse(JSON.stringify(result.draft)));
    expect(events(saved, 0, 1)[2]).toMatchObject([{ midi: 48 }]);
    expect(events(saved, 0, 1)[3]).toMatchObject([{ midi: 53 }]);
    expect(
      events(saved, 0, 2)
        .flat()
        .map((e) => e.midi),
    ).toEqual([41, 41]);
    expect(
      events(saved, 0, 0)
        .flat()
        .map((e) => e.midi),
    ).toEqual([62, 67]);
    expect(events(saved, 1)).toEqual(events(song, 1));
  });
});
