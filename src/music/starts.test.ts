import { describe, expect, it } from 'vitest';
import { sounds, stepSeconds } from '../audio/score';
import { forms, restyle, type FormId } from './forms';
import { changeMeter, parseSong, partBars, songBars, songLength, type Song } from './song';
import {
  bassStart,
  emptyStart,
  energyStart,
  ensembles,
  formStart,
  harmonyStart,
  melodyStart,
  rhythmStart,
} from './starts';

function roundTrip(song: Song) {
  const restored = parseSong(JSON.parse(JSON.stringify(song)));
  expect(restored).toEqual(song);
  return restored;
}

function channels(song: Song, from = 0, to = songLength(song)) {
  const ids = new Set<number>();
  for (let tick = from; tick < to; tick++) {
    for (const e of sounds(song, tick)) ids.add(e.channel);
  }
  return [...ids].sort();
}

function expectBlank(song: Song) {
  expect(channels(song)).toEqual([]);
  for (const p of [...song.parts, ...(song.themes ?? [])]) {
    expect(p.melody.every((n) => n === null)).toBe(true);
    expect(p.harmony.chords.every((c) => c === null)).toBe(true);
    expect(p.bassline?.some(Boolean)).toBeFalsy();
    expect(Object.values(p.drums).flat().some(Boolean)).toBe(false);
  }
}

describe('곡의 출발점', () => {
  it('자유 작곡은 음표를 채우지 않고 선택한 박자, 마디 수와 빠르기를 유지한다', () => {
    const source = emptyStart(16, '빈 악보', 115);
    const song = roundTrip(changeMeter(source, { signature: '7/8 (2+2+3)', division: 2 })!);
    expect(song.name).toBe('빈 악보');
    expect(songLength(song)).toBe(16 * 14);
    expect(stepSeconds(song)).toBeCloseTo(60 / 115 / 4);
    expectBlank(song);
    expect(source.meter).toBeUndefined();
    expect(songLength(source)).toBe(16 * 16);
  });

  it.each(ensembles)(
    '$name 편성은 음색만 가져오고 시연 가락은 남기지 않는다',
    ({ instruments }) => {
      const settings = { ...instruments };
      const song = emptyStart(8, '내 편성', 96, settings);
      settings.instrument = 'bell';
      expect(roundTrip(song).parts[0]).toMatchObject(instruments);
      expect(songBars(song)).toBe(8);
      expectBlank(song);
    },
  );

  it.each([2, 4] as const)(
    '입력 순서와 쉼을 %i칸 간격으로 보존하고 마지막 마디를 채운다',
    (steps) => {
      const notes = [36, null, 63, 63, 92, 76, 67, 72, 96];
      const song = melodyStart(notes, steps, 120, 'feltPiano');
      const original = [...notes];
      notes.fill(null);
      expect(songBars(song)).toBe(steps === 2 ? 2 : 3);
      expect(stepSeconds(song) * steps).toBe(steps === 2 ? 0.25 : 0.5);
      expect(channels(song)).toEqual([0]);
      const restored = roundTrip(song);
      const events = Array.from({ length: songLength(restored) }, (_, i) => sounds(restored, i));
      expect(events.flat()).toHaveLength(8);
      original.forEach((midi, i) => {
        const tick = events[i * steps];
        if (midi === null) expect(tick).toEqual([]);
        else expect(tick).toMatchObject([{ midi, duration: steps, instrument: 'feltPiano' }]);
      });
    },
  );

  it('입력 전에도 최소 한 마디를 만들며 모두 비운 패턴은 조용하다', () => {
    for (const song of [
      melodyStart([], 4, 50, 'soft'),
      bassStart([], 1, 96),
      harmonyStart([null], 220, 0, false),
    ]) {
      expect(songBars(song)).toBe(1);
      expectBlank(roundTrip(song));
    }
  });

  it('코드를 마디 단위로 분리해 저장하고 다른 파트 없이 연주한다', () => {
    const chords = ['Am7', 'Dm7', null, 'E7'] as const;
    const song = harmonyStart(chords, 87, 9, true);
    expect(song).toMatchObject({ bpm: 87, tonic: 9, minor: true });
    expect(songBars(song)).toBe(4);
    expect(channels(song)).toEqual([1]);
    expect(channels(song, 32, 48)).toEqual([]);
    expect(roundTrip(song).parts[0].harmony.chords).toEqual(chords);
    song.parts[0].harmony.chords[0] = 'F';
    expect(chords[0]).toBe('Am7');
  });

  it('킥, 스네어와 하이햇 16칸을 마디마다 독립적으로 반복한다', () => {
    const row = (...hits: number[]) => Array.from({ length: 16 }, (_, i) => hits.includes(i));
    const drums = { kick: row(0, 8), snare: row(4, 12), hat: row(3, 7, 11, 15) };
    const song = rhythmStart(drums, 8, 110);
    roundTrip(song);
    expect(songBars(song)).toBe(8);
    expect(channels(song)).toEqual([9]);
    const { kick, snare, hat } = song.parts[0].drums;
    for (let step = 0; step < 128; step++) {
      const slot = step % 16;
      expect([kick[step], snare[step], hat[step]]).toEqual([
        drums.kick[slot],
        drums.snare[slot],
        drums.hat[slot],
      ]);
    }
    kick[0] = false;
    expect(kick[16]).toBe(true);
    expect(drums.kick[0]).toBe(true);
  });

  it('베이스의 8분음표와 쉼을 두 칸 간격으로 반복하고 입력을 복사한다', () => {
    const notes = [24, null, 36, null, 43, 43, null, 60];
    const song = bassStart(notes, 4, 118);
    const expected = notes.flatMap((n) => [n, null]);
    notes.fill(null);
    const bass = roundTrip(song).parts[0].bassline;
    expect(bass).toEqual([...expected, ...expected, ...expected, ...expected]);
    expect(channels(song)).toEqual([2]);
    expect(sounds(song, 62)[0].midi).toBe(60);
    expect(sounds(song, 63)).toEqual([]);
    expect(restyle(song, 'pop-lively').parts[0].bassline).toEqual(bass);
  });

  it.each(Object.keys(forms) as FormId[])('%s 형식에 빈 구간과 원본을 분리해 배치한다', (id) => {
    const slots = forms[id].slots;
    const song = formStart(id, 8, 105);
    roundTrip(song);
    expectBlank(song);
    expect(song.parts).toHaveLength(slots.length);
    expect(songBars(song)).toBe(8 * slots.length);
    expect(song.themes).toHaveLength(new Set(slots.map(([i]) => i)).size);
    slots.forEach(([theme, label, energy], i) => {
      const p = song.parts[i];
      expect(p).toMatchObject({ theme: theme + 1, label, energy });
      expect(partBars(p)).toBe(8);
      expect(p.variations).toBeUndefined();
    });
    song.parts[0].melody[0] = 72;
    expect(song.themes![0].melody[0]).toBeNull();
    expect(song.parts.slice(1).every((p) => p.melody[0] === null)).toBe(true);
  });

  it('에너지 설계는 구간 수와 길이를 보존하고 반주를 선택한 경우에만 밀도별로 악기를 더한다', () => {
    const levels = [0, 25, 45, 60, 80, 100];
    const plan = energyStart(levels, 2, 90);
    const song = roundTrip(plan);
    expectBlank(song);
    expect(song.parts).toHaveLength(6);
    expect(song.themes).toHaveLength(6);
    expect(songBars(song)).toBe(12);
    expect(song.parts.map((p) => p.energy)).toEqual(levels);
    levels[0] = 42;
    expect(plan.parts[0].energy).toBe(0);
    const arranged = roundTrip(restyle(song, 'pop-steady'));
    expect(arranged.themes).toEqual(song.themes);
    expect(arranged.parts.every((p) => p.melody.every((n) => n === null))).toBe(true);
    expect(arranged.parts.map((_, i) => channels(arranged, i * 32, (i + 1) * 32))).toEqual([
      [],
      [1],
      [1, 2],
      [1, 2, 9],
      [1, 2, 9],
      [1, 2, 9],
    ]);
    expectBlank(song);
  });
});
