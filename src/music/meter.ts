export const signatures = {
  '2/4': { denominator: 4, groups: [1, 1] },
  '3/4': { denominator: 4, groups: [1, 1, 1] },
  '4/4': { denominator: 4, groups: [1, 1, 1, 1] },
  '5/4': { denominator: 4, groups: [1, 1, 1, 1, 1] },
  '3/8': { denominator: 8, groups: [3] },
  '6/8': { denominator: 8, groups: [3, 3] },
  '7/8 (2+2+3)': { denominator: 8, groups: [2, 2, 3] },
  '7/8 (2+3+2)': { denominator: 8, groups: [2, 3, 2] },
  '7/8 (3+2+2)': { denominator: 8, groups: [3, 2, 2] },
  '9/8': { denominator: 8, groups: [3, 3, 3] },
  '12/8': { denominator: 8, groups: [3, 3, 3, 3] },
} as const;
export const divisions = [1, 2, 3, 4, 6, 8] as const;
export type Signature = keyof typeof signatures;
export type Division = (typeof divisions)[number];
export type Meter = { signature: Signature; division: Division };
export const defaultMeter: Meter = { signature: '4/4', division: 4 };

export function parseMeter(value: unknown): Meter {
  const meter = value as Meter;
  if (
    !meter ||
    typeof meter.signature !== 'string' ||
    !Object.hasOwn(signatures, meter.signature) ||
    !divisions.includes(meter.division)
  ) {
    throw Error('박자와 칸 나누기 설정을 확인해 주세요.');
  }
  return { signature: meter.signature, division: meter.division };
}

export function barGrid(meter = defaultMeter) {
  const { denominator, groups } = signatures[meter.signature];
  const beats = groups.map((units) => units * meter.division);
  const starts: number[] = [];
  let steps = 0;
  for (const beat of beats) {
    starts.push(steps);
    steps += beat;
  }
  return { denominator, numerator: steps / meter.division, beats, starts, steps };
}

// The tempo control always measures quarter notes per minute.
export function quartersPerStep(meter = defaultMeter) {
  return 4 / (signatures[meter.signature].denominator * meter.division);
}

export const isDefaultMeter = (meter = defaultMeter) =>
  meter.signature === '4/4' && meter.division === 4;
