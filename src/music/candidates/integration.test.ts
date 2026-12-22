import { describe, expect, it } from 'vitest';
import { sounds } from '../../audio/score';
import { autoBassline } from '../bassline';
import { applyMeasureCandidate } from '../measure';
import { preview } from '../sectionPreview';
import {
  barNotes,
  changeMeter,
  drumOrder,
  newSong,
  parseSong,
  resizePart,
  type Part,
} from '../song';
import { audition } from './audition';
import bass from './bass';
import { makeContext, type Context } from './context';
import harmony from './harmony';
import melody from './melody';
import { compareOrder, ranked, signature } from './rank';
import rhythm from './rhythm';

const engines = [
  { element: '멜로디', generate: melody, channel: 0 },
  { element: '화음', generate: harmony, channel: 1 },
  { element: '베이스', generate: bass, channel: 2 },
  { element: '리듬', generate: rhythm, channel: 9 },
] as const;

const silent = {
  layers: { melody: false, chords: false, bass: false, kick: false, snare: false, hat: false },
};

function fixture() {
  const song = changeMeter(newSong(0), { signature: '7/8 (3+2+2)', division: 2 })!;
  const part = song.parts[0];
  song.parts = [resizePart(part, 2, 2), part, resizePart(part, 1, 2)];
  part.harmony.patterns = [
    { style: 'pop-steady', chords: [0, 8], bass: [0, 9, 12] },
    null,
    null,
    null,
  ];
  return song;
}

// Read the stored events independently of the candidate's display text and score.
function events(part: Part, bar: number, { grid }: Context) {
  const start = bar * grid.steps;
  const row = <T>(values: T[]) => values.slice(start, start + grid.steps);
  return {
    멜로디: barNotes(part, bar)
      .filter((n) => n.i >= start)
      .map((n) => [n.from, n.midi, n.to - n.from]),
    리듬: drumOrder.map((id) => row(part.drums[id]).flatMap((hit, i) => (hit ? [i] : []))),
    화음: part.harmony.chords[bar],
    베이스: row(part.bassline ?? autoBassline(part, grid)),
  };
}

describe.each(engines)(
  '$element 추천부터 미리듣기와 저장까지',
  ({ element, generate, channel }) => {
    it('원본과 겹치는 결과를 빼고 같은 연주 중 점수가 높은 것만 남긴다', () => {
      const ctx = makeContext(fixture(), 1, 1, true);
      const original = JSON.stringify(events(ctx.part, ctx.bar, ctx)[element]);
      const raw = generate(ctx);
      const list = ranked(ctx, generate);
      expect(list.length).toBeGreaterThan(3);
      expect(
        list.every(
          (item, i) => item.element === element && (!i || item.score <= list[i - 1].score),
        ),
      ).toBe(true);
      const keys = list.map(signature);
      const expected = new Set(raw.map(signature));
      expected.delete(original);
      expect(new Set(keys)).toEqual(expected);
      expect(keys).toHaveLength(expected.size);
      const ordered = compareOrder(list, '');
      expect(ordered.map(signature).sort()).toEqual([...keys].sort());
      const group = list[0].group;
      expect(compareOrder(list, group)).toEqual(list.filter((item) => item.group === group));

      // Seed an exact match even when no generator normally repeats the current bar.
      const { draft } = audition(ctx, list[0], 'bar');
      const changed = makeContext(draft, 1, 1, true);
      const duplicate = { ...list[1], score: 100, title: '다른 설명' };
      expect(ranked(changed, () => [list[0], { ...list[1], score: 1 }, duplicate])).toEqual([
        duplicate,
      ]);
    });

    it('모든 후보가 미리듣기대로 저장되고 다른 마디와 원곡을 보존한다', () => {
      const song = fixture();
      const snapshot = structuredClone(song);
      const ctx = makeContext(song, 1, 1, true);
      for (const item of ranked(ctx, generate)) {
        const { draft, start, end } = audition(ctx, item, 'bar');
        expect([start, end]).toEqual([3 * ctx.grid.steps, 4 * ctx.grid.steps]);
        const applied = structuredClone(song);
        applyMeasureCandidate(applied.parts[1], ctx.bar, item, ctx.grid);
        expect(draft).toEqual(applied);
        const saved = parseSong(JSON.parse(JSON.stringify(applied)));
        expect(saved).toEqual(applied);
        const target = saved.parts[1];
        expect(JSON.stringify(events(target, ctx.bar, ctx)[element]), item.title).toBe(
          signature(item),
        );
        for (const other of [0, 2, 3]) {
          expect(events(target, other, ctx)).toEqual(events(ctx.part, other, ctx));
        }
        expect(target.harmony.patterns).toEqual(ctx.part.harmony.patterns);
      }
      expect(song).toEqual(snapshot);
    });

    it('솔로에서는 음량과 마지막 박의 쉼을 잠시 풀고 선택한 소리만 한 마디 들려준다', () => {
      const song = fixture();
      const ctx = makeContext(song, 1, 3);
      ctx.part.dropout = true;
      ctx.part.energy = 0;
      ctx.part.texture = [null, null, null, silent];
      ctx.part.volumes = { melody: 0, chords: 0, bass: 0, drums: 0 };
      ctx.part.harmony.patterns![3] = { style: 'pop-steady', chords: [], bass: [] };
      const snapshot = structuredClone(song);
      const { draft, start, end } = audition(ctx, ranked(ctx, generate)[0], 'solo');
      expect([start, end]).toEqual([5 * ctx.grid.steps, 6 * ctx.grid.steps]);
      const channels = new Set<number>();
      for (let tick = start; tick < end; tick++) {
        for (const sound of sounds(draft, tick)) channels.add(sound.channel);
      }
      expect(channels).toEqual(new Set([channel]));
      expect(draft.parts[1].dropout).toBe(false);
      expect(draft.parts[1].texture).toBeUndefined();
      expect(song).toEqual(snapshot);
    });
  },
);

it('구간 합주는 마디별 편성을 지키고 솔로는 편성을 잠시 해제한다', () => {
  const song = newSong(0);
  song.parts[0].texture = [silent, silent, silent, silent];
  const snapshot = structuredClone(song);
  const ensemble = preview(song, 0, '합주');
  expect(sounds(ensemble.score, 0)).toEqual([]);
  for (const [scope, channel] of [
    ['화음만', 1],
    ['멜로디만', 0],
    ['베이스만', 2],
    ['킥과 베이스', 9],
  ] as const) {
    const solo = preview(song, 0, scope);
    expect(sounds(solo.score, 0).map((s) => s.channel)).toContain(channel);
  }
  expect(song).toEqual(snapshot);
});

describe('앞뒤 마디 범위', () => {
  it.each([
    [0, 0, true, 0, 2],
    [1, 0, true, 1, 4],
    [1, 0, false, 2, 4],
    [1, 3, true, 4, 7],
    [1, 3, false, 4, 6],
    [2, 0, true, 5, 7],
    [2, 0, false, 6, 7],
  ] as const)('구간 %i, 마디 %i, 구간 연결 %s', (idx, bar, crossSections, from, to) => {
    const song = fixture();
    const ctx = makeContext(song, idx, bar, false, crossSections);
    const candidate = ranked(ctx, melody)[0];
    const { draft, start, end } = audition(ctx, candidate, 'around');
    expect([start, end]).toEqual([from * ctx.grid.steps, to * ctx.grid.steps]);
    expect(draft).toEqual(audition(ctx, candidate, 'bar').draft);
    expect(draft.parts.filter((_, i) => i !== idx)).toEqual(song.parts.filter((_, i) => i !== idx));
  });
});
