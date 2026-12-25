import { describe, it, expect } from 'vitest';
import { defaultPlaybackLevels } from '../../audio/playbackLevels';
import { barGrid, signatures, type Signature } from '../meter';
import { createVoice } from '../sectionOrchestra/design';
import { changeMeter, newSong, maxSongBars, parseSong } from '../song';
import { sounds } from '../../audio/score';
import { review, reviewDraft } from './index';

describe('곡 전체 점검', () => {
  it('빈 곡의 128마디를 한 항목으로 합치고 원본을 보존해요', () => {
    const song = changeMeter(newSong(-1, maxSongBars), { signature: '12/8', division: 8 })!;
    const before = structuredClone(song);
    const result = review(song);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      start: 0,
      end: 127,
      severity: '확인',
      category: '구조',
      target: 'notes',
    });
    expect(song).toEqual(before);
  });

  it('모든 박자에서 넘어온 긴 음과 이어지는 두 마디의 쉼을 구분해요', () => {
    for (const signature of Object.keys(signatures) as Signature[]) {
      const song = changeMeter(newSong(-1, 4), { signature, division: 3 })!;
      const p = song.parts[0],
        size = barGrid(song.meter).steps;
      p.melody[size - 1] = 65;
      p.lengths[size - 1] = 3;
      expect(review(song)).toMatchObject([
        { start: 2, end: 3, severity: '제안', category: '구조' },
      ]);
    }
  });

  it('소리 설정, 구간 음량, 마디 편성, 마지막 한 박 쉼을 구분해요', () => {
    const song = newSong(-1, 3);
    const p = song.parts[0];
    p.melody[0] = 60;
    p.drums.kick[16] = true;
    p.drums.hat[46] = true;
    p.texture = [null, { energy: 25 }, null];
    p.dropout = true;
    expect(review(song)).toMatchObject([{ start: 1, end: 2, target: 'texture', category: '편성' }]);
    const levels = { ...defaultPlaybackLevels, melody: 0 };
    const result = review(song, levels);
    expect(result[0]).toMatchObject({ start: 0, end: 0, target: 'mix', severity: '확인' });
    expect(result[0].advice).toContain('소리 설정');
    p.volumes.melody = 0;
    expect(review(song)).toEqual(result);
    p.orchestra = [createVoice('octave', 3)];
    expect(review(song, levels)).toMatchObject([{ start: 1, end: 2 }]);
  });

  it('원본 악기가 쉬어도 연주하는 추가 성부와 소재가 없는 악기를 구분해요', () => {
    const song = newSong(-1, 2),
      p = song.parts[0];
    p.melody[0] = p.melody[16] = 68;
    p.orchestra = [createVoice('pad', 2), createVoice('third', 2), createVoice('arp', 2)];
    p.orchestra[2].muted = true;
    p.volumes.melody = 0;
    const result = review(song);
    expect(result).toMatchObject([{ category: '편성', target: 'orchestra', start: 0, end: 1 }]);
    expect(result[0].detail).toContain('코드');
    expect(result[0].detail).not.toContain('3번');
    p.orchestra[0].bars = [false, false];
    expect(review(song)).toEqual([]);
  });

  it('실제로 겹치는 긴 반음 관계만 짚고 짧은 경과음과 꺼진 화음은 제외해요', () => {
    const song = newSong(-1, 1),
      p = song.parts[0];
    p.harmony.chords[0] = 'C';
    p.melody[0] = 65;
    p.lengths[0] = 3;
    expect(review(song)).toMatchObject([{ category: '화성', start: 0, end: 0, severity: '제안' }]);
    p.lengths[0] = 1;
    expect(review(song)).toEqual([]);
    p.lengths[0] = 3;
    const muted = review(song, { ...defaultPlaybackLevels, chords: 0 });
    expect(muted).toMatchObject([{ category: '편성', target: 'mix' }]);
    expect(muted[0].detail).toContain('화음');
    p.energy = 0;
    expect(review(song)).toEqual([]);
  });

  it('구간 경계의 도약과 구간 안의 큰 도약을 분리하고 쉼이 긴 경우를 제외해요', () => {
    const song = newSong(-1, 1),
      a = song.parts[0],
      b = newSong(-1, 1).parts[0];
    song.parts.push(b);
    a.melody[12] = 60;
    b.melody[0] = 79;
    b.melody[3] = 60;
    expect(review(song)).toMatchObject([
      { category: '연결', target: 'transition', start: 0, end: 1 },
      { category: '멜로디', target: 'notes', start: 1, end: 1 },
    ]);
    a.dropout = true;
    expect(review(song).some((f) => f.category === '연결')).toBe(false);
    a.dropout = false;
    b.melody[0] = null;
    expect(review(song)).toEqual([]);
  });

  it('후렴 경계는 실제 편성과 마디별 에너지를 사용해요', () => {
    const song = newSong(-1, 1),
      a = song.parts[0];
    a.melody[0] = 60;
    a.harmony.chords[0] = 'C';
    a.harmony.bass = true;
    a.energy = 90;
    const b = structuredClone(a);
    b.role = '후렴';
    song.parts.push(b);
    expect(review(song)).toMatchObject([{ category: '구조', target: 'texture', start: 0, end: 1 }]);
    b.instrument = 'harp';
    expect(review(song)).toEqual([]);
    a.texture = [{ energy: 20 }];
    expect(review(song)).toMatchObject([
      { category: '연결', target: 'transition', start: 0, end: 1 },
    ]);
    b.texture = [{ energy: 65 }];
    expect(review(song)[0].detail).toContain('20% → 65%');
  });

  it('후렴 앞 한 마디의 들리는 드럼만 쉬고 기존 악보와 편성을 보존해요', () => {
    const song = changeMeter(newSong(-1, 2), { signature: '7/8 (2+2+3)', division: 2 })!;
    const a = song.parts[0];
    const { steps } = barGrid(song.meter);
    a.drums.kick[0] = a.drums.kick[steps] = true;
    a.melody[0] = a.melody[steps] = 67;
    a.texture = [null, { energy: 95, layers: { bass: true } }];
    const b = structuredClone(a);
    b.role = '후렴';
    b.texture![0] = structuredClone(a.texture[1]);
    song.parts.push(b);
    const before = structuredClone(song);
    const item = review(song).find((finding) => finding.drumRestBar !== undefined)!;
    expect(item).toMatchObject({ start: 1, end: 2, drumRestBar: 1 });
    const draft = reviewDraft(song, item)!;
    expect(song).toEqual(before);
    expect(draft.parts[0].drums).toEqual(a.drums);
    expect(draft.parts[0].texture?.[1]).toEqual({
      energy: 95,
      layers: { bass: true, kick: false, snare: false, hat: false },
    });
    expect(sounds(draft, steps)).toEqual(sounds(song, steps).filter((event) => !event.drum));
    expect(sounds(draft, steps * 2)).toEqual(sounds(song, steps * 2));
    expect(parseSong(draft)).toEqual(draft);
    expect(review(draft).some((finding) => finding.drumRestBar !== undefined)).toBe(false);
    expect(
      review(song, { ...defaultPlaybackLevels, kick: 0 }).some(
        (finding) => finding.drumRestBar !== undefined,
      ),
    ).toBe(false);
  });

  it('같은 구간의 마디선을 사이에 둔 도약과 한 음이 계속 이어지는 경우를 구별해요', () => {
    const song = newSong(-1, 2),
      p = song.parts[0];
    p.melody[14] = 60;
    p.lengths[14] = 2;
    p.melody[16] = 76;
    expect(review(song)).toMatchObject([{ category: '멜로디', start: 0, end: 1 }]);
    p.melody[16] = null;
    p.lengths[14] = 8;
    expect(review(song)).toEqual([]);
  });

  it('전 구간이 음소거된 곡에 대비나 도약을 제안하지 않아요', () => {
    const song = newSong(-1, 4);
    song.parts[0].melody.fill(60);
    song.parts.push(structuredClone(song.parts[0]));
    expect(review(song, { ...defaultPlaybackLevels, melody: 0 })).toMatchObject([
      { start: 0, end: 7, severity: '확인' },
    ]);
  });

  it('전체 구간 복제는 한 번만 짚고, 리듬과 선율을 각각 바꾸면 그 변화를 반영해요', () => {
    const song = newSong(-1, 4),
      a = song.parts[0];
    for (let i = 0; i < 64; i += 16) {
      a.melody[i] = 60;
      a.melody[i + 8] = 64;
      a.drums.kick[i] = a.drums.snare[i + 8] = true;
    }
    const b = structuredClone(a);
    song.parts.push(b);
    expect(review(song)).toMatchObject([
      { category: '구조', target: 'structure', start: 0, end: 7, repeat: true },
    ]);
    b.melody[0] = 62;
    expect(review(song).map((f) => f.category)).toEqual(
      expect.arrayContaining(['리듬', '멜로디', '구조']),
    );
    b.drums.kick[48] = false;
    a.melody[8] = null;
    expect(review(song).some((f) => f.category === '리듬' || f.category === '멜로디')).toBe(false);
  });
});
