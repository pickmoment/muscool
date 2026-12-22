import { describe, expect, it } from 'vitest';
import { applyMeasureCandidate } from '../measure';
import { divisions, signatures, type Signature } from '../meter';
import { inMajor, isPitch } from '../pitches';
import { barNotes, changeMeter, newSong } from '../song';
import { makeContext, type Context } from './context';
import melody from './melody';

const choices = (ctx: Context) => melody(ctx).filter((c) => c.element === '멜로디');
const named = (ctx: Context, title: string) => choices(ctx).find((c) => c.title === title)!;

describe('measure melody ideas', () => {
  it.each([-1, 0])(
    'offers distinct, repeatable alternatives for each intent in 4/4 (preset %i)',
    (preset) => {
      const song = newSong(preset);
      const snapshot = structuredClone(song);
      const ctx = makeContext(song, 0, 1);
      const list = choices(ctx);
      expect(choices(ctx)).toEqual(list);
      expect(song).toEqual(snapshot);
      const original = barNotes(ctx.part, 1).map((n) => ({
        step: n.from,
        midi: n.midi,
        length: n.to - n.from,
      }));
      const groups = new Map<string, number>();
      const seen = new Set<string>();
      for (const { notes, score, group } of list) {
        const key = JSON.stringify(notes.map((n) => [n.step, n.midi, n.length]));
        expect(seen.has(key)).toBe(false);
        seen.add(key);
        expect(score >= 0 && score <= 100).toBe(true);
        if (key !== JSON.stringify(original.map((n) => [n.step, n.midi, n.length])))
          groups.set(group, (groups.get(group) ?? 0) + 1);
      }
      expect(groups.size).toBe(6);
      for (const [group, count] of groups) expect(count, group).toBeGreaterThanOrEqual(3);
    },
  );

  it('uses actual neighbouring pitches and borrows the preceding rhythm on an empty bar', () => {
    const song = newSong(-1, 3);
    const ctx = makeContext(song, 0, 1);
    const part = ctx.part;
    part.melody[1] = 60;
    part.melody[8] = 64;
    part.melody[34] = 71;
    expect(named(ctx, '끝음을 이어받기').notes[0].midi).toBe(64);
    expect(named(ctx, '다음 음 미리 내기').notes.at(-1)?.midi).toBe(71);
    expect(named(ctx, '한 음 위에서 반복').notes.map((n) => [n.step, n.midi])).toEqual([
      [1, 62],
      [8, 65],
    ]);
    part.melody[34] = null;
    part.harmony.chords[2] = 'G';
    expect(named(ctx, '다음 음 미리 내기').notes.at(-1)?.midi).toBe(62);
  });

  it('changes only the rhythm of current attacks, including accidental pitches', () => {
    const song = newSong(-1, 3);
    const ctx = makeContext(song, 0, 1);
    const part = ctx.part;
    part.melody[15] = 60;
    part.lengths[15] = 3;
    part.melody[19] = 63;
    part.melody[25] = 70;
    part.melody[31] = 66;
    part.lengths[31] = 1;
    part.melody[33] = 67;
    part.strengths[19] = 54;
    part.strengths[25] = 90;
    part.strengths[31] = 72;
    const variants = choices(ctx).filter((c) => c.group === '리듬 바꾸기');
    expect(variants.length).toBeGreaterThanOrEqual(3);
    for (const candidate of variants) {
      const target = structuredClone(part);
      applyMeasureCandidate(target, 1, candidate);
      expect(target.melody.slice(16, 32).filter(Boolean)).toEqual([63, 70, 66]);
      expect(
        target.strengths.slice(16, 32).filter((_, i) => target.melody[16 + i] !== null),
      ).toEqual([54, 90, 72]);
      for (const bar of [0, 2]) expect(barNotes(target, bar)).toEqual(barNotes(part, bar));
      expect(target.drums).toEqual(part.drums);
      expect(target.harmony).toEqual(part.harmony);
    }
  });

  it('follows minor key, drum accents, dynamics and section role', () => {
    const song = newSong(-1, 3);
    song.tonic = 2;
    song.minor = true;
    const ctx = makeContext(song, 0, 1);
    ctx.part.drums.kick[18] = true;
    ctx.part.drums.snare[25] = true;
    ctx.part.drums.hat[26] = true;
    ctx.part.energy = 20;
    const groove = named(ctx, '드럼과 함께 치기');
    expect(groove.notes.map((n) => n.step)).toEqual([2, 9]);
    const long = named(ctx, '한 음 길게');
    expect(long.notes[0].midi % 12).toBe(2);
    expect(choices(ctx).every((c) => c.notes.every((n) => inMajor(n.midi, 5)))).toBe(true);
    ctx.part.texture = [null, { energy: 90 }, null];
    expect(named(ctx, groove.title).score).toBeGreaterThan(groove.score);
    expect(named(ctx, long.title).score).toBeLessThan(long.score);
    const boosted = choices(ctx);
    ctx.part.energy = 90;
    delete ctx.part.texture;
    expect(choices(ctx)).toEqual(boosted);
    const resolution = named(ctx, '위에서 내려앉기');
    ctx.part.role = '마무리';
    expect(named(ctx, resolution.title).score).toBeGreaterThan(resolution.score);
  });

  it('keeps notes ordered, in range and inside every supported grid, even when full', () => {
    for (const signature of Object.keys(signatures) as Signature[]) {
      for (const division of divisions) {
        const song = changeMeter(newSong(-1, 3), { signature, division })!;
        const ctx = makeContext(song, 0, 1);
        const { steps } = ctx.grid;
        ctx.part.melody[steps - 1] = 36;
        ctx.part.melody[2 * steps] = 96;
        ctx.part.harmony.chords[1] = 'G7';
        for (const dense of [false, true]) {
          if (dense) for (let i = 0; i < steps; i++) ctx.part.melody[steps + i] = i % 2 ? 36 : 96;
          const list = choices(ctx);
          expect(list.length).toBeGreaterThan(5);
          for (const { notes, title } of list) {
            expect(
              notes.length > 0 &&
                notes.every(
                  ({ step, midi, length }, i) =>
                    Number.isInteger(step) &&
                    step >= 0 &&
                    isPitch(midi) &&
                    Number.isInteger(length) &&
                    length > 0 &&
                    step + length <= (notes[i + 1]?.step ?? steps),
                ),
              [signature, division, title].join(' '),
            ).toBe(true);
          }
        }
      }
    }
  });
});
