import { catalog } from './instruments';
import { missions } from '../content/missions';
import { CHORDS, type ChordId } from './chords';
import type { DrumId } from './model';
import { pitchName, solfege } from './pitches';
import { barNotes, drumOrder, drumNames, type Part, type Song } from './song';

export type Feedback = { title: string; detail: string; next: string };

const name = (n: number) => solfege[n % 12] + '(' + pitchName(n) + ')';
const noteName = (n: number | undefined) => (n === undefined ? '쉼' : name(n));
const code = (chord: ChordId | null) => chord ?? '쉼';
const progression = (p: Part) => p.harmony.chords.map(code).join(' → ');
const delta = (a: number | string, b: number | string) => (a === b ? String(b) : a + ' → ' + b);
const percent = (n: number) => Math.round(n * 100) + '%';

function hitSteps(part: Part, bar: number, id: DrumId) {
  return part.drums[id].slice(bar * 16, bar * 16 + 16).flatMap((on, i) => (on ? [i + 1] : []));
}

function hits(part: Part, bar: number) {
  return drumOrder.flatMap((id) => hitSteps(part, bar, id));
}

function patternChange(a: number[], b: number[]) {
  const removed = a.filter((i) => !b.includes(i));
  const added = b.filter((i) => !a.includes(i));
  return [
    removed.length ? removed.join('·') + '칸 빼기' : '',
    added.length ? added.join('·') + '칸 넣기' : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

function firstDrumChange(a: Part, b: Part, bar: number) {
  const rows = drumOrder.filter((id) => id !== 'hat');
  return (
    rows.find((id) =>
      hitSteps(b, bar, id).some((i) => i % 4 !== 1 && !hitSteps(a, bar, id).includes(i)),
    ) ?? rows.find((id) => patternChange(hitSteps(a, bar, id), hitSteps(b, bar, id)))
  );
}

function ending(p: Part, bar: number) {
  return barNotes(p, bar).at(-1)?.midi;
}

function pairInfo(p: Part, bar: number) {
  const start = bar - (bar % 2);
  const pair = [barNotes(p, start), barNotes(p, start + 1)];
  const [first, second] = pair;
  const common = first.filter(
    (n) => n.i >= start * 16 && second.some((m) => m.i === n.i + 16 && m.midi === n.midi),
  ).length;
  const at = (notes: typeof first, step: number) =>
    notes.find((n) => n.from <= step && step < n.to)?.midi;
  const different = Array.from({ length: 16 }, (_, i) => i).find(
    (i) => at(first, i) !== at(second, i),
  );
  return {
    common,
    different,
    ready: !!first.length && !!second.length,
    ends: pair.map((notes) => noteName(notes.at(-1)?.midi)).join(' / '),
    lengths: pair
      .map((notes) => {
        const n = notes.at(-1);
        return n ? n.to - n.from + '칸' : '쉼';
      })
      .join(' / '),
  };
}

function third(chord: ChordId) {
  const { root, notes } = CHORDS[chord];
  const size = notes.map((m) => (m - root + 12) % 12).find((n) => n === 3 || n === 4);
  return size
    ? solfege[root % 12] + '에서 ' + solfege[(root + size) % 12] + '까지 반음 ' + size + '개예요.'
    : '이 배치에는 근음 위의 장3도나 단3도가 없어요.';
}

function sectionSummary(p: Part) {
  const beats = drumOrder.reduce((n, id) => n + p.drums[id].filter(Boolean).length, 0);
  const notes = p.melody.filter((n) => n !== null);
  return (
    '드럼 ' +
    beats +
    '번, 가락 ' +
    notes.length +
    '음, 화음 ' +
    p.harmony.chords.filter(Boolean).length +
    '마디'
  );
}

function sectionDifference(a: Part, b: Part) {
  for (let i = 0; i < 64; i++) {
    const bar = Math.floor(i / 16);
    const where = bar + 5 + '마디 ' + ((i % 16) + 1) + '칸';
    if (a.melody[i] !== b.melody[i]) return where + '에서 가락이 달라요';
    if (a.melody[i] !== null && a.lengths[i] !== b.lengths[i])
      return where + '에서 음의 길이가 달라요';
    const drum = drumOrder.find((id) => a.drums[id][i] !== b.drums[id][i]);
    if (drum) return where + '에서 ' + drumNames[drum] + ' 소리가 달라요';
    if (i % 16 === 0 && a.harmony.chords[bar] !== b.harmony.chords[bar])
      return bar + 5 + '마디에서 화음이 달라요';
  }
  return '가락과 드럼, 코드 배치가 같아요';
}

// The first and last bars can be in different sections. Count note starts only.
function edge(p: Part, bar: number) {
  return (
    '드럼 ' +
    hits(p, bar).length +
    '번 · ' +
    code(p.harmony.chords[bar]) +
    ' · ' +
    p.melody.slice(16 * bar, 16 * bar + 16).filter(Boolean).length +
    '음'
  );
}

/** Observe the musical choice without scoring its emotional effect. The course uses 4/4 with 16 steps per bar. */
export function missionFeedback(id: string, before: Song, after: Song, bar: number): Feedback {
  const mission = missions[id];
  const answer = (title: string, detail: string, next = mission.experiment) => ({
    title,
    detail,
    next,
  });
  const idx = Math.min(after.parts.length - 1, Math.floor(bar / 4));
  const local = bar % 4;
  const p = after.parts[idx];
  // Use the source phrase for comparison when the learner just copied it into B.
  const old = before.parts[idx] ?? before.parts[0];
  const chord = p.harmony.chords[local],
    previous = old.harmony.chords[local];
  const notes = barNotes(p, local);
  const last = notes.at(-1)?.midi;
  const earlier = barNotes(old, local);
  const beat = hitSteps(p, local, 'kick'),
    hats = hitSteps(p, local, 'hat'),
    snare = hitSteps(p, local, 'snare');
  const count = (id: DrumId) =>
    delta(hitSteps(old, local, id).length, hitSteps(p, local, id).length) + '번';
  const start = (title: string) => answer(title, mission.hints[0]);

  switch (id) {
    case 'pulse': {
      if (!beat.length) return start('첫 걸음에 쿵을 놓아 봐요');
      const missing = [1, 5, 9, 13].flatMap((n, i) => (beat.includes(n) ? [] : [i + 1]));
      return answer(
        '쿵 ' + count('kick'),
        missing.length
          ? missing.join('·') + '박의 시작에 쿵이 없어요. 쉬는 박도 시간은 같은 간격으로 흘러요.'
          : '네 박의 첫 칸이 모두 차 있어요. 네 번을 한 묶음으로 부르는 이름이 마디예요.',
        missing.length
          ? mission.experiment
          : '둘째와 넷째 박의 쿵을 덜고 그 자리는 손뼉으로 채워 보세요.',
      );
    }
    case 'tempo':
      return answer(
        delta(before.bpm, after.bpm) + ' BPM',
        '한 박은 약 ' +
          (60 / after.bpm).toFixed(2) +
          '초예요. 네 박을 모은 한 마디는 약 ' +
          delta((240 / before.bpm).toFixed(2), (240 / after.bpm).toFixed(2)) +
          '초예요.',
        after.bpm === 80
          ? '네 박을 짚으며 3초를 느껴요. BPM을 두 배로 올리면 몇 초가 걸릴까요?'
          : mission.experiment,
      );
    case 'subdivision': {
      if (!hats.length) return start('발과 입에 서로 다른 속도를 줘요');
      const half = hats.filter((n) => n % 4 === 3).length;
      const quarter = hats.filter((n) => n % 2 === 0).length;
      return answer(
        '칫 ' + count('hat'),
        '박 한가운데의 칫은 ' +
          half +
          '번이에요. ' +
          (quarter
            ? '반 박 사이를 다시 둘로 가른 자리에도 ' + quarter + '번 넣었어요.'
            : '한 박이 네 칸이라 두 칸 간격이 반 박이에요.'),
        half || quarter
          ? mission.experiment
          : '3칸에 칫을 하나 더하고 첫 박 안에서 소리가 두 번 나는지 들어요.',
      );
    }
    case 'space': {
      const filled = hits(p, local);
      const openings = (part: Part) => 16 - new Set(hits(part, local)).size;
      const starts = [0, ...filled.sort((a, b) => a - b), 17];
      const gaps = starts.slice(1).map((n, i) => n - starts[i] - 1);
      return answer(
        '드럼이 시작하지 않는 칸 ' + delta(openings(old), openings(p)) + '개',
        '이 마디에서 드럼을 새로 치지 않는 가장 긴 틈은 ' +
          Math.max(...gaps) +
          '칸이에요. 여러 줄이 동시에 쉬는 곳을 찾아요.',
        filled.length ? mission.experiment : '첫 박에 쿵을 남기고 나머지 박을 조용히 세어 봐요.',
      );
    }
    case 'backbeat': {
      if (!snare.length) return start('쿵 사이에 손뼉을 넣어 봐요');
      const backbeat = [5, 13].filter((n) => snare.includes(n));
      return answer(
        '짝 ' + count('snare'),
        '짝 소리를 ' +
          snare.join('·') +
          '칸에 놓았어요. ' +
          (backbeat.length === 2
            ? '둘째와 넷째 박을 강조하는 백비트가 있어요.'
            : '백비트의 두 자리인 5·13칸 중 ' + backbeat.length + '곳에서 짝을 쳐요.'),
      );
    }
    case 'syncopation': {
      const row = firstDrumChange(old, p, local) ?? 'kick';
      const prior = hitSteps(old, local, row),
        now = hitSteps(p, local, row);
      const off = now.filter((i) => i % 4 !== 1);
      const shifted = off.find((i) => !prior.includes(i)) ?? off[0];
      if (!shifted)
        return answer(
          drumNames[row] + ' ' + count(row),
          '박의 시작은 1·5·9·13칸이에요. 이 줄에는 아직 박 사이에 들어오는 소리가 없어요.',
          mission.hints[1],
        );
      const dist = 4 - ((shifted - 1) % 4);
      const target = shifted + dist;
      const place = target === 17 ? '다음 마디 첫 박' : target + '칸';
      const occupied = target <= 16 && now.includes(target);
      return answer(
        drumNames[row] + ' ' + (patternChange(prior, now) || count(row)),
        shifted +
          '칸의 ' +
          drumNames[row] +
          ' 소리가 ' +
          place +
          '보다 ' +
          (dist === 2 ? '반 박' : dist + '칸') +
          ' 앞서요. ' +
          (occupied
            ? '박 위에도 소리가 남았어요.'
            : target <= 16
              ? '예상한 박을 비울 때 당김음이 더 두드러질 수 있어요.'
              : '마디를 넘길 때의 추진력을 들어요.'),
        occupied ? '박 위의 소리만 끄고 앞선 소리가 더 튀어나오는지 들어요.' : mission.experiment,
      );
    }
    case 'rhythm-variation': {
      const first = local - (local % 2);
      const changed = drumOrder.flatMap((row) => {
        const a = hitSteps(p, first, row),
          b = hitSteps(p, first + 1, row);
        const differences = [
          ...a.filter((i) => !b.includes(i)),
          ...b.filter((i) => !a.includes(i)),
        ].sort((x, y) => x - y);
        return differences.length ? [drumNames[row] + ' ' + differences.join('·') + '칸'] : [];
      });
      return answer(
        '드럼 ' + delta(hits(old, local).length, hits(p, local).length) + '번',
        changed.length
          ? '앞뒤 두 마디가 다른 곳은 ' +
              changed.join(', ') +
              '이에요. 끝에 짧게 넣은 변화는 다음 마디로 넘어가는 신호가 돼요.'
          : '두 마디의 드럼이 같아요. 한 번 더 돌아올 때 마지막 한 박만 바꿔 봐요.',
      );
    }
    case 'rhythm-layers': {
      const total = beat.length + hats.length + snare.length;
      return answer(
        '쿵 ' + count('kick') + ' · 짝 ' + count('snare') + ' · 칫 ' + count('hat'),
        total +
          '번의 드럼 소리가 시작되는 자리는 ' +
          new Set(hits(p, local)).size +
          '곳이에요. 같은 칸에 소리를 겹치면 박을 더 나누지 않고 두께를 바꿀 수 있어요.',
      );
    }
    case 'contour':
    case 'steps-leaps': {
      if (notes.length < 2) return start('두 음을 이으면 방향이 생겨요');
      const moves = notes.slice(1).map((n, i) => n.midi - notes[i].midi);
      const span = (ns: typeof notes) =>
        ns.length ? Math.max(...ns.map((n) => n.midi)) - Math.min(...ns.map((n) => n.midi)) : 0;
      const labels = moves.map((n) => (n === 0 ? '같음' : (n > 0 ? '↑' : '↓') + Math.abs(n)));
      const top = notes.find((n) => n.midi === Math.max(...notes.map((n) => n.midi)))!;
      const largest = moves.map(Math.abs).indexOf(Math.max(...moves.map(Math.abs)));
      return answer(
        '음역 폭 ' + delta(span(earlier), span(notes)) + '반음',
        id === 'contour'
          ? '가장 높은 ' +
              name(top.midi) +
              '에 처음 닿는 자리는 ' +
              (top.from + 1) +
              '칸이에요. ' +
              (span(notes)
                ? '높낮이가 만드는 선을 손으로 그려 보세요.'
                : '한 음만 높여도 봉우리가 생겨요.')
          : '반음 단위로 ' +
              labels.join(' → ') +
              ' 움직여요. ' +
              (span(notes)
                ? '가장 크게 움직인 곳은 ' +
                  name(notes[largest].midi) +
                  '에서 ' +
                  name(notes[largest + 1].midi) +
                  '까지예요.'
                : '둘째 음을 위로 옮겨 봐요.'),
      );
    }
    case 'motif':
    case 'question-answer':
    case 'repetition-contrast': {
      const pair = pairInfo(p, local),
        prior = pairInfo(old, local);
      if (!pair.ready)
        return answer(
          '두 마디의 시작과 끝을 연결해요',
          '두 마디에 각각 음을 넣으면 같은 위치에서 반복되는 음과 끝음을 비교할 수 있어요.',
          mission.hints[0],
        );
      return answer(
        '두 끝음 ' + delta(prior.ends, pair.ends),
        id === 'question-answer'
          ? '각 마디 안에서 끝음이 차지하는 길이는 ' +
              pair.lengths +
              '이에요. 음높이가 같아도 길이로 질문과 대답을 나눌 수 있어요.'
          : '두 마디에서 같은 자리에 같은 높이의 음이 ' +
              delta(prior.common, pair.common) +
              '개 있어요. ' +
              (id === 'repetition-contrast'
                ? pair.different === undefined
                  ? '두 마디에서 들리는 음높이와 쉼의 위치가 같아요.'
                  : pair.different + 1 + '칸에서 처음으로 다른 높이의 음이 들리거나 한쪽이 쉬어요.'
                : pair.common
                  ? '반복되는 음은 짧은 동기를 기억할 단서예요.'
                  : '높이가 달라도 같은 리듬이 두 마디를 연결할 수 있어요.'),
      );
    }
    case 'home':
      if (last === undefined) return start('끝음을 하나 정해 봐요');
      return answer(
        '끝음 ' + delta(noteName(earlier.at(-1)?.midi), name(last)),
        last % 12 === (after.tonic ?? 0)
          ? '끝음이 이 곡의 으뜸음이에요. 그 아래 화음이 달라져도 돌아온 느낌이 남는지 들어요.'
          : '이 곡의 중심은 ' +
              solfege[after.tonic ?? 0] +
              '예요. 지금 끝음 다음에 중심음을 이어 불러 보세요.',
      );
    case 'chord-tones':
    case 'major-minor': {
      if (!chord)
        return answer(
          '지금 마디에는 화음이 쉬어요',
          '반주 탭에서 코드를 하나 고르면 그 안에서 겹치는 음을 확인할 수 있어요.',
          mission.hints[0],
        );
      const current = CHORDS[chord];
      const title = '화음 ' + delta(code(previous), chord);
      if (id === 'major-minor') {
        const same =
          previous && previous !== chord
            ? CHORDS[previous].tones.filter((n) => current.tones.includes(n))
            : [];
        return answer(
          title,
          current.quality +
            ' · ' +
            third(chord) +
            (same.length ? ' 두 화음에 ' + same.join('·') + ' 음이 공통으로 들어가요.' : ''),
        );
      }
      const matched = notes.filter((n) => current.notes.some((m) => m % 12 === n.midi % 12));
      return answer(
        title,
        current.tones.join('·') +
          ' 화음이에요. ' +
          (notes.length
            ? '이 마디의 가락 ' +
              notes.length +
              '음 중 ' +
              matched.length +
              '음이 화음 안에 있어요.'
            : '멜로디 탭에 도를 하나 넣고 화음에 그 음이 있는지 확인해요.'),
      );
    }
    case 'chord-progression': {
      const [, , penultimate, final] = p.harmony.chords;
      return answer(
        '진행 ' + delta(progression(old), progression(p)),
        penultimate === 'G' && final === 'C'
          ? 'G의 시에서 C의 도까지는 반음 한 걸음이에요. 다장조에서 이 움직임은 종지를 만들 수 있어요.'
          : '마지막 두 마디가 ' +
              code(penultimate) +
              '에서 ' +
              code(final) +
              '로 이어져요. 끝 화음 하나로 문장을 더 이어 갈지 정해요.',
      );
    }
    case 'bass-role': {
      const enabled = (p: Part) => (p.harmony.bass && p.volumes.bass ? '켬' : '끔');
      return answer(
        '자동 베이스 ' + delta(enabled(old), enabled(p)),
        p.harmony.chords.some(Boolean)
          ? '코드의 근음은 ' +
              p.harmony.chords.map((c) => (c ? name(CHORDS[c].root) : '쉼')).join(' → ') +
              ' 순서예요.'
          : '코드를 먼저 고르면 자동 베이스가 따라갈 근음이 생겨요.',
        enabled(p) === '켬'
          ? mission.experiment
          : '반주 탭에서 자동 베이스를 켜고 소리 탭의 베이스 음량을 확인해요.',
      );
    }
    case 'sections': {
      const [a, b] = after.parts;
      if (!b) return start('첫 구간을 두 번째 구간으로 이어 봐요');
      return answer(
        delta(before.parts.length, after.parts.length) + '구간 · ' + sectionDifference(a, b),
        '앞은 ' + sectionSummary(a) + '예요. 뒤는 ' + sectionSummary(b) + '예요.',
      );
    }
    case 'intro-ending': {
      const first = after.parts[0],
        final = after.parts.at(-1)!;
      return answer(
        '첫 마디와 ' + after.parts.length * 4 + '마디의 여백',
        '시작은 ' +
          delta(edge(before.parts[0], 0), edge(first, 0)) +
          '이에요. 끝은 ' +
          delta(edge(before.parts.at(-1)!, 3), edge(final, 3)) +
          '이에요.',
        after.parts.length === 1 ? '구성 탭에서 두 번째 구간을 더해요.' : mission.experiment,
      );
    }
    case 'timbre':
      return answer(
        delta(catalog[old.instrument].name, catalog[p.instrument].name),
        notes.length
          ? '첫 음 ' +
              name(notes[0].midi) +
              '에서 시작의 선명함과 사라지는 꼬리에 집중해요. 같은 음표라도 울림의 모양이 달라져요.'
          : '멜로디 탭에서 가락을 넣거나 음이 있는 마디를 선택해야 음색을 들을 수 있어요.',
      );
    case 'part-roles': {
      const attacks = hits(p, local);
      const joined = notes.filter((n) => n.i >= local * 16 && attacks.includes(n.from + 1)).length;
      return answer(
        '멜로디 ' + delta(earlier.length, notes.length) + '음',
        notes.length
          ? '가락과 드럼이 함께 시작하는 자리는 ' +
              joined +
              '곳이에요. 비어 있는 곳을 서로 주고받게 해 봐요.'
          : '드럼이 쉬는 자리에 음을 넣으면 반주가 길을 비켜 준 듯 들릴 수 있어요.',
      );
    }
    case 'balance': {
      const labels = { melody: '멜로디', chords: '화음', drums: '드럼', bass: '베이스' };
      const changed = (Object.keys(labels) as Array<keyof typeof labels>).filter(
        (k) => old.volumes[k] !== p.volumes[k],
      );
      const harmony = previous !== chord ? '화음 ' + delta(code(previous), code(chord)) : '';
      return answer(
        changed
          .map((k) => labels[k] + ' ' + delta(percent(old.volumes[k]), percent(p.volumes[k])))
          .join(' · ') ||
          harmony ||
          '드럼 음량 ' + percent(p.volumes.drums),
        '드럼을 ' +
          delta(hits(old, local).length, hits(p, local).length) +
          '번 놓았어요. 소리의 개수를 줄이면 서로를 가리는 순간 자체를 줄일 수 있어요.',
        old.volumes.melody !== p.volumes.melody
          ? '멜로디를 원래 ' + percent(old.volumes.melody) + '로 돌리고 반주만 조절해 봐요.'
          : mission.experiment,
      );
    }
    case 'complete-piece': {
      if (!after.parts[1]) return start('두 번째 구간을 이어 봐요');
      const finish = (p: Part) => code(p.harmony.chords[3]) + ' · ' + noteName(ending(p, 3));
      return answer(
        '마지막 화음과 음 ' + delta(finish(before.parts.at(-1)!), finish(after.parts[1])),
        '마지막 마디 뒤에 두 박을 더 세어 보세요. 가락이 멈춘 자리와 화음이 머무는 자리가 함께 결말을 만들어요.',
      );
    }
    default:
      return answer(
        '소리의 변화를 찾아요',
        '고른 마디를 반복해서 들어 보세요.',
        '어느 순간이 달라졌나요?',
      );
  }
}
