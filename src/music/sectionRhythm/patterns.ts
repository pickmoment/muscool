import type { Grid, Hits, Pattern } from './types';

// Each token is one beat. Its length sets the subdivision, x strikes and . rests.
// Keep the five lanes together in kick, snare, hat, chords, bass order.
type Score = [kick: string, snare: string, hat: string, chords: string, bass: string];
const rest = '. . . .';
const down = 'x . . .';
const halves = 'x . x .';
const back = '. x . x';
const beats = 'x x x x';
const off = '.x .x .x .x';
const eighths = 'xx xx xx xx';
const sixteenths = 'xxxx xxxx xxxx xxxx';
const shuffle = 'x.x x.x x.x x.x';
const tresillo = 'x .x . x';
const scores = new Map<string, Score>();

function preset(
  id: string,
  genre: string,
  name: string,
  description: string,
  style: Pattern['style'],
  score: Score,
): Pattern {
  scores.set(id, score);
  return { id, genre, name, description, style };
}

export const patterns: Pattern[] = [
  preset(
    'pop-straight',
    '팝',
    '스트레이트',
    '고른 하이햇 아래 킥과 베이스가 함께 움직여요.',
    'pop-steady',
    ['x . xx .', back, eighths, halves, 'x . xx .'],
  ),
  preset(
    'pop-bounce',
    '팝',
    '바운스',
    '박 사이에 화음을 넣고 마디 끝에서 킥이 한 번 더 튀어요.',
    'pop-lively',
    ['x .x x .x', back, off, 'x .x .x .x', 'x .x x .x'],
  ),
  preset(
    'pop-dance',
    '팝',
    '댄스 팝',
    '매 박을 짚는 킥 위에 짧은 화음과 당긴 저음을 겹쳐요.',
    'pop-lively',
    [beats, back, 'xx .x xx .x', 'xx .x x .x', 'x ..xx x .x'],
  ),

  preset(
    'rock-backbeat',
    '록',
    '백비트',
    '두 번째와 네 번째 박의 스네어를 파워 코드로 받쳐요.',
    'rock-backbeat',
    ['xx . xx .', back, eighths, beats, eighths],
  ),
  preset(
    'rock-drive',
    '록',
    '드라이브',
    '킥과 파워 코드를 같은 위치에서 당겨 쳐요.',
    'rock-driving',
    ['x..x .x x..x .x', '. x . x..x', eighths, 'x..x .x x..x .x', 'x.xx .x x.xx .x'],
  ),
  preset(
    'rock-halftime',
    '록',
    '하프타임',
    '스네어 간격을 넓히고 낮은 기타와 킥을 묵직하게 겹쳐요.',
    'rock-backbeat',
    ['xx .x . .x', '. . x .', beats, 'x .x x .', 'xx .x x .x'],
  ),

  preset(
    'ballad-piano',
    '발라드',
    '피아노 아르페지오',
    '드럼을 쉬고 낮은 한 음 위에 화음을 길게 펼쳐요.',
    'ballad-open',
    [rest, rest, rest, down, down],
  ),
  preset(
    'ballad-rise',
    '발라드',
    '파워 발라드',
    '베이스와 펼친 화음이 번갈아 들어오고 끝에서 스네어가 답해요.',
    'ballad-rise',
    [halves, '. . . x', back, halves, 'x .x x .x'],
  ),
  preset(
    'ballad-triplets',
    '발라드',
    '세 갈래 발라드',
    '하이햇으로 큰 박을 셋으로 나누고 화음을 부드럽게 펼쳐요.',
    'ballad-rise',
    ['x ..x x .', back, 'xxx xxx xxx xxx', halves, 'x ..x x ..x'],
  ),

  preset(
    'jazz-swing',
    '재즈',
    '스윙',
    '짝수 박 끝을 늦게 짚고 베이스는 매 박을 걸어요.',
    'bossa-sync',
    [down, back, 'x x.x x x.x', 'x ..x . x', beats],
  ),
  preset(
    'jazz-shuffle',
    '재즈',
    '셔플',
    '세 등분한 박의 첫째와 셋째에 긴 소리와 짧은 소리를 번갈아 놓아요.',
    'pop-lively',
    ['x ..x x ..x', back, shuffle, '..x x ..x x', shuffle],
  ),
  preset(
    'jazz-waltz',
    '재즈',
    '재즈 왈츠',
    '3/4에서 첫 저음 뒤로 엇갈리는 화음과 하이햇을 들어 보세요.',
    'bossa-sync',
    [down, '. . x .', 'x x.x x x.x', '. x ..x x', 'x . x .'],
  ),

  preset(
    'hiphop-boombap',
    '힙합',
    '붐뱁',
    '스네어를 또렷하게 두고 킥과 베이스를 박 사이로 당겨요.',
    'hiphop-pocket',
    ['x ...x .x .', back, 'xx .x xx .x', 'x . .x .', 'x ...x .x .'],
  ),
  preset(
    'hiphop-trap',
    '힙합',
    '트랩',
    '넓은 스네어 간격 사이로 하이햇을 잘게 몰아쳐요.',
    'hiphop-halftime',
    ['x .x ...x .x', '. . x .', 'xx x.xx xx xxxx', 'x .x . .', 'x .x ...x .x'],
  ),
  preset(
    'hiphop-lofi',
    '힙합',
    '로파이',
    '성긴 하이햇과 뒤로 기운 화음 사이에 여백을 둬요.',
    'hiphop-pocket',
    ['x . x.x .', back, 'x ..x . x.x', '..x . ..x .', halves],
  ),

  preset(
    'edm-house',
    'EDM',
    '하우스',
    '매 박의 킥과 엇박 하이햇 사이에 짧은 화음이 들어와요.',
    'house-pulse',
    [beats, back, off, off, 'x..x .x x..x .x'],
  ),
  preset(
    'edm-trance',
    'EDM',
    '트랜스',
    '킥이 울린 다음 칸부터 베이스가 세 번씩 달려요.',
    'house-pulse',
    [beats, back, '..xx .x ..xx .x', halves, '.xxx .xxx .xxx .xxx'],
  ),
  preset(
    'edm-breakbeat',
    'EDM',
    '브레이크비트',
    '두 번째 킥을 뒤로 밀고 짧은 스네어를 사이에 넣어요.',
    'pop-lively',
    ['x .x .x .', '. x..x .x x', 'xx x.xx xx x.xx', 'x .x . .x', 'x .x .x ...x'],
  ),

  preset(
    'latin-bossa',
    '라틴',
    '보사노바',
    '두 박마다 울리는 저음 위로 화음과 스네어를 당겨 쳐요.',
    'bossa-sync',
    ['x .x x .x', '...x .x .x .x..', eighths, 'x..x .x .x .x..', halves],
  ),
  preset(
    'latin-samba',
    '라틴',
    '삼바',
    '고른 하이햇 밑에서 킥이 큰 박 직전에 한 번 더 울려요.',
    'bossa-sync',
    ['x ...x x ...x', '.x.x ..x. .x.x ..x.', sixteenths, '.x x..x .x x..x', 'x ...x x ...x'],
  ),
  preset(
    'latin-tresillo',
    '라틴',
    '트레시요',
    '여덟 칸을 3+3+2로 묶고 저음과 킥으로 강세를 맞춰요.',
    'bossa-sync',
    [tresillo, '. x . .x', eighths, '.x x .x x', tresillo],
  ),

  preset(
    'funk-sixteenth',
    '펑크·R&B',
    '16비트 펑크',
    '잘게 나눈 하이햇 아래 킥과 짧은 화음이 주고받아요.',
    'pop-lively',
    ['x..x .x .x.. ..x.', '. x .x x', sixteenths, '.x.x x..x .x.x x..x', 'x..x .x ..xx .x'],
  ),
  preset(
    'rnb-soul',
    '펑크·R&B',
    '네오 소울',
    '늦게 짚는 하이햇과 빈 박을 남긴 저음으로 여유를 줘요.',
    'hiphop-pocket',
    ['x ..x . x.x', back, 'x.x ..x x.x .', '. x.x . ..x', 'x ..x .x .'],
  ),
  preset(
    'funk-disco',
    '펑크·R&B',
    '디스코',
    '고른 킥과 촘촘한 베이스 위에 짧은 화음을 반복해요.',
    'pop-lively',
    [beats, back, '.x x.xx .x x.xx', '.x.x .x .x.x .x', eighths],
  ),

  preset(
    'reggae-one-drop',
    '레게',
    '원 드롭',
    '첫 킥을 비우고 세 번째 박에 킥과 스네어를 함께 놓아요.',
    'pop-lively',
    ['. . x .', '. . x .', eighths, off, 'x .x . x'],
  ),
  preset(
    'reggae-rockers',
    '레게',
    '로커스',
    '첫 박과 중간의 킥 위로 엇박 화음을 짧게 끊어요.',
    'pop-lively',
    [halves, '. . x .', 'x xx x xx', off, 'x .x xx .'],
  ),
  preset(
    'reggae-steppers',
    '레게',
    '스테퍼스',
    '매 박마다 킥을 놓고 늦은 하이햇과 엇박 화음을 겹쳐요.',
    'house-pulse',
    [beats, '. . x .', shuffle, off, 'x . .x x'],
  ),

  preset(
    'classical-waltz',
    '클래식',
    '왈츠',
    '3/4에서 첫 박의 베이스에 이어 두 번의 화음이 답해요.',
    'pop-steady',
    [rest, rest, rest, '. x x x', down],
  ),
  preset(
    'classical-march',
    '클래식',
    '행진곡',
    '저음과 화음이 번갈아 걷고 스네어가 끝을 장식해요.',
    'pop-steady',
    [halves, 'x xx x xxxx', rest, back, halves],
  ),
  preset(
    'classical-arpeggio',
    '클래식',
    '분산 화음',
    '드럼 없이 각 박에서 화음을 펼쳐 일정한 움직임을 만들어요.',
    'chamber-line',
    [rest, rest, rest, beats, halves],
  ),

  preset(
    'film-pulse',
    '영화음악',
    '심장 박동',
    '긴 화음 아래 가까이 붙은 두 번의 낮은 북소리를 놓아요.',
    'film-arc',
    ['xx . . .', rest, rest, down, halves],
  ),
  preset(
    'film-chase',
    '영화음악',
    '추격',
    '짧게 반복하는 화음 위에 불규칙한 북소리를 겹쳐요.',
    'rock-driving',
    ['x..x .x x ..xx', '. .x . x..x', beats, eighths, tresillo],
  ),
  preset(
    'film-suspense',
    '영화음악',
    '긴장과 여운',
    '저음이 먼저 울리고 뒤늦게 들어온 화음이 길게 남아요.',
    'film-arc',
    ['x . . .x', '. . . ...x', '. . x .', '. x . .', 'x . . .x'],
  ),
];

// Retain the meter's beat boundaries, including the longer group of a 7/8 bar.
// In 3/8 the three written eighths are the pulses. Waltzes can also play one
// bass/chord/chord figure per dotted beat of a compound meter.
function pulses(pattern: Pattern, grid: Grid) {
  const triple = grid.denominator === 8 && grid.numerator === grid.starts.length * 3;
  if (grid.starts.length === 1 || (triple && pattern.id.endsWith('-waltz'))) {
    const width = grid.steps / grid.numerator;
    return Array.from({ length: grid.numerator }, (_, i) => ({
      start: i * width,
      width,
      source: i % 3,
    }));
  }
  // Extend a four-beat groove to 5/4 as 3+2, keeping its closing gesture.
  return grid.starts.map((start, i) => ({
    start,
    width: grid.beats[i],
    source: grid.starts.length === 5 ? [0, 1, 2, 0, 3][i] : i,
  }));
}

export function patternHits(pattern: Pattern, grid: Grid): Hits {
  const score = scores.get(pattern.id);
  if (!score) throw new Error('등록되지 않은 리듬입니다.');
  const groups = pulses(pattern, grid);
  function row(line: string) {
    const tokens = line.split(' ');
    const hits = new Set<number>();
    for (const { start, width, source } of groups) {
      const token = tokens[source];
      for (let i = 0; i < token.length; i++) {
        if (token[i] !== 'x') continue;
        // Coarse grids may merge strikes but never push them into the next beat.
        hits.add(start + Math.min(width - 1, Math.round((i * width) / token.length)));
      }
    }
    // A short bar can omit the only snare or kick, e.g. a one-drop in 2/4.
    if (!hits.size && line !== rest) hits.add(groups.at(-1)!.start);
    return [...hits];
  }
  const [kick, snare, hat, chords, bass] = score.map(row);
  return { kick, snare, hat, chords, bass };
}
