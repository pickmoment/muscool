import type { barGrid } from '../meter';
import type { Part, Song } from '../song';

export type Context = {
  song: Song;
  left: Part;
  right: Part;
  target: Part;
  insert: boolean;
  grid: ReturnType<typeof barGrid>;
};
