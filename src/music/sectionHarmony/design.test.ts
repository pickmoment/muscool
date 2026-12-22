import { describe, expect, it } from 'vitest';
import { sounds } from '../../audio/score';
import { changeMeter, newSong, parseSong } from '../song';
import { keyProgressions } from '../tonality';
import { defaults, harmonyDraft, patternId, recommend } from './design';
import { preview } from '../sectionPreview';
import { genres } from './types';

function fixture() {
  const song = newSong(-1, 4);
  song.parts.unshift(newSong(-1, 2).parts[0]);
  song.parts.push(newSong(-1, 3).parts[0]);
  const [prev, part, next] = song.parts;
  prev.harmony.chords[1] = 'G7';
  next.harmony.chords[0] = 'F';
  part.harmony.chords = ['Am', null, null, 'F'];
  part.harmony.bass = true;
  part.harmony.patterns = [
    null,
    { style: 'pop-steady', chords: [0, 6], bass: [0, 8], chordMode: 'strum' },
    null,
    null,
  ];
  part.melody[16] = 60;
  part.bassline = Array(64).fill(null);
  part.bassline[16] = 36;
  part.drums.hat[24] = true;
  return song;
}

describe('구간 화성 설계', () => {
  it('잠금으로 여러 후보가 같아져도 선택한 진행을 잃지 않는다', () => {
    const song = fixture();
    const settings = defaults(song, 1, true);
    const chosen = recommend(song, 1, settings).at(-1)!;
    const id = patternId(chosen.pattern);
    for (const locked of [[0, 1, 2, 3], [0, 1, 2], []]) {
      const choices = recommend(song, 1, { ...settings, locked }, id);
      const current = choices.find((c) => patternId(c.pattern) === id)!;
      expect(current.chords).toEqual(
        chosen.chords.map((c, i) => (locked.includes(i) ? song.parts[1].harmony.chords[i] : c)),
      );
      expect(new Set(choices.map((c) => c.chords.join())).size).toBe(choices.length);
    }
  });
  it('원본 코드와 쉼을 잠그고 진행만 바꿔도 수동 베이스와 반주를 보존한다', () => {
    const song = fixture();
    const original = structuredClone(song);
    const settings = defaults(song, 1, true);
    expect(settings).toMatchObject({ melody: true, bass: true, connect: true });
    expect(defaults(song, 1, false).connect).toBe(false);
    const choices = recommend(song, 1, { ...settings, locked: [0, 2] });
    expect(new Set(choices.map((c) => c.chords.join())).size).toBe(choices.length);
    for (const choice of choices) {
      expect(choice.chords[0]).toBe('Am');
      expect(choice.chords[2]).toBeNull();
      const { draft, changed } = harmonyDraft(song, 1, choice);
      expect(changed).toBe(choice.chords[3] === 'F' ? 1 : 2);
      const expected = structuredClone(song);
      expected.parts[1].harmony.chords = choice.chords;
      expect(draft).toEqual(expected);
      expect(parseSong(draft)).toEqual(draft);
      expect(sounds(draft, 48).some((s) => s.channel === 2 && s.midi === 36)).toBe(true);
    }
    expect(song).toEqual(original);
  });

  it('전체를 잠그면 유일한 결과는 원본이다', () => {
    const song = fixture();
    const choices = recommend(song, 1, { ...defaults(song, 1, true), locked: [0, 1, 2, 3] });
    expect(choices).toHaveLength(1);
    expect(harmonyDraft(song, 1, choices[0])).toEqual({ draft: song, changed: 0 });
  });

  it('기본 반복에서 기존 예시 전부를 선택하고 자동 베이스는 새 근음으로 연주한다', () => {
    for (const minor of [false, true]) {
      const song = { ...newSong(-1, 8), minor, tonic: 5 };
      song.parts[0].harmony.bass = true;
      const settings = defaults(song, 0, false);
      expect(settings).toMatchObject({ development: '변형', bass: false });
      const choices = recommend(song, 0, { ...settings, genre: '기본', development: '반복' });
      for (const { chords } of keyProgressions(song))
        expect(choices.some((c) => c.chords.join() === [...chords, ...chords].join())).toBe(true);
      const { draft } = harmonyDraft(song, 0, choices[0]);
      expect(draft.parts[0].bassline).toBeUndefined();
      expect(sounds(draft, 0).some((s) => s.channel === 2)).toBe(true);
    }
  });

  it('한 마디에서도 모든 장르에 후보가 있다', () => {
    const song = newSong(-1, 1);
    for (const genre of genres) {
      const choices = recommend(song, 0, { ...defaults(song, 0, false), genre });
      expect(choices.length).toBeGreaterThan(0);
      expect(choices.every((c) => c.pattern.genre === genre && c.chords.length === 1)).toBe(true);
    }
  });

  it('변박에서도 앞뒤 한 마디 범위는 곡을 벗어나지 않는다', () => {
    const song = changeMeter(fixture(), { signature: '7/8 (2+2+3)', division: 2 })!;
    expect(preview(song, 0, '앞뒤 한 마디 포함').range).toMatchObject({ start: 0, end: 42 });
    expect(preview(song, 1, '앞뒤 한 마디 포함').range).toMatchObject({ start: 14, end: 98 });
    expect(preview(song, 1, '합주').range).toMatchObject({ start: 28, end: 84 });
    expect(preview(song, 2, '앞뒤 한 마디 포함').range).toMatchObject({ start: 70, end: 126 });
  });

  it('화음만 들어 볼 때 음소거와 반주 패턴은 재생 사본에서만 해제된다', () => {
    const song = fixture();
    const p = song.parts[1];
    p.energy = 0;
    p.dropout = true;
    p.volumes.chords = 0;
    const original = structuredClone(song);
    const { range, score, audible } = preview(song, 1, '화음만');
    expect(audible).toBe(true);
    expect(range).toMatchObject({ start: 32, end: 96, solo: 'chords' });
    expect(sounds(score, 32).some((s) => s.channel === 1)).toBe(true);
    expect(song).toEqual(original);
    expect(preview(newSong(-1), 0, '화음만').audible).toBe(false);
  });
});
