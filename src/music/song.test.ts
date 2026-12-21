import { describe, it, expect } from 'vitest';
import {
  arrange,
  changePitch,
  coachTips,
  endingPitch,
  fromLesson,
  isSimple,
  moods,
  newSong,
  parseSong,
  repeatPhrase,
  roles,
  songDuration,
  songLength,
  suggestion,
} from './song';
import { hasAudibleMaterial } from './arrangement';
import { lessons } from '../content/lessons';
import { lessonExample } from '../content/examples';
import { transferLesson } from './transfer';
import { sounds } from '../audio/score';

describe('한 곡 만들기', () => {
  it.each(moods.map((m, i) => [m.title, i] as const))(
    '%s 미리듣기와 직접 편집할 곡의 소리가 같다',
    (_, index) => {
      const a = newSong(index),
        b = newSong(index);
      expect(a.id).not.toBe(b.id);
      expect(a.parts).toEqual(b.parts);
      expect(isSimple(a.parts[0])).toBe(true);
      expect(hasAudibleMaterial(a.parts[0])).toBe(true);
      expect(parseSong(JSON.parse(JSON.stringify(a)))).toEqual(a);
    },
  );
  it('자유 작곡은 빈 곡으로 시작한다', () =>
    expect(hasAudibleMaterial(newSong(-1).parts[0])).toBe(false));
  it('끝음을 선택하거나 원래 반복으로 돌아가도 나머지 세 마디를 보존한다', () => {
    const p = newSong(0).parts[0],
      original = structuredClone(p);
    repeatPhrase(p, 0, 60);
    expect(p.melody.slice(0, 63).filter((n, i) => n !== original.melody[i])).toEqual([60]);
    expect(isSimple(p)).toBe(true);
    expect(endingPitch(p)).toBe(60);
    repeatPhrase(p, 0, null);
    expect(p).toEqual(original);
  });
  it('연결 편집 중 끝음과 쉼을 유지하고 마디별 편집은 독립적이다', () => {
    const p = newSong(0).parts[0];
    repeatPhrase(p, 0, 67);
    changePitch(p, 0, null, true);
    for (let i = 0; i < 4; i++) expect(p.melody[i * 16]).toBeNull();
    expect(p.melody[60]).toBe(67);
    changePitch(p, 17, 62, false);
    expect(isSimple(p)).toBe(false);
    expect(p.melody[1]).toBeNull();
  });
  it('세기와 길이가 다른 마디는 자동으로 덮지 않는다', () => {
    const p = newSong(1).parts[0];
    p.strengths[32] = 120;
    p.lengths[32] = 8;
    expect(isSimple(p)).toBe(false);
    repeatPhrase(p, 2);
    expect(p.strengths[0]).toBe(120);
    expect(p.lengths[48]).toBe(8);
  });
  it.each(roles)('%s 구간은 원본을 유지하는 독립적인 사본이다', (role) => {
    const p = newSong(2).parts[0],
      before = structuredClone(p),
      next = arrange(p, role);
    expect(next.role).toBe(role);
    expect(hasAudibleMaterial(next)).toBe(true);
    next.melody[4] = null;
    next.drums.kick[0] = false;
    next.strengths[0] = 1;
    next.harmony.chords[0] = null;
    expect(p).toEqual(before);
  });
  it('32마디 전체를 왕복하고 마지막 도를 4박간 연주한다', () => {
    const s = newSong(0);
    s.bpm = 120;
    while (s.parts.length < 8)
      s.parts.push(arrange(s.parts[0], s.parts.length === 7 ? '마무리' : '주제'));
    expect(songLength(s)).toBe(512);
    expect(songDuration(s)).toBe('1:04');
    expect(parseSong(JSON.parse(JSON.stringify(s)))).toEqual(s);
    expect(sounds(s, 496).find((e) => e.channel === 0)).toMatchObject({ duration: 16, midi: 60 });
    expect(sounds(s, 512)).toEqual([]);
    s.parts.push(s.parts[0]);
    expect(() => parseSong(s)).toThrow();
  });
  it.each([
    { bpm: 0 },
    { format: 'unknown' },
    { parts: [] },
    { mood: 4 },
    { name: ' ' },
    { finished: 1 },
  ])('손상된 파일 거부 %j', (data) => {
    expect(() => parseSong({ ...newSong(0), ...data })).toThrow();
  });
  it.each([
    { strengths: Array(64).fill(128) },
    { lengths: Array(64).fill(0) },
    { role: 'end' },
    { lengths: [4] },
    { melody: Array(64).fill(63) },
  ])('잘못된 구간 거부 %j', (data) => {
    const s = newSong(0);
    expect(() => parseSong({ ...s, parts: [{ ...s.parts[0], ...data }] })).toThrow();
  });
  it.each(coachTips.map((t, i) => [t.label, i] as const))(
    '%s 제안 미리듣기는 원곡을 바꾸지 않는다',
    (_, i) => {
      const s = newSong(2),
        before = structuredClone(s),
        next = suggestion(s, 0, i);
      expect(next).not.toEqual(before);
      expect(s).toEqual(before);
      expect(parseSong(next)).toEqual(next);
    },
  );
  it('응답으로 32마디 한도를 넘지 않는다', () => {
    const s = newSong(2);
    s.parts = Array(8).fill(s.parts[0]);
    expect(suggestion(s, 0, 5).parts).toHaveLength(8);
  });
  it.each(lessons.map((l) => l.id))('%s 수업의 두 설정을 새 곡과 내 곡 사본으로 연결한다', (id) => {
    const s = newSong(1),
      before = structuredClone(s),
      lesson = lessons.find((l) => l.id === id)!;
    for (const variant of ['a', 'b'] as const) {
      const example = lessonExample(id, variant),
        song = fromLesson(example);
      expect(song.parts).toHaveLength(lesson.bars === 8 ? 2 : 1);
      const next = transferLesson(lesson, example).apply(s, 0);
      expect(next.id).not.toBe(s.id);
      expect(s).toEqual(before);
      expect(parseSong(next)).toEqual(next);
      for (let i = 0; i < songLength(song); i++) {
        const pitches = (events: ReturnType<typeof sounds>) =>
          events.map((e) => [e.channel, e.midi]);
        expect(pitches(sounds(example, i, true))).toEqual(pitches(sounds(song, i)));
      }
    }
  });
});
