import { CHORDS, shiftChord, type ChordId } from '../chords';
import { pitchName } from '../pitches';
import { barNotes } from '../song';
import { commonTriads, keyName, triads } from '../tonality';
import type { Context } from './types';

type Style = 'dominant' | 'pivot' | 'chromatic' | 'modulate';
const root = (id: ChordId) => CHORDS[id].root % 12;
const has = (id: ChordId, pitch: number) => CHORDS[id].notes.some((n) => n % 12 === pitch % 12);

// A local arrival is a hypothesis for this cadence only. Suspended chords
// and bare melody notes borrow their third from the current key if possible.
function arrival({ song, right }: Context) {
  const chord = right.harmony.chords.find((id) => id !== null);
  const note = right.melody.find((n) => n !== null);
  const tonic = chord ? root(chord) : note !== undefined ? note % 12 : (song.tonic ?? 0);
  const inKey = triads(song).find((id) => root(id) === tonic);
  const quality = chord && (has(chord, tonic + 3) || has(chord, tonic + 4)) ? chord : inKey;
  const minor = quality ? has(quality, tonic + 3) : !!song.minor;
  const basis = chord
    ? '다음 구간의 첫 화음 ' + chord
    : note !== undefined
      ? '다음 구간의 첫 음 ' + pitchName(note)
      : '곡의 으뜸화음 ' + triads(song)[0];
  return { tonic, minor, basis, chord };
}

function pickPivot(ctx: Context, key: ReturnType<typeof arrival>) {
  const { song, left, insert } = ctx;
  const shared = commonTriads(song, key);
  const previous = left.harmony.chords.at(insert ? -1 : -2);
  const melody = insert ? [] : barNotes(left, left.harmony.chords.length - 1);
  const [, two, three, four, five, six, seven] = triads(key);
  const order = key.minor ? [four, six, seven, five, three] : [two, four, six, five, three];
  // Prefer a predominant with common tones on the way in. A long note
  // already sounding in the edited bar takes priority over that preference.
  function fit(id: ChordId) {
    const common = previous ? CHORDS[previous].notes.filter((n) => has(id, n)).length : 0;
    const duration = melody.reduce((sum, n) => sum + (has(id, n.midi) ? n.to - n.from : 0), 0);
    return duration + common * 0.5 - (id === previous ? 2 : 0);
  }
  return order.filter((id) => shared.includes(id)).sort((a, b) => fit(b) - fit(a))[0];
}

export function writeHarmony(ctx: Context, style: Style): string | null {
  const { song, target, insert } = ctx;
  const chords = target.harmony.chords;
  const count = insert ? chords.length : 1;
  if (count < 1 || count > 4) return null;
  const key = arrival(ctx);
  const { tonic, minor, basis, chord } = key;
  const move = (id: ChordId) => shiftChord(id, tonic);
  const dominant = move('G7');
  const second = move(minor ? 'Dm7b5' : 'Dm7');
  const sixth = move(minor ? 'Ab' : 'Am');
  const fourth = move(minor ? 'Fm' : 'F');
  const same = tonic === (song.tonic ?? 0) && minor === !!song.minor;
  let line: ChordId[];
  let detail: string;
  switch (style) {
    case 'dominant':
      line = [sixth, fourth, move('Gsus4'), dominant];
      detail = `${basis} 앞에 도미넌트 ${dominant} 화음을 놓아요.`;
      break;
    case 'chromatic':
      line = [move('Em7'), move('Ebm7'), second, move('C#7')];
      detail = `${basis}까지 근음이 반음씩 내려가요.`;
      break;
    case 'pivot': {
      const pivot = pickPivot(ctx, key);
      if (!pivot) return null;
      line = [pivot];
      if (count === 4) {
        const [home, , , subdominant] = triads(song);
        line.unshift(pivot === home ? subdominant : home);
      }
      if (count >= 3) line.push(root(pivot) === root(second) ? move('Gsus4') : second);
      if (count >= 2) line.push(dominant);
      detail = same
        ? `${keyName(key)} 안에서 ${pivot} 화음으로 ${basis}에 다가가요.`
        : `${basis} 기준으로 ${keyName(song)}와 ${keyName(key)}에 공통인 ${pivot} 화음을 써요.`;
      break;
    }
    case 'modulate':
      if (count < 2 || same || (chord && !has(chord, tonic + 7))) return null;
      line = [sixth, move('A7'), second, dominant];
      detail = `${basis} 기준으로 ${keyName(key)}에 다가가요. 곡의 조성은 유지해요.`;
      break;
  }
  // Change only chord IDs. Automatic bass follows their roots while written
  // bass, backing articulation, hit positions and the neighbouring parts stay intact.
  chords.splice(chords.length - count, count, ...line.slice(-count));
  return detail;
}
