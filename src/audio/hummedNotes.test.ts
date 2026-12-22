import { describe, expect, it } from 'vitest';
import { detectHummedTake } from './hummedNotes';

function frames(...voices: { from: number; to: number; midi: number }[]) {
  return Array.from({ length: 100 }, (_, i) => {
    const at = i * 25 + 12.5;
    const voice = voices.find(({ from, to }) => at >= from && at < to);
    return { at, midi: voice?.midi ?? null, level: voice ? 0.3 : 0 };
  });
}

describe('허밍 음 길이', () => {
  it('자유 허밍은 첫 음부터 시작하고 쉼과 마지막 음이 걸친 마디를 남긴다', () => {
    const take = detectHummedTake(
      frames({ from: 400, to: 800, midi: 60 }, { from: 1300, to: 1700, midi: 67 }),
      100,
      8,
    );
    expect(take).toEqual({
      bars: 2,
      notes: [
        { step: 0, midi: 62, length: 4 },
        { step: 9, midi: 69, length: 4 },
      ],
    });
  });

  it('2박을 이어 부르면 음 하나가 되고 짧은 음과 사이의 쉼을 기록한다', () => {
    const take = detectHummedTake(
      frames({ from: 0, to: 1250, midi: 60 }, { from: 1562.5, to: 1875, midi: 67 }),
      156.25,
      16,
      1,
    );
    expect(take.notes).toEqual([
      { step: 0, midi: 62, length: 8 },
      { step: 10, midi: 69, length: 2 },
    ]);
  });

  it('같은 음의 짧은 검출 끊김은 잇고 실제로 쉬었다 다시 부르면 나눈다', () => {
    const take = detectHummedTake(
      frames(
        { from: 0, to: 300, midi: 64 },
        { from: 325, to: 625, midi: 64 },
        { from: 937.5, to: 1250, midi: 64 },
      ),
      156.25,
      16,
      1,
    );
    expect(take.notes).toEqual([
      { step: 0, midi: 67, length: 4 },
      { step: 6, midi: 67, length: 2 },
    ]);
  });

  it('쉼 없이 음높이를 바꿔도 음을 나누고 마디 끝에 맞춘다', () => {
    const take = detectHummedTake(
      frames({ from: 1250, to: 1875, midi: 60 }, { from: 1875, to: 2500, midi: 65 }),
      156.25,
      16,
      1,
    );
    expect(take.notes).toEqual([
      { step: 8, midi: 64, length: 4 },
      { step: 12, midi: 69, length: 4 },
    ]);
  });
});
