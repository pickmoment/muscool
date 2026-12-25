import { describe, expect, it } from 'vitest';
import { sounds } from '../audio/score';
import { CHORDS, type ChordId } from './chords';
import { newSong } from './song';
import { connectedVoicing } from './voiceLeading';

function progression(...chords: (ChordId | null)[]) {
  const part = newSong(-1, chords.length).parts[0];
  part.harmony = { chords, connected: true, bass: true };
  return part;
}

const tones = (notes: readonly number[]) => notes.map((n) => n % 12).sort((a, b) => a - b);
const motion = (before: readonly number[], after: readonly number[]) =>
  before.reduce((total, n, i) => total + Math.abs(n - after[i]), 0);

describe('구간의 화음 연결', () => {
  it('후반 화음의 연결을 적용해도 연주하는 멜로디와 수동 베이스는 그대로 둔다', () => {
    const song = newSong(-1, 1);
    const part = song.parts[0];
    part.harmony = { chords: ['C'], secondChords: ['E'], bass: true };
    part.melody[8] = 72;
    part.bassline = Array(16).fill(null);
    part.bassline![8] = 35;
    const before = sounds(song, 8);
    part.harmony.connected = true;
    const after = sounds(song, 8);
    expect(after.filter((sound) => sound.channel === 1).map((sound) => sound.midi)).toEqual([
      47, 52, 56,
    ]);
    expect(before.filter((sound) => sound.channel !== 1)).toEqual(
      after.filter((sound) => sound.channel !== 1),
    );
    expect(after.filter((sound) => sound.channel !== 1).map((sound) => sound.midi)).toEqual([
      35, 72,
    ]);
  });
  it('첫 화음은 유지하고 C에서 E로 갈 때 미를 고정하고 나머지 두 음을 반음씩 옮긴다', () => {
    const part = progression('C', 'E');
    const original = structuredClone(part);
    const before = connectedVoicing(part, 0, false);
    const after = connectedVoicing(part, 1, false);
    expect(before).toEqual(CHORDS.C.notes);
    expect(after).toEqual([47, 52, 56]);
    expect(motion(before, after)).toBe(2);
    expect(motion(before, after)).toBeLessThan(motion(before, CHORDS.E.notes));
    expect(part).toEqual(original);
    delete part.harmony.connected;
    expect(connectedVoicing(part, 1, false)).toEqual(CHORDS.E.notes);
  });

  it('두 번째 화음은 같은 마디 앞 화음에서 이어지며 다음 마디의 기준이 된다', () => {
    const part = progression('C', 'D');
    part.harmony.secondChords = ['E', null];
    expect(connectedVoicing(part, 0, true)).toEqual([47, 52, 56]);
    // E to D has a tie, so the catalogue voicing wins. G resolves the tie.
    expect(connectedVoicing(part, 1, false)).toEqual(CHORDS.D.notes);
    part.harmony.secondChords[0] = 'G';
    const following = connectedVoicing(part, 1, false);
    expect(following).toEqual([45, 50, 54]);
    expect(connectedVoicing(part, 1, true)).toEqual(following);
    part.harmony.secondChords[0] = null;
    expect(connectedVoicing(part, 0, true)).toEqual(CHORDS.C.notes);
    expect(connectedVoicing(part, 1, false)).toEqual(CHORDS.D.notes);
  });

  it('무음 뒤에는 기준을 초기화하고 후반만 있는 마디도 처리한다', () => {
    const part = progression('C', null, 'E', null);
    part.harmony.secondChords = [null, null, null, 'G'];
    expect(connectedVoicing(part, 1, false)).toEqual([]);
    expect(connectedVoicing(part, 1, true)).toEqual([]);
    expect(connectedVoicing(part, 2, false)).toEqual(CHORDS.E.notes);
    expect(connectedVoicing(part, 3, false)).toEqual([]);
    expect(connectedVoicing(part, 3, true)).toEqual(CHORDS.G.notes);
    expect(connectedVoicing(part, 4, true)).toEqual([]);
  });

  it('화음 구성음의 수가 바뀌어도 음역과 낮은 성부부터의 순서를 지키고 모든 구성음을 유지한다', () => {
    const ids = Object.keys(CHORDS) as ChordId[];
    const part = progression('G13', 'C');
    for (const id of ids) {
      part.harmony.chords[1] = id;
      const notes = connectedVoicing(part, 1, false);
      expect(tones(notes)).toEqual(tones(CHORDS[id].notes));
      expect(notes.every((n, i) => n >= 44 && n <= 76 && (!i || notes[i - 1] < n))).toBe(true);
    }
  });
});
