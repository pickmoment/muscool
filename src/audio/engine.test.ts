import { describe, expect, it, vi } from 'vitest';
import { drum, encodeWav, repeatWav } from './engine';

describe('드럼 재생 시작과 끝', () => {
  it.each(['snare', 'hat', 'kick'] as const)(
    '%s는 예약 시각 직전까지 무음이고 종료 전에 무음으로 돌아온다',
    (id) => {
      const param = (value: number) => ({
        value,
        setValueAtTime: vi.fn(),
        linearRampToValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
      });
      const gains: ReturnType<typeof param>[] = [];
      const frequency = param(440);
      const source = { connect: vi.fn(), start: vi.fn(), stop: vi.fn(), frequency };
      const context = {
        sampleRate: 44100,
        createBuffer: () => ({ getChannelData: () => new Float32Array(1) }),
        createBufferSource: () => source,
        createBiquadFilter: () => ({ connect: vi.fn(), frequency: param(350) }),
        createOscillator: () => source,
        createGain: () => {
          const gain = param(1);
          gains.push(gain);
          return { gain, connect: vi.fn() };
        },
      } as unknown as OfflineAudioContext;
      const time = (52 * 15) / 84;
      drum(context, {} as AudioNode, id, time, 0.52);
      const voices = id === 'kick' ? gains.slice(1) : gains;
      expect(voices).toHaveLength(id === 'snare' ? 2 : 1);
      for (const [i, gain] of voices.entries()) {
        expect(gain.value).toBe(0);
        expect(gain.setValueAtTime).toHaveBeenCalledWith(0, time);
        const [endLevel, endTime] = gain.linearRampToValueAtTime.mock.lastCall!;
        expect(endLevel).toBe(0);
        expect(endTime).toBeLessThan(source.stop.mock.calls[i][0]);
      }
      if (id === 'kick') expect(frequency.value).toBe(145);
    },
  );
});

describe('WAV 파일 출력', () => {
  it('명상용 WAV는 반복 경계를 겹치고 지정한 길이 양 끝에서 무음으로 이어진다', async () => {
    const rate = 10;
    const period = 47;
    const left = new Float32Array(period + rate).fill(0.25);
    left.fill(0.75, period);
    const right = new Float32Array(period + rate).fill(-0.5);
    const wav = repeatWav(
      {
        sampleRate: rate,
        numberOfChannels: 2,
        length: left.length,
        getChannelData: (c) => (c ? right : left),
      },
      period,
      30,
    );
    const view = new DataView(await wav.arrayBuffer());
    expect(wav.size).toBe(44 + 300 * 4);
    expect(view.getUint32(40, true)).toBe(wav.size - 44);
    const sample = (i: number, c = 0) => view.getInt16(44 + i * 4 + c * 2, true) / 32767;
    expect(sample(0)).toBe(0);
    expect(sample(15, 1)).toBeCloseTo(-0.25);
    expect(sample(period)).toBeCloseTo(0.75);
    expect(sample(period + 5)).toBeCloseTo(0.5);
    expect(sample(period * 2 + 10)).toBeCloseTo(0.25);
    expect(sample(259, 1)).toBeCloseTo(-0.25);
    expect(sample(299)).toBe(0);
  });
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
