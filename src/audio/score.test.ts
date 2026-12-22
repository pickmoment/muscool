import { describe, it, expect } from 'vitest';
import { newSong, arrange, changeMeter, parseSong, resizePart, songDuration } from '../music/song';
import { barGrid } from '../music/meter';
import { renderMidi } from './midi';
import { pitch, quantize } from './pitch';
import { scoreLength, sounds, stepSeconds } from './score';

describe('허밍과 재생', () => {
  it('6/8의 큰 두 박에서 반주하고 실제 마디 길이와 MIDI 박자가 일치한다', async () => {
    const song = changeMeter(newSong(-1), { signature: '6/8', division: 1 })!;
    song.bpm = 120;
    song.parts[0].harmony = { chords: ['C', 'Am', null, null], bass: true };
    expect(scoreLength(song)).toBe(24);
    expect(stepSeconds(song)).toBe(0.25);
    expect(songDuration(song)).toBe('0:06');
    expect(sounds(song, 0).find((e) => e.channel === 2)?.midi).toBe(36);
    expect(sounds(song, 3).find((e) => e.channel === 2)?.midi).toBe(36);
    expect(sounds(song, 6).find((e) => e.channel === 2)?.midi).toBe(33);
    const bytes = new Uint8Array(await renderMidi(song).arrayBuffer());
    expect(Array.from(bytes.slice(29, 37))).toEqual([0, 255, 88, 4, 6, 3, 36, 8]);
  });
  it('셋잇단음표와 7/8의 박 경계에 맞춰 격자를 만들고 구간별 편집을 저장한다', () => {
    const original = newSong(-1);
    original.parts[0].melody[1] = 64;
    original.parts[0].melody[2] = 67;
    original.parts[0].melody[17] = 62;
    original.parts[0].strengths[2] = 95;
    const triplets = changeMeter(original, { signature: '4/4', division: 3 })!;
    expect(stepSeconds(triplets)).toBeCloseTo(60 / triplets.bpm / 3);
    expect(triplets.parts[0].melody.slice(0, 3)).toEqual([null, 64, 67]);
    expect(triplets.parts[0].melody[13]).toBe(62);
    expect(triplets.parts[0].strengths[2]).toBe(95);
    const meter = { signature: '7/8 (2+2+3)', division: 2 } as const;
    expect(barGrid(meter).starts).toEqual([0, 4, 8]);
    const uneven = changeMeter(triplets, meter)!;
    expect(scoreLength(uneven)).toBe(56);
    expect(parseSong(JSON.parse(JSON.stringify(uneven)))).toEqual(uneven);
    expect(original.parts[0].melody[17]).toBe(62);
  });
  it('새 마디에 소리가 다 들어가지 않으면 원곡을 유지한다', () => {
    const song = newSong(-1);
    song.parts[0].drums.hat.fill(true, 0, 16);
    expect(changeMeter(song, { signature: '3/4', division: 4 })).toBeNull();
    expect(song.parts[0].drums.hat.filter(Boolean)).toHaveLength(16);
  });
  it.each([110, 220, 440, 660])('%i Hz 단일음을 반음보다 정밀하게 구별한다', (freq) => {
    const input = Float32Array.from(
      { length: 4096 },
      (_, i) => Math.sin((2 * Math.PI * i * freq) / 48000) * 0.25,
    );
    expect(Math.abs(pitch(input, 48000)! - (69 + 12 * Math.log2(freq / 440)))).toBeLessThan(0.3);
  });
  it('쉼과 두드러진 이상치를 걸러 네 박의 상대 높이를 유지한다', () => {
    expect(pitch(new Float32Array(4096), 48000)).toBeNull();
    expect(quantize([[], [], [], []], true)).toBeNull();
    expect(quantize([[40, 40, 99], [44, 44, 44], [], [47, 47]], true)).toEqual([60, 64, null, 67]);
  });
  it('세기와 음 길이, 다음 음 및 구간 경계를 반영한다', () => {
    const s = newSong(0),
      p = s.parts[0];
    p.lengths[0] = 16;
    p.strengths[0] = 50;
    expect(sounds(s, 0).find((e) => e.channel === 0)).toMatchObject({ duration: 4, volume: 0.4 });
    p.melody[63] = 60;
    expect(sounds(s, 63)[0].duration).toBe(1);
    p.volumes.melody = 0;
    expect(sounds(s, 63)).toHaveLength(0);
  });
  it('중간 마디부터 들으면 앞 마디에서 이어지는 음의 남은 길이만 재생한다', () => {
    const song = newSong(-1);
    song.parts[0].melody[14] = 67;
    song.parts[0].lengths[14] = 6;
    expect(sounds(song, 16)).toHaveLength(0);
    expect(sounds(song, 16, false, undefined, true)[0]).toMatchObject({ midi: 67, duration: 4 });
    song.parts[0].melody[16] = 60;
    expect(sounds(song, 16, false, undefined, true).map(({ midi }) => midi)).toEqual([60]);
  });
  it('길이가 다른 구간의 악기 전환과 전체 길이를 내보낸다', async () => {
    const s = newSong(0),
      last = arrange(resizePart(s.parts[0], 2, 4), '마무리');
    s.parts[0] = resizePart(s.parts[0], 3, 4);
    last.instrument = 'bell';
    s.parts.push(last);
    expect(scoreLength(s)).toBe(80);
    expect(sounds(s, 48).find((e) => e.channel === 0)?.instrument).toBe('bell');
    const data = await renderMidi(s).arrayBuffer(),
      view = new DataView(data),
      bytes = new Uint8Array(data);
    expect(view.getUint32(0)).toBe(0x4d546864);
    expect(view.getUint16(12)).toBe(480);
    expect(view.getUint32(18)).toBe(data.byteLength - 22);
    let t = 0,
      i = 22;
    const delta = () => {
      let n = 0,
        b;
      do {
        b = bytes[i++];
        n = n * 128 + (b & 127);
      } while (b & 128);
      return n;
    };
    const events = [];
    while (i < bytes.length) {
      t += delta();
      const cmd = bytes[i++];
      if (cmd === 255) {
        i++;
        const len = delta();
        i += len;
      } else if ((cmd & 240) === 192) events.push([t, cmd, bytes[i++]]);
      else events.push([t, cmd, bytes[i++], bytes[i++]]);
    }
    expect(t).toBe(80 * 120);
    expect(events).toContainEqual([48 * 120, 192, 10]);
    expect(events).toContainEqual([80 * 120, 128, 60, 0]);
    for (const channel of [0, 1, 2, 9])
      expect(events.some((e) => e[1] === 144 + channel)).toBe(true);
  });
});
