import { describe, expect, it } from 'vitest';
import { editorRange, loopSpan } from './editorPlayback';
import { changeMeter, newSong } from './song';

describe('live editor ranges', () => {
  const song = newSong(-1, 2);
  song.parts.push(newSong(-1, 3).parts[0]);
  const editor = { song, idx: 1, bar: 1, loop: true, span: loopSpan(1, 3, 5) };

  it('keeps an explicit seek point and loops the whole song after it', () => {
    expect(editorRange('all', 2, 5, editor)).toEqual({
      start: 32,
      end: 80,
      loopStart: 0,
      loop: true,
    });
    expect(editorRange('all', 2, 5, { ...editor, loop: false })).toMatchObject({ loop: false });
  });

  it('updates the section and selected bar when the grid changes', () => {
    const next = { ...editor, song: changeMeter(song, { signature: '3/4', division: 4 })! };
    expect(editorRange('section', 2, 5, next)).toEqual({ start: 24, end: 60, loop: true });
    expect(editorRange('measure', 3, 4, next)).toEqual({ start: 36, end: 48, loop: true });
    expect(editorRange('bass-solo', 3, 4, { ...next, bar: 0 })).toEqual({
      start: 24,
      end: 36,
      loop: true,
    });
  });

  it('keeps inclusive loop endpoints independent of the editing position and section', () => {
    expect(editorRange('bar-loop', 0, 2, editor)).toEqual({ start: 16, end: 64, loop: true });
    const next = {
      ...editor,
      idx: 0,
      bar: 0,
      loop: false,
      song: changeMeter(song, { signature: '3/4', division: 2 })!,
    };
    expect(editorRange('bar-loop', 0, 2, next)).toEqual({ start: 6, end: 24, loop: true });
    expect(editorRange('bar-loop', 0, 2, { ...next, span: loopSpan(4, 4, 5) })).toEqual({
      start: 24,
      end: 30,
      loop: true,
    });
  });
  it('bounds timeline and study previews after deleting measures', () => {
    const next = { song: newSong(-1, 1), idx: 0, bar: 0, loop: false, span: loopSpan(1, 3, 1) };
    expect(editorRange('bar-loop', 3, 5, next)).toEqual({ start: 0, end: 16, loop: true });
    expect(editorRange('marked', 3, 5, next)).toEqual({ start: 0, end: 16, loop: false });
    expect(editorRange('timeline-2', 2, 3, editor)).toEqual({ start: 32, end: 80, loop: true });
  });
});
