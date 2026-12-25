import { describe, expect, it, vi } from 'vitest';
import { changeMeter, newSong } from '../../music/song';
import { recordingRequests } from '../../audio/engine';
import { sounds } from '../../audio/score';
import type { Transport } from '../../audio/useTransport';
import { instrumentPreview, previewSession, type Audition } from './instrumentPreview';

const piano: Audition = { layer: 'melody', voice: 'studioPiano', bars: 1, solo: true };

describe('작곡 중 악기 비교', () => {
  it('다른 박자의 구간에서도 앞 마디에서 이어지는 음을 원래 강세로 듣는다', () => {
    const song = changeMeter(newSong(-1, 4), { signature: '3/4', division: 2 })!;
    const part = song.parts[0];
    part.melody[5] = 72;
    part.lengths[5] = 4;
    part.strengths[5] = 54;
    const original = structuredClone(song);
    const { score, range, example } = instrumentPreview(song, part, 1, piano);
    expect(example).toBe(false);
    expect(range).toMatchObject({
      start: 6,
      end: 12,
      loop: true,
      solo: 'melody',
      requireSamples: true,
    });
    expect(sounds(score, 6, false, undefined, true)[0]).toMatchObject({
      instrument: 'studioPiano',
      midi: 72,
      duration: 3,
      velocity: 54,
    });
    expect(song).toEqual(original);
  });
  it('구간 경계를 넘지 않고 합주 중에는 선택한 파트의 악기만 바꾼다', () => {
    const song = newSong(0);
    const part = song.parts[0];
    part.instrument = 'studioStrings';
    part.bassInstrument = 'cello';
    song.parts.push(newSong(1).parts[0]);
    const { score, range, startBar, endBar } = instrumentPreview(song, part, 3, {
      layer: 'chords',
      voice: 'studioGuitar',
      solo: false,
      bars: 2,
    });
    expect([startBar, endBar]).toEqual([3, 4]);
    expect(range).toMatchObject({ start: 32, end: 64, solo: undefined });
    expect(new Set(recordingRequests(score, range).keys())).toEqual(
      new Set(['studioStrings', 'studioGuitar', 'cello']),
    );
    expect(part.chordInstrument).toBeUndefined();
  });
  it('다른 파트만 들리는 경우 예시 한 마디를 사용하며 직접 쓴 베이스는 그대로 듣는다', () => {
    const song = newSong(-1, 2);
    const part = song.parts[0];
    part.melody[0] = 60;
    part.bassline = Array(32).fill(null);
    part.bassline![20] = 41;
    const bass = { ...piano, layer: 'bass' } as const;
    const empty = instrumentPreview(song, part, 0, bass);
    expect(empty.example).toBe(true);
    expect(empty.range).toMatchObject({ start: 0, end: 16, solo: 'bass' });
    expect(recordingRequests(empty.score, empty.range).get('studioPiano')).toEqual(new Set([36]));
    const all = instrumentPreview(song, part, 0, { ...bass, bars: 'all' });
    expect(all.example).toBe(false);
    expect(recordingRequests(all.score, all.range).get('studioPiano')).toEqual(new Set([41]));
    expect(part.harmony.chords).toEqual([null, null]);
  });
  it('느리게 끝난 이전 요청은 무시하고 현재 구간을 끊지 않고 음색과 솔로를 함께 바꾼다', async () => {
    const song = newSong(0);
    const first = instrumentPreview(song, song.parts[0], 0, piano);
    const second = instrumentPreview(song, song.parts[0], 0, { ...piano, voice: 'studioGuitar' });
    const third = instrumentPreview(song, song.parts[0], 0, {
      ...piano,
      voice: 'studioStrings',
      solo: false,
    });
    const start = vi.fn<Transport['start']>().mockResolvedValue(true);
    const stop = vi.fn();
    let resolve!: (value: boolean) => void;
    const slow = new Promise<boolean>((done) => {
      resolve = done;
    });
    const prepareAudition = vi
      .fn<Transport['prepareAudition']>()
      .mockReturnValueOnce(slow)
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(false);
    const session = previewSession({ start, stop, prepareAudition });
    await session.play(first);
    const [current, range] = start.mock.calls[0];
    if (typeof current !== 'function') throw Error('실시간 악보가 필요합니다.');
    const earlier = session.play(second);
    expect(current()).toBe(first.score);
    expect(range?.liveRange?.().solo).toBe('melody');
    await session.play(third);
    resolve(true);
    expect(await earlier).toBeUndefined();
    expect(start).toHaveBeenCalledTimes(1);
    expect(current()).toBe(third.score);
    expect(range?.liveRange?.().solo).toBeUndefined();
    expect(await session.play(second)).toBe(false);
    expect(stop).toHaveBeenCalledTimes(1);
  });
});
