import type { Example } from '../../content/theory/types';
import { changeMeter, newSong } from '../../music/song';
import { isPitch } from '../../music/pitches';
import type { AnswerNote } from '../../music/orchestra';
import { barGrid } from '../../music/meter';

export const sounds = {
  piano: '피아노',
  flute: '플루트',
  strings: '스트링',
  guitar: '기타',
  bass: '베이스',
};
export function instrument(ex: Example, row: number) {
  const name = row ? (ex.second ?? 'strings') : (ex.sound ?? 'piano');
  return name === 'bass' ? 'fingerBass' : name;
}
export function rows(ex: Example) {
  return ex.score.split('|').map((line) => line.trim().split(/\s+/));
}
export function pitches(token: string) {
  return token === '-' || token === '_' ? [] : token.replace(/^!/, '').split('+').map(Number);
}
export const width = (row: string[]) => Math.max(1, ...row.map((t) => pitches(t).length));
export function sameMusic(a: Example, b: Example) {
  return (
    (a.bpm ?? 96) === (b.bpm ?? 96) &&
    (a.division ?? 1) === (b.division ?? 1) &&
    instrument(a, 0) === instrument(b, 0) &&
    instrument(a, 1) === instrument(b, 1) &&
    rows(a).map(normalize).join('|') === rows(b).map(normalize).join('|')
  );
}
export const channels = (lines: string[][]) => lines.reduce((n, line) => n + width(line), 0);
export function validExample(ex: Example) {
  if (
    !ex ||
    typeof ex.score !== 'string' ||
    ex.score.length > 1200 ||
    typeof ex.label !== 'string' ||
    (ex.meter !== undefined && !['2/4', '3/4', '4/4', '6/8'].includes(ex.meter)) ||
    ![1, 2, 3, 4].includes(ex.division ?? 1) ||
    (ex.bpm !== undefined && (!Number.isInteger(ex.bpm) || ex.bpm < 50 || ex.bpm > 180)) ||
    [ex.sound, ex.second].some((s) => s !== undefined && !Object.hasOwn(sounds, s))
  )
    return false;
  const lines = rows(ex);
  return (
    lines.length <= 2 &&
    channels(lines) <= 5 &&
    lines.every(
      (line) =>
        line.length <= 32 &&
        line.every(
          (token, i) =>
            token === '-' ||
            (token === '_' && i > 0 && line[i - 1] !== '-') ||
            (/^!?\d+(\+\d+)*$/.test(token) && pitches(token).every(isPitch)),
        ),
    )
  );
}
export function normalize(line: string[]) {
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '_' && (!i || line[i - 1] === '-')) line[i] = '-';
  }
  return line.join(' ');
}
export function timing(ex: Example) {
  const division = ex.division ?? 1;
  const compound = ex.meter === '6/8' && division === 3 && (ex.bpm ?? 96) <= 146;
  const signature = ex.meter === '6/8' && !compound ? '4/4' : (ex.meter ?? '4/4');
  const grid = compound ? 2 : division === 3 ? 3 : 4;
  const stride = compound ? grid : grid / division;
  return { stride, grid, signature, compound } as const;
}
export function compile(ex: Example, title = ex.label) {
  const lines = rows(ex);
  const pulses = Math.max(...lines.map((row) => row.length));
  const { stride, grid, signature, compound } = timing(ex);
  const end = pulses * stride;
  const size = barGrid({ signature, division: grid }).steps;
  const bars = Math.ceil(end / size);
  const song = changeMeter(newSong(-1, bars), { signature, division: grid })!;
  song.name = title.slice(0, 60);
  song.bpm = Math.round((ex.bpm ?? 96) * (compound ? 1.5 : 1));
  const part = song.parts[0];
  part.instrument = instrument(ex, 0);
  part.orchestra = [];
  part.volumes.melody = 0.68;
  // Each column of a stack has its own monophonic track. Explicit empty bars suppress generated answers.
  lines.forEach((line, voice) => {
    for (let col = 0; col < width(line); col++) {
      const main = !voice && !col;
      const answers: AnswerNote[][] = Array.from({ length: bars }, () => []);
      if (!main)
        part.orchestra!.push({
          instrument: instrument(ex, voice),
          style: 'answer',
          volume: 76,
          threshold: 0,
          muted: false,
          bars: Array(bars).fill(true),
          answers,
        });
      line.forEach((token, i) => {
        const midi = pitches(token)[col];
        if (midi === undefined) return;
        let length = stride;
        while (line[i + length / stride] === '_') length += stride;
        const strength = token.startsWith('!') ? 100 : 64;
        let pos = i * stride;
        // Studio notes are bounded by the bar on additional tracks.
        while (length > 0) {
          const at = pos % size;
          const span = Math.min(length, main ? size : size - at);
          if (main) {
            part.melody[pos] = midi;
            part.strengths[pos] = strength;
            part.lengths[pos] = span;
          } else answers[Math.floor(pos / size)].push({ midi, at, length: span, strength });
          pos += span;
          length -= span;
        }
      });
    }
  });
  return { song, end, stride };
}
