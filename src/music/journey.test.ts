import { describe, expect, it } from 'vitest';
import { concepts, plans, soloPlan } from '../content/journeys';
import { sounds } from '../audio/score';
import { parseSong, songLength, songBars, maxSongBars, changeMeter } from './song';
import {
  describeChange,
  examplePair,
  previewSong,
  reviewDue,
  studyWork,
  reviewWork,
  windowSong,
  windowWork,
  windowFocus,
  independentWork,
  listeningCheck,
} from './journey';

describe('작품으로 배우는 작곡', () => {
  it.each([...plans, soloPlan])('$title 두 복습에서 다른 과제를 별도 작품으로 연다', (plan) => {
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
    expect(songLength(demo)).toBe(
      { call: 64, walk: 128, scene: 256, window: 512, solo: 0 }[plan.id],
    );
    for (const song of [demo, blank.song, copy.song]) expect(parseSong(song)).toEqual(song);
    expect(blank.study?.step).toBe(0);
    expect(copy.song.id).not.toBe(demo.id);
    expect(copy.song.parts).toEqual(demo.parts);
    copy.song.parts[0].melody.fill(null);
    expect(demo.parts[0].melody.some(Boolean)).toBe(true);
    expect(JSON.stringify(copy.song)).not.toContain('helped');
    expect(plan.steps.at(-1)?.topic).toBe('finish');
  });
  it('창가 자리의 16가지 조합은 선택한 마디의 소리만 바꾸고 보관함 주제는 유지한다', () => {
    const original = windowSong();
    const render = (score: typeof original) =>
      Array.from({ length: 32 }, (_, bar) =>
        JSON.stringify(Array.from({ length: 16 }, (_, step) => sounds(score, bar * 16 + step))),
      );
    const baseline = render(original);
    for (let mask = 0; mask < 16; mask++) {
      const choices = [1, 2, 4, 8].map((bit) => Boolean(mask & bit));
      const score = windowSong(choices);
      expect(parseSong(score)).toEqual(score);
      expect(score.themes).toEqual(original.themes);
      expect(songBars(score)).toBe(32);
      expect(render(score).flatMap((events, i) => (events === baseline[i] ? [] : [i + 1]))).toEqual(
        [5, 10, 16, 32].filter((_, i) => choices[i]),
      );
    }
    expect(windowSong()).toEqual(original);
  });
  it('응답 과제는 13~15마디 가락만 비우고 반주와 후렴을 보존한다', () => {
    const { song, study } = windowWork();
    const original = windowSong();
    expect(song.parts[2].melody.slice(0, 48).every((n) => n === null)).toBe(true);
    expect(song.parts[2].melody.slice(48)).toEqual(original.parts[2].melody.slice(48));
    expect(song.parts[2].drums).toEqual(original.parts[2].drums);
    expect(song.parts[3]).toEqual(original.parts[3]);
    expect(windowFocus(song, 'contrast')).toBe(15);
    expect(listeningCheck(song, study!).join(' ')).toContain('가락이 없어요');
    song.parts[2].melody[0] = 64;
    expect(listeningCheck(song, study!).join(' ')).toContain('응답 가락');
    song.parts.shift();
    expect(windowFocus(song, 'contrast')).toBeUndefined();
  });
  it('다음 날과 일주일 뒤에는 다른 소재로 직접 응답 구간을 쓴다', () => {
    const { song, study } = windowWork();
    const first = reviewWork(study!, song.id);
    const second = reviewWork({ ...study!, review: 1 }, song.id);
    expect(first.song.parts[0].melody).not.toEqual(second.song.parts[0].melody);
    expect(first.song.parts[1].melody.every((n) => n === null)).toBe(true);
    expect(first.study?.exercise).toBeUndefined();
    expect(first.study?.draft).toBeUndefined();
  });
  it('독립 작품은 지정한 길이의 빈 곡에서 시작하고 다른 곡으로 청취 기록을 넘기지 않는다', () => {
    const intent = { scene: '산책', bars: 7, lead: '드럼' };
    for (const bars of [1, 7, maxSongBars]) {
      const { song } = independentWork({ ...intent, bars });
      expect(songBars(song)).toBe(bars);
      expect(parseSong(song)).toEqual(song);
      expect(song.parts[0].melody.every((n) => n === null)).toBe(true);
    }
    expect(() => independentWork({ ...intent, bars: maxSongBars + 1 })).toThrow();
    const { song, study } = independentWork(intent);
    song.parts[0].drums.kick[0] = true;
    expect(listeningCheck(song, study!).join(' ')).toContain('드럼 소리가 1마디');
    song.parts[0].volumes.drums = 0;
    expect(listeningCheck(song, study!).join(' ')).toContain('드럼 소리가 0마디');
    const review = reviewWork(
      { ...study!, listener: '5마디', draft: song, reflection: '발걸음' },
      song.id,
    );
    expect(review.study?.listener).toBeUndefined();
    expect(review.study?.draft).toBeUndefined();
    expect(review.study?.reflection).toBeUndefined();
  });
  it('내 곡을 가져와도 박자와 조성이 유지되며 원본 주제와 분리된다', () => {
    const source = changeMeter(windowSong(), { signature: '3/4', division: 4 })!;
    source.tonic = 3;
    source.minor = true;
    const { song } = studyWork('window', source);
    expect(song).toMatchObject({ tonic: 3, minor: true, meter: source.meter });
    expect(song.themes).not.toBe(source.themes);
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
