import { describe, it, expect, vi } from 'vitest';
import { lessonExample } from '../../content/examples';
import { lessonPlayback, type Source } from './lessonPlayback';

function setup() {
  const before = { score: lessonExample('tempo', 'a'), start: 0, end: 16, label: 'A' };
  const after = { score: lessonExample('tempo', 'b'), start: 0, end: 16, label: '내 곡' };
  const opts = {
    tracks: { before, after },
    loop: true,
    alternate: false,
    pair: 'after' as const,
    heard: vi.fn(),
  };
  const source: { current: Source } = { current: 'after' };
  const show = vi.fn();
  const playback = lessonPlayback(() => opts, source, show);
  return { opts, source, show, ...playback };
}
describe('수업 실시간 비교와 청취 기록', () => {
  it('반복 경계에서 새 악보를 먼저 예약하고 청취가 끝나면 화면과 기록을 갱신한다', () => {
    const { opts, show, score, range } = setup();
    opts.alternate = true;
    expect(score()).toBe(opts.tracks.after.score);
    range.onLoop!();
    expect(score()).toBe(opts.tracks.before.score);
    expect(show).not.toHaveBeenCalled();
    expect(opts.heard).not.toHaveBeenCalled();
    range.onLoopHeard!(true);
    expect(show).toHaveBeenCalledWith('before');
    expect(opts.heard).toHaveBeenCalledWith(opts.tracks.after);
    range.onLoop!();
    range.onLoopHeard!(true);
    expect(opts.heard).toHaveBeenCalledTimes(1);
    expect(score()).toBe(opts.tracks.after.score);
  });
  it('도중에 편집하면 다음 온전한 반복에서 새 곡을 기록한다', () => {
    const { opts, score, range } = setup();
    const edited = { ...opts.tracks.after.score, bpm: 150 };
    opts.tracks.after = { ...opts.tracks.after, score: edited };
    expect(score()).toBe(edited);
    range.onLoop!();
    range.onLoopHeard!(true);
    expect(opts.heard).not.toHaveBeenCalled();
    range.onLoop!();
    range.onLoopHeard!(true);
    expect(opts.heard).toHaveBeenCalledWith(opts.tracks.after);
  });
  it('건너뛴 반복이나 예약 후 구간이 바뀐 반복은 인정하지 않는다', () => {
    const { opts, range } = setup();
    range.onLoop!();
    range.onLoopHeard!(false);
    range.onLoop!();
    opts.tracks.after = { ...opts.tracks.after, start: 16, end: 32 };
    range.onLoopHeard!(true);
    expect(range.liveRange!()).toMatchObject({ start: 16, end: 32 });
    expect(opts.heard).not.toHaveBeenCalled();
  });
  it('마지막 예약과 실제 경계 사이의 수동 전환을 유지한다', () => {
    const { opts, source, show, range } = setup();
    opts.alternate = true;
    range.onLoop!();
    source.current = 'after';
    range.onLoopHeard!(true);
    expect(show).not.toHaveBeenCalled();
  });
  it('한 번 듣기로 바꿔도 한 구간 전체를 직접 들어야 한다', () => {
    const { opts, source, score, range, end } = setup();
    source.current = 'before';
    score();
    source.current = 'after';
    opts.loop = false;
    expect(range.liveRange!().loop).toBe(false);
    end();
    expect(opts.heard).not.toHaveBeenCalled();
    const fresh = setup();
    fresh.opts.loop = false;
    fresh.end();
    expect(fresh.opts.heard).toHaveBeenCalledTimes(1);
  });
});
