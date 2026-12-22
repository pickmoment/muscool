import { describe, expect, it } from 'vitest';
import { concepts, plans } from '../content/journeys';
import { sounds } from '../audio/score';
import { parseSong, songLength } from './song';
import {
  describeChange,
  examplePair,
  previewSong,
  reviewDue,
  studyWork,
  reviewWork,
} from './journey';

describe('작품으로 배우는 작곡', () => {
  it.each(plans)('$title 두 복습에서 다른 과제를 별도 작품으로 연다', (plan) => {
    const original = studyWork(plan.id);
    const first = reviewWork(original.study!, original.song.id);
    const second = reviewWork({ ...original.study!, review: 1 }, original.song.id);
    expect(first.study?.independentTask).not.toEqual(second.study?.independentTask);
    expect(first.song.id).not.toEqual(second.song.id);
    expect(parseSong(second.song)).toEqual(second.song);
    expect(second.study?.reviewOf).toBe(original.song.id);
    expect(second.stage).toBe(plan.steps[second.study!.step].stage);
  });
  it.each(plans)('$title 예고편, 시작 작품, 별도 사본이 모두 유효하다', (plan) => {
    const demo = previewSong(plan.id),
      blank = studyWork(plan.id),
      copy = studyWork(plan.id, demo);
    expect(songLength(demo)).toBe(plan.id === 'call' ? 64 : plan.id === 'walk' ? 128 : 256);
    for (const song of [demo, blank.song, copy.song]) expect(parseSong(song)).toEqual(song);
    expect(blank.study?.step).toBe(0);
    expect(copy.song.id).not.toBe(demo.id);
    expect(copy.song.parts).toEqual(demo.parts);
    copy.song.parts[0].melody.fill(null);
    expect(demo.parts[0].melody.some(Boolean)).toBe(true);
    expect(JSON.stringify(copy.song)).not.toContain('helped');
    expect(plan.steps.at(-1)?.topic).toBe('finish');
  });
  it.each(concepts)('$term 두 예시는 같은 길이 안에서 서로 다른 소리를 낸다', (step) => {
    const { a, b, size } = examplePair(step.topic);
    const collect = (s: typeof a) =>
      Array.from({ length: size }, (_, t) => sounds(parseSong(s), t));
    const first = collect(a),
      second = collect(b);
    expect(first.flat().length).toBeGreaterThan(0);
    expect(second.flat().length).toBeGreaterThan(0);
    expect(second).not.toEqual(first);
    expect(b.parts[0]).not.toBe(a.parts[0]);
  });
  it('강약 실습은 위치, 길이와 칫 소리를 고정하고 7·9칸의 세기만 교환한다', () => {
    const { a, b } = examplePair('accent'),
      p = a.parts[0],
      q = b.parts[0];
    expect({ ...p, strengths: q.strengths }).toEqual(q);
    expect([p.strengths[6], p.strengths[8]]).toEqual([q.strengths[8], q.strengths[6]]);
    expect(describeChange(p, q, 0)).toContain('반 박');
  });
  it('다음 작품에 선택한 한 마디의 가락과 세기만 가져온다', () => {
    const song = previewSong('scene');
    const result = studyWork('walk', song, 9).song;
    expect(result.parts.length).toBe(1);
    for (const k of ['melody', 'lengths', 'strengths'] as const) {
      expect(result.parts[0][k].slice(48)).toEqual(song.parts[2][k].slice(16, 32));
    }
    expect(result.parts[0].harmony.bass).toBe(false);
  });
  it('완성 하루 뒤와 일주일 뒤에 새 소재를 제안하며, 복습 곡은 복습을 다시 만들지 않는다', () => {
    const day = 86400000;
    const record = { ...studyWork('call').study!, completedAt: day };
    expect(reviewDue(record, day)).toBe(false);
    expect(reviewDue(record, 2 * day)).toBe(true);
    expect(reviewDue({ ...record, review: 1 }, 3 * day)).toBe(false);
    expect(reviewDue({ ...record, review: 1 }, 8 * day)).toBe(true);
    expect(reviewDue({ ...record, review: 2 }, 9 * day)).toBe(false);
    expect(reviewDue({ ...record, reviewOf: 'old' }, 9 * day)).toBe(false);
  });
});
