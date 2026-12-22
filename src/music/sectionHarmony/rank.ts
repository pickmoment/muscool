import { CHORDS, type ChordId } from '../chords';
import { barGrid } from '../meter';
import { solfege } from '../pitches';
import { barNotes, type Song } from '../song';
import type { Candidate, Progression, Settings } from './types';

const root = (id: ChordId) => CHORDS[id].root % 12;
const has = (id: ChordId, pitch: number) => CHORDS[id].notes.some((n) => n % 12 === pitch % 12);

// Extract audible melody spans once, including notes held from the previous bar.
// Locked bars still take part in transitions, but their note fit cannot change.
function material(song: Song, idx: number, settings: Settings) {
  const part = song.parts[idx];
  const { starts, steps } = barGrid(song.meter);
  const accent = (step: number) => (step === 0 ? 2 : starts.includes(step) ? 1.5 : 1);
  const locked = new Set(settings.locked);
  const written = settings.bass && part.bassline;
  return part.harmony.chords.map((_, bar) => {
    if (locked.has(bar)) return;
    const melody = settings.melody
      ? barNotes(part, bar).map(({ i, from, to, midi }) => ({
          pitch: midi % 12,
          weight: (to - from) * accent(from) * (1 + part.strengths[i] / 80),
        }))
      : [];
    const bass = written
      ? written
          .slice(bar * steps, (bar + 1) * steps)
          .flatMap((midi, step) =>
            midi === null ? [] : [{ pitch: midi % 12, weight: accent(step) }],
          )
      : [];
    return { melody, bass };
  });
}

function noteFit(chords: Progression['chords'], bars: ReturnType<typeof material>) {
  let melody = 0;
  let melodyTotal = 0;
  let bass = 0;
  let bassTotal = 0;
  chords.forEach((id, bar) => {
    const notes = bars[bar];
    if (!id || !notes) return;
    for (const { pitch, weight } of notes.melody) {
      melodyTotal += weight;
      if (has(id, pitch)) melody += weight;
    }
    for (const { pitch, weight } of notes.bass) {
      bassTotal += weight;
      // A written inversion is still a good match. Passing tones need not be roots.
      if (root(id) === pitch) bass += weight;
      else if (has(id, pitch)) bass += 0.65 * weight;
    }
  });
  return {
    melody: melodyTotal ? melody / melodyTotal : null,
    bass: bassTotal ? bass / bassTotal : null,
  };
}

function motion(a: ChordId, b: ChordId) {
  if (a === b) return 0;
  const distance = (root(b) - root(a) + 12) % 12;
  const majorThird = has(a, root(a) + 4);
  const diminished = has(a, root(a) + 3) && has(a, root(a) + 6);
  const targetTriad = has(b, root(b) + 7) && (has(b, root(b) + 3) || has(b, root(b) + 4));
  if (targetTriad && distance === 5 && majorThird && !has(a, root(a) + 11)) return 1;
  if (targetTriad && distance === 1 && diminished) return 1;
  if (distance === 5 || distance === 7) return 0.75;
  if (CHORDS[a].notes.some((n) => has(b, n))) return 0.6;
  if (distance <= 2 || distance >= 10) return 0.4;
  return 0;
}

// All dimensions are relative to this section. No choice is discarded for
// using a non-chord tone or for omitting a conventional cadence.
export function rank(
  song: Song,
  idx: number,
  settings: Settings,
  choices: Progression[],
): Candidate[] {
  const bars = material(song, idx, settings);
  const before = settings.connect && song.parts[idx - 1]?.harmony.chords.at(-1);
  const after = settings.connect && song.parts[idx + 1]?.harmony.chords[0];
  return choices
    .map((choice) => {
      const { pattern, chords } = choice;
      const first = chords[0];
      const last = chords.at(-1);
      const reasons: string[] = [];
      let score = 0;
      if (settings.mood !== '자유' && pattern.moods.includes(settings.mood)) {
        score += 22;
        reasons.push(`‘${settings.mood}’에 맞춘 진행이에요.`);
      }
      const { melody, bass } = noteFit(chords, bars);
      if (melody !== null) {
        score += 32 * melody;
        if (melody >= 0.7) reasons.push('가락의 주요 음과 잘 맞아요.');
        else if (melody < 0.35) reasons.push('가락과 화음이 공유하는 음이 적어요.');
      }
      if (bass !== null) {
        score += 24 * bass;
        if (bass >= 0.6) reasons.push('직접 넣은 베이스와 잘 맞아요.');
        else if (bass < 0.3) reasons.push('베이스에 화음 밖의 음이 많아요.');
      }
      function boundary(a: ChordId, b: ChordId, side: string) {
        const value = motion(a, b);
        if (a === b) {
          score += 6;
          reasons.push(`${side} 구간과 ${a} 화음을 이어 써요.`);
        } else {
          score += value * 10;
          if (value === 1) reasons.push(`${side} 구간과 이어지는 ${a} → ${b} 진행이에요.`);
        }
      }
      if (before && first) boundary(before, first, '앞');
      if (last && after) boundary(last, after, '다음');

      let flow = 0;
      let pairs = 0;
      let detail = '';
      chords.forEach((id, i) => {
        const previous = chords[i - 1];
        if (!id || !previous) return;
        const value = motion(previous, id);
        flow += value;
        pairs++;
        if (value === 1) {
          const target = root(id);
          detail = `${previous}의 ${solfege[(target + 11) % 12]}에서 ${id}의 ${solfege[target]}까지 반음 차이예요.`;
        } else if (!detail && value === 0.75) {
          detail = `${previous} → ${id}의 근음은 5도 관계예요.`;
        } else if (!detail && value === 0.6) {
          detail = `${previous} → ${id}에 공통음이 있어요.`;
        }
      });
      if (pairs) score += (8 * flow) / pairs;
      if (settings.development === '순환' && last && first && chords.length > 1) {
        // A loop's last transition matters at least as much as its internal flow.
        const loop = motion(last, first);
        score += 10 * loop;
        if (loop === 1) reasons.push(`${last}에서 처음의 ${first} 화음으로 이어져요.`);
      }
      if (
        last &&
        root(last) === (song.tonic ?? 0) &&
        has(last, root(last) + (song.minor ? 3 : 4)) &&
        has(last, root(last) + 7) &&
        (settings.development === '종지' || settings.development === '해소')
      ) {
        score += 6;
        reasons.push('으뜸화음으로 마무리해요.');
      }
      if (detail && !reasons.length) reasons.push(detail);
      return { ...choice, score, reasons };
    })
    .sort((a, b) => b.score - a.score);
}
