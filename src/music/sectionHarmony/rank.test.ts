import { describe, expect, it } from 'vitest';
import type { ChordId } from '../chords';
import { changeMeter, maxSongBars, newSong } from '../song';
import { rank } from './rank';
import type { Progression, Settings } from './types';

const settings: Settings = {
  genre: '전체',
  mood: '자유',
  development: '반복',
  color: '원형',
  melody: true,
  bass: true,
  connect: true,
  locked: [],
};
function option(...chords: (ChordId | null)[]): Progression {
  const name = chords.join(' ');
  return {
    pattern: {
      name,
      description: name,
      genre: '팝',
      moods: ['서정적'],
      chords: chords.filter((id) => id !== null),
    },
    chords,
  };
}

describe('구간 화성 후보 정렬', () => {
  it('동점의 순서와 원본을 보존하고 선택한 성격을 우선하되 다른 후보도 남긴다', () => {
    const song = newSong(-1, 1);
    const choices = [option('F'), option('C'), option('Am')];
    choices[2].pattern.moods = ['긴장감'];
    const original = structuredClone({ song, choices });
    expect(rank(song, 0, settings, choices).map((c) => c.chords)).toEqual([['F'], ['C'], ['Am']]);
    const ordered = rank(song, 0, { ...settings, mood: '긴장감' }, choices);
    expect(ordered.map((c) => c.chords)).toEqual([['Am'], ['F'], ['C']]);
    expect(ordered[0].reasons.join()).toContain('긴장감');
    expect({ song, choices }).toEqual(original);
    expect(rank(song, 0, settings, [])).toEqual([]);
  });

  it('강박과 음의 길이 및 세기를 반영해 주요 음을 골라낸다', () => {
    const song = newSong(-1, 1);
    const part = song.parts[0];
    const choices = [option('Dm'), option('C')];
    part.melody[0] = 64;
    part.melody[3] = 65;
    part.lengths[0] = part.lengths[3] = 1;
    const first = () => rank(song, 0, settings, choices)[0].chords[0];
    expect(first()).toBe('C');
    part.lengths[3] = 8;
    expect(first()).toBe('Dm');
    part.melody[0] = null;
    part.melody[7] = 64;
    part.lengths[7] = part.lengths[3] = 1;
    part.strengths[7] = 120;
    part.strengths[3] = 40;
    expect(first()).toBe('C');
    expect(rank(song, 0, { ...settings, melody: false }, choices)[0].chords).toEqual(['Dm']);
  });

  it('잠근 쉼 마디에서 다음 마디로 넘어온 긴 음도 듣고 실제 끝에서 끊는다', () => {
    const song = changeMeter(newSong(-1, 2), { signature: '7/8 (2+2+3)', division: 2 })!;
    const part = song.parts[0];
    const choices = [option(null, 'Dm'), option(null, 'C')];
    part.melody[12] = 64;
    part.lengths[12] = 9;
    const ordered = () => rank(song, 0, { ...settings, locked: [0] }, choices);
    expect(ordered()[0].chords).toEqual([null, 'C']);
    expect(ordered()[0].reasons.join()).toContain('가락');
    part.melody[14] = 65;
    expect(ordered()[0].chords).toEqual([null, 'Dm']);
  });

  it('자동 베이스는 무시하고 직접 연주한 저음에 근음, 화음 구성음 순으로 맞춘다', () => {
    const song = newSong(-1, 1);
    const part = song.parts[0];
    part.harmony = { chords: ['Am'], bass: true };
    const choices = [option('Dm'), option('Am'), option('C')];
    const order = (bass = true) =>
      rank(song, 0, { ...settings, bass }, choices).map((c) => c.chords[0]);
    expect(order()).toEqual(['Dm', 'Am', 'C']);
    part.bassline = Array(16).fill(null);
    part.bassline[0] = 36;
    expect(order()).toEqual(['C', 'Am', 'Dm']);
    expect(order(false)).toEqual(['Dm', 'Am', 'C']);
  });

  it('앞과 뒤의 한 마디만 연결하고 양쪽 경계의 쉼을 건너뛰지 않는다', () => {
    const song = newSong(-1, 1);
    const prev = newSong(-1, 2).parts[0];
    const next = newSong(-1, 2).parts[0];
    song.parts = [prev, song.parts[0], next];
    prev.harmony.chords = ['G7', 'G7'];
    next.harmony.chords = ['F', 'F'];
    const choices = [option('B'), option('C')];
    const first = (connect = true) => rank(song, 1, { ...settings, connect }, choices)[0];
    expect(first().chords).toEqual(['C']);
    expect(first().reasons.join()).toContain('앞 구간');
    expect(first().reasons.join()).toContain('다음 구간');
    expect(first(false).chords).toEqual(['B']);
    prev.harmony.chords[1] = null;
    expect(first().chords).toEqual(['C']);
    next.harmony.chords[0] = null;
    expect(first().chords).toEqual(['B']);
    prev.harmony.chords[1] = 'G7';
    expect(first().chords).toEqual(['C']);
  });

  it('잠금 양옆의 흐름을 비교하고 단조 종지와 순환을 구별한다', () => {
    const song = newSong(-1, 2);
    song.minor = true;
    song.tonic = 9;
    const fixed = [option('B', 'Am'), option('E7', 'Am')];
    expect(rank(song, 0, { ...settings, locked: [1] }, fixed)[0].chords).toEqual(['E7', 'Am']);
    const choices = [option('Am', 'E7'), option('E7', 'Am')];
    const first = (development: Settings['development']) =>
      rank(song, 0, { ...settings, development }, choices)[0];
    expect(first('종지').chords).toEqual(['E7', 'Am']);
    expect(first('순환').chords).toEqual(['Am', 'E7']);
  });

  it('최대 길이와 촘촘한 박자 분할에서 정렬 결과가 결정적이다', () => {
    const song = changeMeter(newSong(-1, maxSongBars), { signature: '12/8', division: 8 })!;
    song.parts[0].melody.fill(64);
    const choices = [
      option(...Array(maxSongBars).fill('Dm')),
      option(...Array(maxSongBars).fill('C')),
    ];
    const result = rank(song, 0, settings, choices);
    expect(result.every((c) => Number.isFinite(c.score))).toBe(true);
    expect(result[0].chords[0]).toBe('C');
    expect(rank(song, 0, settings, choices)).toEqual(result);
  });
});
