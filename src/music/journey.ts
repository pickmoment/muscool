import { barGrid } from './meter';
import { planFor, type Course, type Topic } from '../content/journeys';
import type { Work } from '../storage/database';
import {
  newSong,
  changeMeter,
  barPosition,
  partBarSteps,
  parseSong,
  repeatPhrase,
  setBeat,
  lastNote,
  melodyDuration,
  type Song,
  type Part,
} from './song';
import lantern from '../../docs/examples/lantern.muscool.json';
import accent from '../../docs/examples/accent.muscool.json';

export type Study = {
  course: Course;
  step: number;
  bar: number;
  helped: Topic[];
  marker?: number;
  completedAt?: number;
  review?: number;
  reviewOf?: string;
  independentTask?: string;
};
function copyPhrase(src: Part, to: Part, from: number, dest: number, size: number) {
  to.melody.splice(dest, size, ...src.melody.slice(from, from + size));
  to.lengths.splice(dest, size, ...src.lengths.slice(from, from + size));
  to.strengths.splice(dest, size, ...src.strengths.slice(from, from + size));
}
function melody(p: Part, notes: number[], times: number[], length = 3) {
  notes.forEach((n, i) => {
    p.melody[times[i]] = n;
    p.lengths[times[i]] = length;
  });
}
export function previewSong(id: Course) {
  const s = parseSong(lantern);
  if (id === 'scene') return s;
  s.parts = s.parts.slice(0, id === 'call' ? 1 : 2);
  if (id === 'walk') {
    setBeat(s.parts[0], 1);
    s.parts[0].harmony = { chords: [...s.parts[1].harmony.chords], bass: false };
  }
  return s;
}
export function studyWork(course: Course, source?: Song, bar?: number, reviewOf?: string): Work {
  const plan = planFor(course);
  const blank = newSong(-1);
  const s = source?.meter ? changeMeter(blank, source.meter)! : blank;
  const size = barGrid(s.meter).steps;
  s.mood = plan.cover;
  s.name = (reviewOf ? '혼자 해 보기 · ' : '') + plan.title;
  const p = s.parts[0];
  if (source) {
    s.bpm = source.bpm;
    if (bar === undefined) {
      s.parts = structuredClone(source.parts);
      if (source.themes) s.themes = structuredClone(source.themes);
      s.name = (source.name.slice(0, 48) + ' · 연습').trim();
    } else {
      const position = barPosition(source, bar)!;
      const original = source.parts[position.idx];
      copyPhrase(original, p, position.bar * size, 0, size);
      p.instrument = original.instrument;
      if (course === 'walk') repeatPhrase(p, 0);
    }
  } else if (course === 'walk') {
    melody(p, reviewOf ? [60, 64, 62, 67] : [64, 67, 69, 67], [0, 4, 6, 8], 2);
    repeatPhrase(p, 0);
    setBeat(p, 1);
    if (reviewOf) {
      p.harmony = { chords: ['Am', 'C', 'G', 'C'], bass: true };
      s.parts.push(structuredClone(p));
    }
  } else if (reviewOf && course === 'call') {
    melody(p, [67, 64, 62], [0, 6, 8]);
    copyPhrase(p, p, 0, 32, 16);
  }
  const step = reviewOf && course === 'call' ? 3 : reviewOf && course === 'walk' ? 4 : 0;
  return {
    song: s,
    part: 0,
    stage: plan.steps[step].stage,
    free: true,
    versions: [],
    study: { course, step, bar: 0, helped: [], reviewOf },
  };
}
export function reviewDue(study: Study, now = Date.now()) {
  if (!study.completedAt || study.reviewOf || (study.review ?? 0) >= 2) return false;
  const days = study.review ? 7 : 1;
  return now - study.completedAt >= days * 86400000;
}

export function reviewPrompt(study: Study) {
  if (!study.review) return planFor(study.course).review;
  return {
    call: '같은 말을 두 가지 표정으로 불러 보세요. 음높이와 리듬을 그대로 두고 힘을 주는 자리만 바꿔요.',
    walk: '급하게 걷던 사람이 걸음을 늦춰요. 빠르기는 그대로 두고 두 구간의 차이를 만들어 보세요.',
    scene: '조용히 시작해 가장 밝은 순간을 지나 다시 처음 가락으로 돌아오는 곡을 만들어 보세요.',
  }[study.course];
}
export function reviewWork(study: Study, id: string) {
  const result = studyWork(study.course, undefined, undefined, id);
  const next = result.study!;
  next.independentTask = reviewPrompt(study);
  if (study.review) {
    result.song.bpm = 108;
    if (study.course === 'call') {
      const p = result.song.parts[0];
      p.melody.fill(null);
      melody(p, [60, 64, 67, 64], [0, 3, 6, 8], 2);
      repeatPhrase(p, 0);
      next.step = planFor('call').steps.findIndex((s) => s.topic === 'accent');
    }
    if (study.course === 'walk') {
      result.stage = 1;
      next.step = 0;
      result.song.parts.forEach((p) => setBeat(p, 2));
    }
  }
  return result;
}

export function examplePair(topic: Topic) {
  const a = newSong(-1),
    p = a.parts[0];
  let size = 16;
  switch (topic) {
    case 'accent': {
      const source = parseSong(accent).parts[0];
      copyPhrase(source, p, 16, 0, 16);
      p.drums.hat = source.drums.hat;
      p.volumes = source.volumes;
      break;
    }
    case 'pulse':
      melody(p, [64, 64, 64, 64], [0, 4, 8, 12], 2);
      break;
    case 'motif':
      melody(p, [64, 64, 64], [0, 4, 8]);
      break;
    case 'answer':
      copyPhrase(parseSong(lantern).parts[0], p, 0, 0, 32);
      size = 32;
      break;
    case 'chord':
      melody(p, [64, 64], [0, 8], 7);
      p.harmony.chords[0] = 'C';
      break;
    case 'bass':
      p.harmony.chords = ['C', 'Am', null, null];
      size = 32;
      break;
    case 'sync':
    case 'divide':
      setBeat(p, 1);
      break;
    default:
      melody(p, [64, 67, 69, 67], [0, 4, 8, 12]);
      if (topic === 'space' || topic === 'balance' || topic === 'contrast') setBeat(p, 2);
      if (topic === 'vary' || topic === 'contrast' || topic === 'space') {
        copyPhrase(p, p, 0, 16, 16);
        size = 32;
      }
      if (topic === 'ending') p.lengths[12] = 1;
  }
  const b = structuredClone(a),
    q = b.parts[0];
  switch (topic) {
    case 'pulse':
      q.melody[4] = null;
      q.melody[6] = 64;
      q.lengths[6] = 2;
      q.melody[12] = null;
      break;
    case 'motif':
      q.melody[4] = 67;
      break;
    case 'accent':
      copyPhrase(parseSong(accent).parts[0], q, 32, 0, 16);
      break;
    case 'answer':
      q.melody[lastNote(q, 1)] = 60;
      break;
    case 'divide':
      for (let i = 2; i < 16; i += 4) q.drums.hat[i] = true;
      break;
    case 'sync':
      q.drums.kick[8] = false;
      q.drums.kick[6] = true;
      break;
    case 'chord':
      q.harmony.chords[0] = 'Am';
      break;
    case 'bass':
      q.harmony.bass = true;
      break;
    case 'contrast':
      q.drums.hat.fill(false, 16, 32);
      break;
    case 'range':
      q.melody[8] = 72;
      break;
    case 'vary':
      q.melody[28] = 60;
      break;
    case 'space':
      q.melody[12] = null;
      Object.values(q.drums).forEach((r) => r.fill(false, 12, 16));
      break;
    case 'ending':
      q.lengths[12] = 4;
      break;
    case 'balance':
      q.drums.hat.fill(false);
      break;
    case 'finish':
      q.instrument = 'bell';
      break;
  }
  return { a, b, size };
}

export function describeChange(before: Part, after: Part, bar: number, beats = [0, 4, 8, 12]) {
  const size = partBarSteps(after);
  const start = bar * size;
  for (let t = start; t < start + size; t++) {
    const pos = t - start + 1 + '칸';
    const n = after.melody[t],
      was = before.melody[t];
    if (was !== n)
      return (
        pos +
        (n === null
          ? '을 비웠어요.'
          : was === null
            ? '에 음을 놓았어요.'
            : n > was
              ? '의 음을 높였어요.'
              : '의 음을 낮췄어요.')
      );
    if (n !== null && before.strengths[t] !== after.strengths[t]) {
      const step = t - start;
      const nextBeat = beats.findIndex((beatStart) => beatStart > step);
      const beat = nextBeat < 0 ? beats.length - 1 : nextBeat - 1;
      const beatSize = (beats[beat + 1] ?? size) - beats[beat];
      const intoBeat = step - beats[beat];
      const timing =
        intoBeat === 0
          ? beat + 1 + '박'
          : intoBeat * 2 === beatSize
            ? beat + 1 + '박에서 반 박 뒤'
            : pos;
      return (
        timing +
        '의 세기가 ' +
        before.strengths[t] +
        '에서 ' +
        after.strengths[t] +
        '로 바뀌었어요. 음 위치는 그대로예요.'
      );
    }
    if (n !== null && melodyDuration(before, t) !== melodyDuration(after, t))
      return pos + ' 음이 ' + melodyDuration(after, t) + '칸 동안 울려요.';
  }
  if (after.harmony.chords[bar] !== before.harmony.chords[bar])
    return bar + 1 + '마디의 반주를 ' + (after.harmony.chords[bar] ?? '쉼') + '으로 바꿨어요.';
  if (after.harmony.bass !== before.harmony.bass)
    return after.harmony.bass ? '이 구간에 베이스를 더했어요.' : '이 구간의 베이스를 껐어요.';
  for (const id of ['kick', 'snare', 'hat'] as const) {
    const diff = after.drums[id]
      .slice(start, start + size)
      .findIndex((v, i) => before.drums[id][start + i] !== v);
    if (diff >= 0)
      return (
        diff +
        1 +
        '칸의 ' +
        { kick: '쿵', snare: '짝', hat: '칫' }[id] +
        ' 소리를 ' +
        (after.drums[id][start + diff] ? '더했어요.' : '뺐어요.')
      );
  }
  return '';
}
