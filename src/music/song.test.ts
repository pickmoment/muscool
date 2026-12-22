import { describe, it, expect } from 'vitest';
import {
  appendTheme,
  arrange,
  barPosition,
  barNotes,
  changePitch,
  coachTips,
  endingPitch,
  fromLesson,
  isSimple,
  isTheme,
  melodyDuration,
  melodySpace,
  moveMelodyNote,
  moods,
  newSong,
  numberThemes,
  parseSong,
  partBars,
  partLabel,
  repeatPhrase,
  resizeMelodyNote,
  resizePart,
  roles,
  songDuration,
  songLength,
  suggestion,
} from './song';
import { hasAudibleMaterial } from './arrangement';
import { lessons } from '../content/lessons';
import { lessonExample } from '../content/examples';
import { sounds } from '../audio/score';

describe('한 곡 만들기', () => {
  it('반복을 앞쪽에 배치하거나 저장해도 원본 주제만 주제 목록에 남는다', () => {
    const song = appendTheme(newSong(-1, 1), 0)!;
    const [first, second] = song.parts;
    const repeat = { ...structuredClone(first), repeat: true as const };
    const intro = arrange(second, '도입');
    song.parts = [repeat, intro, second, first];
    const stored = parseSong(structuredClone(song));
    expect(numberThemes(stored.parts).filter(isTheme).map(partLabel)).toEqual(['주제 2', '주제 1']);
    expect(stored.parts.map(partLabel)).toEqual([
      '반복 · 주제 1',
      '도입 · 주제 2',
      '주제 2',
      '주제 1',
    ]);
  });
  it('한 마디부터 새 주제를 만들고 길이가 다른 주제의 배치를 저장한다', () => {
    const original = newSong(-1, 1);
    original.parts[0].melody[0] = 64;
    const song = appendTheme(original, 0)!;
    expect(song.parts.map(partLabel)).toEqual(['주제 1', '주제 2']);
    expect(song.parts[1].melody.every((note) => note === null)).toBe(true);
    song.parts[1] = resizePart(song.parts[1], 3, 4);
    song.parts[1].melody[0] = 69;
    song.parts[1].harmony.chords[2] = 'F';
    song.parts.reverse();
    expect(song.parts.map(partLabel)).toEqual(['주제 2', '주제 1']);
    expect(song.parts.map(partBars)).toEqual([3, 1]);
    expect(songLength(song)).toBe(64);
    expect(barPosition(song, 3)).toEqual({ idx: 1, bar: 0, start: 3 });
    expect(sounds(song, 32).some((event) => event.channel === 1)).toBe(true);
    expect(sounds(song, 48).find((event) => event.channel === 0)?.midi).toBe(64);
    expect(parseSong(structuredClone(song))).toEqual(song);
    expect(original.parts).toHaveLength(1);
  });

  it('도입·응답·후렴에 선택한 주제와 주제의 길이가 이어진다', () => {
    const song = appendTheme(newSong(-1, 1), 0)!;
    const second = resizePart(song.parts[1], 3, 4);
    second.melody[0] = 64;
    second.melody[32] = 67;
    const added = (['도입', '응답', '후렴', '마무리'] as const).map((role) =>
      arrange(second, role),
    );
    expect(added.map(partLabel)).toEqual([
      '도입 · 주제 2',
      '응답 · 주제 2',
      '후렴 · 주제 2',
      '마무리 · 주제 2',
    ]);
    expect(added.map(partBars)).toEqual([3, 3, 3, 3]);
    expect(added[3].melody[32]).toBe(60);
    expect(added[3].harmony.chords[2]).toBe('C');
    expect(second.melody[32]).toBe(67);
  });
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
  it('바로 다음 칸에 놓은 음이 앞 음의 표시와 소리만 줄이고 원래 길이를 보존한다', () => {
    const song = newSong(-1);
    const part = song.parts[0];
    part.melody[0] = 60;
    part.lengths[0] = 6;
    part.melody[1] = 62;
    expect(melodySpace(part, 0)).toBe(1);
    expect(barNotes(part, 0)).toEqual([
      { i: 0, midi: 60, from: 0, to: 1 },
      { i: 1, midi: 62, from: 1, to: 5 },
    ]);
    expect(sounds(song, 0)[0].duration).toBe(1);
    part.melody[1] = null;
    expect(barNotes(part, 0)[0].to).toBe(6);
    expect(sounds(song, 0)[0].duration).toBe(6);
  });
  it('마디를 넘는 한 음을 두 마디에 나누어 표시하고 구간 끝에서는 멈춘다', () => {
    const song = newSong(-1);
    const part = song.parts[0];
    part.melody[14] = 67;
    part.lengths[14] = 16;
    part.melody[19] = 67;
    expect(melodyDuration(part, 14)).toBe(5);
    expect(barNotes(part, 0)).toEqual([{ i: 14, midi: 67, from: 14, to: 16 }]);
    expect(barNotes(part, 1)[0]).toEqual({ i: 14, midi: 67, from: 0, to: 3 });
    expect(sounds(song, 16)).toHaveLength(0);
    part.melody[63] = 62;
    expect(melodySpace(part, 63)).toBe(1);
    expect(barNotes(part, 3)[0]).toEqual({ i: 63, midi: 62, from: 15, to: 16 });
  });
  it('긴 음을 한 칸 옮기면서 높이를 바꿔도 길이와 세기를 유지한다', () => {
    const song = newSong(-1);
    const p = song.parts[0];
    p.melody[0] = 60;
    p.lengths[0] = 6;
    p.strengths[0] = 111;
    const moved = moveMelodyNote(p, 0, 1, 67)!;
    expect(p.melody[0]).toBe(60);
    expect(moved.melody[0]).toBeNull();
    expect(moved.strengths[1]).toBe(111);
    expect(barNotes(moved, 0)).toEqual([{ i: 1, midi: 67, from: 1, to: 7 }]);
    song.parts[0] = moved;
    expect(sounds(song, 0)).toEqual([]);
    expect(sounds(song, 1)[0]).toMatchObject({ midi: 67, duration: 6 });
    expect(parseSong(song)).toEqual(song);
  });
  it('다른 높이의 음과 한 칸이라도 겹치면 이동을 막고 맞닿는 이동은 허용한다', () => {
    const p = newSong(-1).parts[0];
    p.melody[0] = 60;
    p.melody[14] = 64;
    const before = structuredClone(p);
    for (const to of [11, 14, 17]) expect(moveMelodyNote(p, 0, to, 72)).toBeNull();
    expect(moveMelodyNote(p, 0, 10, 62)?.melody[10]).toBe(62);
    expect(moveMelodyNote(p, 0, 18, 62)?.melody[18]).toBe(62);
    expect(moveMelodyNote(p, 0, 61, 62)).toBeNull();
    expect(moveMelodyNote(p, 0, -1, 62)).toBeNull();
    expect(moveMelodyNote(p, 0, 4, 63)).toBeNull();
    expect(p).toEqual(before);
  });
  it('앞 음의 길이가 가려져 있어도 다른 음의 이동은 현재 들리는 범위를 기준으로 한다', () => {
    const p = newSong(-1).parts[0];
    p.melody[0] = 60;
    p.lengths[0] = 6;
    p.melody[1] = 62;
    expect(moveMelodyNote(p, 0, 0, 64)?.lengths[0]).toBe(6);
    expect(moveMelodyNote(p, 0, 8, 67)?.lengths[8]).toBe(1);
    expect(melodyDuration(moveMelodyNote(p, 1, 6, 62)!, 0)).toBe(6);
  });
  it('왼쪽 끝을 끌면 종료 위치와 세기를 유지하고 앞 음을 침범하지 않는다', () => {
    const p = newSong(-1).parts[0];
    p.melody[0] = 60;
    p.melody[6] = 64;
    p.strengths[6] = 103;
    const extended = resizeMelodyNote(p, 6, 'left', -6);
    expect(extended.index).toBe(4);
    expect(extended.part.strengths[4]).toBe(103);
    expect(extended.part.melody[6]).toBeNull();
    expect(barNotes(extended.part, 0)[1]).toEqual({ i: 4, midi: 64, from: 4, to: 10 });
    const shortened = resizeMelodyNote(p, 6, 'left', 9);
    expect(shortened.index).toBe(9);
    expect(melodyDuration(shortened.part, 9)).toBe(1);
    expect(p.melody[6]).toBe(64);
  });
  it('오른쪽 끝은 시작 위치를 유지하고 다음 음, 구간 끝, 16칸에서 멈춘다', () => {
    const p = newSong(-1).parts[0];
    p.melody[2] = 60;
    p.melody[8] = 62;
    p.melody[60] = 64;
    expect(resizeMelodyNote(p, 2, 'right', 20).part.lengths[2]).toBe(6);
    expect(resizeMelodyNote(p, 8, 'right', 20).part.lengths[8]).toBe(16);
    expect(resizeMelodyNote(p, 60, 'right', 20).part.lengths[60]).toBe(4);
    expect(resizeMelodyNote(p, 2, 'right', -9).part.lengths[2]).toBe(1);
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
  it.each(lessons)('$id 수업의 두 예시를 실습곡으로 변환해도 음과 구간이 유지된다', (lesson) => {
    for (const variant of ['a', 'b'] as const) {
      const example = lessonExample(lesson.id, variant),
        song = fromLesson(example);
      expect(song.parts).toHaveLength(lesson.bars === 8 ? 2 : 1);
      expect(parseSong(song)).toEqual(song);
      for (let i = 0; i < songLength(song); i++) {
        const pitches = (events: ReturnType<typeof sounds>) =>
          events.map((e) => [e.channel, e.midi]);
        expect(pitches(sounds(example, i, true))).toEqual(pitches(sounds(song, i)));
      }
    }
  });
});
