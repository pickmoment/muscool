import { drumOrder, partBars, partBarSteps, type Part } from './song';

// The destination is the final index, including when moving to the right.
export function moveBar(part: Part, from: number, to: number): Part {
  const count = partBars(part);
  if (from === to || ![from, to].every((i) => Number.isInteger(i) && i >= 0 && i < count))
    return part;

  const next = structuredClone(part);
  const steps = partBarSteps(part);
  function move<T>(row: T[] | undefined, width = 1) {
    if (!row) return;
    const block = row.splice(from * width, width);
    row.splice(to * width, 0, ...block);
  }

  move(next.melody, steps);
  move(next.lengths, steps);
  move(next.strengths, steps);
  move(next.bassline, steps);
  move(next.hatRolls, steps);
  for (const id of drumOrder) move(next.drums[id], steps);
  move(next.harmony.chords);
  move(next.harmony.secondChords);
  move(next.harmony.patterns);
  move(next.texture);
  move(next.dynamics);
  for (const voice of next.orchestra ?? []) {
    move(voice.bars);
    move(voice.answers);
  }
  return next;
}
