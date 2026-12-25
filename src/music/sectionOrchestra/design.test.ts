import { describe, expect, it } from 'vitest';
import { sounds } from '../../audio/score';
import { sketch, styles } from '../forms';
import { preview } from '../sectionPreview';
import { design, initial, paint } from '../sectionTexture/design';
import { newSong, parseSong, songLength, withThemeLibrary } from '../song';
import { audibleLayers, audibleRange } from '../sounding';
import { arrange, createVoice, ensemble, isolate, presets, suggest } from './design';

describe('다중 악기 편곡과 편집기 연동', () => {
  it('팝 형식 템플릿의 도입과 후렴이 같은 악기 설정으로 다른 편성을 연주한다', () => {
    const base = sketch('pop', styles[0], 2, true);
    const { draft } = arrange(base, 0, ensemble('팝 밴드', 4), true);
    expect(draft.parts.length).toBe(5);
    const extra = (idx: number) =>
      new Set(
        audibleLayers(draft, idx).flatMap((row) =>
          [...row].filter((key) => typeof key === 'number'),
        ),
      );
    expect(extra(0)).toEqual(new Set([0]));
    expect(extra(3)).toEqual(new Set([0, 1, 2, 3]));
    expect(parseSong(JSON.parse(JSON.stringify(draft))).parts).toEqual(draft.parts);
    expect(draft.themes).toEqual(base.themes);
  });
  it('빠른 편성은 원본과 보관함을 보존하고 저장 후에도 같은 음을 연주한다', () => {
    const song = withThemeLibrary(newSong(0));
    const before = structuredClone(song);
    for (const name of Object.keys(presets)) {
      const list = ensemble(name, 4);
      const { draft, count } = arrange(song, 0, list, false);
      expect(count).toBe(1);
      const stored = parseSong(JSON.parse(JSON.stringify(draft)));
      expect(stored.parts[0].orchestra).toEqual(list);
      expect(stored.themes).toEqual(before.themes);
      for (let i = 0; i < 64; i++) expect(sounds(stored, i)).toEqual(sounds(draft, i));
      expect(arrange(draft, 0, list, false).draft).toBe(draft);
      expect(arrange(draft, 0, [], false).draft).toEqual(song);
    }
    expect(song).toEqual(before);
  });
  it('전체 편성은 구간마다 마디 수와 에너지를 따르고 다른 구간에 수동 마디를 옮기지 않는다', () => {
    const song = newSong(-1, 2);
    song.parts.push(newSong(-1, 3).parts[0]);
    song.parts[1].harmony.chords = ['C', 'G', 'Am'];
    song.parts[1].texture = [{ energy: 0 }, { energy: 25 }, { energy: 100 }];
    const list = [createVoice('pad', 2)];
    list[0].bars = [true, false];
    const { draft, count } = arrange(song, 0, list, true);
    expect(count).toBe(2);
    expect(draft.parts[0].orchestra![0].bars).toEqual([true, false]);
    expect(draft.parts[1].orchestra![0].bars).toEqual([null, null, null]);
    expect(audibleLayers(draft, 1).map((s) => s.has(0))).toEqual([false, true, true]);
    expect(arrange(song, 0, list, false).draft.parts[1]).toBe(song.parts[1]);
    expect(preview(draft, 1, '곡 전체').range).toMatchObject({ start: 0, end: songLength(draft) });
    expect(() => arrange(song, 1, list, true)).toThrow();
    expect(() => arrange(song, 0, Array(5).fill(list[0]), false)).toThrow();
  });
  it('텍스처에서 악기 번호별로 칠하면 드럼과 섞이지 않고 잠긴 마디와 원본을 유지한다', () => {
    const song = newSong(0);
    const p = song.parts[0];
    p.orchestra = [createVoice('pad', 4), createVoice('strings', 4)];
    const before = structuredClone(p);
    const mix = paint(initial(p), 0, false, 0, true, [1]);
    const result = design(song, 0, mix, [2]);
    expect(result.count).toBe(2);
    expect(result.part.orchestra![0].bars).toEqual([false, null, null, false]);
    expect(result.part.orchestra![1].bars).toEqual([null, null, null, null]);
    const layers = audibleLayers(result.draft, 0);
    expect(layers[0].has('kick')).toBe(true);
    expect(layers[0].has(0)).toBe(false);
    expect(layers[0].has(1)).toBe(true);
    expect(layers[1].has(0)).toBe(true);
    expect(p).toEqual(before);
    const reset = paint(initial(result.part), 0, undefined, 0, true, []);
    expect(design(result.draft, 0, reset, []).part).toEqual(p);
  });
  it('다른 파트가 쉬어도 단독 연주가 가능하고 기존 솔로에는 추가 악기가 섞이지 않는다', () => {
    const song = newSong(0);
    const draft = arrange(song, 0, ensemble('일렉트로닉', 4), false).draft;
    const single = isolate(draft, 0, 1);
    expect(audibleRange(single, 0, 64)).toBe(true);
    expect(audibleLayers(single, 0)[0]).toEqual(new Set([1]));
    expect(audibleLayers(draft, 0)[0].has('melody')).toBe(true);
    for (const scope of ['킥과 베이스', '화음만', '멜로디만', '베이스만'] as const) {
      expect(preview(draft, 0, scope).score.parts[0].orchestra).toBeUndefined();
    }
  });
  it('고정한 응답은 선택 마디에서 들리고, 전체 편성 복사에서는 원본 구간에만 남는다', () => {
    const song = newSong(-1, 2);
    song.parts.push(newSong(-1, 1).parts[0]);
    const voice = createVoice('answer', 2);
    voice.answers = [null, [{ at: 3, midi: 72, length: 2, strength: 59 }]];
    const { draft, count } = arrange(song, 0, [voice], true);
    expect(count).toBe(2);
    expect(draft.parts[0].orchestra![0].answers).toEqual(voice.answers);
    expect(draft.parts[1].orchestra![0].answers).toBeUndefined();
    const source = preview(song, 0, '선택 마디', 1);
    const candidate = preview(draft, 0, '선택 마디', 1);
    expect(source.range).toEqual(candidate.range);
    expect(source.audible).toBe(false);
    expect(candidate.audible).toBe(true);
    expect(sounds(candidate.score, 19)).toMatchObject([{ channel: 3, midi: 72, duration: 2 }]);
    expect(arrange(draft, 0, [voice], true).draft).toBe(draft);
  });
  it('소재에 따라 악기를 제안하고 빈 구간에는 없는 음을 만들지 않는다', () => {
    const song = newSong(-1, 1);
    const p = song.parts[0];
    for (const name of Object.keys(presets)) {
      const { draft } = arrange(song, 0, ensemble(name, 1), false);
      expect(audibleRange(draft, 0, 16)).toBe(false);
    }
    p.melody[0] = 60;
    expect(suggest(p, []).style).toBe('octave');
    p.harmony.chords[0] = 'C';
    expect(suggest(p, []).style).toBe('strings');
  });
});
