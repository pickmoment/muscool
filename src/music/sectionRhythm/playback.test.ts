import { expect, it } from 'vitest';
import { sounds } from '../../audio/score';
import { renderMidi } from '../../audio/midi';
import { newSong, parseSong } from '../song';
import { chordModes, type ChordMode } from '../backing';
import { design, defaultSettings } from './design';
import { patterns } from './patterns';

it('멜로디 하나만 있는 원본 마디에서도 킥, 화음, 베이스의 리듬을 얻는다', () => {
  const song = newSong(-1, 2);
  const p = song.parts[0];
  p.melody[3] = 65;
  p.melody[8] = 72;
  p.harmony.chords[1] = 'G';
  const result = design(
    song,
    0,
    { ...defaultSettings(p), development: 'steady', layers: ['drums', 'bass', 'chords'] },
    patterns[0],
    0,
  );
  expect(result.rows[1]).toMatchObject({ kick: [3, 8], chords: [3, 8], bass: [3, 8] });
  expect(result.draft.parts[0].melody).toEqual(p.melody);
});

it('화음 연주법에 따라 다른 음표를 생성하고 재생 및 저장에 반영한다', () => {
  const song = newSong(-1, 1);
  const p = song.parts[0];
  p.harmony.chords[0] = 'C';
  const heard = new Set<string>();
  for (const mode of Object.keys(chordModes) as ChordMode[]) {
    const result = design(
      song,
      0,
      { ...defaultSettings(p), layers: ['chords'], chordMode: mode },
      patterns[0],
    );
    const saved = parseSong(JSON.parse(JSON.stringify(result.draft)));
    expect(saved).toEqual(result.draft);
    const events = Array.from({ length: 16 }, (_, step) => sounds(saved, step));
    heard.add(JSON.stringify(events));
    if (mode === 'alberti')
      expect(events.flat().map((e) => e.midi)).toEqual([48, 55, 52, 55, 48, 55, 52, 55]);
    for (const [step, row] of events.entries())
      for (const e of row) expect(step + e.duration).toBeLessThanOrEqual(16);
    expect(renderMidi(saved).size).toBeGreaterThan(40);
  }
  expect(heard.size).toBe(5);
});

it('잘못된 연주법은 불러오지 않는다', () => {
  const song = newSong(-1, 1);
  for (const extra of [{ chordMode: 'invalid' }, { bassStyle: 'unknown' }]) {
    const bad = {
      ...song,
      parts: [
        {
          ...song.parts[0],
          harmony: {
            chords: ['F'],
            bass: false,
            patterns: [{ style: 'rock-driving', chords: [0], bass: [], ...extra }],
          },
        },
      ],
    };
    expect(() => parseSong(bad)).toThrow(/연주법/);
  }
});
