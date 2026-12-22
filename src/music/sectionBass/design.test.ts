import { describe, it, expect } from 'vitest';
import { sounds } from '../../audio/score';
import { renderMidi } from '../../audio/midi';
import { autoBassline, isBassPitch } from '../bassline';
import { barGrid } from '../meter';
import { preview } from '../sectionPreview';
import { changeMeter, newSong, parseSong, withThemeLibrary } from '../song';
import { defaults, design } from './design';
import { styles, rhythms } from './types';

function fixture() {
  const s = newSong(0);
  s.parts.unshift(newSong(-1, 1).parts[0]);
  s.parts.push(newSong(-1, 2).parts[0]);
  const p = s.parts[1];
  p.harmony.chords = ['C', 'G7', null, 'Am'];
  p.harmony.patterns = [
    { style: 'pop-steady', chords: [0, 6], bass: [0, 6, 10] },
    null,
    null,
    null,
  ];
  s.parts[2].bassline = Array(32).fill(null);
  s.parts[2].bassline[3] = 42;
  return withThemeLibrary(s);
}

describe('구간 베이스 설계와 재생', () => {
  it('모든 유형과 리듬에서 잠금, 코드와 다른 파트, 원본 주제를 유지하고 중복 후보를 합친다', () => {
    const song = fixture();
    const before = structuredClone(song);
    const original = autoBassline(song.parts[1]);
    for (const style of styles)
      for (const rhythm of rhythms) {
        const options = { ...defaults(song, 1, true), style, rhythm, locked: [0, 2] };
        const { choices } = design(song, 1, options);
        expect(choices.length).toBeGreaterThan(0);
        expect(choices.length).toBeLessThanOrEqual(3);
        expect(new Set(choices.map((c) => c.row.join(','))).size).toBe(choices.length);
        for (const { row, draft, changed, count } of choices) {
          expect(row.every((n) => n === null || isBassPitch(n))).toBe(true);
          for (const bar of [0, 2]) {
            expect(changed[bar]).toBe(false);
            expect(row.slice(16 * bar, 16 * (bar + 1))).toEqual(
              original.slice(16 * bar, 16 * (bar + 1)),
            );
          }
          const expected = structuredClone(before);
          if (count) expected.parts[1].bassline = row;
          expect(draft).toEqual(expected);
          expect(parseSong(draft)).toEqual(draft);
        }
      }
    expect(song).toEqual(before);
  });

  it('자동 베이스를 잠그면 반주 길이까지 유지하고 모든 마디가 보호되면 자동 상태를 보존한다', () => {
    const song = fixture();
    const opts = defaults(song, 1, true);
    const { draft } = design(song, 1, { ...opts, style: '워킹', locked: [0] }).choices[0];
    for (let t = 16; t < 32; t++) expect(sounds(draft, t)).toEqual(sounds(song, t));
    const same = design(song, 1, { ...opts, protect: true, locked: [2] }, 2);
    expect(same.locked).toEqual([0, 1, 2, 3]);
    expect(same.choices).toHaveLength(1);
    expect(same.choices[0]).toMatchObject({ variant: 2, count: 0, draft: song });
    expect(same.choices[0].draft.parts[1].bassline).toBeUndefined();
  });

  it('일부 마디에 직접 쓴 음이 있으면 기본으로 보호하고 내 마디의 타이밍을 빈 곳에 반복한다', () => {
    const song = fixture();
    const part = song.parts[1];
    part.bassline = Array(64).fill(null);
    part.bassline[19] = 37;
    part.bassline[29] = 49;
    part.bassline[58] = 28;
    const opts = defaults(song, 1, false, 1);
    expect(opts).toMatchObject({ source: 1, protect: true, connect: false });
    const result = design(song, 1, { ...opts, rhythm: '내 마디', locked: [2] });
    expect(result.protectedBars).toEqual([1, 3]);
    for (const { row, changed } of result.choices) {
      expect(changed).toEqual([true, false, false, false]);
      expect(row.slice(16)).toEqual(part.bassline.slice(16));
      expect(row.slice(0, 16).map(Boolean)).toEqual(part.bassline.slice(16, 32).map(Boolean));
    }
  });

  it('앞뒤 연결에서 다음 구간의 직접 쓴 도착음을 예상하며 작업 파일과 MIDI에도 기록한다', async () => {
    const song = fixture();
    const opts = defaults(song, 1, true);
    const choice = design(song, 1, {
      ...opts,
      style: '워킹',
      approach: '도착음 미리 짚기',
      development: '반복',
    }).choices[0];
    expect(choice.row.filter(isBassPitch).at(-1)).toBe(42);
    const saved = parseSong(JSON.parse(JSON.stringify(choice.draft)));
    expect(saved.parts[1].bassline).toEqual(choice.row);
    expect(preview(saved, 1, '앞뒤 한 마디 포함').range).toMatchObject({ start: 0, end: 96 });
    const midi = new Uint8Array(await renderMidi(saved).arrayBuffer());
    const onsets = Array.from(midi).flatMap((byte, i) =>
      byte === 0x92 && midi[i + 2] > 0 ? [midi[i + 1]] : [],
    );
    expect(onsets).toEqual([...choice.row.filter(isBassPitch), 42]);
    const recorded = choice.row.map(
      (_, i) => sounds(saved, 16 + i).find((e) => e.channel === 2)?.midi ?? null,
    );
    expect(recorded).toEqual(choice.row);
  });

  it('베이스 단독과 킥 합주는 기존 자동 반주의 타이밍을 유지하고 음소거와 에너지 제한을 사본에서만 푼다', () => {
    const song = fixture();
    const p = song.parts[1];
    p.volumes.bass = 0;
    p.volumes.drums = 0;
    p.energy = 12;
    p.dropout = true;
    p.drums.hat[0] = p.drums.snare[0] = p.drums.kick[0] = true;
    const before = structuredClone(song);
    const solo = preview(song, 1, '베이스만');
    expect(solo.audible).toBe(true);
    expect(solo.range).toMatchObject({ start: 16, end: 80, solo: 'bass' });
    expect(sounds(solo.score, 22).map((h) => h.channel)).toEqual([2]);
    const pair = preview(song, 1, '킥과 베이스');
    expect(sounds(pair.score, 16).map((h) => h.drum ?? h.channel)).toEqual(['kick', 2]);
    expect(sounds(song, 16).every((h) => h.channel === 0)).toBe(true);
    expect(song).toEqual(before);
    p.bassline = Array(64).fill(null);
    expect(preview(song, 1, '베이스만').audible).toBe(false);
    expect(preview(song, 1, '킥과 베이스').audible).toBe(true);
  });

  it('변박 128마디에서 킥을 따르고 브레이크에 가려진 음을 남긴다', () => {
    const song = changeMeter(newSong(-1, 128), { signature: '7/8 (2+3+2)', division: 6 })!;
    const part = song.parts[0],
      grid = barGrid(song.meter);
    part.dropout = true;
    part.bassline = Array(part.melody.length).fill(null);
    part.bassline[part.melody.length - 1] = 31;
    for (let i = 0; i < 128; i++)
      for (const beat of grid.starts) part.drums.kick[i * grid.steps + beat] = true;
    const opts = defaults(song, 0, false);
    const { choices } = design(song, 0, { ...opts, protect: false, rhythm: '킥과 함께' });
    for (const { row, draft, aligned } of choices) {
      expect(row.at(-1)).toBe(31);
      expect(row.slice(0, -12).map(Boolean)).toEqual(part.drums.kick.slice(0, -12));
      expect(aligned).toBe(3 * 128 - 1);
      expect(parseSong(draft)).toEqual(draft);
    }
  });
});
