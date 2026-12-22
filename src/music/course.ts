import { lessonExample } from '../content/examples';
import type { Lesson } from '../content/lessons';
import type { Work } from '../storage/database';
import { arrange, fromLesson, newSong, repeatPhrase, songBars } from './song';
import type { Part, Song } from './song';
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
      return changed(a.drums.kick, b.drums.kick);
    case 'syncopation':
      return changed(a.drums.kick, b.drums.kick) || changed(a.drums.snare, b.drums.snare);
    case 'subdivision':
      return changed(a.drums.hat, b.drums.hat);
    case 'backbeat':
      return changed(a.drums.snare, b.drums.snare);
    case 'bass-role':
      return (
        a.harmony.bass !== b.harmony.bass ||
        (b.harmony.bass && changed(a.harmony.chords, b.harmony.chords))
      );
    case 'sections':
      return (
        after.parts.length === 2 &&
        (before.parts.length === 1 ||
          changed(a.melody, b.melody) ||
          changed(a.lengths, b.lengths) ||
          changed(a.drums, b.drums) ||
          changed(a.harmony, b.harmony))
      );
    case 'intro-ending': {
      if (bar !== 0 && bar !== 7) return false;
      const start = (bar % 4) * 16;
      const edge = (p: Part) => [
        p.harmony.chords[bar % 4],
        p.melody.slice(start, start + 16),
        p.lengths.slice(start, start + 16),
        ...Object.values(p.drums).map((row) => row.slice(start, start + 16)),
      ];
      return changed(edge(a), edge(b));
    }
    case 'timbre':
      return a.instrument !== b.instrument;
    case 'balance':
      return (
        a.volumes.bass !== b.volumes.bass ||
        a.volumes.chords !== b.volumes.chords ||
        a.volumes.drums !== b.volumes.drums ||
        changed(a.drums, b.drums) ||
        changed(a.harmony, b.harmony)
      );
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
