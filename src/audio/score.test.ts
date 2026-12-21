import { describe, it, expect } from 'vitest';
import { newSong, arrange } from '../music/song';
import { renderMidi } from './midi';
import { pitch, quantize } from './pitch';
import { scoreLength, sounds } from './score';

describe('허밍과 재생', () => {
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
  it('다른 구간의 악기와 전체 길이를 내보낸다', async () => {
    const s = newSong(0),
      last = arrange(s.parts[0], '마무리');
    last.instrument = 'bell';
    s.parts.push(last);
    expect(scoreLength(s)).toBe(128);
    expect(sounds(s, 64).find((e) => e.channel === 0)?.instrument).toBe('bell');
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
      } else if ((cmd & 240) === 192) i++;
      else events.push([t, cmd, bytes[i++], bytes[i++]]);
    }
    expect(t).toBe(128 * 120);
    expect(events).toContainEqual([128 * 120, 128, 60, 0]);
    for (const channel of [0, 1, 2, 9])
      expect(events.some((e) => e[1] === 144 + channel)).toBe(true);
  });
});
