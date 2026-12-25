import { describe, expect, it } from 'vitest';
import { newSong, parseSong, withThemeLibrary } from '../music/song';
import { sounds } from './score';
import { renderMidi } from './midi';
import { applyGenre } from '../music/genre';
import { barGrid } from '../music/meter';

function sampleSong() {
  const song = newSong(-1, 1);
  const part = song.parts[0];
  part.instrument = 'flute';
  part.chordInstrument = 'harp';
  part.bassInstrument = 'cello';
  part.harmony = { chords: ['C'], bass: true };
  part.melody[0] = 72;
  return song;
}
describe('구간별 악기 편성', () => {
  it('음색 설정을 원본 주제와 편집한 구간에 개별 저장한다', () => {
    const song = withThemeLibrary(sampleSong());
    song.parts[0].chordInstrument = 'violin';
    song.parts[0].bassInstrument = 'fingerBass';
    const restored = parseSong(JSON.parse(JSON.stringify(song)));
    expect(restored).toEqual(song);
    expect(restored.themes![0].chordInstrument).toBe('harp');
    expect(restored.themes![0].bassInstrument).toBe('cello');
    expect(() =>
      parseSong({ ...song, parts: [{ ...song.parts[0], bassInstrument: 'bad' }] }),
    ).toThrow();
    expect(() =>
      parseSong({ ...song, parts: [{ ...song.parts[0], chordInstrument: '__proto__' }] }),
    ).toThrow();
  });
  it('구간별 악기와 에너지에 맞춰 실제로 들리는 음만 연주한다', () => {
    const song = sampleSong();
    song.parts.push({ ...song.parts[0], bassInstrument: 'trumpet' });
    expect(sounds(song, 0).find((e) => e.channel === 2)?.instrument).toBe('cello');
    expect(sounds(song, 16).find((e) => e.channel === 2)?.instrument).toBe('trumpet');
    song.parts[0].energy = 10;
    expect(sounds(song, 0).map((e) => e.instrument)).toEqual(['flute']);
  });
  it('장르별 화음과 직접 입력한 베이스에도 지정한 음색을 쓴다', () => {
    const song = sampleSong();
    const part = song.parts[0];
    applyGenre(part, 0, barGrid(), 'rock-driving', 'all');
    part.bassline = Array(16).fill(null);
    part.bassline[1] = 38;
    expect(
      sounds(song, 0)
        .filter((e) => e.channel === 1)
        .map((e) => e.instrument),
    ).toEqual(['harp', 'harp', 'harp']);
    expect(sounds(song, 1)).toContainEqual(
      expect.objectContaining({ channel: 2, midi: 38, instrument: 'cello' }),
    );
  });
  it('기본 악기로 돌아가는 구간에도 MIDI 프로그램을 기록한다', async () => {
    const song = sampleSong();
    song.parts.push(newSong(-1, 1).parts[0]);
    const bytes = new Uint8Array(await renderMidi(song).arrayBuffer());
    expect(Array.from(bytes.slice(37, 46))).toEqual([0, 193, 46, 0, 194, 42, 0, 192, 73]);
    const changes = Array.from(bytes.slice(46)).join(',');
    expect(changes).toContain('193,4,0,194,33,0,192,4');
  });
});
