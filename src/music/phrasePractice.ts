import { sounds } from '../audio/score';
import { CHORDS, chordAt } from './chords';
import { secondBackingStep } from './bassline';
import { chordCandidates, copyMeasure } from './measure';
import { barGrid, defaultMeter } from './meter';
import { isPitch, pitchName } from './pitches';
import {
  barNotes,
  maxSongBars,
  partBars,
  partStartBar,
  resizePart,
  songBars,
  type Part,
  type Song,
} from './song';
import { triads } from './tonality';

type Take = { title: string; song: Song };
export type PhraseExercise = {
  title: string;
  question: string;
  explanation: string;
  start: number;
  end: number;
  editBar: number;
  options: Take[];
};

// A silent track, a muted bar or a custom backing can make different scores sound the same.
function different(a: Song, b: Song, from: number, to: number) {
  for (let i = from; i < to; i++) {
    if (JSON.stringify(sounds(a, i)) !== JSON.stringify(sounds(b, i))) return true;
  }
  return false;
}

function answerNote(song: Song, part: Part, at: number, size: number) {
  const pitch = part.melody[at]!;
  const id =
    chordAt(
      part.harmony,
      Math.floor(at / size),
      at % size >= secondBackingStep(barGrid(song.meter)),
    ) ?? triads(song)[0];
  const chord = CHORDS[id];
  const choices = Array.from({ length: 17 }, (_, i) => pitch + i - 8).filter(
    (n) => n !== pitch && isPitch(n) && chord.notes.some((note) => note % 12 === n % 12),
  );
  return choices.sort((a, b) => Math.abs(a - pitch) - Math.abs(b - pitch))[0];
}

export function phraseExercises(song: Song, idx: number, bar: number): PhraseExercise[] {
  const source = song.parts[idx];
  const grid = barGrid(song.meter);
  const size = grid.steps;
  const count = partBars(source);
  const offset = partStartBar(song, idx);
  const absolute = offset + bar;
  const exercises: PhraseExercise[] = [];
  function take(title: string, part: Part): Take {
    const parts = [...song.parts];
    parts[idx] = part;
    return { title, song: { ...song, parts } };
  }
  const room = maxSongBars - songBars(song);
  // Always append. Existing bars, including deliberately empty ones, stay in place.
  if (room && !source.dropout) {
    const length = Math.min(2, count, room);
    const from = Math.min(bar, count - length);
    const next = resizePart(source, count + length, (song.meter ?? defaultMeter).division);
    for (let i = 0; i < length; i++) {
      copyMeasure(source, from + i, next, count + i, grid);
      if (next.texture) next.texture[count + i] = structuredClone(next.texture[from + i]);
      for (const v of next.orchestra ?? []) v.bars[count + i] = v.bars[from + i];
    }
    const start = (offset + count) * size;
    const end = start + length * size;
    const changed = structuredClone(next);
    let at = changed.melody.length - 1;
    while (at >= count * size && changed.melody[at] === null) at--;
    let label = '';
    let explanation = '';
    if (at >= count * size) {
      const pitch = answerNote(song, changed, at, size);
      if (pitch !== undefined) {
        changed.melody[at] = pitch;
        label = '끝음 바꾸기';
        explanation =
          '마지막 음만 ' +
          pitchName(next.melody[at]!) +
          '에서 ' +
          pitchName(pitch) +
          '로 옮겼어요. 앞의 리듬이 같아서 처음 가락을 알아볼 수 있어요.';
      }
    } else {
      const lastBeat = changed.melody.length - grid.beats.at(-1)!;
      const hasBeat = Object.values(changed.drums).some((row) => row.slice(lastBeat).some(Boolean));
      if (hasBeat) for (const row of Object.values(changed.drums)) row.fill(false, lastBeat);
      else if (Object.values(changed.drums).some((row) => row.slice(count * size).some(Boolean)))
        changed.drums.snare[lastBeat] = true;
      label = hasBeat ? '마지막 박 쉬기' : '마지막 박에 짝';
      explanation = '끝 박의 드럼만 달라져요. 다음 마디로 넘어갈 때 발로 박을 짚어 보세요.';
    }
    const options = [take('그대로 반복', next), take(label, changed)];
    if (label && different(options[0].song, options[1].song, start, end))
      exercises.push({
        title: '뒤에 ' + length + '마디 붙이기',
        question: '어느 쪽이 앞의 가락이나 리듬에 잘 이어지나요?',
        explanation,
        start: (offset + count - Math.min(2, count)) * size,
        end,
        editBar: count,
        options,
      });
  }
  const notes = barNotes(source, bar);
  if (notes.length) {
    const current = source.harmony.chords[bar];
    const overFirstChord = source.harmony.secondChords?.[bar]
      ? notes
          .filter((n) => n.from < secondBackingStep(grid))
          .map((n) => ({ ...n, to: Math.min(n.to, secondBackingStep(grid)) }))
      : notes;
    const candidates = chordCandidates(overFirstChord, grid.starts, [], song);
    const start = absolute * size,
      end = start + size;
    const options: Take[] = current ? [{ title: '현재 화음 · ' + current, song }] : [];
    for (const { chord } of candidates) {
      if (chord === current) continue;
      const part = structuredClone(source);
      part.harmony.chords[bar] = chord;
      const option = take(CHORDS[chord].name + ' · ' + chord, part);
      if (different(options[0]?.song ?? song, option.song, start, end)) options.push(option);
      if (options.length === 2) break;
    }
    if (options.length === 2)
      exercises.push({
        title: '화음 비교',
        question: '같은 가락이 어느 쪽에서 더 잘 들리나요?',
        explanation:
          '길게 머무는 음 아래의 화음만 바꿔 봐요. 자동 베이스가 있으면 화음을 따라 움직여요. 직접 입력한 베이스는 그대로예요.',
        start,
        end,
        editBar: bar,
        options,
      });
    const attacks = notes.filter((n) => n.i >= bar * size);
    if (attacks.length >= 2) {
      const accents = [attacks[0], attacks.at(-1)!].map(({ i }, k) => {
        const part = structuredClone(source);
        for (const n of attacks) part.strengths[n.i] = n.i === i ? 108 : 68;
        return take(k ? '마지막 음에 힘' : '첫 음에 힘', part);
      });
      if (different(accents[0].song, accents[1].song, start, end))
        exercises.push({
          title: '강약 비교',
          question: '어느 음에 힘을 주면 말하듯 들리나요?',
          explanation:
            '음높이와 길이는 두고 강세만 옮겼어요. 적용한 후에는 편집기에서 다른 음에도 힘을 줘 보세요.',
          start,
          end,
          editBar: bar,
          options: accents,
        });
    }
  }
  return exercises;
}
