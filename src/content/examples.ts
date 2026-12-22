import { createProject } from '../music/model';
import type { DrumId, Project } from '../music/model';
import { createArrangement, getSection, updateSection } from '../music/arrangement';
import { isolatedKickGain, type PlaybackRange } from '../audio/engine';
import type { Lesson } from './lessons';

export type ExampleVariant = 'a' | 'b';
function emptyExample() {
  const p = createProject('작은 수업의 실험 재료');
  Object.values(p.drums).forEach((row) => row.fill(false));
  p.bpm = 90;
  return p;
}
function drums(p: Project, rows: Partial<Record<DrumId, number[]>>) {
  for (let bar = 0; bar < 4; bar++)
    for (const [id, steps] of Object.entries(rows))
      steps.forEach((step) => {
        p.drums[id as DrumId][bar * 16 + step] = true;
      });
  return p;
}
function melody(p: Project, bars: number[][]) {
  for (let bar = 0; bar < 4; bar++)
    bars[bar % bars.length].forEach((midi, i) => {
      p.melody[bar * 16 + i * 4] = midi;
    });
  return p;
}
function beat() {
  return drums(emptyExample(), { kick: [0, 8], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14] });
}
function song() {
  const p = melody(beat(), [[60, 64, 67, 64]]);
  p.harmony = { chords: ['C', 'G', 'C', 'G'], bass: true };
  return p;
}
function arranged() {
  let p = createArrangement(song());
  const b = getSection(p, 'B');
  for (let bar = 0; bar < 4; bar++)
    [67, 69, 67, 60].forEach((n, i) => {
      b.melody[bar * 16 + i * 4] = n;
    });
  p = updateSection(p, 'B', b);
  return p;
}
export function lessonExample(id: string, variant: ExampleVariant): Project {
  const changed = variant === 'b';
  const p = emptyExample();
  switch (id) {
    case 'pulse':
      return drums(p, { kick: changed ? [0, 8] : [0, 4, 8, 12] });
    case 'tempo':
      p.bpm = changed ? 108 : 72;
      return drums(p, { kick: [0, 4, 8, 12] });
    case 'subdivision':
      return drums(p, { kick: [0, 8], hat: changed ? [0, 2, 4, 6, 8, 10, 12, 14] : [0, 4, 8, 12] });
    case 'space':
      return drums(p, {
        kick: [0, 8],
        snare: [4, 12],
        hat: Array.from({ length: changed ? 8 : 16 }, (_, i) => i * (changed ? 2 : 1)),
      });
    case 'backbeat':
      return drums(p, { kick: [0, 8], snare: changed ? [4, 12] : [] });
    case 'syncopation':
      return drums(p, {
        kick: changed ? [0, 6] : [0, 8],
        snare: [4, 12],
        hat: [0, 2, 4, 6, 8, 10, 12, 14],
      });
    case 'rhythm-variation': {
      const result = beat();
      if (changed) {
        result.drums.kick[30] = true;
        result.drums.kick[62] = true;
      }
      return result;
    }
    case 'rhythm-layers':
      return drums(p, {
        kick: [0, 8],
        snare: [4, 12],
        hat: changed ? [0, 2, 4, 6, 8, 10, 12, 14] : [],
      });
    case 'contour':
      return melody(p, [changed ? [72, 67, 64, 60] : [60, 64, 67, 72]]);
    case 'steps-leaps':
      return melody(p, [changed ? [60, 67, 60, 72] : [60, 62, 64, 62]]);
    case 'motif':
      return melody(p, [
        [60, 64, 67, 64],
        [60, 64, 67, changed ? 69 : 64],
      ]);
    case 'home':
      return melody(p, [[67, 64, 62, changed ? 60 : 62]]);
    case 'chord-tones': {
      // The high melody is identical; B adds the low C triad underneath.
      for (let bar = 0; bar < 4; bar++) {
        p.melody[bar * 16] = 60;
        p.melody[bar * 16 + 8] = 60;
      }
      if (changed) p.harmony.chords.fill('C');
      return p;
    }
    case 'major-minor':
      p.harmony.chords.fill(changed ? 'Cm' : 'C');
      return p;
    case 'chord-progression':
      p.harmony.chords = changed ? ['C', 'G', 'C', 'G'] : ['C', 'C', 'C', 'C'];
      return p;
    case 'bass-role':
      p.harmony = { chords: ['C', 'G', 'C', 'G'], bass: changed };
      return p;
    case 'repetition-contrast':
      return melody(beat(), [[60, 64, 67, 64], changed ? [67, 69, 67, 60] : [60, 64, 67, 64]]);
    case 'question-answer':
      return melody(p, [
        [67, 64, 62, 62],
        [67, 64, 62, changed ? 60 : 62],
      ]);
    case 'sections': {
      const result = arranged();
      result.arrangement!.order = changed ? ['A', 'B'] : ['A', 'A'];
      return result;
    }
    case 'intro-ending': {
      let result = arranged();
      if (changed) {
        result.harmony.chords[0] = null;
        const b = getSection(result, 'B');
        b.drums.hat.fill(false, 48);
        b.drums.snare.fill(false, 48);
        result = updateSection(result, 'B', b);
      }
      return result;
    }
    case 'timbre':
      p.instrument = changed ? 'bell' : 'soft';
      return melody(p, [[60, 64, 67, 64]]);
    case 'part-roles': {
      const result = song();
      if (!changed) result.melody.fill(null);
      return result;
    }
    case 'balance': {
      const result = song();
      result.drums.hat.fill(false);
      drums(result, {
        hat: Array.from({ length: changed ? 8 : 16 }, (_, i) => i * (changed ? 2 : 1)),
      });
      result.volumes.drums = changed ? 0.35 : 0.9;
      return result;
    }
    case 'complete-piece': {
      const result = arranged();
      const b = getSection(result, 'B');
      b.harmony.chords[3] = changed ? 'C' : 'G';
      b.melody[60] = changed ? 60 : 62;
      return updateSection(result, 'B', b);
    }
    default:
      throw new Error(`알 수 없는 수업 예시: ${id}`);
  }
}
export function lessonRange(
  lesson: Pick<Lesson, 'id' | 'bars'>,
  range = { start: 0, end: lesson.bars * 16 },
) {
  return {
    ...range,
    loop: false,
    arrangement: lesson.bars === 8,
    kickGain: lesson.id === 'pulse' ? isolatedKickGain : undefined,
  } satisfies PlaybackRange;
}
