import { pitchName } from '../pitches';
import { range, runs, span, type Bar, type Finding, type Review } from './scan';

const longest = (groups: Bar[][]) => groups.sort((a, b) => b.length - a.length)[0] ?? [];

export function material({ bars, grid, sections }: Review, findings: Finding[]) {
  const { steps, beats } = grid;
  const leap = sections
    .flatMap((section) =>
      section.flatMap((bar, j) =>
        bar.lines.flatMap((note, i) => {
          if (note.carry) return [];
          const origin = i ? bar : section[j - 1];
          const before = i ? bar.lines[i - 1] : origin?.lines.at(-1);
          if (!before || (i ? 0 : steps) + note.at - before.at - before.duration > beats[0])
            return [];
          const delta = Math.abs(note.midi - before.midi);
          return delta > 12 ? [{ origin, bar, before, note, delta }] : [];
        }),
      ),
    )
    .sort((a, b) => b.delta - a.delta)[0];
  if (leap) {
    const { origin, bar, before, note, delta } = leap;
    findings.push({
      ...span(origin, bar),
      category: '멜로디',
      severity: '제안',
      target: 'notes',
      title: '한 옥타브를 넘는 도약',
      detail:
        range(bar) +
        ' ' +
        (note.at + 1) +
        '번째 칸에서 ' +
        pitchName(before.midi) +
        ' → ' +
        pitchName(note.midi) +
        '로 ' +
        delta +
        '반음 이동해요.',
      advice:
        '도약을 강조하려면 그대로 두고, 부드럽게 이으려면 두 번째 음을 한 옥타브 ' +
        (note.midi > before.midi ? '내려' : '올려') +
        ' 비교해 보세요.',
    });
  }

  // Only compare a sustained first beat against notes actually playing then.
  // A written chord symbol alone cannot clash with an audible melody.
  for (const bar of bars) {
    const minimum = Math.ceil(beats[0] / 2);
    const note = bar.lines.find((n) => !n.at && n.duration >= minimum);
    if (!note) continue;
    const chord = bar.hits.filter((n) => n.channel === 1 && !n.at && n.duration >= minimum);
    if (chord.some((n) => n.midi % 12 === note.midi % 12)) continue;
    const clash = chord.find((n) => [1, 11].includes(Math.abs(n.midi - note.midi) % 12));
    if (!clash) continue;
    findings.push({
      ...span(bar),
      category: '화성',
      severity: '제안',
      target: 'notes',
      title: '첫 박에서 가까운 두 음이 겹쳐요',
      detail:
        range(bar) +
        ' 첫 박에 멜로디 ' +
        pitchName(note.midi) +
        '와 반주 ' +
        pitchName(clash.midi) +
        '가 ' +
        Math.min(note.duration, clash.duration) +
        '칸 겹쳐요. 옥타브를 맞추면 반음 차이예요.',
      advice:
        '긴장감을 남길지 들어 보세요. 더 맑게 들리게 하려면 멜로디를 가까운 코드 구성음으로 옮겨 보세요.',
    });
    break;
  }

  // An exact full-section repeat already accounts for its component parts.
  const covered = (first: Bar, last: Bar) =>
    findings.some(
      (f) =>
        f.category === '구조' &&
        f.start <= first.index &&
        f.end >= last.index &&
        f.target === 'structure',
    );
  const phrase = longest(
    runs(bars, (b) =>
      b.lines.length >= 2 && !b.lines[0].carry
        ? JSON.stringify(b.lines.map((n) => [n.at, n.midi, n.duration]))
        : undefined,
    ),
  );
  if (phrase.length >= 4 && !covered(phrase[0], phrase.at(-1)!)) {
    const a = phrase[0],
      b = phrase.at(-1)!;
    findings.push({
      ...span(a, b),
      category: '멜로디',
      severity: '제안',
      target: 'notes',
      title: '같은 한 마디 선율이 이어져요',
      repeat: true,
      detail:
        range(a, b) +
        '에서 음높이와 시작 위치, 길이가 같은 ' +
        a.lines.length +
        '음 선율이 ' +
        phrase.length +
        '번 반복돼요.',
      advice: '반복의 인상을 유지하며 변화를 주려면 마지막 마디의 끝음만 바꿔 들어 보세요.',
    });
  } else {
    const stream = longest(
      runs(bars, (b) =>
        b.lines.length >= 2 &&
        !b.lines[0].at &&
        b.lines.every((n, i) => n.at + n.duration >= (b.lines[i + 1]?.at ?? steps))
          ? 'full'
          : undefined,
      ),
    );
    if (stream.length >= 4 && !covered(stream[0], stream.at(-1)!)) {
      const a = stream[0],
        b = stream.at(-1)!;
      findings.push({
        ...span(a, b),
        category: '멜로디',
        severity: '제안',
        target: 'notes',
        title: '멜로디가 쉼 없이 이어져요',
        detail: range(a, b) + '에서 ' + stream.length + '마디 동안 멜로디가 모든 칸을 채워요.',
        advice: '숨 쉴 자리를 만들고 싶다면 악구 끝의 긴 음을 짧게 줄여 보세요.',
      });
    }
  }
  const beat = longest(
    runs(bars, (b) => {
      const hits = b.hits.filter((n) => n.drum);
      return hits.length >= 2 ? JSON.stringify(hits.map((n) => [n.at, n.drum])) : undefined;
    }),
  );
  if (beat.length >= 8 && !covered(beat[0], beat.at(-1)!)) {
    const a = beat[0],
      b = beat.at(-1)!;
    findings.push({
      ...span(a, b),
      category: '리듬',
      severity: '제안',
      target: 'notes',
      title: '같은 드럼 패턴이 이어져요',
      repeat: true,
      detail:
        range(a, b) +
        '에서 마디마다 같은 악기가 같은 위치에 ' +
        a.hits.filter((n) => n.drum).length +
        '번씩 울려요.',
      advice: '일정한 박동을 살리거나, 구간 전환 직전 한 박의 드럼을 비워 차이를 들어 보세요.',
    });
  }
}
