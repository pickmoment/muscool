export const roots = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'] as const;
export type Key = { tonic?: number; minor?: boolean };

export function relativeMajor({ tonic = 0, minor }: Key) {
  return (tonic + (minor ? 3 : 0)) % 12;
}
export const solfege = [
  '도',
  '도♯',
  '레',
  '미♭',
  '미',
  '파',
  '파♯',
  '솔',
  '라♭',
  '라',
  '시♭',
  '시',
];
export function pitchName(midi: number) {
  return roots[midi % 12] + String(Math.floor(midi / 12) - 1);
}
export const isPitch = (n: number) => Number.isInteger(n) && n >= 36 && n <= 96;
export const pitchRows = Array.from({ length: 61 }, (_, i) => 96 - i);
export function inMajor(midi: number, tonic: number) {
  return [0, 2, 4, 5, 7, 9, 11].includes((midi - tonic + 12) % 12);
}
export function shiftPitch(n: number, delta: number) {
  let next = n + delta;
  while (next < 36) next += 12;
  while (next > 96) next -= 12;
  return next;
}
