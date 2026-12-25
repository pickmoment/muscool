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
  maxSongBars,
  partStartBar,
  songBars,
  type Song,
  type Part,
} from './song';
import lantern from '../../docs/examples/lantern.muscool.json';
import accent from '../../docs/examples/accent.muscool.json';
import windowSeat from '../../docs/examples/window-seat.muscool.json';
import { audibleLayers } from './sounding';

export const windowChoices = [
  { label: '가락', from: 5, to: 6, options: ['미–파–미–레', '솔–솔–솔–미'] },
  { label: '화음과 자동 베이스', from: 9, to: 11, options: ['C', 'Am'] },
  { label: '후렴 직전', from: 15, to: 18, options: ['드럼 유지', '드럼 쉬기'] },
  { label: '끝음', from: 30, to: 32, options: ['레', '도'] },
];

// Choices affect the arrangement only. The theme library keeps the source motif.
export function windowSong(choices: readonly boolean[] = []) {
  const s = parseSong(windowSeat);
  const [, theme, reply, , ending] = s.parts;
  if (choices[0]) melody(theme, [67, 67, 67, 64], [0, 4, 8, 12], 4);
  if (choices[1]) theme.harmony.chords[5] = 'Am';
  if (choices[2]) Object.values(reply.drums).forEach((row) => row.fill(false, 48));
  if (choices[3]) ending.melody[112] = 60;
  s.name = '창가 자리 · ' + windowChoices.map((_, i) => (choices[i] ? 'B' : 'A')).join('');
  return s;
}

export type Intention = { scene: string; bars: number; lead: string };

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
  intention?: Intention;
  draft?: Song;
  listener?: string;
  reflection?: string;
  exercise?: boolean;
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
  if (id === 'window') return windowSong();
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
  if (course === 'window' && !source && !reviewOf) return windowWork();
  const plan = planFor(course);
  const blank = newSong(-1);
  const s = source?.meter ? changeMeter(blank, source.meter)! : blank;
  const size = barGrid(s.meter).steps;
  s.mood = plan.cover;
  s.name = (reviewOf ? '혼자 해 보기 · ' : '') + plan.title;
  const p = s.parts[0];
  if (source) {
    s.bpm = source.bpm;
    if (source.tonic !== undefined) s.tonic = source.tonic;
    if (source.minor !== undefined) s.minor = source.minor;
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
export function windowWork(choices: readonly boolean[] = [], leaveGap = true): Work {
  const s = windowSong(choices);
  if (leaveGap) {
    const reply = s.parts[2];
    reply.melody.fill(null, 0, 48);
    reply.lengths.fill(1, 0, 48);
    reply.strengths.fill(80, 0, 48);
  }
  const work = studyWork('window', s);
  work.part = 1;
  work.study!.exercise = true;
  return work;
}

export function independentWork(intention: Intention): Work {
  if (!Number.isInteger(intention.bars) || intention.bars < 1 || intention.bars > maxSongBars)
    throw Error('곡 길이를 확인하세요.');
  const work = studyWork('solo');
  work.song = newSong(-1, intention.bars);
  work.song.name = intention.scene.trim().slice(0, 60) || '독립 작곡';
  work.study!.intention = { ...intention };
  return work;
}

export function windowFocus(song: Song, topic: Topic) {
  const n = songBars(song);
  const targets: Partial<Record<Topic, number>> = { motif: 5, answer: 13, contrast: 16, vary: 25 };
  const target = targets[topic];
  return target &&
    n === 32 &&
    song.parts.length === 5 &&
    [0, 4, 12, 16, 24].every(
      (start, i) =>
        partStartBar(song, i) === start && song.parts[i].role === windowSeat.parts[i].role,
    )
    ? target - 1
    : undefined;
}

export function listeningCheck(song: Song, study: Pick<Study, 'exercise' | 'intention'>) {
  const bars = song.parts.flatMap((_, i) => audibleLayers(song, i));
  const quiet = bars.flatMap((layers, i) => (layers.size ? [] : [i + 1]));
  const notes: string[] = [];
  if (quiet.length)
    notes.push(
      '소리가 없는 마디가 있어요. ' +
        quiet.slice(0, 5).join('·') +
        '마디' +
        (quiet.length > 5 ? ' 외 ' + (quiet.length - 5) + '곳' : '') +
        '이 의도한 쉼인지 들어보세요.',
    );
  if (study.exercise && windowFocus(song, 'answer') !== undefined) {
    if (bars.slice(12, 15).some((b) => b.has('melody')))
      notes.push('13~15마디에 응답 가락이 있어요. 5마디와 같은 단서가 들리나요?');
    else notes.push('13~15마디에 가락이 없어요. 직접 만든 응답을 넣거나 쉼을 남겨도 좋아요.');
    const drums = ['kick', 'hat', 'snare'] as const;
    notes.push(
      drums.some((d) => bars[15].has(d))
        ? '16마디에서 드럼이 이어져요. 17마디의 시작이 드러나나요?'
        : '16마디의 드럼이 쉬어요. 이번에는 드럼을 두고도 대비를 만들 수 있나요?',
    );
  }
  if (study.intention) {
    const { bars: planned, lead } = study.intention;
    if (planned !== bars.length)
      notes.push('처음 정한 ' + planned + '마디에서 ' + bars.length + '마디가 됐어요.');
    const count = bars.filter((layers) =>
      lead === '드럼'
        ? layers.has('kick') || layers.has('snare') || layers.has('hat')
        : layers.has(lead === '멜로디' ? 'melody' : lead === '베이스' ? 'bass' : 'chords'),
    ).length;
    notes.push(
      '중심 파트인 ' +
        lead +
        ' 소리가 ' +
        count +
        '마디에서 나요. 기억시키고 싶은 곳에서도 들리나요?',
    );
  }
  return notes;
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
    window:
      '다른 리듬으로 시작해 두 장면의 대비를 만들고 첫 리듬을 다시 들려주세요. 어디에서 돌아오는지 들어 보세요.',
    solo: '지난 곡과 다른 파트를 중심으로 짧은 곡을 만들어 보세요. 의도한 변화가 들리는 곳을 다른 사람이 짚을 수 있나요?',
  }[study.course];
}
export function reviewWork(study: Study, id: string) {
  const result = studyWork(study.course, undefined, undefined, id);
  const next = result.study!;
  next.independentTask = reviewPrompt(study);
  if (study.course === 'window') {
    next.step = 1;
    result.stage = 2;
    const p = result.song.parts[0];
    melody(p, study.review ? [67, 64, 62] : [60, 62, 65], study.review ? [0, 3, 8] : [0, 6, 10]);
    result.song.parts.push(
      { ...newSong(-1).parts[0], role: '응답' },
      { ...newSong(-1).parts[0], role: '마무리' },
    );
  }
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
