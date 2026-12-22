import { barGrid, defaultMeter } from '../meter';
import {
  drumOrder,
  emptyPart,
  lastNote,
  maxSongBars,
  partBars,
  songBars,
  type Part,
  type Song,
} from '../song';
import { energyAt, layerMode } from '../texture';
import { transitionCandidates } from '../transitions';
import { drumEnabled, writeDrums } from './drums';
import { writeHarmony } from './harmony';
import { writeBass, writeMelody } from './lines';
import type { Context } from './types';
import { boundaryWindow, type BoundaryWindow } from './window';

export const groups = ['추천', '멜로디', '화성', '리듬', '베이스', '에너지'] as const;
export type Group = (typeof groups)[number];
type Recipe = {
  title: string;
  detail: string;
  melody?: Parameters<typeof writeMelody>[1];
  bass?: Parameters<typeof writeBass>[1];
  drums?: Parameters<typeof writeDrums>[1];
  harmony?: Parameters<typeof writeHarmony>[1];
  dropout?: boolean;
};
type Choice = {
  title: string;
  detail: string;
  song: Song;
  window: BoundaryWindow;
};

const melodic: Recipe[] = [
  { title: '경과음', detail: '앞뒤 선율 사이를 가까운 음으로 메워요.', melody: 'passing' },
  {
    title: '못갖춘마디',
    detail: '다음 구간으로 들어가는 짧은 여린박 선율을 만들어요.',
    melody: 'pickup',
  },
  { title: '동기 인용', detail: '주제의 첫 음들을 빌려 다음 구간을 예고해요.', melody: 'quote' },
  { title: '상행', detail: '음높이를 올려 다음 구간으로 향해요.', melody: 'rise' },
  { title: '하행', detail: '음높이를 내려 다음 구간으로 향해요.', melody: 'fall' },
];
const harmonic: Recipe[] = [
  { title: '도미넌트 접근', detail: '', harmony: 'dominant' },
  { title: '공통 화음', detail: '', harmony: 'pivot' },
  { title: '반음계 접근', detail: '', harmony: 'chromatic' },
  { title: '전조 진행', detail: '', harmony: 'modulate' },
];
const rhythm: Recipe[] = [
  { title: '드럼 필인', detail: '드럼으로 끝부분을 채워 구간 전환을 알려요.', drums: 'fill' },
  { title: '당김음', detail: '강세를 앞당겨 다음 구간으로 밀어줘요.', drums: 'syncopate' },
  { title: '리듬 밀도 증가', detail: '끝에 가까워질수록 타격을 촘촘하게 쌓아요.', drums: 'build' },
];
const bass: Recipe[] = [
  { title: '순차진행', detail: '가까운 음으로 다음 베이스를 향해 움직여요.', bass: 'step' },
  { title: '반음 접근', detail: '목표 베이스 옆의 반음으로 긴장을 만들어요.', bass: 'chromatic' },
  { title: '워킹 베이스', detail: '박을 따라 저음을 걸어가듯 연결해요.', bass: 'walk' },
];
const build: Recipe = {
  title: '점진적 고조',
  detail: '상행 선율에 촘촘해지는 드럼을 더해요.',
  melody: 'rise',
  drums: 'build',
};
const lift: Recipe = {
  title: '후렴으로 밀어주기',
  detail: '드럼 필인과 베이스의 반음 접근으로 힘을 실어요.',
  drums: 'fill',
  bass: 'chromatic',
  harmony: 'dominant',
};
const quiet: Recipe = {
  title: '부드러운 연결',
  detail: '경과음과 순차진행 베이스로 이어가요.',
  melody: 'passing',
  bass: 'step',
  harmony: 'pivot',
};

function recipes(group: Group, left: Part, right: Part, insert: boolean): Recipe[] {
  const arrival = energyAt(right, 0);
  const high = arrival >= 60;
  const contrast: Recipe = {
    title: '급격한 대비',
    detail: high
      ? '첫 타격 뒤에 여백을 두어 다음 비트를 강조해요.'
      : '강한 비트로 다음 구간의 여백을 강조해요.',
    drums: 'contrast',
  };
  const pause: Recipe = insert
    ? {
        title: '한 박 브레이크',
        detail: '연결구의 마지막 한 박은 모든 파트가 쉬어요.',
        harmony: 'dominant',
        bass: 'step',
        drums: 'build',
        dropout: true,
      }
    : {
        title: '한 박 브레이크',
        detail: '앞 구간의 마지막 한 박을 모두 쉬어요. 음표는 남겨 둬요.',
        dropout: true,
      };
  switch (group) {
    case '멜로디':
      return melodic;
    case '화성':
      return harmonic;
    case '리듬':
      return rhythm;
    case '베이스':
      return bass;
    case '에너지':
      return [build, pause, contrast];
    case '추천': {
      const departure = energyAt(left, partBars(left) - 1);
      const rising = arrival > departure || right.role === '후렴';
      const falling = arrival < departure || right.role === '마무리';
      const answer: Recipe = {
        title: '주제 되받기',
        detail: '처음 들린 동기를 인용해 두 구간을 묶어요.',
        melody: 'quote',
        ...(insert && { harmony: 'dominant' as const }),
      };
      // Keep a melody-only option for sparse or quiet arrangements.
      const fallback = [...melodic, ...rhythm, ...harmonic, ...bass];
      if (rising) return [lift, build, pause, answer, ...fallback];
      if (falling) return [quiet, melodic[4], contrast, pause, answer, ...fallback];
      return [quiet, answer, lift, pause, ...fallback];
    }
  }
}

export function insertLimit(song: Song) {
  return Math.min(4, maxSongBars - songBars(song));
}

function bridge(left: Part, right: Part, bars: number, division: number, recipe: Recipe) {
  const part = emptyPart(left, bars, division);
  delete part.theme;
  delete part.themeName;
  delete part.repeat;
  part.role = '응답';
  part.label = '연결구 · ' + recipe.title;
  const average = Math.round((energyAt(left, partBars(left) - 1) + energyAt(right, 0)) / 2);
  part.energy = Math.max(average, recipe.drums ? 80 : recipe.bass ? 45 : recipe.harmony ? 25 : 0);
  const defaults = { melody: 0.65, chords: 0.5, bass: 0.55, drums: 0.55 };
  for (const key of Object.keys(defaults) as (keyof typeof defaults)[])
    part.volumes[key] ||= right.volumes[key] || defaults[key];
  return part;
}

function render(song: Song, before: number, bars: number, recipe: Recipe) {
  const left = song.parts[before],
    right = song.parts[before + 1];
  const insert = bars > 0;
  const target = insert
    ? bridge(left, right, bars, (song.meter ?? defaultMeter).division, recipe)
    : structuredClone(left);
  const ctx: Context = { song, left, right, target, insert, grid: barGrid(song.meter) };
  const bar = partBars(target) - 1;
  const { harmony, melody, bass, drums, dropout, title } = recipe;
  if (melody === 'quote' && !left.melody.some(Boolean) && !right.melody.some(Boolean)) return null;
  // Never turn up a muted layer or rewrite its notes as a side effect of
  // editing the existing section. New bridges have their own mixer.
  if (
    (melody && (!target.volumes.melody || layerMode(target, bar, 'melody') === 'off')) ||
    (bass && (!target.volumes.bass || layerMode(target, bar, 'bass') === 'off')) ||
    (drums &&
      (!target.volumes.drums || drumOrder.every((id) => layerMode(target, bar, id) === 'off'))) ||
    (harmony && (!target.volumes.chords || layerMode(target, bar, 'chords') === 'off'))
  )
    return null;
  const detail = [recipe.detail];
  if (harmony) {
    const explanation = writeHarmony(ctx, harmony);
    if (!explanation) return null;
    detail.push(explanation);
  }
  if (melody) writeMelody(ctx, melody);
  if (bass) writeBass(ctx, bass);
  if (drums) writeDrums(ctx, drums);
  if (dropout) target.dropout = true;
  const parts = [...song.parts];
  if (insert) parts.splice(before + 1, 0, target);
  else parts[before] = target;
  return { title, detail: detail.filter(Boolean).join(' '), song: { ...song, parts } };
}

export function designTransitions(song: Song, before: number, bars: number, group: Group) {
  if (!Number.isInteger(before) || !song.parts[before] || !song.parts[before + 1])
    throw Error('서로 이웃한 두 구간을 선택해 주세요.');
  if (!Number.isInteger(bars) || bars < 0 || bars > insertLimit(song))
    throw Error('연결구 길이를 확인해 주세요.');
  const original = boundaryWindow(song, before, false);
  const signature = (w: BoundaryWindow) => JSON.stringify(w.bars.map((b) => b.hits));
  const seen = new Set([signature(original)]);
  const choices: Choice[] = [];
  function add(candidate: Omit<Choice, 'window'> | null) {
    if (!candidate) return;
    const window = boundaryWindow(candidate.song, before, bars > 0);
    if (bars > 0 && !window.bars.slice(1, -1).some((b) => b.hits.length)) return;
    const key = signature(window);
    if (seen.has(key)) return;
    seen.add(key);
    choices.push({ ...candidate, window });
  }
  const left = song.parts[before],
    right = song.parts[before + 1];
  for (const recipe of recipes(group, left, right, bars > 0)) {
    if (group === '추천' && choices.length >= 4) break;
    add(render(song, before, bars, recipe));
  }
  if (!bars && (group === '멜로디' || group === '에너지' || group === '화성')) {
    const bar = partBars(left) - 1;
    for (const c of transitionCandidates(song, before)) {
      if (
        group === '멜로디' &&
        c.id === 'melody' &&
        !left.dropout &&
        original.bars[0].hits.some((hit) => hit.channel === 0) &&
        layerMode(right, 0, 'melody') !== 'off'
      )
        add(c);
      if (group === '화성' && c.id === 'chord' && layerMode(left, bar, 'chords') !== 'off') add(c);
      if (group === '에너지' && c.id === 'rest' && !left.dropout) {
        // The older rest recipe erases every lane. Keep hidden notes intact.
        const target = c.song.parts[before];
        const grid = barGrid(song.meter);
        if (!left.volumes.melody || layerMode(left, bar, 'melody') === 'off') {
          target.melody = [...left.melody];
          target.lengths = [...left.lengths];
        } else if (bar > 0 && layerMode(left, bar - 1, 'melody') === 'off') {
          const prior = lastNote(left, bar - 1);
          if (prior >= 0) target.lengths[prior] = left.lengths[prior];
        }
        for (const id of drumOrder) {
          for (let i = bar * grid.steps + grid.starts.at(-1)!; i < left.melody.length; i++)
            if (!left.volumes.drums || !drumEnabled(left, grid, id, i))
              target.drums[id][i] = left.drums[id][i];
        }
        add(c);
      }
    }
  }
  return { original, choices };
}
