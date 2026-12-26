import { expect, it } from 'vitest';
import { setHat, drumTiming, default808 } from './hiphop';
import { barGrid, defaultMeter } from './meter';
import { changeMeter, newSong, parseSong, resizePart } from './song';
import { moveBar } from './moveBar';
import { snapshotBar, restoreBar } from './barVersions';
import { repeatDrumBar } from './measure';
import { sounds } from '../audio/score';
import { renderMidi, renderMultitrackMidi } from '../audio/midi';

it('한 마디 안의 자동 베이스와 직접 입력한 808을 다음 음까지 이어 준다', () => {
  const song = newSong(-1, 2);
  const p = song.parts[0];
  p.harmony = { chords: ['C', 'F'], secondChords: ['Am', null], bass: true };
  p.bassInstrument = 'bass808';
  const bass = (i: number) => sounds(song, i).find((e) => e.channel === 2);
  expect(bass(0)).toMatchObject({ duration: 8, sub: default808 });
  expect(bass(8)).toMatchObject({ midi: 33, sub: { from: 36 } });
  expect(bass(16)?.sub?.from).toBeUndefined();
  p.bassline = Array(32).fill(null);
  p.bassline![1] = 30;
  p.bassline![12] = 37;
  expect(bass(1)?.duration).toBe(11);
  expect(bass(12)).toMatchObject({ duration: 4, sub: { from: 30 } });
  p.bassInstrument = 'fingerBass';
  expect(bass(1)?.duration).toBe(4);
  expect(bass(12)?.sub).toBeUndefined();
});

it('롤과 키트, 스윙, 808 설정이 마디 작업과 저장 및 복원 후에도 남는다', () => {
  const song = newSong(-1, 2);
  const p = song.parts[0];
  Object.assign(p, { drumKit: 'punch', swing: 70, bass808: default808, bassInstrument: 'bass808' });
  setHat(p, 18, 4);
  const measure = snapshotBar(p, 1, defaultMeter);
  const moved = moveBar(p, 1, 0);
  expect(moved.hatRolls?.[2]).toBe(4);
  expect(moved.hatRolls?.[18]).toBe(1);
  restoreBar(p, 0, { measure, meter: defaultMeter, number: 1 }, defaultMeter);
  expect(sounds(song, 2)).toHaveLength(4);
  setHat(p, 2, 2);
  repeatDrumBar(p, 0);
  expect(sounds(song, 18)).toHaveLength(2);
  expect(resizePart(p, 3, 4).hatRolls).toHaveLength(48);
  const changed = changeMeter(song, { signature: '4/4', division: 8 })!;
  expect(sounds(changed, 4)).toHaveLength(2);
  expect(parseSong(JSON.parse(JSON.stringify(changed)))).toEqual(changed);
  for (const invalid of [
    { drumKit: 'bad' },
    { swing: -1 },
    { hatRolls: [2] },
    { hatRolls: Array(32).fill(5) },
    { bass808: { ...default808, drive: 101 } },
  ]) {
    expect(() => parseSong({ ...song, parts: [{ ...p, ...invalid }] })).toThrow();
  }
});

it('스윙을 적용한 킥과 808이 동시에 시작하고 다음 음 경계를 공유한다', () => {
  const song = newSong(-1, 1);
  const p = song.parts[0];
  p.swing = 75;
  p.bassInstrument = 'bass808';
  p.drums.kick[0] = p.drums.kick[2] = true;
  p.bassline = p.drums.kick.map((on) => (on ? 33 : null));
  const first = sounds(song, 0).find((e) => e.channel === 2)!;
  const second = sounds(song, 2);
  expect(first.duration).toBe(2.5);
  expect(second.map((e) => e.offset)).toEqual([0.5, 0.5]);
  expect(second.find((e) => e.channel === 2)?.duration).toBe(13.5);
});

it('겹박자에서도 스윙이 박의 경계와 롤의 마지막 시각을 지킨다', () => {
  const grid = barGrid({ signature: '7/8 (2+2+3)', division: 8 });
  for (const [i, start] of grid.starts.entries()) {
    const end = start + grid.beats[i];
    const first = drumTiming(grid, start, 100, 4);
    expect(first.offset).toBe(0);
    const last = drumTiming(grid, end - 1, 100, 4);
    expect(last.offset + last.duration * 4).toBeCloseTo(1);
  }
});

it('두 MIDI 형식 모두 스윙한 세 타를 지정한 틱에 끊고 다시 친다', async () => {
  const song = newSong(-1, 1);
  const part = song.parts[0];
  part.swing = 75;
  setHat(part, 2, 3);
  for (const render of [renderMidi, renderMultitrackMidi]) {
    const bytes = [...new Uint8Array(await render(song).arrayBuffer())];
    const hits = bytes.flatMap((b, i) => (b === 153 && bytes[i + 1] === 42 ? [i] : []));
    expect(hits).toHaveLength(3);
    // First attack at 300 ticks, then 30 ticks per hit.
    expect(bytes.slice(hits[0] - 2, hits[0])).toEqual([130, 44]);
    for (const i of hits) expect(bytes.slice(i + 3, i + 7)).toEqual([30, 137, 42, 0]);
    for (const i of hits.slice(1)) expect(bytes[i - 1]).toBe(0);
  }
});
