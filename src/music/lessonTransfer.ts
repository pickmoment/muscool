import type { Lesson } from '../content/lessons';
import type { Panel } from '../content/workshop';
import type { Work } from '../storage/database';
import { barPosition, isTheme, partBars, type Song } from './song';
import { isDefaultMeter } from './meter';

// A course uses one or two four-bar phrases. Keep project and free-editor works
// with their own editors, including older course copies edited in a new meter.
export function isCourseWork({ course, study, song }: Work): boolean {
  return (
    !!course &&
    !study &&
    !song.themes &&
    isDefaultMeter(song.meter) &&
    song.parts.length >= 1 &&
    song.parts.length <= 2 &&
    song.parts.every(
      (p) =>
        partBars(p) === 4 &&
        !p.bassline &&
        !p.harmony.patterns &&
        !p.harmony.secondChords &&
        !p.harmony.connected &&
        !p.dynamics &&
        !p.orchestra &&
        !p.texture &&
        !p.dropout &&
        p.energy === undefined,
    )
  );
}

export type PracticeLocation = { bar: number; panel: Panel };

// Keep the practice song and its milestones independent of free edits.
export function studioCopy(source: Song, lesson: Lesson, location?: PracticeLocation): Work {
  const defaultStage = ['tempo', 'part-roles', 'balance', 'complete-piece'].includes(lesson.id)
    ? 3
    : [
          'pulse',
          'subdivision',
          'backbeat',
          'syncopation',
          'contour',
          'chord-tones',
          'major-minor',
        ].includes(lesson.id)
      ? 0
      : 2;
  const position = location && barPosition(source, location.bar);
  const panel = location?.panel;
  const editorSection =
    !!position &&
    (panel === '리듬' || panel === '멜로디' || panel === '반주') &&
    (defaultStage >= 2 || !isTheme(source.parts[position.idx]));
  const stage = panel === '소리' ? 3 : editorSection || panel === '구성' ? 2 : defaultStage;
  const editorTab =
    panel === '반주' || (!panel && lesson.category === 'harmony')
      ? '화음'
      : panel === '리듬' || (!panel && lesson.category === 'rhythm' && lesson.id !== 'syncopation')
        ? '리듬'
        : '멜로디';
  return {
    song: {
      ...structuredClone(source),
      id: crypto.randomUUID(),
      updatedAt: Date.now(),
      name: (lesson.title + ' · ' + source.name).slice(0, 60),
      finished: false,
    },
    stage,
    part: position ? position.idx : 0,
    ...(position && { editorBar: position.bar }),
    ...(editorSection && { editorSection }),
    free: true,
    versions: [],
    editorTab,
  };
}
