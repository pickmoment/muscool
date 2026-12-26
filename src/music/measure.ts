import { CHORDS, setBackingPattern, setSecondChord, type ChordId } from './chords';
import { barGrid } from './meter';
import { autoBassline } from './bassline';
import { chordPalette, keyName, triads, type Key } from './tonality';
import { NOTE_NAMES, type DrumId } from './model';
import { barNotes, drumOrder, partBarSteps, type Part, type Song } from './song';

export const measureElements = ['멜로디', '리듬', '화음'] as const;
export type MeasureElement = (typeof measureElements)[number];
// Saved editor tabs and candidate types still use the original '리듬' key.
export function measureLabel(element: MeasureElement | '베이스') {
  return element === '리듬' ? '드럼' : element;
}

export function repeatDrumBar(part: Part, bar: number) {
  const size = partBarSteps(part);
  if (part.hatRolls) {
    const rolls = part.hatRolls.slice(bar * size, (bar + 1) * size);
    part.hatRolls = part.hatRolls.map((_, i) => rolls[i % size]);
  }
  for (const id of drumOrder) {
    const row = part.drums[id];
    const pattern = row.slice(bar * size, (bar + 1) * size);
    for (let i = 0; i < row.length; i++) row[i] = pattern[i % size];
  }
}

type Note = { step: number; midi: number; length: number; strength?: number };
type Choice =
  | { element: '멜로디'; notes: Note[] }
  | { element: '리듬'; hits: Record<DrumId, number[]> }
  | { element: '화음'; chord: ChordId }
  | { element: '베이스'; bassline: (number | null)[] };
export type MeasureCandidate = Choice & { title: string; reason: string };

export function measureContents(part: Part, bar: number) {
  const size = partBarSteps(part);
  const start = bar * size;
  const end = start + size;
  return {
    melody: part.melody.slice(start, end).some((n) => n !== null),
    ...(part.orchestra?.some((voice) => voice.answers?.[bar]?.length) && { answer: true }),
    ...(part.bassline && { bass: part.bassline.slice(start, end).some(Boolean) }),
    rhythm: drumOrder.some((id) => part.drums[id].slice(start, end).some(Boolean)),
    chord: part.harmony.chords[bar],
    secondChord: part.harmony.secondChords?.[bar],
  };
}

export function copyMeasure(
  source: Part,
  from: number,
  target: Part,
  to: number,
  grid?: ReturnType<typeof barGrid>,
) {
  const size = partBarSteps(source);
  if (source.hatRolls || target.hatRolls) {
    target.hatRolls ??= Array(target.melody.length).fill(1);
    target.hatRolls.splice(
      to * size,
      size,
      ...(source.hatRolls?.slice(from * size, (from + 1) * size) ?? Array(size).fill(1)),
    );
  }
  if (source.bassline || target.bassline) {
    const bass = source.bassline ?? autoBassline(source, grid);
    target.bassline ??= autoBassline(target, grid);
    target.bassline.splice(to * size, size, ...bass.slice(from * size, (from + 1) * size));
  }
  for (const field of ['melody', 'lengths', 'strengths'] as const) {
    target[field].splice(to * size, size, ...source[field].slice(from * size, (from + 1) * size));
  }
  for (const id of drumOrder) {
    target.drums[id].splice(
      to * size,
      size,
      ...source.drums[id].slice(from * size, (from + 1) * size),
    );
  }
  target.harmony.chords[to] = source.harmony.chords[from];
  setSecondChord(target.harmony, to, source.harmony.secondChords?.[from] ?? null);
  if (source.dynamics || target.dynamics) {
    target.dynamics ??= target.harmony.chords.map(() => null);
    target.dynamics[to] = source.dynamics?.[from] ?? null;
  }
  setBackingPattern(target.harmony, to, structuredClone(source.harmony.patterns?.[from] ?? null));
  for (const [i, voice] of (target.orchestra ?? []).entries()) {
    const original = source.orchestra?.[i];
    if (
      voice.style !== 'answer' ||
      original?.style !== 'answer' ||
      voice.instrument !== original.instrument
    )
      continue;
    const answer = original.answers?.[from] ?? null;
    if (answer || voice.answers) {
      voice.answers ??= voice.bars.map(() => null);
      voice.answers[to] = structuredClone(answer);
    }
  }
}

export function applyMeasureCandidate(
  part: Part,
  bar: number,
  candidate: MeasureCandidate,
  grid?: ReturnType<typeof barGrid>,
) {
  const size = partBarSteps(part);
  const start = bar * size;
  if (candidate.element === '베이스') {
    part.bassline ??= autoBassline(part, grid);
    part.bassline.splice(start, size, ...candidate.bassline);
  } else if (candidate.element === '화음') {
    part.harmony.chords[bar] = candidate.chord;
  } else if (candidate.element === '리듬') {
    part.hatRolls?.fill(1, start, start + size);
    for (const id of drumOrder) {
      part.drums[id].fill(false, start, start + size);
      for (const step of candidate.hits[id]) part.drums[id][start + step] = true;
    }
  } else {
    part.melody.fill(null, start, start + size);
    for (const { step, midi, length, strength } of candidate.notes) {
      const index = start + step;
      part.melody[index] = midi;
      part.lengths[index] = length;
      part.strengths[index] = strength ?? 80;
    }
  }
}

const hasTone = (chord: ChordId, midi: number) =>
  CHORDS[chord].notes.some((n) => n % 12 === midi % 12);

export function chordCandidates(
  notes: ReturnType<typeof barNotes>,
  beats: number[],
  preferred: readonly ChordId[] = [],
  key: Key = {},
  sevenths = false,
): Extract<MeasureCandidate, { element: '화음' }>[] {
  const palette = chordPalette(key, sevenths);
  if (!notes.length) {
    return palette.slice(0, 3).map((chord, index) => ({
      element: '화음',
      chord,
      title: chord + ' · ' + CHORDS[chord].name,
      reason: [
        keyName(key) + '의 중심이 되는 화음이에요.',
        '같은 음계 안에서 색다른 느낌을 만들어요.',
        '중심에서 잠시 벗어나 다음 화음으로 이어가요.',
      ][index],
    }));
  }
  return [...new Set([...preferred, ...palette])]
    .map((chord) => {
      const matching = notes.filter((n) => hasTone(chord, n.midi));
      const weight = (n: (typeof notes)[number]) =>
        n.to - n.from + (beats.includes(n.from) ? 2 : 0);
      const score = matching.reduce((sum, n) => sum + weight(n), 0);
      const names = [
        ...new Set(matching.sort((a, b) => weight(b) - weight(a)).map((n) => NOTE_NAMES[n.midi])),
      ];
      return { chord, score, names };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map(({ chord, names }) => ({
      element: '화음',
      chord,
      title: chord + ' · ' + CHORDS[chord].name,
      reason: names.length
        ? `가락의 ${names.join('·')} 음이 화음에도 들어 있어요.`
        : '가락과 화음 사이에 생기는 긴장을 들어보세요.',
    }));
}

export function recommendMeasure(
  song: Song,
  idx: number,
  bar: number,
  element: MeasureElement,
  sevenths = false,
): MeasureCandidate[] {
  const part = song.parts[idx];
  const { starts, beats, steps } = barGrid(song.meter);
  const notes = barNotes(part, bar);
  if (element === '화음') return chordCandidates(notes, starts, [], song, sevenths);

  if (element === '리듬') {
    const openBeats = starts.filter((step) => !notes.some((n) => n.from <= step && step < n.to));
    const attack = [...new Set(notes.map((n) => n.from))];
    const middle = starts[Math.floor(starts.length / 2)];
    const anchors = [...new Set([0, middle])];
    const backbeat = starts.filter((_, beat) => beat % 2 === 1);
    const offbeats = starts.flatMap((step, i) =>
      beats[i] > 1 ? [step + Math.floor(beats[i] / 2)] : [],
    );
    const patterns: MeasureCandidate[] = [
      {
        element,
        title: '박을 짚는 리듬',
        reason:
          anchors.length > 1
            ? '쿵으로 마디의 시작과 중간을 짚어요.'
            : '쿵으로 마디의 시작을 짚어요.',
        hits: { kick: anchors, snare: backbeat, hat: [] },
      },
      {
        element,
        title: openBeats.length && notes.length ? '쉼에 칫 더하기' : '박 사이에 칫 더하기',
        reason:
          openBeats.length && notes.length
            ? '가락이 쉬는 박의 시작에 칫을 놓아요.'
            : '박 사이에 칫을 놓아 움직임을 더해요.',
        hits: {
          kick: anchors,
          snare: [],
          hat: notes.length && openBeats.length ? openBeats : offbeats.length ? offbeats : starts,
        },
      },
    ];
    if (attack.length > 1) {
      patterns.push({
        element,
        title: '가락과 함께 시작',
        reason: '음이 시작하는 곳에 쿵이나 짝을 가볍게 겹쳐요.',
        hits: {
          kick: attack.filter((_, i) => i % 2 === 0),
          snare: attack.filter((_, i) => i % 2 === 1),
          hat: [],
        },
      });
    }
    return patterns;
  }

  const chord = part.harmony.chords[bar] ?? triads(song)[0];
  const pitches = CHORDS[chord].notes.map((n) => n + 12);
  const base = bar * steps;
  const drumAt = (step: number) => drumOrder.some((id) => part.drums[id][base + step]);
  const hasDrums = measureContents(part, bar).rhythm;
  const anchors = starts.map((step, i) => {
    const length = beats[i];
    for (let j = 0; j < length; j++) if (drumAt(step + j)) return step + j;
    return step;
  });
  const gaps = starts.map((step, i) => {
    for (let j = 1; j < beats[i]; j++) if (!drumAt(step + j)) return step + j;
    return step;
  });
  const line = (onsets: number[], order: number[]) =>
    onsets.map((step, i) => ({
      step,
      midi: pitches[order[i % order.length] % pitches.length],
      length: Math.max(1, Math.min((onsets[i + 1] ?? steps) - step, Math.ceil(beats[i] / 2))),
    }));
  const foundation = chord + ' 코드의 구성음으로';
  return [
    {
      element,
      title: hasDrums ? '드럼과 함께 시작' : '낮게 시작하는 가락',
      reason: `${foundation} ${hasDrums ? '드럼이 나는 자리를 따라가요.' : '박의 시작을 짚어요.'}`,
      notes: line(anchors, [0, 1, 2, 1]),
    },
    {
      element,
      title: '박 사이에서 시작',
      reason: `${foundation} ${gaps.some((step, i) => step > starts[i]) ? '박 사이의 빈 칸에 들어가요.' : '높은 음에서 시작해요.'}`,
      notes: line(gaps, [pitches.length - 1, 1, 0, 1]),
    },
  ];
}
