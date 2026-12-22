import { drumOrder, type Part } from '../song';
import { energyAt, layerMode } from '../texture';
import type { Context } from './types';

type Style = 'fill' | 'syncopate' | 'build' | 'contrast';
type Drum = (typeof drumOrder)[number];

export function drumEnabled(part: Part, grid: Context['grid'], id: Drum, step: number) {
  const mode = layerMode(part, Math.floor(step / grid.steps), id);
  return mode === 'full' || (mode === 'beat' && grid.starts.includes(step % grid.steps));
}

// Compound beats use three or six strokes, even on a high-resolution grid.
// Treat 3/8 as three pulses unless the playback texture only allows downbeats.
function pulses({ grid, target, insert }: Context) {
  const { starts, steps, beats, numerator, denominator } = grid;
  const unit = steps / numerator;
  const length = target.melody.length;
  const end = length - (target.dropout ? beats.at(-1)! : 0);
  const result = [];
  for (let bar = insert ? 0 : length - steps; bar < end; bar += steps) {
    const basic = !drumOrder.some((id) => layerMode(target, bar / steps, id) === 'full');
    const groups = !basic && starts.length === 1 ? [0, unit, 2 * unit] : starts;
    for (const [index, offset] of groups.entries()) {
      const start = bar + offset;
      if (start >= end) break;
      const width = (groups[index + 1] ?? steps) - offset;
      const triple = denominator === 8 && width === unit * 3;
      const limit = triple ? 6 : denominator === 8 && width === unit ? 2 : 4;
      const count = basic ? 1 : Math.min(width, limit);
      const divisions = Array.from(
        { length: count },
        (_, i) => start + Math.round((i * width) / count),
      );
      const off = divisions.at(Math.round(count * (triple ? 2 / 3 : 1 / 2)));
      result.push({ start, end: start + width, index, divisions, off });
    }
  }
  return result;
}

// Retain the outgoing groove before a fill. For a blank lead-in, borrow
// the incoming rhythm or use a simple alternation of kick and snare.
function prepare(ctx: Context, beats: ReturnType<typeof pulses>, first: number) {
  const { left, right, target, insert, grid } = ctx;
  const source = left.melody.length - grid.steps;
  const hasHit = (part: Part, id: Drum, step: number) =>
    part.volumes.drums > 0 &&
    part.drums[id][step] &&
    drumEnabled(part, grid, id, step) &&
    (!part.dropout || step < part.melody.length - grid.beats.at(-1)!);
  const hasGroove = (part: Part, offset: number) =>
    drumOrder.some((id) => {
      for (let i = offset; i < offset + grid.steps; i++) if (hasHit(part, id, i)) return true;
      return false;
    });
  const outgoing = insert && hasGroove(left, source);
  const incoming = insert && hasGroove(right, 0);
  for (const { start, end, index } of beats) {
    if (start < first && !insert) continue;
    // Hidden subdivisions and hats remain editable after the energy is raised.
    for (const id of drumOrder) {
      for (let i = start; i < end; i++) {
        if (!drumEnabled(target, grid, id, i)) continue;
        const step = i % grid.steps;
        target.drums[id][i] =
          i < first && (outgoing ? hasHit(left, id, source + step) : hasHit(right, id, step));
      }
    }
    if (start < first && !outgoing && !incoming) {
      const id = index % 2 ? 'snare' : 'kick';
      if (drumEnabled(target, grid, id, start)) target.drums[id][start] = true;
      if (drumEnabled(target, grid, 'hat', start)) target.drums.hat[start] = true;
    }
  }
}

export function writeDrums(ctx: Context, style: Style) {
  const { right, target, grid } = ctx;
  const beats = pulses(ctx);
  const hit = (id: Drum, step: number) => {
    if (!drumEnabled(target, grid, id, step)) return false;
    target.drums[id][step] = true;
    return true;
  };
  function accent(id: Drum, step: number) {
    // Keep a fill playable even when its usual instrument is switched off.
    if (!hit(id, step)) drumOrder.some((lane) => hit(lane, step));
  }
  if (!beats.length) return;
  const last = beats.at(-1)!;
  const penultimate = beats.at(-2);
  const tail = penultimate && (style === 'syncopate' || last.index >= 3) ? penultimate : last;
  const ornament = style === 'fill' || style === 'syncopate';
  prepare(ctx, beats, ornament ? tail.start : beats[0].start);

  if (style === 'fill') {
    if (tail !== last) {
      hit('kick', tail.start);
      accent('snare', tail.off ?? tail.start);
    }
    for (const step of last.divisions) accent('snare', step);
    hit('hat', last.start);
  } else if (style === 'syncopate') {
    // Anticipate the final accent and leave its usual beat empty.
    if (tail !== last && tail.off !== undefined) hit('kick', tail.start);
    accent('snare', tail.off ?? tail.start);
    if (tail !== last && last.off !== undefined) hit('kick', last.off);
  } else if (style === 'build') {
    for (const [i, beat] of beats.entries()) {
      const progress = i / Math.max(1, beats.length - 1);
      const { start, index, divisions, off } = beat;
      if (index % 2 === 0 || progress >= 0.5) accent('kick', start);
      if (progress >= 0.25) hit('hat', start);
      if (progress >= 0.5) hit('snare', start);
      if (progress >= 0.65 && off !== undefined) accent('snare', off);
      if (progress >= 0.85) for (const step of divisions) accent('snare', step);
    }
  } else {
    const sparse = energyAt(right, 0) >= 60;
    for (const { start, index, off } of beats) {
      if (!index || !sparse) accent('kick', start);
      if (sparse) continue;
      if (index % 2 || start === last.start) hit('snare', start);
      hit('hat', off ?? start);
    }
  }
}
