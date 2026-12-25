import type { BarVersion } from './barVersions';
import type { BarSpan } from './editorPlayback';
import { insertBarVersions, removeBarVersions } from './insertBar';
import type { Meter } from './meter';
import type { Part } from './song';

type Versions = Record<string, BarVersion[]>;
type Location = { scope: 'theme' | 'song'; position: number };
type Move = { kind: 'move'; to: number };
export type BarEdit = { position: number } & (
  { kind: 'insert'; candidates: Part[] } | { kind: 'remove' } | Move
);

// Undo a structural edit without rolling back later changes to other bars' versions.
export type BarUndo = Location & { selection?: BarSpan } & (
    { kind: 'remove' } | { kind: 'restore'; saved: BarVersion[] } | Move
  );

export function editBarVersions(
  versions: Versions | undefined,
  edit: BarEdit | BarUndo,
  scope: Location['scope'],
  meter: Meter,
  selection: BarSpan | undefined,
): { versions: Versions; inverse: BarUndo } {
  const { position } = edit;
  const location = { scope, position, selection };
  if (edit.kind === 'move') {
    const next = { ...versions };
    const direction = Math.sign(edit.to - position);
    for (let i = Math.min(position, edit.to); i <= Math.max(position, edit.to); i++) {
      const source = i === edit.to ? position : i + direction;
      const saved = versions?.[scope + '-' + source];
      const target = scope + '-' + i;
      if (saved) next[target] = saved;
      else delete next[target];
    }
    return {
      versions: next,
      inverse: { ...location, kind: 'move', position: edit.to, to: position },
    };
  }
  const key = scope + '-' + position;
  if (edit.kind === 'remove') {
    return {
      versions: removeBarVersions(versions, scope, position),
      inverse: { ...location, kind: 'restore', saved: versions?.[key] ?? [] },
    };
  }
  const next = insertBarVersions(
    versions,
    scope,
    position,
    edit.kind === 'insert' ? edit.candidates : [],
    meter,
  );
  if (edit.kind === 'restore' && edit.saved.length) next[key] = edit.saved;
  return { versions: next, inverse: { ...location, kind: 'remove' } };
}
