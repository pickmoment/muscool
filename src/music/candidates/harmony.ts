import { CHORDS, shiftChord, type ChordId } from '../chords';
import { barNotes } from '../song';
import { triads } from '../tonality';
import { roots } from '../pitches';
import type { Context, Suggestion } from './context';

const root = (id: ChordId) => CHORDS[id].root % 12;
const has = (id: ChordId, midi: number) => CHORDS[id].notes.some((n) => n % 12 === midi % 12);
const dominant = (target: ChordId) => shiftChord('G7', root(target));

export default function harmony({
  song,
  part,
  bar,
  prev,
  next,
  grid,
  sevenths,
}: Context): Suggestion[] {
  const before = prev?.part.harmony.chords[prev.bar];
  const after = next?.part.harmony.chords[next.bar];
  const degrees = triads(song);
  const [home, , , sub, , sixth] = degrees;
  const destination = after ?? home;
  const tonic = song.tonic ?? 0;
  const notes = barNotes(part, bar).map(({ midi, from, to }) => ({
    midi,
    weight: to - from + (grid.starts.includes(from) ? 2 : 0),
  }));
  const total = notes.reduce((sum, n) => sum + n.weight, 0);
  const bass = part.bassline
    ?.slice(bar * grid.steps, (bar + 1) * grid.steps)
    .find((n) => n !== null);
  const suggestions: Suggestion[] = [];
  const ending = !next || (part.role === '마무리' && bar === part.harmony.chords.length - 1);
  const toKey = (id: ChordId) => shiftChord(id, tonic);

  function offer(chord: ChordId, group: string, base: number, description: string) {
    const matching = notes.filter((n) => has(chord, n.midi));
    const fit = matching.reduce((sum, n) => sum + n.weight, 0);
    const seventh = chord.endsWith('7') || chord.endsWith('m7b5');
    const resolves =
      before &&
      root(before) === root(dominant(chord)) &&
      has(before, root(before) + 4) &&
      (has(chord, root(chord) + 4) || has(chord, root(chord) + 3));
    const leads = after && chord === dominant(after);
    const tonicRoot = root(chord) === tonic;
    let score = base + (total ? (36 * fit) / total - 20 : 0);
    if (bass != null) score += root(chord) === bass % 12 ? 12 : has(chord, bass) ? 4 : -10;
    if (before === chord || after === chord) score -= 12;
    if (resolves) score += 17;
    if (leads) score += 20;
    if (before === dominant(home) && root(chord) === root(sixth)) score += 9;
    if (ending && tonicRoot) score += 9;
    if (sevenths && seventh) score += 13;
    if (before && after && [before, after].every((c) => CHORDS[c].notes.some((n) => has(chord, n))))
      score += 3;
    const overlap = [...new Set(matching.map((n) => roots[n.midi % 12]))];
    const context = resolves
      ? before + '의 긴장을 풀어요.'
      : leads
        ? after + '로 이끄는 딸림7화음이에요.'
        : before === dominant(home) && chord === sixth
          ? before + '에서 ' + home + ' 대신 ' + sixth + '로 비껴가요.'
          : description;
    const detail = total
      ? overlap.length
        ? ' 가락과 ' + overlap.join('·') + ' 음을 공유해요.'
        : ' 가락과 공통음이 없어 긴장이 커져요.'
      : bass != null && root(chord) === bass % 12
        ? ' 첫 베이스 음과 근음이 같아요.'
        : '';
    suggestions.push({
      element: '화음',
      chord,
      group,
      score: Math.min(100, Math.max(0, score * 0.72)),
      title: chord + ' · ' + CHORDS[chord].quality,
      reason: context + detail,
    });
  }

  const functions = [
    '조성의 중심을 잡아요.',
    '딸림화음으로 이어 가기 좋아요.',
    '중심 화음과 두 음을 공유해요.',
    '중심에서 한 걸음 벗어나요.',
    '으뜸화음으로 돌아갈 준비를 해요.',
    '으뜸화음과 두 음을 공유해요.',
    '다음 화음으로 움직일 힘을 더해요.',
  ];
  const extensions: ChordId[] = song.minor
    ? ['Cm7', 'Dm7b5', 'Ebmaj7', 'Fm7', 'Gm7', 'Abmaj7', 'Bb7']
    : ['Cmaj7', 'Dm7', 'Em7', 'Fmaj7', 'G7', 'Am7', 'Bm7b5'];
  degrees.forEach((id, i) => {
    const weight = [67, 56, 53, 61, 60, 58, 48][i];
    const bridge = after && root(after) === root(dominant(home)) && (i === 1 || id === sub);
    const phrase = bridge ? after + '로 이어지는 버금딸림 기능을 해요.' : functions[i];
    offer(id, '기본 진행', weight + (bridge ? 10 : 0), phrase);
    const seventh = toKey(extensions[i]);
    offer(seventh, '7화음', weight - 6 + (bridge ? 10 : 0), phrase);
  });
  const target = dominant(destination);
  offer(target, '긴장과 해결', after ? 59 : 51, destination + '로 향하는 딸림7화음이에요.');
  offer(
    shiftChord('Bdim7', root(destination)),
    '긴장과 해결',
    47,
    destination + '의 근음 바로 아래에서 반음 위로 이끌어요.',
  );
  offer(
    shiftChord('C#7', root(destination)),
    '긴장과 해결',
    43,
    target + '을 대신해 ' + destination + '까지 근음이 반음 내려가요.',
  );
  for (const id of [home, sub, degrees[4], sixth]) {
    offer(dominant(id), '긴장과 해결', id === home ? 57 : 44, id + '로 향하는 딸림7화음이에요.');
  }
  const borrowed: ChordId[] = song.minor
    ? ['C', 'F', 'Am', 'Dm', 'Em', 'Cmaj7']
    : ['Cm', 'Fm', 'Ab', 'Bb', 'Eb', 'Gm'];
  for (const id of borrowed) {
    const c = toKey(id);
    offer(
      c,
      '다른 조의 색채',
      id === 'Fm' && after === home ? 64 : 42,
      '같은 으뜸음의 ' + (song.minor ? '장조' : '단조') + '에서 빌려 온 화음이에요.',
    );
  }
  const colors: ChordId[] = song.minor
    ? ['Cm6', 'Cmadd9', 'Cm9', 'Fm9', 'Ebmaj9']
    : ['C6', 'Cadd9', 'Cmaj9', 'Dm9', 'Fmaj9'];
  for (const id of colors) {
    const c = toKey(id);
    offer(
      c,
      '확장과 여운',
      root(c) === tonic ? 54 : 49,
      (id.endsWith('6') ? '6도' : '9도') + '를 더해 같은 근음 위에 다른 색을 입혀요.',
    );
  }
  for (const id of ['G9', 'G11', 'G13'] as const)
    offer(
      shiftChord(id, root(destination)),
      '확장과 여운',
      after ? 56 : 44,
      target + '의 긴장에 높은 음을 더해요.',
    );
  for (const id of ['Csus2', 'Csus4', 'Caug'] as const) {
    const c = shiftChord(id, root(destination));
    offer(
      c,
      '긴장과 해결',
      after ? 49 : 42,
      id === 'Caug'
        ? '5도를 반음 높여 불안정한 울림을 만들어요.'
        : '3도 자리를 비워 장단의 결정을 잠시 미뤄요.',
    );
  }
  return suggestions;
}
