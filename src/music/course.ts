import { lessonExample } from '../content/examples';
import type { Lesson } from '../content/lessons';
import type { Work } from '../storage/database';
import { arrange, fromLesson, lastNote, newSong, repeatPhrase, songBars } from './song';
import type { Part, Song } from './song';
import { CHORDS } from './chords';
import { solfege, pitchName } from './pitches';
import { tasks } from '../content/workshop';
import { audibleRange } from './sounding';
import { sounds } from '../audio/score';

export function startCourse(lesson: Lesson): Work {
  // A blank first bar for beginners, playable material for a direct entry later on.
  const song = lesson.id === 'pulse' ? newSong(-1) : fromLesson(lessonExample(lesson.id, 'a'));
  if (lesson.id === 'sections') song.parts = [song.parts[0]];
  song.name = '배우기 · 나의 첫 곡';
  return { song, course: {}, versions: [], stage: 0, part: 0, free: true };
}

// Hear a change in context. An empty second section may not have been added yet.
function practiceRange(lesson: Lesson, song: Song, bar: number) {
  const bars = Math.min(lesson.bars, songBars(song));
  const from = Math.floor(bar / bars) * bars;
  return {
    start: from * 16,
    end: (from + bars) * 16,
    label: bars === 1 ? `${from + 1}마디` : `${from + 1}–${from + bars}마디`,
  };
}

// Describe the learner's material, not how close it is to the example.
export function observation(id: string, song: Song, bar: number): string {
  const p = song.parts[Math.floor(bar / 4)];
  const local = bar % 4;
  const start = local * 16;
  const hits = (row: boolean[]) => row.slice(start, start + 16).flatMap((on, i) => (on ? [i] : []));
  const melody = p.melody.slice(start, start + 16).filter((n) => n !== null);
  const name = (midi: number) => solfege[midi % 12] + '(' + pitchName(midi) + ')';
  const first = melody[0];
  const last = melody.at(-1);
  const chord = p.harmony.chords[local];
  const { kick, hat, snare } = p.drums;
  switch (id) {
    case 'pulse': {
      const silent = [0, 4, 8, 12].flatMap((i, n) => (kick[start + i] ? [] : [n + 1]));
      return silent.length
        ? `${silent.join('·')}박의 첫 칸에 쿵이 없어요. 그 자리도 발로 짚어 보세요.`
        : '네 박 모두 첫 칸에 쿵이 있어요. 한 번씩 건너뛰어도 발은 그대로 짚어 보세요.';
    }
    case 'tempo':
      return `${song.bpm} BPM에서 한 박은 약 ${(60 / song.bpm).toFixed(2)}초, 한 마디는 약 ${(240 / song.bpm).toFixed(2)}초예요.`;
    case 'subdivision':
    case 'space':
      return `칫 ${hits(hat).length}번 중 ${hits(hat).filter((i) => i % 4 === 2).length}번은 박의 한가운데에 있어요. 쿵은 ${hits(kick).length}번이에요.`;
    case 'backbeat':
      return snare[start + 4] && snare[start + 12]
        ? '2박과 4박의 시작에 모두 짝이 있어요. 이 두 자리에 맞춰 손뼉을 쳐 보세요.'
        : '2박과 4박의 시작은 5칸과 13칸이에요. 짝이 어디에 들어갔나요?';
    case 'syncopation':
      return kick[start + 6] && !kick[start + 8]
        ? '7칸에 쿵이 있고 9칸은 비었어요. 셋째 박을 반 박 앞서 울리는 쿵을 찾아보세요.'
        : '7칸은 셋째 박의 반 박 전, 9칸은 셋째 박의 시작이에요.';
    case 'rhythm-variation': {
      const pair = local < 2 ? 0 : 32;
      const diff = kick
        .slice(pair, pair + 16)
        .flatMap((on, i) => (on !== kick[pair + 16 + i] ? [i + 1] : []));
      return diff.length
        ? `두 마디에서 쿵이 서로 다른 자리는 ${diff.join('·')}칸이에요.`
        : '두 마디에서 쿵을 놓은 자리가 똑같아요.';
    }
    case 'rhythm-layers':
      return `한 마디에 쿵 ${hits(kick).length}번, 짝 ${hits(snare).length}번, 칫 ${hits(hat).length}번이에요. 어떤 소리를 따라 박을 세게 되나요?`;
    case 'contour':
    case 'steps-leaps': {
      if (melody.length < 2)
        return '두 음 이상 놓으면 옆 음까지의 거리를 반음 단위로 볼 수 있어요.';
      const intervals = melody.slice(1).map((n, i) => n - melody[i]);
      return `${name(first)}에서 출발해요. 반음 단위로 ${intervals.map((n) => (n === 0 ? '제자리' : (n > 0 ? '↑' : '↓') + Math.abs(n))).join(' → ')}만큼 움직여요.`;
    }
    case 'motif':
    case 'question-answer':
    case 'repetition-contrast': {
      const pair = local < 2 ? 0 : 2;
      const endings = [pair, pair + 1]
        .map((b) => p.melody[lastNote(p, b)])
        .filter((n) => n != null);
      if (endings.length < 2)
        return '두 마디에 각각 음을 놓고 끝음이 어떻게 이어지는지 들어 보세요.';
      return `두 마디의 끝음은 ${endings.map(name).join(' → ')}예요. 같은 리듬으로 부르면 어떤 차이가 나나요?`;
    }
    case 'home':
      return last === undefined
        ? '이 마디에 끝음을 놓아 보세요.'
        : `마지막 음은 ${name(last)}예요. ${last % 12 === (song.tonic ?? 0) ? '으뜸음으로 돌아온 느낌이 있나요?' : '으뜸음까지 이어 불러 보세요.'}`;
    case 'chord-tones':
      if (!melody.length)
        return '멜로디 탭에 음을 놓으면 화음과 일치하는 음의 개수를 볼 수 있어요.';
      if (!chord) return '멜로디만 듣고 반주를 붙여 볼까요? 첫 코드로 C를 골라 보세요.';
      return `이 마디의 멜로디 ${melody.length}음 중 ${melody.filter((n) => CHORDS[chord].notes.some((c) => c % 12 === n % 12)).length}음이 ${chord}의 구성음과 일치해요.`;
    case 'major-minor':
      if (chord === 'C' || chord === 'Cm')
        return `도에서 ${chord === 'C' ? '미까지 반음 4개' : '미♭까지 반음 3개'}예요. 다른 두 음인 도와 솔은 두 화음에 모두 들어가요.`;
      return 'C와 Cm을 번갈아 고르며 가운데 음을 따라 불러 보세요.';
    case 'chord-progression':
      return `지금 구간은 ${p.harmony.chords.map((c) => c ?? '쉼').join(' → ')} 순서예요. 마지막 화음에서 처음으로 이어 불러 보세요.`;
    case 'bass-role':
      if (!p.harmony.chords.some(Boolean))
        return '먼저 코드를 고르면 자동 베이스가 따라갈 근음을 볼 수 있어요.';
      return `이 구간의 근음은 ${p.harmony.chords.map((c) => (c ? name(CHORDS[c].root) : '쉼')).join(' → ')} 순서예요.`;
    case 'sections': {
      const [a, b] = song.parts;
      if (!b) return 'A구간의 네 마디를 복사해 뒤에 이어 볼까요?';
      const different = a.melody.findIndex((n, i) => n !== b.melody[i]);
      return different < 0
        ? '두 구간에서 멜로디의 음높이와 시작 위치가 같아요. 뒤쪽의 한 음을 바꿔 보세요.'
        : `두 구간의 가락은 ${5 + Math.floor(different / 16)}마디 ${(different % 16) + 1}칸에서 처음 다른 음을 내거나 쉬어요.`;
    }
    case 'intro-ending': {
      const final = song.parts.at(-1)!;
      const count = (part: Part, start: number) =>
        Object.values(part.drums).reduce(
          (total, row) => total + row.slice(start, start + 16).filter(Boolean).length,
          0,
        );
      return `드럼을 첫 마디에는 ${count(song.parts[0], 0)}번, 마지막 마디에는 ${count(final, 48)}번 놓았어요. 어느 쪽이 더 가벼운가요?`;
    }
    case 'timbre':
      return first === undefined
        ? '이 마디에 멜로디를 먼저 놓거나 가락이 있는 마디로 옮겨 보세요.'
        : `첫 음 ${name(first)}에서 들리는 높은 울림에 집중해 보세요.`;
    case 'balance':
      return `칫은 한 마디에 ${hits(hat).length}번, 드럼 음량은 ${Math.round(p.volumes.drums * 100)}%예요. 한 가지만 바꿔 보세요.`;
    case 'part-roles':
      return `이 마디에 멜로디 ${melody.length}음과 드럼 ${hits(kick).length + hits(snare).length + hits(hat).length}번을 놓았어요. 따라 부르기 쉬운 가락인가요?`;
    case 'complete-piece': {
      const final = song.parts.at(-1)!;
      const ending = final.melody[lastNote(final)];
      return `마지막 마디의 코드는 ${final.harmony.chords[3] ?? '쉼'}, 멜로디 끝음은 ${ending ? name(ending) : '없음'}이에요. 여기서 끝낼까요, 한 번 더 이어갈까요?`;
    }
    default:
      return '';
  }
}

export function comparePractice(lesson: Lesson, before: Song, song: Song, bar: number) {
  const range = practiceRange(lesson, song, bar);
  const { start, end } = range;
  const originalEnd = Math.min(end, songBars(before) * 16);
  const hasBefore = audibleRange(before, start, originalEnd);
  const hasAfter = audibleRange(song, start, end);
  let changed = originalEnd !== end || before.bpm !== song.bpm;
  for (let step = start; !changed && step < end; step++) {
    const a = sounds(before, step, false, undefined, step === start);
    const b = sounds(song, step, false, undefined, step === start);
    changed = JSON.stringify(a) !== JSON.stringify(b);
  }
  return { ...range, originalEnd, hasBefore, hasAfter, changed };
}

export function heardPractice(work: Work, id: string, start: number, end: number) {
  const entry = work.course?.[id];
  if (!entry || entry.heard || start > entry.bar * 16 || end < (entry.bar + 1) * 16) return work;
  if (id === 'complete-piece' && (start !== 0 || end !== songBars(work.song) * 16)) return work;
  if (!audibleRange(work.song, start, end)) return work;
  return { ...work, course: { ...work.course, [id]: { ...entry, heard: true } } };
}

export function repeatBar(part: Part, bar: number, melody: boolean) {
  if (melody) return repeatPhrase(part, bar);
  for (const row of Object.values(part.drums)) {
    const pattern = row.slice(bar * 16, bar * 16 + 16);
    for (let i = 0; i < row.length; i++) row[i] = pattern[i % 16];
  }
}

export function addSection(song: Song, vary: boolean) {
  if (song.parts.length !== 1) return;
  const first = song.parts[0];
  song.parts.push(vary ? arrange(first, '응답') : structuredClone(first));
}

// Track the skill being practised without grading the learner's musical choices.
function practised(id: string, before: Song, after: Song, bar: number) {
  const index = Math.floor(bar / 4);
  const a = before.parts[index],
    b = after.parts[index];
  if (!a) return id === 'sections';
  const changed = (x: unknown, y: unknown) => JSON.stringify(x) !== JSON.stringify(y);
  switch (id) {
    case 'tempo':
      return before.bpm !== after.bpm;
    case 'pulse':
    case 'syncopation':
    case 'rhythm-variation':
      return changed(a.drums.kick, b.drums.kick);
    case 'subdivision':
    case 'space':
      return changed(a.drums.hat, b.drums.hat);
    case 'backbeat':
      return changed(a.drums.snare, b.drums.snare);
    case 'bass-role':
      return a.harmony.bass !== b.harmony.bass;
    case 'sections':
      return index > 0 && changed(a.melody, b.melody);
    case 'intro-ending':
      return changed(a.drums, b.drums) || changed(a.harmony, b.harmony);
    case 'timbre':
      return a.instrument !== b.instrument;
    case 'balance':
      return changed(a.volumes, b.volumes) || changed(a.drums.hat, b.drums.hat);
    case 'complete-piece':
      return (
        bar === 7 &&
        (changed(a.melody.slice(48), b.melody.slice(48)) ||
          changed(a.lengths.slice(48), b.lengths.slice(48)) ||
          a.harmony.chords[3] !== b.harmony.chords[3])
      );
    default:
      if (tasks[id].panel === '멜로디')
        return changed(a.melody, b.melody) || changed(a.lengths, b.lengths);
      if (tasks[id].panel === '반주') return changed(a.harmony.chords, b.harmony.chords);
      return changed(a.drums, b.drums);
  }
}

export function editCourse(
  work: Work,
  id: string,
  bar: number,
  edit: (song: Song, part: Part) => void,
) {
  const song = structuredClone(work.song);
  edit(song, song.parts[Math.floor(bar / 4)]);
  if (JSON.stringify(song) === JSON.stringify(work.song)) return work;
  song.updatedAt = Date.now();
  song.finished = false;
  const course = { ...work.course };
  if (course['complete-piece']?.heard)
    course['complete-piece'] = { ...course['complete-piece'], heard: false };
  if (practised(id, work.song, song, bar)) course[id] = { bar, heard: false };
  else if (course[id]) course[id] = { ...course[id], heard: false };
  return { ...work, song, course };
}

export function audibleBar(song: Song, bar: number) {
  return audibleRange(song, bar * 16, (bar + 1) * 16);
}

export function milestone(id: string, song: Song): string {
  const p = song.parts[0];
  if (id === 'rhythm-layers' && !p.volumes.drums)
    return '소리 탭에서 첫 구간의 드럼 음량을 올려주세요.';
  if (
    id === 'rhythm-layers' &&
    ![0, 1, 2, 3].every(
      (b) =>
        p.volumes.drums &&
        Object.values(p.drums).some((row) => row.slice(b * 16, b * 16 + 16).some(Boolean)),
    )
  )
    return '첫 구간 네 마디에 각각 드럼을 넣어주세요.';
  if (id === 'space' && !Object.values(p.drums).some((row) => row.slice(0, 16).some(Boolean)))
    return '첫 마디에 드럼 소리를 남겨주세요.';
  if (
    id === 'timbre' &&
    !song.parts.some((part) => part.volumes.melody && part.melody.some(Boolean))
  )
    return '멜로디에 음을 넣고 소리 탭에서 멜로디 음량을 확인해 주세요.';
  if (id === 'home' && !p.melody.some(Boolean)) return '첫 구간에 멜로디를 넣어주세요.';
  if (
    id === 'bass-role' &&
    !song.parts.some(
      (part) => part.harmony.bass && part.harmony.chords.some(Boolean) && part.volumes.bass,
    )
  )
    return '반주에서 코드와 자동 베이스를 넣고 소리 탭에서 베이스 음량을 확인해 주세요.';
  if (['sections', 'intro-ending', 'complete-piece'].includes(id) && song.parts.length < 2)
    return '구성에서 두 번째 구간을 더해주세요.';
  if (
    id === 'complete-piece' &&
    !song.parts.every((_, i) => [0, 1, 2, 3].some((b) => audibleBar(song, i * 4 + b)))
  )
    return '각 구간에 들리는 소리를 하나 이상 넣어주세요.';
  return '';
}

export function finishCourse(work: Work, title: string): Work {
  const song = { ...work.song, name: title.trim(), finished: true, updatedAt: Date.now() };
  return { ...work, song, stage: 3, versions: [song, ...work.versions].slice(0, 10) };
}
