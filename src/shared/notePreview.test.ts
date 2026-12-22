import { expect, it } from 'vitest';
import { newSong } from '../music/song';
import { previewBar, previewRange } from './notePreview';

it('마디마다 멜로디, 베이스, 화음, 드럼 순으로 있는 내용을 보여 준다', () => {
  const part = newSong(-1, 5).parts[0];
  part.melody[1] = 67;
  part.lengths[1] = 4;
  part.bassline = part.melody.map((_, i) => (i === 0 || i === 18 ? 36 : null));
  part.harmony.chords[2] = 'C';
  part.drums.kick[48] = true;
  part.drums.snare[52] = true;
  const range = previewRange(part);
  expect(previewBar(part, 0, range)).toMatchObject([{ from: 1, to: 5 }]);
  expect(previewBar(part, 1, range)).toMatchObject([{ from: 2, to: 4 }]);
  expect(previewBar(part, 2, range)).toHaveLength(3);
  expect(previewBar(part, 3, range)).toHaveLength(2);
  expect(previewBar(part, 4, range)).toEqual([]);
});
