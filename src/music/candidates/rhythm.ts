import { backingSteps, backingStyles } from '../backing';
import { autoBassline } from '../bassline';
import { barNotes, drumOrder, grooveSteps, rhythms } from '../song';
import { energyAt, layerMode } from '../texture';
import type { Context, Suggestion } from './context';

const order = (row: number[]) => [...new Set(row)].sort((a, b) => a - b);
const even = (_: number, i: number) => i % 2 === 0;
const odd = (_: number, i: number) => i % 2 === 1;

const basicReasons = [
  '첫 킥 뒤에 하이햇만 가볍게 넣어요.',
  '킥과 스네어를 번갈아 치며 하이햇으로 박을 짚어요.',
  '킥을 한 번 더 넣고 하이햇을 촘촘하게 나눠요.',
  '규칙적인 킥 사이에 하이햇을 넣어 추진력을 더해요.',
];

// Keep all four presets in their original order, even when a coarse grid
// makes two of them sound alike or the current bar already uses one.
export function basicDrumCandidates({ grid }: Context): Suggestion[] {
  return rhythms.map((title, index) => {
    const [kick, snare, hat] = drumOrder.map((_, drum) =>
      order(grooveSteps(index, drum, grid.steps)),
    );
    return {
      element: '리듬',
      group: '기본',
      title,
      reason: basicReasons[index],
      score: 0,
      hits: { kick, snare, hat },
    };
  });
}

export default function rhythm(ctx: Context): Suggestion[] {
  const { song, part, bar, grid, prev, next } = ctx;
  const { starts, beats, steps } = grid;
  const base = bar * steps;
  const energy = energyAt(part, bar);
  const last = starts.at(-1)!;
  const end = part.dropout && base + steps === part.melody.length ? last : steps;
  const result: Suggestion[] = [];
  function group(group: string) {
    return (
      title: string,
      reason: string,
      score: number,
      kick: number[],
      snare: number[] = [],
      hat: number[] = [],
    ) => {
      const hits = { kick: order(kick), snare: order(snare), hat: order(hat) };
      const count = hits.kick.length + hits.snare.length + hits.hat.length;
      if (!count) return;
      // At low energy favor the first hits that return when drums enter at 60%.
      const retained = drumOrder.reduce((sum, id) => {
        const mode = layerMode(part, bar, id);
        if (mode === 'off' && (id === 'hat' || part.texture?.[bar]?.layers?.[id] === false))
          return sum;
        return (
          sum +
          hits[id].filter((step) => step < end && (mode === 'full' || starts.includes(step))).length
        );
      }, 0);
      const penalty = Math.round(24 * (1 - retained / count));
      result.push({
        group,
        element: '리듬',
        title,
        reason,
        score: Math.max(0, score - penalty),
        hits,
      });
    };
  }

  // Subdivide each beat separately so uneven meters retain their accents.
  const divide = (size: number, count: number) => {
    const slots = Math.min(size, count);
    return Array.from({ length: slots }, (_, i) => Math.round((i * size) / slots));
  };
  const split = (count: number) =>
    starts.flatMap((s, i) => divide(beats[i], count).map((offset) => s + offset));
  const ends = starts.flatMap((s, i) => (beats[i] > 1 ? [s + beats[i] - 1] : []));
  const off = starts.flatMap((s, i) => (beats[i] > 1 ? [s + Math.round(beats[i] / 2)] : []));
  const anchors = starts.filter(even);
  const back = starts.filter(odd);
  const pulse = split(2);
  const middle = starts[Math.floor(starts.length / 2)];
  const soft = energy < 80 || song.bpm > 145;
  const basic = group('박자 강조');
  basic(
    '첫 박에 무게',
    '첫 박만 킥으로 짚고 나머지는 가볍게 세어요.',
    soft ? 86 : 67,
    [0],
    [],
    starts.slice(1),
  );
  basic('킥과 스네어 교대', '박마다 킥과 스네어를 번갈아 쳐요.', soft ? 91 : 77, anchors, back);
  basic('고른 걸음', '킥과 스네어 위로 하이햇을 고르게 나눠요.', 87, anchors, back, pulse);
  basic(
    '매 박 밀어주기',
    '모든 박에 킥을 놓아 앞으로 밀어줘요.',
    soft ? 66 : 83,
    starts,
    back,
    off,
  );
  basic(
    '넓게 느끼기',
    '첫 킥 뒤에 스네어를 한 번만 놓아 여유를 줘요.',
    74,
    [0],
    [middle || steps - 1],
    starts,
  );

  if (off.length) {
    const sync = group('엇박과 분할');
    sync('엇박 하이햇', '하이햇이 킥과 스네어 사이로 들어와요.', 81, anchors, back, off);
    sync(
      '한 칸 앞선 킥',
      '다음 박 직전에 킥을 넣어 앞으로 당겨요.',
      77,
      [0, ...ends.filter(even)],
      back,
      starts,
    );
    sync(
      '늦춰 친 스네어',
      '킥 뒤에 스네어가 엇박으로 대답해요.',
      70,
      starts,
      off,
      ends.filter(even),
    );
    if (beats.every((size) => size % 3 === 0)) {
      sync(
        grid.denominator === 4 ? '셋잇단 하이햇' : '세 갈래 하이햇',
        '각 박을 세 번씩 균등하게 나눠요.',
        89,
        anchors,
        back,
        split(3),
      );
      sync(
        '셔플',
        '세 갈래로 나눈 박의 첫째와 셋째를 연주해요.',
        85,
        anchors,
        back,
        starts.flatMap((s, i) => [s, s + (beats[i] * 2) / 3]),
      );
    } else if (beats.some((size) => size >= 4)) {
      sync(
        '잘게 쪼개기',
        '하이햇을 촘촘히 넣고 스네어는 큰 박에 남겨요.',
        soft ? 56 : 75,
        anchors,
        back,
        split(4),
      );
    }
  } else {
    // One step per beat cannot encode offbeats. Vary which beat gets the accent.
    const accents = group('강세 옮기기');
    accents('뒤집은 강세', '스네어로 시작하고 다음 박을 킥으로 받아요.', 76, back, anchors);
    accents(
      '마지막 박 강조',
      '하이햇으로 박을 세고 마지막에 킥과 스네어를 겹쳐요.',
      73,
      [last],
      [last],
      starts,
    );
    accents(
      '첫 박 쉬기',
      '첫 박을 비운 뒤 킥과 하이햇을 함께 넣어요.',
      67,
      back,
      [],
      starts.slice(1),
    );
  }

  const notes = barNotes(part, bar);
  // A note held over the bar line occupies a gap but isn't a fresh attack.
  const melody = notes.filter((n) => n.i >= base).map((n) => n.from);
  const onsets = (row: (boolean | number | null)[], bar: number) =>
    row.slice(bar * steps, (bar + 1) * steps).flatMap((n, i) => (n ? [i] : []));
  const bass = onsets(part.bassline ?? autoBassline(part, grid), bar);
  const follow = group('가락과 저음');
  if (melody.length) {
    const rests = pulse.filter((step) => !notes.some((n) => n.from <= step && step < n.to));
    follow(
      '가락 따라 두드리기',
      '가락이 시작될 때마다 킥과 스네어를 번갈아 쳐요.',
      86,
      melody.filter(even),
      melody.filter(odd),
    );
    follow(
      '가락에 하이햇',
      '새 음이 나오는 자리를 하이햇으로 강조해요.',
      82,
      anchors,
      back,
      melody,
    );
    follow('가락과 한목소리', '음이 시작할 때마다 킥을 겹쳐요.', 80, melody, back, starts);
    if (rests.length)
      follow('쉼표에 대답하기', '가락이 비는 곳에만 하이햇을 넣어요.', 88, anchors, [], rests);
  }
  if (bass.length) {
    follow('저음과 같은 킥', '베이스가 들어오는 자리에 킥을 맞춰요.', 94, bass, back, off);
    follow(
      '저음 사이의 박',
      '베이스와 킥 사이에 남은 큰 박을 스네어로 짚어요.',
      86,
      bass,
      starts.filter((s) => !bass.includes(s)),
    );
    follow(
      '저음에 엇갈리기',
      '저음의 리듬을 킥과 스네어가 나눠 맡아요.',
      78,
      bass.filter(even),
      bass.filter(odd),
      pulse,
    );
    if (melody.length)
      follow(
        '저음과 가락 주고받기',
        '베이스에 킥을, 가락에 스네어를 맞춰요.',
        96,
        bass,
        melody,
        starts,
      );
  }

  if (prev) {
    const { drums } = prev.part;
    const k = onsets(drums.kick, prev.bar);
    const s = onsets(drums.snare, prev.bar);
    const h = onsets(drums.hat, prev.bar);
    if (k.length + s.length + h.length) {
      const echo = group('앞 마디 잇기');
      const change = energy - energyAt(prev.part, prev.bar);
      echo(
        '그대로 이어가기',
        '앞 마디의 드럼을 한 번 더 연주해요.',
        Math.abs(change) < 15 ? 90 : 72,
        k,
        s,
        h,
      );
      echo('하이햇 더하기', '앞 마디에 고른 하이햇을 덧붙여요.', change > 0 ? 94 : 73, k, s, [
        ...h,
        ...pulse,
      ]);
      echo(
        '큰 박만 남기기',
        '앞 마디에서 박을 짚는 소리만 남겨요.',
        change < 0 ? 94 : 66,
        k.filter((n) => starts.includes(n)),
        s.filter((n) => starts.includes(n)),
        h.filter((n) => starts.includes(n)),
      );
      echo('킥과 스네어 교환', '앞 마디의 두 북이 자리를 바꿔 대답해요.', 63, s, k, h);
      echo(
        '킥으로 받치기',
        '앞 마디의 리듬에 큰 박마다 킥을 더해요.',
        change > 0 ? 86 : 66,
        [...k, ...starts],
        s,
        h,
      );
      echo(
        '끝에 한 번 더',
        '앞 마디를 따르다가 마지막 칸에 스네어를 보태요.',
        79,
        k,
        [...s, steps - 1],
        h,
      );
    }
  }

  const finish = group('필인과 쉼');
  const delta = next ? energyAt(next.part, next.bar) - energy : 0;
  const boundary = !next || next.part !== part;
  const start = last || Math.floor(steps / 2);
  const roll = divide(steps - start, 4).map((offset) => start + offset);
  const earlier = (n: number) => n < start;
  finish(
    '끝을 비우기',
    '끝에서 드럼을 쉬어 뒤에 올 소리를 살려요.',
    delta < 0 || end < steps ? 97 : boundary ? 87 : 65,
    anchors.filter(earlier),
    back.filter(earlier),
    pulse.filter(earlier),
  );
  finish(
    '스네어 몰아치기',
    '끝에 스네어를 모아 다음 마디로 밀어줘요.',
    delta > 0 ? 98 : next && boundary ? 89 : 64,
    anchors.filter(earlier),
    [...back.filter(earlier), ...roll],
    starts.filter(earlier),
  );
  finish(
    '킥과 스네어 필인',
    '첫 박을 짚은 뒤 끝에서 두 북을 교대해요.',
    delta > 0 ? 92 : 70,
    [0, ...roll.filter(odd)],
    roll.filter(even),
  );
  finish('한 번에 끊기', '첫 칸에서 킥과 스네어를 함께 치고 멈춰요.', next ? 61 : 94, [0], [0]);

  const genre = group('장르별 비트');
  const current = part.harmony.patterns?.[bar]?.style;
  for (const [id, style] of Object.entries(backingStyles)) {
    const { kick, snare, hat } = style.drums;
    const k = backingSteps(kick, grid);
    const s = backingSteps(snare, grid);
    const h = backingSteps(hat, grid);
    const match = id === current;
    const sparse = k.length + s.length < starts.length;
    const reason = match
      ? '이 마디의 반주 패턴과 같은 드럼이에요.'
      : `한 마디에 킥 ${k.length}번, 스네어 ${s.length}번, 하이햇 ${h.length}번을 연주해요.`;
    genre(
      style.genre + ' · ' + style.name,
      reason,
      match ? 97 : soft === sparse ? 75 : 68,
      k,
      s,
      h,
    );
  }
  return result;
}
