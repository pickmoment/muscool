import type { ChordId } from './chords';
import { barGrid } from './meter';
import { NOTE_NAMES } from './model';
import { barNotes, drumOrder, partBars, type Part, type Song } from './song';

type Transition = {
  id: 'melody' | 'rest' | 'chord';
  title: string;
  detail: string;
  song: Song;
};

const approachChords: Record<ChordId, ChordId> = { C: 'G', Cm: 'G', F: 'C', G: 'F', Am: 'G' };

export function transitionCandidates(song: Song, before: number): Transition[] {
  const left = song.parts[before];
  const right = song.parts[before + 1];
  if (!left || !right) return [];

  const grid = barGrid(song.meter);
  const lastBar = partBars(left) - 1;
  const barStart = lastBar * grid.steps;
  const leftNotes = barNotes(left, lastBar);
  const last = leftNotes.at(-1);
  const candidates: Transition[] = [];
  const replace = (index: number, part: Part): Song => {
    const parts = [...song.parts];
    parts[index] = part;
    return { ...song, parts };
  };

  if (
    last &&
    left.volumes.melody > 0 &&
    right.volumes.melody > 0 &&
    right.melody[0] !== last.midi
  ) {
    const next = structuredClone(right);
    const hasOpening = next.melody[0] !== null;
    if (!hasOpening) {
      const first = barNotes(right, 0)[0];
      next.lengths[0] = Math.min(grid.beats[0], first?.from ?? grid.steps);
      next.strengths[0] = left.strengths[last.i];
    }
    next.melody[0] = last.midi;
    const note = last.midi === 72 ? '높은 도' : NOTE_NAMES[last.midi];
    candidates.push({
      id: 'melody',
      title: '가락 이어받기',
      detail: `앞 구간의 끝음 ${note}로 다음 구간의 첫 박을 시작해요.`,
      song: replace(before + 1, next),
    });
  }

  const lastBeat = grid.starts[grid.starts.length - 1];
  const restStart = barStart + lastBeat;
  const restEnd = barStart + grid.steps;
  const cutNotes = leftNotes.filter(({ to }) => to > lastBeat);
  const drumsInLastBeat = drumOrder.some((id) =>
    left.drums[id].slice(restStart, restEnd).some(Boolean),
  );
  if ((left.volumes.melody > 0 && cutNotes.length) || (left.volumes.drums > 0 && drumsInLastBeat)) {
    const next = structuredClone(left);
    for (const { i } of cutNotes) {
      if (i < restStart) next.lengths[i] = restStart - i;
    }
    next.melody.fill(null, restStart, restEnd);
    for (const id of drumOrder) next.drums[id].fill(false, restStart, restEnd);
    candidates.push({
      id: 'rest',
      title: '마지막 박에 쉼',
      detail: '앞 구간의 마지막 박에서 멜로디와 드럼을 쉬게 해요.',
      song: replace(before, next),
    });
  }

  const openingChord = right.harmony.chords[0];
  const endingChord = openingChord && approachChords[openingChord];
  if (endingChord && left.volumes.chords > 0 && left.harmony.chords[lastBar] !== endingChord) {
    const next = structuredClone(left);
    next.harmony.chords[lastBar] = endingChord;
    candidates.push({
      id: 'chord',
      title: '화음으로 잇기',
      detail: `앞 구간 마지막 화음을 ${endingChord}로 바꿔 뒤 구간의 ${openingChord}로 이어요.`,
      song: replace(before, next),
    });
  }
  return candidates;
}
