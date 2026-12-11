import { describe, expect, it } from 'vitest';
import { encodeWav } from './engine';
describe('WAV 파일 출력', () => {
  it('정확한 헤더와 인터리브된 16비트 PCM을 생성하며 피크를 제한한다', async () => {
    const samples = [new Float32Array([0, 1, -2]), new Float32Array([0.5, -0.5, 2])];
    const blob = encodeWav({
      numberOfChannels: 2,
      sampleRate: 44100,
      length: 3,
      getChannelData: (c) => samples[c],
    });
    const bytes = await blob.arrayBuffer();
    const view = new DataView(bytes);
    expect(blob.type).toBe('audio/wav');
    expect(new TextDecoder().decode(bytes.slice(0, 4))).toBe('RIFF');
    expect(new TextDecoder().decode(bytes.slice(8, 12))).toBe('WAVE');
    expect(view.getUint32(4, true)).toBe(bytes.byteLength - 8);
    expect(view.getUint16(22, true)).toBe(2);
    expect(view.getUint32(24, true)).toBe(44100);
    expect(view.getUint32(40, true)).toBe(12);
    expect([0, 1, 2, 3, 4, 5].map((i) => view.getInt16(44 + i * 2, true))).toEqual([
      0, 16383, 32767, -16384, -32768, 32767,
    ]);
  });
});
