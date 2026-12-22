import { CHORDS } from '../chords';
import { autoBassline } from '../bassline';
import type { MeasureCandidate } from '../measure';
import { drumOrder, barNotes } from '../song';
import type { Context, Suggestion } from './context';

export type Engine = (ctx: Context) => Suggestion[];
type Element = Suggestion['element'];

// Compare musical events, independently of labels and reasons.
function existing({ part, grid, bar }: Context, element: Element) {
  const start = bar * grid.steps;
  const end = start + grid.steps;
  switch (element) {
    case '화음':
      return part.harmony.chords[bar];
    case '멜로디':
      return barNotes(part, bar)
        .filter((n) => n.i >= start)
        .map((n) => [n.from, n.midi, n.to - n.from]);
    case '베이스':
      return (part.bassline ?? autoBassline(part, grid)).slice(start, end);
    case '리듬':
      return drumOrder.map((id) =>
        part.drums[id].slice(start, end).flatMap((hit, i) => (hit ? [i] : [])),
      );
  }
}

export function signature(c: MeasureCandidate) {
  switch (c.element) {
    case '화음':
      return JSON.stringify(c.chord);
    case '멜로디':
      return JSON.stringify(c.notes.map((n) => [n.step, n.midi, n.length]));
    case '베이스':
      return JSON.stringify(c.bassline);
    case '리듬':
      return JSON.stringify(drumOrder.map((id) => c.hits[id]));
  }
}

export function isCurrent(ctx: Context, item: MeasureCandidate) {
  return signature(item) === JSON.stringify(existing(ctx, item.element));
}

export function ranked(ctx: Context, generate: Engine) {
  const list = generate(ctx).sort((a, b) => b.score - a.score);
  if (!list.length) return [];
  const seen = new Set([JSON.stringify(existing(ctx, list[0].element))]);
  return list.filter((item) => {
    const key = signature(item);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// Prefer a spread of approaches per comparison, while retaining every alternative.
export function compareOrder(list: Suggestion[], group: string) {
  if (group) return list.filter((item) => item.group === group);
  const pool = [...list];
  const result: Suggestion[] = [];
  while (pool.length) {
    const page: Suggestion[] = [];
    while (page.length < 3 && pool.length) {
      const index = pool.findIndex(
        (item) =>
          !page.some(
            (prev) =>
              item.group === prev.group ||
              (prev.element === '화음' &&
                item.element === '화음' &&
                CHORDS[prev.chord].root === CHORDS[item.chord].root),
          ),
      );
      page.push(pool.splice(Math.max(0, index), 1)[0]);
    }
    result.push(...page);
  }
  return result;
}
