import { describe, expect, it, vi } from 'vitest';
import { programs } from '../music/instruments';
import type { Voice } from '../music/orchestra';
import { changeMeter, newSong, parseSong } from '../music/song';
import { recordingRequests, renderWav } from './engine';
import { renderMidi, renderMultitrackMidi } from './midi';
import { sounds, stepSeconds } from './score';

function voice(instrument: Voice['instrument'], style: Voice['style'] = 'pad'): Voice {
  return { instrument, style, bars: [null], threshold: 50, muted: false, volume: 70 };
}

function fixture() {
  const song = newSong(-1, 1);
  const p = song.parts[0];
  p.harmony = { chords: ['C'], bass: true };
  p.melody[0] = 60;
  p.lengths[0] = 16;
  p.drums.kick[0] = true;
  p.orchestra = [
    voice('violin'),
    voice('harp', 'arp'),
    voice('fluteLive', 'octave'),
    voice('cello', 'sub'),
  ];
  return song;
}

// Read the events back from each encoded chunk, including the absolute ticks.
async function decode(blob: Blob) {
  const data = await blob.arrayBuffer();
  const view = new DataView(data);
  const bytes = new Uint8Array(data);
  const format = view.getUint16(8);
  const count = view.getUint16(10);
  expect(view.getUint16(12)).toBe(480);
  let i = 14;
  function variable() {
    let n = 0;
    do {
      n = n * 128 + (bytes[i] & 127);
    } while (bytes[i++] & 128);
    return n;
  }
  const tracks = Array.from({ length: count }, () => {
    expect(view.getUint32(i)).toBe(0x4d54726b);
    const end = i + 8 + view.getUint32(i + 4);
    i += 8;
    const events: number[][] = [];
    const meta = new Map<number, Uint8Array>();
    let tick = 0;
    while (i < end) {
      tick += variable();
      const status = bytes[i++];
      if (status === 255) {
        const type = bytes[i++];
        const size = variable();
        meta.set(type, bytes.slice(i, i + size));
        i += size;
      } else if ((status & 240) === 192) events.push([tick, status, bytes[i++]]);
      else events.push([tick, status, bytes[i++], bytes[i++]]);
    }
    expect(i).toBe(end);
    expect(meta.has(47)).toBe(true);
    return { name: new TextDecoder().decode(meta.get(3)), tick, meta, events };
  });
  expect(i).toBe(bytes.length);
  return { format, tracks };
}

describe('다중 악기 재생과 내보내기', () => {
  it('기본 파트가 쉬어도 수동으로 합류한 악기는 독립적으로 연주하고 녹음을 요청한다', () => {
    const song = fixture();
    const p = song.parts[0];
    p.texture = [{ energy: 0, layers: { melody: false } }];
    p.volumes = { melody: 0, chords: 0, bass: 0, drums: 0 };
    expect(sounds(song, 0)).toEqual([]);
    const [pad, arp, octave, sub] = p.orchestra!;
    for (const v of p.orchestra!) v.bars[0] = true;
    arp.muted = true;
    sub.volume = 0;
    const events = sounds(song, 0);
    expect(new Set(events.map((e) => e.channel))).toEqual(new Set([3, 5]));
    expect(recordingRequests(song)).toEqual(
      new Map(
        [pad, octave].map((v) => [
          v.instrument,
          new Set(events.filter((e) => e.instrument === v.instrument).map((e) => e.midi)),
        ]),
      ),
    );
    for (const solo of ['melody', 'chords', 'bass', 'kick'] as const)
      expect(recordingRequests(song, { start: 0, end: 16, solo, liveMix: true }).size).toBe(0);
    expect(sounds(song, 0, false, { melody: 1, chords: 1, bass: 1, drums: 1 })).toEqual(events);
  });

  it('재생 범위 중간에서 이어 받는 추가 성부의 녹음만 미리 준비한다', () => {
    const song = newSong(-1, 2);
    const p = song.parts[0];
    p.orchestra = [{ ...voice('custom', 'octave'), bars: [null, null] }];
    p.melody[14] = 60;
    p.lengths[14] = 6;
    const range = { start: 16, end: 32 };
    expect(recordingRequests(song, range).size).toBe(0);
    const held = sounds(song, 16, false, undefined, true).find((e) => e.channel === 3)!;
    expect(held.duration).toBe(4);
    expect(recordingRequests(song, { ...range, audition: true })).toEqual(
      new Map([['custom', new Set([held.midi])]]),
    );
  });

  it('기본 및 분리 MIDI에 같은 음을 기록하고 구간 경계에서 발음을 끝낸 뒤 음색을 바꾼다', async () => {
    const song = fixture();
    const next = structuredClone(song.parts[0]);
    next.orchestra = [voice('strings')];
    song.parts.push(next);
    const combined = await decode(renderMidi(song));
    const split = await decode(renderMultitrackMidi(song));
    expect(combined.format).toBe(0);
    expect(combined.tracks).toHaveLength(1);
    expect(split.format).toBe(1);
    expect(split.tracks.map((t) => t.name)).toEqual([
      'Conductor',
      'Melody',
      'Chords',
      'Bass',
      'Layer 1',
      'Layer 2',
      'Layer 3',
      'Layer 4',
      'Drums',
    ]);
    expect(split.tracks[0].meta.get(81)).toEqual(combined.tracks[0].meta.get(81));
    expect(split.tracks[0].meta.get(88)).toEqual(combined.tracks[0].meta.get(88));
    expect(split.tracks[0].events).toEqual([]);
    for (const track of split.tracks) expect(track.tick).toBe(3840);
    for (const [i, channel] of [0, 1, 2, 3, 4, 5, 6, 9].entries()) {
      const lane = split.tracks[i + 1].events;
      expect(lane).toEqual(combined.tracks[0].events.filter((e) => (e[1] & 15) === channel));
      const attacks = Array.from({ length: 32 }, (_, step) =>
        sounds(song, step)
          .filter((e) => e.channel === channel)
          .map((e) => [
            step * 120,
            144 + channel,
            e.midi,
            Math.max(1, Math.min(127, Math.round(e.volume * 127))),
          ]),
      ).flat();
      expect(attacks.length).toBeGreaterThan(0);
      expect(lane.filter((e) => e[1] === 144 + channel)).toEqual(attacks);
    }
    const first = split.tracks[4].events;
    expect(first[0]).toEqual([0, 195, programs.violin]);
    const boundary = first.filter((e) => e[0] === 1920);
    expect(boundary[0][1]).toBe(131);
    expect(boundary).toContainEqual([1920, 195, programs.strings]);
    expect(boundary.at(-1)![1]).toBe(147);
  });

  it('추가 악기가 없는 변박 곡도 빈 트랙의 끝까지 동일한 길이를 유지한다', async () => {
    const song = changeMeter(newSong(-1, 2), { signature: '7/8 (2+3+2)', division: 3 })!;
    const { tracks } = await decode(renderMultitrackMidi(song));
    expect(tracks).toHaveLength(5);
    expect(tracks.every((t) => t.tick === 3360)).toBe(true);
    expect(Array.from(tracks[0].meta.get(88)!)).toEqual([7, 3, 12, 8]);
    expect(tracks.slice(1).every((t) => !t.meta.has(81) && !t.meta.has(88))).toBe(true);
  });

  it('고정 응답의 시작·길이·음높이가 변박 곡의 분리 MIDI에 기록된다', async () => {
    const song = changeMeter(newSong(-1, 1), { signature: '7/8 (2+3+2)', division: 3 })!;
    song.parts[0].orchestra = [
      {
        ...voice('soft', 'answer'),
        answers: [[{ at: 5, midi: 73, length: 4, strength: 59 }]],
      },
    ];
    const { tracks } = await decode(renderMultitrackMidi(parseSong(song)));
    expect(tracks[4].events).toEqual([
      [0, 195, programs.soft],
      [400, 147, 73, 52],
      [720, 131, 73, 0],
    ]);
  });

  it.each(['octave', 'answer'] as const)(
    'WAV 렌더링에서 기본 파트가 쉬어도 %s 성부를 재생한다',
    async (style) => {
      const song = newSong(-1, 1);
      const p = song.parts[0];
      p.volumes = { melody: 0, chords: 0, bass: 0, drums: 0 };
      p.melody[0] = 60;
      p.orchestra = [voice('soft', style)];
      if (style === 'answer')
        p.orchestra[0].answers = [[{ at: 5, midi: 73, length: 4, strength: 59 }]];
      const starts = vi.fn();
      const param = () => ({
        setValueAtTime: vi.fn(),
        linearRampToValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
      });
      class Context {
        createGain = () => ({ gain: param(), connect: vi.fn() });
        createWaveShaper = () => ({ connect: vi.fn() });
        createDynamicsCompressor = () => ({
          threshold: {},
          knee: {},
          ratio: {},
          attack: {},
          release: {},
          connect: vi.fn(),
        });
        createBiquadFilter = () => ({ frequency: {}, gain: {}, connect: vi.fn() });
        createOscillator = () => ({
          connect: vi.fn(),
          frequency: {},
          start: starts,
          stop: vi.fn(),
        });
        startRendering = async () => ({
          sampleRate: 44100,
          numberOfChannels: 1,
          length: 1,
          getChannelData: () => new Float32Array(1),
        });
      }
      vi.stubGlobal('OfflineAudioContext', Context);
      try {
        expect((await renderWav(song)).type).toBe('audio/wav');
        expect(starts).toHaveBeenCalledWith(style === 'answer' ? stepSeconds(song) * 5 : 0);
        starts.mockClear();
        p.orchestra[0].muted = true;
        await renderWav(song);
        expect(starts).not.toHaveBeenCalled();
      } finally {
        vi.unstubAllGlobals();
      }
    },
  );
});
