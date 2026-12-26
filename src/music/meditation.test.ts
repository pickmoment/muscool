import { expect, it } from 'vitest';
import { sounds } from '../audio/score';
import { meditationSong, scenes } from './meditation';
import { parseSong, songBars } from './song';
import { CHORDS } from './chords';
import { natureNames, parseMeditationMix } from './nature';

it.each(scenes)(
  '$name 명상 음악은 드럼 없이 코드에 맞춰 연주하고 작업 파일에 보관된다',
  (scene) => {
    const options = { ...scene, scene, bars: 64, variation: 0 };
    const song = meditationSong(options);
    expect(parseSong(JSON.parse(JSON.stringify(song)))).toEqual(song);
    expect(songBars(song)).toBe(64);
    const part = song.parts[0];
    expect(part.melody).not.toEqual(meditationSong({ ...options, variation: 1 }).parts[0].melody);
    expect(part.melody).toEqual(meditationSong({ ...options, bpm: 68 }).parts[0].melody);
    expect(Object.values(part.drums).flat().some(Boolean)).toBe(false);
    for (let bar = 0; bar < 64; bar++) {
      const events = sounds(song, bar * 16);
      expect(events.some((e) => e.channel === 1 && e.duration >= 14)).toBe(true);
      expect(events.some((e) => e.channel === 2)).toBe(true);
      const tones = CHORDS[scene.chords[Math.floor(bar / 2) % 4]].notes.map((n) => n % 12);
      for (const midi of part.melody.slice(bar * 16, bar * 16 + 16)) {
        if (midi !== null) expect(tones).toContain(midi % 12);
      }
    }
  },
);

it('작업 파일에서 잘못된 배경음과 음량을 거부한다', () => {
  const scene = scenes[0];
  const song = meditationSong({ ...scene, scene, bars: 8, variation: 0 });
  for (const invalid of [{ nature: 'storm' }, { level: 101 }, { reverb: -1 }, { level: null }]) {
    expect(() => parseSong({ ...song, meditation: { ...scene.mix, ...invalid } })).toThrow(/명상/);
  }
});

it('기존 명상 음악의 설정을 유지하고 새 음색과 두 번째 자연음을 복원한다', () => {
  const legacy = { nature: 'rain' as const, level: 35, reverb: 48 };
  expect(parseMeditationMix(legacy)).toEqual(legacy);
  const scene = scenes[0];
  const song = meditationSong({ ...scene, scene, bars: 8, variation: 0 });
  for (const nature of Object.keys(natureNames)) {
    const meditation = {
      ...legacy,
      nature,
      layer: { nature: nature === 'fire' ? 'night' : 'fire', level: 20 },
      tone: { bass: -12, treble: 9, speed: 65 },
    };
    expect(parseSong({ ...song, meditation }).meditation).toEqual(meditation);
  }
  for (const patch of [
    { layer: { nature: 'rain', level: 50 } },
    { layer: { nature: 'invalid', level: 1 } },
    { layer: { nature: 'waves', level: -1 } },
    { tone: { bass: 0, treble: 0, speed: 0 } },
    { tone: { bass: 10, treble: 0, speed: 90 } },
    { tone: { bass: 0, treble: null, speed: 100 } },
  ])
    expect(() => parseSong({ ...song, meditation: { ...legacy, ...patch } })).toThrow(/명상/);
});
