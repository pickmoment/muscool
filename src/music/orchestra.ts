import { isInstrument, type Instrument } from './instruments';
import { isPitch } from './pitches';
import type { Part } from './song';
import { energyAt } from './texture';

export const maxVoices = 4;
const styles = ['pad', 'strings', 'strum', 'arp', 'octave', 'third', 'answer', 'sub'] as const;
export type Style = (typeof styles)[number];
export type AnswerNote = { at: number; midi: number; length: number; strength: number };
export type Voice = {
  style: Style;
  instrument: Instrument;
  volume: number;
  threshold: number;
  muted: boolean;
  bars: (boolean | null)[];
  // A null bar follows the automatic answer. An empty array is a written rest.
  answers?: (AnswerNote[] | null)[];
};

export function enabled(part: Part, voice: Voice, bar: number): boolean {
  return (
    !voice.muted && voice.volume > 0 && (voice.bars[bar] ?? energyAt(part, bar) >= voice.threshold)
  );
}

const percent = (n: unknown): n is number =>
  typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 100;

export function parseOrchestra(value: unknown, bars: number, steps: number): Voice[] {
  const error = '추가 악기 편성과 마디별 설정을 확인해 주세요.';
  if (!Array.isArray(value) || value.length > maxVoices) throw Error(error);
  return Array.from(value, (item: unknown) => {
    if (typeof item !== 'object' || !item || Object.getPrototypeOf(item) !== Object.prototype)
      throw Error(error);
    const voice = item as Partial<Voice>;
    if (
      Object.keys(voice).some(
        (key) =>
          !['style', 'instrument', 'volume', 'threshold', 'muted', 'bars', 'answers'].includes(key),
      ) ||
      !voice.style ||
      !styles.includes(voice.style) ||
      !isInstrument(voice.instrument) ||
      !percent(voice.volume) ||
      !percent(voice.threshold) ||
      typeof voice.muted !== 'boolean' ||
      !Array.isArray(voice.bars) ||
      voice.bars.length !== bars
    )
      throw Error(error);
    const states = Array.from(voice.bars, (state) => {
      if (state !== null && typeof state !== 'boolean') throw Error(error);
      return state;
    });
    let answers: Voice['answers'];
    if (Object.hasOwn(voice, 'answers')) {
      if (
        voice.style !== 'answer' ||
        !Array.isArray(voice.answers) ||
        voice.answers.length !== bars
      )
        throw Error(error);
      answers = Array.from(voice.answers, (bar: unknown) => {
        if (bar === null) return null;
        if (!Array.isArray(bar) || bar.length > steps) throw Error(error);
        let previous = -1;
        return Array.from(bar, (item: unknown) => {
          if (!item || typeof item !== 'object' || Object.getPrototypeOf(item) !== Object.prototype)
            throw Error(error);
          const { at, midi, length, strength } = item as AnswerNote;
          if (
            Object.keys(item).length !== 4 ||
            !Number.isInteger(at) ||
            at <= previous ||
            at >= steps ||
            !isPitch(midi) ||
            !Number.isInteger(length) ||
            length < 1 ||
            at + length > steps ||
            !percent(strength) ||
            strength < 1
          )
            throw Error(error);
          previous = at;
          return { at, midi, length, strength };
        });
      });
    }
    return {
      style: voice.style,
      instrument: voice.instrument,
      volume: voice.volume,
      threshold: voice.threshold,
      muted: voice.muted,
      bars: states,
      ...(answers && { answers }),
    };
  });
}
