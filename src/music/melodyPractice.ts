import { createProject } from './model';

export type MelodyKind = 'pitch' | 'contour';
export type PitchRange = 'three' | 'five';
export type Direction = 'up' | 'down' | 'same';
export type MelodyOption = { id: string; label: string; notes: number[] };
export type MelodyQuestion = { notes: number[]; options: MelodyOption[]; answerId: string };
export const PITCH_RANGES: Record<PitchRange, number[]> = {
  three: [60, 62, 64],
  five: [60, 62, 64, 67, 69],
};
export const DIRECTION_LABELS: Record<Direction, string> = {
  up: '올라가요',
  down: '내려가요',
  same: '같아요',
};
export function directions(notes: readonly number[]): Direction[] {
  return notes.slice(1).map((n, i) => (n > notes[i] ? 'up' : n < notes[i] ? 'down' : 'same'));
}
export function describeContour(notes: readonly number[]) {
  return directions(notes)
    .map((d) => DIRECTION_LABELS[d])
    .join(' → ');
}
function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
export function createMelodyRound(
  kind: MelodyKind,
  range: PitchRange,
  random = Math.random,
): MelodyQuestion[] {
  const scale = PITCH_RANGES[range];
  if (kind === 'pitch') {
    return shuffled<Direction>(['up', 'down', 'same', 'up', 'down'], random).map((direction) => {
      // Keep the initial pitch away from the edges so all three answers can be compared.
      const start = 1 + Math.floor(random() * (scale.length - 2));
      const distance = 1 + Math.floor(random() * Math.min(start, scale.length - 1 - start));
      const options: MelodyOption[] = (['up', 'down', 'same'] as const).map((id) => ({
        id,
        label: DIRECTION_LABELS[id],
        notes: [
          scale[start],
          scale[start + (id === 'up' ? distance : id === 'down' ? -distance : 0)],
        ],
      }));
      return {
        notes: [...options.find((o) => o.id === direction)!.notes],
        options,
        answerId: direction,
      };
    });
  }
  // All choices share length, rhythm, timbre and first pitch; only the contour differs.
  const middle = Math.floor(scale.length / 2);
  const low = scale[0],
    mid = scale[middle],
    high = scale[scale.length - 1];
  const pool = [
    [mid, scale[middle - 1], mid, scale[middle + 1]],
    [mid, high, mid, low],
    [mid, low, high, mid],
    [mid, scale[middle + 1], scale[middle - 1], mid],
    [mid, mid, high, high],
    [mid, mid, low, low],
    [mid, high, high, mid],
    [mid, low, low, mid],
  ];
  return shuffled(pool, random)
    .slice(0, 5)
    .map((notes) => {
      const alternatives = shuffled(
        pool.filter((p) => p !== notes),
        random,
      ).slice(0, 2);
      const choices = shuffled([notes, ...alternatives], random);
      const options = choices.map((p, i) => ({
        id: String(i),
        label: describeContour(p),
        notes: [...p],
      }));
      return {
        notes: [...notes],
        options,
        answerId: String(choices.indexOf(notes)),
      };
    });
}
export function melodyExample(notes: readonly number[]) {
  const project = createProject('멜로디 듣기 예시');
  Object.values(project.drums).forEach((row) => row.fill(false));
  project.bpm = 90;
  project.instrument = 'soft';
  notes.forEach((midi, index) => {
    project.melody[index * 4] = midi;
  });
  return project;
}
export function melodyExplanation(notes: readonly number[]) {
  if (notes.length === 2) {
    const direction = directions(notes)[0];
    return direction === 'same'
      ? '두 음의 높이가 같아요. 소리가 두 번 나도 같은 자리에 머물러요.'
      : `두 번째 음이 첫 음보다 ${direction === 'up' ? '높아요' : '낮아요'}. 소리의 크기나 길이보다 높이의 변화를 들어보세요.`;
  }
  return `첫 음부터 차례로 ${describeContour(notes)}. 끝음만 비교하지 말고, 옆 음으로 옮겨갈 때마다 어느 쪽으로 움직이는지 들어보세요.`;
}
