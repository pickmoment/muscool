import { lessonExample } from '../content/examples';
import type { Lesson } from '../content/lessons';
import type { Work } from '../storage/database';
import { arrange, fromLesson, newSong, repeatPhrase } from './song';
import type { Part, Song } from './song';
import { tasks } from '../content/workshop';
import { sounds } from '../audio/score';

export function startCourse(lesson: Lesson): Work {
  // A blank first bar for beginners, playable material for a direct entry later on.
  const song = lesson.id === 'pulse' ? newSong(-1) : fromLesson(lessonExample(lesson.id, 'a'));
  song.name = '배우기 · 나의 첫 곡';
  return { song, course: {}, versions: [], stage: 0, part: 0, free: true };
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
      return changed(a.melody, b.melody) || changed(a.harmony.chords, b.harmony.chords);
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
  for (let i = 0; i < 16; i++) if (sounds(song, bar * 16 + i).length) return true;
  return false;
}

export function milestone(id: string, song: Song): string {
  const p = song.parts[0];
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
  if (id === 'timbre' && !song.parts.some((part) => part.melody.some(Boolean)))
    return '음색을 들어볼 멜로디를 넣어주세요.';
  if (id === 'home' && !p.melody.some(Boolean)) return '첫 구간에 멜로디를 넣어주세요.';
  if (id === 'bass-role' && !(p.harmony.bass && p.harmony.chords.some(Boolean)))
    return '첫 구간에 코드를 넣고 베이스를 켜주세요.';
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
