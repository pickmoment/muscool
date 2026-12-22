import { isInstrument, type Instrument } from './instruments';
import type { Part } from './song';
import { energyAt } from './texture';

export const maxVoices = 4;
const styles = ['pad', 'strings', 'strum', 'arp', 'octave', 'third', 'answer', 'sub'] as const;
export type Style = (typeof styles)[number];
export type Voice = {
  style: Style;
  instrument: Instrument;
  volume: number;
  threshold: number;
  muted: boolean;
  bars: (boolean | null)[];
};

export function enabled(part: Part, voice: Voice, bar: number): boolean {
  return (
    !voice.muted && voice.volume > 0 && (voice.bars[bar] ?? energyAt(part, bar) >= voice.threshold)
  );
}

const percent = (n: unknown): n is number =>
  typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 100;

export function parseOrchestra(value: unknown, bars: number): Voice[] {
  const error = '추가 악기 편성과 마디별 설정을 확인해 주세요.';
  if (!Array.isArray(value) || value.length > maxVoices) throw Error(error);
  return Array.from(value, (item: unknown) => {
    if (typeof item !== 'object' || !item || Object.getPrototypeOf(item) !== Object.prototype)
      throw Error(error);
    const voice = item as Partial<Voice>;
    if (
      Object.keys(voice).length !== 6 ||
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
    return {
      style: voice.style,
      instrument: voice.instrument,
      volume: voice.volume,
      threshold: voice.threshold,
      muted: voice.muted,
      bars: states,
    };
  });
}
