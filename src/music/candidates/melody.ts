import { CHORDS, type ChordId } from '../chords';
import { inMajor, pitchName, pitchRows } from '../pitches';
import { barNotes, drumOrder, partBars } from '../song';
import { energyAt } from '../texture';
import { relativeMajor, triads } from '../tonality';
import type { Context, Suggestion } from './context';

type Note = Extract<Suggestion, { element: '멜로디' }>['notes'][number];
const range = [...pitchRows].reverse();
const nearest = (pool: number[], n: number) =>
  pool.reduce((best, p) => (Math.abs(p - n) < Math.abs(best - n) ? p : best));
const chordNotes = (id: ChordId) =>
  range.filter((p) => CHORDS[id].notes.some((c) => c % 12 === p % 12));
const unique = (steps: number[]) => [...new Set(steps)].sort((a, b) => a - b);

// Distribute the attacks over a bar without losing any, even on a very dense grid.
function redistribute(pattern: number[], count: number, steps: number) {
  let previous = -1;
  return Array.from({ length: count }, (_, i) => {
    const preferred = pattern[Math.floor((i * pattern.length) / count)];
    previous = Math.min(steps - count + i, Math.max(previous + 1, preferred));
    return previous;
  });
}

export default function melody(ctx: Context): Suggestion[] {
  const {
    song,
    part,
    bar,
    prev,
    next,
    grid: { starts, beats, steps },
  } = ctx;
  const offset = bar * steps;
  const current = barNotes(part, bar).filter((note) => note.i >= offset);
  const before = prev ? barNotes(prev.part, prev.bar) : [];
  const after = next
    ? barNotes(next.part, next.bar).filter((note) => note.i >= next.bar * steps)
    : [];
  const chord = part.harmony.chords[bar] ?? triads(song)[0];
  const tones = chordNotes(chord);
  const scale = range.filter((n) => inMajor(n, relativeMajor(song)));
  const root = tones.filter((n) => n % 12 === CHORDS[chord].root % 12);
  const last = before.at(-1)?.midi;
  const first = after[0]?.midi;
  const center = current[0]?.midi ?? last ?? first ?? (part.role === '후렴' ? 71 : 64);
  const previousChord = prev?.part.harmony.chords[prev.bar];
  const nextChord = next?.part.harmony.chords[next.bar];
  const from = last ?? (previousChord ? nearest(chordNotes(previousChord), center) : center);
  const to = first ?? (nextChord ? nearest(chordNotes(nextChord), center) : nearest(root, center));
  const closing = part.role === '마무리' || (bar === partBars(part) - 1 && !next);
  const start = nearest(tones, from);
  const end = nearest(closing ? root : tones, to);
  const along = (n: number, d: number, pool = scale) => {
    const i = pool.indexOf(nearest(pool, n));
    return pool[Math.max(0, Math.min(pool.length - 1, i + d))];
  };

  // Preserve the unequal beat groups of compound and asymmetric meters.
  const between = starts.map((s, i) => s + Math.floor(beats[i] / 2));
  const pulse =
    starts.length >= 3 ? starts : unique([...starts, ...between, Math.floor((steps * 2) / 3)]);
  const split = unique([...starts, ...between]);
  const cells = Array.from({ length: steps }, (_, i) => i);
  const hits = cells.filter((i) => drumOrder.some((d) => part.drums[d][offset + i]));
  const accents = hits.filter((i) => part.drums.kick[offset + i] || part.drums.snare[offset + i]);
  const focus = accents.length ? accents : hits;
  const gaps = starts.map((s, i) => {
    const open = cells.filter((k) => k >= s && k < s + beats[i] && !hits.includes(k));
    return open.length ? nearest(open, between[i]) : between[i];
  });
  const rhythm = '리듬 바꾸기';
  const suggestions: Suggestion[] = [];
  const seen = new Set<string>();
  const add = (group: string, title: string, reason: string, notes: Note[], priority = 0) => {
    const signature = JSON.stringify(notes.map(({ step, midi, length }) => [step, midi, length]));
    if (seen.has(signature)) return;
    seen.add(signature);
    const leap = (a: number, b: number) => Math.min(15, Math.max(0, Math.abs(a - b) - 2));
    const landing = notes.at(-1)!.midi;
    const strong = notes.filter((n) => starts.includes(n.step));
    const stable = strong.filter((n) => tones.includes(n.midi)).length;
    const score =
      70 +
      priority +
      (tones.includes(landing) ? 5 : 0) +
      (closing && root.includes(landing) ? 6 : 0) +
      Math.round((8 * stable) / Math.max(1, strong.length)) -
      (last === undefined ? 0 : leap(last, notes[0].midi)) -
      (first === undefined ? 0 : leap(first, landing));
    suggestions.push({
      element: '멜로디',
      group,
      title,
      reason,
      notes:
        group === rhythm && current.length
          ? notes.map((n, i) => ({ ...n, strength: part.strengths[current[i].i] }))
          : notes,
      score: Math.max(0, Math.min(100, score)),
    });
  };
  const line = (onsets: number[], pitch: (i: number) => number, fill = 1): Note[] =>
    onsets.map((step, i) => ({
      step,
      midi: pitch(i),
      length: Math.max(1, Math.round(((onsets[i + 1] ?? steps) - step) * fill)),
    }));
  const bridge = '자연스럽게 잇기';
  const direction = end >= start ? 1 : -1;
  const arc = (height: number) =>
    line(pulse, (i) => {
      if (i === 0) return start;
      if (i === pulse.length - 1) return end;
      const t = i / (pulse.length - 1);
      return nearest(scale, start + (end - start) * t + height * Math.sin(Math.PI * t));
    });
  add(
    bridge,
    '가까운 음으로 연결',
    pitchName(start) + '에서 ' + pitchName(end) + '까지 주변 음을 이어 가요.',
    arc(0),
    last !== undefined || first !== undefined ? 10 : 3,
  );
  add(
    bridge,
    '돌아오는 가락',
    chord + ' 화음에서 출발해 음역을 넓혔다 돌아와요.',
    arc(direction * 5),
    3,
  );
  add(
    bridge,
    '반대 방향으로 우회',
    '가운데 음의 방향을 바꿔 연결에 굴곡을 줘요.',
    arc(-direction * 4),
  );
  add(
    bridge,
    '끝음을 이어받기',
    last !== undefined
      ? '앞 마디의 마지막 음으로 시작해요.'
      : '첫 음을 붙잡았다 화음 안에서 움직여요.',
    line(
      pulse,
      (i) => (i === 0 ? from : i === pulse.length - 1 ? end : along(start, direction, tones)),
      0.8,
    ),
    last !== undefined ? 7 : 0,
  );
  const lastStep = steps - Math.max(1, Math.floor(beats.at(-1)! / 2));
  const pickup = unique([0, Math.floor(steps / 2), lastStep]);
  add(
    bridge,
    '다음 음 미리 내기',
    first !== undefined
      ? '다음 마디 첫 음을 조금 먼저 들려줘요.'
      : '마디 끝에 다음 흐름을 준비하는 음을 놓아요.',
    line(pickup, (i) =>
      i === 0 ? start : i === pickup.length - 1 ? to : along(start, -direction, tones),
    ),
    first !== undefined ? 6 : 0,
  );

  // A blank measure can borrow a motif from its left neighbour; otherwise seed a chord figure.
  const source = current.length ? current : before;
  const sourceName = current.length ? '이 마디' : before.length ? '앞 마디' : chord + ' 기본 가락';
  const seed = source.length
    ? source.map((n) => ({ step: n.from, midi: n.midi, length: n.to - n.from }))
    : line(pulse, (i) => along(start, [0, 1, 2, 1][i % 4], tones));
  const motif = '동기 발전';
  const response = part.role === '응답' || (before.length && !current.length) ? 8 : 2;
  for (const d of [1, -1, 2]) {
    add(
      motif,
      d === 1 ? '한 음 위에서 반복' : d === -1 ? '한 음 아래에서 반복' : '세 번째 음에서 답하기',
      sourceName + '의 리듬을 살려 음계 안에서 옮겨요.',
      seed.map((n) => ({ ...n, midi: along(n.midi, d) })),
      response,
    );
  }
  add(
    motif,
    '반대 방향으로 답하기',
    sourceName + '의 첫 음을 축으로 높낮이를 뒤집어요.',
    seed.map((n) => ({ ...n, midi: nearest(scale, 2 * seed[0].midi - n.midi) })),
    response,
  );
  add(
    motif,
    '끝에서부터 되짚기',
    sourceName + '의 음과 쉼을 뒤에서부터 읽어요.',
    [...seed]
      .reverse()
      .map((n) => ({ ...n, step: steps - n.step - n.length, midi: nearest(scale, n.midi) })),
    response,
  );
  add(
    motif,
    seed.length > 1 ? '두 음으로 메아리' : '한 음으로 메아리',
    sourceName +
      (seed.length > 1
        ? '에서 첫 두 음을 따와 박마다 되풀이해요.'
        : '에서 첫 음을 따와 박마다 되풀이해요.'),
    line(split, (i) => nearest(scale, seed[i % Math.min(seed.length, 2)].midi), 0.65),
    response,
  );

  const resolve = '긴장과 해결';
  const goal = nearest(root, end);
  const arrival = starts.at(-1) || Math.ceil(steps / 2);
  const lead = unique([0, Math.floor(arrival / 2), arrival]);
  for (const d of [-1, 1]) {
    const neighbor =
      d === 1 ? scale.find((n) => n > goal) : [...scale].reverse().find((n) => n < goal);
    if (neighbor === undefined) continue;
    add(
      resolve,
      d === 1 ? '위에서 내려앉기' : '아래에서 올라가기',
      pitchName(neighbor) + '에서 ' + pitchName(goal) + '로 풀어 마지막 음을 길게 남겨요.',
      line(lead, (i) => (i === lead.length - 1 ? goal : i === lead.length - 2 ? neighbor : start)),
      closing ? 10 : 3,
    );
  }
  add(
    resolve,
    '화음의 바탕음으로',
    chord + ' 화음을 한 음씩 펼치고 바탕음에서 멈춰요.',
    line(pulse, (i) => along(goal, (pulse.length - 1 - i) % 3, tones)),
    closing ? 9 : 2,
  );
  add(
    resolve,
    '다음 마디로 당기기',
    pitchName(to) + ' 바로 옆의 음에서 멈춰 다음을 기다리게 해요.',
    line(split, (i) =>
      i === split.length - 1 ? along(to, to > 90 ? -1 : 1) : along(start, i % 3, tones),
    ),
    closing ? -6 : 5,
  );

  const pitches = seed.map((n) => n.midi);
  const rhythmPriority = current.length ? 7 : 0;
  const place = (pattern: number[], fill: number) =>
    line(redistribute(pattern, seed.length, steps), (i) => pitches[i], fill);
  add(
    rhythm,
    '짧게 끊기',
    sourceName + '의 음높이와 순서를 두고 각 음을 짧게 줄여요.',
    seed.map((n) => ({ ...n, length: Math.max(1, Math.floor(n.length / 2)) })),
    rhythmPriority,
  );
  add(
    rhythm,
    '빈틈없이 잇기',
    sourceName + '의 음을 다음 음까지 이어서 연주해요.',
    line(
      seed.map((n) => n.step),
      (i) => pitches[i],
    ),
    rhythmPriority,
  );
  add(
    rhythm,
    '고르게 나누기',
    sourceName + '의 음을 마디 안에 고르게 나눠 놓아요.',
    place(cells, 0.72),
    rhythmPriority,
  );
  if (between[0] > 0 && seed.length < steps)
    add(
      rhythm,
      '박 사이로 밀기',
      sourceName + '의 음 순서를 유지하고 첫 박 뒤에서 출발해요.',
      place(between, 0.84),
      rhythmPriority,
    );
  const lilt = starts.map((step, i) => (i % 2 ? between[i] : step));
  if (starts.length > 1 && between.some((step, i) => step > starts[i] && i % 2 === 1))
    add(
      rhythm,
      '길고 짧게 흔들기',
      sourceName + '의 음높이를 살리고 짝수 박을 늦게 짚어요.',
      place(lilt, 1),
      rhythmPriority,
    );
  add(
    rhythm,
    '리듬 거꾸로',
    sourceName + '의 음높이는 그대로 두고 음 길이와 쉼의 순서를 뒤집어요.',
    [...seed]
      .reverse()
      .map((n, i) => ({ step: steps - n.step - n.length, length: n.length, midi: pitches[i] })),
    rhythmPriority,
  );

  const groove = '박자와 드럼';
  const energy = energyAt(part, bar);
  const energetic = part.role === '후렴' || energy >= 80;
  const drumPriority = (hits.length ? 6 : 0) + (energetic ? 5 : 0);
  const beatLine = focus.length ? focus : starts;
  add(
    groove,
    hits.length ? '드럼과 함께 치기' : '박의 시작 짚기',
    hits.length ? '드럼이 치는 순간에 화음의 음을 겹쳐요.' : '각 박의 첫 칸에 화음의 음을 놓아요.',
    line(beatLine, (i) => along(start, [0, -1, 1, 0][i % 4], tones), 0.56),
    drumPriority,
  );
  add(
    groove,
    '엇박에 화음 펼치기',
    '박 사이에서 짧게 치며 리듬에 탄력을 줘요.',
    line(gaps, (i) => along(start, [2, 1, 0, 1][i % 4], tones), 0.52),
    drumPriority,
  );
  add(
    groove,
    '한 박을 둘로',
    '박마다 화음과 이웃 음을 번갈아 연주해요.',
    line(split, (i) => (i % 2 ? along(start, 1) : start), 0.8),
    drumPriority,
  );
  add(
    groove,
    '짧고 긴 박의 대비',
    '각 박의 시작음에 짧은 응답을 더해요.',
    line(
      unique([...starts, ...gaps.filter((_, i) => i % 2 === 0)]),
      (i) => along(end, [0, -1, 0, 1][i % 4], tones),
      0.68,
    ),
    drumPriority,
  );

  const space = '여백 만들기';
  const quiet = part.role === '도입' || energy < 45 ? 10 : 1;
  const half = Math.ceil(steps / 2);
  add(
    space,
    '첫 음만 남기기',
    pitchName(start) + '를 울린 뒤 나머지는 쉬어요.',
    [{ step: 0, midi: start, length: half }],
    quiet,
  );
  add(
    space,
    '후반에만 답하기',
    '마디 앞을 비워 반주가 먼저 들리게 해요.',
    [{ step: half, midi: end, length: steps - half }],
    quiet,
  );
  add(
    space,
    '양끝에 짧은 음',
    '시작과 끝에 짧은 음을 하나씩 놓아요.',
    line([0, lastStep], (i) => (i === 0 ? start : end), 0.35),
    quiet,
  );
  add(
    space,
    '한 음 길게',
    '마디 전체에 화음 한 음을 길게 남겨요.',
    [{ step: 0, midi: goal, length: steps }],
    quiet,
  );
  return suggestions;
}
