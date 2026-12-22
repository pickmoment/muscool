import { bassName, isBassPitch, shiftBass } from '../bassline';
import { CHORDS } from '../chords';
import { inMajor } from '../pitches';
import { barNotes } from '../song';
import { keyName, relativeMajor, triads } from '../tonality';
import type { Context, Suggestion } from './context';

// A written bass can invert the chord. Use its actual edge note for voice leading.
function neighbour(ref: Context['prev'], size: number, last: boolean) {
  if (!ref) return;
  const { part, bar } = ref;
  const notes = part.bassline?.slice(bar * size, (bar + 1) * size).filter(isBassPitch);
  const chord = part.harmony.chords[bar];
  return notes?.at(last ? -1 : 0) ?? (chord ? CHORDS[chord].root : undefined);
}

function scaleWalk(root: number, direction: number, count: number, major: number) {
  const notes = [root];
  let pitch = root;
  while (notes.length < count) {
    if (!isBassPitch(pitch + direction)) direction *= -1;
    pitch += direction;
    if (inMajor(pitch, major)) notes.push(pitch);
  }
  return notes;
}

export default function bass({ song, part, bar, grid, prev, next }: Context): Suggestion[] {
  const { steps, starts, beats } = grid;
  const offset = bar * steps;
  const before = neighbour(prev, steps, true);
  const after = neighbour(next, steps, false);
  const degrees = triads(song);
  const tonic = CHORDS[degrees[0]].root;
  const dominant = CHORDS[degrees[4]].root;
  const id = part.harmony.chords[bar] ?? degrees[0];
  const { root, notes } = CHORDS[id];
  const intervals = notes.map((n) => (n - root + 12) % 12);
  // A ninth can sort below the third. A thirteenth voicing can omit the perfect fifth.
  const tone = (...choices: number[]) => choices.find((n) => intervals.includes(n));
  const inner = root + (tone(3, 4, 5, 2) ?? 4);
  const fifth = root + (tone(7, 6, 8) ?? 7);
  const upper = root + (tone(11, 10, 9) ?? 12);
  const lowFifth = fifth - 12;
  const high = root + 12;
  const target = after ?? tonic;
  const major = relativeMajor(song);

  // Preserve uneven beat groups. A one-group 3/8 bar still has three pulses.
  const pulses = starts.length > 1 ? starts : [0, steps / 3, (2 * steps) / 3];
  const middle = pulses[Math.floor(pulses.length / 2)];
  const anchors = [0, middle];
  const offbeats = starts.flatMap((step, i) =>
    beats[i] > 1 ? [step + Math.floor(beats[i] / 2)] : [],
  );
  const weak = offbeats.length ? offbeats : pulses.filter((_, i) => i % 2 === 1);
  const pickup = Math.max(weak.at(-1)!, pulses.at(-1)!);
  const kicks = part.drums.kick.slice(offset, offset + steps).flatMap((on, i) => (on ? [i] : []));
  const melody = barNotes(part, bar);
  const attacks = melody.filter((n) => n.i >= offset).map((n) => n.from);
  const gaps = pulses.filter((step) => !melody.some((n) => n.from <= step && step < n.to));

  const result: Suggestion[] = [];
  function add(
    group: string,
    title: string,
    reason: string,
    base: number,
    hits: number[],
    pitches: number[],
  ) {
    const bassline = Array<number | null>(steps).fill(null);
    hits.forEach((step, i) => {
      bassline[step] = pitches[i % pitches.length];
    });
    const leap = (pitch: number, adjacent?: number) =>
      adjacent === undefined ? 0 : Math.max(0, Math.abs(pitch - adjacent) - 5);
    const penalty = leap(bassline[hits[0]]!, before) + leap(bassline[hits.at(-1)!]!, after);
    result.push({
      group,
      title,
      reason,
      element: '베이스',
      bassline,
      score: Math.max(0, base - penalty),
    });
  }

  const stable = '근음과 5도';
  add(
    stable,
    '근음 한 번',
    `${id}의 근음 ${bassName(root)}만 짚어 여백을 남겨요.`,
    79,
    [0],
    [root],
  );
  add(stable, '박마다 근음', '강박마다 같은 음을 반복해 박자를 또렷하게 해요.', 85, pulses, [root]);
  add(
    stable,
    '근음에서 5도로',
    `${bassName(root)}에서 ${bassName(fifth)}로 올라가 마디를 둘로 나눠요.`,
    90,
    anchors,
    [root, fifth],
  );
  add(stable, '아래쪽 5도', '근음과 그 아래에 있는 5음을 번갈아 짚어요.', 83, pulses, [
    root,
    lowFifth,
  ]);

  const octaves = '옥타브 도약';
  add(octaves, '한 옥타브 위로', '마디 가운데에서 근음을 한 옥타브 올려요.', 80, anchors, [
    root,
    high,
  ]);
  add(octaves, '높게 시작해 착지', '높은 근음에서 낮은 근음으로 내려와요.', 78, anchors, [
    high,
    root,
  ]);
  add(
    octaves,
    '엇박 옥타브',
    '첫 근음을 낮게 짚고 약한 위치마다 높은 근음으로 답해요.',
    82,
    [0, ...weak],
    [root, ...weak.map(() => high)],
  );
  add(octaves, '5도에서 도약', '낮은 5음과 한 옥타브 높은 5음을 교대로 연주해요.', 72, pulses, [
    lowFifth,
    fifth,
  ]);
  add(octaves, '5도에서 하강', '5음을 한 옥타브 아래로 내려 묵직하게 마무리해요.', 75, anchors, [
    fifth,
    lowFifth,
  ]);

  const walking = '워킹 베이스';
  add(
    walking,
    '한 걸음씩 상승',
    `근음에서 시작해 ${keyName(song)} 음계를 따라 올라가요.`,
    84,
    pulses,
    scaleWalk(root, 1, pulses.length, major),
  );
  add(
    walking,
    '한 걸음씩 하강',
    `근음에서 시작해 ${keyName(song)} 음계를 따라 내려가요.`,
    83,
    pulses,
    scaleWalk(root, -1, pulses.length, major),
  );
  add(walking, '화음 따라 걷기', `${id}의 구성음을 낮은 음부터 차례로 짚어요.`, 86, pulses, [
    root,
    inner,
    root + (tone(7, 6, 8, 9) ?? 7),
    upper,
  ]);
  add(walking, '5음부터 내려오기', `${id}의 5음에서 출발해 화음 안에서 움직여요.`, 77, pulses, [
    fifth,
    inner,
    root,
    lowFifth,
  ]);

  const link = '다음 음으로 연결';
  const destination = (after === undefined ? '으뜸음 ' : '다음 마디의 ') + bassName(target);
  const weight = after === undefined ? 67 : 92;
  // At the MIDI limits only one side of the destination is reachable.
  if (isBassPitch(target - 1))
    add(
      link,
      '아래 반음 접근',
      `${destination} 바로 아래에서 긴장을 만들어요.`,
      weight,
      [0, pickup],
      [root, target - 1],
    );
  if (isBassPitch(target + 1))
    add(
      link,
      '위 반음 접근',
      `${destination} 바로 위에서 내려갈 준비를 해요.`,
      weight - 1,
      [0, pickup],
      [inner, target + 1],
    );
  add(
    link,
    '도착음 미리 듣기',
    `${destination} 음을 한발 먼저 짚어요.`,
    weight - 4,
    [0, pickup],
    [lowFifth, target],
  );
  const approach = scaleWalk(target, target < 27 ? 1 : -1, 2, major)[1];
  add(
    link,
    '음계로 연결',
    `${bassName(approach)}에서 ${destination} 쪽으로 이어져요.`,
    weight - 2,
    [0, pickup],
    [fifth, approach],
  );

  const rhythm = '리듬 호응';
  if (kicks.length)
    add(rhythm, '킥과 함께', '킥이 울리는 자리에 근음과 5음을 맞춰요.', 96, kicks, [root, fifth]);
  if (attacks.length)
    add(rhythm, '가락과 함께', '가락의 시작점에 맞춰 베이스를 움직여요.', 92, attacks, [
      root,
      inner,
      fifth,
      inner,
    ]);
  if (melody.length && gaps.length)
    add(rhythm, '가락이 쉴 때', '가락이 비는 박에만 베이스가 들어와요.', 93, gaps, [
      lowFifth,
      root,
    ]);
  add(rhythm, '엇박만 짚기', '첫 박을 비워 약한 위치의 근음을 강조해요.', 75, weak, [root]);
  add(rhythm, '5음으로 답하기', '첫 박은 쉬고 5음부터 번갈아 들어와요.', 76, weak, [fifth, root]);
  add(rhythm, '뒤늦은 진입', '마디 뒤쪽에서 낮은 5음으로 들어와요.', 73, [pickup], [lowFifth]);

  const pedal = '페달 포인트';
  const pedalScore = (pitch: number) => (notes.some((n) => n % 12 === pitch % 12) ? 81 : 62);
  if (before !== undefined)
    add(
      pedal,
      '앞 마디 이어받기',
      `이전 마디의 마지막 음 ${bassName(before)}을 반복해요.`,
      pedalScore(before) + 7,
      anchors,
      [before],
    );
  add(
    pedal,
    '으뜸음 반복',
    `${keyName(song)}의 중심음으로 두 번 맥박을 만들어요.`,
    pedalScore(tonic),
    anchors,
    [tonic],
  );
  add(
    pedal,
    '딸림음 반복',
    '딸림음을 반복해 으뜸음으로 돌아갈 긴장을 만들어요.',
    pedalScore(dominant),
    pulses,
    [dominant],
  );
  add(
    pedal,
    '높은 으뜸음',
    '한 옥타브 높은 으뜸음을 반복해 저음을 가볍게 해요.',
    pedalScore(tonic) - 4,
    pulses,
    [shiftBass(tonic, 12)],
  );
  add(
    pedal,
    '낮은 딸림음',
    '딸림음을 낮게 한 번 짚고 나머지는 비워요.',
    pedalScore(dominant) - 6,
    [0],
    [shiftBass(dominant, -12)],
  );

  return result;
}
