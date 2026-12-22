import { describe, it, expect } from 'vitest';
import { arrangeThemes, sketch, styles, forms, restyle, type FormId } from './forms';
import { develop, rekey, transformations, type Transformation } from './development';
import { newSong, parseSong, changeMeter, withThemeLibrary, songLength } from './song';
import { sounds } from '../audio/score';
import { renderMidi } from '../audio/midi';
import { isPitch } from './pitches';
import { CHORDS, isChordId, shiftChord, type ChordId } from './chords';

describe('작곡 작업실', () => {
  it.each(Object.keys(forms) as FormId[])('%s 형식과 장르 조합을 저장하고 읽는다', (form) => {
    for (const style of styles) {
      const s = sketch(form, style, 4, true);
      expect(parseSong(JSON.parse(JSON.stringify(s)))).toEqual(s);
      expect(s.parts.every((p) => p.harmony.patterns?.every((v) => v?.style === style.id))).toBe(
        true,
      );
      expect(s.parts).toHaveLength(forms[form].slots.length);
      expect(s.parts[0]).not.toBe(s.themes![0]);
    }
  });
  it('사용자 주제 하나로 론도를 미리 만들고 길이 한도를 지킨다', () => {
    const s = newSong(-1, 2);
    s.parts[0].melody[0] = 60;
    const result = arrangeThemes(s, 'rondo')!;
    expect(result.parts).toHaveLength(5);
    expect(result.parts[1].melody.at(-4)).toBe(60);
    expect(result.parts[3].melody[0]).toBe(72);
    expect(result.themes).toHaveLength(1);
    expect(s.parts).toHaveLength(1);
    expect(arrangeThemes(newSong(-1, 50), 'ternary')).toBeNull();
  });
  it('확대는 화음과 멜로디를 두 배로 늘리고 동형진행은 첫 동기를 반복한다', () => {
    const p = sketch('free', styles[0]).parts[0];
    const v = develop(p, 'expand');
    expect(v.melody.length).toBe(p.melody.length * 2);
    expect(v.melody[8]).toBe(p.melody[4]);
    expect(v.lengths[8]).toBe(2 * p.lengths[4]);
    expect(v.harmony.chords[1]).toBe(p.harmony.chords[0]);
    const sequence = develop(p, 'rise');
    expect(sequence.melody[16]).toBe(p.melody[0]! + 4);
  });
  it('기존 곡의 주제와 배치 사본을 모두 이조한다', () => {
    const s = withThemeLibrary(newSong(0)),
      original = structuredClone(s);
    for (let tonic = 0; tonic < 12; tonic++) {
      const next = rekey(s, tonic, true);
      expect(next.themes![0].melody).toEqual(next.parts[0].melody);
      expect(parseSong(next)).toEqual(next);
      for (const id of Object.keys(CHORDS))
        expect(isChordId(shiftChord(id as ChordId, tonic))).toBe(true);
    }
    expect(s).toEqual(original);
  });
  it('변주가 음역 안에 머물고 원본을 보존한다', () => {
    const s = sketch('free', styles[0]);
    const p = s.parts[0];
    p.melody[0] = 36;
    p.melody[4] = 96;
    const before = structuredClone(s);
    for (const kind of Object.keys(transformations) as Transformation[]) {
      const v = develop(p, kind, 8);
      expect(v.melody.every((n) => n === null || isPitch(n))).toBe(true);
      expect(parseSong({ ...s, parts: [v] }).parts[0]).toEqual(v);
    }
    expect(s).toEqual(before);
  });
  it('에너지로 반주를 줄여도 원본을 지우지 않고 MIDI 출력에도 같은 규칙을 쓴다', async () => {
    const s = sketch('free', styles[0]);
    const p = s.parts[0],
      drums = structuredClone(p.drums);
    const full = renderMidi(s).size;
    p.energy = 10;
    for (let i = 0; i < songLength(s); i++)
      expect(sounds(s, i).every((e) => e.channel === 0)).toBe(true);
    expect(renderMidi(s).size).toBeLessThan(full);
    expect(p.drums).toEqual(drums);
    p.energy = 100;
    expect(renderMidi(s).size).toBe(full);
  });
  it('6/8의 마지막 큰 박에서 모든 파트를 쉬고 앞선 긴 음도 자른다', () => {
    const s = changeMeter(sketch('free', styles[0]), { signature: '6/8', division: 2 })!;
    const p = s.parts[0];
    p.dropout = true;
    p.melody.fill(null);
    p.melody[36] = 60;
    p.lengths[36] = 12;
    for (let step = 0; step < 48; step++)
      expect(sounds(s, step).every((e) => step + e.duration <= 42)).toBe(true);
    expect(sounds(s, 36).find((e) => e.channel === 0)?.duration).toBe(6);
  });
  it('배치한 구간으로 새 형식을 만들어도 원본 주제는 유지한다', () => {
    const song = sketch('binary', styles[0]);
    song.parts[0].melody[0] = 78;
    const arranged = arrangeThemes(song, 'ternary', true)!;
    expect(arranged.themes).toEqual(song.themes);
    expect(arranged.parts[2].melody[0]).toBe(78);
    expect(arranged.parts[2].melody).not.toBe(song.parts[0].melody);
    expect(arrangeThemes(song, 'ternary')!.parts[2].melody[0]).not.toBe(78);
    expect(parseSong(arranged)).toEqual(arranged);
  });
  it('반주의 일부만 변경하고 수동 베이스와 나머지 파트를 유지한다', () => {
    const song = newSong(-1, 1);
    const p = song.parts[0];
    p.bassline = p.melody.map((_, i) => (i === 0 ? 38 : null));
    p.harmony.chords[0] = 'F';
    const beat = restyle(song, 'rock-driving', undefined, 'rhythm').parts[0];
    const harmony = restyle(song, 'rock-driving', 0, 'harmony').parts[0];
    expect(beat.harmony).toEqual(p.harmony);
    expect(beat.drums).not.toEqual(p.drums);
    expect(harmony.drums).toEqual(p.drums);
    expect(harmony.harmony.patterns?.[0]?.style).toEqual('rock-driving');
    for (const part of [beat, harmony]) expect(part.bassline).toEqual(p.bassline);
  });
  it('장르 반주는 선택 구간에만 적용할 수 있다', () => {
    const s = sketch('rondo', styles[0]);
    const next = restyle(s, 'bossa-sync', 2);
    expect(next.themes).toEqual(s.themes);
    expect(next.parts[0]).toEqual(s.parts[0]);
    expect(next.parts[2].melody).toEqual(s.parts[2].melody);
    expect(next.parts[2].harmony.patterns?.[0]?.style).toBe('bossa-sync');
  });
});
