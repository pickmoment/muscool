import type { Part } from './song';
import type { barGrid } from './meter';

export const default808 = { glide: 90, decay: 1300, drive: 35 };
export const kits = { classic: '기본', punch: '펀치', tape: '테이프' };
export type Kit = keyof typeof kits;
export type HipHop = {
  bass808?: typeof default808;
  drumKit?: Kit;
  swing?: number;
  hatRolls?: number[];
};

export function parseHipHop(part: HipHop, steps: number): HipHop {
  const result: HipHop = {};
  const { bass808, drumKit, swing, hatRolls } = part;
  const valid = (n: number, min: number, max: number) =>
    Number.isInteger(n) && n >= min && n <= max;
  if (bass808 !== undefined) {
    if (
      !bass808 ||
      !valid(bass808.glide, 0, 300) ||
      !valid(bass808.drive, 0, 100) ||
      !valid(bass808.decay, 200, 3000)
    )
      throw Error('808 베이스 설정을 확인해 주세요.');
    const { glide, drive, decay } = bass808;
    result.bass808 = { glide, drive, decay };
  }
  if (drumKit !== undefined) {
    if (typeof drumKit !== 'string' || !Object.hasOwn(kits, drumKit))
      throw Error('드럼 키트를 확인해 주세요.');
    result.drumKit = drumKit;
  }
  if (swing !== undefined) {
    if (!valid(swing, 0, 100)) throw Error('드럼 스윙을 확인해 주세요.');
    result.swing = swing;
  }
  if (hatRolls !== undefined) {
    if (
      !Array.isArray(hatRolls) ||
      hatRolls.length !== steps ||
      !Array.from(hatRolls).every((n) => valid(n, 1, 4))
    )
      throw Error('하이햇 롤을 확인해 주세요.');
    result.hatRolls = [...hatRolls];
  }
  return result;
}

export function setHat(part: Part, step: number, count: number) {
  part.drums.hat[step] = count > 0;
  if (count > 1) part.hatRolls ??= Array(part.melody.length).fill(1);
  if (part.hatRolls) part.hatRolls[step] = count || 1;
}

// Move the midpoint toward a 2:1 swing without moving the beat boundaries.
// Linear interpolation keeps rolls evenly spaced inside the shortened cell.
export function drumTiming(
  grid: ReturnType<typeof barGrid>,
  step: number,
  swing: number,
  count: number,
) {
  const beat = grid.starts.filter((start) => start <= step).length - 1;
  const width = grid.beats[beat];
  const at = step - grid.starts[beat];
  const delay = (i: number) => (Math.min(i, width - i) * swing) / 300;
  const offset = delay(at);
  return { offset, duration: (1 + delay(at + 1) - offset) / count };
}
