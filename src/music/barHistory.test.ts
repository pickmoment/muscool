import { expect, it } from 'vitest';
import { editBarVersions } from './barHistory';
import { defaultMeter } from './meter';
import { newSong } from './song';

it('마디를 빼고 되돌리면 원래 번호, 박자와 반복 범위가 돌아오고 다른 마디의 새 저장은 남는다', () => {
  const measure = newSong(-1, 1).parts[0];
  const saved = { number: 5, measure, meter: defaultMeter };
  const original = { 'song-3': [saved], 'song-4': [{ ...saved, number: 9 }], 'theme-3': [saved] };
  const selection = { first: 2, last: 3 };
  const removed = editBarVersions(
    original,
    { kind: 'remove', position: 3 },
    'song',
    defaultMeter,
    selection,
  );
  expect(removed.versions['song-3']).toEqual(original['song-4']);
  expect(removed.inverse.selection).toEqual(selection);
  removed.versions['song-3'].push({ ...saved, number: 10 });
  const restored = editBarVersions(
    removed.versions,
    removed.inverse,
    'song',
    { signature: '3/4', division: 2 },
    undefined,
  );
  expect(restored.versions['song-3']).toEqual(original['song-3']);
  expect(restored.versions['song-4'].map((v) => v.number)).toEqual([9, 10]);
  expect(restored.versions['theme-3']).toEqual(original['theme-3']);
  const redo = editBarVersions(
    restored.versions,
    restored.inverse,
    'song',
    defaultMeter,
    selection,
  );
  expect(redo.versions).toEqual(removed.versions);
});
