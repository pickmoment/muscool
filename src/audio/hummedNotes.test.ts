import { describe, expect, it } from 'vitest';
import { detectHummedTake } from './hummedNotes';
import { quantize } from './pitch';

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
        { step: 0, midi: 60, length: 4 },
        { step: 9, midi: 67, length: 4 },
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
      { step: 0, midi: 60, length: 8 },
      { step: 10, midi: 67, length: 2 },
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
      { step: 0, midi: 64, length: 4 },
      { step: 6, midi: 64, length: 2 },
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
      { step: 8, midi: 60, length: 4 },
      { step: 12, midi: 65, length: 4 },
    ]);
  });
});

describe('허밍 음정 보정', () => {
  it('간단 편집에서 열 수 있도록 시작점을 박에 맞춘다', () => {
    const take = detectHummedTake(frames({ from: 530, to: 975, midi: 64 }), 156.25, 16, 1, true);
    expect(take.notes[0].step).toBe(4);
  });
  const sing = (melody: number[]) =>
    melody.flatMap((midi, n) =>
      Array.from({ length: 20 }, (_, i) => ({
        at: (20 * n + i) * 28,
        midi: i < 16 ? midi : null,
        level: 0.2,
      })),
    );

  it('반음과 같은 음 반복을 살리고 뒤에 높은 음을 붙여도 앞 구절이 달라지지 않는다', () => {
    const phrase = [64, 65, 64, 62, 62, 61, 60];
    const before = detectHummedTake(sing(phrase), 140, 16);
    const after = detectHummedTake(sing([...phrase, 72, 74, 76, 79]), 140, 16);
    expect(before.notes.map((n) => n.midi)).toEqual(phrase);
    expect(after.notes.slice(0, phrase.length)).toEqual(before.notes);
  });

  it('앞 음과의 차이가 한 반음보다 조금 작아도 안정된 다음 음을 나눈다', () => {
    const take = detectHummedTake(
      frames({ from: 0, to: 400, midi: 64.08 }, { from: 400, to: 800, midi: 64.94 }),
      100,
      16,
    );
    expect(take.notes.map((n) => n.midi)).toEqual([64, 65]);
  });

  it('쉬운 보정은 기존 여섯 음, 간단 모드는 도·미·솔만 쓴다', () => {
    const input = sing([60, 67]);
    expect(
      detectHummedTake(input, 140, 16, undefined, false, 'easy').notes.map((n) => n.midi),
    ).toEqual([62, 69]);
    expect(detectHummedTake(input, 140, 16, 1, true).notes.map((n) => n.midi)).toEqual([60, 67]);
  });

  it('음역을 벗어난 경우에는 같은 간격으로 이동하고 고립된 프레임은 무시한다', () => {
    expect(quantize([[34.1, 34], [40, 40], [42], []], false)).toEqual([36, 42, null, null]);
    expect(
      quantize(
        [
          [96, 96],
          [98, 98],
        ],
        false,
      ),
    ).toEqual([94, 96]);
  });
});
