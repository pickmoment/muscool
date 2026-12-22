import type { barGrid } from '../meter';
import type { BackingStyleId, ChordMode } from '../backing';

export type Grid = ReturnType<typeof barGrid>;
export type Hits = Record<'kick' | 'snare' | 'hat' | 'chords' | 'bass', number[]>;
export type Pattern = {
  id: string;
  genre: string;
  name: string;
  description: string;
  style: BackingStyleId;
  [key: string]: unknown;
};
export type Development = 'steady' | 'rise' | 'fall' | 'vary' | 'answer' | 'fill' | 'break';
export type BassMode = 'root' | 'octave' | 'walk' | 'keep';
export type Layer = 'drums' | 'bass' | 'chords' | 'melody';
export type BarPlan = { label: string; hits: Hits };
export type Settings = {
  development: Development;
  cycle: 2 | 4 | 8;
  density: number;
  variation: number;
  swing: number;
  fill: boolean;
  followEnergy: boolean;
  layers: Layer[];
  bassMode: BassMode;
  chordMode: ChordMode | 'style';
  protect: boolean;
  locked: number[];
};
